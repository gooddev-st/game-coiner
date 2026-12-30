/**
 * Боссы по расписанию (этап 9б, вторая часть): раз в 2–3 часа в одной из двух верхних ступеней
 * среди мобов, рядом с которыми есть игрок, появляется босс. Живёт 20 минут, потом уходит.
 */
const rooms = require('./rooms.js');
const players = require('./players.js');
const events = require('./events.js');
const balance = require('./balance.js');
const items = require('./items.js');
const skills = require('./npcs/skills.js');
const cemetery = require('./cemetery.js');
const sound_event = require('./sound_event.js');
const chat = require('./chat.js');
const log = require('./log.js');

const MINUTE = 60 * 1000,
    PAUSE = [120 * MINUTE, 180 * MINUTE],
    LIFETIME = 20 * MINUTE,
    FIGHT_DELAY = 30 * 1000,
    PLAYER_DISTANCE = 350,
    LEVEL = 4,
    HEALTH_X = 15,
    DAMAGE_X = 2,
    SPEED_X = 1.5,
    EXP_X = 20,
    COINS = [40, 60],
    COINS_RADIUS = 110,
    RARE_SHARE = 0.10,
    MELEE_SKILLS = ['shield', 'berserk', 'charge', 'sweep'],
    RANGED_SKILLS = ['shield', 'berserk', 'frostbreath', 'volley'];

const MOB_NAMES = {
    koil: 'Коил', kroko: 'Кроко', juk: 'Жук', gunner: 'Стрелок', dead: 'Мертвец', mag: 'Маг',
    darka: 'Тёмный', ork: 'Орк', elf: 'Эльф', pirat: 'Пират', skeleton: 'Скелет', gob: 'Гоблин',
};

const ROOM_NAMES = {
    hell: 'Муспеле', sea: 'Асграде', tartar: 'Хельграде', desert: 'Гиннунге', maze: 'Нифелье', labirint: 'Ниддавелье',
    pandora: 'Иотунграде', paradise: 'Альвозерье', glade: 'Свартгорье', forest: 'Ванолесье', start: 'Срединье',
};

// Один босс на весь мир: {npc, room_id, until, nextAt}
const state = {npc: null, room_id: null, until: 0, nextAt: 0};

let timer = null;

const random = ([from, to]) => from + Math.random() * (to - from),
    pick = (list) => list[Math.floor(Math.random() * list.length)];


function start() {
    if (!state.nextAt) state.nextAt = Date.now() + random(PAUSE);
    if (!timer) timer = setInterval(tick, 1000);
}


function topRooms() {
    const list = rooms.toArray().filter((room) => !room.instance && room.ID !== 'finish' && room.ID !== 'start'),
        levels = [...new Set(list.map((room) => room.min_level))].sort((a, b) => b - a).slice(0, 2);

    return list.filter((room) => levels.includes(room.min_level));
}


function occupiedRooms() {
    const set = new Set();
    players.each((id, player) => set.add(player.room_id));
    return set;
}


function candidates(room) {
    const near = [];
    players.each((id, player) => player.room_id === room.ID && near.push(player));

    return room.npcs.toArray().filter((npc) => npc.level != null && !npc.die && !npc.variant && !npc.guardian &&
        !npc.elite && !npc.boss && !npc.enraged && !npc.rageBuff &&
        !(room.mobs[npc.family] && room.mobs[npc.family].elite) &&
        npc.health >= npc.maxHealth && !npc.damageByPlayer.size &&
        !(room.ID === cemetery.ROOM && cemetery.inside(npc.x, npc.y)) &&
        near.every((player) => Math.hypot(player.x - npc.x, player.y - npc.y) >= PLAYER_DISTANCE));
}


function tick() {
    const now = Date.now();

    if (state.npc) {
        const room = rooms.get(state.room_id);
        if (!room || room.npcs.get(state.npc.ID) !== state.npc) {
            clear(now);
            send(null, state.room_id, null);
            return;
        }
        if (now >= state.until && now - (state.npc.lastDamagedAt || 0) > FIGHT_DELAY) {
            leave(room);
        }
        return;
    }

    if (now < state.nextAt) return;

    const occupied = occupiedRooms(),
        room = pick(topRooms().filter((it) => occupied.has(it.ID)));
    if (!room) return;

    const npc = pick(candidates(room));
    if (!npc) return;

    make(npc);
    npc.bossSpawnAt = now;
    npc.bossFightAt = 0;
    state.npc = npc;
    state.room_id = room.ID;
    state.until = now + LIFETIME;

    balance.addBoss('spawned');
    sound_event.add('boss_spawn', room.ID, npc.x, npc.y);
    log('[boss] ' + room.ID + ': ' + npc.kind + ' ' + npc.level + ', ' + npc.skill);
    announce('☠ Босс «' + bossTitle(npc) + '» объявился в ' + roomWhere(room.ID) + '! 20 минут — награда: эпическая вещь и монеты');
    send('came', room.ID, npc);
}


function bossTitle(npc) {
    return (MOB_NAMES[npc.family] || MOB_NAMES[npc.kind] || npc.kind || 'Босс');
}


function roomWhere(room_id) {
    return ROOM_NAMES[room_id] || ('комнате ' + room_id);
}


function clear(now) {
    state.npc = null;
    state.until = 0;
    state.nextAt = now + random(PAUSE);
}


function make(npc, skill) {
    const weapon = npc.weapons[npc.currentWeapon] || npc.weapons.weapon1;

    npc.boss = true;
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


// Ушёл непобеждённым: без награды и могилки, на месте остаётся обычный моб
function leave(room) {
    const npc = state.npc,
        room_id = state.room_id;
    clear(Date.now());

    room.npcs.remove(npc.ID);
    if (room.populations && room.populations[npc.population_id]) room.populations[npc.population_id].num--;
    events.room(room.ID, 'room', 'npc-remove', {info: npc.info(), gone: 1});

    balance.addBoss('left');
    log('[boss] ' + room.ID + ': ' + npc.kind + ' скрылся');
    announce('☠ Босс «' + bossTitle(npc) + '» в ' + roomWhere(room_id) + ' скрылся — не успели одолеть');
    send('left', room_id, npc);
}


/**
 * Всем игрокам: что с боссом и где он сейчас
 */
function send(what, room_id, npc) {
    players.each((id, player) => events.one(player.socket, 'hero', 'boss', {
        what, room: room_id, boss: stateInfo(),
        character_id: npc && npc.character_id,
        skill: npc && npc.skill,
    }));
}


// Для клиента: {room, character_id, skill, left - секунд} или null
function stateInfo() {
    if (!state.npc) return null;
    return {
        room: state.room_id,
        character_id: state.npc.character_id,
        skill: state.npc.skill,
        left: Math.max(0, Math.round((state.until - Date.now()) / 1000)),
    };
}


function announce(text) {
    chat.system(text).catch((e) => log('[boss] сообщение в чат не отправлено: ' + e.message));
    log('[boss] ' + text);
}


function dropItem(room, npc, item, index) {
    const angle = index * 2.1 + Math.random() * 0.5,
        pos = {x: npc.x + Math.cos(angle) * 36, y: npc.y + Math.sin(angle) * 24};
    if (room.correctPosition) room.correctPosition(pos, 32, 32);
    room.addItem(pos.x, pos.y, item);
}


/**
 * Награда за победу: эпическая вещь нанёсшему больше всех, редкая — каждому, кто нанёс от 10%; монеты вокруг.
 * Опыт раздаёт сам моб (Npc.giveExp). damagers - снимок damageByPlayer до очистки в giveExp.
 */
function reward(npc, room, killer, damagers) {
    const now = Date.now(),
        isBoss = state.npc === npc;

    if (isBoss) clear(now);

    const list = [];
    let total = 0;
    (damagers || []).forEach(([player, damage]) => {
        if (!player || players.get(player.ID) !== player || !(damage > 0)) return;
        list.push({player, damage});
        total += damage;
    });

    if (killer) {
        const epic = items.generate(npc.level, killer.className, 2);
        dropItem(room, npc, epic, 0);
        balance.addItemDrop(epic.rarity);

        list.forEach(({player, damage}) => {
            if (player === killer || total <= 0 || damage < total * RARE_SHARE) return;
            const rare = items.generate(npc.level, player.className, 1);
            dropItem(room, npc, rare, list.indexOf(player) + 1);
            balance.addItemDrop(rare.rarity);
        });

        const count = Math.round(random(COINS));
        for (let i = 0; i < count; i++) {
            const angle = Math.random() * 2 * Math.PI,
                radius = COINS_RADIUS * (0.4 + 0.6 * Math.random()),
                pos = {x: npc.x + Math.cos(angle) * radius, y: npc.y + Math.sin(angle) * radius};
            if (room.correctPosition) room.correctPosition(pos, 32, 32);
            room.addCoin(pos.x, pos.y, 1);
        }
    }

    const seconds = Math.max(0, Math.round((now - (npc.bossFightAt || npc.bossSpawnAt || now)) / 1000));
    balance.addBoss('killed', seconds);
    sound_event.add('boss_defeat', room.ID, npc.x, npc.y);
    log('[boss] ' + room.ID + ': ' + npc.kind + ' убит, бой ' + seconds + ' с');
    announce('☠ Босс «' + bossTitle(npc) + '» в ' + roomWhere(room.ID) + ' повержен' + (killer ? ' — ' + killer.name : '') + '!');
    send('killed', room.ID, npc);
}


module.exports = {start, tick, make, reward, state: stateInfo, topRooms};
