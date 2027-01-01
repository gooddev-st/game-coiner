import events from "../../../events";
import {register, opened, back} from "./modal";
import merge from './merge';
import inventory, {RARITY_COLORS, RARITY_NAMES, iconHtml, itemName, itemDetails} from './inventory';
import {drawPreview} from './preview';

/**
 * Лавка (вариант B): товары и инвентарь в одном окне.
 * Слева - покупка зелий и заточка, справа - герой с надетым и сумка: двойной клик надевает и снимает, продажа только кнопкой.
 * Все цены и проверки - на сервере, клиент только показывает присланное и шлет запросы
 */
export default {start, stop, update, open: show, getState, setState, openMerge};

const panel = document.getElementById('shop-panel'),
    buyElement = document.getElementById('shop-buy'),
    sellElement = document.getElementById('shop-sell'),
    slotsElements = {left: document.getElementById('shop-slots-left'), right: document.getElementById('shop-slots-right')},
    portrait = document.getElementById('shop-portrait'),
    detailElement = document.getElementById('shop-detail'),
    filtersElement = document.getElementById('shop-filters'),
    sellCard = document.getElementById('shop-sell-card'),
    confirmElement = document.getElementById('shop-confirm'),
    coinsElement = document.getElementById('shop-coins'),
    statusElement = document.getElementById('shop-status'),
    awayElement = document.getElementById('shop-away'),
    toastElement = document.getElementById('shop-toast'),
    companionElement = document.getElementById('shop-companion-content'),
    tabs = panel ? panel.querySelectorAll('.shop-mobile-tabs button') : [],
    closeButton = document.getElementById('shop_close'),
    closeX = document.getElementById('shop_close_x'),
    backButton = document.getElementById('shop_back');

const SLOTS = {left: [['helmet', 'Шлем'], ['armor', 'Броня']], right: [['weapon', 'Оружие'], ['amulet', 'Амулет']]};

// Пауза перед следующей продажей: привычный двойной клик по кнопке не должен продать две вещи
const SELL_PAUSE = 400;

let started = false,
    heroUnit = null,
    // Что выбрать после продажи
    nextId = null,
    sellAfter = 0,
    canShop = false,
    coins = 0,
    potions = 0,
    data = {items: [], shop: null, heroClass: null, companion: null},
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

companionElement && companionElement.addEventListener('click', (e) => {
    const button = e.target.closest('button[data-companion-action]');
    if (!button || button.disabled || pending) return;

    markPending();
    if (button.dataset.companionAction === 'hire') events.add('companion-hire', {kind: button.dataset.kind});
    else events.add('companion-dismiss', {});
}, false);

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
    data = {items: [], shop: null, heroClass: null, companion: null};
    resetSelection();
    hide();
    merge.stop();
}


/**
 * Данные героя: монеты, зелья, рядом ли торговец
 * @param info
 * @param unit - герой, для портрета
 */
function update(info, unit) {
    if (!panel) return;
    heroUnit = unit;
    drawPortrait();
    merge.update(info);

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
    nextId = null;
    potionCount = 1;
}


function pruneSelection() {
    const items = data.items || [],
        sellable = new Set(items.filter((item) => !item.trophy && !item.equipped && !item.companionEquipped).map((item) => item.id));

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
    panel.classList.toggle('mobile-sell', mobileTab === 'sell');
    panel.classList.toggle('mobile-companion', mobileTab === 'companion');
    tabs.forEach((button) => button.classList.toggle('active', button.dataset.mobileTab === mobileTab));

    if (!data.shop) {
        buyElement.innerHTML = '<p class="inventory-hint">Загрузка…</p>';
        sellElement.innerHTML = '';
        for (const side in slotsElements) slotsElements[side].innerHTML = '';
        filtersElement.innerHTML = '';
        sellCard.innerHTML = '';
        confirmElement.style.display = 'none';
        renderCompanion();
        return;
    }

    renderBuy();
    renderEquipment();
    renderFilters();
    renderSellGrid();
    renderSellCard();
    renderConfirm();
    renderCompanion();
}


function renderCompanion() {
    if (!companionElement) return;

    const c = data.companion;
    if (!c) {
        companionElement.innerHTML = '<p class="inventory-hint">Загрузка…</p>';
        return;
    }

    const MODE_NAMES = {near: 'Рядом', guard: 'Охраняй', passive: 'Не трогай'};
    let html = '';
    if (c.current) html += '<p class="companion-current">Сейчас с тобой: <b>' + escape(c.currentName) + '</b>' +
        (c.bond != null ? ' · верность ' + c.bond + '/' + (c.maxBond || 10) : '') +
        ' · приказ «' + escape(MODE_NAMES[c.mode] || MODE_NAMES.near) + '»</p>' +
        '<p class="companion-current-note">Наём другого заменит <b>' + escape(c.currentName) +
        '</b>: прежний спутник уйдёт, верность сбросится.</p>';
    if (!c.canHire) html += '<p class="inventory-hint">Спутник станет доступен с ' + c.minLevel + ' уровня.</p>';

    html += '<div class="companion-cards">' + c.kinds.map((kind) => {
        const isCurrent = c.current === kind.kind,
            free = c.free && !isCurrent,
            notEnough = !isCurrent && !free && coins < c.price,
            action = isCurrent ? 'dismiss' : 'hire';

        let reason = '';
        if (!c.canHire) reason = 'С ' + c.minLevel + ' уровня';
        else if (!canShop) reason = 'Торговец далеко';
        else if (pending) reason = '…';
        else if (notEnough) reason = 'Не хватает ' + (c.price - coins) + ' 🪙';

        const replacing = !isCurrent && !!c.current,
            disabled = !c.canHire || !canShop || pending || notEnough,
            label = isCurrent ? 'Отпустить' :
                (free ? 'Нанять бесплатно' : (replacing ? 'Заменить · ' : 'Нанять · ') + c.price + ' 🪙');

        return '<div class="companion-card' + (isCurrent ? ' current' : '') + '">' +
            '<canvas width="64" height="64" data-companion="' + escape(kind.character_id) + '"></canvas>' +
            '<div class="companion-info"><b>' + escape(kind.name) + '</b>' +
                '<small>' + escape(kind.role) + '</small>' +
                '<span>' + escape(kind.description) + '</span>' +
                (isCurrent ? '<small>Ваш спутник</small>' : '') +
                (replacing ? '<small class="companion-replace">Заменит ' + escape(c.currentName) + ', верность сбросится</small>' : '') +
                (!isCurrent && c.advice === kind.kind ? '<small class="companion-advice">👍 Подходит твоему классу</small>' : '') +
            '</div>' +
            '<button type="button" data-companion-action="' + action + '" data-kind="' + escape(kind.kind) + '"' +
                (disabled ? ' disabled' : '') + '>' + escape(reason || label) + '</button>' +
        '</div>';
    }).join('') + '</div>';

    companionElement.innerHTML = html;
    companionElement.querySelectorAll('canvas[data-companion]').forEach((canvas) => {
        drawPreview(canvas, canvas.dataset.companion, render);
    });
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
        (document.documentElement.classList.contains('touch') ? ' Пить — кнопка зелья у умений.' : ' Пить — клавиша Q или кнопка зелья у умений.');
    if (space <= 0) potionText += ' <span class="inventory-warning">Больше не унести.</span>';

    let html = '<div class="shop-offer">' +
        '<span class="shop-offer-icon"><img class="item-icon-md" src="i/items/potion-heal.png" alt=""></span>' +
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
        sharpenText = '<span style="color:' + RARITY_COLORS[weapon.rarity] + '">' + iconHtml(weapon, 'item-icon-inline') + ' ' + itemName(weapon) + '</span> заточено до предела (+' + s.sharpenMax + '), урон +' + currentBonus + '%.';
    }
    else {
        sharpenText = '<span style="color:' + RARITY_COLORS[weapon.rarity] + '">' + iconHtml(weapon, 'item-icon-inline') + ' ' + itemName(weapon) + '</span>: ' +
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

    // Карточка объединения - первой в списке
    const groups = merge.progress(),
        best = groups.slice().sort((a, b) => b.have / b.need - a.have / a.need)[0],
        canMerge = !!best && best.have >= best.need,
        left = best ? Math.max(1, best.need - best.have) : 0,
        have = groups.filter((row) => row.have > 0),
        mergeNote = canMerge ? '' :
            '<div class="merge-shop-progress">' + (have.length ?
                'Есть: ' + have.map((row) => '<span style="color:' + RARITY_COLORS[row.rarity] + '">' + RARITY_NAMES[row.rarity] + ' ' + row.have + ' из ' + row.need + '</span>').join(' · ') +
                    '. Нужно ещё ' + left + ' ' + (left === 1 ? 'вещь' : 'вещи') + '.' :
                'Пока нечего объединять: нужны ' + s.mergeCount + ' вещи одной редкости — обычные или редкие.') + '</div>',
        mergeButton = canMerge ?
            '<button type="button" data-action="merge-open">Выбрать вещи</button>' :
            '<button type="button" disabled>' + (have.length ? 'Ещё ' + left + ' ' + (left === 1 ? 'вещь' : 'вещи') : 'Нет вещей') + '</button>';

    html = '<div class="shop-offer' + (merge.ready() ? ' feature-hint' : '') + '">' +
        '<span class="shop-offer-icon">✨</span>' +
        '<div class="shop-offer-text"><b>Объединение вещей</b><br>' + s.mergeCount + ' вещи одной редкости → одна вещь следующей.' + mergeNote + '</div>' +
        '<div class="shop-offer-buy">' + mergeButton + '</div></div>' + html;

    buyElement.innerHTML = html;

    buyElement.querySelectorAll('button[data-action]').forEach((button) => {
        button.addEventListener('click', () => {
            if (pending) return;

            const action = button.dataset.action;
            if (action === 'merge-open') {
                openMerge();
                return;
            }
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


function drawPortrait() {
    if (!isOpen() || !portrait || !heroUnit || !heroUnit.drawCharacter) return;
    const context = portrait.getContext('2d');
    context.clearRect(0, 0, portrait.width, portrait.height);
    heroUnit.drawCharacter(context, 20, 0);
}


function fits(item) {
    return item.slot !== 'weapon' || item.class === data.heroClass;
}


function findItem(id) {
    return (data.items || []).find((it) => it.id === id);
}


// Надеть и снять можно и вдали от торговца
function toggleEquip(item) {
    if (!item || pending) return;

    confirm = null;
    if (item.companionEquipped) events.add('item-companion-unequip', item.id);
    else if (item.equipped) events.add('item-unequip', item.id);
    else if (fits(item)) events.add('item-equip', item.id);
}


function bindCells(element) {
    element.querySelectorAll('.inventory-cell[data-id]').forEach((cell) => {
        cell.addEventListener('click', () => selectItem(+cell.dataset.id), false);
        cell.addEventListener('dblclick', () => toggleEquip(findItem(+cell.dataset.id)), false);
    });
}


function cellHtml(item, extra) {
    return '<div class="inventory-cell rarity-' + item.rarity + (fits(item) ? '' : ' unfit') + (item.id === activeId ? ' selected' : '') +

        (extra.slot ? ' inventory-slot' : '') + '" data-id="' + item.id + '" title="' + escape(extra.title) + '">' +
        '<span class="inventory-icon">' + iconHtml(item) + '</span>' +
        '<span class="inventory-level">' + item.level + '</span>' +
        (extra.price ? '<span class="shop-price">' + item.sellPrice + '</span>' : '') +
        '</div>';
}


// Надетое - слоты по бокам героя, как в инвентаре
function renderEquipment() {
    for (const side in SLOTS) {
        slotsElements[side].innerHTML = SLOTS[side].map(([slot, label]) => {
            const item = (data.items || []).find((it) => it.equipped && it.slot === slot);
            return item ? cellHtml(item, {slot: true, title: itemName(item) + ' — двойной клик — снять'}) :
                '<div class="inventory-cell inventory-slot empty"><span class="inventory-slot-label">' + label + '</span></div>';
        }).join('');
        bindCells(slotsElements[side]);
    }
    drawPortrait();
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


/**
 * @param state - отмеченное в прошлый раз
 */
function openMerge(state) {
    hide();
    merge.open(show);
    state && merge.setState(state);
}


function getState() {
    return isOpen() ? {mobileTab, sortMode, activeId, potionCount, confirmId: confirm ? confirm.ids[0] : null} : null;
}


function setState(state) {
    mobileTab = state.mobileTab;
    sortMode = state.sortMode;
    potionCount = state.potionCount;
    activeId = findItem(state.activeId) ? state.activeId : null;

    const item = findItem(state.confirmId);
    confirm = item && !item.trophy && !item.equipped && !item.companionEquipped ? {ids: [item.id], total: item.sellPrice, item} : null;

    clampPotionCount();
    render();
}


function visibleItems() {
    const list = (data.items || []).filter((item) => !item.trophy && !item.equipped && !item.companionEquipped);

    return list.sort((a, b) => {
        if (sortMode === 'price') return (b.sellPrice || 0) - (a.sellPrice || 0);
        if (sortMode === 'level') return (b.level || 0) - (a.level || 0) || (b.sellPrice || 0) - (a.sellPrice || 0);
        return (a.cell || 0) - (b.cell || 0);
    });
}


function renderSellGrid() {
    const list = visibleItems();

    if (!list.length) {
        sellElement.innerHTML = '<p class="inventory-hint">Сумка пуста — вещи падают с мобов.</p>';
        return;
    }

    sellElement.innerHTML = '<div class="inventory-grid shop-grid">' + list.map((item) =>
        cellHtml(item, {price: true, title: itemName(item) + ' — ' + item.sellPrice + ' 🪙' + (fits(item) ? ', двойной клик — надеть' : '')})).join('') + '</div>';
    bindCells(sellElement);
}


// Выбранная вещь: подсвечиваем ячейку без пересоздания сетки, чтобы работал двойной клик
function selectItem(id) {
    activeId = id;
    confirm = null;
    panel.querySelectorAll('.shop-items .inventory-cell[data-id]').forEach((cell) => {
        cell.classList.toggle('selected', +cell.dataset.id === activeId);
    });
    renderSellCard();
    renderConfirm();
}


// Продажа одной вещи: заточенная и эпическая - через подтверждение
function sellItem(item) {
    if (!item || item.trophy || item.equipped || item.companionEquipped || !canShop || pending || Date.now() < sellAfter) return;

    if (item.sharpen || item.rarity === 'epic') {
        confirm = {ids: [item.id], total: item.sellPrice, item};
        renderConfirm();
        return;
    }

    sendSell(item.id);
}


function sendSell(id) {
    const list = visibleItems(),
        index = list.findIndex((it) => it.id === id),
        next = list[index + 1] || list[index - 1];

    activeId = id;
    nextId = next ? next.id : null;
    markPending();
    events.add('shop-sell', id);
}


// Кнопки вверху карточки, чтобы не прыгали от вещи к вещи
function renderSellCard() {
    const item = findItem(activeId),
        touch = document.documentElement.classList.contains('touch');

    detailElement.classList.toggle('empty', !item);

    if (!item) {
        sellCard.innerHTML = '<p class="inventory-hint">Нажми на вещь, чтобы посмотреть.' + (touch ? '' : ' Двойной клик — надеть или снять.') + '</p>';
        return;
    }

    let actions;
    if (item.trophy) {
        actions = '<button type="button" class="shop-sell-button" data-action="sell-one" disabled>Трофей не продаётся</button>';
    }
    else if (item.companionEquipped) {
        actions = '<button type="button" data-action="toggle">Снять</button>';
    }
    else {
        actions = '<button type="button" data-action="toggle"' + (item.equipped ? '' : fits(item) ? '' : ' disabled') + '>' +
            (item.equipped ? 'Снять' : 'Надеть') + '</button>' +
            '<button type="button" class="shop-sell-button" data-action="sell-one"' + (!canShop || pending ? ' disabled' : '') + '>Продать за ' + item.sellPrice + ' 🪙</button>';
    }

    sellCard.innerHTML = '<h3 style="color:' + RARITY_COLORS[item.rarity] + '">' + iconHtml(item, 'item-icon-inline') + ' ' + itemName(item) + '</h3>' +
        '<p class="inventory-rarity">' + RARITY_NAMES[item.rarity] + (item.sharpen ? ', при продаже заточка пропадёт' : '') + '</p>' +
        '<div class="shop-actions">' + actions + '</div>' +
        itemDetails(item, data.items, data.heroClass) +
        (item.equipped || item.companionEquipped ? '<p class="inventory-hint">Чтобы продать, сначала сними.</p>' : '');

    const toggleButton = sellCard.querySelector('button[data-action="toggle"]');
    toggleButton && toggleButton.addEventListener('click', () => toggleEquip(item), false);
    const sellButton = sellCard.querySelector('button[data-action="sell-one"]');
    sellButton && sellButton.addEventListener('click', () => sellItem(item), false);
}


function renderConfirm() {
    if (!confirm) {
        confirmElement.style.display = 'none';
        confirmElement.innerHTML = '';
        return;
    }

    const item = confirm.item,
        disabled = !canShop || pending,
        warn = '<p class="inventory-warning">' + [item.rarity === 'epic' ? 'Эпическая вещь.' : '', item.sharpen ? 'Заточка сгорит.' : ''].join(' ') + '</p>';

    confirmElement.style.display = '';
    confirmElement.innerHTML = '<p>Точно продать ' + escape(itemName(item)) + ' за <b>' + confirm.total + ' 🪙</b>?</p>' + warn +
        '<div class="shop-confirm-buttons">' +
            '<button type="button" data-action="confirm-sell"' + (disabled ? ' disabled' : '') + '>Продать</button>' +
            '<button type="button" data-action="cancel-sell" class="discard">Отмена</button>' +
        '</div>';

    confirmElement.querySelector('button[data-action="confirm-sell"]').addEventListener('click', () => {
        if (!confirm || pending) return;
        const id = confirm.ids[0];
        confirm = null;
        sendSell(id);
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

    if (result.action === 'merge') {
        merge.result(result);
        return;
    }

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
        else if (result.action === 'companion-hire') {
            message = result.replaced
                ? 'Спутник заменён: ' + result.replaced + ' → ' + (result.name || '') + (result.price ? ' · −' + result.price + ' 🪙' : '')
                : 'Нанят спутник: ' + (result.name || '') + (result.price ? ' · −' + result.price + ' 🪙' : ' · бесплатно');
        }
        else if (result.action === 'companion-dismiss') {
            message = 'Спутник отпущен';
        }
        else {
            message = 'Продано · +' + result.price + ' 🪙';
        }
        showToast(message, true);

        if (result.action === 'sell') {
            activeId = nextId;
            confirm = null;
            sellAfter = Date.now() + SELL_PAUSE;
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
        case 'level': return 'Спутник доступен с 5 уровня';
        case 'kind': return 'Неизвестный вид спутника';
        case 'same': return 'Этот спутник уже с тобой';
        case 'none': return 'Спутника нет';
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
