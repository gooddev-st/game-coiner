/**
 * Трофеи с мобов и предметы заданий: стекаются в ячейках сумки, сдаются по заданиям «собери».
 * У каждого вида свой шанс выпадения с семьи мобов (и отдельно с командира), своя иконка и размер стопки.
 */
const ITEMS = {
    gob_ear: {
        id: 'gob_ear',
        name: 'Ухо гоблина',
        object: 'ухо гоблина',
        collect: 'ушей гоблинов',
        desc: 'Отрубленное ухо гоблина. Квестодатели Срединья охотно берут их в зачёт.',
        icon: 'trophy-gob-ear',
        stack: 20,
        rarity: 0,
        common: true,
        drops: [{family: 'gob', chance: 1}],
    },
    skeleton_bone: {
        id: 'skeleton_bone',
        name: 'Кость скелета',
        object: 'кость скелета',
        collect: 'костей скелетов',
        desc: 'Старая кость из кургана. Ещё крепкая, хотя и пролежала в земле не один век.',
        icon: 'trophy-skeleton-bone',
        stack: 20,
        rarity: 0,
        common: true,
        drops: [{family: 'skeleton', chance: 1, commander: false}],
    },
    skeleton_commander_skull: {
        id: 'skeleton_commander_skull',
        name: 'Череп командира скелетов',
        object: 'череп командира скелетов',
        collect: 'черепов командиров скелетов',
        desc: 'Череп вожака из старого кургана. На нём всё ещё держится рогатый шлем.',
        icon: 'trophy-skeleton-skull',
        stack: 5,
        rarity: 1,
        common: false,
        drops: [{family: 'skeleton', chance: 1, commander: true}],
    },
};


function get(id) {
    return ITEMS[id] || null;
}


function all() {
    return Object.values(ITEMS);
}


// Подходит ли правило выпадения этому мобу
function matchDrop(rule, npc) {
    if (!npc || rule.family !== npc.family) return false;
    if (rule.commander === true) return !!npc.variant;
    if (rule.commander === false) return !npc.variant;
    return true;
}


/**
 * Что выпало с моба: список id трофеев (шанс проверяется случайно)
 * @param npc
 */
function rollDrops(npc) {
    if (!npc || npc.level == null) return [];

    const result = [];
    all().forEach((def) => {
        const hit = def.drops.some((rule) => matchDrop(rule, npc) && Math.random() < (rule.chance == null ? 1 : rule.chance));
        if (hit) result.push(def.id);
    });
    return result;
}


// Обычный (не командирский) трофей семьи для повторяемых заданий «собери»
function commonForFamily(family) {
    return all().find((def) => def.common && def.drops.some((rule) => rule.family === family && rule.commander !== true)) || null;
}


// Новая стопка-предмет для сумки (id появится после записи в БД)
function newItem(id, quantity) {
    const def = get(id);
    if (!def) return null;

    return {
        id: null,
        slot: 'trophy',
        trophy: id,
        quantity: Math.max(1, quantity || 1),
        level: 1,
        rarity: def.rarity || 0,
        bonuses: {},
        sharpen: 0,
        equipped: false,
        companionEquipped: false,
        cell: null,
    };
}


// Сколько таких трофеев в сумке героя
function count(player, id) {
    return (player.items || []).reduce((sum, item) => item.trophy === id ? sum + (Number(item.quantity) || 1) : sum, 0);
}


module.exports = {ITEMS, get, all, rollDrops, commonForFamily, newItem, count};
