/**
 * Сенсорное управление: удержание в левой четверти экрана - джойстик, тап или удержание в остальном месте - идти к пальцу
 */

import events from '../../events.js'


export default {start, stop, setClickPad};

// Телефон или планшет: под них раскладка интерфейса (класс touch на <html>)
export const isTouchDevice = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);

if (isTouchDevice) document.documentElement.classList.add('touch');

// На iPhone полноэкранного режима для страниц нет - только запуск с главного экрана
const root = document.documentElement,
    canFullscreen = !!(root.requestFullscreen || root.webkitRequestFullscreen);

if (canFullscreen) root.classList.add('can-fullscreen');

const fullscreenButton = document.getElementById('fullscreen_button');
if (fullscreenButton) fullscreenButton.addEventListener('click', toggleFullscreen, false);


const STICK_ZONE = 0.25; // доля ширины экрана слева, где касание ставит джойстик
const RADIUS = 56; // px, ход ручки джойстика
const DEAD_ZONE = 12; // px, меньше - стоим
const FOLLOW_INTERVAL = 100; // мс, как часто шлем точку под пальцем
const TAP_TIME = 250; // мс: короче и без сдвига - тап по джойстику, идем в точку
const STICK_SHOW_DELAY = 150; // мс до показа джойстика, чтобы не мелькал при тапе

// Касания по интерфейсу оставляем ему
const UI_SELECTOR = '#skills-panel, #hero-panel, #top10-panel, #unit-panel, #chat-panel, .logs-wrapper, button, input, textarea, a';

export function isUiTarget(target) {
    return !!(target && target.closest && target.closest(UI_SELECTOR));
}

// Сектор направления (по 45°, от "вправо" по часовой) -> нажатые стрелки
const SECTORS = [
    ['right'], ['right', 'down'], ['down'], ['down', 'left'],
    ['left'], ['left', 'up'], ['up'], ['up', 'right'],
];
const DIRECTIONS = ['left', 'up', 'right', 'down'];

let started = false,
    clickPad = null,
    stick = null, // {id, x, y, time, moved, timer} - палец джойстика и его центр
    follow = null, // {id, x, y, timer} - палец, к которому идет герой
    pressed = {},
    base = null,
    knob = null;


function start() {
    if (started) return;
    started = true;

    createJoystick();

    const options = {passive: false};
    document.addEventListener('touchstart', onStart, options);
    document.addEventListener('touchmove', onMove, options);
    document.addEventListener('touchend', onEnd, options);
    document.addEventListener('touchcancel', onEnd, options);
    window.addEventListener('blur', reset, false);

    document.documentElement.classList.add('playing');
}


function stop() {
    if (!started) return;
    started = false;

    reset();

    document.removeEventListener('touchstart', onStart);
    document.removeEventListener('touchmove', onMove);
    document.removeEventListener('touchend', onEnd);
    document.removeEventListener('touchcancel', onEnd);
    window.removeEventListener('blur', reset, false);

    document.documentElement.classList.remove('playing');
}


function setClickPad(_clickPad) {
    clickPad = _clickPad;
}


function createJoystick() {
    if (base) return;

    base = document.createElement('div');
    base.className = 'joystick';
    knob = document.createElement('div');
    knob.className = 'joystick-knob';
    base.appendChild(knob);
    document.body.appendChild(base);
}


function onStart(e) {
    if (isUiTarget(e.target)) return;

    // Без этого браузер масштабирует, прокручивает и шлет следом события мыши
    e.preventDefault();

    for (const touch of e.changedTouches) {
        if (!stick && touch.clientX < window.innerWidth * STICK_ZONE) {
            stick = {id: touch.identifier, x: touch.clientX, y: touch.clientY, time: Date.now(), moved: false};
            base.style.left = touch.clientX + 'px';
            base.style.top = touch.clientY + 'px';
            stick.timer = setTimeout(showStick, STICK_SHOW_DELAY);
            moveKnob(0, 0);
        }
        else if (!follow) {
            follow = {id: touch.identifier, x: touch.clientX, y: touch.clientY};
            pointerDown(follow.x, follow.y);
            follow.timer = setInterval(sendTarget, FOLLOW_INTERVAL);
        }
    }
}


function onMove(e) {
    let ours = false;

    for (const touch of e.changedTouches) {
        if (stick && touch.identifier === stick.id) {
            ours = true;
            moveKnob(touch.clientX - stick.x, touch.clientY - stick.y);
        }
        else if (follow && touch.identifier === follow.id) {
            ours = true;
            follow.x = touch.clientX;
            follow.y = touch.clientY;
        }
    }

    if (ours) e.preventDefault();
}


function onEnd(e) {
    for (const touch of e.changedTouches) {
        if (stick && touch.identifier === stick.id) {
            if (!stick.moved && Date.now() - stick.time < TAP_TIME) {
                pointerDown(stick.x, stick.y);
                pointerUp(stick.x, stick.y);
            }
            releaseStick();
        }
        else if (follow && touch.identifier === follow.id) releaseFollow();
    }
}


function moveKnob(dx, dy) {
    const length = Math.sqrt(dx * dx + dy * dy);

    if (length > RADIUS) {
        dx = dx * RADIUS / length;
        dy = dy * RADIUS / length;
    }
    knob.style.transform = 'translate(' + dx + 'px, ' + dy + 'px)';

    if (length < DEAD_ZONE) {
        press([]);
        return;
    }

    if (!stick.moved) {
        stick.moved = true;
        showStick();
    }

    const sector = (Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8;
    press(SECTORS[sector]);
}


// Шлем серверу только изменения стрелок, как клавиатура
function press(directions) {
    DIRECTIONS.forEach((direction) => {
        const on = directions.indexOf(direction) >= 0;
        if (!!pressed[direction] === on) return;

        pressed[direction] = on;
        events.add(on ? 'keydown' : 'keyup', direction);
    });
}


function sendTarget() {
    if (follow) goTo(follow.x, follow.y);
}


function goTo(x, y) {
    if (clickPad) events.add('hero-target', clickPad.toWorld(x, y));
}


// Как нажатие мыши: метка в точке, выбор юнита под пальцем или путь героя
function pointerDown(x, y) {
    if (clickPad) events.add('mouse-down-left', clickPad.toWorld(x, y));
}


function pointerUp(x, y) {
    if (clickPad) events.add('mouse-up-left', clickPad.toWorld(x, y));
}


function showStick() {
    base && base.classList.add('active');
}


function releaseStick() {
    clearTimeout(stick.timer);
    stick = null;
    press([]);
    base && base.classList.remove('active');
}


function releaseFollow() {
    pointerUp(follow.x, follow.y);
    clearInterval(follow.timer);
    follow = null;
}


function reset() {
    if (stick) releaseStick();
    if (follow) releaseFollow();
}


function toggleFullscreen() {
    if (document.fullscreenElement || document.webkitFullscreenElement) {
        (document.exitFullscreen || document.webkitExitFullscreen).call(document);
        return;
    }

    const request = root.requestFullscreen || root.webkitRequestFullscreen,
        result = request.call(root, {navigationUI: 'hide'});

    // Ориентацию браузер дает закрепить только в полноэкранном режиме
    Promise.resolve(result)
        .then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape'))
        .catch(() => {});
}
