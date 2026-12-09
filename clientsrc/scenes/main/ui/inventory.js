import events from "../../../events";

/**
 * Окно инвентаря (этап 5а): 4 слота надетого и сетка ячеек. Все решает сервер:
 * клиент показывает присланный инвентарь и шлет запросы надеть / снять / выбросить
 */
export default {start, stop, pickText, hide, subscribe, setOnShow};

const SLOT_NAMES = {weapon: 'Оружие', armor: 'Броня', helmet: 'Шлем', amulet: 'Амулет'};

export const ICONS = {sword: '🗡️', staff: '🪄', gun: '🏹', armor: '🛡️', helmet: '⛑️', amulet: '📿'};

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

const panel = document.getElementById('inventory-panel'),
    slotsElement = document.getElementById('inventory-slots'),
    gridElement = document.getElementById('inventory-grid'),
    cardElement = document.getElementById('inventory-card'),
    totalsElement = document.getElementById('inventory-totals'),
    closeButton = document.getElementById('inventory_close'),
    heroMenu = document.getElementById('hero-menu');

let inventory = {size: 12, items: [], totals: {}, heroClass: null},
    selectedId = null,
    confirmDiscard = false,
    started = false,
    onPickCallback = null,
    onShowCallback = null;

// Кто еще слушает данные инвентаря (лавка, кнопка зелья)
const listeners = [];


['inventory_button', 'menu_inventory'].forEach((id) => {
    const button = document.getElementById(id);
    if (button) button.addEventListener('click', onOpenClick, false);
});

closeButton && closeButton.addEventListener('click', hide, false);


/**
 * @param onPick - function(item): подобрали вещь (показать имя над героем)
 */
function start(onPick) {
    if (started || !panel) return;
    started = true;
    onPickCallback = onPick;

    events.on('inventory', onInventory);
    document.addEventListener('keydown', onKeydown, false);
}


function stop() {
    if (!started) return;
    started = false;

    events.off('inventory');
    document.removeEventListener('keydown', onKeydown, false);
    inventory = {size: 12, items: [], totals: {}, heroClass: null};
    selectedId = null;
    hide();
}


/**
 * Подписка на данные канала inventory: fn(type, data) - 'update' (весь инвентарь), 'potion' и др.
 */
function subscribe(fn) {
    listeners.push(fn);
}


/**
 * Окно открылось (лавка закрывается, чтобы окна не лежали друг на друге)
 */
function setOnShow(fn) {
    onShowCallback = fn;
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
    render();
}


/**
 * Надпись над героем при подборе: имя вещи цветом редкости
 * @param item
 * @returns {{text: string, color: string}}
 */
function pickText(item) {
    return {text: ICONS[iconKey(item)] + ' ' + itemName(item), color: RARITY_COLORS[item.rarity]};
}


function onKeydown(e) {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (e.repeat) return;

    if (e.code === 'KeyI') {
        isOpen() ? hide() : show();
    }
    else if (e.code === 'Escape' && isOpen()) {
        hide();
    }
}


function onOpenClick(e) {
    // Иначе этот же клик закроет меню
    e.stopPropagation();
    heroMenu && heroMenu.classList.remove('open');
    isOpen() ? hide() : show();
}


function isOpen() {
    return panel && panel.style.display !== 'none';
}


function show() {
    if (!panel) return;
    onShowCallback && onShowCallback();
    panel.style.display = 'block';
    render();
}


function hide() {
    if (!panel) return;
    panel.style.display = 'none';
    confirmDiscard = false;
}


export function iconKey(item) {
    return item.slot === 'weapon' ? item.weapon : item.slot;
}


export function itemName(item) {
    return NAMES[iconKey(item)] + ' ' + item.level + ' ур.' + (item.sharpen ? ' +' + item.sharpen : '');
}


function fits(item) {
    return item.slot !== 'weapon' || item.class === inventory.heroClass;
}


function render() {
    if (!isOpen()) return;

    const equipped = {},
        cells = {};

    inventory.items.forEach((item) => {
        if (item.equipped) equipped[item.slot] = item;
        else cells[item.cell] = item;
    });

    // Слоты надетого
    slotsElement.innerHTML = '';
    Object.keys(SLOT_NAMES).forEach((slot) => {
        const item = equipped[slot],
            element = cellElement(item, SLOT_NAMES[slot]);
        element.classList.add('inventory-slot');
        slotsElement.appendChild(element);
    });

    // Ячейки
    gridElement.innerHTML = '';
    for (let c = 0; c < inventory.size; c++) {
        gridElement.appendChild(cellElement(cells[c]));
    }

    renderTotals();
    renderCard(equipped);
}


function cellElement(item, emptyLabel) {
    const element = document.createElement('div');
    element.className = 'inventory-cell';

    if (!item) {
        element.classList.add('empty');
        if (emptyLabel) element.innerHTML = '<span class="inventory-slot-label">' + emptyLabel + '</span>';
        return element;
    }

    element.classList.add('rarity-' + item.rarity);
    if (!fits(item)) element.classList.add('unfit');
    if (item.id === selectedId) element.classList.add('selected');

    element.innerHTML = '<span class="inventory-icon">' + ICONS[iconKey(item)] + '</span><span class="inventory-level">' + item.level + '</span>';
    element.title = itemName(item);

    element.addEventListener('click', () => select(item.id), false);
    element.addEventListener('dblclick', () => toggleEquip(item), false);

    return element;
}


function select(id) {
    selectedId = selectedId === id ? null : id;
    confirmDiscard = false;
    render();
}


function toggleEquip(item) {
    if (item.equipped) events.add('item-unequip', item.id);
    else if (fits(item)) events.add('item-equip', item.id);
}


function statText(stat, value, signed) {
    const sign = signed ? (value > 0 ? '+' : '') : '+';
    return sign + value + (stat.pct ? '%' : '') + ' ' + stat.name;
}


function renderTotals() {
    const parts = STATS
        .filter((stat) => inventory.totals && inventory.totals[stat.id])
        .map((stat) => statText(stat, inventory.totals[stat.id]));

    totalsElement.textContent = parts.length ? 'Вещи дают: ' + parts.join(', ') : 'Надетые вещи пока ничего не дают';
}


function renderCard(equipped) {
    const item = inventory.items.find((it) => it.id === selectedId);

    if (!item) {
        // На телефоне двойной тап ненадежен - подсказываем кнопку в карточке
        const touch = document.documentElement.classList.contains('touch');
        cardElement.innerHTML = '<p class="inventory-hint">' + (touch ?
            'Нажми на вещь — появятся ее свойства и кнопка «Надеть». Вещи падают с мобов.' :
            'Нажми на вещь, чтобы посмотреть. Двойной клик — надеть или снять. Вещи падают с мобов.') + '</p>';
        return;
    }

    // Сравнение с надетым в том же слоте (для вещи из инвентаря)
    const current = !item.equipped && equipped[item.slot] && fits(equipped[item.slot]) ? equipped[item.slot] : null;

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
    if (!fits(item)) note = '<p class="inventory-warning">Только для ' + (CLASS_NAMES[item.class] || item.class) + (item.equipped ? ' — сейчас не действует' : '') + '</p>';
    else if (current) note = '<p class="inventory-compare">В скобках — разница с надетым</p>';

    const mainAction = item.equipped ?
        '<button type="button" data-action="unequip">Снять</button>' :
        '<button type="button" data-action="equip"' + (fits(item) ? '' : ' disabled') + '>Надеть</button>';

    cardElement.innerHTML =
        '<h3 style="color:' + RARITY_COLORS[item.rarity] + '">' + ICONS[iconKey(item)] + ' ' + itemName(item) + '</h3>' +
        '<p class="inventory-rarity">' + RARITY_NAMES[item.rarity] + '</p>' +
        '<ul>' + lines.join('') + '</ul>' + note +
        '<div class="inventory-actions">' + mainAction +
        '<button type="button" data-action="discard" class="discard">' + (confirmDiscard ? 'Точно выбросить?' : 'Выбросить') + '</button></div>';

    cardElement.querySelectorAll('button').forEach((button) => {
        button.addEventListener('click', () => onCardAction(button.dataset.action, item), false);
    });
}


function onCardAction(action, item) {
    if (action === 'equip' || action === 'unequip') {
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
