/**
 * Сенсорное управление: джойстик неподвижно слева внизу, направление - от его центра к пальцу.
 * В зоне джойстика любое касание - джойстик;
 * в остальном месте тап - идти в точку, удержание - идти за пальцем.
 * Плюс кнопки полосы героя на телефоне: чат, полный экран, меню (в нем топ-10)
 */

import events from '../../events.js'
import followTarget from './follow_target.js'
import pickUnit from './pick_unit.js'
import chestClick from './chest_click.js'
import teleportClick from './teleport_click.js'
import {anyOpen} from './ui/modal.js'


export default {start, stop, setClickPad, setTapHandler};

// Джойстик можно выключить в настройках: тогда любое касание - «идти в точку / за пальцем»
const JOYSTICK_KEY = 'coiner_joystick';

// Телефон или планшет: под них раскладка интерфейса (класс touch на <html>)
export const isTouchDevice = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);

if (isTouchDevice) document.documentElement.classList.add('touch');

// На iPhone полноэкранного режима для страниц нет - только запуск с главного экрана
const root = document.documentElement,
    canFullscreen = !!(root.requestFullscreen || root.webkitRequestFullscreen);

if (canFullscreen) root.classList.add('can-fullscreen');

let joystickOn = true;
try { joystickOn = localStorage.getItem(JOYSTICK_KEY) !== 'off'; } catch (e) {}
root.classList.toggle('no-joystick', !joystickOn);


export function isJoystickOn() {
    return joystickOn;
}


export function setJoystickEnabled(value) {
    joystickOn = !!value;
    try { localStorage.setItem(JOYSTICK_KEY, joystickOn ? 'on' : 'off'); } catch (e) {}
    root.classList.toggle('no-joystick', !joystickOn);

    // Палец, который сейчас вел джойстик, отпускаем
    if (!joystickOn && stick) releaseStick();
}


// Зона джойстика: от левого нижнего угла экрана до стольких px вправо и вверх от центра круга - больше самого круга
const STICK_ZONE = 100;
const RADIUS = 68; // px, ход ручки джойстика
const DEAD_ZONE = 12; // px: ближе к центру - стоим
const FOLLOW_INTERVAL = 100; // мс, как часто шлем точку под пальцем
const TAP_TIME = 400; // мс: касание короче - тап
const TAP_SHIFT = 12; // px: палец сдвинулся меньше - тап
const LONG_PRESS_TIME = 500; // мс: удержание на юните без сдвига - только выбрать его

// Касания по интерфейсу оставляем ему
const UI_SELECTOR = '.game-title, #guide, .inventory-panel, #circle-panel, #unit-frames, #target-plaque, #quest-tracker, #quest-banner, #net-banner, #login-panel, #characters-panel, #class-panel, #dialog-panel, #side-panel, #side-backdrop, #shop-panel, #skills-panel, #hero-panel, #top10-panel, #settings-panel, #fx-panel, #desk-menu, #chat-panel, #minimap, #today-panel, #today-backdrop, #achievements-panel, #achievements-backdrop, #news-panel, #news-backdrop, button, input, textarea, a';

export function isUiTarget(target) {
    // Элемент уже убрали из DOM (обработчик клика перерисовал панель, например ячейку в лавке) - значит, это был интерфейс
    if (target && target.isConnected === false) return true;

    return !!(target && target.closest && target.closest(UI_SELECTOR));
}

// Сектор направления (по 45°, от "вправо" по часовой) -> нажатые стрелки
const SECTORS = [
    ['right'], ['right', 'down'], ['down'], ['down', 'left'],
    ['left'], ['left', 'up'], ['up'], ['up', 'right'],
];
const DIRECTIONS = ['left', 'up', 'right', 'down'];

const chatPanel = document.getElementById('chat-panel'),
    chatHeader = document.getElementById('chat-header'),
    chatUnread = document.getElementById('chat-unread'),
    chatButton = document.getElementById('chat_button'),
    chatBadge = document.getElementById('chat_button_badge'),
    heroMenu = document.getElementById('hero-menu');

let started = false,
    clickPad = null,
    tapHandler = null,
    stick = null, // {id, x, y} - палец джойстика и центр круга
    follow = null, // {id, x, y, timer} - палец, за которым идет герой
    pressed = {},
    base = null,
    knob = null;


setupToolbar();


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

    root.classList.add('playing');
}


function stop() {
    if (!started) return;
    started = false;

    reset();
    closeMenu();

    document.removeEventListener('touchstart', onStart);
    document.removeEventListener('touchmove', onMove);
    document.removeEventListener('touchend', onEnd);
    document.removeEventListener('touchcancel', onEnd);
    window.removeEventListener('blur', reset, false);

    root.classList.remove('playing');
}


// Что делать с тапом по миру: (x, y мира) => void
function setTapHandler(handler) {
    tapHandler = handler;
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
    // Касание по открытому окну (или мимо него, пока окно открыто) не двигает героя
    if (isUiTarget(e.target) || anyOpen()) return;

    // Без этого браузер масштабирует, прокручивает и шлет следом события мыши
    e.preventDefault();

    closeMenu();

    for (const touch of e.changedTouches) {
        const center = stickCenter();

        if (joystickOn && !stick && touch.clientX < center.x + STICK_ZONE && touch.clientY > center.y - STICK_ZONE) {
            stick = {id: touch.identifier, x: center.x, y: center.y};
            base.classList.add('active');
            moveKnob(touch.clientX - stick.x, touch.clientY - stick.y);
        }
        else if (!follow) {
            const now = Date.now(),
                point = clickPad && clickPad.toWorld(touch.clientX, touch.clientY),
                chest = point && chestClick.hitAt(point.x, point.y),
                circle = point && teleportClick.circleAt(point.x, point.y, true),
                unit = !chest && !circle && point && pickUnit.pickUnit(point.x, point.y, true),
                teleport = !chest && !circle && point && teleportClick.pickAt(point.x, point.y, true),
                onUnit = (!!unit && !unit.isHero) || !!teleport,
                fixed = chest ? {x: chest.x, y: chest.y} : (circle ? teleportClick.entrancePoint(circle) : null);

            follow = {
                id: touch.identifier, x: touch.clientX, y: touch.clientY,
                startX: touch.clientX, startY: touch.clientY, time: now,
                deferred: onUnit, selectOnly: onUnit, moved: false, longPressed: false,
                talk: (!!unit && unit.talk === 1) || !!teleport,
                fixed, noTalk: !!circle,
            };

            // Касание юнита: сразу выделяем его, но с движением не спешим - тап пойдет, удержание только выберет
            pointerDown(follow.x, follow.y, onUnit);
            followTarget.reset();
            if (!onUnit) {
                // Сразу, не дожидаясь интервала: короткий тап иначе не успевает отправить цель
                sendFollow();
            }
            follow.timer = setInterval(sendFollow, FOLLOW_INTERVAL);

            if (onUnit) {
                const started = follow;
                follow.longTimer = setTimeout(() => {
                    if (follow !== started || started.moved) return;
                    started.longPressed = true;
                    try { navigator.vibrate && navigator.vibrate(25); } catch (e) {}
                }, LONG_PRESS_TIME);
            }
        }
    }
}


function stickCenter() {
    const rect = base.getBoundingClientRect();

    return {x: rect.left + rect.width / 2, y: rect.top + rect.height / 2};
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

            // Повели палец с юнита - это уже удержание «иди за пальцем», а не выбор
            if (follow.selectOnly && !follow.longPressed &&
                Math.hypot(follow.x - follow.startX, follow.y - follow.startY) > TAP_SHIFT) {
                follow.moved = true;
                follow.selectOnly = false;
                clearTimeout(follow.longTimer);
                followTarget.reset();
                sendFollow();
            }
        }
    }

    if (ours) e.preventDefault();
}


function onEnd(e) {
    for (const touch of e.changedTouches) {
        if (stick && touch.identifier === stick.id) releaseStick();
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


function sendFollow() {
    if (follow && !follow.selectOnly && clickPad) followTarget.send(follow.fixed || clickPad.toWorld(follow.x, follow.y));
}


// Как нажатие мыши: метка в точке, выбор юнита под пальцем или путь героя
function pointerDown(x, y, selectOnly) {
    if (!clickPad) return;
    const point = clickPad.toWorld(x, y);
    events.add('mouse-down-left', {x: point.x, y: point.y, selectOnly: !!selectOnly});
}


function pointerUp(x, y) {
    if (clickPad) events.add('mouse-up-left', clickPad.toWorld(x, y));
}


function releaseStick() {
    stick = null;
    moveKnob(0, 0);
    base.classList.remove('active');
}


function releaseFollow() {
    const ended = follow;
    if (!ended) return;

    clearInterval(ended.timer);
    clearTimeout(ended.longTimer);

    const held = Date.now() - ended.time,
        isTap = held < TAP_TIME && Math.hypot(ended.x - ended.startX, ended.y - ended.startY) < TAP_SHIFT;

    // Короткий тап по юниту: идем в точку. Долгое нажатие (longPressed) только выбрало юнита
    if (ended.deferred && !ended.longPressed && !ended.moved && held < LONG_PRESS_TIME && !ended.talk && clickPad) {
        followTarget.reset();
        followTarget.send(clickPad.toWorld(ended.x, ended.y));
    }

    pointerUp(ended.x, ended.y);
    follow = null;

    // Тап (не удержание и не протяжка) по квестодателю - разговор; браузер click тут не шлет
    if (isTap && clickPad && !ended.noTalk) {
        const point = clickPad.toWorld(ended.x, ended.y);
        if (tapHandler) tapHandler(point.x, point.y);
    }
}


function reset() {
    if (stick) releaseStick();
    if (follow) releaseFollow();
}


/**
 * Кнопки полосы героя
 */
function setupToolbar() {
    const on = (id, handler) => {
        const element = document.getElementById(id);
        if (element) element.addEventListener('click', handler, false);
    };

    on('fullscreen_button', toggleFullscreen);
    on('orientation_button', toggleOrientation);
    on('menu_button', toggleMenu);
    on('menu_today', closeMenu);
    on('menu_top10', () => {
        closeMenu();
        events.add('keyup', 'statistic');
    });
    on('chat_button', () => chatHeader && chatHeader.click());

    // Кнопка чата - только если чат доступен, со счетчиком непрочитанных
    if (chatPanel && chatButton) {
        const sync = () => {
            chatButton.style.display = chatPanel.style.display === 'none' ? 'none' : '';
            if (chatBadge && chatUnread) chatBadge.textContent = chatUnread.textContent;
        };

        const observer = new MutationObserver(sync);
        observer.observe(chatPanel, {attributes: true, attributeFilter: ['style']});
        if (chatUnread) observer.observe(chatUnread, {childList: true, characterData: true, subtree: true});
        sync();
    }

    document.addEventListener('click', (e) => {
        if (heroMenu && !e.target.closest('#hero-menu, #menu_button')) closeMenu();
    }, false);
}


function toggleMenu() {
    heroMenu && heroMenu.classList.toggle('open');
}


function closeMenu() {
    heroMenu && heroMenu.classList.remove('open');
}


// Закрепить ориентацию можно в полноэкранном режиме или в установленном приложении; на iPhone - нельзя совсем
let rotateFailed = false;

function updateRotateButton() {
    const fullscreen = !!(document.fullscreenElement || document.webkitFullscreenElement) ||
        !!(window.matchMedia && window.matchMedia('(display-mode: fullscreen)').matches);

    root.classList.toggle('can-rotate', fullscreen && !rotateFailed && !!(screen.orientation && screen.orientation.lock));
}

updateRotateButton();
document.addEventListener('fullscreenchange', updateRotateButton, false);
document.addEventListener('webkitfullscreenchange', updateRotateButton, false);


function toggleOrientation() {
    closeMenu();

    const orientation = screen.orientation,
        target = orientation.type.indexOf('portrait') === 0 ? 'landscape' : 'portrait';

    // Скрываем кнопку, только если закрепление не поддерживается; остальные отказы (поворот еще идет) - разовые
    Promise.resolve()
        .then(() => orientation.lock(target))
        .catch((e) => {
            console.warn('Поворот экрана не удался', e && e.name, e && e.message);

            if (e && e.name === 'NotSupportedError') {
                rotateFailed = true;
                updateRotateButton();
            }
        });
}


function toggleFullscreen() {
    closeMenu();

    if (document.fullscreenElement || document.webkitFullscreenElement) {
        (document.exitFullscreen || document.webkitExitFullscreen).call(document);
        return;
    }

    const request = root.requestFullscreen || root.webkitRequestFullscreen,
        result = request.call(root, {navigationUI: 'hide'}),
        orientation = screen.orientation;

    // Закрепляем текущую ориентацию, чтобы экран не крутился от наклона. Браузер дает это только в полноэкранном режиме
    Promise.resolve(result)
        .then(() => orientation && orientation.lock && orientation.lock(orientation.type))
        .catch(() => {});
}
