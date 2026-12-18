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


NpcsList.prototype.add = function (room_id, population_id, x, y, npc_id) {


    let ID = getName();

    switch(npc_id){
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
            this.npcs[ID] = new Npc(ID, x, y, room_id, npc_id, population_id);
            break;
    }

    // Тип из населения комнаты: character_id бывает вариантом спрайта
    this.npcs[ID].kind = npc_id;

    // Одна точка на все рождения: уровень от комнаты считается один раз и после телепорта не меняется
    const tuned = this.mobs[npc_id];
    if (tuned && tuned.level) this.npcs[ID].applyLevel(tuned.level, tuned);
    else this.npcs[ID].applyRoomLevel(this.mobLevel);

    // Командир: часть рождений типа, но не больше одного живого на тип в комнате
    if (tuned && tuned.variant && Math.random() < (tuned.variant.chance || 0) &&
        !Object.values(this.npcs).some((other) => other !== this.npcs[ID] && other.kind === npc_id && other.variant && !other.die)) {
        commander.make(this.npcs[ID], tuned.variant.skill);
    }

    return this.npcs[ID];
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
