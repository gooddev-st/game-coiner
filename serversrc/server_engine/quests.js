/**
 * Задания героя (этап 7б): берутся у квестодателя (у каждого - задания его комнаты и одноразовое «пробуди круг»); задания комнаты сдаются только ему, «пробуди круг» и старые без giver - любому.
 * Выданное на сутки доживает до конца суток: начатое, но не сделанное, проваливается, нетронутое пропадает
 */
const db = require('./db.js');
const rooms = require('./rooms.js');
const items = require('./items.js');
const quest_items = require('./quest_items.js');
const balance = require('./balance.js');
const events = require('./events.js');
const sound_event = require('./sound_event.js');
const journal = require('./journal.js');
const seals = require('./seals.js');
const weekly = require('./weekly.js');
const achievements = require('./achievements.js');
const ranks = require('./ranks.js');
const shop = require('./shop.js');
const lore = require('./lore.js');

const PEACEFUL = new Set(['prof', 'doc', 'heal', 'mentor']);

const MOB_NAMES = {
    gob: 'гоблинов', skeleton: 'скелетов', juk: 'жуков', gunner: 'стрелков', dead: 'мертвецов', mag: 'магов',
    kroko: 'кроко', koil: 'коилов', darka: 'тёмных', ork: 'орков', elf: 'эльфов', pirat: 'пиратов',
};

const ROOM_NAMES = {
    start: 'Срединье', forest: 'Ванолесье', glade: 'Свартгорье', paradise: 'Альвозерье', pandora: 'Иотунград', labirint: 'Ниддавелье',
    maze: 'Нифелье', desert: 'Гиннунга', tartar: 'Хельград', hell: 'Муспель', sea: 'Асград', finish: 'Гьялларброд',
};

// «Пробуди круг в ...»: название в предложном падеже
const ROOM_PREPOSITIONAL = {
    start: 'Срединье', forest: 'Ванолесье', glade: 'Свартгорье', paradise: 'Альвозерье', pandora: 'Иотунграде',
    labirint: 'Ниддавелье', maze: 'Нифелье', desert: 'Гиннунге', tartar: 'Хельграде', hell: 'Муспеле', sea: 'Асграде', finish: 'Гьялларброде',
};

// Куда ведут врата вперед (винительный падеж с предлогом) для задания-цепочки
const ROOM_TO = {
    start: 'в Срединье', forest: 'в Ванолесье', glade: 'в Свартгорье', paradise: 'в Альвозерье', pandora: 'в Иотунград',
    labirint: 'в Ниддавелье', maze: 'в Нифелье', desert: 'в Гиннунгу', tartar: 'в Хельград', hell: 'в Муспель', sea: 'в Асград', finish: 'в Гьялларброд',
};

// Сюжетная цепочка: задания открываются по одному, следующее видно, но заблокировано,
// пока не сдано предыдущее и не набран нужный уровень. В начале Срединья - обучающие шаги
const STORY = {
    start: [
        {key: 'hunt', kind: 'kill', title: 'Пепел у порога', mob: 'gob', need: 3},
        {key: 'steps', kind: 'killAny', title: 'Первые шаги', need: 5,
            desc: 'Гоблины и другие твари Срединья не ждут. Победи пятерых врагов в любом пределе — так ты привыкнешь к бою.',
            doneDesc: 'Отлично, ты победил пятерых врагов! Теперь ты готов к настоящим схваткам.'},
        {key: 'coins', kind: 'coins', title: 'Угли для нового Древа', need: 40},
        {key: 'sharpen', kind: 'sharpen', title: 'Острый клинок', need: 1,
            desc: 'Загляни в лавку к Яромиру и заточи своё оружие: каждый уровень заточки добавляет урона. Простое оружие твоего класса уже надето на героя; если его нет — новое падает с мобов.',
            doneDesc: 'Отлично, ты заточил оружие! Теперь каждый удар будет сильнее.'},
        {key: 'secret', kind: 'dungeon', title: 'Первый костёр', need: 1},
        {key: 'ears', kind: 'collect', item: 'gob_ear', title: 'Гоблинские уши', need: 5,
            desc: 'Гоблины из полых холмов всё ещё шастают к лагерю. Принеси пять ушей — по ним видно, сколько тварей вышло из нор.',
            doneDesc: 'Отлично, ты принёс гоблинские уши! Теперь видно, сколько тварей вышло из нор.'},
    ],
    forest: [
        {key: 'hunt', kind: 'kill', title: 'Курганы под лесом', mob: 'skeleton', need: 10},
        {key: 'coins', kind: 'coins', title: 'Лесная дань', need: 40},
        {key: 'secret', kind: 'dungeon', title: 'Старый курган', need: 1},
        {key: 'skull', kind: 'collect', item: 'skeleton_commander_skull', title: 'Череп вожака', need: 1,
            desc: 'Скелеты поднялись не сами по себе: командир в рогатом шлеме знает больше остальных. Добудь его череп — он укажет, кто потревожил могилы.',
            doneDesc: 'Отлично, ты добыл череп вожака! Теперь он укажет, кто потревожил могилы.'},
    ],
    glade: [
        {key: 'hunt', kind: 'kill', title: 'Гоблинские копи', mob: 'gob', need: 10},
        {key: 'coins', kind: 'coins', title: 'Кристальная пыль', need: 80},
        {key: 'secret', kind: 'dungeon', title: 'Грибные копи', need: 1},
    ],
    paradise: [
        {key: 'hunt', kind: 'kill', title: 'Погасшие линзы', mob: 'juk', need: 10},
        {key: 'coins', kind: 'coins', title: 'Светлые дары', need: 120},
        {key: 'secret', kind: 'dungeon', title: 'Светлые тропы', need: 1},
    ],
    pandora: [
        {key: 'hunt', kind: 'commander', title: 'Запретный ящик', mob: 'gunner', need: 1},
        {key: 'coins', kind: 'coins', title: 'Сокровища великанов', need: 160},
        {key: 'secret', kind: 'dungeon', title: 'Великаний тайник', need: 1},
    ],
    labirint: [
        {key: 'hunt', kind: 'rank', title: 'Чужая мастерская', mob: 'gob_leader', need: 3},
        {key: 'coins', kind: 'coins', title: 'Оброк кузниц', need: 200},
        {key: 'secret', kind: 'dungeon', title: 'Подгорные кузницы', need: 1},
    ],
    maze: [
        {key: 'hunt', kind: 'rank', title: 'Туман без карты', mob: 'skeleton_reaper', need: 4},
        {key: 'coins', kind: 'coins', title: 'Туманная подать', need: 240},
        {key: 'secret', kind: 'dungeon', title: 'Туманный лабиринт', need: 1},
    ],
    desert: [
        {key: 'hunt', kind: 'rank', title: 'Высохшее дно', mob: 'kroko_devourer', need: 4},
        {key: 'coins', kind: 'coins', title: 'Пепел старого дна', need: 280},
        {key: 'secret', kind: 'dungeon', title: 'Дно между уделами', need: 1},
    ],
    tartar: [
        {key: 'hunt', kind: 'rank', title: 'Костяная тюрьма', mob: 'mag_archmage', need: 3},
        {key: 'coins', kind: 'coins', title: 'Монеты мёртвых', need: 320},
        {key: 'secret', kind: 'dungeon', title: 'Тюрьма мёртвых', need: 1},
    ],
    hell: [
        {key: 'hunt', kind: 'rank', title: 'Плавильня', mob: 'koil_flame', need: 4},
        {key: 'coins', kind: 'coins', title: 'Угли плавильни', need: 360},
        {key: 'secret', kind: 'dungeon', title: 'Плавильня Сурта', need: 1},
    ],
    sea: [
        {key: 'hunt', kind: 'rank', title: 'Последний берег', mob: 'darka_witch', need: 4},
        {key: 'coins', kind: 'coins', title: 'Последняя дань', need: 400},
        {key: 'secret', kind: 'dungeon', title: 'Пещера под Вигридом', need: 1},
    ],
};

const KILL_MIN = 8,
    KILL_MAX = 12,
    RANK_KILL_MIN = 3,
    RANK_KILL_MAX = 5,
    COINS_PER_TIER = 40,
    // Пещеру предлагают с этого уровня
    DUNGEON_MIN_LEVEL = 3,
    // Сколько сданных и проваленных заданий помним
    HISTORY_MAX = 30,
    // Награда: доля шага текущего уровня (этап 21) и монеты за уровень героя
    REWARD_EXP = 0.10,
    REWARD_EXP_MIN = 20,
    REWARD_COINS = 10,
    // Лимит сдач: 3 подряд, дальше каждая следующая не чаще раза в 5 минут (этап 21)
    QUEST_FREE_CLAIMS = 3,
    QUEST_CLAIM_COOLDOWN = 5 * 60 * 1000,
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


// Ступень комнаты по порогу входа (этап 21): входы 1..20 с шагом ~2 -> 1..10
function tier(room) {
    return 1 + Math.floor((room.min_level - 1) / 2);
}


// Виды заданий, которые предлагает квестодатель: по одному каждого вида.
// Сначала особые задания (пещера, командир, ранг), ниже — повторяемые на мобов и монеты
const OFFER_KINDS = ['dungeon', 'commander', 'rank', 'kill', 'collect', 'coins'];
// Повторяемые задания: только они расходуют лимит появления у квестодателя
const REPEATABLE_KINDS = new Set(['kill', 'commander', 'rank', 'coins', 'dungeon', 'collect']);


// Предложение вида kind от квестодателя комнаты room; null - в этой комнате такого задания нет
function buildOffer(kind, room, player) {
    const level = player.level;

    switch (kind) {
        case 'kill': {
            const mobs = mobTypes(room);
            return mobs.length ? {kind, params: {room: room.ID, mob: pick(mobs), giver: room.ID}, need: random(KILL_MIN, KILL_MAX)} : null;
        }
        case 'collect': {
            const list = [];
            mobTypes(room).forEach((family) => {
                const def = quest_items.commonForFamily(family);
                if (def && !list.includes(def.id)) list.push(def.id);
            });
            return list.length ? {kind, params: {room: room.ID, item: pick(list), giver: room.ID}, need: random(KILL_MIN, KILL_MAX)} : null;
        }
        case 'commander': {
            // Командиры комнаты: типы, у которых в mobs есть variant
            const types = Object.keys(room.mobs || {}).filter((type) => room.mobs[type].variant && MOB_NAMES[type]);
            return types.length ? {kind, params: {room: room.ID, mob: pick(types), giver: room.ID}, need: 1} : null;
        }
        case 'rank': {
            // Ранги комнаты: все виды из mobs[семья].ranks, которые реально могут родиться
            const kinds = [];
            Object.keys(room.mobs || {}).forEach((family) => {
                const list = (room.mobs[family] && room.mobs[family].ranks) || [];
                list.forEach((entry) => {
                    if (!entry || !entry.kind || !ranks.get(entry.kind) || entry.weight === 0 || kinds.includes(entry.kind)) return;
                    kinds.push(entry.kind);
                });
            });
            return kinds.length ? {kind, params: {room: room.ID, mob: pick(kinds), giver: room.ID}, need: random(RANK_KILL_MIN, RANK_KILL_MAX)} : null;
        }
        case 'coins':
            return room.coins_num || room.coins_max_limit ? {kind, params: {room: room.ID, giver: room.ID}, need: COINS_PER_TIER * tier(room)} : null;
        case 'dungeon':
            return room.cave && level >= DUNGEON_MIN_LEVEL ?
                {kind, params: {room: room.ID, depth: require('./dungeon.js').depthOf(room), giver: room.ID}, need: 1} : null;
    }
    return null;
}


// Текст задания для окна подробностей: у сюжетных - фрагмент предания, у обучающих - свой
function storyDesc(task, room) {
    const chapter = lore.CHAPTERS[room.ID];

    return task.desc || (chapter && chapter[task.key]) || '';
}


// Текст квестодателя после выполнения задания
function storyDoneDesc(quest) {
    if (quest.params.doneDesc) return quest.params.doneDesc;

    const chapter = lore.CHAPTERS[quest.params.room],
        task = (STORY[quest.params.room] || []).find((it) => it.key === quest.params.story);

    return task && task.doneDesc || (chapter && chapter[quest.params.story + 'Done']) || '';
}


// Сюжетное задание удела: охота, тайна (пещера) или сбор монет
function storyOffer(task, room) {
    const params = {room: room.ID, giver: room.ID, story: task.key, title: task.title, desc: storyDesc(task, room)};

    if (task.mob) params.mob = task.mob;
    if (task.item) params.item = task.item;
    const doneDesc = storyDoneDesc({params: {room: room.ID, story: task.key}});
    if (doneDesc) params.doneDesc = doneDesc;
    if (task.kind === 'dungeon') params.depth = require('./dungeon.js').depthOf(room);

    return {kind: task.kind, params, need: task.need};
}


// Сюжетное задание уже взято (или сдано): второго такого же не предлагаем
function isStoryTaken(player, room, task) {
    return (player.quests || []).some((quest) => quest.params && quest.params.story === task.key && quest.params.room === room.ID &&
        (quest.state === 'active' || quest.state === 'done' || quest.state === 'claimed'));
}


// Сюжетное задание сдано окончательно
function isStoryClaimed(player, room, task) {
    return (player.quests || []).some((quest) => quest.params && quest.params.story === task.key && quest.params.room === room.ID &&
        quest.state === 'claimed');
}


function storyMinLevel(task) {
    return task.minLevel || (task.kind === 'dungeon' ? DUNGEON_MIN_LEVEL : 1);
}


// Почему сюжетное задание пока нельзя взять: null - можно
function storyLock(player, room, task) {
    const tasks = STORY[room.ID] || [],
        index = tasks.indexOf(task);

    for (let i = index - 1; i >= 0; i--) {
        if (!isStoryClaimed(player, room, tasks[i])) return 'Сначала сдай «' + tasks[i].title + '»';
    }

    const min = storyMinLevel(task);
    if (player.level < min) return 'Нужен ' + min + '-й уровень';

    return null;
}


// Сюжет пройден: побежден Хранитель Асграда
function storyComplete(player) {
    return !!(seals.mask(player, 'sea') & seals.GUARDIAN);
}


function sealCount(player, room_id) {
    const mask = seals.mask(player, room_id);

    return (mask & seals.HUNT ? 1 : 0) + (mask & seals.SECRET ? 1 : 0) + (mask & seals.SHARDS ? 1 : 0);
}


function gateTitle(quest) {
    return 'Пройди через врата ' + (ROOM_TO[quest.params.to] || quest.params.to);
}


// Обучающее задание: пока герой не объединял, а в сумке набралось на объединение
function mergeOffer(player) {
    if (player.merged || player.quests.some((quest) => quest.kind === 'merge')) return null;

    const counts = {};
    const ready = player.items.some((item) => !item.trophy && !item.equipped && !item.companionEquipped && item.rarity <= shop.MERGE.maxRarity &&
        (counts[item.rarity] = (counts[item.rarity] || 0) + 1) >= shop.MERGE.count);

    return ready ? {kind: 'merge', params: {}, need: 1} : null;
}


function mergeCard(player, offer, reward) {
    return Object.assign(info({id: null, kind: 'merge', params: offer.params, need: offer.need, progress: 0, state: 'offered',
        reward: rewardOf(offer, reward)}, player), {key: 'merge'});
}


// Такое задание у героя уже взято и не сдано: второго пока не предлагаем
function isTaken(player, kind, room) {
    return player.quests.some((quest) => !quest.params.week && (quest.state === 'active' || quest.state === 'done') && quest.kind === kind &&
        quest.params.room === room.ID);
}


function rewardFor(player) {
    return {
        exp: Math.max(REWARD_EXP_MIN, Math.round(player.expForNextLevel() * REWARD_EXP)),
        coins: REWARD_COINS * player.level,
    };
}


// Награда задания: за пещеру растет с глубиной, вещь - за «убей»
function rewardOf(quest, reward) {
    if (quest.kind === 'merge') return {exp: 0, coins: reward.coins};
    if (quest.kind === 'dungeon') return {exp: reward.exp * (1 + quest.params.depth), coins: reward.coins * (1 + quest.params.depth)};
    if (quest.kind === 'commander' || quest.kind === 'rank') return {exp: reward.exp * 2, coins: reward.coins * 2, item: true};
    return Object.assign({}, reward, quest.kind === 'kill' || quest.kind === 'collect' ? {item: true} : {});
}


/**
 * Что предлагает квестодатель рядом: список {key, kind, text, ...}. Предложение живет, пока его не взяли
 */
function offersFor(player) {
    const room = rooms.get(player.room_id);
    if (!room || !player.talk || !player.talk.options.includes('quests')) return [];

    player.offers = player.offers || {};

    const merge = mergeOffer(player),
        slots = player.offers[room.ID] = player.offers[room.ID] || {};
    if (merge) slots.merge = merge;
    else delete slots.merge;

    const reward = rewardFor(player),
        // После 3 заданий подряд новое у этого квестодателя появляется не раньше чем через 5 минут
        blocked = Date.now() < offerNextAt(player, room.ID),
        list = [];

    if (merge) list.push(mergeCard(player, merge, reward));

    // Задания через врата больше не предлагаются: до финала у квестодателя только сюжетные задания
    delete slots.gate;

    // Сюжетная цепочка удела: показываем текущее задание и следующее за ним,
    // следующее нельзя взять, пока не сдано предыдущее или не хватает уровня
    Object.keys(slots).forEach((key) => {
        if (key.startsWith('story_')) delete slots[key];
    });

    const story = STORY[room.ID] || [],
        first = story.findIndex((task) => !isStoryClaimed(player, room, task)),
        addStory = (task) => {
            const key = 'story_' + task.key,
                locked = storyLock(player, room, task),
                offer = storyOffer(task, room);

            if (!locked) slots[key] = offer;
            list.push(Object.assign(info({id: null, kind: offer.kind, params: offer.params, need: offer.need, progress: 0, state: 'offered',
                reward: rewardOf(offer, reward)}, player), {key, locked}));
        };

    if (first >= 0) {
        const nextFree = (from) => story.findIndex((task, i) => i > from &&
            !isStoryClaimed(player, room, task) && !isStoryTaken(player, room, task));

        if (isStoryTaken(player, room, story[first])) {
            const next = nextFree(first);
            if (next >= 0) addStory(story[next]);
        }
        else {
            addStory(story[first]);
            const next = nextFree(first);
            if (next >= 0) addStory(story[next]);
        }
    }

    // Повторяемые задания открываются после победы над Хранителем Асграда
    if (storyComplete(player)) {
        OFFER_KINDS.filter((kind) => !isTaken(player, kind, room)).forEach((kind) => {
            // Уже появившиеся предложения остаются; новые повторяемые не создаем, пока идет пауза
            if (!slots[kind] && (!REPEATABLE_KINDS.has(kind) || !blocked)) slots[kind] = buildOffer(kind, room, player);
            const offer = slots[kind];

            if (offer) list.push(Object.assign(info({id: null, kind, params: offer.params, need: offer.need, progress: 0, state: 'offered',
                reward: rewardOf(offer, reward)}, player), {key: kind}));
        });
    }

    return list;
}


/**
 * Взять предложенное задание у квестодателя рядом
 */
function accept(player, kind) {
    if (!player.quests || !player.findTalker('quests')) return;

    const room = rooms.get(player.room_id),
        slots = player.offers && player.offers[room.ID],
        offer = slots && slots[kind];

    if (!offer) return;
    if (offer.params.story) {
        const task = (STORY[room.ID] || []).find((it) => it.key === offer.params.story);
        if (!task || isStoryTaken(player, room, task) || storyLock(player, room, task)) return;
    }
    else if (isTaken(player, offer.kind, room)) return;
    // На его месте через время встанет новое случайное
    delete slots[kind];

    if (offer.params.story === 'sharpen' && player.ensureStarterWeapon) player.ensureStarterWeapon();

    const quest = finish(Object.assign({}, offer), rewardFor(player));
    player.quests.push(quest);
    player.notice('Задание взято');
    if (quest.kind === 'collect') refreshCollect(player);
    send(player);

    create(player, quest);
}


function create(player, quest) {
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


function text(quest, player) {
    const body = textBody(quest, player);

    return quest.params.title ? '«' + quest.params.title + '»: ' + body : body;
}


function textBody(quest, player) {
    const room = ROOM_NAMES[quest.params.room] || quest.params.room;

    if (quest.params.week) return weekly.text(quest, MOB_NAMES[quest.params.mob] || quest.params.mob, room);

    switch (quest.kind) {
        case 'kill':
            return 'Убей ' + quest.need + ' ' + (MOB_NAMES[quest.params.mob] || quest.params.mob) + ' (' + room + ')';
        case 'commander':
            return 'Убей командира ' + (MOB_NAMES[quest.params.mob] || quest.params.mob) + ' (' + room + ')';
        case 'rank': {
            const rank = ranks.get(quest.params.mob);
            return 'Убей ' + quest.need + ' ' + ((rank && rank.genitive) || quest.params.mob) + ' (' + room + ')';
        }
        case 'collect': {
            const def = quest_items.get(quest.params.item) || {name: quest.params.item, collect: quest.params.item};
            if (quest.params.story) {
                return 'Добудь ' + (def.object || def.name.toLowerCase()) + (quest.need > 1 ? ' ×' + quest.need : '') + ' (' + room + ')';
            }
            return 'Собери ' + quest.need + ' ' + (def.collect || def.name.toLowerCase()) + ' (' + room + ')';
        }
        case 'killAny':
            return 'Победи ' + quest.need + ' мобов';
        case 'coins':
            return 'Собери ' + quest.need + ' монет (' + room + ')';
        case 'merge':
            return 'Объедини 3 вещи в лавке';
        case 'sharpen':
            return 'Заточи оружие ' + quest.need + ' раз в лавке';
        case 'reach':
            return 'Пробуди круг в ' + (ROOM_PREPOSITIONAL[quest.params.room] || room);
        case 'dungeon':
            return 'Пройди пещеру (' + room + ')';
        case 'gate': {
            if (!player || quest.state !== 'active' || (seals.mask(player, quest.params.room) & seals.GUARDIAN)) return gateTitle(quest);

            const count = sealCount(player, quest.params.room);
            return count < 3 ? 'Собери руны предела (' + room + '): ' + count + '/3' :
                'Войди во врата (' + room + ') и победи хранителя';
        }
    }
    return '';
}


// Вещь-награда: заранее создаем одну и ту же вещь, чтобы ее можно было показать до сдачи
function rewardItem(quest, player) {
    const reward = quest.reward;
    if (!reward || !reward.item) return null;
    if (typeof reward.item === 'object') return reward.item;

    const item = items.generate(player.level, player.className, reward.rarity);
    reward.item = item;
    if (quest.id) save(quest);
    return item;
}


// Награда для клиента: вещь показываем в том же виде, что и в сумке
function clientReward(reward) {
    if (!reward) return reward;
    const result = Object.assign({}, reward);
    if (result.item && typeof result.item === 'object') result.item = items.info(result.item);
    return result;
}


function info(quest, player) {
    let need = quest.need,
        progress = quest.progress;

    // Взятое задание уже со своей вещью-наградой (и старая запись без нее - создаем сейчас)
    if (player && (quest.state === 'active' || quest.state === 'done')) rewardItem(quest, player);

    // У задания через врата прогресс на лету: число печатей, затем ожидание перехода
    if (quest.kind === 'gate' && quest.state === 'active' && player) {
        if (!(seals.mask(player, quest.params.room) & seals.GUARDIAN)) {
            const count = sealCount(player, quest.params.room);
            if (count < 3) {
                need = 3;
                progress = count;
            }
            else {
                need = 1;
                progress = 0;
            }
        }
    }

    return {
        id: quest.id,
        kind: quest.kind,
        text: text(quest, player),
        desc: quest.params.desc || (quest.params.story && ROOM_NAMES[quest.params.room] &&
            lore.CHAPTERS[quest.params.room] && lore.CHAPTERS[quest.params.room][quest.params.story]) || '',
        // Текст квестодателя, когда задание выполнено и ждет сдачи (название задания не меняется)
        doneDesc: quest.state === 'done' ? storyDoneDesc(quest) : '',
        room: quest.params.room || null,
        // Комната квестодателя, у которого сдавать; null - у любого (дойти до комнаты, старые задания)
        giver: quest.params.giver || null,
        depth: quest.params.depth || null,
        mob: quest.params.mob || null,
        need: need,
        progress: progress,
        state: quest.state,
        reward: clientReward(quest.reward),
        closedAt: quest.closedAt || null,
        // Недельное: 1 - охота, 2 - сбор, 3 - испытание
        week: quest.params.week ? quest.slot : undefined,
        // Задание этой недели: сданное остается в блоке «На неделю»
        weekNow: isThisWeek(quest) ? 1 : undefined,
    };
}


// Лимит появления заданий у квестодателя (этап 21): по герою и комнате квестодателя
function limitFor(player, room_id) {
    player.questLimits = player.questLimits || {};

    if (!player.questLimits[room_id]) player.questLimits[room_id] = {claims: 0, lastClaimAt: 0};

    return player.questLimits[room_id];
}


// Когда у квестодателя снова появится новое задание (0 - паузы нет)
function offerNextAt(player, room_id) {
    const limit = limitFor(player, room_id);

    return limit.claims >= QUEST_FREE_CLAIMS ? limit.lastClaimAt + QUEST_CLAIM_COOLDOWN : 0;
}


function limitInfo(player) {
    return {nextAt: offerNextAt(player, player.room_id)};
}


function send(player) {
    events.one(player.socket, "quests", "update", {list: player.quests.map((quest) => info(quest, player)), offers: offersFor(player), limit: limitInfo(player), weekEnds: weekly.endsAt()});
    player.sendWalls && player.sendWalls();
}


/**
 * Задания героя из БД при входе: все, включая сданные и проваленные (история)
 */
function isStory(quest) {
    return !!(quest.params && quest.params.story);
}


function load(player, rows, limits) {
    // Незавершенные «Пробуди круг в ...» больше не нужны: спящий круг показывает клиент
    player.quests = (rows || []).filter((quest) => !(quest.kind === 'reach' && quest.state === 'active'));
    // Сюжетные задания не сгорают: ранее проваленные возвращаем в работу, если эта задача цепочки ещё не сдана
    player.quests.filter((quest) => isStory(quest) && quest.state === 'failed' && (STORY[quest.params.room] || []).some((task) => task.key === quest.params.story))
        .forEach((quest) => {
            const busy = player.quests.some((other) => other !== quest && isStory(other) && other.params.room === quest.params.room &&
                other.params.story === quest.params.story && (other.state === 'active' || other.state === 'done' || other.state === 'claimed'));
            if (busy) return;
            quest.state = quest.progress >= quest.need ? 'done' : 'active';
            quest.closedAt = null;
            save(quest);
        });
    player.offers = {};
    player.questLimits = Object.assign({}, limits || {});
    player.questTimer = 0;
    player.questSaveTimer = 0;
}


function isThisWeek(quest) {
    return !!quest.params.week && quest.day === weekly.week();
}


// Из истории оставляем последние HISTORY_MAX сданных и проваленных
function prune(player) {
    const closed = player.quests.filter((quest) => (quest.state === 'claimed' || quest.state === 'failed') && !isThisWeek(quest) &&
            !(quest.params && quest.params.story))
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
        // Сюжетные задания не сгорают вовсе; старая цепочка через врата не сгорает, пока не выполнена
        old = player.quests.filter((quest) => !isStory(quest) && !quest.params.week && quest.day !== day && (quest.state === 'active' || quest.state === 'done') &&
            !((quest.kind === 'gate' || quest.kind === 'merge') && quest.state === 'active'));

    // Неделя раньше суток: иначе очистка истории могла бы убрать сданные недельные до награды за все три
    ensureWeek(player);
    if (old.length) closeOld(player, old);
}


// Новая неделя: прошлые недельные закрываются как дневные, недостающие появляются
function ensureWeek(player) {
    const old = player.quests.filter((quest) => quest.params.week && !isThisWeek(quest) && (quest.state === 'active' || quest.state === 'done'));
    if (old.length) closeOld(player, old, true);

    if (player.level < weekly.MIN_LEVEL) return;

    const added = weekly.SLOTS.filter((slot) => !player.quests.some((quest) => isThisWeek(quest) && quest.slot === slot))
        .map((slot) => weekly.build(slot, player, mobTypes, tier)).filter(Boolean);
    if (!added.length) return;

    added.forEach((quest) => {
        player.quests.push(quest);
        create(player, quest);
    });
    send(player);
}


function closeOld(player, old, week) {
    // Сюжетные задания не закрываются и не сгорают ни при каком вызове
    old = old.filter((quest) => !isStory(quest));
    if (!old.length) return;

    const unclaimed = old.filter((quest) => quest.state === 'done');
    unclaimed.forEach((quest) => giveReward(player, quest));
    if (unclaimed.length) {
        player.notice(week ? 'Награда за прошлую неделю' : 'Награда за вчерашние задания');
        journal.add(player, 'quests-offline', Object.assign(sumRewards(unclaimed), week ? {week: 1} : {}));
    }

    const failed = old.filter((quest) => quest.state === 'active' && quest.progress > 0),
        untouched = old.filter((quest) => quest.state === 'active' && !quest.progress);

    failed.forEach((quest) => {
        quest.state = 'failed';
        quest.closedAt = Date.now();
        save(quest);
        journal.add(player, 'quest-fail', Object.assign({text: text(quest)}, week ? {week: 1} : {}));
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
 * @param event - 'kill' {mob, room}, 'coins' {room, amount}, 'dungeon' {room}, 'merge' {}, 'elite-kill', 'claim', 'sharpen'
 * @param data
 */
function progress(player, event, data) {
    if (!player.quests) return;

    let changed = false;

    player.quests.forEach((quest) => {
        if (quest.state !== 'active') return;

        const daily = !quest.params.week;
        let add = daily ? 0 : weekly.gain(quest, event, data);
        if (daily && event === 'kill' && quest.kind === 'kill' && quest.params.mob === data.mob && quest.params.room === data.room) add = 1;
        if (event === 'kill' && quest.kind === 'killAny') add = 1;
        if (event === 'kill' && quest.kind === 'commander' && data.commander && quest.params.mob === data.mob && quest.params.room === data.room) add = 1;
        if (event === 'kill' && quest.kind === 'rank' && data.rank && quest.params.mob === data.rank && quest.params.room === data.room) add = 1;
        if (daily && event === 'coins' && quest.kind === 'coins' && quest.params.room === data.room) add = data.amount;
        if (event === 'dungeon' && quest.kind === 'dungeon' && quest.params.room === data.room) add = 1;
        if (event === 'merge' && quest.kind === 'merge') add = 1;
        if (event === 'sharpen' && quest.kind === 'sharpen') add = 1;
        if (event === 'gate' && quest.kind === 'gate' && quest.params.room === data.room && quest.params.to === data.to) add = 1;
        if (!add) return;

        quest.progress = Math.min(quest.need, quest.progress + add);
        changed = true;

        if (quest.progress >= quest.need) {
            quest.state = 'done';
            player.notice(daily ? 'Задание выполнено' : 'Недельное задание выполнено');
            journal.add(player, 'quest-done', {text: text(quest)});
            if (quest.kind !== 'dungeon') sound_event.add('level_up', player.room_id, player.x, player.y);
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
        if (quest.kind === 'killAny' || (quest.kind === 'elite' && (npc.elite || npc.boss))) return true;
        if (quest.kind === 'kill' && params.mob === npc.family && params.room === npc.room_id) return true;
        if (quest.kind === 'commander' && npc.variant && params.mob === npc.family && params.room === npc.room_id) return true;
        if (quest.kind === 'rank' && npc.rank && params.mob === npc.rank && params.room === npc.room_id) return true;
        return false;
    }).map((quest) => {
        const data = info(quest, player);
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


// item - готовая вещь; число - создать вещь редкости не ниже этой
function giveItem(player, item) {
    if (typeof item === 'number') item = items.generate(player.level, player.className, item);

    if (player.freeCell() !== null) {
        player.pickItem(item);
        return;
    }

    // Инвентарь полон - на землю под ноги
    const room = rooms.get(player.room_id);
    room && room.addItem(player.x + player.width / 2, player.y + 6, item);
}


function giveReward(player, quest) {
    const reward = quest.reward || {};

    if (reward.coins) {
        player.coins_count += reward.coins;
    }

    if (reward.item) {
        // Та же вещь, что показывалась в награде; старая запись без вещи - создаем
        giveItem(player, rewardItem(quest, player) || items.generate(player.level, player.className, reward.rarity));
    }

    // addExp пишет героя в БД и отмечает изменения
    player.addExp(reward.exp || 0);

    quest.state = 'claimed';
    quest.closedAt = Date.now();
    save(quest);
    balance.addQuest((quest.params.week ? 'week-' : '') + quest.kind);

    // Все три задания недели сданы - эпическая вещь
    if (quest.params.week && player.quests.filter((it) => it.params.week && it.day === quest.day && it.state === 'claimed').length === weekly.SLOTS.length) {
        giveItem(player, 2);
        player.notice('Все задания недели сданы: эпическая вещь!', 4);
        journal.add(player, 'week-done', {});
        achievements.event(player, 'week');
    }
}


/**
 * Сдать выполненное задание квестодателю рядом
 */
function claim(player, id) {
    const quest = (player.quests || []).find((it) => it.id === id);
    if (!quest) return;
    if (quest.kind === 'collect') refreshCollect(player);
    if (quest.state !== 'done') return;
    if (!player.findTalker('quests')) return;
    // Убить, собрать, пройти пещеру сдаются только тому, кто дал
    if (quest.params.giver && quest.params.giver !== player.room_id) return;

    // Трофеи списываются из сумки до награды
    if (quest.kind === 'collect') {
        if (quest_items.count(player, quest.params.item) < quest.need) {
            refreshCollect(player);
            send(player);
            return;
        }
        player.removeTrophies(quest.params.item, quest.need);
    }

    // Лимит появления новых заданий расходуют только повторяемые задания
    if (!quest.params.week && !quest.params.story && REPEATABLE_KINDS.has(quest.kind)) {
        const giver = quest.params.giver || player.room_id,
            limit = limitFor(player, giver);

        limit.claims++;
        limit.lastClaimAt = Date.now();
        db.saveQuestLimit(player.db_id, giver, limit)
            .catch((err) => console.log("Ошибка записи лимита заданий героя " + player.name, err));
    }

    giveReward(player, quest);
    if (!quest.params.week) {
        progress(player, 'claim', {});
        achievements.event(player, 'claim');
    }
    // Печати пределов: охота и тайна (этап 22)
    seals.onQuestClaim(player, quest);
    // Сюжетное задание открывает фрагмент предания
    if (quest.params && quest.params.story && quest.params.room) require('./lore.js').open(player, quest.params.room, quest.params.story);
    // Сундук героя: расширение за сданные задания
    require('./chest.js').onQuestClaim(player);
    journal.add(player, 'quest-claim', Object.assign({text: text(quest)}, quest.reward));
    sound_event.add('eat_coin_gold', player.room_id, player.x, player.y);
    prune(player);
    refreshCollect(player);
    send(player);
}


// Сверка заданий «собери» с сумкой: выполнено, пока трофеев не меньше нужного
function refreshCollect(player) {
    if (!player.quests) return false;

    let changed = false;

    player.quests.forEach((quest) => {
        if (quest.kind !== 'collect' || quest.params.week) return;
        if (quest.state !== 'active' && quest.state !== 'done') return;

        const owned = quest_items.count(player, quest.params.item),
            progress = Math.min(quest.need, owned),
            state = progress >= quest.need ? 'done' : 'active';

        if (quest.progress === progress && quest.state === state) return;

        const wasDone = quest.state === 'done';
        quest.progress = progress;
        quest.state = state;
        changed = true;

        if (state === 'done' && !wasDone) {
            player.notice('Задание выполнено');
            journal.add(player, 'quest-done', {text: text(quest)});
            sound_event.add('level_up', player.room_id, player.x, player.y);
        }

        save(quest);
    });

    return changed;
}


// Сумка изменилась (подбор или выброс трофеев): обновить задания «собери»
function onItems(player) {
    if (refreshCollect(player)) send(player);
}


module.exports = {load, ensureDay, progress, update, flush, claim, accept, send, info, today, offersFor, forTarget, onItems};
