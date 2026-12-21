/**
 * Печати пределов (этап 22): три разовые печати на комнату, открывающие проход вперед.
 * Хранятся в avatar_seal (маска по герою и комнате) и в player.seals.
 */
const db = require('./db.js');
const events = require('./events.js');

const HUNT = 1,
    SECRET = 2,
    GUARDIAN = 4,
    ALL = HUNT | SECRET | GUARDIAN;

const SEAL_NAMES = {[HUNT]: 'hunt', [SECRET]: 'secret', [GUARDIAN]: 'guardian'};


function rowFor(player, room_id) {
    player.seals = player.seals || {};
    if (!player.seals[room_id]) player.seals[room_id] = {mask: 0, guardianAt: 0};
    return player.seals[room_id];
}


function load(player, rows) {
    player.seals = {};
    (rows || []).forEach((row) => {
        if (!row.room_id) return;
        player.seals[row.room_id] = {mask: row.mask || 0, guardianAt: Number(row.guardian_at) || 0};
    });
}


function mask(player, room_id) {
    const row = player.seals && player.seals[room_id];
    return row ? row.mask || 0 : 0;
}


function guardianAt(player, room_id) {
    const row = player.seals && player.seals[room_id];
    return row ? row.guardianAt || 0 : 0;
}


function list(player) {
    const result = {};
    Object.keys(player.seals || {}).forEach((room_id) => {
        const value = player.seals[room_id];
        if (value.mask) result[room_id] = value.mask;
    });
    return result;
}


function send(player) {
    events.one(player.socket, "hero", "seals", {list: list(player)});
}


function save(player, room_id, row) {
    db.saveSeal(player.db_id, room_id, row.mask, row.guardianAt)
        .catch((err) => console.log("Ошибка записи печатей героя " + player.name, err));
}


// Выдать печать (однократно); guardianAt - время победы над хранителем, если есть
function add(player, room_id, bit, guardianAtTime) {
    const row = rowFor(player, room_id);

    if (row.mask & bit) return false;

    row.mask |= bit;
    if (guardianAtTime != null) row.guardianAt = guardianAtTime;

    save(player, room_id, row);
    send(player);

    return true;
}


// Доля шага текущего уровня героя
function grantExp(player, fraction) {
    const value = Math.max(1, Math.round(player.expForNextLevel() * fraction));
    player.addExp(value);
    return value;
}


// Засчитать печать за сданное задание предела: охота (убей/командир) и тайна (пещера)
function onQuestClaim(player, quest) {
    const giver = quest.params && quest.params.giver;
    if (!giver) return;

    if (quest.kind === 'kill' || quest.kind === 'commander') {
        if (add(player, giver, HUNT)) {
            grantExp(player, 0.20);
            player.notice('Печать охоты получена');
            player.journal('seal', {room: giver, seal: SEAL_NAMES[HUNT]});
        }
    }
    else if (quest.kind === 'dungeon') {
        if (add(player, giver, SECRET)) {
            grantExp(player, 0.35);
            player.notice('Печать тайны получена');
            player.journal('seal', {room: giver, seal: SEAL_NAMES[SECRET]});
        }
    }
}


module.exports = {
    HUNT, SECRET, GUARDIAN, ALL, SEAL_NAMES,
    load, mask, guardianAt, list, send, rowFor, save, add, grantExp, onQuestClaim,
};
