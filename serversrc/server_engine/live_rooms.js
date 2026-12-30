/**
 * Особые механики пределов (этап 20):
 *  - Тартар: тёмные коридоры ранят героя (1% макс. HP в секунду), мобы не страдают;
 *  - Рай: источники лечат полностью и дают +10% урона на 5 минут (без перезарядки);
 *  - Лабиринт: сундуки в тупиках открываются ключами из пещеры Лабиринта, кд 1 час.
 * Позиции зон приходят с сервера в room.features и рисуются клиентом.
 */
const rooms = require('./rooms.js');
const items = require('./items.js');
const treasures = require('./treasures.js');
const journal = require('./journal.js');
const db = require('./db.js');

const DARK_DPS = 0.01,
    SPRING_TIME = 5 * 60 * 1000,
    SPRING_DAMAGE = 1.1,
    CHEST_COOLDOWN = 60 * 60,
    CHEST_DISTANCE = 180,
    LABIRINT_KEY = 'labirint_key',
    CHEST_KEY_PREFIX = 'labirint_chest_';

function center(player) {
    return {x: player.x + player.width / 2, y: player.y - player.height / 2};
}

function inRect(point, rect) {
    return point.x >= rect.x && point.x <= rect.x + rect.w && point.y >= rect.y && point.y <= rect.y + rect.h;
}

function update(player, step) {
    if (player.die) return;

    const room = rooms.get(player.room_id),
        features = room && room.features;
    if (!features) return;

    const point = center(player),
        now = Date.now();

    // Истёк бонус источника
    if (player.springBuffUntil && now >= player.springBuffUntil) {
        player.springBuffUntil = 0;
        player.recalcStats();
    }

    // Тёмные коридоры Тартара
    if (features.dark && features.dark.some((rect) => inRect(point, rect))) {
        player.darkTime = (player.darkTime || 0) + step;

        while (player.darkTime >= 1) {
            player.darkTime -= 1;
            const damage = Math.max(1, Math.round(player.maxHealth * DARK_DPS));
            player.health -= damage;
            player.changed = true;

            if (player.health <= 0) {
                player.health = 0;
                player.kill();
                return;
            }
        }
    }
    else {
        player.darkTime = 0;
    }

    // Источники Рая: лечение и временный бонус к урону
    const spring = (features.springs || []).find((it) => Math.hypot(point.x - it.x, point.y - it.y) <= it.r);
    if (spring && now >= (player.springBuffUntil || 0)) {
        player.health = player.maxHealth;
        player.springBuffUntil = now + SPRING_TIME;
        player.recalcStats();
        player.changed = true;
        player.notice('Источник: здоровье восстановлено, +10% урона на 5 минут');
    }
}

function formatWait(seconds) {
    const min = Math.floor(seconds / 60), sec = seconds % 60;
    return min ? min + ' мин' + (sec ? ' ' + sec + ' с' : '') : sec + ' с';
}

function openChest(player, id) {
    const room = rooms.get(player.room_id);
    if (!room || room.ID !== 'labirint' || !room.features || !room.features.chests) return;

    const chest = room.features.chests.find((it) => String(it.id) === String(id));
    if (!chest) return;

    const point = center(player);
    if (Math.hypot(point.x - chest.x, point.y - chest.y) > CHEST_DISTANCE) {
        player.notice('Подойди к сундуку');
        return;
    }

    player.treasures = player.treasures || {};
    const now = Math.floor(Date.now() / 1000),
        stampKey = CHEST_KEY_PREFIX + chest.id,
        last = Number(player.treasures[stampKey]) || 0,
        wait = CHEST_COOLDOWN - (now - last);

    if (wait > 0) {
        player.notice('Сундук откроется через ' + formatWait(wait));
        return;
    }

    const keys = Number(player.treasures[LABIRINT_KEY]) || 0;
    if (keys <= 0) {
        player.notice('Нужен ключ Ниддавелья — его находят в пещере Ниддавелья');
        return;
    }

    player.treasures[LABIRINT_KEY] = keys - 1;
    player.treasures[stampKey] = now;
    db.saveTreasure(player.db_id, LABIRINT_KEY, keys - 1);
    db.saveTreasure(player.db_id, stampKey, now);
    treasures.send(player);

    const coins = 200 + player.level * 15;
    player.coins_count += coins;
    player.score += coins;
    player.changed = true;

    const legendary = Math.random() < 0.3,
        item = items.generate(player.level, player.className, legendary ? 2 : 1);

    if (player.freeCell() !== null) {
        player.pickItem(item);
    }
    else {
        room.addItem(chest.x, chest.y, item);
    }

    journal.add(player, 'item', {item: items.info(item), source: 'labirint-chest'});
    player.notice('Сундук открыт: +' + coins + ' монет и ' + (legendary ? 'легендарная' : 'редкая') + ' вещь');
}

module.exports = {DARK_DPS, SPRING_TIME, SPRING_DAMAGE, CHEST_COOLDOWN, LABIRINT_KEY, update, openChest};
