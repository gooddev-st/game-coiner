/**
 * Мобы
 */
module.exports = NpcsList;

const Npc = require("./npcs/npc");
const commander = require("./npcs/commander.js");
const Gob = require("./npcs/gob");
const Prof = require("./npcs/prof");
const Dead = require("./npcs/dead");
const Doc = require("./npcs/doc");
const Mentor = require("./npcs/mentor");
const Mag = require("./npcs/mag");
const Skeleton = require("./npcs/skeleton");
const Kroko = require("./npcs/kroko");
const Koil = require("./npcs/koil");
const Gunner = require("./npcs/gunner");
const Juk = require("./npcs/juk");
const Darka = require("./npcs/darka");
const Ork = require("./npcs/ork");
const Elf = require("./npcs/elf");
const Pirat = require("./npcs/pirat");
const findNearest = require('./lib/nearest.js');
const ranks = require('./ranks.js');

/**
 * Генерация имени моба
 * @type {number}
 */
let counter_for_naming = 0;

const getName = function () {
    counter_for_naming++;
    return 'npc' + counter_for_naming;
};


/**
 * @param mobLevel - прибавка комнаты к уровню рожденных в ней мобов
 * @param mobs - уровни мобов комнаты по типам {тип: {level, elite, health}} (этап 16); типа нет - прибавка комнаты
 */
function NpcsList(mobLevel, mobs) {
    this.npcs = {};
    this.mobLevel = mobLevel || 0;
    this.mobs = mobs || {};

}


// Выбрать вариант рождения: базовый тип или один из рангов комнаты по весам
function pickSpawn(family, tuned, options) {
    const direct = ranks.get(family);

    // Призыв: всегда базовый вид, без рангов и командиров
    if (options && options.base) {
        return {
            kind: family,
            family: direct ? direct.family : family,
            rank: null,
            level: options.level != null ? options.level : (tuned && tuned.level),
        };
    }

    if (direct) return {kind: family, family: direct.family, rank: direct, level: tuned && tuned.level};

    if (tuned && Array.isArray(tuned.ranks) && tuned.ranks.length) {
        const total = tuned.ranks.reduce((sum, it) => sum + (it.weight || 1), 0);
        let roll = Math.random() * total,
            picked = tuned.ranks[tuned.ranks.length - 1];

        for (const it of tuned.ranks) {
            roll -= (it.weight || 1);
            if (roll < 0) {
                picked = it;
                break;
            }
        }

        const rank = ranks.get(picked.kind);
        return {
            kind: picked.kind,
            family: rank ? rank.family : family,
            rank,
            level: picked.level != null ? picked.level : (tuned.level || null),
        };
    }

    return {kind: family, family, rank: null, level: tuned && tuned.level};
}


// options: {level, commander} - свой уровень и навык командира у стойбища из карты
NpcsList.prototype.add = function (room_id, population_id, x, y, npc_id, options) {


    let ID = getName();
    const tuned = this.mobs[npc_id],
        spawn = pickSpawn(npc_id, tuned, options),
        family = spawn.family;

    switch(family){
        case "pirat":
            this.npcs[ID] = new Pirat(ID, x, y, room_id, population_id);
            break;
        case "elf":
            this.npcs[ID] = new Elf(ID, x, y, room_id, population_id);
            break;
        case "ork":
            this.npcs[ID] = new Ork(ID, x, y, room_id, population_id);
            break;
        case "darka":
            this.npcs[ID] = new Darka(ID, x, y, room_id, population_id);
            break;
        case "juk":
            this.npcs[ID] = new Juk(ID, x, y, room_id, population_id);
            break;
        case "gunner":
            this.npcs[ID] = new Gunner(ID, x, y, room_id, population_id);
            break;
        case "koil":
            this.npcs[ID] = new Koil(ID, x, y, room_id, population_id);
            break;
        case "kroko":
            this.npcs[ID] = new Kroko(ID, x, y, room_id, population_id);
            break;
        case "skeleton":
            this.npcs[ID] = new Skeleton(ID, x, y, room_id, population_id);
            break;
        case "mag":
            this.npcs[ID] = new Mag(ID, x, y, room_id, population_id);
            break;
        case "doc":
            this.npcs[ID] = new Doc(ID, x, y, room_id, population_id);
            break;
        case "dead":
            this.npcs[ID] = new Dead(ID, x, y, room_id, population_id);
            break;
        case "prof":
            this.npcs[ID] = new Prof(ID, x, y, room_id, population_id);
            break;
        case "mentor":
            this.npcs[ID] = new Mentor(ID, x, y, room_id, population_id);
            break;
        case "gob":
            this.npcs[ID] = new Gob(ID, x, y, room_id, population_id);
            break;
        default:
            //TODO: убрать. Создавать только по типу
            //character_id === npc_id
            this.npcs[ID] = new Npc(ID, x, y, room_id, spawn.rank ? spawn.rank.character_id : npc_id, population_id);
            break;
    }

    const npc = this.npcs[ID];

    // Тип из населения комнаты: character_id бывает вариантом спрайта
    npc.family = family;
    npc.kind = spawn.kind;
    npc.rank = spawn.rank ? spawn.kind : null;

    // Одна точка на все рождения: уровень от комнаты считается один раз и после телепорта не меняется
    const level = (options && options.level) || spawn.level;
    if (level) npc.applyLevel(level, tuned);
    else npc.applyRoomLevel(this.mobLevel);

    // Ранг: свой лист и множители поверх уровня комнаты
    if (spawn.rank) npc.applyRank(spawn.rank);

    // Командир: часть рождений базового типа, но не больше одного живого на тип в комнате.
    // На рангах командиров пока не делаем.
    if (!(options && options.summon) && !spawn.rank && tuned && tuned.variant && Math.random() < (tuned.variant.chance || 0) &&
        !Object.values(this.npcs).some((other) => other !== npc && !other.rank && other.family === family && other.variant && !other.die)) {
        commander.make(npc, tuned.variant.skill);
    }

    if (options && options.commander && !npc.variant) commander.make(npc, options.commander);

    // Призванный моб слабее обычного и не даёт полного опыта
    if (options && options.summon) {
        npc.dropTough();
        npc.maxHealth = Math.max(1, Math.round(npc.maxHealth * 0.35));
        npc.health = npc.maxHealth;
        npc.damageMultiplier = (npc.damageMultiplier || 1) * 0.5;
        npc.exp = Math.round((npc.exp || 0) * 0.25);
        npc.summon = true;
        npc.summonedBy = options.summonedBy || null;
    }

    return npc;
};


/**
 * Добавить спутника героя (этап 12а): не в population, level = null, вид из companions.js
 */
NpcsList.prototype.addCompanion = function (room_id, x, y, owner, kind) {
    const Companion = require('./npcs/companion'),
        ID = getName(),
        npc = new Companion(ID, x, y, room_id, owner, kind);

    this.npcs[ID] = npc;
    return npc;
};


NpcsList.prototype.remove = function (id) {
    if (id in this.npcs) {
        delete this.npcs[id];
    }
};


NpcsList.prototype.get = function (id) {
    if (id in this.npcs) {
        return this.npcs[id];
    }
};


NpcsList.prototype.each = function (callback) {
    for (const i in this.npcs) {
        callback(i, this.npcs[i]);
    }
};


NpcsList.prototype.toArray = function () {
    const npcsArray = [];
    for (const i in this.npcs) {
        npcsArray.push(this.npcs[i]);
    }
    return npcsArray;
};


NpcsList.prototype.list = function () {
    return this.npcs;
};


NpcsList.prototype.size = function () {
    return Object.keys(this.npcs).length;
};


NpcsList.prototype.listInfo = function () {
    let npcsInfo = [];
    this.each((i, it)=>{
        npcsInfo.push(it.info());
    });
    return npcsInfo;
};


/**
 * Моб ближайший к позиции. Соответствующий условию
 * @param room_id
 * @param x
 * @param y
 * @param conditionFunc
 * @param self
 * @returns {*}
 */
NpcsList.prototype.nearest = function(room_id, x, y, conditionFunc, self) {
    return findNearest(this.npcs, room_id, x, y, conditionFunc, self);
}
