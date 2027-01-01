/**
 * Лут
 */
//TODO: вынести базовый класс
module.exports = LootList;

const Coin = require("./loot/coin");
const Sack = require("./loot/sack");
const Kaktoos = require("./loot/kaktoos");
const ItemLoot = require("./loot/item");
const TrophyLoot = require("./loot/trophy");
const findNearest = require('./lib/nearest.js');



function LootList(namedPrefix){
    this.items = {};
    this.count = 0;

    this.namedPrefix = namedPrefix;
    this.counter_for_naming = 0;

}

/**
 * Генерация имени лута
 * @type {number}
 */
LootList.prototype.getName = function () {
    this.counter_for_naming++;
    return (this.namedPrefix || 'item') + this.counter_for_naming;
};


LootList.prototype.add = function (loot_id, room_id, x, y, content) {


    let ID = this.getName();
    this.count++;

    switch(loot_id){
        case "coin":
            this.items[ID] = new Coin(ID, room_id, x, y, content);
            break;
        case "sack":
            this.items[ID] = new Sack(ID, room_id, x, y, content);
            break;
        case "item":
            // content - вещь
            this.items[ID] = new ItemLoot(ID, room_id, x, y, content);
            break;
        case "trophy":
            // content - id трофея (quest_items)
            this.items[ID] = new TrophyLoot(ID, room_id, x, y, content);
            break;
        default:
            //TODO: убрать. Создавать только по типу
            this.items[ID] = new Coin(ID, room_id, x, y, 1);
            break;
    }

    return this.items[ID];
};


LootList.prototype.remove = function (id) {
    if (id in this.items) {
        delete this.items[id];
        this.count--;
    }
};


LootList.prototype.get = function (id) {
    if (id in this.items) {
        return this.items[id];
    }
};


LootList.prototype.each = function (callback) {
    for (const i in this.items) {
        callback(i, this.items[i]);
    }
};


LootList.prototype.toArray = function () {
    const itemsArray = [];
    for (const i in this.items) {
        itemsArray.push(this.items[i]);
    }
    return itemsArray;
};


LootList.prototype.list = function () {
    return this.items;
};


LootList.prototype.size = function () {
    return Object.keys(this.items).length;
};


LootList.prototype.isEmpty = function () {
    return this.count === 0;
};


LootList.prototype.listInfo = function () {
    let itemsInfo = [];
    this.each((i, it)=>{
        itemsInfo.push(it.info());
    });
    return itemsInfo;
};


/**
 * Лут ближайший к позиции. Соответствующий условию
 * @param room_id
 * @param x
 * @param y
 * @param conditionFunc
 * @param self
 * @returns {*}
 */
LootList.prototype.nearest = function(room_id, x, y, conditionFunc, self) {
    return findNearest(this.items, room_id, x, y, conditionFunc, self);
};
