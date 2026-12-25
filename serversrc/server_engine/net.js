/**
 * Замер сети: раз в минуту в лог и в net-ГГГГ-ММ-ДД.jsonl - отправленное на игрока (до сжатия и после),
 * транспорт подключений и причины отключений
 */
const fs = require('fs');
const path = require('path');
const log = require('./log');

const INTERVAL = 60 * 1000;
const DIR = process.env.BALANCE_LOG_DIR || path.join(__dirname, '../.balance');

const connections = new Set();
// Накоплено за минуту отключившимися
let closed = [],
    drops = {},
    timer = null;


function watch(socket) {
    const connection = {socket, since: Date.now(), bytes: 0, messages: 0, playing: false, wire: null, wireSent: 0};
    connections.add(connection);
    connection.wireSent = wireBytes(connection);

    const count = (packet) => {
        if (packet.type !== 'message' || !packet.data) return;
        // Игроком считаем того, кому шлют героя: чат и трекер в среднее не входят
        if (!connection.playing && typeof packet.data === 'string' && packet.data.includes('"hero-info"')) connection.playing = true;
        connection.bytes += Buffer.byteLength(packet.data);
        connection.messages++;
    };
    socket.conn.on('packetCreate', count);

    socket.on('disconnect', (reason) => {
        socket.conn.off('packetCreate', count);
        connections.delete(connection);
        if (!connection.playing) return;
        drops[reason] = (drops[reason] || 0) + 1;
        closed.push(take(connection));
    });

    if (!timer) timer = setInterval(flush, INTERVAL);
}


// Сколько байт ушло в сеть по этому подключению; у опроса постоянного соединения нет
function wireBytes(connection) {
    const ws = connection.socket.conn.transport.socket,
        wire = ws && ws._socket;

    if (wire && wire !== connection.wire) {
        connection.wire = wire;
        connection.wireSent = 0;
    }

    return connection.wire ? connection.wire.bytesWritten : 0;
}


// Забрать накопленное подключением с прошлого замера
function take(connection) {
    const now = Date.now(),
        sent = wireBytes(connection),
        sample = {bytes: connection.bytes, wire: sent - connection.wireSent, messages: connection.messages, seconds: (now - connection.since) / 1000,
            transport: connection.socket.conn.transport.name};

    connection.since = now;
    connection.bytes = 0;
    connection.wireSent = sent;
    connection.messages = 0;

    return sample;
}


function flush() {
    const samples = closed.concat(Array.from(connections).filter((connection) => connection.playing).map(take)),
        reasons = drops;
    closed = [];
    drops = {};

    const seconds = samples.reduce((sum, sample) => sum + sample.seconds, 0);
    if (!seconds) return;

    const total = (key) => samples.reduce((sum, sample) => sum + sample[key], 0),
        kb = (value) => +(value / 1024).toFixed(1),
        record = {
            t: new Date().toISOString(),
            connections: samples.length,
            kbps: kb(total('bytes') / seconds),
            // После сжатия, вместе с заголовками кадров
            wireKbps: kb(total('wire') / seconds),
            // Секунду и меньше в максимум не берем: вход шлет комнату целиком
            maxKbps: kb(Math.max(0, ...samples.filter((sample) => sample.seconds > 5).map((sample) => sample.bytes / sample.seconds))),
            messages: +(total('messages') / seconds).toFixed(1),
            websocket: samples.filter((sample) => sample.transport === 'websocket').length,
            polling: samples.filter((sample) => sample.transport === 'polling').length,
            drops: reasons,
        };

    log('[net] ' + JSON.stringify(record));

    try {
        fs.mkdirSync(DIR, {recursive: true});
        fs.appendFileSync(path.join(DIR, 'net-' + record.t.slice(0, 10) + '.jsonl'), JSON.stringify(record) + '\n');
    } catch (e) {
        log('[net] не удалось записать замер: ' + e.message);
    }
}


module.exports = {watch};
