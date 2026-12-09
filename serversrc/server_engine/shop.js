/**
 * Лавка (этап 5б RPG): все цены и правила в одном месте.
 * Покупки и продажа считаются только на сервере (player.js), клиент лишь шлет запрос
 */

// Где лавка: торговец (население комнаты) и как близко к нему подойти
const VENDORS = [
    {room: 'start', npc: 'prof'},
    {room: 'forest', npc: 'doc'},
];
const VENDOR_DISTANCE = 150;
// Торговец бродит: открытая лавка закрывается, только когда отошли дальше этого
const VENDOR_KEEP_DISTANCE = 250;

// Зелье лечения
const POTION = {
    price: 20,
    heal: 0.4,         // доля максимального здоровья
    max: 5,            // сколько можно носить
    cooldown: 10000,   // мс между зельями
};

// Заточка оружия: +5% урона за уровень, до +10, цена 50 × (заточка+1)²
const SHARPEN_BONUS = require('./items.js').SHARPEN_BONUS,
    SHARPEN_MAX = 10,
    SHARPEN_BASE_PRICE = 50;

// Продажа: уровень × 3 × множитель редкости (обычная / редкая / эпическая)
const SELL_PER_LEVEL = 3,
    SELL_RARITY = [1, 3, 8];


/**
 * Цена следующего уровня заточки или null, если точить нельзя
 * @param item
 */
function sharpenPrice(item) {
    if (!item || item.slot !== 'weapon' || (item.sharpen || 0) >= SHARPEN_MAX) return null;
    const next = (item.sharpen || 0) + 1;
    return SHARPEN_BASE_PRICE * next * next;
}


/**
 * Сколько монет дадут за вещь (заточка при продаже теряется)
 * @param item
 */
function sellPrice(item) {
    return Math.max(1, Math.round(item.level * SELL_PER_LEVEL * (SELL_RARITY[item.rarity] || 1)));
}


module.exports = {VENDORS, VENDOR_DISTANCE, VENDOR_KEEP_DISTANCE, POTION, SHARPEN_BONUS, SHARPEN_MAX, sharpenPrice, sellPrice};
