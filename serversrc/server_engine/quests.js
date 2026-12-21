/**
 * Задания героя (этап 7б): берутся у квестодателя (у каждого - задания его комнаты и «дойди»); задания комнаты сдаются только ему, «дойди» и старые без giver - любому.
 * Выданное на сутки доживает до конца суток: начатое, но не сделанное, проваливается, нетронутое пропадает
 */
const db = require('./db.js');
const rooms = require('./rooms.js');
const items = require('./items.js');
const balance = require('./balance.js');
const events = require('./events.js');
const sound_event = require('./sound_event.js');
const journal = require('./journal.js');
const GATE_QUESTS = require('./gatequests.js');

const PEACEFUL = new Set(['prof', 'doc', 'heal', 'mentor']);

const MOB_NAMES = {
    gob: 'гоблинов', skeleton: 'скелетов', juk: 'жуков', gunner: 'стрелков', dead: 'мертвецов', mag: 'магов',
    kroko: 'кроко', koil: 'коилов', darka: 'тёмных', ork: 'орков', elf: 'эльфов', pirat: 'пиратов',
};

const ROOM_NAMES = {
    start: 'Первые шаги', forest: 'Лес', glade: 'Грибной Предел', paradise: 'Лазурный Предел', pandora: 'Пандора', labirint: 'Лабиринт',
    maze: 'Путаница', desert: 'Пустыня', tartar: 'Тартар', hell: 'Ад', sea: 'Море', finish: 'Чистилище',
};

// «Дойди до ...»: название в родительном падеже, без слова «предел»
const ROOM_GENITIVE = {
    start: 'Первых шагов', forest: 'Леса', glade: 'Грибного Предела', paradise: 'Лазурного Предела', pandora: 'Пандоры',
    labirint: 'Лабиринта', maze: 'Путаницы', desert: 'Пустыни', tartar: 'Тартара', hell: 'Ада', sea: 'Моря', finish: 'Чистилища',
};

const KILL_MIN = 8,
    KILL_MAX = 12,
    COINS_PER_TIER = 40,
    // Пещеру предлагают с этого уровня
    DUNGEON_MIN_LEVEL = 3,
    // Сколько сданных и проваленных заданий помним
    HISTORY_MAX = 30,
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

    // Элит и выключенные типы в заданиях «убей» не предлагаем: их мало, десяток не набрать
    const tuned = room.mobs || {};

    return [...new Set(list)].filter((type) => type && !PEACEFUL.has(type) && MOB_NAMES[type] && !(tuned[type] && (tuned[type].elite || tuned[type].off)));
}


// Ступень комнаты по порогу входа: 1, 3, 5, 7, 9 -> 1..5
function tier(room) {
    return Math.max(1, Math.round((room.min_level + 1) / 2));
}


// Виды заданий, которые предлагает квестодатель: по одному каждого вида
const OFFER_KINDS = ['kill', 'commander', 'coins', 'reach', 'dungeon'];


// Комнаты, куда герою можно попасть по уровню
function allowedRooms(level) {
    const allowed = [];
    rooms.each((id, room) => {
        if (room.ID !== 'finish' && !room.instance && room.min_level <= level) allowed.push(room);
    });
    return allowed;
}


// Предложение вида kind от квестодателя комнаты room; null - в этой комнате такого задания нет
function buildOffer(kind, room, level) {
    switch (kind) {
        case 'kill': {
            const mobs = mobTypes(room);
            return mobs.length ? {kind, params: {room: room.ID, mob: pick(mobs), giver: room.ID}, need: random(KILL_MIN, KILL_MAX)} : null;
        }
        case 'commander': {
            // Командиры комнаты: типы, у которых в mobs есть variant
            const types = Object.keys(room.mobs || {}).filter((type) => room.mobs[type].variant && MOB_NAMES[type]);
            return types.length ? {kind, params: {room: room.ID, mob: pick(types), giver: room.ID}, need: 1} : null;
        }
        case 'coins':
            return room.coins_num || room.coins_max_limit ? {kind, params: {room: room.ID, giver: room.ID}, need: COINS_PER_TIER * tier(room)} : null;
        case 'reach': {
            // Только следующие комнаты по лесенке проходов (rooms/gates.js FORWARD): задание - открыть там круг
            const next = require('./rooms/gates.js').FORWARD[room.ID] || [],
                targets = allowedRooms(level).filter((it) => next.includes(it.ID));
            return targets.length ? {kind, params: {room: pick(targets).ID, from: room.ID}, need: 1} : null;
        }
        case 'dungeon':
            return room.cave && level >= DUNGEON_MIN_LEVEL ?
                {kind, params: {room: room.ID, depth: require('./dungeon.js').depthOf(room), giver: room.ID}, need: 1} : null;
    }
    return null;
}


// Такое задание у героя уже взято и не сдано: второго пока не предлагаем
function isTaken(player, kind, room) {
    return player.quests.some((quest) => (quest.state === 'active' || quest.state === 'done') && quest.kind === kind &&
        (kind === 'reach' ? quest.params.from === room.ID : quest.params.room === room.ID));
}


function rewardFor(player) {
    return {
        exp: Math.max(REWARD_EXP_MIN, Math.round(player.expForNextLevel() * REWARD_EXP)),
        coins: REWARD_COINS * player.level,
    };
}


// Награда задания: за пещеру растет с глубиной, вещь - за «убей»
function rewardOf(quest, reward) {
    if (quest.kind === 'dungeon') return {exp: reward.exp * (1 + quest.params.depth), coins: reward.coins * (1 + quest.params.depth)};
    if (quest.kind === 'commander') return {exp: reward.exp * 2, coins: reward.coins * 2, item: true};
    return Object.assign({}, reward, quest.kind === 'kill' ? {item: true} : {});
}


/**
 * Что предлагает квестодатель рядом: список {key, kind, text, ...}. Предложение живет, пока его не взяли
 */
function offersFor(player) {
    const room = rooms.get(player.room_id);
    if (!room || !player.talk || !player.talk.options.includes('quests')) return [];

    player.offers = player.offers || {};
    const slots = player.offers[room.ID] = player.offers[room.ID] || {},
        reward = rewardFor(player);

    return OFFER_KINDS.filter((kind) => !isTaken(player, kind, room)).map((kind) => {
        if (!slots[kind]) slots[kind] = buildOffer(kind, room, player.level);
        const offer = slots[kind];

        return offer && Object.assign(info({id: null, kind, params: offer.params, need: offer.need, progress: 0, state: 'offered',
            reward: rewardOf(offer, reward)}), {key: kind});
    }).filter(Boolean);
}


/**
 * Взять предложенное задание у квестодателя рядом
 */
function accept(player, kind) {
    if (!player.quests || !player.findTalker('quests')) return;

    const room = rooms.get(player.room_id),
        slots = player.offers && player.offers[room.ID],
        offer = slots && slots[kind];

    if (!offer || isTaken(player, kind, room)) return;

    // На его месте через время встанет новое случайное
    delete slots[kind];

    const quest = finish(Object.assign({}, offer), rewardFor(player));
    player.quests.push(quest);
    player.notice('Задание взято');
    send(player);

    db.createQuest(player.db_id, quest)
        .then((id) => {
            quest.id = id;
            // Прогресс, набранный до записи в БД
            if (quest.progress || quest.state !== 'active') db.updateQuest(quest);
            send(player);
        })
        .catch((err) => console.log("Ошибка записи задания героя " + player.name, err));
}


function finish(quest, reward) {
    return Object.assign(quest, {
        day: today(),
        // Порядок заданий - по id, колонка slot не нужна (TINYINT, заданий без лимита)
        slot: 0,
        progress: 0,
        state: 'active',
        reward: rewardOf(quest, reward),
    });
}


function text(quest) {
    const room = ROOM_NAMES[quest.params.room] || quest.params.room;

    switch (quest.kind) {
        case 'kill':
            return 'Убей ' + quest.need + ' ' + (MOB_NAMES[quest.params.mob] || quest.params.mob) + ' (' + room + ')';
        case 'commander':
            return 'Убей командира ' + (MOB_NAMES[quest.params.mob] || quest.params.mob) + ' (' + room + ')';
        case 'killAny':
            return 'Победи ' + quest.need + ' мобов';
        case 'coins':
            return 'Собери ' + quest.need + ' монет (' + room + ')';
        case 'reach':
            return 'Дойди до ' + (ROOM_GENITIVE[quest.params.room] || room);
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
        // Комната квестодателя, у которого сдавать; null - у любого (дойти до комнаты, старые задания)
        giver: quest.params.giver || null,
        depth: quest.params.depth || null,
        mob: quest.params.mob || null,
        need: quest.need,
        progress: quest.progress,
        state: quest.state,
        reward: quest.reward,
        closedAt: quest.closedAt || null,
    };
}


function send(player) {
    events.one(player.socket, "quests", "update", {list: player.quests.map(info), offers: offersFor(player)});
}


/**
 * Задания героя из БД при входе: все, включая сданные и проваленные (история)
 */
function load(player, rows) {
    player.quests = rows || [];
    player.offers = {};
    player.questTimer = 0;
    player.questSaveTimer = 0;
}


// Из истории оставляем последние HISTORY_MAX сданных и проваленных
function prune(player) {
    const closed = player.quests.filter((quest) => quest.state === 'claimed' || quest.state === 'failed')
            .sort((a, b) => (a.closedAt || 0) - (b.closedAt || 0) || (a.id || 0) - (b.id || 0)),
        extra = closed.slice(0, Math.max(0, closed.length - HISTORY_MAX));

    if (!extra.length) return;

    player.quests = player.quests.filter((quest) => !extra.includes(quest));
    db.deleteQuestRows(extra.map((quest) => quest.id).filter(Boolean));
}


/**
 * Конец суток: невзятое пропало само, а взятое вчера - несданное выполненное награждается, начатое проваливается,
 * нетронутое (прогресс 0) просто пропадает
 */
function ensureDay(player) {
    const day = today(),
        old = player.quests.filter((quest) => quest.day !== day && (quest.state === 'active' || quest.state === 'done'));

    if (!old.length) return;

    const unclaimed = old.filter((quest) => quest.state === 'done');
    unclaimed.forEach((quest) => giveReward(player, quest));
    if (unclaimed.length) {
        player.notice('Награда за вчерашние задания');
        journal.add(player, 'quests-offline', sumRewards(unclaimed));
    }

    const failed = old.filter((quest) => quest.state === 'active' && quest.progress > 0),
        untouched = old.filter((quest) => quest.state === 'active' && !quest.progress);

    failed.forEach((quest) => {
        quest.state = 'failed';
        quest.closedAt = Date.now();
        save(quest);
        journal.add(player, 'quest-fail', {text: text(quest)});
    });
    if (failed.length) player.notice('Не выполнено заданий: ' + failed.length);

    player.quests = player.quests.filter((quest) => !untouched.includes(quest));
    db.deleteQuestRows(untouched.map((quest) => quest.id).filter(Boolean));

    prune(player);
    send(player);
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
        if (event === 'kill' && quest.kind === 'commander' && data.commander && quest.params.mob === data.mob && quest.params.room === data.room) add = 1;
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


/**
 * Активные задания, которые засчитаются за убийство этого моба (для рамки цели)
 */
function forTarget(player, npc) {
    if (!player.quests || !npc || npc.level == null) return [];

    return player.quests.filter((quest) => {
        if (quest.state !== 'active') return false;

        const params = quest.params || {};
        if (quest.kind === 'killAny') return true;
        if (quest.kind === 'kill' && params.mob === npc.family && params.room === npc.room_id) return true;
        if (quest.kind === 'commander' && npc.variant && params.mob === npc.family && params.room === npc.room_id) return true;
        return false;
    }).map((quest) => {
        const data = info(quest);
        return {id: data.id, kind: data.kind, text: data.text, progress: data.progress, need: data.need};
    });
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
    quest.closedAt = Date.now();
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
    // Убить, собрать, пройти пещеру сдаются только тому, кто дал
    if (quest.params.giver && quest.params.giver !== player.room_id) return;

    giveReward(player, quest);
    // Первые задания предела открывают проход вперед (gatequests.js)
    if (quest.params.giver && GATE_QUESTS[quest.params.giver]) player.addGateClaim(quest.params.giver);
    journal.add(player, 'quest-claim', Object.assign({text: text(quest)}, quest.reward));
    sound_event.add('eat_coin_gold', player.room_id, player.x, player.y);
    prune(player);
    send(player);
}


module.exports = {load, ensureDay, progress, update, flush, claim, accept, send, info, today, offersFor, forTarget};
