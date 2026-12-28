/**
 * Клик или тап по сундуку (лагерь, Лабиринт) или подаркам под ёлкой: открыть, а если герой далеко - сначала подойти
 */

import events from '../../events.js'
import followTarget from './follow_target.js'
import campChest from './campchest.js'
import campZones from './camps.js'
import roomFeatures from './roomfeatures.js'
import newYear from './newyear.js'
import hero from './hero.js'
import {anyOpen} from './ui/modal.js'


export default {start, hitAt, open, update, cancel};

const WALK_TIME = 12000, // мс: не дошел - забываем
    // Сундук героя открывается, когда герой подошел к нему, а не на входе в лагерь
    CAMP_CHEST_DISTANCE = 120,
    // Сервер открывает сундук Лабиринта со 180 px
    LABIRINT_DISTANCE = 170,
    DIRECTIONS = ['left', 'up', 'right', 'down'];

let started = false,
    pending = null;


function start() {
    if (started) return;
    started = true;

    // Игрок повел героя сам
    events.on('keydown', (_, name) => { if (DIRECTIONS.includes(name)) cancel(); });
    events.on('controllerReset', cancel);
}


/**
 * @returns {{event, data, x, y, near}|null} сундук или подарок в точке мира
 */
function hitAt(x, y) {
    if (campChest.hit(x, y)) {
        const spot = campChest.pos();
        return {
            event: 'chest-open', data: {}, x: spot.x, y: spot.y,
            near: (unit) => campZones.contains(unit) &&
                Math.hypot(unit.x + unit.width / 2 - spot.x, unit.y - unit.height / 2 - spot.y) <= CAMP_CHEST_DISTANCE,
        };
    }

    const chest = roomFeatures.hitChest(x, y);
    if (!chest) return newYear.giftAt(x, y);

    return {
        event: 'labirint-chest', data: chest.id, x: chest.x, y: chest.y,
        near: (unit) => Math.hypot(unit.x + unit.width / 2 - chest.x, unit.y - unit.height / 2 - chest.y) <= LABIRINT_DISTANCE,
    };
}


/**
 * @returns {boolean} true - герой рядом, запрос отправлен; false - герой пошел к сундуку
 */
function open(chest) {
    cancel();

    if (isNear(chest)) {
        events.add(chest.event, chest.data);
        return true;
    }

    pending = {chest, until: Date.now() + WALK_TIME};
    followTarget.reset();
    followTarget.send(chest);
    return false;
}


// Каждый шаг сцены: дошел - открываем, иначе напоминаем серверу цель
function update() {
    if (!pending) return;

    if (Date.now() > pending.until || anyOpen() || !hero.unit || hero.unit.data.health <= 0) return cancel();

    const chest = pending.chest;
    if (!isNear(chest)) return followTarget.send(chest);

    cancel();
    events.add(chest.event, chest.data);
}


function cancel() {
    pending = null;
}


// По серверному положению: нарисованный герой может его опережать
function isNear(chest) {
    return !!hero.unit && chest.near(hero.unit.data);
}
