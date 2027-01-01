/**
 * Окно объединения вещей (открывается из лавки): три ячейки, сумка и результат. Все решает сервер
 */
import events from "../../../events";
import {register, opened} from "./modal";
import inventory, {RARITY_COLORS, RARITY_NAMES, iconHtml, itemName, itemDetails} from './inventory';

export default {open, update, result, stop, isNew, ready, progress, getState, setState};

// Пояснение в окне держится, пока игрок не подтвердит, что увидел, или не объединит вещи
const SEEN_KEY = 'coiner_merge_ack';

let seen = false;
try {
    seen = !!localStorage.getItem(SEEN_KEY);
} catch (e) {}

// Что получается при объединении; эпические объединять не во что
const NEXT_RARITY = {common: 'rare', rare: 'epic'};

const panel = document.getElementById('merge-panel'),
    content = document.getElementById('merge-content');

let data = {items: [], shop: null, heroClass: null},
    coins = 0,
    canShop = false,
    picked = [],
    madeId = null,
    error = '',
    pending = false,
    pendingTimer = null,
    onBack = null;

inventory.subscribe((type, value) => {
    if (type !== 'update') return;

    data = value;
    picked = picked.filter((id) => bag().some((item) => item.id === id));
    render();
});

register('merge', () => hide());

document.getElementById('merge_close_x').addEventListener('click', close, false);
document.addEventListener('keydown', (e) => {
    if (e.code === 'Escape' && isOpen()) close();
}, false);


/**
 * @param back - вернуться в лавку
 */
function open(back) {
    onBack = back;
    picked = [];
    madeId = null;
    error = '';
    opened('merge');
    panel.style.display = 'block';
    render();
}


function hide() {
    panel.style.display = 'none';
    onBack = null;
}


// Закрыли окно объединения крестиком или Esc - возвращаемся в лавку
function close() {
    const back = onBack;

    hide();
    back && back();
}


function getState() {
    return isOpen() ? {picked} : null;
}


function setState(state) {
    picked = state.picked.filter((id) => findItem(id));
    render();
}


function isNew() {
    return !seen;
}


// Сколько вещей для объединения есть сейчас по редкостям: [{rarity, have, need}]
function progress() {
    const need = (data.shop && data.shop.mergeCount) || 3,
        counts = {};

    bag().forEach((item) => {
        if (NEXT_RARITY[item.rarity]) counts[item.rarity] = (counts[item.rarity] || 0) + 1;
    });

    return Object.keys(NEXT_RARITY).map((rarity) => ({rarity, have: counts[rarity] || 0, need}));
}


// Есть что объединить, а герой этого еще не делал: для подсказки
function ready() {
    if (data.merged !== false || !data.shop || coins < data.shop.mergePrice) return false;

    return progress().some((row) => row.have >= row.need);
}


function confirmSeen() {
    seen = true;
    try {
        localStorage.setItem(SEEN_KEY, '1');
    } catch (e) {}
}


function isOpen() {
    return panel.style.display !== 'none';
}


function update(info) {
    const before = coins + '|' + canShop;

    if ('coins_count' in info) coins = info.coins_count;
    if ('canShop' in info) canShop = info.canShop;

    if (before !== coins + '|' + canShop) render();
}


// Ответ лавки на объединение
function result(answer) {
    pending = false;
    clearTimeout(pendingTimer);

    if (answer.ok) {
        picked = [];
        madeId = answer.id;
        confirmSeen();
        error = '';
    }
    else {
        error = {away: 'Торговец далеко', coins: 'Не хватает монет', items: 'Вещи изменились — выбери заново'}[answer.reason] ||
            'Не получилось — попробуй ещё раз';
    }

    render();
}


function stop() {
    clearTimeout(pendingTimer);
    pending = false;
    canShop = false;
    data = {items: [], shop: null, heroClass: null};
    picked = [];
    hide();
}


function bag() {
    return (data.items || []).filter((item) => !item.trophy && !item.equipped && !item.companionEquipped);
}


function findItem(id) {
    return bag().find((item) => item.id === id);
}


function blocked(item) {
    const first = findItem(picked[0]);

    return !NEXT_RARITY[item.rarity] || (!!first && (first.rarity !== item.rarity || picked.length >= data.shop.mergeCount));
}


function cell(item, extra) {
    return '<button type="button" class="inventory-cell rarity-' + item.rarity + (extra || '') + '" data-id="' + item.id + '">' +
        '<span class="inventory-icon">' + iconHtml(item) + '</span><span class="inventory-level">' + item.level + '</span></button>';
}


// Что получится из отмеченных
function forecast(list) {
    const count = data.shop.mergeCount;

    if (list.length < count) {
        return 'Выбери ' + count + ' вещи одной редкости (кроме эпических): ' + list.length + ' из ' + count + '.';
    }

    const slots = {};
    list.forEach((item) => {
        const name = itemName(item).split(' ')[0].toLowerCase();
        slots[name] = (slots[name] || 0) + 1;
    });
    const names = Object.keys(slots);

    return 'Получится ' + RARITY_NAMES[NEXT_RARITY[list[0].rarity]] + ' вещь ' + Math.max(...list.map((item) => item.level)) + '-го уровня: ' +
        (names.length === 1 ? names[0] : names.map((name) => name + ' ' + slots[name] + '/' + count).join(', ')) + '.' +
        (list.some((item) => item.sharpen) ? ' <span class="inventory-warning">Заточка пропадёт.</span>' : '');
}


function progressBlock() {
    const rows = progress().map((row) => {
        const percent = Math.min(100, Math.round(100 * row.have / row.need));

        return '<div class="merge-progress-row">' +
            '<span style="color:' + RARITY_COLORS[row.rarity] + '">' + RARITY_NAMES[row.rarity] + '</span>' +
            '<span class="merge-progress-count">' + row.have + ' / ' + row.need + '</span>' +
            '<div class="merge-progress-bar"><span style="width:' + percent + '%"></span></div>' +
        '</div>';
    }).join('');

    return '<div class="merge-empty">' +
        '<b>Пока нечего объединять</b>' +
        '<p>Нужно ' + ((data.shop && data.shop.mergeCount) || 3) + ' вещи одной редкости: обычные дают редкую, редкие — эпическую. Эпические не объединяются.</p>' +
        '<div class="merge-progress-list">' + rows + '</div>' +
        '<p class="inventory-hint">Лишние вещи падают с мобов и лежат в сумке — складывай обычные и редкие.</p>' +
    '</div>';
}


function render() {
    if (!isOpen() || !data.shop) return;

    const count = data.shop.mergeCount,
        list = picked.map(findItem),
        made = !list.length && madeId ? findItem(madeId) : null,
        reason = !canShop ? 'Торговец далеко' : (coins < data.shop.mergePrice ? 'Не хватает монет' : ''),
        groups = progress(),
        hasGroup = groups.some((row) => row.have >= row.need),
        empty = !hasGroup && !made && !list.length && !error;

    let slots = '';
    for (let i = 0; i < count; i++) {
        slots += list[i] ? cell(list[i]) : '<div class="inventory-cell empty"></div>';
    }

    const items = bag().sort((a, b) => a.cell - b.cell);

    const intro = isNew() ?
        '<div class="merge-intro"><p>Три ненужные вещи одной редкости превращаются в одну лучше.</p>' +
        '<button type="button" data-action="seen">Понятно, попробую</button></div>' : '';

    const bagHtml = '<h3>Сумка</h3>' +
        (items.length ?
            '<div class="merge-bag">' + items.map((item) =>
                cell(item, picked.includes(item.id) ? ' merge-picked' : (blocked(item) ? ' merge-off' : ''))).join('') + '</div>' :
            '<p class="inventory-hint">Сумка пуста — вещи падают с мобов.</p>');

    if (empty) {
        content.innerHTML = intro + progressBlock() +
            '<div class="merge-buttons">' +
                '<button type="button" data-action="back" class="discard">‹ В лавку</button>' +
            '</div>' + bagHtml;
    }
    else {
        content.innerHTML = intro +
            '<div class="merge-slots">' + slots + '<span class="merge-arrow">➜</span>' +
                (made ? cell(made, ' merge-made') : '<div class="inventory-cell empty merge-unknown">?</div>') +
            '</div>' +
            (made ?
                '<div class="merge-info"><b style="color:' + RARITY_COLORS[made.rarity] + '">Получилось: ' + itemName(made) + ' (' + RARITY_NAMES[made.rarity] + ')</b>' +
                    itemDetails(made, data.items, data.heroClass) + '</div>' :
                '<p class="merge-info">' + forecast(list) + '</p>') +
            (error ? '<p class="inventory-warning">' + error + '</p>' : '') +
            '<div class="merge-buttons">' +
                '<button type="button" data-action="go"' + (list.length < count || reason || pending ? ' disabled' : '') + '>' +
                    (reason || ('Объединить · ' + data.shop.mergePrice + ' 🪙')) + '</button>' +
                '<button type="button" data-action="back" class="discard">‹ В лавку</button>' +
            '</div>' + bagHtml;
    }

    content.querySelectorAll('button[data-id]').forEach((button) => button.addEventListener('click', () => pick(+button.dataset.id), false));
    content.querySelector('[data-action="back"]').addEventListener('click', close, false);
    content.querySelector('[data-action="go"]') && content.querySelector('[data-action="go"]').addEventListener('click', go, false);

    const understood = content.querySelector('[data-action="seen"]');
    understood && understood.addEventListener('click', () => {
        confirmSeen();
        render();
    }, false);
}


// Отметить или убрать вещь
function pick(id) {
    const item = findItem(id);
    if (!item || pending) return;

    error = '';
    if (picked.includes(id)) picked = picked.filter((it) => it !== id);
    else if (!blocked(item)) picked.push(id);
    else return;

    madeId = null;
    render();
}


function go() {
    if (pending) return;

    pending = true;
    pendingTimer = setTimeout(() => {
        pending = false;
        render();
    }, 2500);
    events.add('shop-buy', {what: 'merge', ids: picked.slice()});
    render();
}
