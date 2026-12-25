/**
 * Снаряды дальних атак: искра летит от атакующего к цели, магия - молния с неба в цель,
 * лечение - световая зеленая дорожка по земле от лекаря к цели, листья, взлетающие от ног цели, и свечение под ногами лекаря. Только картинка, урон считает сервер
 */

export default {add, update, draw, drawGround, reset};

const FLIGHT = 0.1; // секунд в полете
const TAIL = 0.35; // длина хвоста - доля пути
const CHEST = 30; // px над ногами юнита
const CHAIN_LIFE = 0.35; // секунд горит звено цепной молнии
const HEAD = 22; // px от верха кадра персонажа до середины головы
const LEAF_TOP = 35; // px над головой цели, докуда взлетают листья
const LIGHTNING_JITTER = 7; // px - наибольший излом молнии
const LIGHTNING_HEIGHT = 200; // px - с какой высоты над целью бьет молния
// Дорожка горит, пока лекарь в позе лечения: опустил руку - сразу гаснет.
// Каждое лечение (у Curezzler ~раз в 0,5 с) продлевает ее на BEAM_HOLD - запас, если поза не пришла
const BEAM_HOLD = 0.8; // секунд дорожка держится после последнего лечения
const BEAM_POSE_GRACE = 0.2; // секунд в начале не смотрим на позу: она может прийти на кадр позже события
const BEAM_FADE_IN = 0.1; // секунд разгорается
const BEAM_FADE_OUT = 0.25; // секунд гаснет в конце
const PATH_WIDTH = 34; // px - ширина дорожки на земле (тень под юнитом - 40)
const PATH_SQUASH = 0.5; // во сколько раз дорожка сплющена по высоте, как тень
const PATH_BREATH_SPEED = 4; // рад/с - как часто полоса «дышит» шириной и яркостью
const PATH_LEAVES = 14; // светящихся листьев на дорожке
const PATH_LEAF_SPEED = 170; // px/с - средняя скорость листа от лекаря к цели
// Листья на дорожке: цвет листа и его свечения - от травяного и изумрудного до мятного и лаймового
const PATH_LEAF_COLORS = [
    ['#3fbf3f', '#b8ff8a'],
    ['#6dea5c', '#e6ffb0'],
    ['#9be36b', '#f4ffc0'],
    ['#2e9e46', '#8dffb0'],
    ['#1fd17a', '#b0fff0'],
    ['#c6f03a', '#f8ffc0'],
];
const AURA_RX = 26; // px - полуоси свечения под ногами лекаря
const AURA_RY = 10;
const LEAF_TIME = 1.1; // секунд летит лист - от земли до высоты над головой
const LEAVES = 6; // листьев за одно лечение
const LEAF_COLORS = ['#3fbf3f', '#6dea5c', '#9be36b', '#2e9e46'];

const COLORS = {
    g: '#ffe25a',
    m: '#c77dff',
    h: '#6dea5c',
    a: '#ff9a3c',
    c: '#7fd4ff',
};

let items = [];


/**
 * @param from - юнит-атакующий
 * @param to - юнит-цель
 * @param kind - 'g' оружие, 'm' магия, 'h' лечение, 'a' меткий выстрел, 'c' звено цепной молнии
 */
function add(from, to, kind) {
    if (!from || !to) return;

    if (kind === 'h') return addHeal(from, to);

    items.push({from, to, kind, color: COLORS[kind] || COLORS.g, age: 0, life: kind === 'c' ? CHAIN_LIFE : FLIGHT, skew: (Math.random() * 2 - 1) * 40});
}


/**
 * Лечение: дорожка от лекаря (если лечит не себя) и листья, взлетающие от ног цели.
 * Дорожка одна на пару лекарь-цель: новое лечение продлевает ее, а не рисует новую
 */
function addHeal(from, to) {
    if (from !== to) hold('path', from, to);
    // Свечение под лекарем - и когда лечит себя
    hold('aura', from, from);

    for (let i = 0; i < LEAVES; i++) {
        items.push({
            to,
            kind: 'leaf',
            // запаздывание, чтобы листья поднимались один за другим, а не разом
            age: -Math.random() * 0.25,
            life: LEAF_TIME,
            dx: (Math.random() * 2 - 1) * 18,
            sway: 4 + Math.random() * 5,
            phase: Math.random() * 2 * Math.PI,
            spin: (Math.random() * 2 - 1) * 6,
            color: LEAF_COLORS[i % LEAF_COLORS.length],
        });
    }
}


/**
 * Длительный эффект пары from-to: есть - продлеваем, нет - заводим
 */
function hold(kind, from, to) {
    const item = items.find((it) => it.kind === kind && it.from === from && it.to === to);

    if (item) item.life = item.age + BEAM_HOLD;
    else items.push({from, to, kind, age: 0, life: BEAM_HOLD});
}


/**
 * Разгорается в начале, гаснет, только когда лечение кончилось
 */
function holdFade(item) {
    return Math.max(0, Math.min(1, item.age / BEAM_FADE_IN, (item.life - item.age) / BEAM_FADE_OUT));
}


function update(step) {
    items.forEach((item) => {
        item.age += step;

        // Лекарь вышел из позы лечения (ушел, переключился на атаку) - дорожка и свечение гаснут вслед за ним
        if (
            (item.kind === 'path' || item.kind === 'aura') &&
            item.age > BEAM_POSE_GRACE &&
            item.from.state !== 'heal' &&
            item.life - item.age > BEAM_FADE_OUT
        ) {
            item.life = item.age + BEAM_FADE_OUT;
        }
    });
    items = items.filter((item) => item.age < item.life);
}


function draw(camera) {
    if (!items.length) return;

    const context = camera.context;

    context.save();
    context.lineCap = 'round';

    items.forEach((item) => {
        if (item.kind === 'm') return drawLightning(context, item, camera);
        if (item.kind === 'c') return drawChain(context, item, camera);
        if (item.kind === 'path') return; // дорожка - на земле, drawGround
        if (item.kind === 'leaf') return drawLeaf(context, item, camera);
        if (item.kind === 'aura') return; // рисуется под юнитами, drawGround

        const from = point(item.from, camera),
            to = point(item.to, camera),
            progress = item.age / FLIGHT,
            tail = Math.max(0, progress - TAIL),
            x = from.x + (to.x - from.x) * progress,
            y = from.y + (to.y - from.y) * progress,
            scale = item.kind === 'a' ? 2.2 : 1;

        context.strokeStyle = item.color;
        context.shadowColor = item.color;
        context.shadowBlur = 8 * scale;
        context.globalAlpha = 0.6;
        context.lineWidth = 3 * scale;
        context.beginPath();
        context.moveTo(from.x + (to.x - from.x) * tail, from.y + (to.y - from.y) * tail);
        context.lineTo(x, y);
        context.stroke();

        context.globalAlpha = 1;
        context.fillStyle = '#fff';
        context.beginPath();
        context.arc(x, y, 3 * scale, 0, 2 * Math.PI);
        context.fill();
    });

    context.restore();
}


/**
 * Звено цепной молнии: ломаная от предыдущей цели к следующей, каждый кадр новая
 */
function drawChain(context, item, camera) {
    const from = point(item.from, camera),
        to = point(item.to, camera),
        dx = to.x - from.x,
        dy = to.y - from.y,
        length = Math.hypot(dx, dy) || 1,
        segments = Math.max(2, Math.round(length / 14));

    context.beginPath();
    context.moveTo(from.x, from.y);
    for (let i = 1; i < segments; i++) {
        const k = i / segments,
            shift = (Math.random() * 2 - 1) * LIGHTNING_JITTER;
        context.lineTo(from.x + dx * k - dy / length * shift, from.y + dy * k + dx / length * shift);
    }
    context.lineTo(to.x, to.y);

    context.globalAlpha = 1 - item.age / item.life * 0.7;
    context.lineJoin = 'round';

    [[item.color, 12, 5], ['#fff', 0, 1.5]].forEach(([color, blur, width]) => {
        context.strokeStyle = color;
        context.shadowColor = color;
        context.shadowBlur = blur;
        context.lineWidth = width;
        context.stroke();
    });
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


/**
 * Дорожка лечения: по земле от ног лекаря к ногам цели, чуть уже тени под ногами; сплющена по высоте,
 * как тень (лежит на земле). Зеленая полоса мягко «дышит», по ней к цели летят светящиеся листья; горит, пока идет лечение
 */
function drawPath(context, item, camera) {
    const from = groundPoint(item.from, camera),
        to = groundPoint(item.to, camera),
        fade = holdFade(item),
        breath = Math.sin(item.age * PATH_BREATH_SPEED);

    context.save();
    context.lineCap = 'round';
    // Рисуем в растянутых по высоте координатах и сжимаем обратно: поперек дорожка вдвое тоньше по вертикали
    context.scale(1, PATH_SQUASH);

    context.beginPath();
    context.moveTo(from.x, from.y / PATH_SQUASH);
    context.lineTo(to.x, to.y / PATH_SQUASH);

    // полоса
    context.globalAlpha = (0.42 + 0.08 * breath) * fade;
    context.strokeStyle = '#2fbf3a';
    context.shadowColor = COLORS.h;
    context.shadowBlur = 14;
    context.lineWidth = PATH_WIDTH * (1 + 0.08 * breath);
    context.stroke();

    // светлая середина
    context.globalAlpha = (0.5 + 0.15 * breath) * fade;
    context.strokeStyle = COLORS.h;
    context.shadowBlur = 8;
    context.lineWidth = PATH_WIDTH * 0.4;
    context.stroke();

    context.restore();

    drawPathLeaves(context, item, from, to, fade);
}


/**
 * Листья на дорожке: летят к цели, вертятся и светятся (мерцает свечение); у лекаря появляются, у цели гаснут
 */
function drawPathLeaves(context, item, from, to, fade) {
    const dx = to.x - from.x,
        dy = (to.y - from.y) / PATH_SQUASH,
        length = Math.hypot(dx, dy);
    if (length < 1) return;

    if (!item.leaves) {
        item.leaves = [];
        for (let i = 0; i < PATH_LEAVES; i++) {
            item.leaves.push({
                start: i / PATH_LEAVES,
                speed: PATH_LEAF_SPEED * (0.7 + Math.random() * 0.6),
                offset: (Math.random() * 2 - 1) * PATH_WIDTH * 0.35,
                scale: 1 + Math.random() * 0.4,
                phase: Math.random() * Math.PI * 2,
                spin: (Math.random() < 0.5 ? -1 : 1) * (3 + Math.random() * 4),
                colors: PATH_LEAF_COLORS[Math.floor(Math.random() * PATH_LEAF_COLORS.length)],
            });
        }
    }

    // поперек дорожки (в растянутых координатах) - единичный вектор
    const nx = -dy / length,
        ny = dx / length;

    item.leaves.forEach((leaf) => {
        const t = (leaf.start + item.age * leaf.speed / length) % 1,
            ends = Math.min(1, t / 0.1, (1 - t) / 0.2),
            twinkle = 0.6 + 0.4 * Math.sin(item.age * 9 + leaf.phase),
            x = from.x + dx * t + nx * leaf.offset,
            y = from.y + (dy * t + ny * leaf.offset) * PATH_SQUASH;

        context.save();
        context.translate(x, y);

        // ореол
        context.globalAlpha = 0.45 * twinkle * ends * fade;
        context.fillStyle = leaf.colors[1];
        context.shadowColor = leaf.colors[1];
        context.shadowBlur = 10;
        context.beginPath();
        context.arc(0, 0, 6 * leaf.scale, 0, 2 * Math.PI);
        context.fill();

        context.rotate(leaf.phase + leaf.spin * item.age);
        context.scale(leaf.scale, leaf.scale);
        context.globalAlpha = ends * fade;
        context.shadowBlur = 6 * twinkle;
        leafShape(context, leaf.colors[0]);
        context.restore();
    });
}


/**
 * Лист с прожилкой в точке (0, 0)
 */
function leafShape(context, color) {
    context.fillStyle = color;
    context.beginPath();
    context.ellipse(0, 0, 5, 2.5, 0, 0, 2 * Math.PI);
    context.fill();

    context.shadowBlur = 0;
    context.strokeStyle = 'rgba(20,80,20,0.6)';
    context.lineWidth = 0.7;
    context.beginPath();
    context.moveTo(-5, 0);
    context.lineTo(5, 0);
    context.stroke();
}


/**
 * Лист: взлетает от земли (ног цели) до высоты над головой, покачивается, вертится и наверху гаснет
 */
function drawLeaf(context, item, camera) {
    if (item.age < 0) return;

    const head = headPoint(item.to, camera),
        top = head.y - LEAF_TOP,
        ground = item.to.y - camera.y,
        t = item.age / item.life,
        x = head.x + item.dx + Math.sin(item.phase + item.age * 8) * item.sway,
        y = ground + (top - ground) * t;

    context.save();
    context.translate(x, y);
    context.rotate(item.phase + item.spin * item.age);
    context.globalAlpha = t < 0.85 ? 1 : (1 - t) / 0.15;
    context.shadowBlur = 0;
    leafShape(context, item.color);
    context.restore();
}


function point(unit, camera) {
    return {
        x: unit.x + unit.width / 2 - camera.x,
        y: unit.y - CHEST - camera.y,
    };
}


/**
 * Под юнитами (до их отрисовки): дорожки лечения и свечение под ногами лечащих
 */
function drawGround(camera) {
    const context = camera.context;

    items.forEach((item) => {
        if (item.kind === 'path') return drawPath(context, item, camera);
        if (item.kind !== 'aura') return;

        const x = item.from.x + item.from.width / 2 - camera.x,
            y = item.from.y - camera.y;

        context.save();
        context.translate(x, y);
        // круглое пятно, сплющенное в эллипс - как тень на земле
        context.scale(1, AURA_RY / AURA_RX);

        const gradient = context.createRadialGradient(0, 0, 0, 0, 0, AURA_RX);
        gradient.addColorStop(0, 'rgba(160,255,140,0.75)');
        gradient.addColorStop(0.5, 'rgba(90,220,90,0.45)');
        gradient.addColorStop(1, 'rgba(60,200,80,0)');

        context.globalAlpha = holdFade(item);
        context.fillStyle = gradient;
        context.beginPath();
        context.arc(0, 0, AURA_RX, 0, 2 * Math.PI);
        context.fill();
        context.restore();
    });
}


function groundPoint(unit, camera) {
    return {
        x: unit.x + unit.width / 2 - camera.x,
        y: unit.y - camera.y,
    };
}


/**
 * Середина головы: от верха кадра персонажа
 */
function headPoint(unit, camera) {
    const height = unit.character ? unit.character.height : 64;

    return {
        x: unit.x + unit.width / 2 - camera.x,
        y: unit.y - height + HEAD - camera.y,
    };
}


function reset() {
    items = [];
}
