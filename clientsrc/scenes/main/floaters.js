/**
 * Всплывающие надписи над юнитом: "+5" при подборе монет, "+10 опыта", "-12" / "+20" при уроне и лечении,
 * имя подобранной вещи цветом редкости
 */

export default {add, addText, update, draw, reset};

const LIFE = 1.2; // секунд на экране
const RISE = 36; // px, на сколько поднимается за жизнь
const MERGE_TIME = 0.4; // секунд: частые изменения складываем в одну надпись

const STYLES = {
    coins: {font: 'bold 20px sans-serif', color: '#ffd23f', offset: 26},
    damage: {font: 'bold 17px sans-serif', color: '#ff5040', offset: -16},
    heal: {font: 'bold 17px sans-serif', color: '#6dea5c', offset: -16},
    exp: {font: 'bold 18px sans-serif', color: '#7fd4ff', offset: 48, suffix: ' опыта'},
    text: {font: 'bold 15px sans-serif', color: '#fff', offset: 70},
};

let items = [];


/**
 * @param unit - над кем показать (надпись едет вместе с ним)
 * @param value - число, показывается со знаком
 * @param kind - 'coins', 'exp' или 'health' (по знаку - урон или лечение)
 */
function add(unit, value, kind) {
    if (!value) return;

    const style = kind === 'health' ? (value < 0 ? 'damage' : 'heal') : (kind || 'coins');

    for (let i = items.length - 1; i >= 0; i--) {
        const item = items[i];
        if (item.unit === unit && item.style === style && item.age < MERGE_TIME) {
            item.value += value;
            item.age = 0;
            return;
        }
    }

    items.push({unit, value, style, age: 0});
}


/**
 * Надпись-текст (имя подобранной вещи)
 * @param unit
 * @param text
 * @param color
 * @param life - секунд на экране, если нужно дольше обычного
 */
function addText(unit, text, color, life) {
    if (!unit || !text) return;
    items.push({unit, text, color, style: 'text', age: 0, life});
}


function update(step) {
    items.forEach((item) => item.age += step);
    items = items.filter((item) => item.age < (item.life || LIFE));
}


function draw(camera) {
    if (!items.length) return;

    const context = camera.context;

    context.save();
    context.textAlign = 'center';
    context.textBaseline = 'bottom';
    context.lineWidth = 4;
    context.strokeStyle = 'rgba(0,0,0,0.75)';

    items.forEach((item) => {
        if (!item.text && !Math.round(item.value)) return;

        const unit = item.unit,
            style = STYLES[item.style],
            height = unit.character ? unit.character.height : 64,
            progress = item.age / (item.life || LIFE),
            x = unit.x + unit.width / 2 - camera.x,
            y = unit.y - height - style.offset - RISE * progress - camera.y,
            value = Math.round(item.value),
            text = item.text || (value > 0 ? '+' : '') + value + (style.suffix || '');

        context.font = style.font;
        context.fillStyle = item.color || style.color;
        // Последнюю треть жизни гаснет
        context.globalAlpha = Math.min(1, (1 - progress) * 3);
        context.strokeText(text, x, y);
        context.fillText(text, x, y);
    });

    context.restore();
}


function reset() {
    items = [];
}
