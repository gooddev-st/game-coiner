/**
 * Спутники героев (этап 12а–12б): наёмники у Профессора и Доктора.
 * Конфиг видов, найм/увольнение, приказы, верность и создание/удаление в комнате героя.
 */
const rooms = require('./rooms.js');
const events = require('./events.js');
const db = require('./db.js');

const MIN_LEVEL = 5,
    REPLACE_PRICE_PER_LEVEL = 25,
    DOWN_TIME = 30 * 1000,
    BOND_MAX = 10,
    BOND_PER_STAT = 0.03,
    BOND_KILLS_PER_LEVEL = 20,
    BOND_CAVE = 1,
    HOWL_DAMAGE = 1.2,
    HOWL_TIME = 5 * 1000,
    GROUP_PENALTY = 0.7; // спутник слабее на 30% в группе из 2+ игроков

// Приказы по кругу: Рядом -> Охраняй -> Не трогай
const MODES = ['near', 'guard', 'passive'];
const MODE_INFO = {
    near: {name: 'Рядом', icon: '🐾'},
    guard: {name: 'Охраняй', icon: '🛡'},
    passive: {name: 'Не трогай', icon: '✋'},
};

// health/damage - доля от текущих характеристик героя (с вещами)
const KINDS = {
    guard: {
        name: 'Страж',
        character_id: 'comp_guard',
        role: 'держит мобов на себе',
        description: 'Крепкий боец со щитом: много здоровья, бьёт вблизи. Навык — толчок раз в 12 с.',
        health: 1.2,
        damage: 0.5,
        distance: 50,
        weapon: 'claws',
    },
    shooter: {
        name: 'Стрелок',
        character_id: 'comp_shooter',
        role: 'бьёт издали',
        description: 'Стреляет из арбалета, держится на расстоянии. Навык — залп из 3 выстрелов раз в 15 с.',
        health: 0.7,
        damage: 0.5,
        distance: 180,
        weapon: 'pistol',
    },
    healer: {
        name: 'Лекарь',
        character_id: 'comp_healer',
        role: 'лечит героя',
        description: 'Слабо бьёт, лечит героя и себя, когда здоровья меньше 70%. Навык — срочное лечение при здоровье героя <35% раз в 20 с.',
        health: 0.7,
        damage: 0.25,
        distance: 100,
        weapon: 'curezzler',
    },
    wolf: {
        name: 'Волк',
        character_id: 'comp_wolf',
        role: 'догоняет и замедляет',
        description: 'Быстрый и хрупкий, кусает вблизи: укус вдвое замедляет врага на 2 с. Навык — вой: +20% к урону героя на 5 с, раз в 20 с.',
        health: 0.7,
        damage: 0.4,
        distance: 50,
        speed: 1.3,
        weapon: 'bite',
    },
};

// Кого советуем при найме: каждому классу то, чего ему не хватает
const ADVICE = {warrior: 'healer', mage: 'guard', shooter: 'wolf'};

// 5–6 реплик на вид в облачке над спутником
const SPEECH = {
    guard: [
        'Держу строй!',
        'Справа!',
        'Не пройдут!',
        'За мной!',
        'Крепись!',
        'Я прикрою!',
    ],
    shooter: [
        'Вижу цель!',
        'Справа!',
        'Стреляю!',
        'Не убежит!',
        'Дистанция — моё!',
        'Готов!',
    ],
    healer: [
        'Лечу!',
        'Я вылечу',
        'Потерпи!',
        'Раны затянутся!',
        'Ещё чуть-чуть!',
        'Береги себя!',
    ],
    wolf: [
        'Р-р-р!',
        'Гр-р-р!',
        'Ау-у-у!',
        '*принюхивается*',
        '*виляет хвостом*',
        '*навострил уши*',
    ],
};

const SIZE = 44;


function get(kind) {
    return KINDS[kind] || null;
}


function normalizeMode(mode) {
    return MODES.indexOf(mode) >= 0 ? mode : 'near';
}


function clampBond(value) {
    return Math.max(0, Math.min(BOND_MAX, Math.round(Number(value) || 0)));
}


function clampBondKills(value) {
    return Math.max(0, Math.round(Number(value) || 0));
}


function bondMultiplier(bond) {
    return 1 + BOND_PER_STAT * clampBond(bond);
}


/**
 * Сколько игроков в группе героя. Групп пока нет: если появится player.group/party
 * (массив, Set или объект с members), учтём его размер
 */
function groupSize(player) {
    const group = player && (player.group || player.party);
    if (!group) return 1;
    if (Array.isArray(group)) return group.length;
    if (typeof group.size === 'number') return group.size;
    if (group.members && typeof group.members.length === 'number') return group.members.length;
    if (typeof group.count === 'number') return group.count;
    return 1;
}


function groupMultiplier(player) {
    return groupSize(player) >= 2 ? GROUP_PENALTY : 1;
}


function speechFor(kind) {
    return SPEECH[kind] || SPEECH.guard;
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
        mode: normalizeMode(player.companionMode),
        bond: clampBond(player.companionBond),
        maxBond: BOND_MAX,
        hired: !!player.companionHired,
        price: priceFor(level),
        free: !player.companionHired,
        advice: ADVICE[player.className] || null,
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
 * Раз в тик у героя: конец воя волка и подъём после обморока
 */
function tick(player) {
    if (player && player.howlUntil && Date.now() >= player.howlUntil) {
        player.howlUntil = 0;
        player.recalcStats();
    }

    if (!player || player.die || !player.companion || player.companionEntity) return;

    if (player.companionDownUntil && Date.now() >= player.companionDownUntil) {
        player.companionDownUntil = 0;
        spawn(player);
    }
}


/**
 * Переключить приказ спутнику по кругу
 */
function order(player) {
    if (!player || !player.companion) {
        if (player) player.notice('Сначала найми спутника');
        return null;
    }

    const next = MODES[(MODES.indexOf(normalizeMode(player.companionMode)) + 1) % MODES.length];
    player.companionMode = next;
    if (player.companionEntity) {
        player.companionEntity.setMode(next);
        player.companionEntity.maybeSay('order', 1);
    }
    player.changed = true;
    player.notice('Спутник: ' + MODE_INFO[next].name);
    db.updateAvatar(player.info());
    return next;
}


function gainBond(player, amount, save) {
    const before = clampBond(player.companionBond);
    player.companionBond = clampBond(before + amount);
    if (player.companionBond === before) return false;

    if (player.companionEntity) player.companionEntity.recalc(player);
    player.changed = true;
    player.notice('Верность спутника: ' + player.companionBond + '/' + BOND_MAX);
    if (save) db.updateAvatar(player.info());
    return true;
}


/**
 * Убитый вместе моб: копим до следующего уровня верности
 * Сохранение в БД делает player.addExp, который вызывается после нас в Npc.giveExp
 */
function onKill(player, room_id) {
    if (!player || !player.companion || !player.companionEntity || player.companionBond >= BOND_MAX) return false;

    const npc = player.companionEntity;
    if (npc.die || npc.room_id !== room_id) return false;

    player.companionBondKills = clampBondKills(player.companionBondKills) + 1;
    if (npc.maybeSay) npc.maybeSay('kill', 0.35);
    if (player.companionBondKills < BOND_KILLS_PER_LEVEL) return true;

    player.companionBondKills -= BOND_KILLS_PER_LEVEL;
    gainBond(player, 1, false);
    return true;
}


/**
 * Пройденная вместе пещера: +1 верности
 */
function onCave(player, depth) {
    if (!player || !player.companion || player.companionBond >= BOND_MAX) return false;

    return gainBond(player, BOND_CAVE, true);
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

    const replaced = player.companion && get(player.companion),
        replacedName = replaced ? replaced.name : null;

    if (player.companion) remove(player, true);

    // Смена вида (в том числе после увольнения) начинает верность заново
    player.companion = kind;
    player.companionHired = true;
    player.companionMode = normalizeMode(player.companionMode);
    player.companionBond = 0;
    player.companionBondKills = 0;
    player.companionDownUntil = 0;
    player.changed = true;

    spawn(player);
    player.notice('Спутник нанят: ' + cfg.name);
    player.journal('companion', {action: 'hire', kind, name: cfg.name, price});
    db.updateAvatar(player.info());
    player.shopResult(true, {action: 'companion-hire', kind, name: cfg.name, price, replaced: replacedName});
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
    player.changed = true;
    db.updateAvatar(player.info());
    player.journal('companion', {action: 'dismiss'});
    player.shopResult(true, {action: 'companion-dismiss'});
    player.sendInventory();
}


module.exports = {
    KINDS, ADVICE, HOWL_DAMAGE, HOWL_TIME, MIN_LEVEL, DOWN_TIME, MODES, MODE_INFO, SPEECH,
    BOND_MAX, BOND_PER_STAT, BOND_KILLS_PER_LEVEL, BOND_CAVE, GROUP_PENALTY,
    get, normalizeMode, clampBond, clampBondKills, bondMultiplier, groupSize, groupMultiplier, speechFor,
    priceFor, ui, spawnPos, spawn, remove, tick, order, onKill, onCave, hire, dismiss,
};
