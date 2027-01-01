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

    // Уровни мобов по типам (этап 16): {тип: {level, elite, health, maxNum, off}}
    this.mobs = settings.mobs || {};

    this.npcs = new NpcsList(this.mob_level, this.mobs);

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
// Груда камней, в которую ведет вход (спрайт static/i/cave_arch.png: те же полуширина и высота).
// Стены - вертикальные полосы по силуэту груды, чтобы нельзя было зайти на нее ни сверху, ни по бокам
const CAVE_ROCK_HALF = 84,
    CAVE_ROCK_HEIGHT = 124,
    // Профиль: 1 - (расстояние / полуширина) ^ степень; у груды бока крутые, поэтому степень выше, чем у купола
    CAVE_ROCK_POWER = 3,
    CAVE_ROCK_STRIP = 10,
    // Запас вниз от вершины силуэта: у груды неровный верх
    CAVE_ROCK_MARGIN = 4;

function caveRockWalls(x, y, width, height) {
    const walls = [],
        cx = x + width / 2,
        side = CAVE_ROCK_HALF - width / 2,
        add = (from, to) => {
            const far = Math.max(Math.abs(from - cx), Math.abs(to - cx)),
                top = y + 4 - CAVE_ROCK_HEIGHT * (1 - Math.pow(far / CAVE_ROCK_HALF, CAVE_ROCK_POWER)) + CAVE_ROCK_MARGIN,
                // Над самим входом (между опорами арки) стена только сверху: вход открыт спереди
                bottom = from >= x && to <= x + width ? y - height : y;

            if (top < bottom - 2) walls.push({left: from, right: to, top, bottom});
        };

    // Слева, над входом, справа: полосы по CAVE_ROCK_STRIP
    [[x - side, x], [x, x + width], [x + width, x + width + side]].forEach(([from, to]) => {
        const count = Math.max(1, Math.round((to - from) / CAVE_ROCK_STRIP)),
            step = (to - from) / count;

        for (let i = 0; i < count; i++) add(from + i * step, from + (i + 1) * step);
    });

    return walls;
}


Room.prototype.addCave = function(givenPos){
    const width = 70, height = 50;
    let pos = givenPos || this.randomPos(width, height);

    if (!givenPos) {
        for (let i = 0; i < 30; i++) {
            const nearCamp = (this.camps || []).some((camp) => Math.hypot(pos.x - camp.x, pos.y - camp.y) < camp.radius + 200),
                nearTeleport = this.teleports.some((teleport) => Math.hypot(pos.x - teleport.x, pos.y - teleport.y) < 250);
            if (!nearCamp && !nearTeleport) break;
            pos = this.randomPos(width, height);
        }

        if (this.avoidLairs) this.avoidLairs(pos);
        if (this.correctPosition) this.correctPosition(pos, width, height);
    }

    // За входом - груда камней (рисует клиент): места над ним должно хватать
    pos.y = Math.max(pos.y, CAVE_ROCK_HEIGHT + 8);

    this.addTeleport(pos.x, pos.y, null, {room_id: this.ID, x: pos.x, y: pos.y}, 'cave');

    // Груда - сплошная преграда для героев и мобов: к входу можно подойти только спереди
    this.bariers = this.bariers || [];
    caveRockWalls(pos.x, pos.y, width, height).forEach((wall) => this.bariers.push(wall));
    log('[cave] вход в пещеру: ' + this.ID + ' (' + Math.round(pos.x) + ', ' + Math.round(pos.y) + ')');
};


// Костер в центре каждого лагеря; спрайт 64x64 рисуется вверх от точки
Room.prototype.campfires = function(){
    for (const camp of this.camps) {
        this.cartoons.push(new Cartoon(this.ID, camp.x - 32, camp.y + 20, characters.SPRITESET_CAMPFIRE.ID, 0));
    }
};


// Каменный круг справа от костра первого лагеря (этап 13): стоит целиком внутри лагеря
const CIRCLE_WIDTH = 100,
    CIRCLE_HEIGHT = 64;

Room.prototype.addCircle = function(){
    const camp = this.camps[0];
    if (!camp) return;

    const x = camp.x + 90,
        y = camp.y + CIRCLE_HEIGHT / 2;

    // Куда приходят по кругу: по другую сторону костра, не на самом круге
    this.circleLanding = {x: camp.x - 100 - UNIT_WIDTH / 2, y: camp.y + 10 + UNIT_HEIGHT / 2};

    this.addTeleport(x, y, null, {room_id: this.ID, x: this.circleLanding.x, y: this.circleLanding.y}, 'circle');

    const circle = this.teleports[this.teleports.length - 1];
    circle.width = CIRCLE_WIDTH;
    circle.height = CIRCLE_HEIGHT;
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


/**
 * Трофей на земле
 * @param trophy - id трофея (quest_items)
 */
Room.prototype.addTrophy = function (x, y, trophy){

    let loot = this.loot.add('trophy', this.ID, x, y, trophy);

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
            if (this.populations && this.populations[it.population_id]) this.populations[it.population_id].num--;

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
        // Сундук героя в лагере (рисует клиент; открывается только в лагере)
        chest: this.chestSpot(),
        // Особые зоны/объекты пределов (этап 20)
        features: this.features || {},
        // Для предсказания движения на клиенте; dead_zone - [слева, сверху, справа, снизу]
        // По четыре числа на препятствие: left, top, right, bottom
        bariers: [].concat(...(this.bariers || []).map((it) => [it.left, it.top, it.right, it.bottom])),
        dead_zone: [this.dead_zone_left, this.dead_zone_top, this.dead_zone_right, this.dead_zone_bottom],
    };
};


// Где стоит сундук в лагере: сбоку от костра, внутри круга безопасности
Room.prototype.chestSpot = function(){
    if (!this.camps || !this.camps.length) return null;

    const camp = this.camps[0];
    return {x: camp.x + 124, y: camp.y - 86};
};
