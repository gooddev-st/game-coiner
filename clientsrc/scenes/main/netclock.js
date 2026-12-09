/**
 * Время сервера на клиенте и задержка отрисовки юнитов.
 * Юнитов рисуем в прошлом, между двумя полученными снимками: так неровная доставка пакетов не видна.
 * Задержка подстраивается под разброс времени доставки
 */

// Как часто сервер рассылает состояние, мс
const SEND_INTERVAL = 1000 / 30;

export default {sample, update, renderTime, heroRenderTime, delay, reset, SEND_INTERVAL};

const MIN_DELAY = 2 * SEND_INTERVAL;
const MAX_DELAY = 400;
// Свой герой отстает меньше: иначе управление становится вязким
const HERO_MAX_DELAY = 100;

// Насколько быстро меняем задержку, мс за мс: плавно, чтобы движение не дергалось
const DELAY_CHANGE_RATE = 0.1;

// Разница часов клиента и сервера вместе с минимальной сетевой задержкой
let offset = null;

// Насколько пакеты опаздывают сверх минимальной задержки
let jitter = 0;

let currentDelay = MIN_DELAY,
    lastUpdate = null;


/**
 * Пакет с временем сервера t пришел только что
 */
function sample(t) {
    const d = performance.now() - t;

    // Быстрее прежнего - новая точка отсчета; медленнее - очень плавно подтягиваемся (сеть стала медленнее насовсем)
    if (offset === null || d < offset) {
        offset = d;
    }
    else {
        offset += (d - offset) * 0.001;
    }

    const late = d - offset;
    jitter = late > jitter ? late : jitter + (late - jitter) * 0.01;
}


/**
 * Раз в кадр: ведем задержку к нужной
 */
function update() {
    const now = performance.now(),
        dt = lastUpdate === null ? 0 : now - lastUpdate;
    lastUpdate = now;

    const target = Math.min(MAX_DELAY, Math.max(MIN_DELAY, jitter + 2 * SEND_INTERVAL)),
        maxChange = dt * DELAY_CHANGE_RATE;

    currentDelay += Math.max(-maxChange, Math.min(maxChange, target - currentDelay));
}


function renderTime() {
    return offset === null ? -Infinity : performance.now() - offset - currentDelay;
}


function heroRenderTime() {
    return offset === null ? -Infinity : performance.now() - offset - Math.min(currentDelay, HERO_MAX_DELAY);
}


function delay() {
    return currentDelay;
}


function reset() {
    offset = null;
    jitter = 0;
    currentDelay = MIN_DELAY;
    lastUpdate = null;
}
