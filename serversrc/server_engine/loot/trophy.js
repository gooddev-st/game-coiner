/**
 * Трофей на земле: подбирает любой герой, лежит ограниченное время, после подбора стекается в сумку
 */
module.exports = TrophyLoot;

const Loot = require("./loot");
const quest_items = require("../quest_items.js");

const
    WIDTH = 28,
    HEIGHT = 35,
    LIFE_TIME = 60 * 1000;

/**
 * @param trophy - id вида трофея
 */
function TrophyLoot(ID, room_id, x, y, trophy) {
    const def = quest_items.get(trophy) || {};

    Loot.call(this, ID, room_id, x, y, def.icon || 'trophy-gob-ear', 'trophy', WIDTH, HEIGHT, 1);

    this.trophy = trophy;
    this.quantity = 1;
    this.expireAt = Date.now() + LIFE_TIME;
}

TrophyLoot.prototype = Object.create(Loot.prototype);

TrophyLoot.prototype.isDie = function () {
    return this.die || Date.now() >= this.expireAt;
};
