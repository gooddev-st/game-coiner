/**
 * Снаряды дальних атак: искра летит от атакующего к цели, магия - молния с неба в цель. Только картинка, урон считает сервер
 */

export default {add, update, draw, reset};

const FLIGHT = 0.1; // секунд в полете
const TAIL = 0.35; // длина хвоста - доля пути
const CHEST = 30; // px над ногами юнита
const LIGHTNING_JITTER = 7; // px - наибольший излом молнии
const LIGHTNING_HEIGHT = 200; // px - с какой высоты над целью бьет молния

const COLORS = {
    g: '#ffe25a',
    m: '#c77dff',
    h: '#6dea5c',
};

let items = [];


/**
 * @param from - юнит-атакующий
 * @param to - юнит-цель
 * @param kind - 'g' оружие, 'm' магия, 'h' лечение
 */
function add(from, to, kind) {
    if (!from || !to) return;
    items.push({from, to, kind, color: COLORS[kind] || COLORS.g, age: 0, skew: (Math.random() * 2 - 1) * 40});
}


function update(step) {
    items.forEach((item) => item.age += step);
    items = items.filter((item) => item.age < FLIGHT);
}


function draw(camera) {
    if (!items.length) return;

    const context = camera.context;

    context.save();
    context.lineCap = 'round';

    items.forEach((item) => {
        if (item.kind === 'm') return drawLightning(context, item, camera);

        const from = point(item.from, camera),
            to = point(item.to, camera),
            progress = item.age / FLIGHT,
            tail = Math.max(0, progress - TAIL),
            x = from.x + (to.x - from.x) * progress,
            y = from.y + (to.y - from.y) * progress;

        context.strokeStyle = item.color;
        context.shadowColor = item.color;
        context.shadowBlur = 8;
        context.globalAlpha = 0.6;
        context.lineWidth = 3;
        context.beginPath();
        context.moveTo(from.x + (to.x - from.x) * tail, from.y + (to.y - from.y) * tail);
        context.lineTo(x, y);
        context.stroke();

        context.globalAlpha = 1;
        context.fillStyle = '#fff';
        context.beginPath();
        context.arc(x, y, 3, 0, 2 * Math.PI);
        context.fill();
    });

    context.restore();
}


/**
 * Магия - молния с неба в цель: ломаная сверху вниз, каждый кадр новая, гаснет к концу; в точке удара вспышка
 */
function drawLightning(context, item, camera) {
    const to = point(item.to, camera),
        // начало над целью, чуть в сторону - молния бьет наискось
        fromX = to.x + item.skew,
        fromY = to.y - LIGHTNING_HEIGHT,
        dx = to.x - fromX,
        dy = to.y - fromY,
        segments = Math.round(LIGHTNING_HEIGHT / 14);

    context.beginPath();
    context.moveTo(fromX, fromY);
    for (let i = 1; i < segments; i++) {
        const k = i / segments;
        context.lineTo(fromX + dx * k + (Math.random() * 2 - 1) * LIGHTNING_JITTER, fromY + dy * k);
    }
    context.lineTo(to.x, to.y);

    context.globalAlpha = 1 - item.age / FLIGHT * 0.6;
    context.lineJoin = 'round';

    // свечение
    context.strokeStyle = item.color;
    context.shadowColor = item.color;
    context.shadowBlur = 12;
    context.lineWidth = 4;
    context.stroke();

    // яркая сердцевина
    context.strokeStyle = '#fff';
    context.shadowBlur = 0;
    context.lineWidth = 1.5;
    context.stroke();

    // вспышка в цели
    context.fillStyle = item.color;
    context.shadowColor = item.color;
    context.shadowBlur = 16;
    context.beginPath();
    context.arc(to.x, to.y, 7, 0, 2 * Math.PI);
    context.fill();
}


function point(unit, camera) {
    return {
        x: unit.x + unit.width / 2 - camera.x,
        y: unit.y - CHEST - camera.y,
    };
}


function reset() {
    items = [];
}
