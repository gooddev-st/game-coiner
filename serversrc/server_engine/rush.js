/**
 * Лихорадка (этап 9а): раз в 30–60 минут, а вошедшему после затишья — через 5–10 минут,
 * в одной комнате на 15 минут. Три вида: золотая (монеты ×2 и их больше на карте),
 * охотничья (опыт за мобов ×1,5) и нашествие (мобов ×2, шанс вещей ×2).
 */
const events = require('./events.js');
const balance = require('./balance.js');
const profiles = require('./npcs/profiles.js');
const log = require('./log.js');
const cameBack = require('./lib/idle.js')();

const DURATION = 15 * 60 * 1000,
    PAUSE_MIN = 30 * 60 * 1000,
    PAUSE_MAX = 60 * 60 * 1000,
    LOGIN_MIN = 5 * 60 * 1000,
    LOGIN_MAX = 10 * 60 * 1000,
    MULTIPLIER = 2,
    MORE_COINS = 1.5,
    HUNT_EXP = 1.5,
    INVASION_MOBS = 2,
    INVASION_DROPS = 2;

const WHERE = {
    start: 'в Срединье', forest: 'в Ванолесье', glade: 'в Свартгорье', paradise: 'в Альвозерье', pandora: 'в Иотунграде',
    labirint: 'в Ниддавелье', maze: 'в Нифелье', desert: 'в Гиннунге', tartar: 'в Хельграде', hell: 'в Муспеле', sea: 'в Асграде',
};

const KINDS = {
    gold: {
        label: 'Золотая',
        name: 'Золотая лихорадка',
        effect: 'монеты ×2',
        icon: '⚡',
    },
    hunt: {
        label: 'Охотничья',
        name: 'Лихорадка «Охотничья»',
        effect: 'опыт за мобов ×1,5',
        icon: '✨',
    },
    invasion: {
        label: 'Нашествие',
        name: 'Лихорадка «Нашествие»',
        effect: 'мобов ×2, шанс вещей ×2',
        icon: '⚔️',
    },
};

const KIND_KEYS = Object.keys(KINDS);

// Идущая лихорадка: {room, kind, until, limit, interval, populations} — limit/interval комнаты до золотой,
// populations - список {population, maxNum} до нашествия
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


function pickKind() {
    return KIND_KEYS[Math.floor(Math.random() * KIND_KEYS.length)];
}


function begin() {
    const rooms = require('./rooms.js'),
        players = require('./players.js');

    let level = 0;
    players.each((id, player) => { level = Math.max(level, player.level); });

    const kind = pickKind(),
        info = KINDS[kind];

    // Только комнаты, куда может войти кто-то из играющих; золотой нужны монеты на карте
    let choice = rooms.toArray().filter((room) => WHERE[room.ID] && room.min_level <= level &&
        (kind !== 'gold' || room.coins_max_limit > 0));
    if (choice.length > 1) choice = choice.filter((room) => room.ID !== lastRoom);

    if (!choice.length) {
        nextAt = Date.now() + pause();
        return;
    }

    const room = choice[Math.floor(Math.random() * choice.length)];
    active = {room, kind, until: Date.now() + DURATION};
    lastRoom = room.ID;

    if (kind === 'gold') {
        active.limit = room.coins_max_limit;
        active.interval = room.generation_interval;
        room.coins_max_limit = Math.round(active.limit * MORE_COINS);
        room.generation_interval = active.interval / MORE_COINS;
    }
    else if (kind === 'invasion') {
        active.populations = doubleMobs(room);
    }

    balance.addRush(kind);
    announce(info.icon + ' ' + info.name + ' ' + WHERE[room.ID] + '! 15 минут — ' + info.effect);
}


function roomPopulations(room) {
    const pops = room.populations;
    if (!pops) return [];

    if (Array.isArray(pops)) return pops.map((population) => ({population, family: population.monster}));

    return Object.keys(pops).map((key) => ({
        population: pops[key],
        family: pops[key].monster || key,
    }));
}


/**
 * Нашествие: удвоить лимит мобов в комнате (мирные NPC и квестодатели не считаются)
 * @returns {Array<{population, maxNum}>} - что вернуть при окончании
 */
function doubleMobs(room) {
    const saved = [];

    roomPopulations(room).forEach(({population, family}) => {
        if (!family || !profiles.all[family] || typeof population.maxNum !== 'number') return;
        saved.push({population, maxNum: population.maxNum});
        population.maxNum = Math.round(population.maxNum * INVASION_MOBS);
    });

    return saved;
}


function end() {
    const room = active.room,
        info = KINDS[active.kind];

    if (active.kind === 'gold') {
        room.coins_max_limit = active.limit;
        room.generation_interval = active.interval;
    }
    else if (active.kind === 'invasion' && active.populations) {
        active.populations.forEach(({population, maxNum}) => { population.maxNum = maxNum; });
    }

    active = null;
    lastEnd = Date.now();
    nextAt = Date.now() + pause();

    announce(info.icon + ' ' + info.name + ' ' + WHERE[room.ID] + ' закончилась');
}


// Для клиента: {room, kind, where, left - секунд} или null
function state() {
    if (!active) return null;

    return {
        room: active.room.ID,
        kind: active.kind,
        where: WHERE[active.room.ID],
        left: Math.max(0, Math.round((active.until - Date.now()) / 1000)),
    };
}


function announce(text) {
    const players = require('./players.js');

    players.each((id, player) => events.one(player.socket, 'hero', 'rush', {rush: state()}));
    require('./chat.js').system(text).catch((e) => log('[rush] сообщение в чат не отправлено: ' + e.message));
    log('[rush] ' + text);
}


function currentKind(room_id) {
    return active && active.room.ID === room_id ? active.kind : null;
}


// Сколько монет дает подобранное: монеты и мешки в комнате с золотой лихорадкой - вдвое
function coins(loot, room_id) {
    if (currentKind(room_id) !== 'gold' || (loot.type !== 'coin' && loot.type !== 'sack')) return loot.content;

    balance.addRushCoins(loot.content * (MULTIPLIER - 1));
    return loot.content * MULTIPLIER;
}


// Множитель опыта за мобов: охотничья лихорадка ×1,5 в своей комнате
function expMultiplier(room_id) {
    return currentKind(room_id) === 'hunt' ? HUNT_EXP : 1;
}


// Множитель шанса выпадения вещей: нашествие ×2 в своей комнате
function dropMultiplier(room_id) {
    return currentKind(room_id) === 'invasion' ? INVASION_DROPS : 1;
}


module.exports = {start, tick, state, coins, expMultiplier, dropMultiplier, KINDS};
