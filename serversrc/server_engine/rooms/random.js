module.exports = RandomRoom;

const Room = require("./room");
const Coin = require("../loot/coin");
const Cartoon = require("../cartoon");
const rooms = require("../rooms");
const events = require('../events.js');
const ENVIRONMENTS = require("./environments");
const camps = require("../camps");
const characters = require("../characters");
const gates = require("./gates");
const findpath = require("../lib/findpath");
const log = require('../log');

// px: ближе этого к центру стойбища игрока по телепорту не сажаем
const LANDING_CLEARANCE = 300;


function RandomRoom(settings) {
    Room.call(this, settings);

    this.entities_num = settings.entities_num;

    this.cartoons_num = settings.cartoons_num;
    this.teleports_num = settings.teleports_num;

    this.coins_max_limit = settings.coins_max_limit;
    this.coins_num = settings.coins_num;

    //Для генерации монет
    this.generation_faza = 0.0;
    this.generation_interval = settings.coins_generate_interval || COINS_GENERATE_INTERVAL;

    //Популяции мобов
    this.populations = settings.populations;

    // Настройка мобов комнаты: выключенные типы не рождаются, у элит свое число
    for (const key of Object.keys(this.populations || {})) {
        const population = this.populations[key],
            tuned = this.mobs[population.monster || key];

        if (!tuned) continue;
        if (tuned.off) delete this.populations[key];
        else if (tuned.maxNum) population.maxNum = tuned.maxNum;
    }

    this.randomLoot(this.coins_num);
    this.randomCartoons(this.cartoons_num);
    this.campfires();

    // Особые механики пределов (этап 20)
    this.features = roomFeatures(this);

    this.generateNpcs();
}

RandomRoom.prototype = Object.create(Room.prototype);


// Зоны особых механик случайных комнат (координаты в пикселях карты)
function roomFeatures(room) {
    if (room.ID === 'tartar') {
        return {
            dark: [
                {x: 600, y: 100, w: 140, h: room.height - 200},
                {x: 2200, y: 100, w: 140, h: room.height - 200},
                {x: 300, y: 700, w: 1100, h: 140},
            ],
        };
    }
    if (room.ID === 'hell') {
        return {
            lava: [
                {x: 150, y: 200, rx: 110, ry: 70},
                {x: 650, y: 180, rx: 95, ry: 60},
                {x: 120, y: 700, rx: 70, ry: 45},
            ],
        };
    }
    if (room.ID === 'paradise') {
        return {
            springs: [
                {x: 780, y: 850, r: 65},
                {x: 220, y: 2200, r: 65},
                {x: 780, y: 2500, r: 60},
            ],
        };
    }
    return {};
}


RandomRoom.prototype.initialize = function () {
    this.randomTeleports(this.teleports_num);
    // Постоянные проходы вперед по уровням
    gates.place(this, gates.forward(this));

    this.addCircle();

    // Круг появился после стартовой генерации NPC: выталкиваем квестодателей из его зоны
    this.npcs.each((id, npc) => npc.pushOutOfCircle(this));

    // Вход в пещеру: место достижимо от лагеря, не у врат/круга/стойбищ, груда камней не перекрывает проход
    if (this.cave) {
        const spot = gates.findCaveSpot(this);
        if (spot) {
            this.addCave(spot);
            findpath.invalidate(this);
        }
        else {
            log('[cave] нет места для входа: ' + this.ID);
        }
    }

    // Деревья и кусты не должны закрывать лагерь, круг, врата и вход в пещеру
    this.clearEntranceCartoons();
};


RandomRoom.prototype.clearEntranceCartoons = function () {
    const points = (this.camps || []).map((c) => ({x: c.x, y: c.y, r: c.radius + 40}));

    (this.teleports || []).forEach((t) => {
        const kind = t.type,
            x = t.x + (t.width || 70) / 2,
            y = t.y - (t.height || 50) / 2,
            r = kind === 'cave' ? 210 : kind === 'gate' ? 180 : 150;
        points.push({x, y, r});
    });

    this.cartoons = (this.cartoons || []).filter((c) => c.spriteset_id === 'campfire' ||
        !points.some((p) => Math.hypot(c.x - p.x, c.y - p.y) < p.r));
};

/**
 * Случайная позиция на карте (с учетом размера спрайта, чтоб не выпирал)
 * @param width - ширина размещаемого спрайта
 * @param height - высота размещаемого спрайта
 * @returns {{x: *, y: *}}
 */
RandomRoom.prototype.randomPos = function(width, height, location){
    // Участок комнаты (например, место обитания моба)
    if (location) return Room.prototype.randomPos.call(this, width, height, location);

    let pos;

    // Лагерь пустой: ни монет, ни декораций, ни телепортов
    for (let i = 0; i < 20; i++) {
        pos = {
            x: this.dead_zone_left + Math.random() * (this.width - this.dead_zone_left - this.dead_zone_right - width),
            y: this.dead_zone_top + Math.random() * (this.height - this.dead_zone_top - this.dead_zone_bottom - height),
        };

        if (!camps.find(this, pos.x + width / 2, pos.y - height / 2)) break;
    }

    return pos;
};


/**
 * Где рождается моб популяции: в круге стойбища (home), в заданном участке (location) или где угодно
 */
RandomRoom.prototype.populationPos = function(population, width, height){
    return population.home ? homePoint(population.home) : this.randomPos(width, height, population.location);
};


/**
 * Случайная точка в круге стойбища
 */
function homePoint(home){
    const angle = Math.random() * Math.PI * 2,
        distance = home.radius * Math.sqrt(Math.random());

    return {x: home.x + Math.cos(angle) * distance, y: home.y + Math.sin(angle) * distance};
}


/**
 * Не сажаем в стойбище: игрок, попавший в лагерь мобов, сразу в бою
 * @param pos - {x, y}, меняется на месте
 */
RandomRoom.prototype.avoidLairs = function(pos){
    const lairs = Object.values(this.populations || {}).map((population) => population.home).filter(Boolean);

    for (let i = 0; i < 20 && lairs.some((home) => Math.hypot(pos.x - home.x, pos.y - home.y) < LANDING_CLEARANCE); i++) {
        const fresh = this.randomPos(70, 30);
        pos.x = fresh.x;
        pos.y = fresh.y;
    }

    return pos;
};


RandomRoom.prototype.randomCartoons = function(num){
    let spriteset = ENVIRONMENTS[this.environment_id].cartoonsSpriteset;

    for(let i = 0; i<num; i++){
        let sprite_id = Math.floor(Math.random()*spriteset.size),
            pos = this.randomPos(44, 22);

        this.cartoons.push(new Cartoon(this.ID, pos.x, pos.y, spriteset.ID, sprite_id));
    }
};


RandomRoom.prototype.randomLoot = function(num){

    for(let i = 0; i<num; i++){
        let content = 1 + Math.floor(Math.random()*5),
            pos = this.randomPos(44, 22);

        this.loot.add('coin', this.ID, pos.x, pos.y, content);
    }

    /*for(let i = 0; i<num; i++){
        let content = 13,// + Math.floor(Math.random()*5),
            pos = this.randomPos(41, 40);

        this.loot.add('kaktoos', this.ID, pos.x, pos.y, content);
    }*/
};


RandomRoom.prototype.randomTeleports = function(num){

    for(let i = 0; i<num; i++){
        let pos = this.randomPos(70,30);

        let roomsArray = rooms.toArray(),
            room_id = roomsArray[Math.floor(Math.random()*roomsArray.length)].ID;

        //Цели в финишной комнате - в стартовую
        if(room_id==='finish'){
            room_id = 'start';
        }

        let
            room = rooms.get(room_id),
            target = {
                room_id: room_id,
                x: room.dead_zone_left + Math.random()*(room.width - room.dead_zone_left - room.dead_zone_right),
                y: room.dead_zone_top + Math.random()*(room.height - room.dead_zone_top - room.dead_zone_bottom),
            };

        if (room.avoidLairs) room.avoidLairs(target);

        this.addTeleport(pos.x, pos.y, null, target)
    }
};


RandomRoom.prototype.update = function () {


    //Рождаем мобов с заданным интервалом
    this.genNpcs();


    //Рождаем монеты
    this.genCoins();

    Room.prototype.update.call(this);
};


//Генерим мобов
RandomRoom.prototype.generateNpcs = function (){

    if(!this.populations) return;

    //Все популяции мобов
    for(let character_id in this.populations){

        //До максимального количества
        for(let i=0; i<this.populations[character_id].maxNum;i++){
            let pos = this.populationPos(this.populations[character_id], 100, 100);
            const npc = this.npcs.add(this.ID, character_id, pos.x, pos.y, this.populations[character_id].monster || character_id);
            npc.pushOutOfCircle(this);
        }

        //Отметим сколько их теперь
        this.populations[character_id].num = this.populations[character_id].maxNum;
        //Инитим таймер рождений
        this.populations[character_id].faza = this.populations[character_id].maxNum;
    }
};


//Порождаем монеты с заданным интервалом
RandomRoom.prototype.genCoins = function () {

    if(this.generation_faza > this.generation_interval){
        this.generation_faza -= this.generation_interval;

        //Если не превышен лимит для комнаты
        if(this.loot.size() < this.coins_max_limit) {

            //Создаем монету
            let content = 1 + Math.floor(Math.random()*5),
                pos = this.randomPos(44, 22);

            let coin = this.loot.add('coin', this.ID, pos.x, pos.y, content);

            events.room(this.ID, "room", "loot-create", {info: coin.info()});
        }
    }
    this.generation_faza += STEP;
};


//Порождаем мобов с заданным интервалом
RandomRoom.prototype.genNpcs = function () {
    if(!this.populations) return;

    if(Object.keys(this.populations).length===0) return;

    //Для каждого типа
    for(let character_id in this.populations) {

        let character = this.populations[character_id];

        //По игровому таймеру. Предполагается, что не больше одного за тик
        if (character.faza > character.interval) {
            character.faza -= character.interval;

            //Если не превышен лимит
            if (character.num < character.maxNum) {

                //Создаем моба
                let pos = this.populationPos(character, 44, 22),
                    npc = this.npcs.add(this.ID, character_id, pos.x, pos.y, character.monster || character_id);
                npc.pushOutOfCircle(this);
                character.num++;

                events.room(this.ID, "room", "npc-create", {info: npc.info()});
            }
        }
        character.faza += STEP;
    }
};


RandomRoom.prototype.info = function(){
    const infoData = Room.prototype.info.call(this);
    infoData.entities_num = this.entities_num;
    // Стойбища: клиент рисует вокруг них декорации и подписывает на миникарте
    infoData.lairs = Object.values(this.populations || {})
        .filter((population) => population.home && population.lair)
        .map((population) => ({x: population.home.x, y: population.home.y, kind: population.lair}));
    return infoData;
};
