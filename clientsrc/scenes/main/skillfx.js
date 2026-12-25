/**
 * Следы умений героев: полоса за рывком, круговой взмах вихря, вспышки на концах скачка. Только картинка, урон считает сервер
 */

export default {add, update, draw, reset};

const LIFE = {charge: 0.45, whirl: 0.4, blink: 0.5}, // секунд
    CHEST = 28, // px над ногами
    RADIUS = 105,
    SQUASH = 0.65,
    BLADES = 3;

const DRAW = {charge: drawCharge, whirl: drawWhirl, blink: drawBlink};

let items = [];


function add(unit, kind, data) {
    if (unit && LIFE[kind]) items.push(Object.assign({unit, kind, age: 0, x: unit.x, y: unit.y}, data));
}


function update(step) {
    items.forEach((item) => item.age += step);
    items = items.filter((item) => item.age < LIFE[item.kind]);
}


function draw(camera) {
    const context = camera.context;

    items.forEach((item) => {
        const left = 1 - item.age / LIFE[item.kind];

        context.save();
        context.globalAlpha = left;
        context.lineCap = 'round';
        DRAW[item.kind](context, camera, item, left);
        context.restore();
    });
}


function point(camera, unit, x, y) {
    return {x: x - camera.x + unit.width / 2, y: y - camera.y - CHEST};
}


function drawCharge(context, camera, item, left) {
    const from = point(camera, item.unit, item.x, item.y),
        to = point(camera, item.unit, item.unit.x, item.unit.y),
        gradient = context.createLinearGradient(from.x, from.y, to.x, to.y);

    gradient.addColorStop(0, 'rgba(255,140,40,0)');
    gradient.addColorStop(1, 'rgba(255,200,90,.9)');
    context.strokeStyle = gradient;

    [[0, 10], [-12, 4], [12, 4]].forEach(([shift, width]) => {
        context.lineWidth = width * left;
        context.beginPath();
        context.moveTo(from.x, from.y + shift);
        context.lineTo(to.x, to.y + shift);
        context.stroke();
    });
}


function drawWhirl(context, camera, item, left) {
    const {x, y} = point(camera, item.unit, item.unit.x, item.unit.y),
        turn = (1 - left) * 2.4 * Math.PI,
        radius = RADIUS * Math.min(1, 0.5 + (1 - left) * 1.5);

    for (let i = 0; i < BLADES; i++) {
        const start = turn + i * 2 * Math.PI / BLADES;

        [['rgba(120,190,255,.55)', 14], ['rgba(255,255,255,.95)', 4]].forEach(([color, width]) => {
            context.strokeStyle = color;
            context.lineWidth = width;
            context.beginPath();
            context.ellipse(x, y, radius, radius * SQUASH, 0, start, start + 1.3);
            context.stroke();
        });
    }
}


function drawBlink(context, camera, item, left) {
    const from = point(camera, item.unit, item.x, item.y),
        to = point(camera, item.unit, item.to_x, item.to_y),
        spread = 1 - left;

    context.strokeStyle = 'rgba(190,130,255,.6)';
    context.lineWidth = 6 * left;
    context.beginPath();
    context.moveTo(from.x, from.y);
    context.lineTo(to.x, to.y);
    context.stroke();

    // На старте кольцо расходится, на финише сходится
    [[from, 10 + 35 * spread], [to, 10 + 35 * left]].forEach(([p, radius]) => {
        context.strokeStyle = 'rgba(200,150,255,.95)';
        context.lineWidth = 4;
        context.beginPath();
        context.ellipse(p.x, p.y, radius, radius * 1.3, 0, 0, 2 * Math.PI);
        context.stroke();
    });
}


function reset() {
    items = [];
}
