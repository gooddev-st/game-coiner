/**
 * Печати пределов (этап 22): охота, тайна и осколки ключа ведут через врата к хранителю, победа над ним открывает проход.
 * Хранятся в avatar_seal (маска и счет осколков по герою и комнате) и в player.seals.
 */
const db = require('./db.js');
const events = require('./events.js');
const treasures = require('./treasures.js');

const HUNT = 1,
    SECRET = 2,
    // Хранитель побежден: проход открыт
    GUARDIAN = 4,
    SHARDS = 8,
    READY = HUNT | SECRET | SHARDS,
    SHARDS_NEED = 5,
    // Повторный бой с хранителем
    COOLDOWN = 60 * 60 * 1000;

const SEAL_NAMES = {[HUNT]: 'hunt', [SECRET]: 'secret', [GUARDIAN]: 'guardian', [SHARDS]: 'shards'};

// Убийств на уровень в пределе: сбор осколков занимает примерно один уровень боев
const KILLS_PER_LEVEL = {
    start: 5, forest: 8, glade: 12, paradise: 15, pandora: 18, labirint: 21,
    maze: 24, desert: 27, tartar: 30, hell: 33, sea: 36,
};


function rowFor(player, room_id) {
    player.seals = player.seals || {};
    if (!player.seals[room_id]) player.seals[room_id] = {mask: 0, guardianAt: 0, shards: 0};
    return player.seals[room_id];
}


function load(player, rows) {
    player.seals = {};
    (rows || []).forEach((row) => {
        if (!row.room_id) return;
        player.seals[row.room_id] = {mask: row.mask || 0, guardianAt: Number(row.guardian_at) || 0, shards: row.shards || 0};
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


// Для клиента: маски, счет осколков и когда побежденный хранитель вернется
function info(player) {
    const list = {}, shards = {}, next = {};

    Object.keys(player.seals || {}).forEach((room_id) => {
        const value = player.seals[room_id];

        if (value.mask) list[room_id] = value.mask;
        if (value.shards) shards[room_id] = value.shards;
        if (value.mask & GUARDIAN) next[room_id] = value.guardianAt + COOLDOWN;
    });

    return {list, shards, next};
}


function send(player) {
    events.one(player.socket, "hero", "seals", info(player));
}


function save(player, room_id, row) {
    db.saveSeal(player.db_id, room_id, row.mask, row.guardianAt, row.shards)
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
    treasures.send(player);
    // Задание через врата показывает число печатей - обновим и его
    require('./quests.js').send(player);

    return true;
}


// Доля шага текущего уровня героя
function grantExp(player, fraction) {
    const value = Math.max(1, Math.round(player.expForNextLevel() * fraction));
    player.addExp(value);
    return value;
}


// Осколок ключа за убитого моба предела: всем, кто его бил; с командира - два
function onMobKill(room_id, commander, fighters) {
    const kills = KILLS_PER_LEVEL[room_id];

    if (!kills || !fighters.length || Math.random() >= SHARDS_NEED / kills) return;

    fighters.forEach((player) => addShards(player, room_id, commander ? 2 : 1));
}


function addShards(player, room_id, count) {
    const row = rowFor(player, room_id);

    if (row.mask & (SHARDS | GUARDIAN)) return;

    row.shards = Math.min(SHARDS_NEED, (row.shards || 0) + count);

    if (row.shards < SHARDS_NEED) {
        save(player, room_id, row);
        send(player);
        treasures.send(player);
        player.notice('Осколок ключа ' + row.shards + '/' + SHARDS_NEED);
        return;
    }

    add(player, room_id, SHARDS);
    player.notice('Осколки ключа собраны');
    player.journal('seal', {room: room_id, seal: SEAL_NAMES[SHARDS]});
}


// Засчитать печать за сданное задание предела: охота (убей/командир/ранг) и тайна (пещера)
function onQuestClaim(player, quest) {
    const giver = quest.params && quest.params.giver;
    if (!giver) return;

    if (quest.kind === 'kill' || quest.kind === 'commander' || quest.kind === 'rank') {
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
    HUNT, SECRET, GUARDIAN, SHARDS, READY, SHARDS_NEED, COOLDOWN, SEAL_NAMES,
    load, mask, guardianAt, send, rowFor, save, add, grantExp, onQuestClaim, onMobKill,
};
