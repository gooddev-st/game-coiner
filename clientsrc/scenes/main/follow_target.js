/**
 * Точка, за которой идет герой, пока зажата мышь или палец.
 * Ту же точку повторно не шлем, но раз в REPEAT_TIME напоминаем: сервер мог сбросить цель
 */

import events from '../../events.js'


export default {send, reset};

const MIN_SHIFT = 2; // пикселей мира: меньший сдвиг считаем той же точкой
const REPEAT_TIME = 1000; // мс

let last = null;


function send(pos) {
    const x = Math.round(pos.x),
        y = Math.round(pos.y),
        now = Date.now();

    if (
        last && now - last.time < REPEAT_TIME &&
        Math.abs(x - last.x) < MIN_SHIFT && Math.abs(y - last.y) < MIN_SHIFT
    ) return;

    last = {x, y, time: now};
    events.add('hero-target', {x, y});
}


function reset() {
    last = null;
}
