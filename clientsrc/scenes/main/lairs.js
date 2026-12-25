/**
 * Стойбища мобов: вытоптанная земля и декорации вокруг центра - шатры и кости у гоблинов, надгробия на кладбище.
 * Без спрайтов: все рисуется кодом, раскладка зависит только от координат стойбища
 */
const NAMES = {goblin: 'Стойбище гоблинов', graveyard: 'Кладбище', cemetery: 'Старое кладбище', village: 'Деревня', hut: 'Хижина', glowgrove: 'Грибная роща'},
    ICONS = {goblin: '⛺', graveyard: '🪦', cemetery: '✝️', village: '🏚️', hut: '🏠', glowgrove: '🍄'},
    GROUND_RADIUS = 140; // px: вытоптанное пятно вокруг центра

export default {set, drawGround, items, NAMES, ICONS};

let lairs = [],
    props = [];


function noise(seed) {
    const value = Math.sin(seed * 12.9898) * 43758.5453;

    return value - Math.floor(value);
}


function set(list) {
    lairs = list || [];
    props = [];

    for (const lair of lairs) {
        const seed = lair.x * 0.31 + lair.y * 0.17;

        if (lair.kind === 'goblin') {
            // Два шатра друг против друга и кости вокруг
            props.push(new Tent(lair.x - 55, lair.y + 10, seed, 1));
            props.push(new Tent(lair.x + 50, lair.y - 18, seed + 5, -1));
            scatter(lair, seed, 9, 40, 130, (x, y, s) => new Bones(x, y, s));
        }
        else if (lair.kind === 'graveyard') {
            scatter(lair, seed, 12, 30, 135, (x, y, s) => new Tombstone(x, y, s));
            scatter(lair, seed + 30, 5, 35, 130, (x, y, s) => new GraveCross(x, y, s));
            scatter(lair, seed + 40, 4, 50, 140, (x, y, s) => new Bones(x, y, s));
        }
        else if (lair.kind === 'cemetery') {
            scatter(lair, seed, 18, 25, 145, (x, y, s) => new Tombstone(x, y, s));
            scatter(lair, seed + 30, 14, 25, 150, (x, y, s) => new GraveCross(x, y, s));
            scatter(lair, seed + 60, 5, 40, 140, (x, y, s) => new Bones(x, y, s));
        }
        else if (lair.kind === 'hut') {
            props.push(new Hut(lair.x, lair.y, seed, 1));
        }
        else if (lair.kind === 'village') {
            // В каждой деревне все три стиля хижин: бревенчатая, на сваях и круглая
            const baseStyle = Math.floor(noise(seed + 3) * 3);
            props.push(new Hut(lair.x - 82, lair.y + 4, seed, 1, baseStyle));
            props.push(new Hut(lair.x + 58, lair.y - 20, seed + 5, -1, (baseStyle + 1) % 3));
            props.push(new Hut(lair.x + 2, lair.y + 42, seed + 9, 1, (baseStyle + 2) % 3));
            scatter(lair, seed + 70, 6, 95, 150, (x, y, s) => new FencePost(x, y, s));
        }
        else if (lair.kind === 'glowgrove') {
            // Грибная роща: крупные светящиеся грибы кольцом и парящие споры
            scatter(lair, seed, 7, 58, 142, (x, y, s) => new GlowMushroom(x, y, s, 1));
            scatter(lair, seed + 20, 5, 72, 158, (x, y, s) => new GlowMushroom(x, y, s, 0.68));
            scatter(lair, seed + 50, 12, 28, 164, (x, y, s) => new GlowMote(x, y, s));
        }
    }
}


// Кольцами вокруг центра, не слипаясь
function scatter(lair, seed, count, near, far, make) {
    for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2 + noise(seed + i) * 0.7,
            distance = near + noise(seed + i * 2.3) * (far - near);

        props.push(make(lair.x + Math.cos(angle) * distance, lair.y + Math.sin(angle) * distance * 0.8, seed + i * 7.7));
    }
}


/**
 * Для общей отрисовки с сортировкой по высоте: {y, item}
 */
function items() {
    return props.map((prop) => ({y: prop.y, item: prop}));
}


/**
 * Вытоптанная земля под стойбищем: рисуется под юнитами и декорациями
 */
function drawGround(camera) {
    const context = camera.context;

    for (const lair of lairs) {
        const x = lair.x - camera.x,
            y = lair.y - camera.y,
            color = lair.kind === 'graveyard' || lair.kind === 'cemetery' ? '38,30,40'
                : lair.kind === 'glowgrove' ? '34,146,124'
                : lair.kind === 'village' || lair.kind === 'hut' ? '74,56,34' : '62,44,26',
            radius = lair.kind === 'village' ? 170 : lair.kind === 'glowgrove' ? 190 : GROUND_RADIUS,
            gradient = context.createRadialGradient(x, y, 10, x, y, radius);

        gradient.addColorStop(0, 'rgba(' + color + ',0.55)');
        gradient.addColorStop(0.7, 'rgba(' + color + ',0.32)');
        gradient.addColorStop(1, 'rgba(' + color + ',0)');

        context.save();
        context.translate(x, y);
        context.scale(1, 0.8);
        context.translate(-x, -y);
        context.fillStyle = gradient;
        context.beginPath();
        context.arc(x, y, radius, 0, Math.PI * 2);
        context.fill();
        context.restore();
    }
}


function shadow(context, w, h) {
    context.fillStyle = 'rgba(0,0,0,0.28)';
    context.beginPath();
    context.ellipse(w * 0.12, h * 0.1, w * 0.62, h * 0.2, 0, 0, Math.PI * 2);
    context.fill();
}


/**
 * Шатер из шкур на жердях: основание на земле в (x, y)
 */
function Tent(x, y, seed, flip) {
    this.x = x;
    this.y = y;
    this.flip = flip;
    this.width = 58 + noise(seed) * 10;
    this.height = 44 + noise(seed + 1) * 8;
    this.hue = noise(seed + 2);
}

// x, y - середина основания
function centered() {
    return {left: this.x - this.width / 2, right: this.x + this.width / 2, top: this.y - this.height, bottom: this.y};
}


Tent.prototype.bounds = centered;

Tent.prototype.draw = function (camera) {
    const context = camera.context,
        w = this.width,
        h = this.height,
        tone = this.hue;

    context.save();
    context.translate(this.x - camera.x, this.y - camera.y);
    context.scale(this.flip, 1);

    shadow(context, w, h * 0.6);

    // Жерди, торчащие над вершиной
    context.strokeStyle = '#3a2a1a';
    context.lineWidth = 2.2;
    context.beginPath();
    context.moveTo(-3, -h * 0.9);
    context.lineTo(-7, -h - 9);
    context.moveTo(3, -h * 0.9);
    context.lineTo(8, -h - 8);
    context.stroke();

    // Освещенная и теневая стороны шкуры
    const left = 'rgb(' + Math.round(118 + tone * 24) + ',' + Math.round(92 + tone * 18) + ',58)',
        right = 'rgb(' + Math.round(78 + tone * 16) + ',' + Math.round(60 + tone * 12) + ',38)';

    context.fillStyle = left;
    context.beginPath();
    context.moveTo(-w / 2, 0);
    context.lineTo(0, -h);
    context.lineTo(2, 0);
    context.closePath();
    context.fill();

    context.fillStyle = right;
    context.beginPath();
    context.moveTo(2, 0);
    context.lineTo(0, -h);
    context.lineTo(w / 2, 0);
    context.closePath();
    context.fill();

    // Вход
    context.fillStyle = '#1b130c';
    context.beginPath();
    context.moveTo(-w * 0.09, 0);
    context.lineTo(2, -h * 0.5);
    context.lineTo(w * 0.13, 0);
    context.closePath();
    context.fill();

    // Заплаты и швы
    context.strokeStyle = 'rgba(30,20,10,0.55)';
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(-w * 0.28, -h * 0.12);
    context.lineTo(-w * 0.05, -h * 0.62);
    context.moveTo(w * 0.22, -h * 0.1);
    context.lineTo(w * 0.07, -h * 0.55);
    context.stroke();

    context.fillStyle = 'rgba(160,140,100,0.45)';
    context.fillRect(-w * 0.3, -h * 0.3, w * 0.13, h * 0.12);

    context.restore();
};


/**
 * Кости: пара перекрещенных и иногда череп
 */
function Bones(x, y, seed) {
    this.x = x;
    this.y = y;
    this.angle = (noise(seed) - 0.5) * 1.6;
    this.size = 5 + noise(seed + 1) * 4;
    this.skull = noise(seed + 2) < 0.3;
}

Bones.prototype.draw = function (camera) {
    const context = camera.context,
        s = this.size;

    context.save();
    context.translate(this.x - camera.x, this.y - camera.y);

    context.fillStyle = 'rgba(0,0,0,0.22)';
    context.beginPath();
    context.ellipse(1, 2, s * 1.2, s * 0.35, 0, 0, Math.PI * 2);
    context.fill();

    context.strokeStyle = '#d8cfb8';
    context.lineCap = 'round';
    context.lineWidth = 2.2;
    for (const turn of [0.5, -0.5]) {
        const a = this.angle + turn;
        context.beginPath();
        context.moveTo(-Math.cos(a) * s, -Math.sin(a) * s * 0.4 - 2);
        context.lineTo(Math.cos(a) * s, Math.sin(a) * s * 0.4 - 2);
        context.stroke();
    }

    // Суставы на концах
    context.fillStyle = '#e6dfca';
    for (const turn of [0.5, -0.5]) {
        const a = this.angle + turn;
        for (const sign of [-1, 1]) {
            context.beginPath();
            context.arc(sign * Math.cos(a) * s, sign * Math.sin(a) * s * 0.4 - 2, 1.5, 0, Math.PI * 2);
            context.fill();
        }
    }

    if (this.skull) {
        context.fillStyle = '#ece6d2';
        context.beginPath();
        context.ellipse(0, -4, 4.2, 3.6, 0, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = '#2a2420';
        context.fillRect(-2.4, -5, 1.6, 1.8);
        context.fillRect(0.9, -5, 1.6, 1.8);
    }

    context.restore();
};


/**
 * Крест на могиле: каменный или деревянный, чуть завалившийся, на холмике
 */
function GraveCross(x, y, seed) {
    this.x = x;
    this.y = y;
    this.height = 22 + noise(seed) * 14;
    this.width = 12 + noise(seed + 1) * 6;
    this.tilt = (noise(seed + 2) - 0.5) * 0.35;
    this.wooden = noise(seed + 3) < 0.35;
    this.mossy = noise(seed + 4) < 0.4;
    this.tone = noise(seed + 5);
}

GraveCross.prototype.draw = function (camera) {
    const context = camera.context,
        h = this.height,
        w = this.width,
        grey = Math.round(112 + this.tone * 44);

    context.save();
    context.translate(this.x - camera.x, this.y - camera.y);

    // Холмик и тень
    context.fillStyle = 'rgba(36,26,20,0.75)';
    context.beginPath();
    context.ellipse(0, 1, w * 1.15, 5, 0, 0, Math.PI * 2);
    context.fill();

    context.rotate(this.tilt);

    context.fillStyle = this.wooden ? 'rgb(' + Math.round(104 + this.tone * 24) + ',' + Math.round(72 + this.tone * 20) + ',42)' : 'rgb(' + grey + ',' + grey + ',' + (grey - 6) + ')';
    context.strokeStyle = 'rgba(24,20,16,0.65)';
    context.lineWidth = 1;
    // Вертикальная часть
    context.fillRect(-w * 0.14, -h, w * 0.28, h);
    context.strokeRect(-w * 0.14, -h, w * 0.28, h);
    // Перекладина
    context.fillRect(-w * 0.55, -h * 0.68, w * 1.1, w * 0.24);
    context.strokeRect(-w * 0.55, -h * 0.68, w * 1.1, w * 0.24);

    if (this.mossy) {
        context.fillStyle = 'rgba(82,116,48,0.55)';
        context.fillRect(-w * 0.14, -h * 0.32, w * 0.28, h * 0.18);
    }
    context.restore();
};


/**
 * Хижина: три разных стиля — бревенчатая (0), на сваях (1) и круглая с травяной крышей (2).
 * Стиль выбирается по seed или задаётся явно, чтобы в деревне встречались все три.
 */
function Hut(x, y, seed, flip, stylePos) {
    this.x = x;
    this.y = y;
    this.flip = flip;
    const picked = stylePos != null ? stylePos : Math.floor(noise(seed + 3) * 3);
    this.style = ((picked % 3) + 3) % 3;
    this.width = this.style === 1 ? 62 + noise(seed) * 14
        : this.style === 2 ? 70 + noise(seed) * 14 : 66 + noise(seed) * 16;
    this.height = this.style === 1 ? 92 + noise(seed + 1) * 16
        : this.style === 2 ? 78 + noise(seed + 1) * 14 : 82 + noise(seed + 1) * 16;
    this.tone = noise(seed + 2);
    this.roofTone = noise(seed + 4);
    this.mossy = noise(seed + 5) < 0.55;
    this.chimney = noise(seed + 6) < 0.7;
    this.lantern = noise(seed + 7) < 0.6;
}

Hut.prototype.bounds = centered;

Hut.prototype.draw = function (camera) {
    const context = camera.context;

    context.save();
    context.translate(this.x - camera.x, this.y - camera.y);
    context.scale(this.flip, 1);

    if (this.style === 1) this.drawStilt(context);
    else if (this.style === 2) this.drawRound(context);
    else this.drawCabin(context);

    context.restore();
};

// Бревенчатая хижина: каменный цоколь, стены из брёвен, соломенная или мшистая крыша
Hut.prototype.drawCabin = function (context) {
    const w = this.width,
        h = this.height,
        tone = this.tone,
        roofTone = this.roofTone;

    context.fillStyle = 'rgba(0,0,0,0.3)';
    context.beginPath();
    context.ellipse(0, 2, w * 0.6, h * 0.16, 0, 0, Math.PI * 2);
    context.fill();

    const baseH = h * 0.22;
    context.fillStyle = 'rgb(' + Math.round(92 + tone * 16) + ',' + Math.round(88 + tone * 14) + ',' + Math.round(84 + tone * 12) + ')';
    context.fillRect(-w * 0.46, -baseH, w * 0.92, baseH);
    context.strokeStyle = 'rgba(26,22,18,0.55)';
    context.lineWidth = 1.2;
    context.strokeRect(-w * 0.46, -baseH, w * 0.92, baseH);

    const wallTop = -h * 0.7,
        wallH = h * 0.48;
    context.fillStyle = 'rgb(' + Math.round(114 + tone * 20) + ',' + Math.round(78 + tone * 16) + ',46)';
    context.fillRect(-w * 0.42, wallTop, w * 0.84, wallH);
    context.strokeStyle = 'rgba(42,28,16,0.5)';
    for (let i = 1; i < 4; i++) {
        const yy = wallTop + wallH * i / 4;
        context.beginPath();
        context.moveTo(-w * 0.42, yy);
        context.lineTo(w * 0.42, yy);
        context.stroke();
    }
    context.strokeRect(-w * 0.42, wallTop, w * 0.84, wallH);

    const roofBottom = wallTop + 4,
        roofPeak = -h,
        overhang = w * 0.14;
    context.fillStyle = roofTone < 0.55
        ? 'rgb(' + Math.round(178 + tone * 24) + ',' + Math.round(142 + tone * 20) + ',62)'
        : 'rgb(' + Math.round(126 + tone * 22) + ',' + Math.round(132 + tone * 18) + ',62)';
    context.beginPath();
    context.moveTo(-w * 0.5 - overhang, roofBottom);
    context.lineTo(-w * 0.15, roofPeak);
    context.lineTo(w * 0.15, roofPeak);
    context.lineTo(w * 0.5 + overhang, roofBottom);
    context.closePath();
    context.fill();
    context.strokeStyle = 'rgba(62,42,18,0.6)';
    context.lineWidth = 1.4;
    context.stroke();
    context.strokeStyle = 'rgba(98,68,28,0.45)';
    context.lineWidth = 1;
    for (let i = -3; i <= 3; i++) {
        context.beginPath();
        context.moveTo(w * 0.045 * i, roofPeak + 5);
        context.lineTo(w * 0.095 * i, roofBottom - 3);
        context.stroke();
    }

    if (this.chimney) {
        context.fillStyle = 'rgb(' + Math.round(96 + tone * 18) + ',86,80)';
        context.fillRect(w * 0.2, roofPeak + 4, w * 0.11, h * 0.2);
        context.strokeStyle = 'rgba(30,24,20,0.55)';
        context.strokeRect(w * 0.2, roofPeak + 4, w * 0.11, h * 0.2);
    }

    context.fillStyle = '#2a1b10';
    context.fillRect(-w * 0.1, -h * 0.44, w * 0.22, h * 0.32);
    context.strokeStyle = 'rgba(120,84,44,0.8)';
    context.strokeRect(-w * 0.1, -h * 0.44, w * 0.22, h * 0.32);

    context.fillStyle = '#d8b65a';
    context.fillRect(w * 0.16, -h * 0.43, w * 0.16, h * 0.13);
    context.strokeStyle = 'rgba(40,28,16,0.8)';
    context.strokeRect(w * 0.16, -h * 0.43, w * 0.16, h * 0.13);
    context.beginPath();
    context.moveTo(w * 0.24, -h * 0.43);
    context.lineTo(w * 0.24, -h * 0.30);
    context.moveTo(w * 0.16, -h * 0.365);
    context.lineTo(w * 0.32, -h * 0.365);
    context.stroke();

    if (this.mossy) {
        context.fillStyle = 'rgba(78,112,44,0.45)';
        context.beginPath();
        context.ellipse(-w * 0.22, roofBottom - 8, w * 0.14, 4, 0, 0, Math.PI * 2);
        context.fill();
    }
};

// Хижина на сваях: дощатый настил, лестница, мшистая/камышовая крыша и фонарь
Hut.prototype.drawStilt = function (context) {
    const w = this.width,
        h = this.height,
        tone = this.tone,
        roofTone = this.roofTone,
        deckY = -h * 0.3,
        deckH = 6,
        wallBottom = deckY - deckH,
        wallTop = -h * 0.78,
        wallH = wallBottom - wallTop;

    context.fillStyle = 'rgba(0,0,0,0.3)';
    context.beginPath();
    context.ellipse(0, 2, w * 0.64, h * 0.13, 0, 0, Math.PI * 2);
    context.fill();

    // Сваи
    const postColor = '#55391f',
        postHi = '#7a5430';
    for (const px of [-w * 0.33, -w * 0.12, w * 0.16, w * 0.35]) {
        context.fillStyle = postColor;
        context.fillRect(px - 3, deckY, 6, -deckY + 2);
        context.fillStyle = postHi;
        context.fillRect(px - 3, deckY, 2, -deckY + 2);
    }
    context.strokeStyle = 'rgba(52,34,18,0.7)';
    context.lineWidth = 1.4;
    context.beginPath();
    context.moveTo(-w * 0.33, -h * 0.03);
    context.lineTo(-w * 0.12, deckY);
    context.moveTo(w * 0.16, deckY);
    context.lineTo(w * 0.35, -h * 0.03);
    context.stroke();

    // Лестница слева
    context.strokeStyle = '#5d3f22';
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(-w * 0.44, 0);
    context.lineTo(-w * 0.4, wallBottom);
    context.moveTo(-w * 0.34, 0);
    context.lineTo(-w * 0.3, wallBottom);
    context.stroke();
    for (let i = 1; i < 4; i++) {
        const t = i / 4;
        context.beginPath();
        context.moveTo(-w * 0.44 + w * 0.04 * t, wallBottom * t);
        context.lineTo(-w * 0.34 + w * 0.04 * t, wallBottom * t);
        context.stroke();
    }

    // Настил
    context.fillStyle = 'rgb(' + Math.round(128 + tone * 20) + ',' + Math.round(90 + tone * 16) + ',52)';
    context.fillRect(-w * 0.46, deckY - 4, w * 0.92, deckH);
    context.strokeStyle = 'rgba(40,26,14,0.7)';
    context.lineWidth = 1.2;
    context.strokeRect(-w * 0.46, deckY - 4, w * 0.92, deckH);
    context.beginPath();
    for (let i = -4; i <= 4; i++) {
        context.moveTo(w * 0.1 * i, deckY - 4);
        context.lineTo(w * 0.1 * i, deckY + 2);
    }
    context.stroke();

    // Дощатые стены
    context.fillStyle = 'rgb(' + Math.round(124 + tone * 22) + ',' + Math.round(88 + tone * 16) + ',52)';
    context.fillRect(-w * 0.36, wallTop, w * 0.72, wallH);
    context.strokeStyle = 'rgba(42,28,16,0.5)';
    context.lineWidth = 1;
    for (let i = 1; i < 7; i++) {
        const xx = -w * 0.36 + w * 0.72 * i / 7;
        context.beginPath();
        context.moveTo(xx, wallTop);
        context.lineTo(xx, wallBottom);
        context.stroke();
    }
    context.strokeStyle = 'rgba(38,25,14,0.65)';
    context.lineWidth = 1.3;
    context.strokeRect(-w * 0.36, wallTop, w * 0.72, wallH);

    // Дверь
    context.fillStyle = '#22160d';
    context.fillRect(-w * 0.22, wallBottom - h * 0.28, w * 0.17, h * 0.28);
    context.strokeStyle = 'rgba(130,94,50,0.85)';
    context.strokeRect(-w * 0.22, wallBottom - h * 0.28, w * 0.17, h * 0.28);

    // Окно с теплым светом
    context.fillStyle = '#e2bf63';
    context.fillRect(w * 0.09, wallTop + wallH * 0.26, w * 0.16, h * 0.12);
    context.strokeStyle = 'rgba(40,28,16,0.8)';
    context.strokeRect(w * 0.09, wallTop + wallH * 0.26, w * 0.16, h * 0.12);
    context.beginPath();
    context.moveTo(w * 0.17, wallTop + wallH * 0.26);
    context.lineTo(w * 0.17, wallTop + wallH * 0.26 + h * 0.12);
    context.stroke();

    // Крыша из камыша или мха, с широким свесом
    const roofBottom = wallTop + 4,
        roofPeak = -h,
        overhang = w * 0.17;
    context.fillStyle = roofTone < 0.5
        ? 'rgb(' + Math.round(108 + tone * 20) + ',' + Math.round(126 + tone * 18) + ',58)'
        : 'rgb(' + Math.round(158 + tone * 22) + ',' + Math.round(122 + tone * 16) + ',64)';
    context.beginPath();
    context.moveTo(-w * 0.36 - overhang, roofBottom);
    context.lineTo(-w * 0.08, roofPeak);
    context.lineTo(w * 0.12, roofPeak + 5);
    context.lineTo(w * 0.36 + overhang, roofBottom);
    context.closePath();
    context.fill();
    context.strokeStyle = 'rgba(52,38,18,0.65)';
    context.lineWidth = 1.4;
    context.stroke();
    context.strokeStyle = 'rgba(82,64,30,0.45)';
    context.lineWidth = 1;
    for (let i = -2; i <= 2; i++) {
        context.beginPath();
        context.moveTo(w * 0.06 * i, roofPeak + 7);
        context.lineTo(w * 0.12 * i, roofBottom - 3);
        context.stroke();
    }

    if (this.mossy) {
        context.fillStyle = 'rgba(68,108,42,0.5)';
        context.beginPath();
        context.ellipse(-w * 0.16, roofBottom - 7, w * 0.16, 4, 0, 0, Math.PI * 2);
        context.fill();
        context.strokeStyle = 'rgba(68,108,42,0.45)';
        context.lineWidth = 2;
        context.beginPath();
        context.moveTo(-w * 0.3, roofBottom + 1);
        context.lineTo(-w * 0.3, roofBottom + 8);
        context.moveTo(-w * 0.24, roofBottom + 1);
        context.lineTo(-w * 0.24, roofBottom + 6);
        context.stroke();
    }

    if (this.lantern) {
        const lx = -w * 0.13;
        context.strokeStyle = '#3a2a1a';
        context.lineWidth = 1.4;
        context.beginPath();
        context.moveTo(lx, roofBottom);
        context.lineTo(lx, roofBottom + 8);
        context.stroke();
        context.fillStyle = 'rgba(255,214,112,0.22)';
        context.beginPath();
        context.arc(lx, roofBottom + 13, 10, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = '#ffd36b';
        context.fillRect(lx - 3, roofBottom + 9, 6, 8);
        context.strokeStyle = '#3a2a1a';
        context.strokeRect(lx - 3, roofBottom + 9, 6, 8);
    }
};

// Круглая хижина: плетёно-глиняные стены, коническая травяная крыша, арочная дверь и круглое окно
Hut.prototype.drawRound = function (context) {
    const w = this.width,
        h = this.height,
        tone = this.tone,
        roofTone = this.roofTone,
        baseH = h * 0.14,
        wallX = w * 0.3,
        wallY = -(baseH + h * 0.24),
        wallRy = h * 0.27,
        wallTop = wallY - wallRy;

    context.fillStyle = 'rgba(0,0,0,0.3)';
    context.beginPath();
    context.ellipse(0, 2, w * 0.55, h * 0.16, 0, 0, Math.PI * 2);
    context.fill();

    // Каменный цоколь
    context.fillStyle = 'rgb(' + Math.round(92 + tone * 16) + ',' + Math.round(88 + tone * 14) + ',' + Math.round(82 + tone * 12) + ')';
    context.fillRect(-w * 0.32, -baseH, w * 0.64, baseH);
    context.strokeStyle = 'rgba(26,22,18,0.55)';
    context.lineWidth = 1.2;
    context.strokeRect(-w * 0.32, -baseH, w * 0.64, baseH);

    // Круглые стены
    context.fillStyle = 'rgb(' + Math.round(144 + tone * 20) + ',' + Math.round(122 + tone * 16) + ',84)';
    context.beginPath();
    context.ellipse(0, wallY, wallX, wallRy, 0, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = 'rgba(46,34,20,0.55)';
    context.lineWidth = 1.3;
    context.stroke();

    // Плетёные вертикальные прожилки
    context.save();
    context.beginPath();
    context.ellipse(0, wallY, wallX, wallRy, 0, 0, Math.PI * 2);
    context.clip();
    context.strokeStyle = 'rgba(76,52,28,0.35)';
    context.lineWidth = 1;
    for (let i = -3; i <= 3; i++) {
        context.beginPath();
        context.moveTo(w * 0.085 * i, wallTop);
        context.quadraticCurveTo(w * 0.11 * i, wallY, w * 0.075 * i, wallY + wallRy);
        context.stroke();
    }
    context.restore();

    // Коническая крыша
    const roofBase = wallTop + 3,
        roofPeak = -h,
        roofW = w * 0.49;
    context.fillStyle = roofTone < 0.5
        ? 'rgb(' + Math.round(176 + tone * 24) + ',' + Math.round(140 + tone * 18) + ',62)'
        : 'rgb(' + Math.round(116 + tone * 20) + ',' + Math.round(136 + tone * 18) + ',58)';
    context.beginPath();
    context.moveTo(-roofW, roofBase);
    context.quadraticCurveTo(-w * 0.24, roofPeak + h * 0.14, 0, roofPeak);
    context.quadraticCurveTo(w * 0.24, roofPeak + h * 0.14, roofW, roofBase);
    context.closePath();
    context.fill();
    context.strokeStyle = 'rgba(54,38,18,0.65)';
    context.lineWidth = 1.4;
    context.stroke();

    context.strokeStyle = 'rgba(94,66,28,0.4)';
    context.lineWidth = 1;
    for (let i = -3; i <= 3; i++) {
        context.beginPath();
        context.moveTo(w * 0.025 * i, roofPeak + 4);
        context.quadraticCurveTo(w * 0.12 * i, roofBase - h * 0.2, w * 0.15 * i, roofBase - 2);
        context.stroke();
    }

    if (this.mossy) {
        context.fillStyle = 'rgba(70,108,42,0.48)';
        context.beginPath();
        context.ellipse(-w * 0.2, roofBase - h * 0.12, w * 0.14, 4, -0.3, 0, Math.PI * 2);
        context.fill();
        // Маленькие красные грибочки на крыше
        context.fillStyle = '#7a5a34';
        context.fillRect(w * 0.16, roofBase - h * 0.17, 2, 6);
        context.fillStyle = '#b8392b';
        context.beginPath();
        context.ellipse(w * 0.16 + 1, roofBase - h * 0.17, 5, 3, 0, Math.PI, 0);
        context.fill();
    }

    // Арочная дверь
    context.fillStyle = '#2a1b10';
    context.beginPath();
    context.moveTo(-w * 0.2, wallY + wallRy * 0.9);
    context.lineTo(-w * 0.2, wallY);
    context.quadraticCurveTo(-w * 0.12, wallY - wallRy * 0.25, -w * 0.04, wallY);
    context.lineTo(-w * 0.04, wallY + wallRy * 0.9);
    context.closePath();
    context.fill();
    context.strokeStyle = 'rgba(130,94,50,0.85)';
    context.lineWidth = 1.2;
    context.stroke();

    // Круглое окно
    context.fillStyle = '#e2bf63';
    context.beginPath();
    context.arc(w * 0.14, wallY + 1, w * 0.085, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = 'rgba(40,28,16,0.8)';
    context.stroke();
    context.beginPath();
    context.moveTo(w * 0.14, wallY + 1 - w * 0.085);
    context.lineTo(w * 0.14, wallY + 1 + w * 0.085);
    context.moveTo(w * 0.14 - w * 0.085, wallY + 1);
    context.lineTo(w * 0.14 + w * 0.085, wallY + 1);
    context.stroke();
};

// Светящийся гигантский гриб Грибной рощи
const GLOW_HUES = [
    {cap: [92, 224, 198], spot: [214, 255, 244], rim: 'rgba(92,224,198,'},
    {cap: [156, 128, 242], spot: [236, 224, 255], rim: 'rgba(156,128,242,'},
    {cap: [246, 190, 86], spot: [255, 244, 208], rim: 'rgba(246,190,86,'},
];

function GlowMushroom(x, y, seed, scale) {
    this.x = x;
    this.y = y;
    this.scale = scale;
    this.size = (48 + noise(seed) * 28) * scale;
    this.height = this.size * (1.25 + noise(seed + 1) * 0.25);
    this.tone = noise(seed + 2);
    this.flip = noise(seed + 3) < 0.5 ? -1 : 1;
    this.hue = GLOW_HUES[Math.floor(noise(seed + 4) * GLOW_HUES.length) % GLOW_HUES.length];
    this.phase = noise(seed + 5) * Math.PI * 2;
}

GlowMushroom.prototype.bounds = function () {
    return {left: this.x - this.size / 2, right: this.x + this.size / 2, top: this.y - this.height, bottom: this.y};
};

GlowMushroom.prototype.draw = function (camera) {
    const context = camera.context,
        s = this.size,
        h = this.height,
        hue = this.hue,
        pulse = 0.85 + Math.sin(Date.now() / 700 + this.phase) * 0.15;

    context.save();
    context.translate(this.x - camera.x, this.y - camera.y);
    context.scale(this.flip, 1);

    // Тень на земле
    context.fillStyle = 'rgba(0,0,0,0.28)';
    context.beginPath();
    context.ellipse(0, 2, s * 0.62, s * 0.2, 0, 0, Math.PI * 2);
    context.fill();

    // Свечение вокруг шляпки
    const glow = context.createRadialGradient(0, -h + s * 0.2, 2, 0, -h + s * 0.2, s * 1.45);
    glow.addColorStop(0, hue.rim + (0.34 * pulse) + ')');
    glow.addColorStop(0.55, hue.rim + (0.12 * pulse) + ')');
    glow.addColorStop(1, hue.rim + '0)');
    context.fillStyle = glow;
    context.beginPath();
    context.arc(0, -h + s * 0.2, s * 1.45, 0, Math.PI * 2);
    context.fill();

    // Ножка, слегка изогнутая
    const stemW = s * (0.16 + this.tone * 0.06);
    context.fillStyle = 'rgb(' + Math.round(196 + this.tone * 24) + ',' + Math.round(192 + this.tone * 20) + ',' + Math.round(166 + this.tone * 16) + ')';
    context.beginPath();
    context.moveTo(-stemW * 0.65, 0);
    context.quadraticCurveTo(-stemW * 0.5, -h * 0.5, -stemW, -h + s * 0.16);
    context.lineTo(stemW, -h + s * 0.16);
    context.quadraticCurveTo(stemW * 0.5, -h * 0.5, stemW * 0.65, 0);
    context.closePath();
    context.fill();
    context.strokeStyle = 'rgba(40,34,26,0.45)';
    context.lineWidth = 1;
    context.stroke();

    // Шляпка
    const capY = -h + s * 0.12,
        capW = s * (0.58 + this.tone * 0.12),
        capH = s * 0.44;
    context.fillStyle = 'rgb(' + hue.cap.map((c) => Math.round(c * (0.72 + this.tone * 0.22))).join(',') + ')';
    context.beginPath();
    context.moveTo(-capW, capY);
    context.bezierCurveTo(-capW * 0.92, capY - capH * 1.1, -capW * 0.24, capY - capH, 0, capY - capH);
    context.bezierCurveTo(capW * 0.24, capY - capH, capW * 0.92, capY - capH * 1.1, capW, capY);
    context.quadraticCurveTo(0, capY + capH * 0.28, -capW, capY);
    context.closePath();
    context.fill();
    context.strokeStyle = 'rgba(30,26,22,0.5)';
    context.lineWidth = 1.2;
    context.stroke();

    // Нижние пластинки и пятна
    context.fillStyle = 'rgba(30,26,22,0.18)';
    context.beginPath();
    context.ellipse(0, capY + 1, capW * 0.78, capH * 0.1, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = 'rgba(' + hue.spot.join(',') + ',' + (0.72 * pulse) + ')';
    const spots = [[-0.44, -0.34, 0.11], [-0.08, -0.62, 0.14], [0.3, -0.4, 0.1], [0.5, -0.18, 0.07], [-0.16, -0.22, 0.07]];
    for (const [sx, sy, sr] of spots) {
        context.beginPath();
        context.ellipse(capW * sx, capY + capH * sy, capW * sr, capW * sr * 0.72, 0, 0, Math.PI * 2);
        context.fill();
    }

    context.restore();
};

// Парящая светящаяся спора у Грибной рощи
function GlowMote(x, y, seed) {
    this.x = x;
    this.y = y;
    this.size = 1.6 + noise(seed) * 2.6;
    this.drift = (noise(seed + 1) - 0.5) * 18;
    this.lift = 12 + noise(seed + 2) * 58;
    this.phase = noise(seed + 3) * Math.PI * 2;
    this.hue = GLOW_HUES[Math.floor(noise(seed + 4) * GLOW_HUES.length) % GLOW_HUES.length];
}

GlowMote.prototype.draw = function (camera) {
    const context = camera.context,
        t = Date.now() / 900,
        x = this.x - camera.x + this.drift + Math.sin(t + this.phase) * 8,
        y = this.y - camera.y - this.lift + Math.cos(t * 0.7 + this.phase) * 6,
        r = this.size * (2.4 + Math.sin(t * 1.3 + this.phase) * 0.5),
        alpha = 0.55 + Math.sin(t * 1.7 + this.phase) * 0.25;

    const glow = context.createRadialGradient(x, y, 0, x, y, r * 2.4);
    glow.addColorStop(0, this.hue.rim + alpha + ')');
    glow.addColorStop(0.45, this.hue.rim + (alpha * 0.35) + ')');
    glow.addColorStop(1, this.hue.rim + '0)');
    context.save();
    context.fillStyle = glow;
    context.beginPath();
    context.arc(x, y, r * 2.4, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = 'rgba(232,255,248,' + Math.min(0.9, alpha + 0.2) + ')';
    context.beginPath();
    context.arc(x, y, this.size * 0.65, 0, Math.PI * 2);
    context.fill();
    context.restore();
};


/**
 * Столб плетня/забора у деревни
 */
function FencePost(x, y, seed) {
    this.x = x;
    this.y = y;
    this.height = 16 + noise(seed) * 10;
    this.tilt = (noise(seed + 1) - 0.5) * 0.2;
}

FencePost.prototype.draw = function (camera) {
    const context = camera.context,
        h = this.height;
    context.save();
    context.translate(this.x - camera.x, this.y - camera.y);
    context.fillStyle = 'rgba(0,0,0,0.22)';
    context.beginPath();
    context.ellipse(0, 1, 5, 2, 0, 0, Math.PI * 2);
    context.fill();
    context.rotate(this.tilt);
    context.fillStyle = '#5d3f22';
    context.fillRect(-1.5, -h, 3, h);
    context.fillStyle = '#7b5630';
    context.fillRect(-1.5, -h, 1.2, h);
    context.restore();
};


/**
 * Надгробие: скругленный камень с крестом или полосами, чуть завалившийся, на холмике
 */
function Tombstone(x, y, seed) {
    this.x = x;
    this.y = y;
    this.width = 14 + noise(seed) * 8;
    this.height = 20 + noise(seed + 1) * 10;
    this.tilt = (noise(seed + 2) - 0.5) * 0.28;
    this.cross = noise(seed + 3) < 0.45;
    this.mossy = noise(seed + 4) < 0.35;
    this.tone = noise(seed + 5);
}

Tombstone.prototype.draw = function (camera) {
    const context = camera.context,
        w = this.width,
        h = this.height,
        grey = Math.round(108 + this.tone * 40);

    context.save();
    context.translate(this.x - camera.x, this.y - camera.y);

    // Холмик и тень
    context.fillStyle = 'rgba(40,30,22,0.7)';
    context.beginPath();
    context.ellipse(0, 1, w * 0.85, 4, 0, 0, Math.PI * 2);
    context.fill();

    context.rotate(this.tilt);

    // Камень: скругленный верх, темнее к краю
    const gradient = context.createLinearGradient(-w / 2, 0, w / 2, 0);
    gradient.addColorStop(0, 'rgb(' + (grey + 26) + ',' + (grey + 24) + ',' + (grey + 20) + ')');
    gradient.addColorStop(1, 'rgb(' + (grey - 34) + ',' + (grey - 34) + ',' + (grey - 30) + ')');
    context.fillStyle = gradient;
    context.beginPath();
    context.moveTo(-w / 2, 0);
    context.lineTo(-w / 2, -h + w / 2);
    context.arc(0, -h + w / 2, w / 2, Math.PI, 0);
    context.lineTo(w / 2, 0);
    context.closePath();
    context.fill();
    context.lineWidth = 1;
    context.strokeStyle = 'rgba(25,22,20,0.55)';
    context.stroke();

    // Резьба
    context.strokeStyle = 'rgba(30,26,24,0.6)';
    context.lineWidth = 1.4;
    context.beginPath();
    if (this.cross) {
        context.moveTo(0, -h + 5);
        context.lineTo(0, -h * 0.4);
        context.moveTo(-3.5, -h + 9);
        context.lineTo(3.5, -h + 9);
    }
    else {
        context.moveTo(-w * 0.25, -h * 0.62);
        context.lineTo(w * 0.25, -h * 0.62);
        context.moveTo(-w * 0.25, -h * 0.42);
        context.lineTo(w * 0.15, -h * 0.42);
    }
    context.stroke();

    if (this.mossy) {
        context.fillStyle = 'rgba(86,120,50,0.5)';
        context.beginPath();
        context.ellipse(-w * 0.15, -h * 0.12, w * 0.4, 3, 0, 0, Math.PI * 2);
        context.fill();
    }

    context.restore();
};
