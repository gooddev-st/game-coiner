/**
 * Золотая лихорадка: раз в 30-60 минут, а вошедшему после затишья - через 5-10 минут,
 * в одной комнате на 15 минут монеты ×2 и их больше на карте
 */
const events = require('./events.js');
const balance = require('./balance.js');
const log = require('./log.js');
const cameBack = require('./lib/idle.js')();

const DURATION = 15 * 60 * 1000,
    PAUSE_MIN = 30 * 60 * 1000,
    PAUSE_MAX = 60 * 60 * 1000,
    LOGIN_MIN = 5 * 60 * 1000,
    LOGIN_MAX = 10 * 60 * 1000,
    MULTIPLIER = 2,
    MORE_COINS = 1.5;

const WHERE = {
    start: 'в Первых шагах', forest: 'в Лесу', glade: 'в Грибном Пределе', paradise: 'в Лазурном Пределе', pandora: 'на Пандоре',
    labirint: 'в Лабиринте', maze: 'в Путанице', desert: 'в Пустыне', tartar: 'в Тартаре', hell: 'в Аду', sea: 'в Море',
};

// Идущая лихорадка: {room, until, limit, interval} - limit и interval комнаты до нее
let active = null,
    nextAt = Date.now() + pause(),
    lastRoom = null,
    lastEnd = 0,
    timer = null;


function pause() {
    return PAUSE_MIN + Math.random() * (PAUSE_MAX - PAUSE_MIN);
}


function start() {
    if (!timer) timer = setInterval(tick, 1000);
}


function tick() {
    const now = Date.now(),
        online = require('./players.js').count();

    // Давно не было лихорадки - вошедший не должен ждать её целый час
    if (cameBack(now, online) && !active && now - lastEnd > PAUSE_MIN) {
        nextAt = now + LOGIN_MIN + Math.random() * (LOGIN_MAX - LOGIN_MIN);
    }

    if (active) {
        if (now >= active.until) end();
    }
    else if (online && now >= nextAt) {
        begin();
    }
}


function begin() {
    const rooms = require('./rooms.js'),
        players = require('./players.js');

    let level = 0;
    players.each((id, player) => { level = Math.max(level, player.level); });

    // Только комнаты, куда может войти кто-то из играющих; никого нет - в другой раз
    let choice = rooms.toArray().filter((room) => WHERE[room.ID] && room.coins_max_limit > 0 && room.min_level <= level);
    if (choice.length > 1) choice = choice.filter((room) => room.ID !== lastRoom);

    if (!choice.length) {
        nextAt = Date.now() + pause();
        return;
    }

    const room = choice[Math.floor(Math.random() * choice.length)];
    active = {room: room, until: Date.now() + DURATION, limit: room.coins_max_limit, interval: room.generation_interval};
    lastRoom = room.ID;
    room.coins_max_limit = Math.round(active.limit * MORE_COINS);
    room.generation_interval = active.interval / MORE_COINS;

    balance.addRush();
    announce('⚡ Золотая лихорадка ' + WHERE[room.ID] + '! 15 минут — монеты ×2');
}


function end() {
    const room = active.room;
    room.coins_max_limit = active.limit;
    room.generation_interval = active.interval;
    active = null;
    lastEnd = Date.now();
    nextAt = Date.now() + pause();

    announce('Лихорадка ' + WHERE[room.ID] + ' закончилась');
}


// Для клиента: {room, where, left - секунд} или null
function state() {
    if (!active) return null;

    return {room: active.room.ID, where: WHERE[active.room.ID], left: Math.max(0, Math.round((active.until - Date.now()) / 1000))};
}


function announce(text) {
    const players = require('./players.js');

    players.each((id, player) => events.one(player.socket, 'hero', 'rush', {rush: state()}));
    require('./chat.js').system(text).catch((e) => log('[rush] сообщение в чат не отправлено: ' + e.message));
    log('[rush] ' + text);
}


// Сколько монет дает подобранное: монеты и мешки в комнате с лихорадкой - вдвое
function coins(loot, room_id) {
    if (!active || active.room.ID !== room_id || (loot.type !== 'coin' && loot.type !== 'sack')) return loot.content;

    balance.addRushCoins(loot.content * (MULTIPLIER - 1));
    return loot.content * MULTIPLIER;
}


module.exports = {start, state, coins};
