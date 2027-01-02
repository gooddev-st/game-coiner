/**
 * Недельные задания (этап 9в): по одному на охоту, сбор и испытание. Появляются сами, неделя - с понедельника 00:00 по Москве.
 * Лежат в таблице quest вместе с дневными: params.week = 1, day - понедельник, slot - 1..3. Сдача и прогресс - quests.js
 */
const rooms = require('./rooms.js');
const shop = require('./shop.js');
const dungeon = require('./dungeon.js');

const SLOTS = [1, 2, 3],
    MIN_LEVEL = 3,
    KILLS = [40, 50, 60],
    COINS_PER_TIER = 200,
    ELITES = 3,
    CLAIMS = 15,
    SHARPENS = 2,
    CAVES = 1,
    REWARD_EXP = 0.6,
    REWARD_COINS = 50,
    MOSCOW = 3 * 3600 * 1000,
    DAY = 24 * 3600 * 1000;

const pick = (list) => list[Math.floor(Math.random() * list.length)];


// Понедельник текущей недели: 'YYYY-MM-DD'
function week() {
    const now = Date.now() + MOSCOW,
        weekday = (new Date(now).getUTCDay() + 6) % 7;

    return new Date(now - weekday * DAY).toISOString().slice(0, 10);
}


// Самая глубокая пещера, доступная герою по уровню
function caveDepth(player) {
    return rooms.toArray().filter((room) => room.cave && room.min_level <= player.level)
        .reduce((max, room) => Math.max(max, dungeon.depthOf(room)), 0);
}


function endsAt() {
    return Date.parse(week() + 'T00:00:00Z') - MOSCOW + 7 * DAY;
}


// Самый высокий предел, куда герою уже можно
function topRoom(player) {
    return rooms.toArray().filter((room) => !['start', 'finish'].includes(room.ID) && room.min_level <= player.level)
        .sort((a, b) => b.min_level - a.min_level)[0] || null;
}


/**
 * @param mobTypes - виды мобов комнаты для «убей» (quests.js)
 * @returns {Object|null} - null: карта предела еще не загрузилась, попробуем позже
 */
function build(slot, player, mobTypes, tier) {
    const room = topRoom(player),
        reward = {
            exp: Math.round(player.expForNextLevel() * REWARD_EXP),
            coins: REWARD_COINS * player.level,
            item: true,
            rarity: 1,
        },
        make = (kind, need, params) => ({kind, need, params: Object.assign({week: 1}, params), reward, slot, day: week(), progress: 0, state: 'active'});

    if (!room) return null;

    if (slot === 1) {
        const mobs = mobTypes(room);
        return mobs.length ? make('kill', pick(KILLS), {room: room.ID, mob: pick(mobs)}) : null;
    }
    if (slot === 2) return make('coins', COINS_PER_TIER * tier(room));

    const depth = caveDepth(player),
        trials = [['elite', ELITES], ['claims', CLAIMS]],
        weapon = player.items.find((item) => item.equipped && item.slot === 'weapon');
    if (depth) trials.push(['caves', CAVES, {depth}]);
    if (weapon && (weapon.sharpen || 0) + SHARPENS <= shop.SHARPEN_MAX) trials.push(['sharpen', SHARPENS]);

    return make(...pick(trials));
}


function text(quest, mobName, roomName, done) {
    const pre = done ? 'Отлично, ты ' : '';
    switch (quest.kind) {
        case 'kill': return pre + (done ? 'убил ' : 'Убей ') + quest.need + ' ' + mobName + ' (' + roomName + ')';
        case 'coins': return pre + (done ? 'собрал ' : 'Собери ') + quest.need + ' монет в любых пределах';
        case 'elite': return pre + (done ? 'победил ' : 'Победи ') + quest.need + ' элитных моба или босса';
        case 'claims': return pre + (done ? 'сдал ' : 'Сдай ') + quest.need + ' обычных заданий';
        case 'caves': return done ? (quest.params.depth ? 'Отлично, ты прошёл пещеру глубины ' + quest.params.depth : 'Отлично, ты прошёл пещеры: ' + quest.need) :
            (quest.params.depth ? 'Пройди пещеру глубины ' + quest.params.depth : 'Пройди ' + quest.need + ' пещеры');
        case 'sharpen': return pre + (done ? 'заточил оружие ' : 'Заточи оружие ') + quest.need + ' раза';
    }
    return '';
}


// Сколько прибавить недельному заданию за событие героя
function gain(quest, event, data) {
    switch (quest.kind) {
        case 'kill': return event === 'kill' && quest.params.mob === data.mob && quest.params.room === data.room ? 1 : 0;
        case 'coins': return event === 'coins' ? data.amount : 0;
        case 'elite': return event === 'elite-kill' ? 1 : 0;
        case 'claims': return event === 'claim' ? 1 : 0;
        case 'caves': return event === 'dungeon' && (!quest.params.depth || (data.depth || 0) >= quest.params.depth) ? 1 : 0;
        case 'sharpen': return event === 'sharpen' ? 1 : 0;
    }
    return 0;
}


module.exports = {SLOTS, MIN_LEVEL, week, endsAt, build, text, gain};
