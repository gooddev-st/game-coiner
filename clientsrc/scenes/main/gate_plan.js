import {sealMask, shardCount, SHARDS_NEED} from "./circles";
import {questGiverName} from "./names";

/**
 * «План печатей» для задания через врата: три пункта (охота, тайна, осколки), что осталось сделать.
 * Общий для карточки задания, трекера и стрелки-подсказки. Клик по пункту выбирает цель стрелки.
 */
export default {build, pick, choose, chosenKey, targetPhrase, forwardRoom, giverName};

// Куда ведут врата вперед: винительный падеж с предлогом для заголовка
const ROOM_TO = {
    start: 'в Срединье', forest: 'в Ванолесье', glade: 'в Свартгорье', paradise: 'в Альвозерье', pandora: 'в Иотунград',
    labirint: 'в Ниддавелье', maze: 'в Нифелье', desert: 'в Гиннунгу', tartar: 'в Хельград', hell: 'в Муспель', sea: 'в Асград', finish: 'в Гьялларброд',
};

// Следующий предел по цепочке врат (для подсказки в арене хранителя)
const FORWARD_ROOM = {
    start: 'forest', forest: 'glade', glade: 'paradise', paradise: 'pandora', pandora: 'labirint',
    labirint: 'maze', maze: 'desert', desert: 'tartar', tartar: 'hell', hell: 'sea',
};

const chosen = {};

export function targetPhrase(room) {
    return ROOM_TO[room] || room || '';
}

export function forwardRoom(room) {
    return FORWARD_ROOM[room] || null;
}

export function giverName(room) {
    return questGiverName(room, 1);
}

function activeQuest(list, room, kinds) {
    return (list || []).find((quest) => !quest.week && quest.room === room && (quest.state === 'active' || quest.state === 'done') &&
        kinds.includes(quest.kind)) || null;
}

function build(room, list) {
    const mask = sealMask(room),
        hunt = !!(mask & 1),
        secret = !!(mask & 2),
        shardsDone = !!(mask & 8),
        shards = shardCount(room),
        huntQuest = activeQuest(list, room, ['kill', 'commander', 'rank']),
        dungeonQuest = activeQuest(list, room, ['dungeon']);

    return [
        {
            key: 'hunt', icon: '🔥', name: 'Охота', done: hunt,
            text: hunt ? 'готово' : huntQuest ?
                (huntQuest.state === 'done' ? 'сдать: ' + huntQuest.text : 'выполни: ' + huntQuest.text) :
                'возьми задание у ' + giverName(room),
            action: huntQuest ? 'combat' : 'giver',
            quest: huntQuest,
        },
        {
            key: 'secret', icon: '💎', name: 'Тайна', done: secret,
            text: secret ? 'готово' : dungeonQuest ?
                (dungeonQuest.state === 'done' ? 'сдать: ' + dungeonQuest.text : 'пройди пещеру') :
                'возьми «Пройди пещеру» у ' + giverName(room),
            action: dungeonQuest ? 'cave' : 'giver',
            quest: dungeonQuest,
        },
        {
            key: 'shards', icon: '🧩', name: 'Осколки', done: shardsDone,
            text: shardsDone ? 'готово' : 'собери осколки: ' + shards + '/' + SHARDS_NEED,
            action: 'mobs',
            count: shards,
            max: SHARDS_NEED,
        },
    ];
}

export function choose(room, key) {
    chosen[room] = chosen[room] === key ? null : key;
}

export function chosenKey(room) {
    return chosen[room] || null;
}

// Какой пункт плана сейчас ведет стрелка: выбранный, если он не готов, иначе первый неготовый
export function pick(room, list) {
    const plan = build(room, list),
        selected = chosen[room];

    return plan.find((item) => item.key === selected && !item.done) || plan.find((item) => !item.done) || null;
}
