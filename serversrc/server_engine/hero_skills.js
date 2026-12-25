/**
 * Умения героя, которым нужна цель или движение: рывок и вихрь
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
    WHIRL_RADIUS = 110, WHIRL_DAMAGE = 90;

const SKILLS = {charge, whirl};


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

    const found = room.npcs.nearest(player.room_id, player.x, player.y, isEnemy, player);
    if (!found || found.distance > CHARGE_RADIUS) return 'Рядом нет врага';

    player.dash = {npc: room.npcs.get(found.id), room_id: player.room_id, left: CHARGE_TIME};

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

    const enemies = room.npcs.toArray().filter((npc) => npc.room_id === player.room_id && isEnemy(npc, player) &&
        Math.hypot(npc.x - player.x, npc.y - player.y) <= WHIRL_RADIUS);

    if (!enemies.length) return 'Рядом нет врага';

    enemies.forEach((npc) => hit(player, npc, WHIRL_DAMAGE, 'whirl'));

    events.room(player.room_id, 'entity', 'whirl', {room_id: player.room_id, id: player.ID});

    return null;
}


function hit(player, npc, damage, source) {
    const weapon = player.weapons[player.currentWeapon];

    player.combatAt = Date.now();
    sound_event.add(weapon.getSound(), npc.room_id, npc.x, npc.y);
    npc.hit(damage * damageMultiplier(player), player, source);
}
