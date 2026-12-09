/**
 * Снаряды дальних атак: искра летит от атакующего к цели, магия - молния с неба в цель,
 * лечение - сплошной зеленый луч с перетекающим свечением, листья на цель и свечение под ногами лекаря. Только картинка, урон считает сервер
 */

export default {add, update, draw, drawGround, reset};

const FLIGHT = 0.1; // секунд в полете
const TAIL = 0.35; // длина хвоста - доля пути
const CHEST = 30; // px над ногами юнита
const HEAD = 22; // px от верха кадра персонажа до середины головы
const LEAF_START = 35; // px над головой цели, откуда начинают падать листья
const LIGHTNING_JITTER = 7; // px - наибольший излом молнии
const LIGHTNING_HEIGHT = 200; // px - с какой высоты над целью бьет молния
// Луч горит, пока лекарь в позе лечения: опустил руку - луч сразу гаснет.
// Каждое лечение (у Curezzler ~раз в 0,5 с) продлевает его на BEAM_HOLD - запас, если поза не пришла
const BEAM_HOLD = 0.8; // секунд луч держится после последнего лечения
const BEAM_POSE_GRACE = 0.2; // секунд в начале не смотрим на позу: она может прийти на кадр позже события
const BEAM_FADE_IN = 0.1; // секунд разгорается
const BEAM_FADE_OUT = 0.25; // секунд гаснет в конце
const BEAM_FLOW_SPEED = 160; // px/с - как быстро свечение перетекает от лекаря к цели
const AURA_RX = 26; // px - полуоси свечения под ногами лекаря
const AURA_RY = 10;
const LEAF_TIME = 1.1; // секунд падает лист - от высоты над головой до земли
const LEAVES = 6; // листьев за одно лечение
const LEAF_COLORS = ['#3fbf3f', '#6dea5c', '#9be36b', '#2e9e46'];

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

    if (kind === 'h') return addHeal(from, to);

    items.push({from, to, kind, color: COLORS[kind] || COLORS.g, age: 0, life: FLIGHT, skew: (Math.random() * 2 - 1) * 40});
}


/**
 * Лечение: луч от лекаря (если лечит не себя) и листья, падающие на цель.
 * Луч один на пару лекарь-цель: новое лечение продлевает его, а не рисует новый
 */
function addHeal(from, to) {
    if (from !== to) hold('beam', from, to);
    // Свечение под лекарем - и когда лечит себя
    hold('aura', from, from);

    for (let i = 0; i < LEAVES; i++) {
        items.push({
            to,
            kind: 'leaf',
            // запаздывание, чтобы листья сыпались, а не падали разом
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

        // Лекарь вышел из позы лечения (ушел, переключился на атаку) - луч и свечение гаснут вслед за ним
        if (
            (item.kind === 'beam' || item.kind === 'aura') &&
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
        if (item.kind === 'beam') return drawBeam(context, item, camera);
        if (item.kind === 'leaf') return drawLeaf(context, item, camera);
        if (item.kind === 'aura') return; // рисуется под юнитами, drawGround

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


/**
 * Луч лечения: от головы лекаря к голове цели. Сплошная зеленая основа, по ней от лекаря к цели
 * непрерывно перетекают светлые сгустки (бегущий пунктир); горит, пока идет лечение
 */
function drawBeam(context, item, camera) {
    const from = headPoint(item.from, camera),
        to = headPoint(item.to, camera),
        fade = holdFade(item),
        flow = item.age * BEAM_FLOW_SPEED;

    context.beginPath();
    context.moveTo(from.x, from.y);
    context.lineTo(to.x, to.y);

    // основа
    context.globalAlpha = 0.45 * fade;
    context.strokeStyle = COLORS.h;
    context.shadowColor = COLORS.h;
    context.shadowBlur = 20;
    context.lineWidth = 16;
    context.stroke();

    // широкие сгустки свечения; отрицательный сдвиг - бегут от начала линии к концу, то есть к цели
    context.globalAlpha = 0.8 * fade;
    context.setLineDash([22, 18]);
    context.lineDashOffset = -flow;
    context.lineWidth = 11;
    context.stroke();

    // светлая сердцевина сгустков - короче и быстрее, чтобы свечение переливалось
    context.globalAlpha = fade;
    context.strokeStyle = '#eaffe0';
    context.shadowBlur = 6;
    context.setLineDash([10, 30]);
    context.lineDashOffset = -flow * 1.3;
    context.lineWidth = 5;
    context.stroke();

    context.setLineDash([]);
}


/**
 * Лист: падает с высоты над головой цели до земли (ног цели), покачивается, вертится и у земли гаснет
 */
function drawLeaf(context, item, camera) {
    if (item.age < 0) return;

    const head = headPoint(item.to, camera),
        start = head.y - LEAF_START,
        ground = item.to.y - camera.y,
        t = item.age / item.life,
        x = head.x + item.dx + Math.sin(item.phase + item.age * 8) * item.sway,
        y = start + (ground - start) * t;

    context.save();
    context.translate(x, y);
    context.rotate(item.phase + item.spin * item.age);
    context.globalAlpha = t < 0.85 ? 1 : (1 - t) / 0.15;
    context.shadowBlur = 0;
    context.fillStyle = item.color;
    context.beginPath();
    context.ellipse(0, 0, 5, 2.5, 0, 0, 2 * Math.PI);
    context.fill();
    // прожилка
    context.strokeStyle = 'rgba(20,80,20,0.6)';
    context.lineWidth = 0.7;
    context.beginPath();
    context.moveTo(-5, 0);
    context.lineTo(5, 0);
    context.stroke();
    context.restore();
}


function point(unit, camera) {
    return {
        x: unit.x + unit.width / 2 - camera.x,
        y: unit.y - CHEST - camera.y,
    };
}


/**
 * Под юнитами (до их отрисовки): свечение под ногами лечащих
 */
function drawGround(camera) {
    const context = camera.context;

    items.forEach((item) => {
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
