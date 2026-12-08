/**
 * Всплывающие надписи над юнитом, например "+5" при подборе монет
 */

export default {add, update, draw, reset};

const LIFE = 1.2; // секунд на экране
const RISE = 36; // px, на сколько поднимается за жизнь
const MERGE_TIME = 0.4; // секунд: подборы чаще складываем в одну надпись

let items = [];


/**
 * @param unit - над кем показать (надпись едет вместе с ним)
 * @param value - число, показывается со знаком
 */
function add(unit, value) {
    const last = items[items.length - 1];

    if (last && last.unit === unit && last.age < MERGE_TIME) {
        last.value += value;
        last.age = 0;
        return;
    }

    items.push({unit, value, age: 0});
}


function update(step) {
    items.forEach((item) => item.age += step);
    items = items.filter((item) => item.age < LIFE);
}


function draw(camera) {
    if (!items.length) return;

    const context = camera.context;

    context.save();
    context.font = 'bold 20px sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'bottom';
    context.lineWidth = 4;
    context.strokeStyle = 'rgba(0,0,0,0.75)';
    context.fillStyle = '#ffd23f';

    items.forEach((item) => {
        const unit = item.unit,
            height = unit.character ? unit.character.height : 64,
            progress = item.age / LIFE,
            x = unit.x + unit.width / 2 - camera.x,
            y = unit.y - height - 26 - RISE * progress - camera.y,
            text = (item.value > 0 ? '+' : '') + item.value;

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
