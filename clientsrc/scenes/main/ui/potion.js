import events from "../../../events";
import inventory from './inventory';

/**
 * Кнопка зелья лечения у умений (этап 5б): число зелий, перезарядка "веком", клавиша Q.
 * Выпить можно, только если сервер разрешит (есть зелье, прошла перезарядка, здоровье не полное)
 */
export default {start, stop, update};

const button = document.getElementById('potion-button'),
    countElement = document.getElementById('potion-count'),
    veko = document.getElementById('potion-veko');

let started = false,
    potions = 0;


if (button) {
    // Нажатие обрабатываем до панели умений: она гасит события, чтобы не ходить по клику
    const onPress = (e) => {
        e.preventDefault();
        use();
    };
    button.addEventListener('mousedown', onPress, false);
    button.addEventListener('touchstart', onPress, false);
}

inventory.subscribe((type, data) => {
    if (type === 'potion') {
        setCount(data.potions);
        startCooldown(data.cooldown);
    }
});


function start() {
    if (started || !button) return;
    started = true;
    document.addEventListener('keydown', onKeydown, false);
}


function stop() {
    if (!started) return;
    started = false;
    document.removeEventListener('keydown', onKeydown, false);
    setCount(0);
    if (veko) {
        veko.style.transition = 'none';
        veko.style.height = '0';
    }
}


function update(info) {
    if ('potions' in info) setCount(info.potions);
}


function use() {
    if (potions > 0) events.add('potion-use');
}


function onKeydown(e) {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (e.repeat) return;
    if (e.code === 'KeyQ') use();
}


function setCount(value) {
    if (!button || value === potions && countElement.textContent !== '') return;
    potions = value;
    countElement.textContent = value;
    button.classList.toggle('empty', !value);
}


/**
 * "Веко" сверху вниз сходит за время перезарядки
 */
function startCooldown(ms) {
    if (!veko || !ms) return;
    veko.style.transition = 'none';
    veko.style.height = '100%';
    // Перерисовка, чтобы переход начался с полного века
    void veko.offsetHeight;
    veko.style.transition = 'height ' + ms + 'ms linear';
    veko.style.height = '0';
}
