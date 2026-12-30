/**
 * Умения героя, которым нужна цель или движение: рывок и вихрь воина, скачок и цепная молния мага,
 * меткий выстрел и залп стрелка
 */
module.exports = {use, dash};

const rooms = require('./rooms.js');
const events = require('./events.js');
const sound_event = require('./sound_event.js');
const camps = require('./camps.js');
const {damageMultiplier} = require('./weapons.js');
require('./constants.js')();

const
    // Рывок: дальность, скорость (px/с), на каком расстоянии бьет, наибольшее время (с), урон
    CHARGE_RADIUS = 250, CHARGE_SPEED = 1000, CHARGE_REACH = 45, CHARGE_TIME = 0.35, CHARGE_DAMAGE = 70,
    // px за один шаг, меньше самой тонкой стены
    STEP_MAX = 8,
    WHIRL_RADIUS = 110, WHIRL_DAMAGE = 90,
    // Скачок: длина, на каком расстоянии враг считается опасностью, отклонения от прямой прочь (рад)
    BLINK_DISTANCE = 150, BLINK_DANGER = 300, BLINK_TURNS = [0, 0.5, -0.5, 1, -1, 1.5, -1.5],
    // Цепная молния: до первой цели, между целями, сколько целей, урон и его доля на каждой следующей
    LIGHTNING_RADIUS = 250, LIGHTNING_JUMP = 150, LIGHTNING_TARGETS = 4, LIGHTNING_DAMAGE = 90, LIGHTNING_FADE = 0.85,
    AIMED_RADIUS = 260, AIMED_DAMAGE = 75,
    VOLLEY_RADIUS = 260, VOLLEY_TARGETS = 3, VOLLEY_DAMAGE = 45;

const DIRECTIONS = {west: Math.PI, east: 0, north: -Math.PI / 2, south: Math.PI / 2};

const SKILLS = {charge, whirl, blink, lightning, aimed, volley};


/**
 * Применить умение
 * @returns {string|null} почему не вышло (умение не тратится)
 */
function use(player, id) {
    return SKILLS[id] ? SKILLS[id](player) : null;
}


function isEnemy(npc, player) {
    return !npc.isDie() && player.targetOfAttackNpcCondition(npc, player);
}


function charge(player) {
    const room = rooms.get(player.room_id);

    if (camps.contains(room, player)) return 'В лагере не сражаются';
    if (player.effects.freeze) return 'Заморожен';

    const target = enemiesNear(player, player, CHARGE_RADIUS, true)[0];
    if (!target) return 'Рядом нет врага';

    player.dash = {npc: target, room_id: player.room_id, left: CHARGE_TIME};

    events.room(player.room_id, 'entity', 'charge', {room_id: player.room_id, id: player.ID});
    sound_event.add('push-effect', player.room_id, player.x, player.y);

    return null;
}


/**
 * Шаг рывка
 * @returns {boolean} герой в рывке, сам не идет
 */
function dash(player) {
    const it = player.dash;
    if (!it) return false;

    if (player.die || player.freeze || it.room_id !== player.room_id || it.npc.isDie() || it.left <= 0) {
        player.dash = null;
        return false;
    }

    it.left -= STEP;

    const steps = Math.ceil(CHARGE_SPEED * STEP / STEP_MAX),
        length = CHARGE_SPEED * STEP / steps;

    for (let i = 0; i < steps; i++) {
        const dx = it.npc.x - player.x,
            dy = it.npc.y - player.y,
            distance = Math.hypot(dx, dy);

        if (distance <= CHARGE_REACH) {
            player.dash = null;
            hit(player, it.npc, CHARGE_DAMAGE, 'charge');
            return true;
        }

        const x = player.x,
            y = player.y;

        player.x += dx / distance * length;
        player.y += dy / distance * length;
        player.correctPosition();
        player.direction = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'east' : 'west') : (dy > 0 ? 'south' : 'north');

        // Уперлись в препятствие
        if (Math.hypot(player.x - x, player.y - y) < length * 0.4) {
            player.dash = null;
            break;
        }
    }

    return true;
}


function whirl(player) {
    const room = rooms.get(player.room_id);

    if (camps.contains(room, player)) return 'В лагере не сражаются';

    const enemies = enemiesNear(player, player, WHIRL_RADIUS);

    if (!enemies.length) return 'Рядом нет врага';

    enemies.forEach((npc) => hit(player, npc, WHIRL_DAMAGE, 'whirl'));

    events.room(player.room_id, 'entity', 'whirl', {room_id: player.room_id, id: player.ID});

    return null;
}


/**
 * Скачок прочь от ближайшего врага; без врагов - туда, куда смотрит. Снимает заморозку
 */
function blink(player) {
    const room = rooms.get(player.room_id),
        enemies = enemiesNear(player, player, BLINK_DANGER),
        from = {x: player.x, y: player.y},
        away = enemies.length ?
            Math.atan2(from.y - enemies[0].y, from.x - enemies[0].x) :
            DIRECTIONS[player.direction] || 0;

    // Прямо за спиной может быть стена: из нескольких сторон берем ту, где враги дальше
    let best = null;
    BLINK_TURNS.forEach((turn) => {
        const to = slide(player, away + turn),
            moved = Math.hypot(to.x - from.x, to.y - from.y),
            score = enemies.length ? Math.min(...enemies.map((npc) => Math.hypot(npc.x - to.x, npc.y - to.y))) : moved;

        if (moved >= BLINK_DISTANCE / 3 && (!best || score > best.score + 1)) best = {to, score};
    });

    if (!best) return 'Некуда прыгнуть';

    delete player.effects.freeze;
    Object.assign(player, best.to, {target: false, path: [], changed: true});

    events.room(room.ID, 'entity', 'blink', {
        room_id: room.ID, id: player.ID, x: Math.round(from.x), y: Math.round(from.y),
        to_x: Math.round(player.x), to_y: Math.round(player.y),
    });
    sound_event.add('push-effect', room.ID, player.x, player.y);

    return null;
}


/**
 * Куда герой попадет, если протащить его на длину скачка: препятствия не проходит. Самого героя не двигает
 */
function slide(player, angle) {
    const {x, y} = player,
        steps = Math.ceil(BLINK_DISTANCE / STEP_MAX);

    for (let i = 0; i < steps; i++) {
        player.x += Math.cos(angle) * BLINK_DISTANCE / steps;
        player.y += Math.sin(angle) * BLINK_DISTANCE / steps;
        player.correctPosition();
    }

    const to = {x: player.x, y: player.y};
    Object.assign(player, {x, y});

    return to;
}


function lightning(player) {
    if (camps.contains(rooms.get(player.room_id), player)) return 'В лагере не сражаются';

    const chain = [];
    let next = enemiesNear(player, player, LIGHTNING_RADIUS, true)[0];

    while (next) {
        chain.push(next);
        next = chain.length < LIGHTNING_TARGETS &&
            enemiesNear(player, next, LIGHTNING_JUMP).find((npc) => !chain.includes(npc));
    }

    if (!chain.length) return 'Рядом нет врага';

    chain.forEach((npc, i) => {
        const shot = {a: (chain[i - 1] || player).ID, t: npc.ID, k: 'c'};
        hit(player, npc, LIGHTNING_DAMAGE * Math.pow(LIGHTNING_FADE, i), 'lightning', shot);
    });

    return null;
}


function aimed(player) {
    return shoot(player, AIMED_RADIUS, 1, AIMED_DAMAGE, 'aimed', 'a');
}


function volley(player) {
    return shoot(player, VOLLEY_RADIUS, VOLLEY_TARGETS, VOLLEY_DAMAGE, 'volley', 'g');
}


function shoot(player, radius, count, damage, source, kind) {
    if (camps.contains(rooms.get(player.room_id), player)) return 'В лагере не сражаются';

    const enemies = enemiesNear(player, player, radius, true).slice(0, count);

    if (!enemies.length) return 'Рядом нет врага';

    enemies.forEach((npc) => hit(player, npc, damage, source, {a: player.ID, t: npc.ID, k: kind}));

    return null;
}


/**
 * Враги героя вокруг точки, ближние первыми; с preferSelected выбранная цель идёт первой
 */
function enemiesNear(player, point, radius, preferSelected) {
    const distance = (npc) => Math.hypot(npc.x - point.x, npc.y - point.y),
        selected = preferSelected && player.selectedTargetNpc ? player.selectedTargetNpc() : null;

    return rooms.get(player.room_id).npcs.toArray()
        .filter((npc) => npc.room_id === player.room_id && distance(npc) <= radius && isEnemy(npc, player))
        .sort((a, b) => {
            if (selected) {
                if (a === selected) return -1;
                if (b === selected) return 1;
            }
            return distance(a) - distance(b);
        });
}


function hit(player, npc, damage, source, shot) {
    const weapon = player.weapons[player.currentWeapon];

    player.combatAt = Date.now();
    sound_event.add(weapon.getSound(), npc.room_id, npc.x, npc.y, shot);
    npc.hit(damage * damageMultiplier(player), player, source);
}
