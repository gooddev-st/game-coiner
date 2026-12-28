/**
 * Новогодний подарок под ёлкой в лагере: раз в сутки (по Москве) монеты и зелье, 31 декабря и 1 января - монеты и редкая вещь.
 * День последнего подарка лежит в avatar_treasure числом ГГГГММДД. Сроки и место ёлки - как в клиенте (game.html, newyear.js)
 */
const rooms = require('./rooms.js');
const items = require('./items.js');
const shop = require('./shop.js');
const db = require('./db.js');
const events = require('./events.js');
const log = require('./log.js');
const sound_event = require('./sound_event.js');

const FROM = Date.UTC(2026, 11, 24, 21),
    TO = Date.UTC(2027, 0, 19, 21),
    GIFT = 'newyear_gift',
    // Ёлка относительно центра лагеря
    TREE = {x: -120, y: -62},
    REACH = 140,
    COINS_PER_LEVEL = 20,
    // Дни с редкой вещью, ММДД
    RARE_DAYS = [1231, 101];


function inSeason() {
    const now = Date.now();
    return now >= FROM && now < TO;
}


// Сутки по Москве: 20261231
function today() {
    return Number(new Date(Date.now() + 3 * 3600 * 1000).toISOString().slice(0, 10).replace(/-/g, ''));
}


function takenDay(player) {
    return Number(player.treasures && player.treasures[GIFT]) || 0;
}


function send(player) {
    if (inSeason()) events.one(player.socket, "hero", "newyear", {day: takenDay(player)});
}


function open(player) {
    if (!inSeason() || player.die) return;

    const room = rooms.get(player.room_id),
        x = player.x + player.width / 2,
        y = player.y - player.height / 2,
        near = room && (room.camps || []).some((camp) => Math.hypot(x - camp.x - TREE.x, y - camp.y - TREE.y) <= REACH);
    if (!near) return;

    const day = today();
    if (takenDay(player) === day) {
        player.notice('Сегодняшний подарок уже у тебя. Новый - завтра!');
        return;
    }

    // Отмечаем до выдачи: повторный запрос второго подарка не даст
    player.treasures = player.treasures || {};
    player.treasures[GIFT] = day;
    db.saveTreasure(player.db_id, GIFT, day)
        .catch((err) => log('Ошибка записи подарка героя ' + player.name + ': ' + err));

    let coins = COINS_PER_LEVEL * player.level,
        extra = '',
        gift = null,
        ground = false,
        potion = false,
        potionFull = false;

    if (RARE_DAYS.includes(day % 10000)) {
        const item = items.generate(player.level, player.className, 1);
        if (player.freeCell() !== null) player.pickItem(item);
        else {
            ground = true;
            room.addItem(player.x, player.y + 20, item);
        }
        gift = items.info(item);
        extra = ' и вещь';
    }
    else if (player.potions < shop.POTION.max) {
        player.potions++;
        potion = true;
        extra = ' и зелье';
    }
    else {
        coins += shop.POTION.price;
        potionFull = true;
    }

    player.coins_count += coins;
    player.changed = true;
    db.updateAvatar(player.info());
    sound_event.add('eat_coin1', player.room_id, player.x, player.y);
    player.notice('🎁 С Новым годом! Монеты +' + coins + extra);
    send(player);
    // Окно на клиенте: что именно лежало в подарке
    events.one(player.socket, "hero", "newyear-gift", {coins, potion, potionFull, item: gift, ground, day});
}


module.exports = {send, open};
