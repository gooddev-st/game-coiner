/**
 * Достижения и титулы под именем (№19). Хранятся в avatar_treasure:
 * 'ach:<id>' - счётчик, 'ach-step:<id>' - сколько ступеней награждено, 'ach-title' - надетый титул (num * 10 + ступень, 0 - снят)
 */
const db = require('./db.js');
const events = require('./events.js');
const journal = require('./journal.js');
const sound_event = require('./sound_event.js');
const log = require('./log.js');

// Монеты за ступень
const COINS = [100, 300, 1000],
    TITLE_KEY = 'ach-title';

// num - номер в сохранённом титуле, менять нельзя. value - считается по герою, без него - счётчик из count
const LIST = [
    {id: 'level', num: 1, icon: '⭐', name: 'Уровень героя', steps: [5, 12, 25], titles: ['Новобранец', 'Ветеран', 'Легенда'],
        on: 'level', value: (player) => player.level},
    {id: 'kills', num: 2, icon: '⚔️', name: 'Убей мобов', steps: [100, 1000, 5000], titles: ['Охотник', 'Истребитель', 'Гроза пределов'],
        on: 'kill', count: () => 1},
    {id: 'gob', num: 3, mob: 'gob', name: 'Убей гоблинов', steps: [100, 1000], titles: ['Гоблинобой', 'Ужас гоблинов'],
        on: 'kill', count: (data) => data.mob === 'gob' ? 1 : 0},
    {id: 'skeleton', num: 4, mob: 'skeleton', name: 'Убей скелетов', steps: [100, 1000], titles: ['Костолом', 'Повелитель костей'],
        on: 'kill', count: (data) => data.mob === 'skeleton' ? 1 : 0},
    {id: 'pirat', num: 5, mob: 'pirat', name: 'Убей пиратов', steps: [100, 1000], titles: ['Гроза пиратов', 'Морской волк'],
        on: 'kill', count: (data) => data.mob === 'pirat' ? 1 : 0},
    {id: 'elite', num: 6, icon: '★', name: 'Победи элитных мобов', steps: [3, 15, 50], titles: ['Следопыт', 'Охотник за головами', 'Победитель чудовищ'],
        on: 'elite-kill', count: (data) => data.elite ? 1 : 0},
    {id: 'boss', num: 7, icon: '👹', name: 'Победи боссов', steps: [1, 5, 20], titles: ['Смельчак', 'Богатырь', 'Гроза боссов'],
        on: 'elite-kill', count: (data) => data.boss ? 1 : 0},
    {id: 'guardian', num: 8, icon: '👑', name: 'Победи хранителей пределов', steps: [1, 5, 10], titles: ['Открыватель врат', 'Хранитель ключей', 'Покоритель пределов'],
        on: 'guardian', value: (player) => {
            const {GUARDIAN} = require('./seals.js');
            return Object.values(player.seals || {}).filter((row) => row.mask & GUARDIAN).length;
        }},
    {id: 'circles', num: 9, icon: '⭕', name: 'Пробуди каменные круги', steps: [3, 6, 10], titles: ['Странник', 'Путешественник', 'Первопроходец'],
        on: 'circle', value: (player) => player.circles.size},
    {id: 'caves', num: 10, icon: '🕳️', name: 'Пройди пещеры', steps: [3, 15, 50], titles: ['Искатель', 'Подземный житель', 'Хозяин пещер'],
        on: 'dungeon', count: () => 1},
    {id: 'coins', num: 11, icon: '🪙', name: 'Собери монеты', steps: [1000, 10000, 50000], titles: ['Собиратель', 'Богач', 'Казначей'],
        on: 'coins', value: (player) => player.score},
    {id: 'sharpen', num: 12, icon: '🗡️', name: 'Заточи оружие до', plus: true, steps: [3, 6, 10], titles: ['Подмастерье', 'Кузнец', 'Мастер-оружейник'],
        on: 'sharpen', value: (player) => Math.max(0, ...player.items.map((item) => item.sharpen || 0))},
    {id: 'claims', num: 13, icon: '📜', name: 'Сдай обычные задания', steps: [10, 50, 200], titles: ['Помощник', 'Надёжный друг', 'Герой пределов'],
        on: 'claim', count: () => 1},
    {id: 'weeks', num: 14, icon: '🏆', name: 'Сдай все задания недели', steps: [1, 4, 12], titles: ['Упорный', 'Неутомимый', 'Несгибаемый'],
        on: 'week', count: () => 1},
    {id: 'trophies', num: 15, icon: '🏅', name: 'Собери наборы трофеев', steps: [1, 4, 8], titles: ['Коллекционер', 'Знаток трофеев', 'Великий охотник'],
        on: 'trophy', value: (player) => {
            const trophies = require('./trophies.js');
            return Object.keys(trophies.all()).filter((room_id) => trophies.complete(player, room_id)).length;
        }},
];


const stored = (player, key) => player.treasures && player.treasures[key] || 0,
    stepsDone = (player, it) => Math.min(it.steps.length, stored(player, 'ach-step:' + it.id)),
    valueOf = (player, it) => it.value ? it.value(player) : stored(player, 'ach:' + it.id);


function save(player, key, count) {
    player.treasures = player.treasures || {};
    player.treasures[key] = count;
    db.saveTreasure(player.db_id, key, count)
        .catch((err) => log("Ошибка записи достижения героя " + player.name + ': ' + err));
}


// Награды за новые ступени: [{name, title, coins, code}]
function award(player, list) {
    const got = [];

    list.forEach((it) => {
        const value = valueOf(player, it),
            before = stepsDone(player, it),
            reached = it.steps.filter((need) => need <= value).length;

        if (reached <= before) return;

        for (let step = before; step < reached; step++) {
            got.push({name: it.name + ' ' + (it.plus ? '+' : '') + it.steps[step], title: it.titles[step], coins: COINS[step], code: it.num * 10 + step + 1});
        }
        save(player, 'ach-step:' + it.id, reached);
    });

    if (!got.length) return got;

    player.coins_count += got.reduce((sum, it) => sum + it.coins, 0);
    // Первый титул надевается сам, дальше выбирает игрок
    if (!player.treasures || player.treasures[TITLE_KEY] === undefined) {
        save(player, TITLE_KEY, got.reduce((best, it) => it.code % 10 > best.code % 10 ? it : best).code);
    }
    // Надетый титул этой строки уступает место новой открытой ступени
    normalizeTitle(player);
    player.changed = true;
    db.updateAvatar(player.info());

    return got;
}


/**
 * Событие игры: 'kill', 'elite-kill', 'dungeon', 'coins', 'sharpen', 'claim', 'week', 'level', 'circle', 'guardian', 'trophy'
 */
function event(player, name, data) {
    const list = LIST.filter((it) => it.on === name);
    if (!list.length) return;

    list.forEach((it) => {
        const add = it.count ? it.count(data || {}) : 0;
        if (add) save(player, 'ach:' + it.id, stored(player, 'ach:' + it.id) + add);
    });

    const got = award(player, list);
    if (!got.length) return;

    player.notice((got.length > 1 ? 'Достижения: титулы ' : 'Достижение: титул ') + got.map((it) => '«' + it.title + '»').join(', ') +
        ', +' + got.reduce((sum, it) => sum + it.coins, 0) + ' монет', 4);
    got.forEach((it) => {
        journal.add(player, 'achievement', {name: it.name, title: it.title, coins: it.coins});
    });
    sound_event.add('level_up', player.room_id, player.x, player.y);
    send(player);
}


// При входе: то, что герой успел раньше, - одной записью
function login(player) {
    const got = award(player, LIST.filter((it) => it.value));

    if (got.length) {
        const coins = got.reduce((sum, it) => sum + it.coins, 0);
        player.notice('Новых достижений: ' + got.length + ', +' + coins + ' монет', 4);
        journal.add(player, 'achievement', {count: got.length, coins});
    }
    send(player);
}


// Титул по коду, если это высшая открытая ступень строки (младшие уже пройдены)
function titleByCode(player, code) {
    const it = LIST.find((item) => item.num === Math.floor(code / 10)),
        step = code % 10;

    return it && step >= 1 && step === stepsDone(player, it) ? it.titles[step - 1] : '';
}


// Надетый титул: если открылась следующая ступень той же строки, поднимаем его до неё
function normalizeTitle(player) {
    const code = stored(player, TITLE_KEY);
    if (!code) return 0;

    const it = LIST.find((item) => item.num === Math.floor(code / 10)),
        done = it ? stepsDone(player, it) : 0,
        step = code % 10;

    if (!it || step < 1 || step > done) return 0;

    if (step < done) {
        const next = it.num * 10 + done;
        save(player, TITLE_KEY, next);
        return next;
    }

    return code;
}


function title(player) {
    return titleByCode(player, normalizeTitle(player));
}


// Надеть титул; 0 - снять
function setTitle(player, code) {
    if (!Number.isInteger(code) || code === stored(player, TITLE_KEY) && player.treasures[TITLE_KEY] !== undefined) return;
    if (code !== 0 && !titleByCode(player, code)) return;

    save(player, TITLE_KEY, code);
    player.changed = true;
    send(player);
}


function info(player) {
    const code = normalizeTitle(player);

    return {
        title: code || 0,
        list: LIST.map((it) => {
            const done = stepsDone(player, it);

            return {
                num: it.num, icon: it.icon, mob: it.mob, name: it.name, plus: it.plus ? 1 : undefined,
                // Проданное оружие не отменяет полученную ступень
                value: Math.max(valueOf(player, it), done ? it.steps[done - 1] : 0),
                steps: it.steps, titles: it.titles, done,
            };
        }),
        coins: COINS,
    };
}


function send(player) {
    events.one(player.socket, "hero", "achievements", info(player));
}


module.exports = {LIST, event, login, title, setTitle, info, send};
