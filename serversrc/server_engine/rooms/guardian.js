/**
 * Арена хранителя предела (этап 22): личная комната-инстанс из общего шаблона пещеры глубины 1.
 * Вход - у круга в комнате мира, выход - телепорт «назад» у входа; бой с одним хранителем.
 */
module.exports = GuardianRoom;

const DungeonRoom = require('./dungeon.js');
const findpath = require('../lib/findpath');
const commander = require('../npcs/commander.js');
require('../constants')();

const
    TELEPORT_WIDTH = 70,
    TELEPORT_HEIGHT = 50,
    TILE = 64;

function GuardianRoom(settings) {
    DungeonRoom.call(this, {
        ID: settings.ID,
        template: settings.template,
        depth: 1,
        origin: settings.origin,
        mount: settings.mouth,
        baseLevel: settings.baseLevel,
        mouth: settings.mouth,
        ownerId: settings.ownerId,
        mobs: settings.mobs,
    });

    this.guardianRoom = true;
    this.guardianConfig = settings.guardian;
    this.guardianNpc = null;
    this.defeatedAt = null;
}

GuardianRoom.prototype = Object.create(DungeonRoom.prototype);


GuardianRoom.prototype.initialize = function () {
    const entry = this.entrySpot();

    // Выход наружу - у входа в арену
    this.addTeleport(entry.x - TELEPORT_WIDTH / 2, entry.y + TELEPORT_HEIGHT / 2, null, this.backTarget(), 'cave-back');
    findpath.invalidate(this);

    const spawn = this.spawnPoint(UNIT_WIDTH, UNIT_HEIGHT),
        pos = this.guardianSpot(spawn, entry),
        family = this.guardianConfig.family;

    // Население для cleanUp (он уменьшает num убитого моба)
    this.populations.push({
        kind: 'guardian',
        monster: family,
        num: 1,
        maxNum: 1,
        interval: 0,
        spawnTime: Infinity,
        faza: 0,
    });

    const npc = this.npcs.add(this.ID, 0, pos.x, pos.y, family);

    npc.character_id = this.guardianConfig.character_id;
    npc.guardian = true;
    npc.guardianName = this.guardianConfig.name;

    commander.make(npc, this.guardianConfig.skill);

    this.guardianNpc = npc;
    this.guardianPos = pos;
};


// Свободное место для хранителя недалеко от входа, достижимое от точки появления героя
GuardianRoom.prototype.guardianSpot = function (spawn, entry) {
    const offsets = [
        [0, -3 * TILE], [2 * TILE, -2 * TILE], [-2 * TILE, -2 * TILE],
        [3 * TILE, -TILE], [-3 * TILE, -TILE], [TILE, -4 * TILE], [-TILE, -4 * TILE],
        [0, -TILE], [2 * TILE, 0], [-2 * TILE, 0],
    ];

    for (const [dx, dy] of offsets) {
        const pos = {x: entry.x - UNIT_WIDTH / 2 + dx, y: entry.y + dy};

        this.correctPosition(pos, UNIT_WIDTH, UNIT_HEIGHT);

        const path = findpath.findPath(this, {x: spawn.x, y: spawn.y}, {x: pos.x, y: pos.y}, UNIT_WIDTH, UNIT_HEIGHT),
            last = path[path.length - 1];

        if (last && Math.hypot(last.x - pos.x, last.y - pos.y) < 20 && Math.hypot(pos.x - spawn.x, pos.y - spawn.y) > 120) {
            return pos;
        }
    }

    return {x: entry.x - UNIT_WIDTH / 2, y: entry.y - TILE};
};


GuardianRoom.prototype.update = function () {
    // Только обновление комнаты: ворот, волн и финальной группы в арене нет
    require('./room.js').prototype.update.call(this);
};


GuardianRoom.prototype.backTarget = function () {
    const mouth = this.mouth || {x: 0, y: 0};

    return {room_id: this.origin, x: mouth.x + 13, y: mouth.y + 22 + 40};
};

GuardianRoom.prototype.guardianDefeated = function (npc, killer) {
    if (this.defeatedAt) return;
    this.defeatedAt = Date.now();

    require('../guardian.js').defeated(this, npc, killer);
};
