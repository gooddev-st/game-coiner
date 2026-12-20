import events from "../../../events";
import {register, opened, back} from "./modal";
import inventory, {ICONS, RARITY_COLORS, RARITY_NAMES, iconKey, itemName, itemDetails} from './inventory';

/**
 * Лавка (вариант B): товары и инвентарь в одном окне.
 * Слева/сверху - покупка зелий пачкой и заточка, справа/снизу - мультивыбор и продажа вещей.
 * Все цены и проверки - на сервере, клиент только показывает присланное и шлет запросы
 */
export default {start, stop, update, open: show};

const panel = document.getElementById('shop-panel'),
    buyElement = document.getElementById('shop-buy'),
    sellElement = document.getElementById('shop-sell'),
    equipmentElement = document.getElementById('shop-equipment'),
    filtersElement = document.getElementById('shop-filters'),
    sellCard = document.getElementById('shop-sell-card'),
    confirmElement = document.getElementById('shop-confirm'),
    coinsElement = document.getElementById('shop-coins'),
    statusElement = document.getElementById('shop-status'),
    awayElement = document.getElementById('shop-away'),
    toastElement = document.getElementById('shop-toast'),
    tabs = panel ? panel.querySelectorAll('.shop-mobile-tabs button') : [],
    closeButton = document.getElementById('shop_close'),
    closeX = document.getElementById('shop_close_x'),
    backButton = document.getElementById('shop_back');

let started = false,
    canShop = false,
    coins = 0,
    potions = 0,
    data = {items: [], shop: null, heroClass: null},
    mobileTab = 'buy',
    potionCount = 1,
    activeId = null,
    sortMode = 'price',
    confirm = null,
    pending = false,
    pendingTimer = null,
    toastTimer = null;


backButton && backButton.addEventListener('click', () => {
    hide();
    back();
}, false);

closeButton && closeButton.addEventListener('click', hide, false);
closeX && closeX.addEventListener('click', hide, false);

tabs.forEach((button) => button.addEventListener('click', () => {
    mobileTab = button.dataset.mobileTab;
    render();
}, false));

inventory.subscribe((type, value) => {
    if (type !== 'update') return;

    data = value;
    pruneSelection();
    clampPotionCount();
    render();
});

register('shop', () => hide());


function start() {
    if (started || !panel) return;
    started = true;
    document.addEventListener('keydown', onKeydown, false);
    events.on('shop-result', onShopResult);
}


function stop() {
    if (!started) return;
    started = false;
    document.removeEventListener('keydown', onKeydown, false);
    events.off('shop-result', onShopResult);
    clearTimeout(pendingTimer);
    clearTimeout(toastTimer);
    canShop = false;
    pending = false;
    data = {items: [], shop: null, heroClass: null};
    resetSelection();
    hide();
}


/**
 * Данные героя: монеты, зелья, рядом ли торговец
 * @param info
 */
function update(info) {
    if (!panel) return;

    const before = coins + '|' + potions + '|' + canShop;

    if ('coins_count' in info) coins = info.coins_count;
    if ('potions' in info) potions = info.potions;
    if ('canShop' in info) canShop = info.canShop;

    // Данные героя приходят каждый тик: перерисовка пересоздала бы кнопки и съела бы клик
    if (before !== coins + '|' + potions + '|' + canShop) {
        clampPotionCount();
        render();
    }
}


function onKeydown(e) {
    if (e.code === 'Escape' && isOpen()) hide();
}


function isOpen() {
    return panel && panel.style.display !== 'none';
}


function show() {
    if (!panel) return;
    opened('shop');
    panel.style.display = 'block';
    clampPotionCount();
    render();
}


function hide() {
    if (!panel) return;
    panel.style.display = 'none';
    resetSelection();
}


function resetSelection() {
    confirm = null;
    activeId = null;
    potionCount = 1;
}


function pruneSelection() {
    const items = data.items || [],
        sellable = new Set(items.filter((item) => !item.equipped).map((item) => item.id));

    if (activeId != null && !items.some((item) => item.id === activeId)) activeId = null;

    if (confirm) {
        const left = confirm.ids.filter((id) => sellable.has(id));
        if (left.length !== confirm.ids.length || !left.length) confirm = null;
    }
}


function maxBuyable() {
    const s = data.shop;
    if (!s) return 0;

    const space = Math.max(0, s.potionMax - potions),
        affordable = Math.max(0, Math.floor(coins / s.potionPrice));
    return Math.min(space, affordable);
}


function clampPotionCount() {
    const max = maxBuyable();
    potionCount = Math.max(1, Math.min(potionCount || 1, Math.max(1, max)));
}


function render() {
    if (!isOpen()) return;

    coinsElement.textContent = '🪙 ' + coins;
    statusElement.textContent = canShop ? 'Торговец рядом' : 'Торговец далеко';
    statusElement.className = 'shop-status ' + (canShop ? 'near' : 'far');
    awayElement.style.display = canShop ? 'none' : '';
    backButton && (backButton.style.display = canShop ? '' : 'none');

    panel.classList.toggle('mobile-buy', mobileTab === 'buy');
    panel.classList.toggle('mobile-sell', mobileTab !== 'buy');
    tabs.forEach((button) => button.classList.toggle('active', button.dataset.mobileTab === mobileTab));

    if (!data.shop) {
        buyElement.innerHTML = '<p class="inventory-hint">Загрузка…</p>';
        sellElement.innerHTML = '';
        equipmentElement.innerHTML = '';
        filtersElement.innerHTML = '';
        sellCard.innerHTML = '';
        confirmElement.style.display = 'none';
        return;
    }

    renderBuy();
    renderEquipment();
    renderFilters();
    renderSellGrid();
    renderSellCard();
    renderConfirm();
}


function renderBuy() {
    const s = data.shop,
        weapon = data.items.find((item) => item.equipped && item.slot === 'weapon'),
        space = Math.max(0, s.potionMax - potions),
        affordable = Math.max(0, Math.floor(coins / s.potionPrice)),
        max = Math.min(space, affordable),
        count = potionCount,
        total = count * s.potionPrice;

    // Зелье
    let potionReason = '';
    if (!canShop) potionReason = 'Торговец далеко';
    else if (space <= 0) potionReason = 'Набор полон';
    else if (affordable <= 0) potionReason = 'Не хватает ' + (s.potionPrice - coins) + ' 🪙';

    const potionDisabled = !canShop || !!potionReason || pending,
        stepDisabled = !canShop || pending || max < 2;

    let potionText = '+' + s.potionHeal + '% здоровья сразу, не чаще раза в ' + Math.round(s.potionCooldown / 1000) + ' с. ' +
        'С собой: <b>' + potions + ' из ' + s.potionMax + '</b>.' +
        (document.documentElement.classList.contains('touch') ? ' Пить — кнопка 🧪 у умений.' : ' Пить — клавиша Q или кнопка 🧪 у умений.');
    if (space <= 0) potionText += ' <span class="inventory-warning">Больше не унести.</span>';

    let html = '<div class="shop-offer">' +
        '<span class="shop-offer-icon">🧪</span>' +
        '<div class="shop-offer-text"><b>Зелье лечения</b><br>' + potionText + '</div>' +
        '<div class="shop-offer-buy">' +
            '<div class="shop-stepper">' +
                '<button type="button" data-action="potion-minus"' + (potionDisabled || stepDisabled || count <= 1 ? ' disabled' : '') + '>−</button>' +
                '<span>' + count + '</span>' +
                '<button type="button" data-action="potion-plus"' + (potionDisabled || stepDisabled || count >= max ? ' disabled' : '') + '>+</button>' +
            '</div>' +
            '<button type="button" data-action="buy-potion"' + (potionDisabled ? ' disabled' : '') + '>' +
                (potionReason || ('Купить ' + count + ' · ' + total + ' 🪙')) +
            '</button>' +
        '</div></div>';

    // Заточка надетого оружия
    let sharpenReason = '';
    if (!canShop) sharpenReason = 'Торговец далеко';
    else if (!weapon) sharpenReason = 'Нет оружия';
    else if (weapon.sharpenPrice == null) sharpenReason = 'Максимум +' + s.sharpenMax;
    else if (coins < weapon.sharpenPrice) sharpenReason = 'Не хватает ' + (weapon.sharpenPrice - coins) + ' 🪙';

    const sharpDisabled = !canShop || !!sharpenReason || pending,
        current = weapon ? (weapon.sharpen || 0) : 0,
        currentBonus = current * s.sharpenBonus,
        nextBonus = (current + 1) * s.sharpenBonus,
        percent = s.sharpenMax ? Math.round(current * 100 / s.sharpenMax) : 0;

    let sharpenText;
    if (!weapon) {
        sharpenText = 'Надень оружие — заточка прибавит +' + s.sharpenBonus + '% урона за уровень.';
    }
    else if (weapon.sharpenPrice == null) {
        sharpenText = '<span style="color:' + RARITY_COLORS[weapon.rarity] + '">' + ICONS[iconKey(weapon)] + ' ' + itemName(weapon) + '</span> заточено до предела (+' + s.sharpenMax + '), урон +' + currentBonus + '%.';
    }
    else {
        sharpenText = '<span style="color:' + RARITY_COLORS[weapon.rarity] + '">' + ICONS[iconKey(weapon)] + ' ' + itemName(weapon) + '</span>: ' +
            'сейчас +' + currentBonus + '% урона → после заточки +' + nextBonus + '%. При продаже заточка теряется.';
    }

    html += '<div class="shop-offer">' +
        '<span class="shop-offer-icon">⚒️</span>' +
        '<div class="shop-offer-text"><b>Заточка оружия</b><br>' + sharpenText +
            (weapon ? '<div class="shop-sharpen">' +
                '<div class="shop-sharpen-bar"><span style="width:' + percent + '%"></span></div>' +
                '<small>+' + current + ' / +' + s.sharpenMax + '</small></div>' : '') +
        '</div>' +
        '<div class="shop-offer-buy">' +
            '<button type="button" data-action="sharpen"' + (sharpDisabled ? ' disabled' : '') + '>' +
                (sharpenReason || ('Заточить · ' + weapon.sharpenPrice + ' 🪙')) +
            '</button>' +
        '</div></div>';

    buyElement.innerHTML = html;

    buyElement.querySelectorAll('button[data-action]').forEach((button) => {
        button.addEventListener('click', () => {
            if (pending) return;

            const action = button.dataset.action;
            if (action === 'potion-minus') {
                potionCount = Math.max(1, potionCount - 1);
                render();
            }
            else if (action === 'potion-plus') {
                potionCount = Math.min(Math.max(1, maxBuyable()), potionCount + 1);
                render();
            }
            else if (action === 'buy-potion') {
                markPending();
                events.add('shop-buy', {what: 'potion', count: potionCount});
            }
            else if (action === 'sharpen' && weapon) {
                markPending();
                events.add('shop-buy', {what: 'sharpen', id: weapon.id});
            }
        }, false);
    });
}


// Надетое - как слоты на герое в инвентаре: отдельно от сумки, можно нажать и посмотреть свойства
function renderEquipment() {
    const slots = [['weapon', 'Оружие'], ['armor', 'Броня'], ['helmet', 'Шлем'], ['amulet', 'Амулет']];

    let html = '<div class="shop-equipment-title">Надето на герое</div><div class="shop-equipment-slots">';
    slots.forEach(([slot, label]) => {
        const item = (data.items || []).find((it) => it.equipped && it.slot === slot);
        if (!item) {
            html += '<div class="inventory-cell inventory-slot empty"><span class="inventory-slot-label">' + label + '</span></div>';
            return;
        }
        html += '<div class="inventory-cell rarity-' + item.rarity + (item.id === activeId ? ' selected' : '') +
            '" data-id="' + item.id + '" title="' + escape(itemName(item)) + '">' +
            '<span class="inventory-icon">' + ICONS[iconKey(item)] + '</span>' +
            '<span class="inventory-level">' + item.level + '</span>' +
            '</div>';
    });
    html += '</div>';
    equipmentElement.innerHTML = html;

    equipmentElement.querySelectorAll('.inventory-cell[data-id]').forEach((cell) => {
        cell.addEventListener('click', () => selectItem(+cell.dataset.id, true), false);
    });
}


// На телефоне карточка под сеткой: после выбора вещи подкручиваем окно к ней
function revealCard() {
    if (!window.matchMedia || !window.matchMedia('(max-width: 700px)').matches) return;
    sellCard.scrollIntoView({block: 'nearest'});
}


function renderFilters() {
    filtersElement.innerHTML = '<div class="shop-filter-row"><span>Сортировка:</span>' +
        '<select id="shop-sort">' +
            '<option value="price"' + (sortMode === 'price' ? ' selected' : '') + '>по цене</option>' +
            '<option value="level"' + (sortMode === 'level' ? ' selected' : '') + '>по уровню</option>' +
            '<option value="cell"' + (sortMode === 'cell' ? ' selected' : '') + '>по ячейке</option>' +
        '</select></div>';

    const sortSelect = document.getElementById('shop-sort');
    sortSelect && sortSelect.addEventListener('change', () => {
        sortMode = sortSelect.value;
        render();
    }, false);
}


function visibleItems() {
    const list = (data.items || []).filter((item) => !item.equipped);

    return list.sort((a, b) => {
        if (sortMode === 'price') return (b.sellPrice || 0) - (a.sellPrice || 0);
        if (sortMode === 'level') return (b.level || 0) - (a.level || 0) || (b.sellPrice || 0) - (a.sellPrice || 0);
        return (a.cell || 0) - (b.cell || 0);
    });
}


function renderSellGrid() {
    const list = visibleItems();

    if (!list.length) {
        sellElement.innerHTML = '<p class="inventory-hint">В сумке нет вещей для продажи — они падают с мобов.</p>';
        return;
    }

    let html = '<div class="inventory-grid shop-grid">';
    list.forEach((item) => {
        const selected = activeId === item.id,
            title = itemName(item) + ' — ' + item.sellPrice + ' 🪙, двойной клик — продать';

        html += '<div class="inventory-cell rarity-' + item.rarity +
            (selected ? ' selected' : '') +
            '" data-id="' + item.id + '" title="' + escape(title) + '">' +
            '<span class="inventory-icon">' + ICONS[iconKey(item)] + '</span>' +
            '<span class="inventory-level">' + item.level + '</span>' +
            '<span class="shop-price">' + item.sellPrice + '</span>' +
            '</div>';
    });
    html += '</div>';
    sellElement.innerHTML = html;

    sellElement.querySelectorAll('.inventory-cell').forEach((cell) => {
        cell.addEventListener('click', () => selectItem(+cell.dataset.id, true), false);
        cell.addEventListener('dblclick', () => {
            const item = (data.items || []).find((it) => it.id === +cell.dataset.id);
            if (item) sellItem(item);
        }, false);
    });
}


// Выбранная вещь: подсвечиваем ячейку без пересоздания сетки, чтобы работал двойной клик
function selectItem(id, reveal) {
    activeId = id;
    confirm = null;
    [equipmentElement, sellElement].forEach((element) => {
        element.querySelectorAll('.inventory-cell[data-id]').forEach((cell) => {
            cell.classList.toggle('selected', +cell.dataset.id === activeId);
        });
    });
    renderSellCard();
    renderConfirm();
    reveal && revealCard();
}


// Продажа одной вещи: обычная - сразу, заточенная - через подтверждение
function sellItem(item) {
    if (!item || item.equipped || !canShop || pending) return;

    if (item.sharpen) {
        confirm = {ids: [item.id], total: item.sellPrice, sharpened: [item]};
        renderConfirm();
        return;
    }

    activeId = item.id;
    markPending();
    events.add('shop-sell', item.id);
}


function renderSellCard() {
    const item = (data.items || []).find((it) => it.id === activeId);

    if (!item) {
        sellCard.innerHTML = '<p class="inventory-hint">Нажми на вещь, чтобы посмотреть свойства. Двойной клик — продать.</p>';
        return;
    }

    let html = '<h3 style="color:' + RARITY_COLORS[item.rarity] + '">' + ICONS[iconKey(item)] + ' ' + itemName(item) + '</h3>' +
        '<p class="inventory-rarity">' + RARITY_NAMES[item.rarity] + (item.sharpen ? ', при продаже заточка пропадёт' : '') + '</p>' +
        itemDetails(item, data.items, data.heroClass);

    if (item.equipped) {
        html += '<p class="inventory-hint">Вещь надета — сними её во вкладке «Герой», чтобы продать.</p>';
    }
    else {
        const disabled = !canShop || pending;
        html += '<button type="button" data-action="sell-one"' + (disabled ? ' disabled' : '') + '>Продать за ' + item.sellPrice + ' 🪙</button>';
    }

    sellCard.innerHTML = html;

    const sellButton = sellCard.querySelector('button[data-action="sell-one"]');
    sellButton && sellButton.addEventListener('click', () => sellItem(item), false);
}


function renderConfirm() {
    if (!confirm) {
        confirmElement.style.display = 'none';
        confirmElement.innerHTML = '';
        return;
    }

    const count = confirm.ids.length,
        disabled = !canShop || pending,
        warn = confirm.sharpened.length ?
            '<p class="inventory-warning">Заточка сгорит: ' + confirm.sharpened.map((item) => escape(itemName(item))).join(', ') + '</p>' : '';

    confirmElement.style.display = '';
    confirmElement.innerHTML = '<p>Продать ' + (count === 1 ? 'вещь' : count + ' вещи') + ' за <b>' + confirm.total + ' 🪙</b>?</p>' + warn +
        '<div class="shop-confirm-buttons">' +
            '<button type="button" data-action="confirm-sell"' + (disabled ? ' disabled' : '') + '>Продать</button>' +
            '<button type="button" data-action="cancel-sell" class="discard">Отмена</button>' +
        '</div>';

    confirmElement.querySelector('button[data-action="confirm-sell"]').addEventListener('click', () => {
        if (!confirm || pending) return;
        const id = confirm.ids[0];
        confirm = null;
        markPending();
        events.add('shop-sell', id);
    }, false);

    confirmElement.querySelector('button[data-action="cancel-sell"]').addEventListener('click', () => {
        confirm = null;
        render();
    }, false);
}


function markPending() {
    pending = true;
    clearTimeout(pendingTimer);
    pendingTimer = setTimeout(() => {
        pending = false;
        render();
    }, 2500);
    render();
}


function onShopResult(eventName, type, result) {
    if (!result) return;

    pending = false;
    clearTimeout(pendingTimer);

    if (result.ok) {
        let message;
        if (result.action === 'buy-potion') {
            message = 'Куплено: зелье лечения' + (result.count > 1 ? ' ×' + result.count : '') + ' · −' + result.price + ' 🪙';
        }
        else if (result.action === 'sharpen') {
            message = 'Заточено до +' + result.sharpen + ' · −' + result.price + ' 🪙';
        }
        else {
            message = 'Продано · +' + result.price + ' 🪙';
        }
        showToast(message, true);

        if (result.action === 'sell') {
            const sold = new Set(result.ids || []);
            if (activeId != null && sold.has(activeId)) activeId = null;
            confirm = null;
        }
        if (result.action === 'buy-potion') potionCount = 1;
    }
    else {
        showToast(reasonText(result.reason), false);
        if (result.reason === 'items') {
            pruneSelection();
            confirm = null;
        }
    }

    render();
}


function reasonText(reason) {
    switch (reason) {
        case 'away': return 'Торговец далеко — подойди ближе';
        case 'coins': return 'Не хватает монет';
        case 'max': return 'Больше зелий не унести';
        case 'count': return 'Недопустимое количество';
        case 'sharpen': return 'Заточка сейчас недоступна';
        case 'items': return 'Вещи изменились — обнови выбор';
        default: return 'Не получилось — попробуй ещё раз';
    }
}


function showToast(text, ok) {
    if (!toastElement) return;

    toastElement.textContent = text;
    toastElement.className = 'shop-toast show ' + (ok ? 'ok' : 'error');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
        toastElement.className = 'shop-toast ' + (ok ? 'ok' : 'error');
    }, 2800);
}


function escape(text) {
    return String(text).replace(/[&<>"]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
}
