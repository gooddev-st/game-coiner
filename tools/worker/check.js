/**
 * Проверка сервера с правкой, запускается в контейнере: новая учётка входит в игру и попадает в комнату
 */
const target = process.argv[2] || process.env.GAME_CHECK_URL || 'http://game-server:3000',
    socket = require('socket.io-client').io(target, {transports: ['websocket']}),
    name = 'check' + Date.now() % 1e9,
    got = new Set();

const end = (code, message) => {
    console.log(message);
    process.exit(code);
};
setTimeout(() => end(1, 'за 90 секунд не удалось войти в игру, получено: ' + ([...got].join(', ') || 'ничего')), 90000);

socket.once('connect', () => socket.emit('login', {login: name, password: name, create: true}));
socket.onAny((event, data) => {
    const type = event + ' ' + (data && data.type);
    got.add(type);
    if (type === 'logged fail' || type === 'characters error') end(1, 'вход отклонён: ' + data.message);
    if (type === 'logged success') {
        socket.emit('character-create', {name, class: 'warrior', gender: 'm'});
        setInterval(() => socket.emit('need-avatar'), 500);
    }
    if (got.has('hero hero-create') && got.has('room change')) end(0, 'вход в игру работает');
});
