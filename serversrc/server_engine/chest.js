/**
 * Сундук героя в лагере: личное хранилище вещей (20 ячеек, до 60 за сданные задания).
 * Вещи в сундуке лежат в таблице item с storage=1; ячейка - cell.
 */
const db = require('./db.js');
const events = require('./events.js');
const items = require('./items.js');
const quests = require('./quests.js');
const camps = require('./camps.js');
const rooms = require('./rooms.js');

const MIN_CELLS = 20,
    MAX_CELLS = 60,
    CELLS_PER_STEP = 4,
    QUESTS_PER_STEP = 5;

function cellsFor(claimed) {
    return Math.min(MAX_CELLS, MIN_CELLS + Math.floor((claimed || 0) / QUESTS_PER_STEP) * CELLS_PER_STEP);
}

function normalize(data, rows) {
    const chest = data.chest || {cells: MIN_CELLS, claimed: 0},
        cells = Math.max(MIN_CELLS, Math.min(MAX_CELLS, Number(chest.cells) || MIN_CELLS)),
        claimed = Math.max(0, Number(chest.claimed) || 0),
        taken = {};
    data.chest = {cells, claimed};

    data.chestItems = (rows || []).filter((row) => Number(row.storage) === 1)
        .map((row) => Object.assign({}, row, {equipped: false, companionEquipped: false, storage: 1}));

    data.chestItems.forEach((item) => {
        if (item.cell == null || item.cell < 0 || item.cell >= cells || taken[item.cell]) item.cell = null;
        else taken[item.cell] = true;
    });
    data.chestItems.forEach((item) => {
        if (item.cell != null) return;
        for (let c = 0; c < cells; c++) {
            if (!taken[c]) {
                taken[c] = true;
                item.cell = c;
                db.updateItemPlace(item);
                return;
            }
        }
    });
}

function load(player, chestRow, rows) {
    normalize(Object.assign(player, {chest: chestRow || {cells: MIN_CELLS, claimed: 0}}), rows);
    if (!chestRow) db.saveChest(player.db_id, player.chest.cells, player.chest.claimed);
}

function freeCell(player) {
    const taken = new Set((player.chestItems || []).map((item) => item.cell));
    for (let c = 0; c < player.chest.cells; c++) {
        if (!taken.has(c)) return c;
    }
    return null;
}

function info(player) {
    const chest = player.chest || {cells: MIN_CELLS, claimed: 0},
        claimed = chest.claimed || 0,
        left = chest.cells >= MAX_CELLS ? null : QUESTS_PER_STEP - (claimed % QUESTS_PER_STEP);

    return {
        cells: chest.cells,
        max: MAX_CELLS,
        claimed,
        nextIn: left,
        perStep: CELLS_PER_STEP,
        questsPerStep: QUESTS_PER_STEP,
        items: (player.chestItems || []).filter((item) => item.id).map((item) => items.info(item)),
    };
}

function send(player, type) {
    events.one(player.socket, 'chest', type || 'update', info(player));
}

function canUse(player) {
    const room = rooms.get(player.room_id);
    if (!camps.contains(room, player)) {
        player.notice('Сундук доступен только в лагере');
        return false;
    }
    return true;
}

function open(player) {
    if (!canUse(player)) return;
    send(player, 'open');
}

function deposit(player, id) {
    const item = player.findItem(id);
    if (!item || item.equipped || item.companionEquipped || !canUse(player)) return;

    const cell = freeCell(player);
    if (cell === null) {
        player.notice('Сундук заполнен');
        return;
    }

    player.items = player.items.filter((it) => it !== item);
    item.equipped = false;
    item.companionEquipped = false;
    item.cell = cell;
    item.storage = 1;
    player.chestItems.push(item);
    db.updateItemPlace(item);
    if (item.trophy) quests.onItems(player);
    player.sendInventory();
    send(player);
}

function withdraw(player, id) {
    const item = (player.chestItems || []).find((it) => it.id === id);
    if (!item || !canUse(player)) return;

    const cell = player.freeCell();
    if (cell === null) {
        player.notice('Сумка заполнена');
        return;
    }

    player.chestItems = player.chestItems.filter((it) => it !== item);
    item.equipped = false;
    item.companionEquipped = false;
    item.cell = cell;
    item.storage = 0;
    player.items.push(item);
    db.updateItemPlace(item);
    if (item.trophy) quests.onItems(player);
    player.sendInventory();
    send(player);
}

// Сдали задание: +1 к счетчику расширения; каждые 5 заданий - +4 ячейки (до 60)
function onQuestClaim(player) {
    if (!player.chest) player.chest = {cells: MIN_CELLS, claimed: 0};

    const oldCells = player.chest.cells;
    player.chest.claimed = (player.chest.claimed || 0) + 1;
    player.chest.cells = Math.max(oldCells, cellsFor(player.chest.claimed));

    if (player.chest.cells > oldCells) {
        player.notice('Сундук расширен: ' + player.chest.cells + ' ячеек');
    }
    db.saveChest(player.db_id, player.chest.cells, player.chest.claimed);
    send(player);
}

module.exports = {MIN_CELLS, MAX_CELLS, cellsFor, load, info, send, open, deposit, withdraw, onQuestClaim};
