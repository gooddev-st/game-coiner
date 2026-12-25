/**
 * Новогоднее оформление: ёлки, снеговики и подарки на картах, гирлянда над игрой. Снег - в atmosphere.js.
 * Столкновений нет, кликаются только подарки под ёлкой: раз в день их выдаёт сервер (serversrc/server_engine/newyear.js). Сроки - window.NEW_YEAR в game.html (там же украшен экран загрузки)
 */

export default {active, inSeason, enabled, setEnabled, setRoom, items, snowIn, giftAt, giftReady, giftPoints, setGiftDay, dressed};

import charactersLpc from '../../characters_lpc';

const KEY = 'coiner_newyear',
    CHECK_EVERY = 1000, // мс
    // Где идёт снег; в пещерах, подземных и адских пределах его нет
    SNOW_ROOMS = ['start', 'forest', 'glade', 'desert', 'sea', 'paradise', 'pandora', 'finish'],
    // Где украшена и сама карта, а не только лагерь
    DECOR_ROOMS = ['start', 'forest', 'glade', 'desert', 'paradise', 'pandora'],
    // Кому на праздник надеваем колпак
    HATS = ['prof', 'doc'],
    // Сервер выдаёт подарок со 140 px от ёлки
    GIFT_DISTANCE = 120,
    CELL = 520, // px: по одному украшению примерно на такой квадрат
    EDGE = 70,
    LIGHTS = ['#ff5148', '#ffd23f', '#4fc3ff', '#7dff6a', '#ff8af0'],
    // Заготовки рисуем вдвое крупнее: на телефонах плотный экран
    SCALE = 2;

const motionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

let checkedAt = -Infinity,
    activeNow = false,
    props = [],
    trees = [],
    // День последнего подарка по Москве, ГГГГММДД; null - сервер ещё не сообщил
    giftDay = null;


function inSeason() {
    const season = window.NEW_YEAR;
    return !!season && Date.now() >= season.from && Date.now() < season.to;
}


function enabled() {
    try { return localStorage.getItem(KEY) !== 'off'; } catch (e) { return true; }
}


function setEnabled(value) {
    try { localStorage.setItem(KEY, value ? 'on' : 'off'); } catch (e) {}
    checkedAt = -Infinity;
    active();
}


// Спрашивают каждый кадр, поэтому дату и настройку перечитываем раз в секунду
function active() {
    const now = performance.now();
    if (now - checkedAt >= CHECK_EVERY) {
        checkedAt = now;
        activeNow = inSeason() && enabled();
        document.documentElement.classList.toggle('new-year', activeNow);
    }
    return activeNow;
}


function snowIn(roomId) {
    return active() && SNOW_ROOMS.includes(roomId);
}


/**
 * Расставляем украшения. Раскладка зависит только от комнаты: у всех игроков одинаковая
 * @param settings - данные комнаты с сервера
 */
function setRoom(settings) {
    props = [];
    trees = [];

    const camps = settings.camps || [],
        snow = SNOW_ROOMS.includes(settings.ID);

    for (const camp of camps) {
        const x = camp.x - 120, y = camp.y - 62;
        trees.push({x, y});
        props.push(new Prop('bigTree', x, y));
        props.push(new Prop('giftRed', x - 30, y + 10), new Prop('giftBlue', x + 26, y + 14), new Prop('giftGreen', x + 2, y + 22));
        props.push(new GiftMark(x, y + 30));
        if (snow) props.push(new Prop('snowman', camp.x + 58, camp.y + 150));
    }

    if (DECOR_ROOMS.includes(settings.ID)) scatter(settings, camps);
}


function scatter(settings, camps) {
    const {width, height} = settings,
        columns = Math.max(1, Math.round(width / CELL)),
        rows = Math.max(1, Math.round(height / CELL));

    for (let i = 0; i < columns * rows; i++) {
        // Несколько попыток найти в клетке свободное место
        for (let attempt = 0; attempt < 6; attempt++) {
            const seed = width * 0.37 + height * 0.11 + i * 7.3 + attempt * 31.7,
                x = Math.round((i % columns + noise(seed)) * width / columns),
                y = Math.round((Math.floor(i / columns) + noise(seed + 1)) * height / rows);

            if (!isFree(settings, camps, x, y)) continue;

            const roll = noise(seed * 3.1 + 17);
            props.push(new Prop(roll < 0.6 ? 'tree' : roll < 0.78 ? 'snowman' : 'drift', x, y));
            break;
        }
    }
}


function isFree(settings, camps, x, y) {
    if (x < EDGE || y < EDGE + 40 || x > settings.width - EDGE || y > settings.height - EDGE) return false;
    if (camps.some((it) => Math.hypot(x - it.x, y - it.y) < it.radius + 110)) return false;
    if ((settings.lairs || []).some((it) => Math.hypot(x - it.x, y - it.y) < 190)) return false;
    if ((settings.teleports || []).some((it) => Math.hypot(x - it.x, y - it.y) < 200)) return false;

    // Вода, стены, деревья: четыре числа на препятствие
    const flat = settings.bariers || [];
    for (let i = 0; i < flat.length; i += 4) {
        if (x > flat[i] - 34 && x < flat[i + 2] + 34 && y > flat[i + 1] - 12 && y < flat[i + 3] + 60) return false;
    }
    return true;
}


function setGiftDay(day) {
    giftDay = Number(day) || 0;
}


function giftReady() {
    if (giftDay === null) return false;
    const today = new Date(Date.now() + 3 * 3600 * 1000).toISOString().slice(0, 10).replace(/-/g, '');
    return giftDay !== Number(today);
}


/**
 * Ёлки с подарками в текущей комнате (по одной на лагерь) - для стрелки карточки «Сегодня»
 */
function giftPoints() {
    return trees.slice();
}


/**
 * Подарки под ёлкой в точке мира - для chest_click.js
 */
function giftAt(x, y) {
    if (!active()) return null;

    const tree = trees.find((it) => Math.abs(x - it.x) <= 52 && y >= it.y - 34 && y <= it.y + 34);
    return tree ? {
        event: 'newyear-gift', data: {}, x: tree.x, y: tree.y + 40,
        near: (unit) => Math.hypot(unit.x + unit.width / 2 - tree.x, unit.y - unit.height / 2 - tree.y) <= GIFT_DISTANCE,
    } : null;
}


/**
 * Персонаж в праздничном колпаке или он же без изменений
 */
function dressed(characterId, character) {
    if (!HATS.includes(characterId) || !character.withOverlay || !active()) return character;
    return character.withOverlay(charactersLpc.get('holiday_hat'));
}


function noise(seed) {
    const value = Math.sin(seed * 12.9898) * 43758.5453;
    return value - Math.floor(value);
}


/**
 * Для общей отрисовки с сортировкой по высоте: {y, item}
 */
function items() {
    return active() ? props.map((prop) => ({y: prop.y, item: prop})) : [];
}


// x, y - середина основания на земле
function Prop(kind, x, y) {
    this.kind = kind;
    this.x = x;
    this.y = y;
}

Prop.prototype.bounds = function () {
    const art = ART[this.kind];

    return {left: this.x - art.width / 2, right: this.x + art.width / 2, top: this.y - art.height + art.below, bottom: this.y + art.below};
};

Prop.prototype.draw = function (camera) {
    const art = ART[this.kind],
        x = Math.round(this.x - camera.x),
        y = Math.round(this.y - camera.y);

    if (x + art.width < 0 || x - art.width > camera.width || y + 20 < 0 || y - art.height > camera.height) return;

    const ctx = camera.context;
    ctx.drawImage(imageOf(this.kind), x - art.width / 2, y - art.height + art.below, art.width, art.height);
    if (art.lights) drawLights(ctx, art, x, y, this.x);
};


// Метка над подарками, пока сегодняшний не взят
function GiftMark(x, y) {
    this.x = x;
    this.y = y;
}

GiftMark.prototype.draw = function (camera) {
    if (!giftReady()) return;

    const ctx = camera.context,
        still = !!(motionQuery && motionQuery.matches),
        x = this.x - camera.x,
        y = this.y - camera.y - 62 + (still ? 0 : Math.sin(performance.now() / 300) * 4);

    ctx.save();
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0,0,0,0.85)';
    ctx.strokeText('Подарок!', x, y);
    ctx.fillStyle = '#ffe07a';
    ctx.fillText('Подарок!', x, y);
    ctx.restore();
};


// Огоньки: мигают по очереди; при «Уменьшить движение» горят ровно
function drawLights(ctx, art, x, y, phase) {
    const still = !!(motionQuery && motionQuery.matches),
        time = performance.now() / 600;

    ctx.save();
    art.lights.forEach(([dx, dy], i) => {
        const power = still ? 1 : 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(time + i * 2.1 + phase));
        ctx.fillStyle = LIGHTS[i % LIGHTS.length];
        ctx.globalAlpha = power * 0.35;
        ctx.beginPath();
        ctx.arc(x + dx, y + dy, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = power;
        ctx.beginPath();
        ctx.arc(x + dx, y + dy, 2.2, 0, Math.PI * 2);
        ctx.fill();
    });
    ctx.restore();
}


// --- Заготовки: рисуем один раз. Начало координат - середина основания ---

const images = {};

function imageOf(kind) {
    if (images[kind]) return images[kind];

    const art = ART[kind],
        canvas = document.createElement('canvas');
    canvas.width = art.width * SCALE;
    canvas.height = art.height * SCALE;

    const ctx = canvas.getContext('2d');
    ctx.scale(SCALE, SCALE);
    ctx.translate(art.width / 2, art.height - art.below);
    ctx.lineJoin = 'round';
    art.paint(ctx);
    return images[kind] = canvas;
}

function oval(ctx, x, y, rx, ry, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
}

// Ярусы ёлки: [верх, низ, половина ширины] от земли вверх
function paintTree(ctx, tiers, trunk) {
    oval(ctx, 0, 1, tiers[0][2] * 0.95, 8, 'rgba(0,0,0,0.3)');
    oval(ctx, 0, 0, tiers[0][2] * 0.6, 5, '#e9f3fb');
    ctx.fillStyle = '#5b3a1e';
    ctx.fillRect(-trunk / 2, -trunk * 2, trunk, trunk * 2);

    for (const [top, bottom, half] of tiers) {
        const fill = ctx.createLinearGradient(-half, 0, half, 0);
        fill.addColorStop(0, '#2f8a48');
        fill.addColorStop(1, '#15502c');
        ctx.fillStyle = fill;
        ctx.strokeStyle = '#0d3319';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, top);
        ctx.lineTo(half, bottom);
        for (let i = 1; i <= 6; i++) ctx.lineTo(half - half * i / 3, bottom + (i % 2 ? 4 : 0));
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Снег на верхушке яруса и по краям лап
        const h = bottom - top;
        ctx.fillStyle = '#f4faff';
        ctx.beginPath();
        ctx.moveTo(0, top);
        ctx.lineTo(half * 0.42, top + h * 0.42);
        ctx.lineTo(half * 0.2, top + h * 0.36);
        ctx.lineTo(0, top + h * 0.5);
        ctx.lineTo(-half * 0.22, top + h * 0.34);
        ctx.lineTo(-half * 0.42, top + h * 0.42);
        ctx.closePath();
        ctx.fill();
        oval(ctx, half * 0.78, bottom - 2, half * 0.16, 2.4, '#f4faff');
        oval(ctx, -half * 0.78, bottom - 2, half * 0.16, 2.4, '#f4faff');
    }
}

function paintStar(ctx, y, radius) {
    ctx.fillStyle = '#ffd84a';
    ctx.strokeStyle = '#a86a00';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
        const angle = -Math.PI / 2 + i * Math.PI / 5,
            r = i % 2 ? radius * 0.45 : radius;
        ctx.lineTo(Math.cos(angle) * r, y + Math.sin(angle) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
}

function paintSnowman(ctx) {
    oval(ctx, 0, 1, 24, 7, 'rgba(0,0,0,0.28)');

    // Руки-ветки
    ctx.strokeStyle = '#5b3a1e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-12, -34); ctx.lineTo(-27, -45); ctx.lineTo(-29, -51); ctx.moveTo(-27, -45); ctx.lineTo(-33, -45);
    ctx.moveTo(12, -34); ctx.lineTo(27, -42); ctx.lineTo(33, -46); ctx.moveTo(27, -42); ctx.lineTo(31, -37);
    ctx.stroke();

    for (const [y, r] of [[-13, 18], [-36, 14], [-55, 11]]) {
        const ball = ctx.createRadialGradient(-r * 0.4, y - r * 0.4, 1, 0, y, r);
        ball.addColorStop(0, '#ffffff');
        ball.addColorStop(1, '#bcd3e8');
        oval(ctx, 0, y, r, r * 0.95, ball);
        ctx.strokeStyle = 'rgba(70,100,130,0.55)';
        ctx.lineWidth = 1;
        ctx.stroke();
    }

    // Шарф
    ctx.fillStyle = '#d8342c';
    ctx.fillRect(-10, -48, 20, 5);
    ctx.fillRect(4, -46, 5, 14);

    for (const y of [-38, -31, -17]) oval(ctx, 0, y, 1.6, 1.6, '#2a2a2a');
    oval(ctx, -4, -58, 1.6, 1.6, '#1d1d1d');
    oval(ctx, 4, -58, 1.6, 1.6, '#1d1d1d');
    ctx.fillStyle = '#ff8a1f';
    ctx.beginPath();
    ctx.moveTo(0, -56); ctx.lineTo(11, -53); ctx.lineTo(0, -52);
    ctx.closePath();
    ctx.fill();

    // Ведро
    ctx.fillStyle = '#5a6f86';
    ctx.strokeStyle = '#2e3b49';
    ctx.beginPath();
    ctx.moveTo(-10, -63); ctx.lineTo(-7, -77); ctx.lineTo(7, -77); ctx.lineTo(10, -63);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
}

function paintGift(ctx, color, ribbon, w, h) {
    oval(ctx, 0, 1, w * 0.62, 4, 'rgba(0,0,0,0.3)');
    ctx.fillStyle = color;
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 1;
    ctx.fillRect(-w / 2, -h, w, h);
    ctx.strokeRect(-w / 2, -h, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(-w / 2, -h, w, 4);
    ctx.fillStyle = ribbon;
    ctx.fillRect(-2, -h, 4, h);
    ctx.fillRect(-w / 2, -h * 0.6, w, 3);
    oval(ctx, -4, -h - 2, 4, 2.6, ribbon);
    oval(ctx, 4, -h - 2, 4, 2.6, ribbon);
}

const gift = (color, ribbon, w, h) => ({width: w + 14, height: h + 14, below: 6, paint: (ctx) => paintGift(ctx, color, ribbon, w, h)});

const ART = {
    bigTree: {
        width: 104, height: 146, below: 12,
        lights: [[-30, -24], [-10, -20], [12, -21], [31, -25], [-21, -53], [2, -50], [22, -55], [-13, -82], [12, -83], [0, -101]],
        paint: (ctx) => {
            paintTree(ctx, [[-72, -14, 44], [-98, -44, 34], [-122, -74, 23]], 10);
            paintStar(ctx, -122, 9);
        },
    },
    tree: {
        width: 64, height: 88, below: 10,
        paint: (ctx) => paintTree(ctx, [[-46, -8, 26], [-61, -27, 20], [-74, -46, 13]], 7),
    },
    snowman: {width: 72, height: 90, below: 10, paint: paintSnowman},
    drift: {
        width: 84, height: 30, below: 10,
        paint: (ctx) => {
            oval(ctx, 0, 1, 38, 8, 'rgba(60,90,120,0.28)');
            oval(ctx, 0, -2, 36, 8, '#d5e6f4');
            oval(ctx, -9, -5, 22, 8, '#f3f9ff');
            oval(ctx, 14, -4, 15, 6, '#f8fcff');
        },
    },
    giftRed: gift('#c9302b', '#ffe07a', 18, 16),
    giftBlue: gift('#2f6fc4', '#ffffff', 20, 13),
    giftGreen: gift('#2f9a4c', '#ff6b5e', 15, 12),
};
