/**
 * Элитные мобы (этап 9б): время от времени в комнате с игроком рядовой моб вдали от всех становится элитным.
 * Сильнее, со случайным свойством, с него гарантированная вещь. Одновременно - один на комнату, через 15 минут уходит
 */
const rooms = require('./rooms.js');
const players = require('./players.js');
const events = require('./events.js');
const balance = require('./balance.js');
const cemetery = require('./cemetery.js');
const items = require('./items.js');
const skills = require('./npcs/skills.js');
const cameBack = require('./lib/idle.js')();
const log = require('./log.js');

const MINUTE = 60 * 1000,
    // [от, до]: после победы в той же комнате; после входа игрока; между появлениями в разных комнатах
    AFTER_KILL = [10 * MINUTE, 20 * MINUTE],
    AFTER_LOGIN = [5 * MINUTE, 10 * MINUTE],
    BETWEEN_ROOMS = [3 * MINUTE, 5 * MINUTE],
    LIFETIME = 15 * MINUTE,
    // Бьют - не уходит, пока столько не будет ударов
    FIGHT_DELAY = 30 * 1000,
    // Ближе к игроку моба не меняем: он не должен вдруг стать сильнее посреди боя
    PLAYER_DISTANCE = 350,
    LEVEL = 2,
    HEALTH_X = 6,
    // Удары чуть слабее, чем у рядового её уровня: бой с ней в несколько раз дольше
    DAMAGE_X = 0.85,
    // Догоняет тех, кто бьёт издали
    SPEED_X = 2,
    EXP_X = 5,
    COINS = [10, 20],
    COINS_RADIUS = 70,
    // Рывок и замах - только тем, кто бьёт вблизи
    MELEE_SKILLS = ['shield', 'berserk', 'charge', 'sweep'],
    RANGED_SKILLS = ['shield', 'berserk'],
    // Новичков элита просто убьёт
    CLOSED = ['start', 'finish'];

// Комната -> {npc, until, nextAt}
const states = new Map();

let quietUntil = 0,
    timer = null;


const random = ([from, to]) => from + Math.random() * (to - from),
    pick = (list) => list[Math.floor(Math.random() * list.length)];


function start() {
    if (!timer) timer = setInterval(tick, 1000);
}


function tick() {
    const now = Date.now(),
        occupied = new Set();

    players.each((id, player) => occupied.add(player.room_id));
    if (cameBack(now, occupied.size)) quietUntil = now + random(AFTER_LOGIN);

    // Победа отмечается и в комнате, откуда игрок уже ушёл
    states.forEach((state, room_id) => {
        const room = rooms.get(room_id);
        if (state.npc && !(room && room.npcs.get(state.npc.ID) === state.npc)) {
            state.npc = null;
            state.nextAt = now + random(AFTER_KILL);
            send(null, room_id);
        }
        else if (state.npc && now >= state.until && now - (state.npc.lastDamagedAt || 0) > FIGHT_DELAY) {
            leave(state, room);
            state.nextAt = now + random(AFTER_KILL);
        }
    });

    occupied.forEach((room_id) => {
        // Пещеры и арены - экземпляры с двоеточием в имени
        if (now < quietUntil || CLOSED.includes(room_id) || String(room_id).includes(':')) return;

        const state = states.get(room_id) || {npc: null, nextAt: 0},
            room = rooms.get(room_id);
        if (!room || state.npc || now < state.nextAt) return;

        const npc = pick(candidates(room));
        if (!npc) return;

        make(npc);
        state.npc = npc;
        state.until = now + LIFETIME;
        states.set(room_id, state);
        quietUntil = now + random(BETWEEN_ROOMS);

        balance.addElite('spawned');
        log('[elite] ' + room_id + ': ' + npc.kind + ' ' + npc.level + ', ' + npc.skill);
        send('came', room_id, npc);
    });
}


// Рядовые мобы, которых сейчас никто не трогает
function candidates(room) {
    const near = [];
    players.each((id, player) => player.room_id === room.ID && near.push(player));

    return room.npcs.toArray().filter((npc) => npc.level != null && !npc.die && !npc.variant && !npc.rank && !npc.guardian && !npc.enraged && !npc.rageBuff &&
        !(room.mobs[npc.family] && room.mobs[npc.family].elite) &&
        npc.health >= npc.maxHealth && !npc.damageByPlayer.size &&
        !(room.ID === cemetery.ROOM && cemetery.inside(npc.x, npc.y)) &&
        near.every((player) => Math.hypot(player.x - npc.x, player.y - npc.y) >= PLAYER_DISTANCE));
}


function make(npc, skill) {
    const weapon = npc.weapons[npc.currentWeapon] || npc.weapons.weapon1;

    npc.elite = true;
    npc.dropTough();
    npc.raiseLevel(LEVEL);
    npc.maxHealth = Math.round(npc.maxHealth * HEALTH_X);
    npc.health = npc.maxHealth;
    npc.damageMultiplier = (npc.damageMultiplier || 1) * DAMAGE_X;
    npc.attackSpeed *= SPEED_X;
    npc.exp = Math.round(npc.exp * EXP_X);
    npc.alert = false;
    skills.init(npc, skill || pick(weapon && weapon.type === 'edged' ? MELEE_SKILLS : RANGED_SKILLS));
    npc.changed = true;
}


// Ушла непобежденной: без награды и могилки, на ее месте родится рядовой
function leave(state, room) {
    const npc = state.npc;

    state.npc = null;
    room.npcs.remove(npc.ID);
    if (room.populations && room.populations[npc.population_id]) room.populations[npc.population_id].num--;
    events.room(room.ID, 'room', 'npc-remove', {info: npc.info(), gone: 1});

    balance.addElite('left');
    log('[elite] ' + room.ID + ': ' + npc.kind + ' скрылась');
    send('left', room.ID, npc);
}


/**
 * Всем игрокам: где сейчас элита и что случилось
 * @param what - 'came', 'left' или null (просто обновить список)
 */
function send(what, room_id, npc) {
    players.each((id, player) => events.one(player.socket, 'hero', 'elite', {
        what, room: room_id, elites: state(),
        character_id: npc && npc.character_id,
        skill: npc && npc.skill,
    }));
}


// Для клиента: [{room, character_id, skill, left - секунд}]
function state() {
    const list = [];

    states.forEach(({npc, until}, room_id) => {
        if (npc) list.push({room: room_id, character_id: npc.character_id, skill: npc.skill, left: Math.max(0, Math.round((until - Date.now()) / 1000))});
    });

    return list;
}


/**
 * Награда за победу: вещь не ниже редкой и монеты вокруг. Опыт раздаёт сам моб
 * @param killer - кто нанёс больше всех урона
 */
function reward(npc, room, killer) {
    const item = items.generate(npc.level, killer.className, 1),
        count = Math.round(random(COINS));

    room.addItem(npc.x + 20, npc.y + 6, item);
    balance.addItemDrop(item.rarity);
    balance.addElite('killed');

    for (let i = 0; i < count; i++) {
        const angle = Math.random() * 2 * Math.PI,
            radius = COINS_RADIUS * (0.4 + 0.6 * Math.random()),
            pos = {x: npc.x + Math.cos(angle) * radius, y: npc.y + Math.sin(angle) * radius};

        if (room.correctPosition) room.correctPosition(pos, 32, 32);
        room.addCoin(pos.x, pos.y, 1);
    }
}


module.exports = {start, tick, make, reward, state};
