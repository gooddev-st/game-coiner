/**
 * Лавка (этап 5б RPG): все цены и правила в одном месте.
 * Покупки и продажа считаются только на сервере (player.js), клиент лишь шлет запрос
 */

// С кем можно поговорить (персонаж в комнате) и что он дает: лавку, смену класса
const TALKERS = [
    {room: 'start', npc: 'prof', name: 'Профессор', options: ['quests', 'shop', 'class']},
    {room: 'forest', npc: 'doc', name: 'Доктор', options: ['quests', 'shop']},
    {room: 'glade', npc: 'doc', name: 'Доктор', options: ['quests']},
    {room: 'labirint', npc: 'doc', name: 'Доктор', options: ['quests']},
    {room: 'maze', npc: 'doc', name: 'Доктор', options: ['quests']},
    {room: 'desert', npc: 'doc', name: 'Доктор', options: ['quests']},
    {room: 'hell', npc: 'doc', name: 'Доктор', options: ['quests']},
    {room: 'paradise', npc: 'doc', name: 'Доктор', options: ['quests']},
    {room: 'pandora', npc: 'doc', name: 'Доктор', options: ['quests']},
    {room: 'tartar', npc: 'doc', name: 'Доктор', options: ['quests']},
    {room: 'sea', npc: 'doc', name: 'Доктор', options: ['quests']},
    {room: 'finish', npc: 'mentor', name: 'Наставник', options: ['class']},
];
const TALK_DISTANCE = 150;
// NPC бродит: начатый разговор обрывается, только когда отошли дальше этого
const TALK_KEEP_DISTANCE = 250;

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
 * С кем говорить: запись TALKERS или undefined
 */
function talker(room_id, character_id) {
    return TALKERS.find((t) => t.room === room_id && t.npc === character_id);
}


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


module.exports = {TALKERS, TALK_DISTANCE, TALK_KEEP_DISTANCE, talker, POTION, SHARPEN_BONUS, SHARPEN_MAX, sharpenPrice, sellPrice};
