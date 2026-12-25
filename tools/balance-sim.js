/**
 * Расчёт боёв: настоящие герой, мобы и элита (serversrc) на пустой карте, без базы и сервера.
 *
 * Запуск: node tools/balance-sim.js [--levels=2,5,10,15,20] [--runs=20] [--gear=none|rare] [--no-skills] [--pack=2]
 *
 * Бои: один моб своего уровня, трое сразу, элита (моб своего уровня, ставший элитой), хранитель каждого предела
 * (герой - уровня, с которого пускают в следующий предел), двое мобов каждого ранга против героя их уровня.
 * --pack - сколько мобов в бою с рангом.
 * --only=элита - только эти бои (так же: хранитель, ранг).
 * Игра: «стоит» - подошёл на удар и бьёт; «отходит» - держит дальность (для воина то же, что «стоит»).
 * Умения нажимаются, как только готовы. Зелий нет. Случайность одинакова при каждом запуске.
 */
const path = require('path');
const SERVER = path.join(__dirname, '../serversrc/server_engine/');

const args = Object.fromEntries(process.argv.slice(2).map((it) => it.replace(/^--/, '').split('='))),
    LEVELS = (args.levels || '2,5,10,15,20').split(',').map(Number),
    RUNS = Number(args.runs || 20),
    GEAR = args.gear || 'none',
    USE_SKILLS = !('no-skills' in args),
    PACK = Number(args.pack || 2),
    TIME_LIMIT = 90,
    ROOM = 'sim',
    MOBS = ['gob', 'skeleton', 'kroko', 'pirat', 'gunner'];

// Свои часы и предсказуемая случайность: до загрузки игры
let now = 1e12,
    seed = 1;
Date.now = () => now;
Math.random = () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

// База не нужна: любой запрос - пустой ответ
const dbPath = require.resolve(SERVER + 'db.js');
require.cache[dbPath] = {id: dbPath, filename: dbPath, loaded: true, exports: new Proxy({}, {get: () => async () => []})};

const print = console.log;
console.log = () => {};

require(SERVER + 'constants.js')();
const rooms = require(SERVER + 'rooms.js'),
    Room = require(SERVER + 'rooms/room.js'),
    NpcsList = require(SERVER + 'npcs.js'),
    Player = require(SERVER + 'player.js'),
    players = require(SERVER + 'players.js'),
    effects = require(SERVER + 'effects.js'),
    elite = require(SERVER + 'elite.js'),
    commander = require(SERVER + 'npcs/commander.js'),
    ranks = require(SERVER + 'ranks.js'),
    items = require(SERVER + 'items.js'),
    balance = require(SERVER + 'balance.js');

const CLASSES = {warrior: 'Воин', mage: 'Маг', shooter: 'Стрелок'},
    // На каком расстоянии от моба умение достаёт
    REACH = {push: 150, freeze: 200, holera: 200, shield: 150, charge: 250, whirl: 100, blink: 90, lightning: 250, aimed: 260, volley: 260};

// Уровень и навык - как в serversrc/server_engine/guardian.js (open)
const GUARDS = {};
Object.entries(require(SERVER + 'guardian.js').GUARDIANS).forEach(([id, it]) => {
    const minLevel = rooms.get(id).min_level,
        next = rooms.toArray().map((other) => other.min_level).filter((other) => other > minLevel).sort((a, b) => a - b)[0];
    GUARDS[it.name] = {family: it.family, skill: it.skill, mobLevel: minLevel + 3, heroLevel: next || minLevel + 2};
});

// Ранги: самый низкий уровень, на котором встречаются в комнатах
const RANKED = {};
rooms.toArray().forEach((it) => Object.values(it.mobs || {}).forEach((mob) => (mob.ranks || []).forEach(({kind, level}) => {
    const rank = ranks.get(kind);
    if (!rank) return;
    const name = 'Ранг ' + rank.name;
    if (!RANKED[name] || level < RANKED[name].level) RANKED[name] = {kind, level};
})));

const realGet = rooms.get;
let room = null,
    stats = null;
rooms.get = (id) => id === ROOM ? room : realGet(id);
balance.addDamage = (player, source, value) => { stats.dealt[source] = (stats.dealt[source] || 0) + value; };
balance.addTaken = (player, value) => { stats.taken += value; };


// Опыт, с которым герой ровно этого уровня: подбираем через сам Player
const expByLevel = {};

function expFor(level) {
    if (expByLevel[level]) return expByLevel[level];
    let low = 0, high = 1e8;
    while (low < high) {
        const middle = Math.floor((low + high) / 2);
        if (makeHero('warrior', middle, []).level >= level) high = middle;
        else low = middle + 1;
    }
    return expByLevel[level] = low;
}


function makeHero(className, exp, gear) {
    const socket = {on() {}, off() {}, onAny() {}, offAny() {}, emit() {}, broadcast: {emit() {}}};
    return new Player(1, 'sim', socket, {class: className, exp, items: gear, room_id: ROOM, x: 1500, y: 1500});
}


// По редкой вещи своего уровня в каждый слот
function makeGear(level, className) {
    if (GEAR === 'none') return [];
    const gear = {};
    while (Object.keys(gear).length < 4) {
        const item = items.generate(level, className, 1);
        if (item.rarity === 1) gear[item.slot] = gear[item.slot] || Object.assign(item, {id: Object.keys(gear).length + 1, equipped: true, storage: 0});
    }
    return Object.values(gear);
}


/**
 * Один бой до смерти героя, победы или TIME_LIMIT
 */
function fight(className, level, kind, style, run) {
    seed = run * 7919 + level * 31 + kind.length;
    now += 1e6;
    stats = {dealt: {}, taken: 0};

    const guard = GUARDS[kind],
        family = RANKED[kind] ? RANKED[kind].kind : guard ? guard.family : MOBS[run % MOBS.length],
        hero = makeHero(className, expFor(level), makeGear(level, className));

    room = new Room({ID: ROOM, width: 3000, height: 3000});
    room.awake = true;
    room.npcs = new NpcsList(0, {[family]: {level: guard ? guard.mobLevel : level}});

    const count = kind === 'трое' ? 3 : RANKED[kind] ? PACK : 1;
    for (let i = 0; i < count; i++) {
        const angle = Math.random() * 2 * Math.PI,
            npc = room.npcs.add(ROOM, 0, 1500 + Math.cos(angle) * (230 + 20 * i), 1500 + Math.sin(angle) * (230 + 20 * i), family);
        if (kind === 'элита') elite.make(npc);
        if (guard) {
            npc.guardian = true;
            commander.make(npc, guard.skill);
        }
    }

    players.add(hero.ID, hero);

    let time = 0;
    while (time < TIME_LIMIT && hero.health > 0 && room.npcs.size()) {
        time += STEP;
        now += STEP * 1000;

        control(hero, style);

        room.npcs.each((id, npc) => npc.isDie() && room.npcs.remove(id));
        room.update();
        for (let i = effects.size(); i > 0; i--) {
            effects.shift().attach(Object.assign({[hero.ID]: hero}, room.npcs.list()));
        }
        hero.update();
    }

    players.remove(hero.ID);

    return {win: hero.health > 0 && !room.npcs.size(), time, health: Math.max(0, hero.health) / hero.maxHealth, dealt: stats.dealt, taken: stats.taken};
}


function control(hero, style) {
    const nearest = room.npcs.nearest(ROOM, hero.x, hero.y, (npc) => !npc.isDie(), hero),
        keys = hero.controller;

    keys.left = keys.right = keys.up = keys.down = false;
    if (!nearest) return;

    const far = nearest.distance > hero.attackDistance * 0.9,
        close = style === 'отходит' && nearest.distance < hero.attackDistance * 0.75;

    if (far || close) {
        const away = close ? -1 : 1,
            dx = (nearest.pos.x - hero.x) * away,
            dy = (nearest.pos.y - hero.y) * away;
        if (Math.abs(dx) > 8) keys[dx > 0 ? 'right' : 'left'] = true;
        if (Math.abs(dy) > 8) keys[dy > 0 ? 'down' : 'up'] = true;
    }

    if (!USE_SKILLS) return;
    Object.keys(hero.skills).forEach((id) => {
        // В рывке остальное не жмём: толчок отбросил бы цель
        if (!hero.dash && nearest.distance <= REACH[hero.skills[id].id]) hero.fire(id);
    });
}


function average(list, field) {
    return list.reduce((sum, it) => sum + it[field], 0) / list.length;
}


print('Вещи: ' + (GEAR === 'none' ? 'нет' : 'редкие своего уровня') + ' · умения: ' + (USE_SKILLS ? 'по готовности' : 'нет') + ' · боёв в строке: ' + RUNS);
print('побед | секунд до победы | здоровья осталось | урон героя в секунду (чем)');

['один', 'трое', 'элита', ...Object.keys(GUARDS), ...Object.keys(RANKED)].filter((kind) => !args.only || kind.toLowerCase().startsWith(args.only)).forEach((kind) => {
    print('\n== ' + kind);
    (GUARDS[kind] ? [GUARDS[kind].heroLevel] : RANKED[kind] ? [RANKED[kind].level] : LEVELS).forEach((level) => Object.keys(CLASSES).forEach((className) => {
        (className === 'warrior' ? ['стоит'] : ['стоит', 'отходит']).forEach((style) => {
            const results = Array.from({length: RUNS}, (_, run) => fight(className, level, kind, style, run)),
                wins = results.filter((it) => it.win),
                time = results.reduce((sum, it) => sum + it.time, 0),
                dealt = {};

            results.forEach((it) => Object.keys(it.dealt).forEach((source) => { dealt[source] = (dealt[source] || 0) + it.dealt[source]; }));
            const total = Object.values(dealt).reduce((a, b) => a + b, 0),
                by = Object.keys(dealt).sort().map((source) => source + ' ' + Math.round(100 * dealt[source] / total) + '%');

            print(('ур. ' + level).padEnd(7) + (CLASSES[className] + ', ' + style).padEnd(18) +
                (Math.round(100 * wins.length / RUNS) + '%').padStart(5) + ' | ' +
                (wins.length ? average(wins, 'time').toFixed(1) : '-').padStart(5) + ' | ' +
                (wins.length ? Math.round(100 * average(wins, 'health')) + '%' : '-').padStart(4) + ' | ' +
                String(Math.round(total / time)).padStart(4) + ' (' + by.join(', ') + ')');
        });
    }));
});

process.exit(0);
