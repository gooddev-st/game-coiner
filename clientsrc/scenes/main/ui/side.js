import {register, opened} from "./modal";
import {isTouchDevice} from "../touch";

/**
 * Панель героя справа: вкладки «Герой» (с вещами), «Задания», «Журнал», «Карта», «Мир».
 * ПК - ряд иконок вкладок у края; телефон - язычок, панель почти на весь экран.
 * Содержимое вкладок рисуют их модули (herotab.js, inventory.js, quests.js, journal.js, minimap.js, world.js) через onShow
 */
export default {start, stop, update, open, isOpen, currentTab, onClose};

const panel = document.getElementById('side-panel'),
    backdrop = document.getElementById('side-backdrop'),
    handle = document.getElementById('side-handle'),
    closeButton = document.getElementById('side_close'),
    health = document.getElementById('side-health'),
    healthBar = document.getElementById('side-health-bar'),
    healthText = document.getElementById('side-health-text'),
    tabButtons = panel ? panel.querySelectorAll('[data-tab]') : [];

const KEYS = {KeyC: 'hero', KeyI: 'hero', KeyK: 'quests', KeyJ: 'journal', KeyM: 'map', KeyO: 'world'},
    SWIPE = 60; // px вправо - закрыть

const tabs = {},
    badges = {},
    closeHandlers = [];

// Порядок кружков: сначала то, что надо сделать
const KINDS = ['ready', 'active', 'new', 'unread', 'alert'];

let started = false,
    isShown = false,
    current = 'hero',
    lastHealth = null,
    hitTimer = null,
    swipe = null;

register('side', () => close());

tabButtons.forEach((button) => button.addEventListener('click', (e) => {
    e.stopPropagation();
    const name = button.dataset.tab;
    // На ПК иконка открытой вкладки закрывает панель
    if (isShown && name === current && button.closest('.side-icons')) close();
    else open(name);
}, false));

handle && handle.addEventListener('click', (e) => {
    e.stopPropagation();
    isShown ? close() : open();
}, false);

closeButton && closeButton.addEventListener('click', () => close(), false);
backdrop && backdrop.addEventListener('click', () => close(), false);

// Свайп вправо по панели закрывает ее; портрет героя листается отдельно
panel && panel.addEventListener('touchstart', (e) => {
    if (e.target.closest && e.target.closest('#hero-tab-portrait')) {
        swipe = null;
        return;
    }
    const touch = e.touches[0];
    swipe = touch ? {x: touch.clientX, y: touch.clientY} : null;
}, {passive: true});
panel && panel.addEventListener('touchend', (e) => {
    const touch = e.changedTouches[0];
    if (!swipe || !touch) return;
    const dx = touch.clientX - swipe.x,
        dy = Math.abs(touch.clientY - swipe.y);
    swipe = null;
    if (dx > SWIPE && dx > 2 * dy) close();
}, {passive: true});


/**
 * @param name - вкладка
 * @param onShow - function(): вкладку показали, пора отрисовать; у одной вкладки их может быть несколько
 */
export function addTab(name, onShow) {
    if (!tabs[name]) tabs[name] = {element: document.getElementById('side-tab-' + name), handlers: []};
    onShow && tabs[name].handlers.push(onShow);
}


export function open(name) {
    if (!panel || !started) return;
    if (name && tabs[name]) current = name;

    opened('side');
    isShown = true;
    panel.classList.add('open');
    backdrop && backdrop.classList.add('open');
    document.documentElement.classList.add('side-open');
    handle && (handle.firstChild.nodeValue = '›');
    showTab();
}


/**
 * @param name - закрыть, только если открыта эта вкладка
 */
export function close(name) {
    if (!panel || !isShown) return;
    if (name && name !== current) return;

    isShown = false;
    panel.classList.remove('open');
    backdrop && backdrop.classList.remove('open');
    document.documentElement.classList.remove('side-open');
    handle && (handle.firstChild.nodeValue = '‹');
    closeHandlers.forEach((fn) => fn());
}


/**
 * fn(): панель закрыли - закрыть зависимые окна
 */
export function onClose(fn) {
    closeHandlers.push(fn);
}


export function toggle(name) {
    isOpen(name) ? close() : open(name);
}


export function isOpen(name) {
    return isShown && (!name || name === current);
}


/**
 * Простая отметка: true - красная точка, число - непрочитанное
 * @param name - вкладка
 * @param value - false, true или число
 */
export function setDot(name, value) {
    setBadges(name, typeof value === 'number' ?
        (value ? [{kind: 'unread', count: value}] : []) :
        (value ? [{kind: 'alert'}] : []));
}


/**
 * Кружки с числами на иконке и кнопке вкладки и на язычке (этап 14)
 * @param name - вкладка
 * @param list - [{kind, count}]: ready - зеленый «✔N» (готово к сдаче), active - желтый (в работе), new - синий (новое), unread - белый, alert - красная точка
 */
export function setBadges(name, list) {
    if (!panel) return;

    const next = list.filter((badge) => badge.kind === 'alert' || badge.count > 0),
        before = badges[name] || [];

    // Зеленый кружок вырос - коротко пульсирует
    next.forEach((badge) => {
        const old = before.find((it) => it.kind === badge.kind);
        badge.pulse = badge.kind === 'ready' && (!old || badge.count > old.count);
    });

    badges[name] = next;
    panel.querySelectorAll('[data-tab="' + name + '"] .side-dot').forEach((dot) => drawBadges(dot, next));
    drawBadges(document.getElementById('side-dot'), summary());

    // Пульсация одноразовая: следующая перерисовка других вкладок не должна ее повторять
    next.forEach((badge) => badge.pulse = false);
}


// Все вкладки вместе: для язычка закрытой панели
function summary() {
    const total = {};

    for (const name in badges) {
        badges[name].forEach((badge) => {
            const item = total[badge.kind] = total[badge.kind] || {kind: badge.kind, count: 0, pulse: false};
            item.count += badge.count || 0;
            item.pulse = item.pulse || !!badge.pulse;
        });
    }

    return KINDS.filter((kind) => total[kind]).map((kind) => total[kind]);
}


function drawBadges(dot, list) {
    if (!dot) return;

    dot.classList.add('multi');
    dot.classList.toggle('on', list.length > 0);
    dot.innerHTML = list.map((badge) => {
        const count = badge.count > 9 ? '9+' : String(badge.count || ''),
            text = badge.kind === 'alert' ? '' : (badge.kind === 'ready' ? '✔' : '') + count;

        return '<b class="badge badge-' + badge.kind + (badge.pulse ? ' pulse' : '') + '">' + text + '</b>';
    }).join('');
}


export function currentTab() {
    return current;
}


function showTab() {
    tabButtons.forEach((button) => button.classList.toggle('active', button.dataset.tab === current));
    for (const name in tabs) {
        tabs[name].element && tabs[name].element.classList.toggle('active', name === current);
    }
    tabs[current] && tabs[current].handlers.forEach((fn) => fn());
}


function start() {
    if (started || !panel) return;
    started = true;
    panel.style.display = '';
    document.addEventListener('keydown', onKeydown, false);
}


function stop() {
    if (!started) return;
    close();
    started = false;
    panel.style.display = 'none';
    lastHealth = null;
    document.removeEventListener('keydown', onKeydown, false);
}


/**
 * Полоска здоровья в шапке: в панели скиллы закрыты, а бой идет - мигает при ударе
 */
function update(info) {
    if (!health || info.health == null || !info.maxHealth) return;

    healthBar.style.width = Math.max(0, Math.min(100, 100 * info.health / info.maxHealth)) + '%';
    healthText.textContent = '❤ ' + info.health + ' / ' + info.maxHealth;

    if (lastHealth !== null && info.health < lastHealth) {
        health.classList.add('hit');
        clearTimeout(hitTimer);
        hitTimer = setTimeout(() => health.classList.remove('hit'), 500);
    }
    lastHealth = info.health;
}


function onKeydown(e) {
    if (isTouchDevice) return;
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;

    if (KEYS[e.code]) toggle(KEYS[e.code]);
    else if (e.code === 'Escape' && isShown) close();
}
