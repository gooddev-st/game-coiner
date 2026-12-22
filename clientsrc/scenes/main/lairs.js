/**
 * Стойбища мобов: вытоптанная земля и декорации вокруг центра - шатры и кости у гоблинов, надгробия на кладбище.
 * Без спрайтов: все рисуется кодом, раскладка зависит только от координат стойбища
 */
const NAMES = {goblin: 'Стойбище гоблинов', graveyard: 'Кладбище', cemetery: 'Старое кладбище', village: 'Деревня', hut: 'Хижина'},
    ICONS = {goblin: '⛺', graveyard: '🪦', cemetery: '✝️', village: '🏚️', hut: '🏠'},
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
            props.push(new Hut(lair.x - 82, lair.y + 4, seed, 1));
            props.push(new Hut(lair.x + 58, lair.y - 20, seed + 5, -1));
            props.push(new Hut(lair.x + 2, lair.y + 42, seed + 9, 1));
            scatter(lair, seed + 70, 6, 95, 150, (x, y, s) => new FencePost(x, y, s));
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
                : lair.kind === 'village' || lair.kind === 'hut' ? '74,56,34' : '62,44,26',
            radius = lair.kind === 'village' ? 170 : GROUND_RADIUS,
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
 * Хижина: каменный цоколь, бревенчатые стены, соломенная крыша, дверь, окно, труба
 */
function Hut(x, y, seed, flip) {
    this.x = x;
    this.y = y;
    this.flip = flip;
    this.width = 66 + noise(seed) * 16;
    this.height = 82 + noise(seed + 1) * 16;
    this.tone = noise(seed + 2);
}

Hut.prototype.draw = function (camera) {
    const context = camera.context,
        w = this.width,
        h = this.height,
        tone = this.tone;

    context.save();
    context.translate(this.x - camera.x, this.y - camera.y);
    context.scale(this.flip, 1);

    // Тень
    context.fillStyle = 'rgba(0,0,0,0.3)';
    context.beginPath();
    context.ellipse(0, 2, w * 0.6, h * 0.16, 0, 0, Math.PI * 2);
    context.fill();

    // Цоколь из камня
    const baseH = h * 0.22;
    context.fillStyle = 'rgb(' + Math.round(92 + tone * 16) + ',' + Math.round(88 + tone * 14) + ',' + Math.round(84 + tone * 12) + ')';
    context.fillRect(-w * 0.46, -baseH, w * 0.92, baseH);
    context.strokeStyle = 'rgba(26,22,18,0.55)';
    context.lineWidth = 1.2;
    context.strokeRect(-w * 0.46, -baseH, w * 0.92, baseH);

    // Бревенчатые стены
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

    // Соломенная крыша с коньком
    const roofBottom = wallTop + 4,
        roofPeak = -h,
        overhang = w * 0.14;
    context.fillStyle = 'rgb(' + Math.round(178 + tone * 24) + ',' + Math.round(142 + tone * 20) + ',62)';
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
    // Соломенные полосы
    context.strokeStyle = 'rgba(98,68,28,0.45)';
    context.lineWidth = 1;
    for (let i = -3; i <= 3; i++) {
        context.beginPath();
        context.moveTo(w * 0.045 * i, roofPeak + 5);
        context.lineTo(w * 0.095 * i, roofBottom - 3);
        context.stroke();
    }

    // Труба
    context.fillStyle = 'rgb(' + Math.round(96 + tone * 18) + ',86,80)';
    context.fillRect(w * 0.2, roofPeak + 4, w * 0.11, h * 0.2);
    context.strokeStyle = 'rgba(30,24,20,0.55)';
    context.strokeRect(w * 0.2, roofPeak + 4, w * 0.11, h * 0.2);

    // Дверь
    context.fillStyle = '#2a1b10';
    context.fillRect(-w * 0.1, -h * 0.44, w * 0.22, h * 0.32);
    context.strokeStyle = 'rgba(120,84,44,0.8)';
    context.strokeRect(-w * 0.1, -h * 0.44, w * 0.22, h * 0.32);

    // Окно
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

    // Мох на крыше
    if (tone < 0.4) {
        context.fillStyle = 'rgba(78,112,44,0.45)';
        context.beginPath();
        context.ellipse(-w * 0.22, roofBottom - 8, w * 0.14, 4, 0, 0, Math.PI * 2);
        context.fill();
    }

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
