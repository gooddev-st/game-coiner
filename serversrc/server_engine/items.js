/**
 * Вещи героев (этап 5а RPG): генерация, свойства, суммарные бонусы надетого.
 * Вещь - простой объект {id, slot, class, level, rarity, bonuses, sharpen, equipped, cell}:
 * так же хранится в БД (items) и уходит клиенту
 */

const quest_items = require('./quest_items.js');

const SLOTS = ['weapon', 'armor', 'helmet', 'amulet'];

const INVENTORY_SIZE = 12;

// Редкость: сколько случайных бонусов и множитель основного свойства
const RARITIES = [
    {id: 'common', bonuses: 1, main: 1},
    {id: 'rare', bonuses: 2, main: 1},
    {id: 'epic', bonuses: 3, main: 1.5},
];

// Шанс выпадения вещи с моба и редкостей; растут с уровнем моба
const DROP_CHANCE = 0.04,
    DROP_CHANCE_PER_LEVEL = 0.005,
    RARE_CHANCE = 0.2,
    EPIC_CHANCE = 0.04,
    RARITY_CHANCE_PER_LEVEL = 0.005;

// Основное свойство слота: что дает и сколько за уровень вещи
const MAIN = {
    weapon: {stat: 'damage', perLevel: 4},
    armor: {stat: 'armor', perLevel: 1},
    helmet: {stat: 'health', perLevel: 3},
    amulet: null,
};

// Случайные бонусы: величина = (base + perLevel * уровень) * разброс 0,7–1,3
const BONUSES = {
    damage: {base: 2, perLevel: 0.5},    // % урона
    health: {base: 3, perLevel: 0.6},    // % максимального здоровья
    armor: {base: 1, perLevel: 0.3},     // броня (вычитается из урона за тик)
    speed: {base: 5, perLevel: 1},       // px/с
    recharge: {base: 3, perLevel: 0.4},  // % скорости восстановления скиллов
    exp: {base: 3, perLevel: 0.5},       // % опыта за бой
};

// Потолки суммы бонусов надетого
const MAX_RECHARGE = 50,
    MAX_EXP = 50;

// Урон за уровень заточки оружия (цены заточки - в shop.js)
const SHARPEN_BONUS = 5;

// Вид вещи на герое: уровень делится на две ступени (до 10 и с 10)
const APPEARANCE_LEVEL = 10;

// Оружие героя по классу
const CLASS_WEAPON = {warrior: 'sword', mage: 'staff', shooter: 'gun'};


function random(min, max) {
    return min + Math.random() * (max - min);
}


function pick(array) {
    return array[Math.floor(Math.random() * array.length)];
}


/**
 * Падает ли вещь с моба
 * @param mobLevel
 */
function rollDrop(mobLevel, bonus, multiplier) {
    const chance = DROP_CHANCE + DROP_CHANCE_PER_LEVEL * (mobLevel || 1) + (bonus || 0);
    return Math.random() < chance * (multiplier || 1);
}


/**
 * Случайная вещь
 * @param level - уровень (уровень моба, с которого упала)
 * @param heroClass - класс для оружия (кто нанес больше урона)
 * @param minRarity - редкость не ниже (0 обычная, 1 редкая, 2 эпическая), например в сундуке пещеры
 */
function generate(level, heroClass, minRarity) {
    level = Math.max(1, level || 1);

    const slot = pick(SLOTS),
        bonusUp = RARITY_CHANCE_PER_LEVEL * level,
        roll = Math.random();

    let rarity = 0;
    if (roll < EPIC_CHANCE + bonusUp) rarity = 2;
    else if (roll < EPIC_CHANCE + RARE_CHANCE + 2 * bonusUp) rarity = 1;
    return build(slot, level, Math.max(rarity, minRarity || 0), heroClass);
}


/**
 * Объединение вещей: одна вещь следующей редкости с наибольшим уровнем из исходных.
 * Слот - случайный из исходных: чем больше вещей слота, тем он вероятнее
 * @param list - вещи одной редкости (не эпические)
 * @param heroClass
 */
function merge(list, heroClass) {
    return build(pick(list).slot, Math.max(...list.map((item) => item.level)), list[0].rarity + 1, heroClass);
}


/**
 * Стартовое оружие новичка: обычное оружие 1-го уровня класса героя
 * @param heroClass
 */
function starter(heroClass) {
    return Object.assign(build('weapon', 1, 0, heroClass), {bonuses: {damage: 3}});
}


function build(slot, level, rarity, heroClass) {
    // Бонусы - разные, не повторяются
    const bonuses = {},
        names = Object.keys(BONUSES).sort(() => Math.random() - 0.5).slice(0, RARITIES[rarity].bonuses);

    names.forEach((name) => {
        const b = BONUSES[name];
        bonuses[name] = Math.max(1, Math.round((b.base + b.perLevel * level) * random(0.7, 1.3)));
    });

    return {
        id: null,
        slot,
        class: slot === 'weapon' ? (heroClass || 'warrior') : null,
        level,
        rarity,
        bonuses,
        sharpen: 0,
        equipped: false,
        cell: null,
    };
}


/**
 * Все свойства вещи: основное + бонусы, {damage: 12, armor: 3...}
 * @param item
 */
function stats(item) {
    const result = Object.assign({}, item.bonuses),
        main = MAIN[item.slot];

    if (main) {
        const value = Math.round(main.perLevel * item.level * RARITIES[item.rarity].main);
        result[main.stat] = (result[main.stat] || 0) + value;
    }

    // Заточка в лавке (этап 5б): только оружие, +5% урона за уровень
    if (item.slot === 'weapon' && item.sharpen) {
        result.damage = (result.damage || 0) + item.sharpen * SHARPEN_BONUS;
    }

    return result;
}


/**
 * Действует ли вещь на героя: оружие - только своего класса
 */
function fits(item, heroClass) {
    return !item.trophy && (item.slot !== 'weapon' || item.class === heroClass);
}


/**
 * Можно ли отдать вещь спутнику: только амулет или шлем
 */
function companionFits(item) {
    return !!item && !item.trophy && (item.slot === 'amulet' || item.slot === 'helmet');
}


/**
 * Сумма свойств надетых вещей, которые действуют на героя
 * @param items - все вещи героя
 * @param heroClass
 */
function totals(items, heroClass) {
    const result = {damage: 0, health: 0, armor: 0, speed: 0, recharge: 0, exp: 0};

    items.forEach((item) => {
        if (item.trophy || !item.equipped || item.companionEquipped || !fits(item, heroClass)) return;

        const s = stats(item);
        for (const k in s) result[k] = (result[k] || 0) + s[k];
    });

    result.recharge = Math.min(MAX_RECHARGE, result.recharge);
    result.exp = Math.min(MAX_EXP, result.exp);

    return result;
}


/**
 * Для клиента: вещь со свойствами и типом оружия (для иконки)
 */
function info(item) {
    if (item.trophy) {
        const def = quest_items.get(item.trophy) || {};

        return {
            id: item.id,
            slot: 'trophy',
            trophy: item.trophy,
            name: def.name || item.trophy,
            icon: def.icon || 'trophy-gob',
            desc: def.desc || '',
            quantity: Number(item.quantity) || 1,
            stack: def.stack || 20,
            rarity: 'common',
            level: 0,
            stats: {},
            sharpen: 0,
            equipped: false,
            companionEquipped: false,
            cell: item.cell,
        };
    }

    return {
        id: item.id,
        slot: item.slot,
        class: item.class,
        weapon: item.slot === 'weapon' ? CLASS_WEAPON[item.class] : null,
        level: item.level,
        rarity: RARITIES[item.rarity].id,
        stats: stats(item),
        sharpen: item.sharpen || 0,
        equipped: !!item.equipped,
        companionEquipped: !!item.companionEquipped,
        cell: item.cell,
    };
}


/**
 * Вид надетого героя для клиента: только действующие вещи, по слоту - редкость и ступень уровня
 * @param items - все вещи героя
 * @param heroClass
 */
function appearance(items, heroClass) {
    const result = {};

    (items || []).forEach((item) => {
        if (item.trophy || !item.equipped || item.companionEquipped || !fits(item, heroClass)) return;

        const rarity = RARITIES[Number(item.rarity)] || RARITIES[0],
            entry = {
                rarity: rarity.id,
                tier: item.level >= APPEARANCE_LEVEL ? 1 : 0,
            };

        if (item.slot === 'weapon') entry.weapon = CLASS_WEAPON[item.class];
        result[item.slot] = entry;
    });

    return result;
}


module.exports = {SLOTS, INVENTORY_SIZE, SHARPEN_BONUS, rollDrop, generate, starter, merge, stats, fits, companionFits, totals, info, appearance};
