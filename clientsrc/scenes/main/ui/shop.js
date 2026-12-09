import events from "../../../events";
import inventory, {ICONS, RARITY_COLORS, RARITY_NAMES, iconKey, itemName} from './inventory';

/**
 * Лавка (этап 5б): у Профессора в start и Доктора в forest.
 * Кнопка "Лавка" видна, пока сервер говорит, что торговец рядом (canShop).
 * Отошли (герой сам бежит в бой) - окно остается, но покупать нельзя, пока не вернешься.
 * Все цены и проверки - на сервере: клиент показывает присланное и шлет запросы
 */
export default {start, stop, update};

const panel = document.getElementById('shop-panel'),
    content = document.getElementById('shop-content'),
    coinsElement = document.getElementById('shop-coins'),
    tabs = panel ? panel.querySelectorAll('.shop-tabs button') : [],
    closeButton = document.getElementById('shop_close'),
    openButton = document.getElementById('shop_button');

let started = false,
    canShop = false,
    coins = 0,
    potions = 0,
    data = {items: [], shop: null, heroClass: null},
    tab = 'buy',
    selectedId = null,
    confirmSell = false;


openButton && openButton.addEventListener('click', (e) => {
    e.stopPropagation();
    isOpen() ? hide() : show();
}, false);

closeButton && closeButton.addEventListener('click', hide, false);

tabs.forEach((button) => button.addEventListener('click', () => {
    tab = button.dataset.tab;
    selectedId = null;
    confirmSell = false;
    render();
}, false));

inventory.subscribe((type, value) => {
    if (type === 'update') {
        data = value;
        if (selectedId && !data.items.some((item) => item.id === selectedId)) selectedId = null;
        render();
    }
});

// Открыли инвентарь - лавку закрываем, окна на одном месте
inventory.setOnShow(() => hide());


function start() {
    if (started || !panel) return;
    started = true;
    document.addEventListener('keydown', onKeydown, false);
}


function stop() {
    if (!started) return;
    started = false;
    document.removeEventListener('keydown', onKeydown, false);
    canShop = false;
    data = {items: [], shop: null, heroClass: null};
    hide();
    openButton && (openButton.style.display = 'none');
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
    if ('canShop' in info && info.canShop !== canShop) {
        canShop = info.canShop;
        openButton && (openButton.style.display = canShop ? '' : 'none');
    }

    // Данные героя приходят каждый тик: перерисовка пересоздала бы кнопки и съела бы клик
    if (before !== coins + '|' + potions + '|' + canShop) render();
}


function onKeydown(e) {
    if (e.code === 'Escape' && isOpen()) hide();
}


function isOpen() {
    return panel && panel.style.display !== 'none';
}


function show() {
    if (!panel) return;
    inventory.hide();
    panel.style.display = 'block';
    render();
}


function hide() {
    if (!panel) return;
    panel.style.display = 'none';
    confirmSell = false;
    selectedId = null;
}


function render() {
    if (!isOpen()) return;

    coinsElement.textContent = '🪙 ' + coins;
    tabs.forEach((button) => button.classList.toggle('active', button.dataset.tab === tab));

    if (!data.shop) {
        content.innerHTML = '<p class="inventory-hint">Загрузка…</p>';
        return;
    }

    tab === 'sell' ? renderSell() : renderBuy();

    if (!canShop) {
        content.insertAdjacentHTML('afterbegin', '<p class="inventory-warning shop-away">Торговец далеко — подойди к Профессору или Доктору.</p>');
        content.querySelectorAll('button').forEach((button) => button.disabled = true);
    }
}


function offer(icon, title, text, action, price, enabled) {
    return '<div class="shop-offer">' +
        '<span class="shop-offer-icon">' + icon + '</span>' +
        '<div class="shop-offer-text"><b>' + title + '</b><br>' + text + '</div>' +
        '<button type="button" data-action="' + action + '"' + (enabled ? '' : ' disabled') + '>' +
        (price != null ? price + ' 🪙' : '—') + '</button></div>';
}


function renderBuy() {
    const s = data.shop,
        weapon = data.items.find((item) => item.equipped && item.slot === 'weapon');

    // Зелье
    let potionText = '+' + s.potionHeal + '% здоровья сразу, не чаще раза в ' + Math.round(s.potionCooldown / 1000) + ' с. ' +
        'С собой: <b>' + potions + ' из ' + s.potionMax + '</b>. Пить — кнопка 🧪 у умений' +
        (document.documentElement.classList.contains('touch') ? '' : ' или клавиша Q') + '.';
    const potionOk = potions < s.potionMax && coins >= s.potionPrice;
    if (potions >= s.potionMax) potionText += ' <span class="inventory-warning">Больше не унести.</span>';

    // Заточка надетого оружия
    let sharpenText, sharpenOk = false;
    if (!weapon) {
        sharpenText = 'Надень оружие — заточка прибавит +' + s.sharpenBonus + '% урона за уровень.';
    }
    else if (weapon.sharpenPrice == null) {
        sharpenText = '<span style="color:' + RARITY_COLORS[weapon.rarity] + '">' + itemName(weapon) + '</span> заточено до предела (+' + s.sharpenMax + ').';
    }
    else {
        sharpenText = '<span style="color:' + RARITY_COLORS[weapon.rarity] + '">' + ICONS[iconKey(weapon)] + ' ' + itemName(weapon) + '</span>: ' +
            '+' + s.sharpenBonus + '% урона, до +' + s.sharpenMax + '. При продаже заточка теряется.';
        sharpenOk = coins >= weapon.sharpenPrice;
    }

    content.innerHTML =
        offer('🧪', 'Зелье лечения', potionText, 'potion', s.potionPrice, potionOk) +
        offer('⚒️', 'Заточка оружия', sharpenText, 'sharpen', weapon ? weapon.sharpenPrice : null, sharpenOk);

    content.querySelectorAll('button[data-action]').forEach((button) => {
        button.addEventListener('click', () => {
            if (button.dataset.action === 'potion') events.add('shop-buy', {what: 'potion'});
            else if (weapon) events.add('shop-buy', {what: 'sharpen', id: weapon.id});
        }, false);
    });
}


function renderSell() {
    const forSale = data.items.filter((item) => !item.equipped).sort((a, b) => a.cell - b.cell);

    if (!forSale.length) {
        content.innerHTML = '<p class="inventory-hint">Продавать нечего. Надетые вещи не продаются — сначала сними их в окне «Вещи».</p>';
        return;
    }

    const selected = forSale.find((item) => item.id === selectedId);

    let html = '<div class="inventory-grid shop-grid">';
    forSale.forEach((item) => {
        html += '<div class="inventory-cell rarity-' + item.rarity + (item.id === selectedId ? ' selected' : '') + '" data-id="' + item.id + '" title="' + itemName(item) + '">' +
            '<span class="inventory-icon">' + ICONS[iconKey(item)] + '</span>' +
            '<span class="inventory-level">' + item.level + '</span>' +
            '<span class="shop-price">' + item.sellPrice + '</span></div>';
    });
    html += '</div>';

    if (selected) {
        html += '<div class="shop-sell-card">' +
            '<h3 style="color:' + RARITY_COLORS[selected.rarity] + '">' + ICONS[iconKey(selected)] + ' ' + itemName(selected) + '</h3>' +
            '<p class="inventory-rarity">' + RARITY_NAMES[selected.rarity] + (selected.sharpen ? ', заточка пропадет' : '') + '</p>' +
            '<button type="button" data-action="sell">' + (confirmSell ? 'Точно продать за ' : 'Продать за ') + selected.sellPrice + ' 🪙</button></div>';
    }
    else {
        html += '<p class="inventory-hint">Нажми на вещь, чтобы продать. Цена — в углу ячейки.</p>';
    }

    content.innerHTML = html;

    content.querySelectorAll('.inventory-cell').forEach((cell) => {
        cell.addEventListener('click', () => {
            const id = +cell.dataset.id;
            selectedId = selectedId === id ? null : id;
            confirmSell = false;
            render();
        }, false);
    });

    const sellButton = content.querySelector('button[data-action="sell"]');
    sellButton && sellButton.addEventListener('click', () => {
        // Без диалога браузера: второе нажатие подтверждает
        if (!confirmSell) {
            confirmSell = true;
            render();
            return;
        }
        confirmSell = false;
        events.add('shop-sell', selected.id);
        selectedId = null;
    }, false);
}
