import events from "../../../events";
import {anyOpen} from "./modal";

/**
 * Приказ спутнику одной кнопкой рядом с умениями (клавиша E):
 * Рядом -> Охраняй -> Не трогай. Режим хранит сервер в avatar.companion_mode.
 */
export default {start, stop, update};

const MODES = {
    near: {name: 'Рядом', icon: '🐾', next: 'guard'},
    guard: {name: 'Охраняй', icon: '🛡', next: 'passive'},
    passive: {name: 'Не трогай', icon: '✋', next: 'near'},
};

const button = document.getElementById('companion-order'),
    iconElement = document.getElementById('companion-order-icon'),
    labelElement = document.getElementById('companion-order-label');

let started = false,
    info = null;

if (button) {
    const onPress = (e) => {
        e.stopPropagation();
        e.preventDefault();
        order();
    };
    // Нажатие до панели умений: она гасит события, чтобы не ходить по клику
    button.addEventListener('mousedown', onPress, false);
    button.addEventListener('touchstart', onPress, false);
}


function start() {
    if (started || !button) return;
    started = true;
    document.addEventListener('keydown', onKeydown, false);
    render();
}


function stop() {
    if (!started) return;
    started = false;
    document.removeEventListener('keydown', onKeydown, false);
    info = null;
    if (button) button.style.display = 'none';
}


/**
 * Данные героя: есть ли спутник, его приказ и верность
 */
function update(heroInfo) {
    if (!heroInfo) return;
    info = Object.assign(info || {}, {
        companion: heroInfo.companion,
        companionMode: heroInfo.companionMode,
        companionBond: heroInfo.companionBond,
        talk: heroInfo.talk,
    });
    render();
}


function render() {
    if (!button) return;

    const has = !!(info && info.companion);
    button.style.display = has ? '' : 'none';
    if (!has) return;

    const key = MODES[info.companionMode] ? info.companionMode : 'near',
        mode = MODES[key],
        next = MODES[mode.next],
        bond = info.companionBond != null ? ' · верность ' + info.companionBond + '/10' : '',
        title = 'Спутник: ' + mode.name + '. Нажми E или кнопку — «' + next.name + '»' + bond;

    button.dataset.mode = key;
    button.title = title;
    button.setAttribute('aria-label', title);
    if (iconElement) iconElement.textContent = mode.icon;
    if (labelElement) labelElement.textContent = mode.name;
}


function onKeydown(e) {
    if (e.code !== 'KeyE' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (!info || !info.companion) return;
    // Окна и разговор с NPC забирают E себе
    if (anyOpen() || info.talk) return;
    order();
}


function order() {
    if (!info || !info.companion) return;
    events.add('companion-order');
}
