/**
 * Просвечивание: высокий предмет, за которым стоит герой, моб или житель, плавно становится полупрозрачным.
 * Предмет участвует, если у него есть bounds() - границы рисунка в координатах мира
 */
export default {update, draw, reset};

const ALPHA = 0.4,
    // Как быстро меняется прозрачность, долей в секунду
    SPEED = 4,
    // Тело юнита относительно середины ног
    BODY_HALF = 11, BODY_TOP = 72, BODY_BOTTOM = 4,
    // Какая часть тела должна быть закрыта
    COVERED = 0.35,
    // Низкие предметы никого не прячут
    MIN_HEIGHT = 40;

let alphas = new Map(),
    last = 0;


/**
 * @param list - отрисовка кадра по глубине: [{y, item}]
 * @param units - юниты комнаты
 */
function update(list, units, camera) {
    const now = performance.now(),
        step = Math.min(0.1, (now - last) / 1000) * SPEED,
        bodies = units.filter((unit) => !unit.dying && inView(bodyOf(unit), camera)).map((unit) => ({y: unit.y, box: bodyOf(unit)})),
        next = new Map();

    last = now;

    list.forEach(({y, item}) => {
        if (!item.bounds) return;

        const box = item.bounds();
        if (!box || box.bottom - box.top < MIN_HEIGHT || !inView(box, camera)) return;

        const hides = bodies.some((body) => body.y < y && covered(body.box, box) >= COVERED),
            was = alphas.has(item) ? alphas.get(item) : 1,
            alpha = hides ? Math.max(ALPHA, was - step) : Math.min(1, was + step);

        if (alpha < 1) next.set(item, alpha);
    });

    alphas = next;
}


function draw(item, camera) {
    const alpha = alphas.get(item);

    if (alpha === undefined) {
        item.draw(camera);
        return;
    }

    const context = camera.context;

    context.save();
    context.globalAlpha = alpha;
    item.draw(camera);
    context.restore();
}


function bodyOf(unit) {
    const x = unit.x + unit.width / 2;

    return {left: x - BODY_HALF, right: x + BODY_HALF, top: unit.y - BODY_TOP, bottom: unit.y - BODY_BOTTOM};
}


function covered(body, box) {
    const width = Math.min(body.right, box.right) - Math.max(body.left, box.left),
        height = Math.min(body.bottom, box.bottom) - Math.max(body.top, box.top);

    return width > 0 && height > 0 ? width * height / ((body.right - body.left) * (body.bottom - body.top)) : 0;
}


function inView(box, camera) {
    return box.right > camera.x && box.left < camera.x + camera.width &&
        box.bottom > camera.y && box.top < camera.y + camera.height;
}


function reset() {
    alphas = new Map();
}
