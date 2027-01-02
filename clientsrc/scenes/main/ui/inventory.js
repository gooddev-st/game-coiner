import events from "../../../events";
import {addTab, close as closeSide, toggle as toggleSide, isOpen as isSideOpen, setBadges} from "./side";

/**
 * Вещи (этап 5а) на вкладке «Герой»: 4 слота надетого вокруг портрета и сумка. Все решает сервер:
 * клиент показывает присланный инвентарь и шлет запросы надеть / снять / выбросить
 */
export default {start, stop, pickText, subscribe};

const SLOT_NAMES = {weapon: 'Оружие', armor: 'Броня', helmet: 'Шлем', amulet: 'Амулет'};

// Слоты по сторонам портрета
const SLOT_SIDES = {left: ['helmet', 'armor'], right: ['weapon', 'amulet']};

// Иконки вещей: 6 типов × 3 редкости, PNG 64×64 в static/i/items (имена файлов — с редкостью common/rare/epic)
const ICON_BASES = {sword: 'sword', staff: 'staff', gun: 'bow', armor: 'armor', helmet: 'helmet', amulet: 'amulet'};

const NAMES = {sword: 'Меч', staff: 'Посох', gun: 'Лук', armor: 'Броня', helmet: 'Шлем', amulet: 'Амулет'};

export const RARITY_NAMES = {common: 'обычная', rare: 'редкая', epic: 'эпическая'};

export const RARITY_COLORS = {common: '#c9c9c9', rare: '#4da3ff', epic: '#c77dff'};

const CLASS_NAMES = {warrior: 'воина', mage: 'мага', shooter: 'стрелка'};

// Порядок и подписи свойств; pct - в процентах
const STATS = [
    {id: 'damage', name: 'урон', pct: true},
    {id: 'health', name: 'здоровье', pct: true},
    {id: 'armor', name: 'броня'},
    {id: 'speed', name: 'скорость'},
    {id: 'recharge', name: 'перезарядка умений', pct: true},
    {id: 'exp', name: 'опыт за бой', pct: true},
];

const panel = document.getElementById('side-tab-hero'),
    slotsElements = {left: document.getElementById('inventory-slots-left'), right: document.getElementById('inventory-slots-right')},
    gridElement = document.getElementById('inventory-grid'),
    cardElement = document.getElementById('inventory-card'),
    heroHint = document.getElementById('inventory-hero-hint'),
    companionSlot = document.getElementById('companion-slot'),
    heroMenu = document.getElementById('hero-menu');

const LONG_PRESS = 500, PRESS_SHIFT = 12;

let inventory = {size: 12, items: [], totals: {}, heroClass: null, companion: null},
    selectedId = null,
    moveId = null,
    confirmDiscard = false,
    started = false,
    onPickCallback = null,
    press = null,
    suppressClickUntil = 0,
    cellClickGuard = false;

// Кто еще слушает данные инвентаря (лавка, кнопка зелья)
const listeners = [];

// Какие вещи герой уже смотрел (id вещей уникальны, поэтому один список на браузер). null - первый заход: все текущие считаем просмотренными
const SEEN_KEY = 'coiner_items_seen';

let seenItems = loadSeen();

function loadSeen() {
    try {
        const raw = localStorage.getItem(SEEN_KEY);
        return raw ? new Set(JSON.parse(raw)) : null;
    } catch (e) {
        return null;
    }
}

function saveSeen() {
    try {
        localStorage.setItem(SEEN_KEY, JSON.stringify(Array.from(seenItems)));
    } catch (e) {}
}

// Новая вещь: лежит в сумке и еще не просмотрена
function isNew(item) {
    return !item.equipped && !item.companionEquipped && !!seenItems && !seenItems.has(item.id);
}

// Вещи обновились: забываем исчезнувшие, надетые считаем просмотренными, показываем число новых на вкладке
function syncSeen() {
    const ids = inventory.items.map((item) => item.id);
    let changed = false;

    if (!seenItems) {
        seenItems = new Set(ids);
        changed = true;
    }
    else {
        Array.from(seenItems).forEach((id) => {
            if (ids.indexOf(id) < 0) {
                seenItems.delete(id);
                changed = true;
            }
        });
        inventory.items.forEach((item) => {
            if ((item.equipped || item.companionEquipped) && !seenItems.has(item.id)) {
                seenItems.add(item.id);
                changed = true;
            }
        });
    }

    changed && saveSeen();
    showNew();
}

function showNew() {
    setBadges('hero', [{kind: 'new', count: inventory.items.filter(isNew).length}]);
}

function markSeen(id) {
    if (!seenItems || seenItems.has(id)) return;
    seenItems.add(id);
    saveSeen();
    showNew();
}

addTab('hero', () => {
    confirmDiscard = false;
    render();
});


['inventory_button', 'menu_inventory'].forEach((id) => {
    const button = document.getElementById(id);
    if (button) button.addEventListener('click', onOpenClick, false);
});

/**
 * @param onPick - function(item): подобрали вещь (показать имя над героем)
 */
function start(onPick) {
    if (started || !panel) return;
    started = true;
    onPickCallback = onPick;

    events.on('inventory', onInventory);
    document.addEventListener('pointermove', onPressMove, false);
    document.addEventListener('pointerup', onPressEnd, false);
    document.addEventListener('pointercancel', onPressEnd, false);
    document.addEventListener('click', onDocumentClick, false);
    gridElement && gridElement.addEventListener('contextmenu', cancelContextMenu, false);
}


function stop() {
    if (!started) return;
    started = false;

    events.off('inventory');
    document.removeEventListener('pointermove', onPressMove, false);
    document.removeEventListener('pointerup', onPressEnd, false);
    document.removeEventListener('pointercancel', onPressEnd, false);
    document.removeEventListener('click', onDocumentClick, false);
    gridElement && gridElement.removeEventListener('contextmenu', cancelContextMenu, false);
    cancelPress();
    inventory = {size: 12, items: [], totals: {}, heroClass: null, companion: null};
    selectedId = null;
    moveId = null;
    setBadges('hero', []);
    hide();
}


/**
 * Подписка на данные канала inventory: fn(type, data) - 'update' (весь инвентарь), 'potion' и др.
 */
function subscribe(fn) {
    listeners.push(fn);
}


function onInventory(eventName, type, data) {
    if (!data) return;

    listeners.forEach((fn) => fn(type, data));

    if (type === 'pick') {
        onPickCallback && data.item && onPickCallback(data.item);
        return;
    }
    if (type !== 'update') return;

    inventory = data;
    if (selectedId && !inventory.items.some((item) => item.id === selectedId)) selectedId = null;
    if (moveId && !inventory.items.some((item) => item.id === moveId)) moveId = null;
    syncSeen();
    render();
}


/**
 * Надпись над героем при подборе: имя вещи цветом редкости
 * @param item
 * @returns {{text: string, color: string}}
 */
function pickText(item) {
    return {text: itemName(item), color: RARITY_COLORS[item.rarity]};
}


function onOpenClick(e) {
    // Иначе этот же клик закроет меню
    e.stopPropagation();
    heroMenu && heroMenu.classList.remove('open');
    toggleSide('hero');
}


function isOpen() {
    return isSideOpen('hero');
}


function hide() {
    closeSide('hero');
    confirmDiscard = false;
}


export function iconKey(item) {
    return item.slot === 'weapon' ? item.weapon : item.slot;
}


/**
 * Иконка вещи картинкой; ключ по слоту/оружию и редкости
 * @param item
 * @param extraClass - дополнительный css-класс (например item-icon-inline для строки с именем)
 */
export function iconHtml(item, extraClass) {
    if (item && item.trophy) {
        return '<img class="item-icon' + (extraClass ? ' ' + extraClass : '') + '" src="i/items/' + (item.icon || 'trophy-gob') + '.png" alt="">';
    }
    const base = ICON_BASES[iconKey(item)] || 'armor',
        rarity = RARITY_NAMES[item.rarity] ? item.rarity : 'common';
    return '<img class="item-icon' + (extraClass ? ' ' + extraClass : '') + '" src="i/items/' + base + '-' + rarity + '.png" alt="">';
}


export function itemName(item) {
    if (item && item.trophy) {
        return (item.name || 'Трофей') + ((Number(item.quantity) || 1) > 1 ? ' ×' + item.quantity : '');
    }
    return NAMES[iconKey(item)] + ' ' + item.level + ' ур.' + (item.sharpen ? ' +' + item.sharpen : '');
}


function fits(item) {
    return !item.trophy && (item.slot !== 'weapon' || item.class === inventory.heroClass);
}


function render() {
    if (!isOpen()) return;

    if (heroHint) {
        const touch = document.documentElement.classList.contains('touch');
        heroHint.textContent = touch ?
            'Нажми на вещь — свойства и кнопки. Подержи палец на вещи, затем нажми ячейку или слот — переставить, надеть или снять' :
            'Нажми на вещь — свойства и кнопки. Подержи на вещи, затем нажми ячейку или слот — переставить, надеть или снять. Двойной клик — надеть или снять';
    }

    const equipped = {},
        cells = {};

    inventory.items.forEach((item) => {
        if (item.equipped) equipped[item.slot] = item;
        else cells[item.cell] = item;
    });

    // Слоты надетого
    for (const side in SLOT_SIDES) {
        slotsElements[side].innerHTML = '';
        SLOT_SIDES[side].forEach((slot) => {
            const element = cellElement(equipped[slot], SLOT_NAMES[slot], null, slot);
            element.classList.add('inventory-slot');
            slotsElements[side].appendChild(element);
        });
    }

    // Снаряжение спутника
    if (companionSlot) {
        const companionItem = inventory.items.find((item) => item.companionEquipped);
        companionSlot.innerHTML = '';
        const element = cellElement(companionItem, 'Спутник', null, 'companion');
        element.classList.add('inventory-slot');
        if (!companionItem && !(inventory.companion && inventory.companion.current)) element.title = 'Сначала найми спутника';
        companionSlot.appendChild(element);
    }

    // Ячейки
    const movingItem = inventory.items.find((item) => item.id === moveId);
    gridElement.classList.toggle('move-mode', !!movingItem);
    gridElement.innerHTML = '';
    for (let c = 0; c < inventory.size; c++) {
        gridElement.appendChild(cellElement(cells[c], null, c));
    }

    renderCard();
}


function cellElement(item, emptyLabel, bagCell, equipSlot) {
    const element = document.createElement('div');
    element.className = 'inventory-cell';

    if (!item) {
        element.classList.add('empty');
        if (emptyLabel) element.innerHTML = '<span class="inventory-slot-label">' + emptyLabel + '</span>';
        if (bagCell != null) element.addEventListener('click', () => {
            cellClickGuard = true;
            onCellClick(bagCell, null);
        }, false);
        else if (equipSlot) element.addEventListener('click', () => {
            cellClickGuard = true;
            onSlotClick(equipSlot, null);
        }, false);
        return element;
    }

    element.classList.add('rarity-' + item.rarity);
    if (!item.trophy && !fits(item)) element.classList.add('unfit');
    if (item.id === selectedId || item.id === moveId) element.classList.add('selected');
    if (isNew(item)) element.classList.add('new');

    const badge = item.trophy ? '×' + (Number(item.quantity) || 1) : item.level;
    element.innerHTML = '<span class="inventory-icon">' + iconHtml(item) + '</span><span class="inventory-level' +
        (item.trophy ? ' inventory-quantity' : '') + '">' + badge + '</span>';
    element.title = itemName(item);

    if (bagCell != null) {
        element.addEventListener('click', () => {
            if (Date.now() < suppressClickUntil) return;
            cellClickGuard = true;
            onCellClick(bagCell, item);
        }, false);
        element.addEventListener('pointerdown', (e) => startPress(e, item), false);
    }
    else {
        element.addEventListener('click', () => {
            if (Date.now() < suppressClickUntil) return;
            cellClickGuard = true;
            onSlotClick(equipSlot, item);
        }, false);
        element.addEventListener('pointerdown', (e) => startPress(e, item), false);
    }
    element.addEventListener('dblclick', () => toggleEquip(item), false);

    return element;
}


function startPress(e, item) {
    if (e.button != null && e.button !== 0) return;
    cancelPress();
    const started = {item, x: e.clientX, y: e.clientY, timer: null, fired: false};
    started.timer = setTimeout(() => {
        if (press !== started) return;
        started.fired = true;
        suppressClickUntil = Date.now() + 1000;
        try { navigator.vibrate && navigator.vibrate(25); } catch (err) {}
        startMove(item.id);
    }, LONG_PRESS);
    press = started;
}


function onPressMove(e) {
    if (!press || press.fired) return;
    if (Math.hypot(e.clientX - press.x, e.clientY - press.y) > PRESS_SHIFT) cancelPress();
}


function onPressEnd() {
    if (!press) return;
    clearTimeout(press.timer);
    if (press.fired) suppressClickUntil = Date.now() + 400;
    press = null;
}


function cancelPress() {
    if (!press) return;
    clearTimeout(press.timer);
    press = null;
}


function cancelContextMenu(e) {
    e.preventDefault();
}


function startMove(id) {
    const item = inventory.items.find((it) => it.id === id);
    if (!item) return;
    selectedId = null;
    moveId = id;
    confirmDiscard = false;
    render();
}


function onDocumentClick(e) {
    if (cellClickGuard) {
        cellClickGuard = false;
        return;
    }
    if (Date.now() < suppressClickUntil) return;
    if (selectedId && cardElement && cardElement.contains(e.target)) return;
    if (selectedId || moveId) {
        selectedId = null;
        moveId = null;
        confirmDiscard = false;
        render();
    }
}


function onCellClick(cell, item) {
    const moving = inventory.items.find((it) => it.id === moveId);

    if (moving && (moving.equipped || moving.companionEquipped)) {
        moveId = null;
        confirmDiscard = false;
        events.add(moving.equipped ? 'item-unequip' : 'item-companion-unequip', {id: moving.id, cell});
        render();
        return;
    }

    if (moving) {
        if (item && item.id === moving.id) {
            moveId = null;
            render();
            return;
        }
        if (moving.cell === cell) {
            moveId = null;
            render();
            return;
        }

        moveId = null;
        confirmDiscard = false;
        events.add('item-move', {id: moving.id, cell});
        render();
        return;
    }

    if (item) select(item.id);
    else if (selectedId) {
        selectedId = null;
        confirmDiscard = false;
        render();
    }
}


function onSlotClick(slot, item) {
    const moving = inventory.items.find((it) => it.id === moveId);

    if (moving) {
        if (item && item.id === moving.id) {
            moveId = null;
            render();
            return;
        }

        moveId = null;
        confirmDiscard = false;
        const canCompanion = !moving.trophy && (moving.slot === 'helmet' || moving.slot === 'amulet');

        if (slot === 'companion') {
            if (canCompanion && !moving.companionEquipped) events.add('item-companion-equip', moving.id);
        }
        else if (!moving.trophy && moving.slot === slot && !moving.companionEquipped && fits(moving)) {
            events.add('item-equip', moving.id);
        }
        render();
        return;
    }

    if (item) select(item.id);
    else if (selectedId) {
        selectedId = null;
        confirmDiscard = false;
        render();
    }
}


function select(id) {
    markSeen(id);
    selectedId = selectedId === id ? null : id;
    moveId = null;
    confirmDiscard = false;
    render();
}


function toggleEquip(item) {
    if (item.trophy) return;
    if (item.companionEquipped) events.add('item-companion-unequip', item.id);
    else if (item.equipped) events.add('item-unequip', item.id);
    else if (fits(item)) events.add('item-equip', item.id);
}


function statText(stat, value, signed) {
    const sign = signed ? (value > 0 ? '+' : '') : '+';
    return sign + value + (stat.pct ? '%' : '') + ' ' + stat.name;
}


/**
 * Свойства вещи списком; для вещи из сумки - разница с надетой в том же слоте. Общее для вещей и лавки
 * @param item
 * @param items - весь инвентарь
 * @param heroClass
 * @returns {string} html
 */
export function itemDetails(item, items, heroClass) {
    if (item.trophy) {
        return '<p class="inventory-compare">Трофей для заданий · в стопке до ' + (item.stack || 1) + '</p>' +
            (item.desc ? '<p class="inventory-desc">' + item.desc + '</p>' : '');
    }

    const fitsHero = (it) => it.slot !== 'weapon' || it.class === heroClass,
        worn = items.find((it) => it.equipped && !it.companionEquipped && it.slot === item.slot),
        current = !item.equipped && !item.companionEquipped && worn && fitsHero(worn) ? worn : null;

    const lines = STATS
        .filter((stat) => item.stats[stat.id] || (current && current.stats[stat.id]))
        .map((stat) => {
            const value = item.stats[stat.id] || 0;
            let diff = '';
            if (current) {
                const delta = value - (current.stats[stat.id] || 0);
                if (delta) diff = ' <span class="' + (delta > 0 ? 'better' : 'worse') + '">(' + (delta > 0 ? '+' : '') + delta + ')</span>';
            }
            return '<li>' + (value ? statText(stat, value) : '—' + ' ' + stat.name) + diff + '</li>';
        });

    let note = '';
    if (item.companionEquipped) note = '<p class="inventory-compare">Надето на спутника — бонусы действуют на него</p>';
    else if (!fitsHero(item)) note = '<p class="inventory-warning">Только для ' + (CLASS_NAMES[item.class] || item.class) + (item.equipped ? ' — сейчас не действует' : '') + '</p>';
    else if (current) note = '<p class="inventory-compare">В скобках — разница с надетым</p>';

    return '<ul class="item-stats">' + lines.join('') + '</ul>' + note;
}


function renderCard() {
    const item = inventory.items.find((it) => it.id === selectedId);

    if (!item) {
        cardElement.classList.remove('has-item');
        cardElement.innerHTML = '';
        return;
    }

    const canCompanion = !item.trophy && !item.companionEquipped && (item.slot === 'helmet' || item.slot === 'amulet') &&
        inventory.companion && inventory.companion.current;

    let mainAction = '';
    if (item.trophy) {
        mainAction = '';
    }
    else if (item.companionEquipped) {
        mainAction = '<button type="button" data-action="companion-unequip">Снять</button>';
    }
    else {
        mainAction = item.equipped ?
            '<button type="button" data-action="unequip">Снять</button>' :
            '<button type="button" data-action="equip"' + (fits(item) ? '' : ' disabled') + '>Надеть</button>';
        if (canCompanion) mainAction += '<button type="button" data-action="companion-equip">Спутнику</button>';
    }

    cardElement.classList.add('has-item');
    cardElement.innerHTML =
        '<button type="button" class="inventory-card-close" data-action="close" title="Закрыть">✕</button>' +
        '<h3 style="color:' + RARITY_COLORS[item.rarity] + '">' + iconHtml(item, 'item-icon-inline') + ' ' + itemName(item) + '</h3>' +
        '<p class="inventory-rarity">' + (item.trophy ? 'Трофей' : RARITY_NAMES[item.rarity]) + '</p>' +
        itemDetails(item, inventory.items, inventory.heroClass) +
        '<div class="inventory-actions">' + mainAction +
        '<button type="button" data-action="discard" class="discard">' + (confirmDiscard ? 'Точно выбросить?' : 'Выбросить') + '</button></div>';

    cardElement.querySelectorAll('button').forEach((button) => {
        button.addEventListener('click', () => {
            cellClickGuard = true;
            onCardAction(button.dataset.action, item);
        }, false);
    });
}


function onCardAction(action, item) {
    if (action === 'close') {
        selectedId = null;
        confirmDiscard = false;
        render();
    }
    else if (action === 'companion-equip') {
        events.add('item-companion-equip', item.id);
    }
    else if (action === 'companion-unequip') {
        events.add('item-companion-unequip', item.id);
    }
    else if (action === 'equip' || action === 'unequip') {
        toggleEquip(item);
    }
    else if (action === 'discard') {
        // Без диалога браузера: второе нажатие подтверждает
        if (!confirmDiscard) {
            confirmDiscard = true;
            render();
            return;
        }
        confirmDiscard = false;
        selectedId = null;
        events.add('item-discard', item.id);
    }
}
