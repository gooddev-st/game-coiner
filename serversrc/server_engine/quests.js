/**
 * Задания героя (этап 7б): 3 в сутки, считаются сразу, сдаются любому квестодателю
 */
const db = require('./db.js');
const rooms = require('./rooms.js');
const items = require('./items.js');
const balance = require('./balance.js');
const events = require('./events.js');
const sound_event = require('./sound_event.js');
const journal = require('./journal.js');

// Проверка пещер: у каждого героя всегда есть задание на пещеру, после сдачи появляется новое (docker-compose.local.yml)
const TEST_CAVE = process.env.DUNGEON_TEST === '1';

const PEACEFUL = new Set(['prof', 'doc', 'heal', 'mentor']);

const MOB_NAMES = {
    gob: 'гоблинов', skeleton: 'скелетов', juk: 'жуков', gunner: 'стрелков', dead: 'мертвецов', mag: 'магов',
    kroko: 'кроко', koil: 'коилов', darka: 'тёмных', ork: 'орков', elf: 'эльфов', pirat: 'пиратов',
};

const ROOM_NAMES = {
    start: 'Старт', forest: 'Лес', glade: 'Поляна', paradise: 'Рай', pandora: 'Пандора', labirint: 'Лабиринт',
    maze: 'Путаница', desert: 'Пустыня', tartar: 'Тартар', hell: 'Ад', sea: 'Море', finish: 'Финиш',
};

const KILL_MIN = 8,
    KILL_MAX = 12,
    KILL_ANY = 20,
    COINS_PER_TIER = 40,
    // Пещера вместо «дойти»: с какого уровня и как часто
    DUNGEON_MIN_LEVEL = 3,
    DUNGEON_CHANCE = 1 / 3,
    // Награда: доля опыта до следующего уровня (накопленного, TO_LEVELS) и монеты за уровень героя
    REWARD_EXP = 0.15,
    REWARD_EXP_MIN = 20,
    REWARD_COINS = 10,
    // Как часто проверять смену суток и сохранять прогресс по монетам, секунд
    DAY_CHECK = 60,
    SAVE_EVERY = 5;


function random(min, max) {
    return min + Math.floor(Math.random() * (max - min + 1));
}


function pick(array) {
    return array[Math.floor(Math.random() * array.length)];
}


// Сутки по Москве: 'YYYY-MM-DD'
function today() {
    return new Date(Date.now() + 3 * 3600 * 1000).toISOString().slice(0, 10);
}


function mobTypes(room) {
    const list = Array.isArray(room.populations) ?
        room.populations.map((population) => population.monster) :
        Object.entries(room.populations || {}).map(([id, population]) => population.monster || id);

    return [...new Set(list)].filter((type) => type && !PEACEFUL.has(type) && MOB_NAMES[type]);
}


// Ступень комнаты по порогу входа: 1, 3, 5, 7, 9 -> 1..5
function tier(room) {
    return Math.max(1, Math.round((room.min_level + 1) / 2));
}


function makeKill(near, exceptMob) {
    const pairs = [];
    near.forEach((room) => mobTypes(room).forEach((mob) => {
        if (mob !== exceptMob) pairs.push({room: room.ID, mob});
    }));
    if (!pairs.length) return null;

    return {kind: 'kill', params: pick(pairs), need: random(KILL_MIN, KILL_MAX)};
}


function makeCoins(near) {
    const room = pick(near);
    return {kind: 'coins', params: {room: room.ID}, need: COINS_PER_TIER * tier(room)};
}


// Комната верхней доступной ступени, кроме той, где герой сейчас
// Пещера в комнате верхней доступной ступени с входом; глубина - по ступени комнаты
function makeDungeon(allowed) {
    const caves = allowed.filter((room) => room.cave);
    if (!caves.length) return null;

    const top = Math.max(...caves.map((room) => room.min_level)),
        room = pick(caves.filter((it) => it.min_level === top));

    return {kind: 'dungeon', params: {room: room.ID, depth: require('./dungeon.js').depthOf(room)}, need: 1};
}


function makeReach(allowed, roomId) {
    const targets = allowed.filter((room) => room.ID !== roomId && room.ID !== 'start');
    if (!targets.length) return null;

    const top = Math.max(...targets.map((room) => room.min_level));
    return {kind: 'reach', params: {room: pick(targets.filter((room) => room.min_level === top)).ID}, need: 1};
}


/**
 * Три задания под уровень героя
 * @param level - уровень героя
 * @param roomId - где герой сейчас
 * @param levelExp - сколько опыта всего нужно до следующего уровня
 */
function allowedRooms(level) {
    const allowed = [];
    rooms.each((id, room) => {
        if (room.ID !== 'finish' && !room.instance && room.min_level <= level) allowed.push(room);
    });
    return allowed;
}


function generate(level, roomId, levelExp) {
    const allowed = allowedRooms(level);

    // Две верхние ступени из доступных
    const tops = [...new Set(allowed.map((room) => room.min_level))].sort((a, b) => b - a).slice(0, 2),
        near = allowed.filter((room) => tops.includes(room.min_level));

    const first = makeKill(near, null) || {kind: 'killAny', params: {}, need: KILL_ANY},
        second = (Math.random() < 0.5 && makeKill(near, first.params.mob)) || makeCoins(near),
        // С 3 уровня примерно в трети случаев вместо «дойти» - пещера
        third = (level >= DUNGEON_MIN_LEVEL && Math.random() < DUNGEON_CHANCE && makeDungeon(allowed)) ||
            makeReach(allowed, roomId) || {kind: 'killAny', params: {}, need: KILL_ANY};

    const reward = {
        exp: Math.max(REWARD_EXP_MIN, Math.round(levelExp * REWARD_EXP)),
        coins: REWARD_COINS * level,
    };

    const list = [first, second, third];
    // Для проверки пещер: пещера есть всегда, отдельным заданием
    const cave = TEST_CAVE && makeTestDungeon(allowed);
    if (cave) list.push(cave);

    return list.map((quest, slot) => finish(quest, slot, reward));
}


function finish(quest, slot, reward) {
    return Object.assign(quest, {
        day: today(),
        slot,
        progress: 0,
        state: 'active',
        // Вещь - за первое задание («убить»)
        reward: quest.kind === 'dungeon' ?
            // Сама добыча - в сундуке пещеры; награда за задание растет с глубиной
            {exp: reward.exp * (1 + quest.params.depth), coins: reward.coins * (1 + quest.params.depth)} :
            Object.assign({}, reward, slot === 0 ? {item: true} : {}),
    });
}


// Проверка пещер (DUNGEON_TEST=1 у игрового сервера): любая комната со входом, не только верхней ступени
function makeTestDungeon(allowed) {
    const caves = allowed.filter((room) => room.cave);
    if (!caves.length) return null;

    const room = pick(caves);
    return {kind: 'dungeon', params: {room: room.ID, depth: require('./dungeon.js').depthOf(room)}, need: 1};
}


/**
 * Проверка пещер: у героя всегда есть несданное задание на пещеру; сдал - тут же новое
 */
function refreshCave(player) {
    if (!TEST_CAVE || !player.quests || !player.db_id) return;
    if (player.quests.some((quest) => quest.kind === 'dungeon' && quest.state !== 'claimed')) return;

    const cave = makeTestDungeon(allowedRooms(player.level));
    if (!cave) return;

    const levelExp = player.expForNextLevel(),
        reward = {
            exp: Math.max(REWARD_EXP_MIN, Math.round(levelExp * REWARD_EXP)),
            coins: REWARD_COINS * player.level,
        },
        slot = Math.max(-1, ...player.quests.map((quest) => quest.slot)) + 1,
        quest = finish(cave, slot, reward);

    player.quests.push(quest);
    db.createQuest(player.db_id, quest)
        .then((id) => {
            quest.id = id;
            send(player);
        })
        .catch((err) => console.log("Ошибка записи задания на пещеру героя " + player.name, err));
}


function text(quest) {
    const room = ROOM_NAMES[quest.params.room] || quest.params.room;

    switch (quest.kind) {
        case 'kill':
            return 'Убей ' + quest.need + ' ' + (MOB_NAMES[quest.params.mob] || quest.params.mob) + ' (' + room + ')';
        case 'killAny':
            return 'Победи ' + quest.need + ' мобов';
        case 'coins':
            return 'Собери ' + quest.need + ' монет (' + room + ')';
        case 'reach':
            return 'Дойди до комнаты «' + room + '»';
        case 'dungeon':
            return 'Пройди пещеру (' + room + ')';
    }
    return '';
}


function info(quest) {
    return {
        id: quest.id,
        kind: quest.kind,
        text: text(quest),
        room: quest.params.room || null,
        mob: quest.params.mob || null,
        need: quest.need,
        progress: quest.progress,
        state: quest.state,
        reward: quest.reward,
    };
}


function send(player) {
    events.one(player.socket, "quests", "update", {list: player.quests.map(info)});
}


/**
 * Задания из БД при входе: сегодняшние - в игру, старые - до ensureDay
 */
function load(player, rows) {
    player.quests = rows || [];
    player.questsDay = player.quests.length ? player.quests[0].day : null;
    player.questTimer = 0;
    player.questSaveTimer = 0;
}


/**
 * Наступили новые сутки (или заданий еще нет): выданные вчера и не сданные - награду сразу, новые три
 */
function ensureDay(player) {
    const day = today();
    if (player.questsDay === day && player.quests.length) {
        refreshCave(player);
        return;
    }

    const unclaimed = player.quests.filter((quest) => quest.state === 'done');
    unclaimed.forEach((quest) => giveReward(player, quest));
    if (unclaimed.length) {
        player.notice('Награда за вчерашние задания');
        journal.add(player, 'quests-offline', sumRewards(unclaimed));
    }

    const levelExp = player.expForNextLevel();

    player.quests = generate(player.level, player.room_id, levelExp);
    player.questsDay = day;
    send(player);
    journal.add(player, 'quests-new', {});

    const list = player.quests;
    db.deleteQuests(player.db_id)
        .then(() => Promise.all(list.map((quest) => db.createQuest(player.db_id, quest).then((id) => quest.id = id))))
        .then(() => {
            if (player.quests !== list) return;
            // Прогресс, набранный до записи в БД
            list.forEach((quest) => quest.progress && db.updateQuest(quest));
            send(player);
        })
        .catch((err) => {
            console.log("Ошибка записи заданий героя " + player.name, err);
        });
}


/**
 * Событие героя: убил моба, подобрал монеты, вошел в комнату
 * @param player
 * @param event - 'kill' {mob, room}, 'coins' {room, amount}, 'reach' {room}, 'dungeon' {room}
 * @param data
 */
function progress(player, event, data) {
    if (!player.quests) return;

    let changed = false;

    player.quests.forEach((quest) => {
        if (quest.state !== 'active') return;

        let add = 0;
        if (event === 'kill' && quest.kind === 'kill' && quest.params.mob === data.mob && quest.params.room === data.room) add = 1;
        if (event === 'kill' && quest.kind === 'killAny') add = 1;
        if (event === 'coins' && quest.kind === 'coins' && quest.params.room === data.room) add = data.amount;
        if (event === 'reach' && quest.kind === 'reach' && quest.params.room === data.room) add = 1;
        if (event === 'dungeon' && quest.kind === 'dungeon' && quest.params.room === data.room) add = 1;
        if (!add) return;

        quest.progress = Math.min(quest.need, quest.progress + add);
        changed = true;

        if (quest.progress >= quest.need) {
            quest.state = 'done';
            player.notice('Задание выполнено');
            journal.add(player, 'quest-done', {text: text(quest)});
            sound_event.add('level_up', player.room_id, player.x, player.y);
        }

        // Монеты идут часто: пишем пачкой в update, остальное - сразу
        if (quest.kind === 'coins' && quest.state === 'active') quest.dirty = true;
        else save(quest);
    });

    if (changed) send(player);
}


function save(quest) {
    quest.dirty = false;
    if (quest.id) db.updateQuest(quest);
}


function flush(player) {
    (player.quests || []).forEach((quest) => quest.dirty && save(quest));
}


/**
 * Каждый тик героя: смена суток раз в минуту, прогресс по монетам - раз в 5 с
 */
function update(player, step) {
    player.questTimer += step;
    if (player.questTimer >= DAY_CHECK) {
        player.questTimer = 0;
        ensureDay(player);
    }

    player.questSaveTimer += step;
    if (player.questSaveTimer >= SAVE_EVERY) {
        player.questSaveTimer = 0;
        flush(player);
    }
}


function sumRewards(list) {
    return list.reduce((sum, quest) => ({
        exp: sum.exp + ((quest.reward && quest.reward.exp) || 0),
        coins: sum.coins + ((quest.reward && quest.reward.coins) || 0),
        items: sum.items + (quest.reward && quest.reward.item ? 1 : 0),
    }), {exp: 0, coins: 0, items: 0});
}


function giveReward(player, quest) {
    const reward = quest.reward || {};

    if (reward.coins) {
        player.coins_count += reward.coins;
    }

    if (reward.item) {
        const item = items.generate(player.level, player.className);
        if (player.freeCell() !== null) {
            player.pickItem(item);
        }
        else {
            // Инвентарь полон - на землю под ноги
            const room = rooms.get(player.room_id);
            room && room.addItem(player.x + player.width / 2, player.y + 6, item);
        }
    }

    // addExp пишет героя в БД и отмечает изменения
    player.addExp(reward.exp || 0);

    quest.state = 'claimed';
    save(quest);
    balance.addQuest(quest.kind);
}


/**
 * Сдать выполненное задание квестодателю рядом
 */
function claim(player, id) {
    const quest = (player.quests || []).find((it) => it.id === id);
    if (!quest || quest.state !== 'done') return;
    if (!player.findTalker('quests')) return;

    giveReward(player, quest);
    journal.add(player, 'quest-claim', Object.assign({text: text(quest)}, quest.reward));
    sound_event.add('eat_coin_gold', player.room_id, player.x, player.y);
    send(player);

    if (quest.kind === 'dungeon') refreshCave(player);
}


module.exports = {load, ensureDay, progress, update, flush, claim, send, generate, info, today};
