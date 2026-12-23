/**
 * Подсказки новичку: строка «что делать» и стрелка к цели. Шаг вычисляется из состояния героя.
 * В Чистилище помогают выбраться: до 6-го уровня к выходу, дальше - к Наставнику
 */
import ui from "./ui/ui";
import inventory from "./ui/inventory";
import {anyOpen} from "./ui/modal";

export default {draw, stop, enabled, setEnabled, noteSecondHero};

const KEY = 'coiner_guide',
    SECOND_KEY = 'coiner_guide_second',
    NEWBIE_BELOW = 3,
    PAID_RETURN_FROM = 6,
    LOW_HEALTH = 0.35,
    // Ближе этого стрелка у героя не нужна
    NEAR = 150,
    AROUND = 70,
    EDGE = 56;

const element = document.getElementById('guide');

let items = [],
    heroClass = null,
    text = '';

inventory.subscribe((type, data) => {
    if (type !== 'update') return;
    items = data.items || [];
    heroClass = data.heroClass;
});


function read(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
}


function write(key, value) {
    try {
        value === null ? localStorage.removeItem(key) : localStorage.setItem(key, value);
    } catch (e) {}
}


function enabled() {
    return read(KEY) !== 'off';
}


function setEnabled(value) {
    write(KEY, value ? null : 'off');
}


// Создают не первого персонажа: подскажем, что подсказки выключаются
function noteSecondHero() {
    write(SECOND_KEY, '1');
}


function show(value) {
    if (!element) return;

    const note = value && read(SECOND_KEY) ? 'Подсказки можно выключить в настройках ⚙' : '',
        next = value ? value + '\n' + note : '';
    if (next === text) return;
    text = next;

    element.style.display = value ? '' : 'none';
    element.querySelector('.guide-text').textContent = value || '';
    element.querySelector('.guide-note').textContent = note;
}


function stop() {
    show('');
}


function center(object) {
    return {x: object.x + (object.width || 0) / 2, y: object.y - (object.height || 0) / 2};
}


function nearest(from, list) {
    let best = null,
        distance = Infinity;

    for (const point of list) {
        const d = Math.hypot(point.x - from.x, point.y - from.y);
        if (d < distance) {
            best = point;
            distance = d;
        }
    }

    return best;
}


/**
 * Что сейчас делать: {text, target} или null
 */
function step({hero, units, teleports, lairs, roomId}) {
    const level = hero.data.level,
        from = center(hero),
        live = (character) => units
            .filter((unit) => unit.room_id === roomId && unit.data.character_id === character && unit.data.health > 0)
            .map(center);

    if (roomId === 'finish') {
        if (level >= PAID_RETURN_FROM) {
            return {text: 'Наставник за монеты вернёт тебя туда, где ты погиб', target: nearest(from, live('mentor'))};
        }
        const exits = Object.values(teleports).filter((teleport) => !['cave', 'gate', 'circle'].includes(teleport.kind)).map(center);

        return {text: 'Ты в Чистилище. Иди по стрелке к выходу', target: nearest(from, exits)};
    }

    const list = ui.quests.list(),
        gateQuest = list.find((quest) => quest.state === 'active' && quest.kind === 'gate' && quest.room === roomId),
        gate = gateQuest && Object.values(teleports || {}).find((teleport) => teleport.kind === 'gate' && teleport.room_id === roomId);

    // Подсказки новичку до 3-го уровня
    if (level < NEWBIE_BELOW) {
        if (hero.data.health < hero.data.maxHealth * LOW_HEALTH) {
            return {text: hero.data.potions ? 'Мало здоровья: выпей зелье 🧪' : 'Мало здоровья: отойди от врагов и отдышись'};
        }

        const done = list.find((quest) => quest.state === 'done' && quest.giver === roomId),
            kill = list.find((quest) => quest.state === 'active' && quest.kind === 'kill' && quest.room === roomId);

        if (done) return {text: 'Задание выполнено: вернись за наградой', target: nearest(from, live(roomId === 'start' ? 'prof' : 'doc'))};

        // Есть вещь, а в этом слоте пусто
        const spare = items.find((item) => !item.equipped && (!item.class || item.class === heroClass) && !items.some((it) => it.equipped && it.slot === item.slot));
        if (spare) return {text: 'Новая вещь: открой ☰ → «Вещи» и надень'};

        if (kill) {
            const mobs = live(kill.mob);

            return {
                text: 'Бей гоблинов: тапни или кликни по гоблину',
                target: nearest(from, mobs.length ? mobs : lairs.filter((lair) => lair.kind === 'goblin')),
            };
        }

        if (roomId === 'start' && !list.some((quest) => quest.state === 'claimed' || quest.state === 'active')) {
            return {text: 'Поговори с Профессором: тапни по нему и возьми задание', target: nearest(from, live('prof'))};
        }
    }

    // Задание через врата ведет к вратам предела: печати, хранитель, следующий предел
    if (gate) return {text: gateQuest.text, target: center(gate)};

    return null;
}


function chevron(context, offset, size) {
    context.beginPath();
    context.moveTo(offset + size * 0.55, 0);
    context.lineTo(offset - size * 0.25, -size * 0.8);
    context.lineTo(offset - size * 0.65, -size * 0.8);
    context.lineTo(offset + size * 0.15, 0);
    context.lineTo(offset - size * 0.65, size * 0.8);
    context.lineTo(offset - size * 0.25, size * 0.8);
    context.closePath();

    context.lineWidth = 3;
    context.strokeStyle = '#4a2600';
    context.stroke();
    context.fill();
}


// Двойной золотой шеврон со свечением
function arrow(context, x, y, angle, size) {
    const gradient = context.createLinearGradient(-size, -size, size, size);
    gradient.addColorStop(0, '#fff6b0');
    gradient.addColorStop(0.5, '#ffc21a');
    gradient.addColorStop(1, '#ff7a00');

    context.save();
    context.translate(x, y);
    context.rotate(angle);
    context.lineJoin = 'round';
    context.fillStyle = gradient;
    context.shadowColor = '#ffb300';
    context.shadowBlur = 14;
    chevron(context, -size * 0.45, size);
    chevron(context, size * 0.45, size);
    context.restore();
}


// Метка над целью: медальон с шевронами и расходящееся кольцо
function marker(context, x, y) {
    const wave = (Date.now() % 1200) / 1200;

    context.save();
    context.beginPath();
    context.arc(x, y, 18 + wave * 14, 0, 2 * Math.PI);
    context.globalAlpha = 1 - wave;
    context.lineWidth = 3;
    context.strokeStyle = '#ffd23f';
    context.stroke();

    context.globalAlpha = 1;
    context.beginPath();
    context.arc(x, y, 18, 0, 2 * Math.PI);
    context.fillStyle = 'rgba(30,18,0,0.85)';
    context.shadowColor = '#ffb300';
    context.shadowBlur = 16;
    context.fill();
    context.shadowBlur = 0;
    context.lineWidth = 2.5;
    context.stroke();
    context.restore();

    arrow(context, x, y, Math.PI / 2, 10);
}


/**
 * Каждый кадр, поверх мира
 */
function draw(scene) {
    const {camera, hero} = scene;
    if (!camera || !hero) return;

    const current = enabled() && !anyOpen() ? step(scene) : null;
    show(current ? current.text : '');

    if (!current || !current.target) return;

    const context = camera.context,
        from = center(hero),
        target = current.target,
        angle = Math.atan2(target.y - from.y, target.x - from.x),
        bounce = Math.sin(Date.now() / 200) * 4;

    // Стрелка вокруг героя
    if (Math.hypot(target.x - from.x, target.y - from.y) > NEAR) {
        arrow(context, from.x - camera.x + Math.cos(angle) * (AROUND + bounce), from.y - camera.y + Math.sin(angle) * (AROUND + bounce), angle, 13);
    }

    // Над целью, а пока она за экраном - у края
    const x = target.x - camera.x,
        y = target.y - camera.y;

    if (x >= 0 && x <= camera.width && y >= 0 && y <= camera.height) {
        marker(context, x, y - 112 + bounce);
    }
    else {
        const clamp = (value, max) => Math.max(EDGE, Math.min(max - EDGE, value));
        arrow(context, clamp(x, camera.width), clamp(y, camera.height), angle, 17);
    }
}
