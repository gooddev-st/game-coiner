module.exports = Room;

const characters = require("../characters.js");
const Cartoon = require("../cartoon.js");
const Teleport = require("../teleport.js");
const log = require('../log');
const events = require('../events.js');
const LootList = require('../loot.js');
const NpcsList = require('../npcs');

require('../constants')();


function Room(settings) {
    this.ID = settings.ID;
    this.type = settings.type;

    this.width = settings.width || 2000;
    this.height = settings.height || 2000;

    this.dead_zone_left = settings.dead_zone_left || 10;
    this.dead_zone_top = settings.dead_zone_top || 65;
    this.dead_zone_right = settings.dead_zone_right || 10;
    this.dead_zone_bottom = settings.dead_zone_bottom || 0;

    this.cartoons = [];
    this.loot = new LootList('loot');
    this.teleports = [];

    // Прибавка к уровню мобов, рожденных в комнате (этап 4 RPG)
    this.mob_level = settings.mob_level || 0;

    this.min_level = settings.min_level || 1;

    this.npcs = new NpcsList(this.mob_level);

    // Когда в комнате последний раз был активный игрок; 0 - с запуска сервера не было, комната спит
    this.lastActiveTime = 0;
    this.awake = false;

    this.environment_id = settings.environment_id;

    // Лагеря - круги безопасности с костром: [{x, y, radius}]
    this.camps = settings.camps || [];

    // Есть вход в пещеру (этап 11)
    this.cave = !!settings.cave;
}


/**
 * Инициализация комнаты
 */
Room.prototype.initialize = function(){

};


/**
 * Случайная позиция на карте (с учетом размера спрайта, чтоб не выпирал)
 * @param width - ширина размещаемого спрайта
 * @param height - высота размещаемого спрайта
 * @param location
 * @returns {{x: *, y: *}}
 */
Room.prototype.randomPos = function(width, height, location){

    let _location = location || {
        left: this.dead_zone_left,
        right: (this.width - this.dead_zone_right - width),
        top: this.dead_zone_top + height,
        bottom: (this.height - this.dead_zone_bottom)
    };

    return {
        x: _location.left + Math.random() * (_location.right - _location.left),
        y: _location.top + Math.random() * (_location.bottom - _location.top),
    }
};


/**
 * Добавить телепорт
 * @param room_id
 * @param x
 * @param y
 * @param character_id
 * @param target
 */
Room.prototype.addTeleport = function(x, y, character_id, target, type){

    this.teleports.push(new Teleport(this.ID, x, y, character_id || characters.CHARACTER_TELEPORT, target, type));
};


/**
 * Вход в пещеру: телепорт-«ловушка» вдали от лагерей и стойбищ, срабатывает только с заданием «Пройди пещеру» (dungeon.js)
 */
// Размеры завала за входом в пещеру: на сколько выше входа и на сколько шире по бокам
const CAVE_ROCKS_HEIGHT = 120,
    CAVE_ROCKS_SIDE = 46,
    // Валуны у опор арки: вплотную к ней не подойти
    CAVE_FLANK = 26;

Room.prototype.addCave = function(){
    const width = 70, height = 50;
    let pos = this.randomPos(width, height);

    for (let i = 0; i < 30; i++) {
        const nearCamp = (this.camps || []).some((camp) => Math.hypot(pos.x - camp.x, pos.y - camp.y) < camp.radius + 200);
        if (!nearCamp) break;
        pos = this.randomPos(width, height);
    }

    if (this.avoidLairs) this.avoidLairs(pos);
    if (this.correctPosition) this.correctPosition(pos, width, height);

    // За входом - нагромождение камней (рисует клиент, teleport.js drawCave): места над ним должно хватать
    pos.y = Math.max(pos.y, CAVE_ROCKS_HEIGHT + height);

    this.addTeleport(pos.x, pos.y, null, {room_id: this.ID, x: pos.x, y: pos.y}, 'cave');

    // Груда - сплошная преграда для героев и мобов: к входу можно подойти только спереди
    this.bariers = this.bariers || [];
    this.bariers.push(
        {
            left: pos.x - CAVE_ROCKS_SIDE,
            right: pos.x + width + CAVE_ROCKS_SIDE,
            top: pos.y - height - CAVE_ROCKS_HEIGHT,
            bottom: pos.y - height,
        },
        {left: pos.x - CAVE_FLANK, right: pos.x, top: pos.y - height, bottom: pos.y},
        {left: pos.x + width, right: pos.x + width + CAVE_FLANK, top: pos.y - height, bottom: pos.y}
    );
    log('[cave] вход в пещеру: ' + this.ID + ' (' + Math.round(pos.x) + ', ' + Math.round(pos.y) + ')');
};


Room.prototype.lootEach = function(callback){
    this.loot.each(callback);
};


Room.prototype.cartoonsEach = function(callback){
    for(const i in this.cartoons){
        callback(i, this.cartoons[i]);
    }
};


Room.prototype.teleportsEach = function(callback){
    for(const i in this.teleports){
        callback(i, this.teleports[i]);
    }
};

Room.prototype.teleportsInfo = function(){
    let teleportsInfo = [];
     this.teleportsEach((i, it)=>{
        teleportsInfo.push(it.info());
    });
    return teleportsInfo;
};


Room.prototype.update = function () {

    // Сколько мобов идет к каждому луту: считаем раз за тик, дальше мобы правят счетчик сами
    this.claimedLoot = new Map();
    this.npcs.each((ID, npc)=>{
        if (npc.targetLootId) this.claimLoot(npc.targetLootId, 1);
    });

    //Движем мобов
    this.npcs.each((ID, npc)=>{
        npc.update();
    });
};


Room.prototype.claimLoot = function (id, delta) {
    if (!this.claimedLoot) return;

    const count = (this.claimedLoot.get(id) || 0) + delta;

    if (count > 0) this.claimedLoot.set(id, count);
    else this.claimedLoot.delete(id);
};


Room.prototype.addCoin = function (x, y, content){

    let coin = this.loot.add('coin', this.ID, x, y, content);

    events.room(this.ID, "room", "loot-create", {info: coin.info()});
};


Room.prototype.addSack = function (x, y, content){

    let item = this.loot.add('sack', this.ID, x, y, content);

    events.room(this.ID, "room", "loot-create", {info: item.info()});
};


/**
 * Вещь на земле
 * @param item - вещь (items.generate)
 */
Room.prototype.addItem = function (x, y, item){

    let loot = this.loot.add('item', this.ID, x, y, item);

    events.room(this.ID, "room", "loot-create", {info: loot.info()});
};


Room.prototype.addCartoon = function (x, y, spriteset_id, sprite_id, lifeTime){

    if(!spriteset_id) {
        console.log('Пытаемся добавить картон с несуществующим spriteset_id')
    }
    if(!sprite_id) {
        sprite_id = 0;
    }

    let cartoon = new Cartoon(this.ID, x, y, spriteset_id, sprite_id, lifeTime);
    this.cartoons.push(cartoon);

    events.room(this.ID, "room", "cartoon-create", {info: cartoon.info()});
};


//Удаляем "мертвых"
Room.prototype.cleanUp = function () {

    //TODO: Удалаять одним событием всё

    let now = (new Date()).getTime();
    //Удаляем "мертвые" картонки
    this.cartoonsEach((i, it)=>{
        if(it.deathDateTime && it.deathDateTime <= now){
            this.cartoons.splice(i, 1);
            events.room(this.ID, "room", "cartoon-remove", {info: it.info()});
        }
    });

    //Удаляем "мертвые" монеты
    this.loot.each((i, it)=>{
        if(it.isDie()){

            events.room(this.ID, "room", "loot-remove", {info: it.info()});

            this.loot.remove(i);
        }
    });

    //Удаляем "мертвых" мобов

    this.npcs.each((i, it)=>{
        if(it.isDie()){
            it.onDie();
            this.npcs.remove(i);
            this.populations[it.population_id].num--;

            events.room(this.ID, "room", "npc-remove", {info: it.info()});

        }
    });
};


Room.prototype.info = function(){
    return {
        ID: this.ID,
        type: this.type,
        width: this.width,
        height: this.height,
        cartoons: this.cartoons,
        loot: this.loot.listInfo(),
        teleports: this.teleportsInfo(),
        npcs: this.npcs.listInfo(),
        environment_id: this.environment_id,
        camps: this.camps,
    };
};
