/**
 * Загружаемая комната
 * (из Tile Map Editor)
 */

const fs = require('fs');
const path = require('path');
const log = require('../log');
module.exports = LoadedRoom;

const Room = require("./room");
const events = require('../events.js');
const collisions = require('../lib/collisions');
const findpath = require('../lib/findpath');
const gates = require('./gates');
const camps = require('../camps');

require("../constants")();

const TELEPORT_WIDTH = 70,
    TELEPORT_HEIGHT = 50;


function LoadedRoom(settings) {
    Room.call(this, settings);

    this.mapFile = settings.file;

    // Нужен лагерь с каменным кругом: место ищется после загрузки карты
    this.wantsCamp = !!settings.camp;

    this.isLoaded = false;

    this.width = 1300;
    this.height = 1400;

    this.bariers = [];

    this.coins_max_limit = settings.coins_max_limit;
    this.coins_num = settings.coins_num;

    this.teleports_num = settings.teleports_num || 0;

    //Для генерации монет
    this.generation_faza = 0.0;
    this.generation_interval = settings.coins_generate_interval || COINS_GENERATE_INTERVAL;

    //Популяции мобов
    this.populations = [];
    // Сверх населения из карты (слой populations)
    this.extraPopulations = settings.populations || [];
    // Квестодатель, которого карта не содержит: встает у лагеря (этап 16)
    this.questGiver = settings.quest_giver || null;
    // Декоративные метки карты: деревни, хижины, старые кладбища
    this.lairMarks = [];
    // Явная точка пещеры из слоя markers (иначе ищется автоматически)
    this.mapCave = null;

    // Сундуки в тупиках Лабиринта (координаты выверены по стенам карты)
    if (this.ID === 'labirint') {
        this.features = {
            chests: [
                {id: 'lab-1', x: 752, y: 1520},
                {id: 'lab-2', x: 1232, y: 2128},
                {id: 'lab-3', x: 528, y: 3024},
                {id: 'lab-4', x: 496, y: 3888},
            ],
        };
    }
}

LoadedRoom.prototype = Object.create(Room.prototype);

/**
 * Загрузка карты
 */
LoadedRoom.prototype.load = function (callback) {

    fs.readFile(
        path.resolve(__dirname, "../../../static/maps/", this.mapFile),
        "utf8",
        (err, data) => {

            let map;

            if(err){
                log('Ошибка загрузки комнаты');
                log(err);
                process.exit(err.errno);
                return;
            }
            try {
                map = JSON.parse(data);
            }
            catch (e){
                log('Ошибка разбора комнаты');
                log(e);
                process.exit(1);
            }

            //Разберем файл
            this.parseMap(map);

            findpath.prepareGraph(this, UNIT_WIDTH, UNIT_HEIGHT);

            this.isLoaded = true;

            callback();
        }
    );
};


LoadedRoom.prototype.parseMap = function (map) {
    this.width = map.width*map.tilewidth;
    this.height = map.height*map.tileheight;

    this.tileWidth = map.tilewidth;
    this.tileHeight = map.tileheight;

    let bariersLayer = map.layers.find((it, i)=>{
        return (it.type==="objectgroup" && it.name==="bariers" && it.objects);
    });

    let populationsLayer = map.layers.find((it, i)=>{
        return (it.type==="objectgroup" && it.name==="populations" && it.objects);
    });


    //Преграды
    if(bariersLayer){
        for(let i in bariersLayer.objects){
            let bar = bariersLayer.objects[i];

            this.bariers.push({left: bar.x, top: bar.y, right: bar.x+bar.width, bottom: bar.y+bar.height});
        }
    }


    //Популяции мобов
    if(populationsLayer){
        for(let i in populationsLayer.objects){
            let population = populationsLayer.objects[i],
                properties = population.properties || {},
                location = {
                    left: population.x,
                    top: population.y,
                    right: population.x + population.width,
                    bottom: population.y + population.height
                },
                // Стойбище из карты: лагерь мобов вокруг центра области (декорации и поводок)
                home = properties.lair ? {
                    x: (location.left + location.right) / 2,
                    y: (location.top + location.bottom) / 2,
                    radius: Math.min(location.right - location.left, location.bottom - location.top) / 2,
                } : null;

            // Настройка мобов комнаты (этап 16): выключенные типы пропускаем, у элит свое число
            const tuned = this.mobs[properties.monster || 'skeleton'];
            if (tuned && tuned.off) continue;

            this.populations.push({
                location,
                maxNum: (tuned && tuned.maxNum) || properties.maxNum || 1,
                monster: properties.monster || 'skeleton',
                spawnTime: properties.spawnTime || 1.0,
                home,
                lair: properties.lair || null,
                leash: Number(properties.leash) || 600,
                stayHome: !!properties.stayHome,
                level: Number(properties.level) || null,
                commander: properties.commander || null,
            });
        }
        // log(this.populations);
    }

    this.extraPopulations.forEach((population) => this.populations.push(Object.assign({}, population)));

    // Метки-декорации: деревни, хижины, кладбища
    const lairsLayer = map.layers.find((it) => it.type === 'objectgroup' && it.name === 'lairs');
    if (lairsLayer) {
        this.lairMarks = (lairsLayer.objects || []).map((o) => ({
            x: o.x + (o.width || 0) / 2,
            y: o.y + (o.height || 0) / 2,
            kind: (o.properties && o.properties.kind) || o.name,
        }));
    }

    const markersLayer = map.layers.find((it) => it.type === 'objectgroup' && it.name === 'markers');
    if (markersLayer) {
        const cave = (markersLayer.objects || []).find((o) => o.type === 'cave' || o.name === 'cave');
        if (cave) this.mapCave = {x: cave.x, y: cave.y};
    }
};


LoadedRoom.prototype.initialize = function () {

    let target = {
        room_id: PLAYER_START_ROOM,
        x: PLAYER_START_X,
        y: PLAYER_START_Y,
    };

    this.load(()=>{

        if (this.wantsCamp) this.placeCamp();

        // Квестодатель у лагеря: гуляет в нем сам (npc.js homeCamp), здесь только место рождения
        if (this.questGiver && this.camps[0]) {
            const camp = this.camps[0];

            this.populations.push({
                location: {left: camp.x - 120, top: camp.y - 120, right: camp.x + 120, bottom: camp.y + 120},
                maxNum: 1,
                monster: this.questGiver,
                spawnTime: 30.0,
                stayHome: true,
            });
        }

        // Постоянные проходы вперед по уровням (из Финиша - на Старт, ниже)
        if (this.ID !== 'finish') gates.place(this, gates.forward(this));

        this.randomLoot(this.coins_num);
        this.randomTeleports(this.teleports_num);
        // this.addCartoons(this.cartoons_num);

        // Вход в пещеру: явная метка карты или достижимое место от лагеря/точки прихода
        if (this.cave) {
            const spot = this.mapCave || gates.findCaveSpot(this);
            if (spot) {
                this.addCave(spot);
                findpath.invalidate(this);
            }
            else log('[cave] нет места для входа: ' + this.ID);
        }

        this.generateNpcs();
    });




    if(this.ID==='finish'){
        //На стартовую
        this.addTeleport( 3000, 750, null, target, 'normal');
    }

};


LoadedRoom.prototype.info = function(){
    const infoData = Room.prototype.info.call(this);
    infoData.map_file = this.mapFile;
    infoData.lairs = (this.lairMarks || []).concat((this.populations || [])
        .filter((population) => population.home && population.lair)
        .map((population) => ({x: population.home.x, y: population.home.y, kind: population.lair})));
    return infoData;
};


LoadedRoom.prototype.correctBarPosition = function(bar){
    //Если внутри препятствия - скорректируем
    if(this.bariers) {
        for (let i in this.bariers){
            if(collisions.touchBar(bar, this.bariers[i])){
                collisions.correctBarTouch(bar, this.bariers[i]);
            }
        }
    }

    // Если уперлись в границу карты
    collisions.correctByRoomBorder(bar, this);
};


/**
 * Выталкиваем лут с барьеров и из-за границ комнаты
 * @param pos
 * @param width
 * @param height
 */
LoadedRoom.prototype.correctPosition = function(pos, width, height){

    let bar = {x: pos.x, y: pos.y, width: width, height: height};

    this.correctBarPosition(bar);

    // Лагерь пустой: ни лута, ни мобов, ни телепортов
    const camp = camps.find(this, bar.x + width / 2, bar.y - height / 2);
    if (camp) {
        const cx = bar.x + width / 2 - camp.x,
            cy = bar.y - height / 2 - camp.y,
            distance = Math.hypot(cx, cy) || 1;

        bar.x += cx / distance * (camp.radius - distance + 1);
        bar.y += cy / distance * (camp.radius - distance + 1);

        this.correctBarPosition(bar);
    }

    pos.x = bar.x;
    pos.y = bar.y;
};


// Лагерь с костром и каменным кругом (этап 13)
const CAMP_RADIUS = 200;

LoadedRoom.prototype.placeCamp = function () {
    const spot = gates.findCampSpot(this, CAMP_RADIUS);

    if (!spot) {
        log('[camp] нет места для лагеря: ' + this.ID);
        return;
    }

    this.camps.push({x: spot.x, y: spot.y, radius: CAMP_RADIUS});
    this.campfires();
    this.addCircle();
};



/**
 * Телепорты в случайные места карты, ведут в случайную комнату (цель меняется после каждого срабатывания)
 */
LoadedRoom.prototype.randomTeleports = function(num){
    for(let i = 0; i < num; i++){
        const pos = this.randomPos(TELEPORT_WIDTH, TELEPORT_HEIGHT);

        this.correctPosition(pos, TELEPORT_WIDTH, TELEPORT_HEIGHT);

        this.addTeleport(pos.x, pos.y, null, {room_id: this.ID, x: pos.x, y: pos.y}, 'random');

        this.teleports[this.teleports.length - 1].randomizeTarget();
    }
};


LoadedRoom.prototype.randomLoot = function(num, width, height){

    let lootWidth = width==undefined ? 44 : width,
        lootHeight = height==undefined ? 22 : height,
        content, pos, bar;

    for(let i = 0; i<num; i++){
        content = 1 + Math.floor(Math.random()*5);//Случайная стоимость от 1 до 5
        pos = this.randomPos(lootWidth, lootHeight);

        //Выталкиваем лут с барьеров и из-за границ комнаты
        this.correctPosition(pos, lootWidth, lootHeight);

        this.loot.add('coin', this.ID, pos.x, pos.y, content);
    }

    /*for(let i = 0; i<num; i++){
        let content = 13,// + Math.floor(Math.random()*5),
            pos = this.randomPos(41, 40);

        this.loot.add('kaktoos', this.ID, pos.x, pos.y, content);
    }*/
};





// Точка рождения популяции: в круге стойбища (home) или в заданном прямоугольнике
LoadedRoom.prototype.populationPos = function (population, width, height) {
    if (!population.home) return this.randomPos(width, height, population.location);

    const angle = Math.random() * Math.PI * 2,
        distance = population.home.radius * Math.sqrt(Math.random());

    return {x: population.home.x + Math.cos(angle) * distance, y: population.home.y + Math.sin(angle) * distance};
};


//Генерим мобов
LoadedRoom.prototype.generateNpcs = function (){

    if(!this.populations) return;

    let character_id;

    for(let k = 0; k < this.populations.length;k++){

        //До максимального количества
        for(let i=0; i<this.populations[k].maxNum;i++){
            let pos = this.populationPos(this.populations[k], 100, 100);

            this.correctPosition(pos, 100, 100);

            character_id = this.populations[k].monster || 'skeleton';

            const npc = this.npcs.add(this.ID, k, pos.x, pos.y, character_id, this.populations[k]);
            npc.pushOutOfCircle(this);
        }

        //Отметим сколько их теперь
        this.populations[k].num = this.populations[k].maxNum;
        //Инитим таймер рождений
        this.populations[k].faza = 0.0;
    }
};


LoadedRoom.prototype.update = function (){
    //Рождаем мобов с заданным интервалом
    this.genNpcs();


    //Рождаем монеты
    this.genCoins();

    Room.prototype.update.call(this);
};





//Порождаем монеты с заданным интервалом
LoadedRoom.prototype.genCoins = function () {

    if(this.generation_faza > this.generation_interval){
        this.generation_faza -= this.generation_interval;

        //Если не превышен лимит для комнаты
        if(this.loot.size() < this.coins_max_limit) {

            //Создаем монету
            let content = 1 + Math.floor(Math.random()*5),
                pos = this.randomPos(44, 22);

            this.correctPosition(pos, 44, 22);

            let coin = this.loot.add('coin', this.ID, pos.x, pos.y, content);

            events.room(this.ID, "room", "loot-create", {info: coin.info()});
        }
    }
    this.generation_faza += STEP;
};


//Порождаем мобов с заданным интервалом
LoadedRoom.prototype.genNpcs = function () {
    if(!this.populations) return;

    if(this.populations.length===0) return;

    //Для каждого типа
    for(let k = 0; k < this.populations.length; k++) {

        let population = this.populations[k];

        //По игровому таймеру. Предполагается, что не больше одного за тик
        if (population.faza > population.spawnTime) {
            population.faza -= population.spawnTime;

            //Если не превышен лимит
            if (population.num < population.maxNum) {

                //Создаем моба
                let pos = this.populationPos(population, 44, 44);

                this.correctPosition(pos, 44, 44);

                let character_id = population.monster;

                let npc = this.npcs.add(this.ID, k, pos.x, pos.y, character_id, population);
                npc.pushOutOfCircle(this);
                population.num++;

                events.room(this.ID, "room", "npc-create", {info: npc.info()});
            }
        }
        population.faza += STEP;
    }
};