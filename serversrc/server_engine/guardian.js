/**
 * Хранители пределов (этап 22): личный бой в арене за вратами после трех печатей (из Моря врат нет - вызов с круга).
 * Первая победа - открытый проход, редкая+ вещь и опыт; повторно раз в час - опыт и монеты.
 */
const rooms = require('./rooms.js');
const players = require('./players.js');
const dungeon = require('./dungeon.js');
const seals = require('./seals.js');
const journal = require('./journal.js');
const items = require('./items.js');
const balance = require('./balance.js');
const log = require('./log.js');
require('./constants')();

const
    COOLDOWN = seals.COOLDOWN,
    EMPTY_GRACE = 10 * 1000,
    MAX_LIFE = 30 * 60 * 1000,
    // Выбрал «Сразиться снова», но передумал и отошел от врат - через это время снова спросим
    REMATCH_WINDOW = 60 * 1000;

// Хранитель каждого предела: семья (профиль/оружие/ИИ), лист и имя, навык командира, тема арены
const GUARDIANS = {
    start: {family: 'gob', character_id: 'guardian_start', name: 'Хранитель Срединья', skill: 'berserk', arena: 'lair'},
    forest: {family: 'skeleton', character_id: 'guardian_forest', name: 'Хранитель Ванолесья', skill: 'shield', arena: 'crypt'},
    glade: {family: 'pirat', character_id: 'guardian_glade', name: 'Хранитель Свартгорья', skill: 'charge', arena: 'lair'},
    paradise: {family: 'juk', character_id: 'guardian_paradise', name: 'Хранитель Альвозерья', skill: 'shield', arena: 'crypt'},
    pandora: {family: 'gunner', character_id: 'guardian_pandora', name: 'Хранитель Иотунграда', skill: 'charge', arena: 'dark'},
    labirint: {family: 'ork', character_id: 'guardian_labirint', name: 'Хранитель Ниддавелья', skill: 'berserk', arena: 'lair'},
    maze: {family: 'mag', character_id: 'guardian_maze', name: 'Хранитель Нифелья', skill: 'shield', arena: 'dark'},
    desert: {family: 'kroko', character_id: 'guardian_desert', name: 'Хранитель Гиннунги', skill: 'charge', arena: 'lair'},
    tartar: {family: 'dead', character_id: 'guardian_tartar', name: 'Хранитель Хельграда', skill: 'berserk', arena: 'crypt'},
    hell: {family: 'darka', character_id: 'guardian_hell', name: 'Хранитель Муспеля', skill: 'shield', arena: 'dark'},
    sea: {family: 'elf', character_id: 'guardian_sea', name: 'Хранитель Асграда', skill: 'berserk', arena: 'dark'},
};

const instances = new Map(),
    byOwner = new Map();

let counter = 0;


function nextAt(player, room_id) {
    return seals.guardianAt(player, room_id) + COOLDOWN;
}


function hasSeals(player, room_id) {
    return (seals.mask(player, room_id) & seals.READY) === seals.READY;
}


function isWon(player, room_id) {
    return !!(seals.mask(player, room_id) & seals.GUARDIAN);
}


// Из комнаты без врат вперед хранителя вызывают с круга
function byCircle(room_id) {
    return !require('./rooms/gates.js').FORWARD[room_id];
}


// Данные для окна круга: можно ли призвать хранителя
function info(player, room_id) {
    const cfg = GUARDIANS[room_id];
    if (!cfg || !byCircle(room_id)) return null;

    const ready = hasSeals(player, room_id),
        won = isWon(player, room_id),
        until = won ? nextAt(player, room_id) : 0;

    return {
        name: cfg.name,
        skill: cfg.skill,
        hasSeals: ready,
        won,
        nextAt: until,
        ready: won ? Date.now() >= until : ready,
    };
}


/**
 * Герой встал во врата
 * @returns {'pass'|'arena'|'closed'}
 */
function atGate(player, gate) {
    const room_id = gate.room_id;

    if (isWon(player, room_id)) {
        // Выбрал в окне врат «Сразиться снова»: только недолго после выбора и когда хранитель вернулся
        const chosen = player.rematch === room_id && player.rematchAt && Date.now() - player.rematchAt <= REMATCH_WINDOW;

        if (!chosen || Date.now() < nextAt(player, room_id)) {
            player.rematch = null;
            player.rematchAt = 0;
            return 'pass';
        }
    }
    else if (!hasSeals(player, room_id)) return 'closed';

    return open(player, rooms.get(room_id), {x: gate.x, y: gate.y}, {...gate.target}) ? 'arena' : 'closed';
}


function rematch(player) {
    if (isWon(player, player.room_id) && Date.now() >= nextAt(player, player.room_id)) {
        player.rematch = player.room_id;
        player.rematchAt = Date.now();
    }
}


function cleanupOwner(ownerId) {
    const old = byOwner.get(ownerId);
    if (!old) return;

    instances.delete(old.ID);
    byOwner.delete(ownerId);
    rooms.remove(old.ID);
}


// Герой нажал «Испытание предела» на круге
function start(player) {
    const room = rooms.get(player.room_id);

    if (!room || room.instance || !GUARDIANS[room.ID] || !byCircle(room.ID)) return;

    const circle = player.findCircle(),
        cfg = info(player, room.ID);

    if (!circle) return;

    if (!cfg.ready) {
        player.notice(cfg.won ? 'Хранитель еще не вернулся' : 'Нужны все три руны предела');
        return;
    }

    open(player, room, {x: circle.x, y: circle.y}, null);
}


/**
 * Личная арена хранителя
 * @param mouth - куда возвращает выход назад
 * @param forward - куда ведет выход после победы, null - только назад
 * @returns {boolean}
 */
function open(player, room, mouth, forward) {
    if (!room || room.instance || player.die || player.isRoomLoading()) return false;

    const cfg = GUARDIANS[room.ID],
        template = cfg && dungeon.arenaTemplate(cfg.arena);

    if (!template) {
        player.notice('Арена недоступна');
        return false;
    }

    cleanupOwner(player.ID);
    player.rematch = null;
    player.rematchAt = 0;

    const GuardianRoom = require('./rooms/guardian.js'),
        arena = new GuardianRoom({
            ID: 'arena:' + room.ID + ':' + Date.now().toString(36) + (++counter),
            template,
            origin: room.ID,
            mouth,
            forward,
            baseLevel: room.min_level,
            ownerId: player.ID,
            guardian: cfg,
            mobs: {[cfg.family]: {level: room.min_level + 3, elite: true}},
        });

    rooms.add(arena);
    arena.initialize();
    instances.set(arena.ID, arena);
    byOwner.set(player.ID, arena);

    const spawn = arena.spawnPoint(player.width, player.height);

    player.teleport({
        type: 'cave',
        room_id: room.ID,
        x: mouth.x,
        y: mouth.y,
        target: {room_id: arena.ID, x: spawn.x, y: spawn.y},
    });
    player.journal('guardian-enter', {room: room.ID});
    log('[guardian] ' + arena.ID + ' для ' + player.name + ': ' + cfg.name + ' (ур. ' + (room.min_level + 3) + ')');

    return true;
}


// Хранитель побежден (вызывается из Npc.onDie до обычной раздачи опыта/лута)
function defeated(room, npc, killer) {
    const owner = (killer && killer.type === 'player') ? killer : players.get(room.ownerId);
    if (!owner) return;

    const origin = room.origin,
        now = Date.now(),
        row = seals.rowFor(owner, origin);

    balance.addKill(owner, origin);

    if (!(row.mask & seals.GUARDIAN)) {
        seals.add(owner, origin, seals.GUARDIAN, now);
        const exp = seals.grantExp(owner, 0.50);

        owner.notice(origin === 'sea' ? 'Хранитель Асграда повержен: новое Древо проросло! Теперь доступны повторяемые задания' : 'Хранитель повержен: проход открыт', origin === 'sea' ? 5 : undefined);
        journal.add(owner, 'seal', {room: origin, seal: 'guardian'});
        require('./achievements.js').event(owner, 'guardian');

        // Редкая+ вещь уровня хранителя
        const item = items.generate(room.baseLevel + 3, owner.className, 1);

        if (owner.freeCell() !== null) {
            owner.pickItem(item);
        }
        else {
            const originRoom = rooms.get(origin);
            if (originRoom && originRoom.circleLanding) originRoom.addItem(originRoom.circleLanding.x, originRoom.circleLanding.y, item);
            else if (room.guardianPos) room.addItem(room.guardianPos.x, room.guardianPos.y, item);
        }
        balance.addItemDrop(item.rarity);
        journal.add(owner, 'guardian-win', {room: origin, exp, item, first: true});
    }
    else if (now - row.guardianAt >= COOLDOWN) {
        row.guardianAt = now;
        seals.save(owner, origin, row);
        seals.send(owner);

        const exp = seals.grantExp(owner, 0.25),
            coins = 20 * owner.level;

        owner.coins_count += coins;
        owner.changed = true;
        owner.notice('Хранитель повержен: +' + exp + ' опыта, +' + coins + ' монет');
        journal.add(owner, 'guardian-win', {room: origin, exp, coins});
    }
}


// Пустые арены удаляем
function tick() {
    if (!instances.size) return;

    const now = Date.now();

    instances.forEach((room, id) => {
        let inside = 0;
        players.each((pid, player) => {
            if (player.room_id === id) inside++;
        });

        if (inside) room.emptySince = null;
        else if (room.emptySince == null) room.emptySince = now;

        // Слишком долго сидит в арене - возвращаем к кругу
        if (inside && now - room.createdAt > MAX_LIFE) {
            players.each((pid, player) => {
                if (player.room_id !== id) return;
                player.notice('Испытание прервано');
                player.teleport({type: 'cave-back', room_id: id, x: 0, y: 0, target: room.backTarget()});
            });
            return;
        }

        if (!inside && now - room.emptySince > (room.held ? dungeon.RESUME_LIFE : EMPTY_GRACE)) {
            instances.delete(id);
            if (byOwner.get(room.ownerId) === room) byOwner.delete(room.ownerId);
            rooms.remove(id);
            log('[guardian] ' + id + ' удалена');
        }
    });
}


module.exports = {GUARDIANS, info, atGate, rematch, start, defeated, tick};
