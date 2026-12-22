/**
 * Журнал героя: события для игрока. Хранится тип и данные, тексты собирает клиент (ui/journal.js)
 */
const db = require('./db.js');
const events = require('./events.js');
const log = require('./log');

const KEEP = 200,
    HISTORY = 100,
    // Мобы на столько уровней выше героя - «сильные»: победа над ними попадает в журнал
    STRONG_LEVELS = 2;


/**
 * Запись в журнал: сразу в БД, клиенту - после записи, с id
 * @param player
 * @param type - 'level', 'class', 'death', 'victory', 'item', 'inventory-full', 'buy', 'sharpen', 'sell',
 *               'quests-new', 'quest-done', 'quest-claim', 'quest-fail', 'quests-offline', 'room', 'teleport-refuse', 'circle'
 * @param data
 */
function add(player, type, data) {
    if (!player || !player.db_id) return;

    const t = Date.now();

    db.addJournal(player.db_id, type, data)
        .then((id) => events.one(player.socket, "journal", "add", {entry: {id, type, data: data || {}, t}}))
        .catch((err) => {
            log("Ошибка записи журнала героя " + player.name);
            log(err);
        });
}


/**
 * При входе: последние записи и чистка старых
 */
function sendHistory(player) {
    db.getJournal(player.db_id, HISTORY)
        .then((list) => {
            player.recallDeath(list);
            events.one(player.socket, "journal", "history", {list});
        })
        .then(() => db.trimJournal(player.db_id, KEEP))
        .catch((err) => {
            log("Ошибка чтения журнала героя " + player.name);
            log(err);
        });
}


/**
 * Победа над мобом: в журнал, только если он сильнее героя
 */
function victory(player, npc) {
    if (npc.level == null || npc.level < player.level + STRONG_LEVELS) return;
    add(player, 'victory', {mob: npc.kind, level: npc.level, room: npc.room_id});
}


module.exports = {add, sendHistory, victory};
