/**
 * Ценности героя: ключи, осколки и будущие подобные предметы.
 * Вкладка «Ключи и осколки» получает готовый список из реестра:
 * ключ кладбища и осколки пока читаются из существующих таблиц (avatar_zone, avatar_seal),
 * новые ценности хранятся в avatar_treasure (player.treasures) и добавляются через add().
 */
const db = require('./db.js');
const events = require('./events.js');
const log = require('./log.js');

const ROOM_NAMES = {
    start: 'Срединье', forest: 'Ванолесье', glade: 'Свартгорье', paradise: 'Альвозерье', pandora: 'Иотунград', labirint: 'Ниддавелье',
    maze: 'Нифелье', desert: 'Гиннунга', tartar: 'Хельград', hell: 'Муспель', sea: 'Асград', finish: 'Гьялларброд',
};

// Порядок комнат для осколков - как пределы идут по цепочке
const ROOM_ORDER = ['start', 'forest', 'glade', 'paradise', 'pandora', 'labirint', 'maze', 'desert', 'tartar', 'hell', 'sea', 'finish'];

const CATEGORIES = [
    {id: 'key', name: 'Ключи'},
    {id: 'shard', name: 'Осколки'},
    {id: 'other', name: 'Прочее'},
];

// Реестр ценностей: id -> описание и максимум (max)
const ITEMS = {
    cemetery_key: {
        category: 'key',
        icon: '🗝',
        name: 'Ключ от Старого кладбища',
        subtitle: 'Ванолесье',
        description: 'Открывает проход в Старое кладбище в Ванолесье. Выпадает со скелетов Ванолесья.',
        max: 1,
    },
    labirint_key: {
        category: 'key',
        icon: '🗝',
        name: 'Ключ Ниддавелья',
        subtitle: 'Ниддавелье',
        description: 'Находят в пещере Ниддавелья (2–3 за прохождение). Открывает сундуки в тупиках Ниддавелья.',
        max: null,
    },
};


function load(player, rows) {
    player.treasures = Object.assign({}, rows || {});
}


function item(entry) {
    return Object.assign({max: null}, entry);
}


function info(player) {
    const list = [];

    // Существующие ключи: ключ от кладбища (avatar_zone)
    if (player.cemeteryOpen) list.push(item(Object.assign({id: 'cemetery_key', count: 1}, ITEMS.cemetery_key)));

    // Общий реестр: новые ценности из avatar_treasure
    Object.keys(player.treasures || {}).forEach((id) => {
        const count = player.treasures[id] || 0,
            def = ITEMS[id];

        if (!count || !def) return;
        list.push(item(Object.assign({id, count}, def)));
    });

    // Осколки ключа по пределам (avatar_seal.shards); показываем только начатые
    const seals = require('./seals.js'),
        shardsMax = seals.SHARDS_NEED;

    ROOM_ORDER.forEach((room_id) => {
        const row = player.seals && player.seals[room_id],
            count = row ? row.shards || 0 : 0;

        if (!count) return;

        const room = ROOM_NAMES[room_id] || room_id;
        list.push(item({
            id: 'shard:' + room_id,
            category: 'shard',
            icon: '🧩',
            name: 'Осколки ключа',
            subtitle: room,
            description: 'Падают с мобов предела «' + room + '». Пять осколков дают руну памяти.',
            count,
            max: shardsMax,
        }));
    });

    return {list, categories: CATEGORIES, trophies: require('./trophies.js').info(player)};
}


function send(player) {
    events.one(player.socket, "hero", "treasures", info(player));
}


/**
 * Выдать ценность из реестра (для будущих ключей/фрагментов); считает до max
 * @returns {boolean} - изменилось ли количество
 */
function add(player, id, count) {
    const def = ITEMS[id];

    if (!def) return false;

    player.treasures = player.treasures || {};
    const before = player.treasures[id] || 0,
        max = def.max || Infinity,
        next = Math.min(max, before + (count || 1));

    if (next === before) return false;

    player.treasures[id] = next;
    db.saveTreasure(player.db_id, id, next)
        .catch((err) => log("Ошибка записи ценности героя " + player.name + ': ' + err));
    send(player);
    return true;
}


module.exports = {ITEMS, CATEGORIES, load, info, send, add};
