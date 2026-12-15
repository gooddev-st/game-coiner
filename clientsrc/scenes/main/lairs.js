/**
 * Стойбища мобов: вытоптанная земля и декорации вокруг центра - шатры и кости у гоблинов, надгробия на кладбище.
 * Без спрайтов: все рисуется кодом, раскладка зависит только от координат стойбища
 */
const NAMES = {goblin: 'Стойбище гоблинов', graveyard: 'Кладбище'},
    ICONS = {goblin: '⛺', graveyard: '🪦'},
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
            scatter(lair, seed, 9, 35, 135, (x, y, s) => new Tombstone(x, y, s));
            scatter(lair, seed + 40, 4, 50, 140, (x, y, s) => new Bones(x, y, s));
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
            color = lair.kind === 'graveyard' ? '38,30,40' : '62,44,26',
            gradient = context.createRadialGradient(x, y, 10, x, y, GROUND_RADIUS);

        gradient.addColorStop(0, 'rgba(' + color + ',0.55)');
        gradient.addColorStop(0.7, 'rgba(' + color + ',0.32)');
        gradient.addColorStop(1, 'rgba(' + color + ',0)');

        context.save();
        context.translate(x, y);
        context.scale(1, 0.8);
        context.translate(-x, -y);
        context.fillStyle = gradient;
        context.beginPath();
        context.arc(x, y, GROUND_RADIUS, 0, Math.PI * 2);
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
