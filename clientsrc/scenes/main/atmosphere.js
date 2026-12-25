/**
 * Атмосфера комнаты (TODO.md, этап 10а): оттенок, свет, облака, лучи и частицы поверх карты.
 *
 * Слои снизу вверх:
 *  - тени облаков (мир) и частицы дальнего слоя (мир);
 *  - оттенок и темные края - одна картинка размером с холст, без масштаба (дешево и без видеокарты);
 *  - полумрак с "дырами" света вокруг героя, костров и телепортов - уменьшенная картинка, растягивается;
 *  - свечение костров и телепортов (сложение света), лучи (лес);
 *  - ближний слой: крупные размытые частицы с параллаксом.
 *
 * Качество - ui/settings.js: full - всё, simple - оттенок и ровный полумрак, off - ничего.
 * Подбор на глаз: game.html?fx - панель с ползунками для текущей комнаты, «Экспорт» отдает настройки всех комнат.
 */

import settings, {warmUp} from './ui/settings';
import newYear from './newyear';

// Частицы заданы на экран 1280×720; на больших экранах больше, но не выше потолка
const BASE_AREA = 1280 * 720,
    MAX_PARTICLES = 120,
    // Запас за краем экрана, где частицы еще живут
    MARGIN = 40,
    // Оттенок - в пикселях холста; больше этого - вдвое мельче с растяжением
    OVERLAY_MAX_PIXELS = 4200000,
    // Полумрак гладкий: считаем его в четверть размера и растягиваем
    DARK_SCALE = 0.25,
    // Облака: сколько на экран и насколько далеко за краем живут
    CLOUDS_PER_SCREEN = 3,
    CLOUD_MARGIN = 500,
    // Свет
    HERO_LIGHT = 260,
    FIRE_LIGHT = 170,
    FIRE_GLOW = 190,
    TELEPORT_LIGHT = 130,
    TELEPORT_GLOW = 75,
    FX_KEY = 'coiner_fx_rooms';

/**
 * Комнаты:
 *  tint [r,g,b,a] - заливка; vignette - темнота краев; dark - полумрак (0..1), darkColor - его цвет;
 *  clouds - сила теней облаков; rays - сила лучей; glow - яркость свечения костров и телепортов;
 *  particles / front - слои частиц: вид, число на экран 1280×720, size - множитель размера
 */
const DEFAULTS = {
    start: {tint: [255, 215, 140, 0.10], vignette: 0.26, clouds: 0.2, glow: 0.35,
        particles: [{kind: 'pollen', count: 22, size: 1}, {kind: 'butterflies', count: 5, size: 1}],
        front: [{kind: 'pollen', count: 4, size: 1}]},
    forest: {tint: [20, 70, 25, 0.22], vignette: 0.38, clouds: 0.18, rays: 0.16, glow: 0.4,
        particles: [{kind: 'leaves', count: 30, size: 1}],
        front: [{kind: 'leaves', count: 4, size: 1}]},
    glade: {tint: [200, 235, 120, 0.10], vignette: 0.22, clouds: 0.12, glow: 0.6,
        particles: [{kind: 'pollen', count: 24, size: 1}, {kind: 'butterflies', count: 4, size: 1}]},
    hell: {tint: [150, 20, 0, 0.22], vignette: 0.45, dark: 0.35, darkColor: [40, 0, 0], glow: 0.55,
        particles: [{kind: 'ash', count: 40, size: 1}, {kind: 'embers', count: 30, size: 1}],
        front: [{kind: 'embers', count: 4, size: 1}]},
    desert: {tint: [255, 250, 225, 0.12], vignette: 0.18, clouds: 0.10, glow: 0.3,
        particles: [{kind: 'sand', count: 45, size: 1}],
        front: [{kind: 'sand', count: 6, size: 1}]},
    sea: {tint: [20, 60, 140, 0.20], vignette: 0.30, clouds: 0.14, glow: 0.4,
        particles: [{kind: 'glints', count: 30, size: 1}, {kind: 'spray', count: 16, size: 1}]},
    paradise: {tint: [255, 240, 225, 0.16], vignette: 0.14, clouds: 0.08, glow: 0.3,
        particles: [{kind: 'petals', count: 30, size: 1}, {kind: 'sparkles', count: 14, size: 1}],
        front: [{kind: 'petals', count: 4, size: 1}]},
    tartar: {tint: [10, 5, 25, 0.15], vignette: 0.45, dark: 0.6, darkColor: [8, 4, 20], glow: 0.3,
        particles: [{kind: 'fireflies', count: 26, size: 1}]},
    pandora: {tint: [150, 80, 20, 0.14], vignette: 0.30, clouds: 0.10, glow: 0.4,
        particles: [{kind: 'dust', count: 30, size: 1}]},
    labirint: {tint: [30, 25, 20, 0.10], vignette: 0.35, dark: 0.5, darkColor: [10, 8, 6], glow: 0.5,
        particles: [{kind: 'dust', count: 26, size: 1}, {kind: 'fireflies', count: 6, size: 1}]},
    maze: {tint: [30, 25, 20, 0.10], vignette: 0.35, dark: 0.5, darkColor: [10, 8, 6], glow: 0.5,
        particles: [{kind: 'dust', count: 26, size: 1}, {kind: 'fireflies', count: 6, size: 1}]},
    finish: {tint: [200, 190, 255, 0.10], vignette: 0.22, glow: 0.4,
        particles: [{kind: 'sparkles', count: 10, size: 1}]},
    'dungeon-crypt': {tint: [20, 30, 45, 0.08], vignette: 0.55, dark: 0.55, darkColor: [6, 8, 14], glow: 0.45,
        particles: [{kind: 'dust', count: 24, size: 1}, {kind: 'fireflies', count: 5, size: 1}]},
    'dungeon-lair': {tint: [15, 35, 25, 0.08], vignette: 0.55, dark: 0.55, darkColor: [6, 10, 10], glow: 0.45,
        particles: [{kind: 'dust', count: 24, size: 1}, {kind: 'fireflies', count: 5, size: 1}]},
    'dungeon-dark': {tint: [30, 20, 45, 0.10], vignette: 0.58, dark: 0.58, darkColor: [8, 5, 16], glow: 0.45,
        particles: [{kind: 'dust', count: 24, size: 1}, {kind: 'fireflies', count: 6, size: 1}]},
};

// Зимой вместо листьев, пыльцы и бабочек - снег. simple - слой для «простых» эффектов: на телефоне они по умолчанию
const WINTER = {
    tint: [205, 226, 255, 0.20],
    particles: [{kind: 'snow', count: 110, size: 1}],
    front: [{kind: 'snow', count: 8, size: 1}],
    simple: [{kind: 'snow', count: 90, size: 1}],
};

const fxMode = /[?&]fx\b/.test(location.search);
const ROOMS = loadRooms();


// --- Заготовки картинок: рисуем один раз, потом только drawImage ---

function sprite(width, height, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width));
    canvas.height = Math.max(1, Math.round(height));
    paint(canvas.getContext('2d'), canvas.width, canvas.height);
    return canvas;
}

function dot(color, size) {
    return sprite(size, size, (ctx, w) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(w / 2, w / 2, w / 2, 0, Math.PI * 2);
        ctx.fill();
    });
}

// Мягкое круглое пятно: rgb - "r,g,b"
function glow(rgb, size, core = 0.35) {
    return sprite(size, size, (ctx, w) => {
        const r = w / 2,
            gradient = ctx.createRadialGradient(r, r, 0, r, r, r);
        gradient.addColorStop(0, `rgba(${rgb},1)`);
        gradient.addColorStop(core, `rgba(${rgb},0.5)`);
        gradient.addColorStop(1, `rgba(${rgb},0)`);
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, w, w);
    });
}

// Белая середина и голубоватый край: видно и на светлой земле
function snowflake(size) {
    return sprite(size, size, (ctx, w) => {
        const r = w / 2,
            gradient = ctx.createRadialGradient(r, r, 0, r, r, r);
        gradient.addColorStop(0, 'rgba(255,255,255,1)');
        gradient.addColorStop(0.55, 'rgba(255,255,255,0.95)');
        gradient.addColorStop(0.72, 'rgba(120,160,215,0.5)');
        gradient.addColorStop(1, 'rgba(120,160,215,0)');
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, w, w);
    });
}

function ellipse(color, width, height) {
    return sprite(width, height, (ctx, w, h) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.ellipse(w / 2, h / 2, w / 2 - 0.5, h / 2 - 0.5, 0, 0, Math.PI * 2);
        ctx.fill();
    });
}

function leaf(color, width, height) {
    return sprite(width, height, (ctx, w, h) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(0.5, h / 2);
        ctx.quadraticCurveTo(w / 2, -h * 0.3, w - 0.5, h / 2);
        ctx.quadraticCurveTo(w / 2, h * 1.3, 0.5, h / 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.25)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(1, h / 2);
        ctx.lineTo(w - 1, h / 2);
        ctx.stroke();
    });
}

function butterfly(color, size) {
    return sprite(size, size, (ctx, w, h) => {
        ctx.fillStyle = color;
        for (const side of [-1, 1]) {
            ctx.beginPath();
            ctx.ellipse(w / 2 + side * w * 0.22, h * 0.38, w * 0.22, h * 0.26, side * 0.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.ellipse(w / 2 + side * w * 0.17, h * 0.7, w * 0.15, h * 0.18, -side * 0.4, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.fillStyle = '#2b2118';
        ctx.fillRect(w / 2 - 1, h * 0.25, 2, h * 0.55);
    });
}

// Размытая копия - для ближнего слоя (где фильтров нет - останется четкой)
function blurred(image, radius) {
    const pad = radius * 2;
    return sprite(image.width + pad * 2, image.height + pad * 2, (ctx) => {
        if ('filter' in ctx) ctx.filter = `blur(${radius}px)`;
        ctx.drawImage(image, pad, pad);
    });
}

function cloud() {
    return sprite(256, 160, (ctx, w, h) => {
        for (let i = 0; i < 7; i++) {
            const x = w * (0.25 + Math.random() * 0.5), y = h * (0.3 + Math.random() * 0.4),
                r = h * (0.25 + Math.random() * 0.2),
                gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
            gradient.addColorStop(0, 'rgba(0,0,0,0.55)');
            gradient.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = gradient;
            ctx.fillRect(0, 0, w, h);
        }
    });
}

function ray() {
    return sprite(64, 256, (ctx, w, h) => {
        const across = ctx.createLinearGradient(0, 0, w, 0);
        across.addColorStop(0, 'rgba(255,245,200,0)');
        across.addColorStop(0.5, 'rgba(255,245,200,1)');
        across.addColorStop(1, 'rgba(255,245,200,0)');
        ctx.fillStyle = across;
        ctx.fillRect(0, 0, w, h);
        // Затухание к концам
        ctx.globalCompositeOperation = 'destination-in';
        const along = ctx.createLinearGradient(0, 0, 0, h);
        along.addColorStop(0, 'rgba(0,0,0,0)');
        along.addColorStop(0.3, 'rgba(0,0,0,1)');
        along.addColorStop(0.7, 'rgba(0,0,0,1)');
        along.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = along;
        ctx.fillRect(0, 0, w, h);
    });
}

let sprites = null;

function makeSprites() {
    const s = {
        pollen: [glow('255,250,215', 9, 0.45), glow('255,255,240', 7, 0.45)],
        dust: [dot('rgba(230,215,190,0.75)', 4), dot('rgba(205,195,175,0.65)', 5)],
        leaves: [leaf('#d9a33b', 16, 8), leaf('#c8662b', 14, 8), leaf('#e3c24e', 15, 7), leaf('#8fae3a', 16, 8), leaf('#b5482a', 13, 7)],
        ash: [dot('rgba(55,45,45,0.85)', 5), dot('rgba(100,90,90,0.75)', 4)],
        embers: [glow('255,170,60', 12, 0.3), glow('255,110,40', 9, 0.3), glow('255,220,120', 8, 0.3)],
        sand: [sprite(30, 2, (ctx) => { ctx.fillStyle = 'rgba(255,245,215,0.7)'; ctx.fillRect(0, 0, 30, 2); }),
            sprite(20, 2, (ctx) => { ctx.fillStyle = 'rgba(190,160,100,0.6)'; ctx.fillRect(0, 0, 20, 2); })],
        spray: [dot('rgba(235,245,255,0.85)', 5), dot('rgba(200,225,255,0.8)', 4)],
        glints: [glow('255,255,255', 10, 0.2), glow('220,240,255', 8, 0.2)],
        petals: [ellipse('#f6a8bd', 11, 7), ellipse('#fbd3dc', 10, 6), ellipse('#ffffff', 9, 6)],
        sparkles: [glow('255,255,235', 10, 0.2), glow('255,240,200', 8, 0.2)],
        fireflies: [glow('220,255,120', 20, 0.2), glow('255,240,140', 16, 0.2)],
        butterflies: [butterfly('#f0a030', 26), butterfly('#ffffff', 22), butterfly('#6fa8f0', 24), butterfly('#f2e05a', 22)],
        snow: [snowflake(12), snowflake(9), snowflake(7)],
        shadow: ellipse('rgba(0,0,0,1)', 12, 5),
        clouds: [cloud(), cloud(), cloud()],
        ray: ray(),
        light: glow('255,255,255', 128, 0.4),
        glows: {},
    };
    s.blur = {};
    for (const kind of ['pollen', 'leaves', 'embers', 'sand', 'petals', 'snow']) {
        s.blur[kind] = s[kind].map((image) => blurred(image, 2));
    }
    return s;
}

// Свечение заданного цвета, по кэшу
function glowOf(rgb) {
    return sprites.glows[rgb] || (sprites.glows[rgb] = glow(rgb, 128, 0.25));
}


const random = (min, max) => min + Math.random() * (max - min);
const pick = (list) => list[Math.floor(Math.random() * list.length)];

/**
 * Поведение видов: born - новая частица, step - сдвиг за dt секунд (t - общее время).
 * add - рисуется сложением света (огоньки); flip - "вращается" (ширина по косинусу);
 * shadow - тень на земле (частица летит над ней); flap - взмахи крыльев
 */
const KINDS = {
    pollen: {
        born: (p) => { p.vx = random(-8, 8); p.vy = random(-6, 6); p.phase = random(0, 6); p.alpha = random(0.5, 1); },
        step: (p, dt, t) => { p.x += (p.vx + Math.sin(t * 0.8 + p.phase) * 8) * dt; p.y += (p.vy + Math.cos(t * 0.6 + p.phase) * 5) * dt; },
        add: true,
    },
    dust: {
        born: (p) => { p.vx = random(-5, 5); p.vy = random(-4, 4); p.phase = random(0, 6); p.alpha = random(0.4, 0.8); },
        step: (p, dt, t) => { p.x += (p.vx + Math.sin(t * 0.5 + p.phase) * 5) * dt; p.y += p.vy * dt; },
    },
    leaves: {
        born: (p) => { p.vx = random(-10, 20); p.vy = random(22, 40); p.phase = random(0, 6); p.spin = random(1.5, 3.5); p.alpha = random(0.85, 1); },
        step: (p, dt, t) => { p.x += (p.vx + Math.sin(t * 1.2 + p.phase) * 22) * dt; p.y += p.vy * dt; },
        flip: true, shadow: true,
    },
    ash: {
        born: (p) => { p.vx = random(-6, 6); p.vy = random(-20, -8); p.phase = random(0, 6); p.alpha = random(0.5, 0.9); },
        step: (p, dt, t) => { p.x += (p.vx + Math.sin(t + p.phase) * 10) * dt; p.y += p.vy * dt; },
    },
    embers: {
        born: (p) => { p.vx = random(-8, 8); p.vy = random(-55, -25); p.phase = random(0, 6); p.alpha = 1; },
        step: (p, dt, t) => { p.x += (p.vx + Math.sin(t * 2 + p.phase) * 12) * dt; p.y += p.vy * dt; p.alpha = 0.55 + 0.45 * Math.sin(t * 6 + p.phase); },
        add: true,
    },
    sand: {
        born: (p) => { p.vx = random(220, 380); p.vy = random(-10, 15); p.alpha = random(0.4, 0.85); },
        step: (p, dt) => { p.x += p.vx * dt; p.y += p.vy * dt; },
    },
    spray: {
        born: (p) => { p.vx = random(-6, 6); p.vy = random(-14, -5); p.phase = random(0, 6); p.alpha = 0.6; },
        step: (p, dt, t) => { p.x += (p.vx + Math.sin(t * 1.5 + p.phase) * 6) * dt; p.y += p.vy * dt; p.alpha = 0.4 + 0.4 * (1 + Math.sin(t * 2 + p.phase)) / 2; },
    },
    glints: {
        born: (p) => { p.phase = random(0, 6); p.speed = random(1.5, 3.5); p.alpha = 0; p.vx = random(3, 8); },
        step: (p, dt, t) => { p.x += p.vx * dt; p.alpha = Math.max(0, Math.sin(t * p.speed + p.phase)) ** 3; },
        add: true,
    },
    petals: {
        born: (p) => { p.vx = random(-8, 14); p.vy = random(14, 28); p.phase = random(0, 6); p.spin = random(1, 2.5); p.alpha = random(0.8, 1); },
        step: (p, dt, t) => { p.x += (p.vx + Math.sin(t * 1.1 + p.phase) * 16) * dt; p.y += p.vy * dt; },
        flip: true, shadow: true,
    },
    snow: {
        born: (p) => { p.vx = random(-14, 8); p.vy = random(32, 68); p.phase = random(0, 6); p.alpha = random(0.65, 1); },
        step: (p, dt, t) => { p.x += (p.vx + Math.sin(t * 0.9 + p.phase) * 14) * dt; p.y += p.vy * dt; },
    },
    sparkles: {
        born: (p) => { p.phase = random(0, 6); p.speed = random(2, 4); p.alpha = 0; p.vy = random(-6, -2); },
        step: (p, dt, t) => { p.y += p.vy * dt; p.alpha = Math.max(0, Math.sin(t * p.speed + p.phase)) ** 2; },
        add: true,
    },
    fireflies: {
        born: (p) => { p.vx = random(-15, 15); p.vy = random(-15, 15); p.phase = random(0, 6); p.alpha = 0; },
        step: (p, dt, t) => {
            p.vx += random(-30, 30) * dt; p.vy += random(-30, 30) * dt;
            p.vx = Math.max(-20, Math.min(20, p.vx)); p.vy = Math.max(-20, Math.min(20, p.vy));
            p.x += p.vx * dt; p.y += p.vy * dt;
            p.alpha = Math.max(0, Math.sin(t * 1.3 + p.phase));
        },
        add: true,
    },
    butterflies: {
        born: (p) => { p.vx = random(-25, 25); p.vy = random(-20, 20); p.phase = random(0, 6); p.alpha = 1; p.spin = random(10, 16); },
        step: (p, dt, t) => {
            p.vx += random(-60, 60) * dt; p.vy += random(-60, 60) * dt;
            p.vx = Math.max(-35, Math.min(35, p.vx)); p.vy = Math.max(-30, Math.min(30, p.vy));
            p.x += p.vx * dt; p.y += (p.vy + Math.sin(t * 3 + p.phase) * 10) * dt;
        },
        flap: true, shadow: true,
    },
};


let roomId = null,
    config = null,
    layers = [],
    front = [],
    clouds = [],
    overlay = null,
    overlayKey = '',
    dark = null,
    lastTime = null,
    lastCamera = null,
    elapsed = 0,
    brightNow = false,
    winter = false;


export default {setRoom, draw};


/**
 * Комната сменилась: частицы и облака рассыпаем заново при следующей отрисовке
 */
function setRoom(id) {
    roomId = id;
    applySeason();
    reset();
    warmUp();
    fxMode && fxPanel();
}

function applySeason() {
    winter = !fxMode && newYear.snowIn(roomId);
    config = ROOMS[roomId] || null;
    if (winter && config) config = Object.assign({}, config, WINTER);
}

function reset() {
    layers = [];
    front = [];
    clouds = [];
    raysKey = '';
    overlayKey = '';
    lastCamera = null;
}


/**
 * Поверх карты и юнитов, под надписями
 * @param camera
 * @param scene - {hero: {x, y} | null, teleports: {id: Teleport}, lights: [{x, y}]} - откуда свет
 */
function draw(camera, scene) {
    const now = performance.now(),
        dt = lastTime === null ? 0 : Math.min(0.1, (now - lastTime) / 1000);
    lastTime = now;
    elapsed += dt;

    // Праздник начался, кончился или выключен в настройках
    if (!fxMode && newYear.snowIn(roomId) !== winter) {
        applySeason();
        reset();
    }

    const level = settings.effects(dt);
    if (!config || level === 'off' || !camera) return;
    if (!sprites) sprites = makeSprites();

    // Настройка «Освещение»: светлее - меньше полумрака/краёв и шире свет вокруг героя
    const bright = settings.brighter();
    if (bright !== brightNow) {
        brightNow = bright;
        overlayKey = '';
    }

    const ctx = camera.context,
        full = level === 'full',
        motion = full && !settings.reducedMotion();

    // Сдвиг камеры за кадр - для параллакса ближнего слоя
    const moveX = lastCamera ? camera.x - lastCamera.x : 0,
        moveY = lastCamera ? camera.y - lastCamera.y : 0;
    lastCamera = {x: camera.x, y: camera.y};

    if (fxMode) fxStats(scene);

    if (motion && config.clouds) drawClouds(ctx, camera, dt);
    if (motion) drawLayers(ctx, camera, dt, config.particles, layers);
    else if (!full && !settings.reducedMotion()) drawLayers(ctx, camera, dt, config.simple, layers);

    drawOverlay(ctx);

    if (config.dark) drawDark(ctx, camera, scene, full);
    if (full) drawGlows(ctx, camera, scene, motion);
    if (motion && config.rays) drawRays(ctx);
    if (motion) drawFront(ctx, camera, dt, moveX, moveY);
}


/**
 * Оттенок и края: одна полупрозрачная картинка размером с холст, кладется без масштаба
 */
function drawOverlay(ctx) {
    const canvas = ctx.canvas,
        half = canvas.width * canvas.height > OVERLAY_MAX_PIXELS,
        key = roomId + ':' + canvas.width + 'x' + canvas.height;
    if (key !== overlayKey) {
        overlayKey = key;
        overlay = half ? makeOverlay(Math.ceil(canvas.width / 2), Math.ceil(canvas.height / 2)) : makeOverlay(canvas.width, canvas.height);
    }

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(overlay, 0, 0, canvas.width, canvas.height);
    ctx.restore();
}

function makeOverlay(w, h) {
    return sprite(w, h, (ctx) => {
        const [r, g, b, a] = config.tint || [0, 0, 0, 0];
        const tintAlpha = a * (brightNow ? 0.75 : 1);
        if (tintAlpha > 0) {
            ctx.fillStyle = `rgba(${r},${g},${b},${tintAlpha})`;
            ctx.fillRect(0, 0, w, h);
        }

        if (config.vignette) {
            const vignette = config.vignette * (brightNow ? 0.55 : 1),
                cx = w / 2, cy = h / 2,
                radius = Math.hypot(cx, cy),
                gradient = ctx.createRadialGradient(cx, cy, radius * 0.3, cx, cy, radius);
            gradient.addColorStop(0, 'rgba(0,0,0,0)');
            gradient.addColorStop(1, `rgba(0,0,0,${vignette})`);
            ctx.fillStyle = gradient;
            ctx.fillRect(0, 0, w, h);
        }
    });
}


// Мерцание огня: у каждого костра свой ритм по координатам
function flicker(x, y, motion) {
    if (!motion) return 1;
    return 1 + 0.07 * Math.sin(elapsed * 9 + x * 0.13) + 0.05 * Math.sin(elapsed * 23 + y * 0.07);
}

function eachLight(camera, scene, motion, fn) {
    const left = camera.x - 300, top = camera.y - 300,
        right = camera.x + camera.width + 300, bottom = camera.y + camera.height + 300,
        inView = (x, y) => x > left && x < right && y > top && y < bottom;

    if (scene && scene.lights) {
        for (const light of scene.lights) {
            if (inView(light.x, light.y)) fn(light.x, light.y, 'fire', flicker(light.x, light.y, motion), '255,150,60');
        }
    }
    if (scene && scene.teleports) {
        for (const id in scene.teleports) {
            const teleport = scene.teleports[id],
                point = teleport.glowPoint && teleport.glowPoint(),
                rgb = teleport.glowColor && teleport.glowColor();
            if (point && rgb && inView(point.x, point.y)) {
                fn(point.x, point.y, 'teleport', motion ? 1 + 0.08 * Math.sin(elapsed * 2.5 + point.x) : 1, rgb);
            }
        }
    }
}


/**
 * Полумрак: заливка в четверть размера, свет вырезает в ней дыры, потом растягиваем на экран
 */
function drawDark(ctx, camera, scene, full) {
    const [r, g, b] = config.darkColor || [0, 0, 0];
    const darkScale = brightNow ? 0.55 : 1,
        heroLightScale = brightNow ? 1.35 : 1;

    if (!full) {
        ctx.save();
        ctx.fillStyle = `rgba(${r},${g},${b},${config.dark * 0.7 * darkScale})`;
        ctx.fillRect(0, 0, camera.width, camera.height);
        ctx.restore();
        return;
    }

    const w = Math.max(8, Math.ceil(camera.width * DARK_SCALE)),
        h = Math.max(8, Math.ceil(camera.height * DARK_SCALE));
    if (!dark || dark.width !== w || dark.height !== h) dark = sprite(w, h, () => {});

    const d = dark.getContext('2d'),
        motion = !settings.reducedMotion();
    d.globalCompositeOperation = 'source-over';
    d.clearRect(0, 0, w, h);
    d.fillStyle = `rgba(${r},${g},${b},${config.dark * darkScale})`;
    d.fillRect(0, 0, w, h);

    d.globalCompositeOperation = 'destination-out';
    const hole = (x, y, radius, strength) => {
        const size = radius * 2 * DARK_SCALE;
        d.globalAlpha = Math.min(1, strength);
        d.drawImage(sprites.light, (x - camera.x) * DARK_SCALE - size / 2, (y - camera.y) * DARK_SCALE - size / 2, size, size);
    };
    if (scene && scene.hero) hole(scene.hero.x, scene.hero.y - 30, (config.heroLight || HERO_LIGHT) * heroLightScale, 1);
    eachLight(camera, scene, motion, (x, y, kind, k) => {
        hole(x, y, (kind === 'fire' ? FIRE_LIGHT : TELEPORT_LIGHT) * k, kind === 'fire' ? 0.75 : 0.6);
    });
    d.globalAlpha = 1;

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(dark, 0, 0, camera.width, camera.height);
    ctx.restore();
}


/**
 * Свечение костров и телепортов - сложением света, цвет телепорта - цвет комнаты, куда ведет
 */
function drawGlows(ctx, camera, scene, motion) {
    const strength = config.glow == null ? 0.4 : config.glow;
    if (strength <= 0) return;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    eachLight(camera, scene, motion, (x, y, kind, k, rgb) => {
        const radius = (kind === 'fire' ? FIRE_GLOW : TELEPORT_GLOW) * k,
            alpha = strength * (kind === 'fire' ? 1.1 : 0.7) * k;
        ctx.globalAlpha = Math.min(1, alpha);
        ctx.drawImage(glowOf(rgb), x - camera.x - radius, y - camera.y - radius, radius * 2, radius * 2);
    });
    ctx.restore();
}


// Масштаб холста: мир -> пиксели экрана
function pixelScale(ctx) {
    return ctx.getTransform ? ctx.getTransform().a : 1;
}

/**
 * Тени облаков: плывут по ветру в координатах мира.
 * Каждое облако заготовлено в пикселях экрана и кладется без масштаба - так в разы дешевле без видеокарты
 */
function drawClouds(ctx, camera, dt) {
    const margin = CLOUD_MARGIN,
        k = pixelScale(ctx),
        left = camera.x - margin, top = camera.y - margin,
        spanX = camera.width + margin * 2, spanY = camera.height + margin * 2,
        want = Math.max(2, Math.round(CLOUDS_PER_SCREEN * spanX * spanY / BASE_AREA / 2.5));

    while (clouds.length < want) {
        const scale = random(2.4, 4);
        clouds.push({x: random(left, left + spanX), y: random(top, top + spanY), w: 256 * scale, h: 160 * scale * random(0.8, 1.1),
            source: pick(sprites.clouds), vx: 14, vy: 5});
    }
    if (clouds.length > want) clouds.length = want;

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = config.clouds;
    for (const c of clouds) {
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        wrap(c, left, top, spanX, spanY);
        const x = c.x - camera.x - c.w / 2, y = c.y - camera.y - c.h / 2;
        if (x > camera.width || y > camera.height || x + c.w < 0 || y + c.h < 0) continue;
        if (!c.image || c.scale !== k) {
            c.scale = k;
            c.image = sprite(c.w * k, c.h * k, (cc, w, h) => cc.drawImage(c.source, 0, 0, w, h));
        }
        ctx.drawImage(c.image, Math.round(x * k), Math.round(y * k));
    }
    ctx.restore();
}


let raysImage = null,
    raysKey = '';

/**
 * Лучи: косые светлые полосы. Заготовка - во весь холст (с запасом для покачивания), кладется без масштаба
 */
function drawRays(ctx) {
    const canvas = ctx.canvas,
        pad = Math.round(canvas.width * 0.05),
        key = roomId + ':' + canvas.width + 'x' + canvas.height;

    if (key !== raysKey) {
        raysKey = key;
        const width = canvas.width + pad * 2, height = canvas.height,
            length = Math.hypot(width, height) * 1.2;
        raysImage = sprite(width, height, (rc) => {
            rc.globalCompositeOperation = 'lighter';
            for (let i = 0; i < 3; i++) {
                const w = random(0.09, 0.17) * canvas.width;
                rc.globalAlpha = random(0.6, 1);
                rc.save();
                rc.translate(width * random(0.15, 0.85), height * 0.4);
                rc.rotate(0.45);
                rc.drawImage(sprites.ray, -w / 2, -length / 2, w, length);
                rc.restore();
            }
        });
    }

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = config.rays * (0.7 + 0.3 * Math.sin(elapsed * 0.4));
    ctx.drawImage(raysImage, Math.round(-pad + Math.sin(elapsed * 0.15) * pad * 0.8), 0);
    ctx.restore();
}


function wrap(p, left, top, spanX, spanY) {
    const right = left + spanX, bottom = top + spanY;
    if (p.x < left) p.x += spanX * Math.ceil((left - p.x) / spanX);
    else if (p.x > right) p.x -= spanX * Math.ceil((p.x - right) / spanX);
    if (p.y < top) p.y += spanY * Math.ceil((top - p.y) / spanY);
    else if (p.y > bottom) p.y -= spanY * Math.ceil((p.y - bottom) / spanY);
}

function newParticle(kind, layer, x, y, images) {
    const p = {x, y};
    kind.born(p);
    p.image = pick(images);
    p.size = (layer.size || 1) * random(0.8, 1.25);
    return p;
}


/**
 * Частицы в мире: держим их в видимой области (с запасом), ушедшие за край - на противоположную сторону
 */
function drawLayers(ctx, camera, dt, config, lists) {
    if (!config) return;

    const left = camera.x - MARGIN, top = camera.y - MARGIN,
        spanX = camera.width + MARGIN * 2, spanY = camera.height + MARGIN * 2,
        area = camera.width * camera.height / BASE_AREA;

    config.forEach((layer, index) => {
        const kind = KINDS[layer.kind];
        if (!kind) return;
        const list = lists[index] || (lists[index] = []),
            want = Math.min(MAX_PARTICLES, Math.round(layer.count * area));

        while (list.length < want) list.push(newParticle(kind, layer, random(left, left + spanX), random(top, top + spanY), sprites[layer.kind]));
        if (list.length > want) list.length = want;

        for (const p of list) {
            kind.step(p, dt, elapsed);
            wrap(p, left, top, spanX, spanY);
        }
        drawParticles(ctx, kind, list, camera.x, camera.y);
    });
}


/**
 * Ближний слой: крупные размытые частицы в координатах экрана, при движении камеры сдвигаются сильнее мира
 */
function drawFront(ctx, camera, dt, moveX, moveY) {
    if (!config.front) return;

    const spanX = camera.width + MARGIN * 2, spanY = camera.height + MARGIN * 2,
        area = camera.width * camera.height / BASE_AREA,
        jump = Math.abs(moveX) > 200 || Math.abs(moveY) > 200;

    config.front.forEach((layer, index) => {
        const kind = KINDS[layer.kind];
        if (!kind) return;
        const list = front[index] || (front[index] = []),
            want = Math.min(20, Math.round(layer.count * area)),
            images = (sprites.blur[layer.kind] || sprites[layer.kind]);

        while (list.length < want) {
            const p = newParticle(kind, layer, random(-MARGIN, spanX - MARGIN), random(-MARGIN, spanY - MARGIN), images);
            p.size *= 2.6;
            list.push(p);
        }
        if (list.length > want) list.length = want;

        for (const p of list) {
            kind.step(p, dt, elapsed);
            // Параллакс: ближе к камере - сдвиг на 40% больше мира (при прыжке камеры - не дергаем)
            if (!jump) {
                p.x -= moveX * 1.4;
                p.y -= moveY * 1.4;
            }
            wrap(p, -MARGIN, -MARGIN, spanX, spanY);
        }
        drawParticles(ctx, kind, list, 0, 0, 0.7);
    });
}


function drawParticles(ctx, kind, list, offsetX, offsetY, fade = 1) {
    ctx.save();

    // Тени - отдельным проходом, под частицами
    if (kind.shadow) {
        ctx.globalCompositeOperation = 'source-over';
        for (const p of list) {
            if (p.alpha <= 0.02) continue;
            const w = p.image.width * p.size * 0.8, h = w * 0.4;
            ctx.globalAlpha = 0.18 * p.alpha * fade;
            ctx.drawImage(sprites.shadow, p.x - offsetX + 10 * p.size - w / 2, p.y - offsetY + 22 * p.size - h / 2, w, h);
        }
    }

    ctx.globalCompositeOperation = kind.add ? 'lighter' : 'source-over';
    for (const p of list) {
        if (p.alpha <= 0.02) continue;
        const image = p.image,
            x = p.x - offsetX, y = p.y - offsetY,
            h = image.height * p.size;
        let w = image.width * p.size;

        if (kind.flip) w = Math.max(1, w * Math.abs(Math.cos(elapsed * p.spin + p.phase)));
        else if (kind.flap) w = Math.max(2, w * (0.25 + 0.75 * Math.abs(Math.sin(elapsed * p.spin + p.phase))));

        ctx.globalAlpha = p.alpha * fade;
        ctx.drawImage(image, x - w / 2, y - h / 2, w, h);
    }
    ctx.restore();
}


// --- Подбор на глаз: game.html?fx ---

function loadRooms() {
    const rooms = JSON.parse(JSON.stringify(DEFAULTS));
    if (!fxMode) return rooms;
    try {
        const saved = JSON.parse(localStorage.getItem(FX_KEY) || '{}');
        for (const id in saved) if (id in rooms) rooms[id] = saved[id];
    } catch (e) {}
    return rooms;
}

function saveRooms() {
    try { localStorage.setItem(FX_KEY, JSON.stringify(ROOMS)); } catch (e) {}
}

let statsAt = 0;

// В панели подбора - сколько источников света видит комната (костры, телепорты)
function fxStats(scene) {
    if (elapsed - statsAt < 1) return;
    statsAt = elapsed;
    const element = document.getElementById('fx-stats');
    if (!element) return;
    const fires = scene && scene.lights ? scene.lights.length : 0,
        teleports = scene && scene.teleports ? Object.keys(scene.teleports).length : 0;
    element.textContent = 'Костров: ' + fires + ', телепортов: ' + teleports + ', эффекты: ' +
        settings.effects(0) + (settings.isLowered() ? ' (снижены: медленно)' : '');
}

function fxPanel() {
    let panel = document.getElementById('fx-panel');
    if (!panel) {
        panel = document.createElement('div');
        panel.id = 'fx-panel';
        panel.style.cssText = 'position:fixed;z-index:20;left:8px;bottom:8px;width:270px;max-height:70vh;overflow:auto;padding:8px 10px;' +
            'background:rgba(12,10,4,.92);color:#f0e2b8;font:12px sans-serif;border:1px solid #ffb800;border-radius:8px';
        // Клики и клавиши в панели не уходят в игру
        for (const type of ['mousedown', 'mouseup', 'click', 'touchstart', 'touchend', 'keydown', 'keyup', 'wheel']) {
            panel.addEventListener(type, (e) => e.stopPropagation(), false);
        }
        document.body.appendChild(panel);
    }
    if (!config) {
        panel.textContent = 'Для предела «' + roomId + '» эффектов нет';
        return;
    }

    const c = config;
    panel.innerHTML = '';
    const head = document.createElement('div');
    head.style.cssText = 'color:#ffb800;font-weight:bold;margin-bottom:4px';
    head.textContent = 'Эффекты: ' + roomId;
    panel.appendChild(head);
    const stats = document.createElement('div');
    stats.id = 'fx-stats';
    stats.style.cssText = 'color:#a89770;margin-bottom:4px';
    panel.appendChild(stats);

    const changed = () => { overlayKey = ''; saveRooms(); };
    const line = (label) => {
        const element = document.createElement('label');
        element.style.cssText = 'display:flex;align-items:center;gap:6px;margin:3px 0';
        element.append(label);
        panel.appendChild(element);
        return element;
    };
    const row = (label, value, min, max, step, onInput) => {
        const input = document.createElement('input'),
            out = document.createElement('span');
        input.type = 'range';
        input.min = min; input.max = max; input.step = step; input.value = value;
        input.style.cssText = 'flex:1;min-width:0;accent-color:#ffb800';
        out.textContent = value;
        out.style.cssText = 'width:34px;text-align:right';
        input.addEventListener('input', () => {
            out.textContent = input.value;
            onInput(parseFloat(input.value));
            changed();
        });
        line(label).append(input, out);
    };
    const color = (label, rgb, onInput) => {
        const input = document.createElement('input');
        input.type = 'color';
        input.value = '#' + rgb.map((v) => v.toString(16).padStart(2, '0')).join('');
        input.addEventListener('input', () => {
            const v = input.value;
            onInput([1, 3, 5].map((i) => parseInt(v.substr(i, 2), 16)));
            changed();
        });
        line(label).append(input);
    };

    c.tint = c.tint || [0, 0, 0, 0];
    color('Оттенок', c.tint.slice(0, 3), (rgb) => { c.tint = [...rgb, c.tint[3]]; });
    row('сила', c.tint[3], 0, 0.6, 0.01, (v) => { c.tint[3] = v; });
    row('Края', c.vignette || 0, 0, 0.9, 0.01, (v) => { c.vignette = v; });
    row('Полумрак', c.dark || 0, 0, 0.9, 0.01, (v) => { c.dark = v; });
    color('цвет полумрака', c.darkColor || [0, 0, 0], (rgb) => { c.darkColor = rgb; });
    row('Свет героя', c.heroLight || HERO_LIGHT, 100, 500, 10, (v) => { c.heroLight = v; });
    row('Свечение', c.glow == null ? 0.4 : c.glow, 0, 1.5, 0.05, (v) => { c.glow = v; });
    row('Облака', c.clouds || 0, 0, 0.5, 0.01, (v) => { c.clouds = v; clouds = []; });
    row('Лучи', c.rays || 0, 0, 0.4, 0.01, (v) => { c.rays = v; });

    for (const [title, list] of [['Частицы', c.particles || []], ['Ближние', c.front || []]]) {
        list.forEach((layer) => {
            const sub = document.createElement('div');
            sub.style.cssText = 'margin-top:6px;color:#ffb800';
            sub.textContent = title + ': ' + layer.kind;
            panel.appendChild(sub);
            row('число', layer.count, 0, 120, 1, (v) => { layer.count = v; });
            row('размер', layer.size || 1, 0.3, 3, 0.1, (v) => { layer.size = v; layers = []; front = []; });
        });
    }

    const buttons = document.createElement('div');
    buttons.style.cssText = 'display:flex;gap:6px;margin-top:8px';
    const button = (text, onClick) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = text;
        b.style.cssText = 'flex:1;padding:4px;background:#2a2210;color:#ffb800;border:1px solid #ffb800;border-radius:4px;cursor:pointer';
        b.addEventListener('click', onClick);
        buttons.appendChild(b);
    };
    const text = document.createElement('textarea');
    text.style.cssText = 'display:none;width:100%;height:120px;margin-top:6px;font:11px monospace';
    button('Экспорт', () => {
        text.style.display = '';
        text.value = JSON.stringify(ROOMS);
        text.select();
        try { navigator.clipboard && navigator.clipboard.writeText(text.value); } catch (e) {}
    });
    button('Сбросить предел', () => {
        ROOMS[roomId] = JSON.parse(JSON.stringify(DEFAULTS[roomId]));
        saveRooms();
        setRoom(roomId);
    });
    panel.appendChild(buttons);
    panel.appendChild(text);
}
