/**
 * Лавка (этап 5б RPG): все цены и правила в одном месте.
 * Покупки и продажа считаются только на сервере (player.js), клиент лишь шлет запрос
 */

// С кем можно поговорить (персонаж в комнате) и что он дает: задания, лавку, возвращение после смерти
const TALKERS = [
    {room: 'start', npc: 'prof', name: 'Яромир', options: ['quests', 'shop']},
    {room: 'forest', npc: 'doc', name: 'Милана', options: ['quests', 'shop']},
    {room: 'glade', npc: 'doc', name: 'Гордей', options: ['quests', 'shop']},
    {room: 'paradise', npc: 'doc', name: 'Ярина', options: ['quests', 'shop']},
    {room: 'pandora', npc: 'doc', name: 'Буряна', options: ['quests', 'shop']},
    {room: 'labirint', npc: 'doc', name: 'Радим', options: ['quests', 'shop']},
    {room: 'maze', npc: 'doc', name: 'Любава', options: ['quests', 'shop']},
    {room: 'desert', npc: 'doc', name: 'Буян', options: ['quests', 'shop']},
    {room: 'tartar', npc: 'doc', name: 'Сновид', options: ['quests', 'shop']},
    {room: 'hell', npc: 'doc', name: 'Огнеслав', options: ['quests', 'shop']},
    {room: 'sea', npc: 'doc', name: 'Всеслав', options: ['quests', 'shop']},
    {room: 'finish', npc: 'mentor', name: 'Доброслав', options: ['return']},
];
const TALK_DISTANCE = 150;
// NPC бродит: начатый разговор обрывается, только когда отошли дальше этого
const TALK_KEEP_DISTANCE = 250;

// Проводник на Гьялларброде: вернуть к кругу предела, где погиб. Новичкам бесплатно
const RETURN_PRICE_PER_LEVEL = 5,
    RETURN_FREE_BELOW = 3;


function returnPrice(level) {
    return level < RETURN_FREE_BELOW ? 0 : level * RETURN_PRICE_PER_LEVEL;
}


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


// Объединение вещей одной редкости в одну следующей (эпические объединять не во что)
const MERGE = {count: 3, price: 1, maxRarity: 1};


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
    if (!item || item.trophy || item.slot !== 'weapon' || (item.sharpen || 0) >= SHARPEN_MAX) return null;
    const next = (item.sharpen || 0) + 1;
    return SHARPEN_BASE_PRICE * next * next;
}


/**
 * Сколько монет дадут за вещь (заточка при продаже теряется)
 * @param item
 */
function sellPrice(item) {
    if (!item || item.trophy) return 0;
    return Math.max(1, Math.round(item.level * SELL_PER_LEVEL * (SELL_RARITY[item.rarity] || 1)));
}


module.exports = {TALKERS, TALK_DISTANCE, TALK_KEEP_DISTANCE, talker, POTION, MERGE, SHARPEN_BONUS, SHARPEN_MAX, sharpenPrice, sellPrice, returnPrice};
