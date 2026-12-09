/**
 * Вещь на земле (этап 5а): мешок со свечением цвета редкости, подбирает только игрок, лежит ограниченное время
 */
module.exports = ItemLoot;

const Loot = require("./loot");

const
    WIDTH = 28,
    HEIGHT = 35,
    LIFE_TIME = 60 * 1000; // мс на земле

const RARITY_IDS = ['common', 'rare', 'epic'];

/**
 * @param item - вещь (items.generate)
 */
function ItemLoot(ID, room_id, x, y, item) {
    Loot.call(this, ID, room_id, x, y, 'item_' + RARITY_IDS[item.rarity], 'item', WIDTH, HEIGHT, 1);

    this.item = item;
    this.expireAt = Date.now() + LIFE_TIME;
}

ItemLoot.prototype = Object.create(Loot.prototype);

ItemLoot.prototype.isDie = function () {
    return this.die || Date.now() >= this.expireAt;
};
