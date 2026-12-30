/**
 * Пещеры-подземелья для заданий «Пройди пещеру» (TODO.md, этап 11): шаблоны карт, вход, выход, уборка комнат-экземпляров.
 * Вход - телепорт типа 'cave' в комнате (rooms/room.js addCave), работает только с активным заданием kind 'dungeon'.
 * Выход - проём 'cave-exit' в стене пещеры, появляется после победы над финальной группой.
 */
const fs = require('fs');
const path = require('path');

const rooms = require('./rooms.js');
const log = require('./log');

const DIR = path.resolve(__dirname, '../../static/maps/dungeons'),
    ARENA_DIR = path.resolve(__dirname, '../../static/maps/arenas'),
    TILE = 64,
    // Пустая пещера живет еще столько после ухода героя (смерть, закрытие вкладки): потом удаляется
    EMPTY_GRACE = 10 * 1000,
    // Герой вышел обратно через вход, чтобы вернуться (зелья, лавка): пещера ждет его столько
    RESUME_LIFE = 15 * 60 * 1000,
    // Предохранитель: герой в пещере не дольше (с последнего входа)
    MAX_LIFE = 30 * 60 * 1000;

// Глубина -> шаблоны карт
const templates = {1: [], 2: [], 3: []};
// Тема -> арена хранителя
const arenas = {};

const instances = new Map();
// Герой -> его пещера
const byOwner = new Map();
let counter = 0;


function rect(object) {
    return {
        left: object.x, top: object.y, right: object.x + object.width, bottom: object.y + object.height,
        id: object.id, type: object.type, properties: object.properties || {},
    };
}


// Карта из файла в то, что нужно серверу: размеры, преграды и метки по видам
function parse(file, map) {
    const layer = (name) => map.layers.find((it) => it.name === name),
        markers = layer('markers').objects.map(rect),
        of = (type) => markers.filter((m) => m.type === type);

    return {
        file,
        depth: Number(map.properties.depth),
        width: map.width * TILE,
        height: map.height * TILE,
        bariers: layer('bariers').objects.map((o) => ({left: o.x, top: o.y, right: o.x + o.width, bottom: o.y + o.height})),
        markers: {
            entry: of('entry')[0],
            back: of('back')[0],
            exit: of('exit')[0],
            chests: of('chest'),
            spawns: of('spawn'),
            gates: of('gate'),
            traps: of('trap'),
            guardian: of('guardian')[0],
        },
    };
}


function load() {
    let files = [];
    try {
        files = fs.readdirSync(DIR).filter((file) => file.endsWith('.json'));
    } catch (e) {
        log('[dungeon] нет каталога карт ' + DIR);
    }

    files.forEach((file) => {
        try {
            const template = parse('dungeons/' + file, JSON.parse(fs.readFileSync(path.join(DIR, file), 'utf8')));
            if (templates[template.depth]) templates[template.depth].push(template);
        } catch (e) {
            log('[dungeon] карта ' + file + ' не прочитана: ' + e.message);
        }
    });

    ['crypt', 'lair', 'dark'].forEach((theme) => {
        const file = theme + '.json';
        try {
            arenas[theme] = parse('arenas/' + file, JSON.parse(fs.readFileSync(path.join(ARENA_DIR, file), 'utf8')));
        } catch (e) {
            log('[dungeon] арена ' + file + ' не прочитана: ' + e.message);
        }
    });

    log('[dungeon] карт пещер: ' + Object.keys(templates).map((depth) => depth + ': ' + templates[depth].length).join(', '));
}


/**
 * Глубина пещеры по комнате входа (этап 21): пределы растянуты на ~2 уровня,
 * 1 - входы до 4 уровня, 2 - до 10, 3 - выше
 */
function depthOf(room) {
    return room.min_level <= 4 ? 1 : room.min_level <= 10 ? 2 : 3;
}


// Арена хранителя по теме (tools/generate-arenas.js)
function arenaTemplate(theme) {
    return arenas[theme] || null;
}


function questFor(player, room_id) {
    return (player.quests || []).find((quest) => quest.kind === 'dungeon' && quest.state === 'active' && quest.params.room === room_id);
}


/**
 * Герой встал на вход в пещеру
 * @returns {boolean} - вошел ли
 */
function enter(player, mouth) {
    const quest = questFor(player, mouth.room_id);

    if (!quest) {
        if (mouth.refused.get(player.ID) !== 'cave') {
            mouth.refused.set(player.ID, 'cave');
            player.notice('Нужно задание «Пройди пещеру»');
        }
        return false;
    }

    const origin = rooms.get(mouth.room_id),
        depth = Math.max(1, Math.min(3, quest.params.depth || depthOf(origin))),
        existing = byOwner.get(player.ID);

    // Вернулся в пещеру, из которой выходил: все как было (убитые мобы, открытые ворота).
    // Пещера другого предела (например, оставленная в Пустыне) не переиспользуется - иначе выход вел бы не туда
    if (existing && rooms.get(existing.ID) === existing && existing.origin === mouth.room_id && existing.depth === depth) {
        existing.resumable = false;
        existing.enteredAt = Date.now();
        existing.emptySince = null;
        enterRoom(player, mouth, existing);
        return true;
    }

    if (existing && rooms.get(existing.ID) === existing) existing.resumable = false;

    const pool = templates[depth];

    if (!pool.length) {
        player.notice('Пещера закрыта');
        return false;
    }

    const template = pool[Math.floor(Math.random() * pool.length)],
        DungeonRoom = require('./rooms/dungeon.js'),
        room = new DungeonRoom({
            // Время в имени: после перезапуска сервера клиент не должен взять из кэша карту прошлой пещеры с тем же номером
            ID: 'dungeon:' + origin.ID + ':' + Date.now().toString(36) + (++counter),
            template,
            depth,
            origin: origin.ID,
            mouth: {x: mouth.x, y: mouth.y},
            baseLevel: origin.min_level,
            ownerId: player.ID,
        });

    rooms.add(room);
    room.initialize();
    instances.set(room.ID, room);
    byOwner.set(player.ID, room);

    enterRoom(player, mouth, room);
    player.journal('cave-enter', {room: origin.ID, depth});
    log('[dungeon] ' + room.ID + ' для ' + player.name + ': глубина ' + depth + ', карта ' + template.file + ', тема ' + room.theme.name +
        (room.bossDungeon ? ', босс ' + room.bossDungeon.name : ''));

    return true;
}


function enterRoom(player, mouth, room) {
    const spawn = room.spawnPoint(player.width, player.height);

    player.teleport({type: 'cave', room_id: mouth.room_id, x: mouth.x, y: mouth.y, target: {room_id: room.ID, x: spawn.x, y: spawn.y}});
}


/**
 * Герой вышел обратно через вход: пещера ждет его возвращения
 */
function leave(player, teleport) {
    const room = rooms.get(teleport.room_id);

    // Арена хранителя не ждет возвращения: после выхода просто убирается как пустая
    if (room && room.guardianRoom) {
        player.teleport(teleport);
        return;
    }

    if (room && room.instance) {
        room.resumable = true;
        room.emptySince = null;
    }

    player.teleport(teleport);
}


/**
 * Герой вышел через открытый выход: задание засчитывается
 */
function exit(player, teleport) {
    const room = rooms.get(teleport.room_id),
        together = !!(room && room.instance && room.finalDone && player.companion && player.companionEntity &&
            !player.companionEntity.die && player.companionEntity.room_id === room.ID);

    player.teleport(teleport);

    if (room && room.instance) room.resumable = false;

    if (room && room.instance && room.finalDone) {
        if (together) require('./companions.js').onCave(player, room.depth);
        player.questProgress('dungeon', {room: room.origin, depth: room.depth});
        player.journal('cave-exit', {room: room.origin, depth: room.depth});
    }
}


function playersInside(room_id) {
    const players = require('./players.js');
    let count = 0;

    players.each((id, player) => {
        if (player.room_id === room_id) count++;
    });

    return count;
}


// Раз в тик: пустые пещеры удаляются, слишком долгие - выгоняют героя
function tick() {
    if (!instances.size) return;

    const now = Date.now();

    instances.forEach((room, id) => {
        const inside = playersInside(id);

        if (inside) room.emptySince = null;
        else if (room.emptySince == null) room.emptySince = now;

        if (inside && now - room.enteredAt > MAX_LIFE) {
            const players = require('./players.js');
            players.each((playerId, player) => {
                if (player.room_id !== id) return;
                player.notice('Время в пещере вышло');
                player.teleport({type: 'cave-exit', room_id: id, x: 0, y: 0, target: room.exitTarget()});
            });
            return;
        }

        if (!inside && now - room.emptySince > (room.resumable || room.held ? RESUME_LIFE : EMPTY_GRACE)) {
            instances.delete(id);
            if (byOwner.get(room.ownerId) === room) byOwner.delete(room.ownerId);
            rooms.remove(id);
            log('[dungeon] ' + id + ' удалена');
        }
    });
}


load();

// Можно ли герою войти в пещеру комнаты: есть активное задание «Пройди пещеру»
function canEnter(player, room_id) {
    return !!questFor(player, room_id);
}


// Имя босса особого подземелья предела (Лабиринт, Путаница) или null
function bossNameFor(room_id) {
    const cfg = require('./rooms/dungeon.js').bossConfig(room_id);
    return cfg ? cfg.name : null;
}


module.exports = {enter, exit, leave, tick, depthOf, canEnter, arenaTemplate, bossNameFor, RESUME_LIFE};
