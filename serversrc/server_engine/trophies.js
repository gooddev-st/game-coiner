/**
 * Трофеи с элиты и боссов (этап 9б): в каждом пределе свой набор по видам мобов, полный набор даёт прибавку к урону в этом пределе.
 * Хранятся в avatar_treasure: 'trophy:<предел>:<вид>' -> сколько
 */
const db = require('./db.js');
const log = require('./log.js');
const treasures = require('./treasures.js');

// Прибавка к урону по мобам предела, его пещер и арены
const BONUS = 0.02,
    // В пределах, где видов много, хватает стольких разных
    NEED_MAX = 4,
    // Трофей получает каждый, кто нанёс не меньше этой доли урона
    MIN_SHARE = 0.1,
    // Сюда элита не приходит
    CLOSED = ['start', 'finish'],
    PEACEFUL = ['prof', 'doc', 'heal', 'mentor'];

const NAMES = {
    gob: 'Клык гоблина', skeleton: 'Череп скелета', juk: 'Жвалы жука', gunner: 'Гильза стрелка', dead: 'Кость мертвеца', mag: 'Кристалл мага',
    kroko: 'Зуб кроко', koil: 'Коготь коила', darka: 'Око тёмного', ork: 'Рог орка', elf: 'Перо эльфа', pirat: 'Крюк пирата',
};

// {предел: {families, need, min_level}}
const sets = {};


const key = (room_id, family) => 'trophy:' + room_id + ':' + family;


// Предел комнаты: у пещер и арен он второй в имени ('dungeon:forest:1')
function originOf(room_id) {
    const parts = String(room_id).split(':');
    return parts.length > 1 ? parts[1] : parts[0];
}


// Карты загружаются не сразу: предел попадает в список, когда его мобы известны
function all() {
    require('./rooms.js').each((id, room) => {
        if (sets[room.ID] || room.instance || CLOSED.includes(room.ID)) return;

        const tuned = room.mobs || {},
            list = Array.isArray(room.populations) ? room.populations.map((it) => it.monster) :
                Object.entries(room.populations || {}).map(([name, it]) => it.monster || name),
            families = [...new Set(list)].filter((type) => NAMES[type] && !PEACEFUL.includes(type) &&
                !(tuned[type] && (tuned[type].elite || tuned[type].off)));

        if (families.length) sets[room.ID] = {families, need: Math.min(NEED_MAX, families.length), min_level: room.min_level};
    });

    return sets;
}


function collected(player, room_id) {
    const set = all()[room_id];
    return set ? set.families.filter((family) => player.treasures && player.treasures[key(room_id, family)] > 0).length : 0;
}


function complete(player, room_id) {
    const set = all()[room_id];
    return !!set && collected(player, room_id) >= set.need;
}


// Множитель урона героя в комнате
function damageX(player, room_id) {
    return complete(player, originOf(room_id)) ? 1 + BONUS : 1;
}


/**
 * Победа над элитой или боссом
 * @param share - доля урона героя
 */
function give(player, npc, share) {
    // Пещеры и арены - экземпляры ('dungeon:labirint:...'): набор и трофеи относятся к пределу входа
    const room_id = originOf(npc.room_id),
        set = all()[room_id];
    if (!set || !set.families.includes(npc.family) || share < MIN_SHARE) return;

    // С босса - недостающий, если трофей его вида уже есть
    const has = (family) => player.treasures && player.treasures[key(room_id, family)] > 0,
        family = npc.boss && has(npc.family) && set.families.find((it) => !has(it)) || npc.family,
        id = key(room_id, family),
        had = complete(player, room_id);

    player.treasures = player.treasures || {};
    player.treasures[id] = (player.treasures[id] || 0) + 1;
    db.saveTreasure(player.db_id, id, player.treasures[id])
        .catch((err) => log('Ошибка записи трофея героя ' + player.name + ': ' + err));

    treasures.send(player);

    const full = !had && complete(player, room_id);
    player.notice(full ? 'Набор трофеев собран: +' + Math.round(BONUS * 100) + '% урона здесь' :
        'Трофей: ' + NAMES[family] + (had ? '' : ' (' + collected(player, room_id) + '/' + set.need + ')'), full ? 5 : undefined);
    player.journal('trophy', {room: room_id, mob: family, name: NAMES[family], full, bonus: Math.round(BONUS * 100)});
    if (full) require('./achievements.js').event(player, 'trophy');
}


// Для вкладки «Ключи»: начатые наборы и те, что герою уже по уровню
function info(player) {
    const known = all();

    return Object.keys(known).filter((room_id) => player.level >= known[room_id].min_level || collected(player, room_id))
        .sort((a, b) => known[a].min_level - known[b].min_level).map((room_id) => {
        const set = known[room_id];

        return {
            room: room_id,
            need: set.need,
            bonus: Math.round(BONUS * 100),
            full: complete(player, room_id),
            list: set.families.map((family) => ({mob: family, name: NAMES[family], count: player.treasures && player.treasures[key(room_id, family)] || 0})),
        };
    });
}


module.exports = {BONUS, NAMES, all, give, info, damageX, collected, complete};
