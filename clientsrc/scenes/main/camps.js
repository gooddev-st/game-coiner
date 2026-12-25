/**
 * Лагеря комнаты: круг безопасности на земле (мягкая заливка, камни по границе) и надпись при входе и выходе
 */
import floaters from "./floaters";

export default {set, update, contains, drawGround, stones};

const RING_COLOR = '255,170,80',
    FILL_COLOR = '255,150,60',
    ENTER_COLOR = '#ffb060',
    LEAVE_COLOR = '#c8c8c8',
    BREATH_SPEED = 1.6; // рад/с: кольцо слегка дышит вместе с костром

const STONE_SPACING = 24, // px по окружности между камнями
    PERSPECTIVE = 0.6; // во сколько раз сжата глубина карты на экране

let camps = [],
    insideCamp = null,
    elapsed = 0,
    posts = [];


/**
 * Детерминированный "случайный" ряд, чтобы камни не менялись от кадра к кадру
 */
function noise(seed) {
    const value = Math.sin(seed * 12.9898) * 43758.5453;

    return value - Math.floor(value);
}


function set(list) {
    camps = list || [];
    insideCamp = null;
    posts = [];

    for (const camp of camps) {
        const count = Math.round(2 * Math.PI * camp.radius / STONE_SPACING);

        for (let i = 0; i < count; i++) {
            const seed = i * 5.3 + camp.x * 0.13 + camp.y * 0.07;

            // Часть мест пустует: граница редкая, между камнями свободно
            if (noise(seed) < 0.28) continue;

            const angle = i / count * Math.PI * 2 + (noise(seed + 1) - 0.5) * 0.12,
                radius = camp.radius + (noise(seed + 2) - 0.5) * 14;

            posts.push(new Stone(camp, angle, radius, seed));

            // Рядом иногда лежит мелкая галька
            if (noise(seed + 3) < 0.45) {
                posts.push(new Stone(camp, angle + (noise(seed + 4) - 0.5) * 0.18, radius + (noise(seed + 5) - 0.5) * 18, seed + 50, true));
            }
        }
    }
}


/**
 * Округлый камень на земле: неровный контур, свет от костра сбоку, тень наружу
 * @param camp - лагерь, вокруг которого лежит
 * @param angle - направление от центра лагеря
 * @param small - мелкая галька
 */
function Stone(camp, angle, radius, seed, small) {
    this.x = camp.x + Math.cos(angle) * radius;
    this.y = camp.y + Math.sin(angle) * radius;

    const size = small ? 2.5 + noise(seed + 6) * 2.5 : 5 + noise(seed + 6) * 7;

    this.width = size;
    this.height = size * (0.55 + noise(seed + 7) * 0.2);

    // Контур: окружность с неровностями
    this.outline = [];
    const points = 9,
        turn = noise(seed + 8) * Math.PI;

    for (let i = 0; i < points; i++) {
        const a = turn + i / points * Math.PI * 2,
            bump = 0.78 + noise(seed + 10 + i) * 0.4;

        this.outline.push({x: Math.cos(a) * this.width * bump, y: Math.sin(a) * this.height * bump});
    }

    // Куда смотрит костер (к центру), для света и куда падает тень (наружу)
    this.toFire = {x: -Math.cos(angle), y: -Math.sin(angle) * PERSPECTIVE};

    // Оттенок: от холодного серого до теплого бежевого
    const tone = noise(seed + 30);
    this.base = [112 + tone * 28, 108 + tone * 18, 100 - tone * 8];
    this.mossy = !small && noise(seed + 31) < 0.2;
}

Stone.prototype.draw = function (camera) {
    const context = camera.context,
        w = this.width,
        h = this.height,
        light = this.toFire;

    context.save();
    context.translate(this.x - camera.x, this.y - camera.y);

    // Тень: пятно, смещенное от костра
    context.fillStyle = 'rgba(0,0,0,0.28)';
    context.beginPath();
    context.ellipse(-light.x * w * 0.5, -light.y * w * 0.35 + h * 0.35, w * 1.05, h * 0.75, 0, 0, Math.PI * 2);
    context.fill();

    // Тело камня
    context.beginPath();
    this.outline.forEach((p, i) => i ? context.lineTo(p.x, p.y - h * 0.4) : context.moveTo(p.x, p.y - h * 0.4));
    context.closePath();

    const base = this.base,
        gradient = context.createRadialGradient(
            light.x * w * 0.45, light.y * h * 0.5 - h * 0.7, w * 0.1,
            0, -h * 0.4, w * 1.1
        );
    gradient.addColorStop(0, 'rgb(' + Math.min(255, base[0] + 55) + ',' + Math.min(255, base[1] + 48) + ',' + Math.min(255, base[2] + 38) + ')');
    gradient.addColorStop(0.55, 'rgb(' + base.map(Math.round).join(',') + ')');
    gradient.addColorStop(1, 'rgb(' + Math.round(base[0] * 0.5) + ',' + Math.round(base[1] * 0.48) + ',' + Math.round(base[2] * 0.45) + ')');
    context.fillStyle = gradient;
    context.fill();

    context.lineWidth = 1;
    context.strokeStyle = 'rgba(30,26,20,0.45)';
    context.stroke();

    // Теплый отсвет костра на стороне, обращенной к огню
    context.fillStyle = 'rgba(255,170,90,0.22)';
    context.beginPath();
    context.ellipse(light.x * w * 0.35, light.y * h * 0.3 - h * 0.55, w * 0.45, h * 0.3, 0, 0, Math.PI * 2);
    context.fill();

    // Мох на некоторых
    if (this.mossy) {
        context.fillStyle = 'rgba(86,120,50,0.55)';
        context.beginPath();
        context.ellipse(-light.x * w * 0.3, -h * 0.75, w * 0.5, h * 0.28, 0, 0, Math.PI * 2);
        context.fill();
    }

    context.restore();
};


/**
 * Камни для общей отрисовки с сортировкой по высоте: {y, item}
 */
function stones() {
    return posts.map((post) => ({y: post.y, item: post}));
}


function campOf(unit) {
    const x = unit.x + unit.width / 2,
        y = unit.y - unit.height / 2;

    return camps.find((camp) => (x - camp.x) ** 2 + (y - camp.y) ** 2 < camp.radius * camp.radius) || null;
}


function contains(unit) {
    return !!campOf(unit);
}


/**
 * Надпись над героем при входе в лагерь и выходе из него
 * @param hero - юнит героя
 * @param step - секунд с прошлого кадра
 */
function update(hero, step) {
    elapsed += step;

    if (!camps.length || !hero) return;

    const camp = campOf(hero);

    if (camp && !insideCamp) floaters.addText(hero, '🔥 Лагерь: здесь безопасно', ENTER_COLOR);
    else if (!camp && insideCamp) floaters.addText(hero, 'Вы покинули лагерь', LEAVE_COLOR);

    insideCamp = camp;
}


/**
 * Круг на земле: рисуется под юнитами
 */
function drawGround(camera) {
    if (!camps.length) return;

    const context = camera.context,
        breath = 0.5 + 0.5 * Math.sin(elapsed * BREATH_SPEED);

    context.save();

    for (const camp of camps) {
        const x = camp.x - camera.x,
            y = camp.y - camera.y,
            radius = camp.radius;

        context.save();
        context.translate(x, y);

        // Мягкая заливка: гуще к центру, к краю тает
        const gradient = context.createRadialGradient(0, 0, radius * 0.15, 0, 0, radius);
        gradient.addColorStop(0, 'rgba(' + FILL_COLOR + ',' + (0.20 + 0.05 * breath) + ')');
        gradient.addColorStop(0.75, 'rgba(' + FILL_COLOR + ',0.10)');
        gradient.addColorStop(1, 'rgba(' + FILL_COLOR + ',0.16)');
        context.fillStyle = gradient;
        context.beginPath();
        context.arc(0, 0, radius, 0, Math.PI * 2);
        context.fill();

        // Тонкая линия границы между кольями
        context.lineWidth = 2;
        context.strokeStyle = 'rgba(' + RING_COLOR + ',' + (0.22 + 0.1 * breath) + ')';
        context.beginPath();
        context.arc(0, 0, radius, 0, Math.PI * 2);
        context.stroke();

        context.restore();
    }

    context.restore();
}
