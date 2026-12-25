/**
 * Окно сундука героя: личное хранилище в лагере (20 ячеек, до 60 за сданные задания).
 * Слева сундук, справа сумка; нажатие на вещь перекладывает ее в другую сторону.
 */
import events from "../../../events";
import {register, opened} from "./modal";
import inventory, {iconHtml, itemName, RARITY_COLORS} from "./inventory";

export default {start, stop, isOpen};

const panel = document.getElementById('chest-panel'),
    infoLine = document.getElementById('chest-info'),
    chestGrid = document.getElementById('chest-grid'),
    chestCount = document.getElementById('chest-count'),
    bagGrid = document.getElementById('chest-bag-grid');

let started = false,
    chest = {cells: 20, max: 60, claimed: 0, nextIn: 5, items: []},
    bag = {size: 12, items: []};

register('chest', () => hide());

document.getElementById('chest_close_x') && document.getElementById('chest_close_x').addEventListener('click', hide, false);
document.getElementById('chest_close') && document.getElementById('chest_close').addEventListener('click', hide, false);
document.addEventListener('keydown', (e) => {
    if (e.code === 'Escape' && isOpen()) hide();
}, false);

inventory.subscribe((type, data) => {
    if (type !== 'update') return;
    bag = data;
    if (isOpen()) render();
});


function start() {
    if (started) return;
    started = true;
    events.on('chest', onChest);
}


function stop() {
    if (!started) return;
    started = false;
    events.off('chest');
    hide();
    bag = {size: 12, items: []};
}


function onChest(eventName, type, data) {
    if (!data) return;

    if (type === 'open' || type === 'update') {
        chest = data;
        if (type === 'open') {
            opened('chest');
            panel.style.display = 'block';
        }
        if (isOpen()) render();
    }
}


function isOpen() {
    return !!panel && panel.style.display !== 'none';
}


function hide() {
    if (panel) panel.style.display = 'none';
}


function cell(item, action) {
    const element = document.createElement('div');
    element.className = 'inventory-cell';

    if (!item) {
        element.classList.add('empty');
        return element;
    }

    element.classList.add('rarity-' + item.rarity);
    element.innerHTML = '<span class="inventory-icon">' + iconHtml(item) + '</span><span class="inventory-level">' + item.level + '</span>';
    element.title = itemName(item) + ' — нажми, чтобы ' + (action === 'withdraw' ? 'забрать в сумку' : 'положить в сундук');
    element.style.borderColor = RARITY_COLORS[item.rarity] || '';
    element.addEventListener('click', () => events.add(action === 'withdraw' ? 'chest-withdraw' : 'chest-deposit', item.id), false);
    return element;
}


function render() {
    if (!infoLine || !chestGrid || !bagGrid) return;

    const items = chest.items || [],
        byCell = {},
        bagCells = {},
        bagItems = (bag.items || []).filter((item) => !item.equipped && !item.companionEquipped);

    items.forEach((item) => { byCell[item.cell] = item; });
    bagItems.forEach((item) => { if (item.cell != null) bagCells[item.cell] = item; });

    infoLine.textContent = chest.cells >= chest.max ?
        'Ячеек: ' + chest.cells + ' из ' + chest.max + ' — сундук максимального размера.' :
        'Ячеек: ' + chest.cells + ' из ' + chest.max + '. Следующее расширение через ' + chest.nextIn +
        ' сданных заданий (+' + chest.perStep + ' ячейки).';

    if (chestCount) chestCount.textContent = '(' + items.length + '/' + chest.cells + ')';

    chestGrid.innerHTML = '';
    for (let c = 0; c < chest.cells; c++) chestGrid.appendChild(cell(byCell[c], 'withdraw'));

    bagGrid.innerHTML = '';
    for (let c = 0; c < (bag.size || 12); c++) bagGrid.appendChild(cell(bagCells[c], 'deposit'));
}
