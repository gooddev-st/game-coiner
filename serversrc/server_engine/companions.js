/**
 * Спутники героев (этап 12а): наёмники у Профессора и Доктора.
 * Конфиг видов, найм/увольнение, создание и удаление в комнате героя.
 */
const rooms = require('./rooms.js');
const events = require('./events.js');
const db = require('./db.js');

const MIN_LEVEL = 5,
    REPLACE_PRICE_PER_LEVEL = 25,
    DOWN_TIME = 30 * 1000;

// health/damage - доля от текущих характеристик героя (с вещами)
const KINDS = {
    guard: {
        name: 'Страж',
        character_id: 'comp_guard',
        role: 'держит мобов на себе',
        description: 'Крепкий боец со щитом: много здоровья, бьёт вблизи.',
        health: 1.2,
        damage: 0.5,
        distance: 50,
        weapon: 'claws',
    },
    shooter: {
        name: 'Стрелок',
        character_id: 'comp_shooter',
        role: 'бьёт издали',
        description: 'Стреляет из арбалета, держится на расстоянии.',
        health: 0.7,
        damage: 0.5,
        distance: 180,
        weapon: 'pistol',
    },
    healer: {
        name: 'Лекарь',
        character_id: 'comp_healer',
        role: 'лечит героя',
        description: 'Слабо бьёт, лечит героя и себя, когда здоровья меньше 70%.',
        health: 0.7,
        damage: 0.25,
        distance: 100,
        weapon: 'curezzler',
    },
};

const SIZE = 44;


function get(kind) {
    return KINDS[kind] || null;
}


function priceFor(level) {
    return REPLACE_PRICE_PER_LEVEL * Math.max(1, level || 1);
}


/**
 * Состояние для вкладки «Спутник» в окне лавки
 */
function ui(player) {
    const level = player.level || 1,
        current = player.companion && get(player.companion);

    return {
        level,
        minLevel: MIN_LEVEL,
        canHire: level >= MIN_LEVEL,
        current: current ? player.companion : null,
        currentName: current ? current.name : null,
        hired: !!player.companionHired,
        price: priceFor(level),
        free: !player.companionHired,
        kinds: Object.keys(KINDS).map((kind) => {
            const cfg = KINDS[kind];
            return {
                kind,
                name: cfg.name,
                character_id: cfg.character_id,
                role: cfg.role,
                description: cfg.description,
                health: cfg.health,
                damage: cfg.damage,
                distance: cfg.distance,
            };
        }),
    };
}


function spawnPos(room, owner) {
    const offsets = [[-52, 0], [52, 0], [0, 52], [0, -52]],
        left = (room.dead_zone_left || 0) + 2,
        right = room.width - (room.dead_zone_right || 0) - SIZE - 2,
        top = (room.dead_zone_top || 0) + SIZE + 2,
        bottom = room.height - (room.dead_zone_bottom || 0) - 2;

    for (const [dx, dy] of offsets) {
        const pos = {
            x: Math.max(left, Math.min(right, owner.x + dx)),
            y: Math.max(top, Math.min(bottom, owner.y + dy)),
        };

        if (room.correctPosition) room.correctPosition(pos, SIZE, SIZE);
        if (pos.x >= left && pos.x <= right && pos.y >= top && pos.y <= bottom) return pos;
    }

    return {
        x: Math.max(left, Math.min(right, owner.x)),
        y: Math.max(top, Math.min(bottom, owner.y)),
    };
}


/**
 * Создать спутника героя в его комнате (при входе, смене комнаты, найме, после обморока)
 */
function spawn(player) {
    if (!player || !player.companion || player.die || player.companionEntity) return null;

    const cfg = get(player.companion),
        room = rooms.get(player.room_id);
    if (!cfg || !room) return null;

    const pos = spawnPos(room, player),
        npc = room.npcs.addCompanion(room.ID, pos.x, pos.y, player, player.companion);

    player.companionEntity = npc;
    player.companionDownUntil = 0;
    events.room(room.ID, 'room', 'npc-create', {info: npc.info()});
    return npc;
}


/**
 * Убрать спутника из комнаты (увольнение, смена комнаты, выход героя)
 */
function remove(player, vanished) {
    const npc = player && player.companionEntity;
    if (player) {
        player.companionEntity = null;
        player.companionDownUntil = 0;
    }
    if (!npc) return;

    const room = rooms.get(npc.room_id);
    if (room && room.npcs.npcs[npc.ID] === npc) {
        room.npcs.remove(npc.ID);
        events.room(room.ID, 'room', 'npc-remove', {info: npc.info(), gone: vanished ? 1 : undefined});
    }
}


/**
 * Встать после обморока: раз в тик у героя
 */
function tick(player) {
    if (!player || player.die || !player.companion || player.companionEntity) return;

    if (player.companionDownUntil && Date.now() >= player.companionDownUntil) {
        player.companionDownUntil = 0;
        spawn(player);
    }
}


/**
 * Нанять или заменить спутника у торговца
 */
function hire(player, kind) {
    const cfg = get(kind);

    if (!cfg) {
        player.shopResult(false, {action: 'companion-hire', reason: 'kind'});
        return;
    }
    if ((player.level || 1) < MIN_LEVEL) {
        player.shopResult(false, {action: 'companion-hire', reason: 'level'});
        return;
    }
    if (!player.findTalker('shop')) {
        player.shopResult(false, {action: 'companion-hire', reason: 'away'});
        return;
    }
    if (player.companion === kind) {
        player.shopResult(false, {action: 'companion-hire', reason: 'same'});
        return;
    }

    const price = player.companionHired ? priceFor(player.level) : 0;
    if (price && !player.pay(price)) {
        player.shopResult(false, {action: 'companion-hire', reason: 'coins'});
        return;
    }

    if (player.companion) remove(player, true);

    player.companion = kind;
    player.companionHired = true;
    player.companionDownUntil = 0;
    db.updateAvatar(player.info());

    spawn(player);
    player.notice('Спутник нанят: ' + cfg.name);
    player.journal('companion', {action: 'hire', kind, name: cfg.name, price});
    player.shopResult(true, {action: 'companion-hire', kind, name: cfg.name, price});
    player.sendInventory();
}


/**
 * Отпустить спутника у торговца
 */
function dismiss(player) {
    if (!player.findTalker('shop')) {
        player.shopResult(false, {action: 'companion-dismiss', reason: 'away'});
        return;
    }
    if (!player.companion) {
        player.shopResult(false, {action: 'companion-dismiss', reason: 'none'});
        return;
    }

    remove(player, true);
    player.companion = null;
    player.companionDownUntil = 0;
    db.updateAvatar(player.info());
    player.journal('companion', {action: 'dismiss'});
    player.shopResult(true, {action: 'companion-dismiss'});
    player.sendInventory();
}


module.exports = {KINDS, MIN_LEVEL, DOWN_TIME, get, priceFor, ui, spawnPos, spawn, remove, tick, hire, dismiss};
