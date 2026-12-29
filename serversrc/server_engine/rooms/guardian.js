/**
 * Арена хранителя предела (этап 22): личная комната-инстанс из маленькой карты static/maps/arenas.
 * Вход - из врат предела (из Моря - с круга), выход назад - за спиной героя, после победы открывается выход вперед.
 */
module.exports = GuardianRoom;

const DungeonRoom = require('./dungeon.js');
const findpath = require('../lib/findpath');
const commander = require('../npcs/commander.js');
require('../constants')();

const
    TELEPORT_WIDTH = 70,
    TELEPORT_HEIGHT = 50,
    TILE = 64,
    // Хранитель гуляет у своей метки (дальше обзора от точки появления героя); поводок больше арены, чтобы он не уходил лечиться посреди боя
    HOME_RADIUS = TILE,
    LEASH = 40 * TILE;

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
        bossDungeon: false,
    });

    this.guardianRoom = true;
    this.guardianConfig = settings.guardian;
    this.guardianNpc = null;
    this.theme = {name: settings.guardian.arena};
    this.defeatedAt = null;
    this.forward = settings.forward;
}

GuardianRoom.prototype = Object.create(DungeonRoom.prototype);


GuardianRoom.prototype.initialize = function () {
    const entry = this.entrySpot();

    // Выход наружу - у входа в арену
    this.addTeleport(entry.x - TELEPORT_WIDTH / 2, entry.y + TELEPORT_HEIGHT / 2, null, this.backTarget(), 'cave-back');
    findpath.invalidate(this);

    const mark = this.template.markers.guardian,
        pos = {x: (mark.left + mark.right - UNIT_WIDTH) / 2, y: (mark.top + mark.bottom + UNIT_HEIGHT) / 2},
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
        home: {x: pos.x, y: pos.y, radius: HOME_RADIUS},
        leash: LEASH,
    });

    const npc = this.npcs.add(this.ID, 0, pos.x, pos.y, family);

    npc.character_id = this.guardianConfig.character_id;
    npc.guardian = true;
    npc.guardianName = this.guardianConfig.name;

    commander.make(npc, this.guardianConfig.skill);

    this.guardianNpc = npc;
    this.guardianPos = pos;
};


// Герой появляется выше входа: выход за спиной, а не на пути к хранителю
GuardianRoom.prototype.spawnPoint = function (width, height) {
    const entry = this.entrySpot();

    return {x: entry.x - width / 2, y: entry.y - 2 * TILE + height / 2};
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

    if (!this.forward) return;

    // Выше метки хранителя: герой, добивший его вблизи, не уйдет в проход случайно
    const pos = this.guardianPos;

    this.addTeleport(pos.x + UNIT_WIDTH / 2 - TELEPORT_WIDTH / 2, pos.y - UNIT_HEIGHT / 2 - TILE + TELEPORT_HEIGHT / 2,
        null, this.forward, 'cave-exit');
};
