/**
 * Снаряды дальних атак: искра летит от атакующего к цели. Только картинка, урон считает сервер
 */

export default {add, update, draw, reset};

const FLIGHT = 0.1; // секунд в полете
const TAIL = 0.35; // длина хвоста - доля пути
const CHEST = 30; // px над ногами юнита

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
    items.push({from, to, color: COLORS[kind] || COLORS.g, age: 0});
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


function point(unit, camera) {
    return {
        x: unit.x + unit.width / 2 - camera.x,
        y: unit.y - CHEST - camera.y,
    };
}


function reset() {
    items = [];
}
