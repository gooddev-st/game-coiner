/**
 * «Старое кладбище» в Лесу: проход заперт, пока герой не добудет ключ со скелетов. Внутри сундук раз в сутки
 */
const db = require('./db');
const items = require('./items');
const events = require('./events.js');
const journal = require('./journal');
const treasures = require('./treasures');
const log = require('./log');

require('./constants')();

const ZONE = 'cemetery',
    ROOM = 'forest',
    TILE = 64,
    // Совпадает с ZONE в tools/generate-forest.js: стены по периметру, проход в левой
    AREA = {left: 36 * TILE, top: 5 * TILE, right: 57 * TILE, bottom: 23 * TILE},
    GATE = {left: 35 * TILE, top: 13 * TILE, right: 36 * TILE, bottom: 16 * TILE},
    CHEST = {x: 54 * TILE, y: 8 * TILE},
    CHEST_REACH = 70,
    CHEST_COINS = 100,
    KEY_CHANCE = 0.2,
    // Столько скелетов без ключа - следующий отдаст наверняка
    KEY_PITY = 10,
    // Добыча внутри: прибавка к шансу вещи и доля вещей не ниже редкой
    DROP_BONUS = 0.1,
    RARE_CHANCE = 0.3;


// Сутки по Москве
function today() {
    return new Date(Date.now() + 3 * 3600 * 1000).toISOString().slice(0, 10);
}


function inside(x, y) {
    return x > AREA.left && x < AREA.right && y > AREA.top && y < AREA.bottom;
}


function send(player) {
    events.one(player.socket, "hero", "cemetery", {
        open: player.cemeteryOpen,
        chest: player.cemeteryChestDay !== today(),
        gate: GATE,
        spot: CHEST,
    });
}


// Убит скелет в Лесу: может выпасть ключ, он сразу отпирает проход
function onSkeletonKill(player) {
    if (player.cemeteryOpen) return;

    player.keyMisses = (player.keyMisses || 0) + 1;
    if (player.keyMisses < KEY_PITY && Math.random() >= KEY_CHANCE) return;

    player.cemeteryOpen = true;
    db.openZone(player.db_id, ZONE).catch((err) => log(err));
    send(player);
    treasures.send(player);
    player.sendWalls && player.sendWalls();
    events.one(player.socket, "hero", "notice", {text: '🗝 Ключ! Проход на Старое кладбище открыт'});
    journal.add(player, 'zone', {zone: ZONE});
}


// Запертые ворота кладбища для этого героя (или null)
function barrier(player, room_id) {
    if ((room_id || player.room_id) !== ROOM || player.cemeteryOpen) return null;
    return GATE;
}

// Без ключа за стену не попасть (телепорт, рывок, толчок) и в проход не войти
function correct(player) {
    const gate = barrier(player);

    if (!gate) return null;

    if (inside(player.x + player.width / 2, player.y)) {
        player.x = GATE.left - player.width - 1;
        player.y = (GATE.top + GATE.bottom) / 2;
    }

    return gate;
}


// Сундук открывается, когда герой подошел
function update(player) {
    if (player.room_id !== ROOM || player.die || !player.cemeteryOpen) return;

    const day = today();
    if (player.cemeteryChestDay === day) return;
    if (Math.hypot(player.x + player.width / 2 - CHEST.x, player.y - CHEST.y) > CHEST_REACH) return;

    const room = require('./rooms.js').get(ROOM),
        item = items.generate(Math.max(1, player.level), player.className, 1);

    player.cemeteryChestDay = day;
    db.saveZoneChest(player.db_id, ZONE, day).catch((err) => log(err));

    player.coins_count += CHEST_COINS;
    player.changed = true;
    room.addItem(CHEST.x, CHEST.y + 40, item);
    send(player);
    events.one(player.socket, "hero", "notice", {text: 'Сундук: монеты +' + CHEST_COINS + ' и вещь'});
}


// Нежелательные точки для случайных телепортов и монет: внутри стен
function keepOut(pos) {
    if (inside(pos.x, pos.y)) {
        pos.x = AREA.left - 4 * TILE;
        pos.y = (GATE.top + GATE.bottom) / 2;
    }
}


module.exports = {ROOM, ZONE, DROP_BONUS, RARE_CHANCE, today, inside, send, onSkeletonKill, barrier, correct, update, keepOut};
