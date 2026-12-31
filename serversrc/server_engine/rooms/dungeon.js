/**
 * Пещера-подземелье (TODO.md, этап 11): комната-экземпляр на одного героя из заранее сгенерированной карты
 * (tools/generate-dungeon.js). Мобы стоят заслонами по меткам spawn, ворота закрыты, пока в зале есть заслон,
 * после победы над финальной группой выпадает добыча из сундука и открывается выход.
 */
module.exports = DungeonRoom;

const LoadedRoom = require('./loaded');
const Room = require('./room');
const events = require('../events.js');
const items = require('../items.js');
const findpath = require('../lib/findpath');
const sound_event = require('../sound_event.js');
const players = require('../players.js');
const treasures = require('../treasures.js');
const journal = require('../journal.js');
const skills = require('../npcs/skills.js');

require('../constants')();

const TILE = 64;
// Выход: размер телепорта
const EXIT_WIDTH = 70,
    EXIT_HEIGHT = 50,
    TELEPORT_WIDTH = 70,
    TELEPORT_HEIGHT = 50;

// Заслоны: сколько мобов на тайл площади зала и границы числа
const HALL_MOBS_PER_TILE = 1 / 14,
    HALL_MOBS_MIN = 2,
    HALL_MOBS_MAX = 5;

// Финальная группа: на глубине 1 - 4, дальше по одному больше; уровень +2 сверх обычных мобов пещеры, здоровье в 2 раза
const FINAL_MOBS = 4,
    FINAL_HEALTH_MULTIPLIER = 2;

// Босс обычной пещеры: сила растёт с глубиной (1, 2, 3)
const CAVE_BOSS_SCALE = {
    healthX: [8, 10, 12],
    damageX: [1.4, 1.45, 1.5],
    speedX: [1.1, 1.125, 1.15],
    expX: [6, 8, 10],
};

// Темы: чем населена пещера (по глубине берется один из наборов)
const THEMES = [
    {name: 'crypt', mobs: ['skeleton', 'dead'], boss: 'dead', bossRank: 'dead_knight',
        caveBoss: {name: 'Хозяин склепа', kind: 'dead_knight', skill: 'sweep'}},
    {name: 'lair', mobs: ['gob', 'ork'], boss: 'ork', bossRank: 'ork_warlord',
        caveBoss: {name: 'Вождь логова', kind: 'ork_warlord', skill: 'warcry'}},
    {name: 'dark', mobs: ['darka', 'mag'], boss: 'darka', bossRank: 'darka_witch',
        caveBoss: {name: 'Владыка тьмы', kind: 'darka_witch', skill: 'frostbreath'}},
];

// Особые подземелья Лабиринта и Путаницы: свой финал - один сильный босс вместо группы мобов.
// Тема постоянная для предела, а не случайная.
const BOSS_DUNGEONS = {
    labirint: {
        name: 'Воевода Ниддавелья',
        theme: THEMES[1],
        boss: {kind: 'ork_warlord', skill: 'warcry', healthX: 10, damageX: 1.5, speedX: 1.15, expX: 8},
    },
    maze: {
        name: 'Владыка Нифелья',
        theme: THEMES[2],
        boss: {kind: 'mag_archmage', skill: 'frostbreath', healthX: 24, damageX: 1.5, speedX: 1.15, expX: 10},
    },
};

DungeonRoom.bossConfig = function (room_id) {
    return BOSS_DUNGEONS[room_id] || null;
};

// Босс обычной пещеры по теме и глубине; без конфига - null, тогда остаётся прежняя финальная группа
function caveBossFor(theme, depth) {
    if (!theme || !theme.caveBoss) return null;

    const cfg = theme.caveBoss,
        i = Math.max(0, Math.min(CAVE_BOSS_SCALE.healthX.length - 1, (depth || 1) - 1));

    return {
        name: cfg.name,
        kind: cfg.kind,
        skill: cfg.skill,
        healthX: CAVE_BOSS_SCALE.healthX[i],
        damageX: CAVE_BOSS_SCALE.damageX[i],
        speedX: CAVE_BOSS_SCALE.speedX[i],
        expX: CAVE_BOSS_SCALE.expX[i],
    };
}

// Ранги семейств в пещерах (этап 18): глубина 1 - база и редкий первый ранг,
// глубина 2 - ранг и база, глубина 3 - ранги; в финальной группе - ранг темы
const THEME_RANKS = {
    skeleton: ['skeleton_reaper', 'bone_guard'],
    dead: ['dead_knight'],
    gob: ['gob_leader'],
    ork: ['ork_warlord'],
    darka: ['darka_witch'],
    mag: ['mag_archmage'],
};

const RANK_WEIGHTS = {
    1: {base: 8, first: 2, second: 0},
    2: {base: 4, first: 4, second: 2},
    3: {base: 1, first: 5, second: 4},
};


function themeMobs(theme, depth) {
    const weights = RANK_WEIGHTS[Math.max(1, Math.min(3, depth))] || RANK_WEIGHTS[1],
        mobs = {};

    theme.mobs.forEach((family) => {
        const chain = THEME_RANKS[family] || [],
            ranks = [{kind: family, weight: weights.base}];

        if (chain[0]) ranks.push({kind: chain[0], weight: weights.first});
        if (chain[1]) ranks.push({kind: chain[1], weight: weights.second});

        mobs[family] = {ranks};
    });

    return mobs;
}


/**
 * @param settings {ID, template, depth, origin, baseLevel, ownerId}
 */
function DungeonRoom(settings) {
    LoadedRoom.call(this, {
        ID: settings.ID,
        type: 'loaded',
        file: settings.template.file,
        mob_level: 0,
        min_level: 1,
        coins_num: 0,
        coins_max_limit: 0,
        mobs: settings.mobs || {},
    });

    this.instance = true;
    this.template = settings.template;
    this.depth = settings.depth;
    this.origin = settings.origin;
    // Уровень комнаты входа: мобы пещеры - от него, глубина прибавляет уровень
    this.baseLevel = settings.baseLevel || 1;
    // Где вход в комнате мира: сюда возвращает телепорт «наружу»
    this.mouth = settings.mouth;
    this.ownerId = settings.ownerId;
    // Арена хранителя строится через этот же конструктор: ей босс-подземелье не нужен
    this.bossDungeon = settings.bossDungeon === false ? null : (BOSS_DUNGEONS[settings.origin] || null);
    this.theme = this.bossDungeon ? this.bossDungeon.theme : THEMES[Math.floor(Math.random() * THEMES.length)];
    if (this.bossDungeon) this.finalBoss = Object.assign({name: this.bossDungeon.name}, this.bossDungeon.boss);
    else if (settings.bossDungeon === false) this.finalBoss = null;
    else this.finalBoss = caveBossFor(this.theme, this.depth);
    this.mobs = themeMobs(this.theme, this.depth);
    if (this.npcs) this.npcs.mobs = this.mobs;
    this.createdAt = Date.now();

    this.width = this.template.width;
    this.height = this.template.height;
    this.tileWidth = TILE;
    this.tileHeight = TILE;

    // Карта уже разобрана шаблоном; преграды копируем - ворота добавляются и убираются в экземпляре
    this.bariers = this.template.bariers.slice();
    this.isLoaded = true;

    this.populations = [];
    this.gates = [];
    this.finalDone = false;
    this.exitTeleport = null;

    // Герой вышел обратно через вход (за зельями): пещеру держим, пока он не вернется
    this.resumable = false;
    this.emptySince = null;
    this.enteredAt = Date.now();
}

DungeonRoom.prototype = Object.create(LoadedRoom.prototype);


DungeonRoom.prototype.initialize = function () {
    const markers = this.template.markers;

    markers.spawns.forEach((spawn) => this.addPopulation(spawn));

    markers.gates.forEach((gate, index) => {
        const bar = {left: gate.left, top: gate.top, right: gate.right, bottom: gate.bottom, gate: index};
        this.bariers.push(bar);
        this.gates.push({id: index, hall: gate.properties.hall, bar, open: false, rect: gate});
    });

    findpath.invalidate(this);

    // Проём наружу - в нише стены у входа (метка back), иначе по центру входа
    const back = this.backSpot();
    this.addTeleport(back.x - TELEPORT_WIDTH / 2, back.y + TELEPORT_HEIGHT / 2, null, this.backTarget(), 'cave-back');
};


DungeonRoom.prototype.entrySpot = function () {
    const entry = this.template.markers.entry;
    return {x: (entry.left + entry.right) / 2, y: (entry.top + entry.bottom) / 2};
};


// Где в стене ниша-проём «Наружу» (метка back); у старых карт без нее - центр входа
DungeonRoom.prototype.backSpot = function () {
    const back = this.template.markers.back || this.template.markers.entry;
    return {x: (back.left + back.right) / 2, y: (back.top + back.bottom) / 2};
};


// Куда ставим героя при входе: выше телепорта наружу, то есть выход за спиной (x, y - левый край и низ героя)
DungeonRoom.prototype.spawnPoint = function (width, height) {
    const entry = this.entrySpot();

    return {x: entry.x - width / 2, y: entry.y - 2 * TILE + height / 2};
};


// Куда ведет телепорт наружу: ниже входа в комнате мира, вне зоны касания
DungeonRoom.prototype.backTarget = function () {
    const mouth = this.mouth || {x: 0, y: 0};

    return {room_id: this.origin, x: mouth.x + 13, y: mouth.y + 22 + 40};
};


// Население по метке: группа мобов темы, привязанная к своему месту (поводок возвращает домой)
DungeonRoom.prototype.addPopulation = function (spawn) {
    const kind = spawn.properties.kind,
        width = spawn.right - spawn.left,
        height = spawn.bottom - spawn.top,
        tiles = (width / TILE) * (height / TILE);

    let count, monster;
    if (kind === 'final') {
        if (this.finalBoss) {
            count = 1;
            monster = this.finalBoss.kind;
        }
        else {
            count = FINAL_MOBS + this.depth - 1;
            monster = this.theme.bossRank || this.theme.boss;
        }
    } else if (kind === 'hall') {
        count = Math.max(HALL_MOBS_MIN, Math.min(HALL_MOBS_MAX, Math.round(tiles * HALL_MOBS_PER_TILE)));
    } else if (kind === 'branch') {
        count = 2;
    } else {
        count = this.depth >= 2 ? 2 : 1;
    }

    const population = {
        kind,
        hall: spawn.properties.hall,
        monster,
        location: {left: spawn.left, top: spawn.top, right: spawn.right, bottom: spawn.bottom},
        // Держатся своего места: возвращаются, если увлеклись погоней
        home: {x: (spawn.left + spawn.right) / 2, y: (spawn.top + spawn.bottom) / 2, radius: Math.min(width, height) / 2},
        leash: Math.max(Math.max(width, height) * 1.2, 360),
        maxNum: count,
        num: count,
        spawnTime: Infinity,
        faza: 0,
        // Все рождены сразу, новые не рождаются
        done: false,
    };
    const index = this.populations.push(population) - 1;

    for (let i = 0; i < count; i++) {
        const pos = this.randomPos(UNIT_WIDTH, UNIT_HEIGHT, population.location),
            type = population.monster || this.theme.mobs[Math.floor(Math.random() * this.theme.mobs.length)];

        this.correctPosition(pos, UNIT_WIDTH, UNIT_HEIGHT);

        const level = this.baseLevel + this.depth - 1 + (kind === 'final' ? 2 : 0),
            npc = this.npcs.add(this.ID, index, pos.x, pos.y, type, {level});

        if (kind === 'final') {
            if (this.finalBoss) this.makeBoss(npc);
            else {
                npc.maxHealth = Math.round(npc.maxHealth * FINAL_HEALTH_MULTIPLIER);
                npc.health = npc.maxHealth;
            }
        }
    }
};


// Босс подземелья: крупный, с именем, усиленными статами и своим навыком;
// учитывается в достижениях и трофеях как босс (npc.boss)
DungeonRoom.prototype.makeBoss = function (npc) {
    const cfg = this.finalBoss;

    npc.boss = true;
    npc.bossName = cfg.name;
    npc.dropTough();
    npc.maxHealth = Math.round(npc.maxHealth * cfg.healthX);
    npc.health = npc.maxHealth;
    npc.damageMultiplier = (npc.damageMultiplier || 1) * cfg.damageX;
    npc.attackSpeed *= cfg.speedX || 1;
    npc.exp = Math.round(npc.exp * cfg.expX);
    if (cfg.skill) skills.init(npc, cfg.skill);
    npc.changed = true;
};


DungeonRoom.prototype.update = function () {
    // Мобы идут сами; ворот, победы и выхода касается только этот цикл. Монет и пополнения мобов в пещере нет
    Room.prototype.update.call(this);

    this.gates.forEach((gate) => {
        if (gate.open) return;

        const population = this.populations.find((it) => it.kind === 'hall' && it.hall === gate.hall);
        if (!population || population.num === 0) this.openGate(gate);
    });

    this.populations.forEach((population) => {
        if (population.done || population.num > 0) return;
        population.done = true;

        if (population.kind === 'final') this.finish();
        if (population.kind === 'branch') this.miniChest(population);
    });
};


DungeonRoom.prototype.openGate = function (gate) {
    gate.open = true;

    const index = this.bariers.indexOf(gate.bar);
    if (index >= 0) this.bariers.splice(index, 1);
    findpath.invalidate(this);

    events.room(this.ID, 'room', 'gate-open', {id: gate.id});
    sound_event.add('cave_gate', this.ID, (gate.rect.left + gate.rect.right) / 2, (gate.rect.top + gate.rect.bottom) / 2);
};


DungeonRoom.prototype.owner = function () {
    return players.get(this.ownerId) || null;
};


// Центр метки в пикселях: добыча падает на него
function center(rect) {
    return {x: (rect.left + rect.right) / 2, y: (rect.top + rect.bottom) / 2};
}


// Монеты вокруг точки
DungeonRoom.prototype.scatterCoins = function (point, count, radius) {
    for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2,
            pos = {x: point.x + Math.cos(angle) * radius, y: point.y + Math.sin(angle) * radius * 0.6};

        this.correctPosition(pos, 44, 22);
        this.addCoin(pos.x, pos.y, 3 + Math.floor(Math.random() * 3));
    }
};


// Вещь в пещере - уровня предела входа, а не героя; класс - по владельцу пещеры
DungeonRoom.prototype.dropItem = function (point, minRarity) {
    const owner = this.owner(),
        item = items.generate(this.baseLevel || 1, owner && owner.className, minRarity);

    this.addItem(point.x, point.y, item);
};


// Финальная группа побеждена: сундук и выход
DungeonRoom.prototype.finish = function () {
    if (this.finalDone) return;
    this.finalDone = true;

    const chest = center(this.template.markers.chests.find((it) => it.properties.kind === 'final'));

    const boss = this.finalBoss;

    this.dropItem(chest, this.depth >= 3 ? 2 : 1);
    if (this.depth >= 2) this.dropItem({x: chest.x + 30, y: chest.y + 10}, 0);
    // С боссом - ещё одна редкая вещь и больше монет
    if (boss) this.dropItem({x: chest.x - 30, y: chest.y + 16}, 1);
    this.scatterCoins(chest, 8 + 4 * this.depth + (boss ? 4 : 0), 70);

    sound_event.add('cave_win', this.ID, chest.x, chest.y);

    const spot = center(this.template.markers.exit),
        target = this.exitTarget();

    this.addTeleport(spot.x - EXIT_WIDTH / 2, spot.y + EXIT_HEIGHT / 2, null, target, 'cave-exit');
    this.exitTeleport = this.teleports[this.teleports.length - 1];

    const owner = this.owner();
    if (owner) {
        if (boss) {
            owner.notice('Босс «' + boss.name + '» повержен. Выход открыт');
            journal.add(owner, 'boss-win', {room: this.origin, name: boss.name});
        }
        else owner.notice('Пещера пройдена. Выход открыт');

        // Ключи от сундуков в тупиках Лабиринта лежат в пещере этого предела
        if (this.origin === 'labirint') {
            const count = 2 + Math.floor(Math.random() * 2);
            if (treasures.add(owner, 'labirint_key', count)) owner.notice('В сундуке пещеры: ключи Ниддавелья +' + count);
        }
    }
    events.room(this.ID, 'room', 'cave-cleared', {});
};


// Мини-сундук тупика: монеты и вещь с небольшим шансом
DungeonRoom.prototype.miniChest = function (population) {
    const chest = this.template.markers.chests.find((it) => it.properties.kind === 'mini' &&
        it.left >= population.location.left && it.right <= population.location.right &&
        it.top >= population.location.top && it.bottom <= population.location.bottom);
    if (!chest) return;

    const point = center(chest);

    this.scatterCoins(point, 6 + 2 * this.depth, 50);
    if (Math.random() < 0.3 + 0.1 * this.depth) this.dropItem(point, 0);
};


// Куда выходит герой: рядом со входом в комнату, где вошел (точка входа подбиралась достижимой,
// а случайная могла оказаться в замкнутой чаще, например между стволами Грибного Предела)
DungeonRoom.prototype.exitTarget = function () {
    const rooms = require('../rooms.js'),
        origin = rooms.get(this.origin) || rooms.get('start');

    if (origin.ID === this.origin && this.mouth) {
        const target = this.backTarget();
        if (origin.correctPosition) origin.correctPosition(target, EXIT_WIDTH, EXIT_HEIGHT);
        return target;
    }

    const pos = origin.randomPos(EXIT_WIDTH, EXIT_HEIGHT);

    if (origin.avoidLairs) origin.avoidLairs(pos);
    if (origin.correctPosition) origin.correctPosition(pos, EXIT_WIDTH, EXIT_HEIGHT);

    return {room_id: origin.ID, x: pos.x, y: pos.y};
};


DungeonRoom.prototype.info = function () {
    const info = LoadedRoom.prototype.info.call(this);

    info.dungeon = {
        depth: this.depth,
        theme: this.theme.name,
        gates: this.gates.map((gate) => ({
            id: gate.id, open: gate.open,
            x: gate.rect.left, y: gate.rect.top, width: gate.rect.right - gate.rect.left, height: gate.rect.bottom - gate.rect.top,
        })),
        cleared: this.finalDone,
    };

    return info;
};
