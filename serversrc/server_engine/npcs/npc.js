/**
 * Модуль Npc (NotPlayerCharacter) - базовый Npc
 * @type {Npc}
 */
module.exports = Npc;


const seals = require('../seals.js');
const trophies = require('../trophies.js');
const events = require("../events.js");
const control = require("../lib/control.js");
const rooms = require("../rooms.js");
const players = require("../players.js");
const log = require("../log");
require("../constants")();

const sound_event = require('../sound_event.js');//звуковые события

const cemetery = require('../cemetery'),
    findpath = require('../lib/findpath'),
    collisions = require('../lib/collisions'),
    {round1} = require('../lib/delta');

const Claws = require("../weapons").Claws;
const balance = require("../balance.js");
const camps = require("../camps.js");
const skills = require("./skills.js");
const profiles = require("./profiles.js");
const items = require("../items.js");
const quest_items = require('../quest_items.js');
const rush = require('../rush.js');
const shop = require("../shop.js");

/**
 * Константы персонажей
 */
const characters = require('../characters.js');

const
    NPC_WIDTH = 44.0,
    NPC_HEIGHT = 44.0,
    NPC_SPEED = 100,
    VIEW_DISTANCE = 250,
    ATTACK_DISTANCE = 50,
    PATH_REPLAN_DISTANCE = 30, // смещение цели, после которого путь пересчитывается
    PATH_REPLAN_INTERVAL = 0.3, // в секундах, минимальная пауза между пересчетами
    SEPARATION_FACTOR = 0.8, // мобы расходятся, если ближе этой доли от своего размера
    SEPARATION_SPEED = 60, // пикселей в секунду
    COMMANDER_DROP_BONUS = 0.4, // прибавка к шансу вещи с командира
    RANK_DROP_BONUS = 0.2, // прибавка к шансу вещи с ранга (отдельно от командира)
    CAMP_WANDER = 0.8, // доля радиуса лагеря, в которой гуляет квестодатель
    HOME_MARGIN = 100, // px: насколько моб может выйти за свое место обитания в погоне
    LEASH = 600, // px: дальше этого от центра стойбища моб бросает погоню и возвращается
    LEASH_HEAL = 0.25, // доля здоровья в секунду, пока моб возвращается в стойбище
    LEASH_HEAL_DELAY = 10000, // мс: столько моб не лечится после последнего урона (иначе толчком за поводок его вылечить)
    IGNORE_TARGET_TIME = 5, // в секундах, сколько не выбирать игрока или моба, к которому нет пути
    MOB_LEVEL_POWER_BONUS = 0.15, // здоровье и урон моба за уровень прибавки комнаты (легаси applyRoomLevel)
    MOB_LEVEL_EXP_BONUS = 0.2, // опыт за моба за уровень прибавки комнаты (легаси applyRoomLevel)
    MOB_POWER_MIN = 0.5, // здоровье и урон не ниже этой доли базы, если уровень ниже базового (легаси)
    MOB_HEALTH_BASE = 100, // здоровье моба 1 уровня
    MOB_HEALTH_PER_LEVEL = 0.15, // +15% здоровья за уровень
    MOB_DAMAGE_PER_LEVEL = 0.10, // +10% урона за уровень
    // Выше этого уровня у героев много вещей и умений: рядовым и ранговым еще +3% здоровья за уровень
    TOUGH_FROM_LEVEL = 8,
    TOUGH_PER_LEVEL = 0.03,
    ELITE_EXP = 1.5; // элита дает больше опыта, чем рядовой того же уровня

// Опыт за моба по его уровню (этап 21): темп от 5 убийств на уровень в start до 36 в sea. Выше таблицы - последнее значение
const MOB_EXP_BY_LEVEL = [0,
    10, 12, 13, 20, 29, 40, 53, 73, 100, 130,
    167, 222, 292, 375, 482, 610, 767, 965, 1212, 1535,
    1944, 3000, 4000, 5250, 7250, 8750, 12500, 17500, 22500
];


/**
 * Возвращает случайного персонажа
 * @param possible_characters
 * @returns {*}
 */
function getRandomCharacter(possible_characters) {

    const randomArray = possible_characters || [
        characters.CHARACTER_DOC,
        characters.CHARACTER_MAN,
        characters.CHARACTER_GOB,
        characters.CHARACTER_SKELETON,
        characters.CHARACTER_KROKO,
        characters.CHARACTER_KOIL,
        characters.CHARACTER_DEAD,
        characters.CHARACTER_GUNNER,
        characters.CHARACTER_JUK,
    ];

    let key = Math.floor(Math.random() * randomArray.length);

    return randomArray[key];
}


/**
 * Npc
 * @param ID
 * @param x
 * @param y
 * @param room_id
 * @param character_id
 * @param population_id
 * @constructor
 */
function Npc(ID, x, y, room_id, character_id, population_id) {

    this.ID = ID;
    this.type = 'npc';

    //Для определения "свой-чужой"
    this.fraction = 'monsters';

    this.x = x;
    this.y = y;

    if(population_id!=undefined){
        this.population_id = population_id;
    }

    if(character_id){

        if(Array.isArray(character_id)){
            this.character_id = getRandomCharacter(character_id);
        }
        else{
            this.character_id = character_id;
        }
    }
    else{
        this.character_id = getRandomCharacter();
    }

    this.room_id = room_id;
    this.state = 'run';
    this.direction = 'south';

    this.width = NPC_WIDTH;
    this.height = NPC_HEIGHT;

    this.viewDistance = VIEW_DISTANCE;
    this.attackDistance = ATTACK_DISTANCE;

    this.attackSpeed =  NPC_SPEED;
    this.normalSpeed =  NPC_SPEED;
    this.speed =  NPC_SPEED;

    this.maxHealth = 100;
    this.health = 100;

    // Опыт за убийство, делится между игроками по нанесенному урону
    this.exp = 10;
    this.damageByPlayer = new Map();
    // Уровень для подписи над мобом (мирным не показываем)
    this.level = 1;

    //Есть ли изменения для отсылки
    this.changed = true;

    this.target = null; //Позиция куда идет

    this.path = []; //Точки пути к цели в обход препятствий
    this.pathGoal = null; //Цель, для которой рассчитан путь
    this.pathRoomId = null;
    this.pathAge = Math.random() * PATH_REPLAN_INTERVAL; //Случайная фаза, чтобы мобы не пересчитывали пути в один тик

    this.targetOfAttack = null; //Позиция куда идет

    this.content = []; //Съеденное

    this.effects = {}; //Эффекты



    this.weapons = {}; // Оружие
    this.currentWeapon = null;


    this.armor = 0;
    this.protect = 0;
    this.damage = 0;

    this.freeze = false;

    this.die = false;

    this.weapons['weapon1'] = new Claws(35);
    this.currentWeapon = 'weapon1';

    this.neededLoot = {'coin':1};

    // Лут, к которому не подойти из-за препятствий (ID), и лут текущей цели
    this.unreachableLoot = new Set();
    this.targetLootId = null;
    this.claimedLoot = new Set();
    // Разносим поиск лута разных мобов по разным тикам
    this.lootSearchTicks = Math.floor(Math.random() * LOOT_SEARCH_TICKS);

    // Игроки и мобы, к которым не подойти: ID -> до какого момента (this.age) не выбирать
    this.age = 0;
    this.ignoredTargets = new Map();
    this.targetEntityId = null;
}

/**
 * Установка скоростей
 * @param normalSpeed
 * @param attackSpeed
 */
Npc.prototype.initSpeed = function (normalSpeed, attackSpeed) {
    this.normalSpeed = normalSpeed;
    if(this.normalSpeed == undefined) this.normalSpeed = NPC_SPEED;

    this.attackSpeed = attackSpeed;
    if(this.attackSpeed == undefined) this.attackSpeed = this.normalSpeed;
    this.speed = this.normalSpeed;
};


Npc.prototype.bah = function (target) {
    if(!this.currentWeapon || !this.weapons[this.currentWeapon]) return;

    const weapon = this.weapons[this.currentWeapon];

    weapon.bah(target, this);
};


/**
 * Поглощение лута
 * @param loot
 */
Npc.prototype.eating = function (loot) {
    if(this.content<12) {
        this.content++;
        // this.content.push(loot.character_id);
    }

    this.hit(-10);

    sound_event.add('npc_eat_coin', this.room_id, this.x, this.y);

    this.changed = true;
};


/**
 * Уровень от комнаты: к базе типа - прибавка комнаты, сила растет только от прибавки
 * (база типа уже подобрана под свой уровень). Мирных (level == null) не трогаем
 * @param bonus - прибавка комнаты к уровню
 */
Npc.prototype.applyRoomLevel = function (bonus) {
    if (this.level == null || !bonus) return;

    const power = 1 + MOB_LEVEL_POWER_BONUS * bonus;

    this.level += bonus;
    this.maxHealth = Math.round(this.maxHealth * power);
    this.health = this.maxHealth;
    // Множитель урона всего оружия и эффектов моба (weapons.js, damageMultiplier)
    this.damageMultiplier = power;
    this.exp = Math.round(this.exp * (1 + MOB_LEVEL_EXP_BONUS * bonus));
};


/**
 * Уровень моба в комнате по типу (этап 21): здоровье и урон только от итогового уровня и профиля типа,
 * а не от базового уровня типа. Опыт - из таблицы по уровню. Мирных (level == null) не трогаем
 * @param level - уровень моба в этой комнате
 * @param options - {elite, health}: элита дает больше опыта, health - здоровье числом вместо формулы
 */
Npc.prototype.applyLevel = function (level, options) {
    if (this.level == null || !level) return;

    options = options || {};

    const profile = profiles.get(this.family),
        healthPower = 1 + MOB_HEALTH_PER_LEVEL * (level - 1),
        damagePower = 1 + MOB_DAMAGE_PER_LEVEL * (level - 1);

    this.level = level;
    this.toughX = options.health ? 1 : 1 + TOUGH_PER_LEVEL * Math.max(0, level - TOUGH_FROM_LEVEL);
    this.maxHealth = options.health || Math.round(MOB_HEALTH_BASE * healthPower * profile.hpX * this.toughX);
    this.health = this.maxHealth;
    this.damageMultiplier = damagePower;
    this.exp = Math.round(MOB_EXP_BY_LEVEL[Math.min(level, MOB_EXP_BY_LEVEL.length - 1)] * (options.elite ? ELITE_EXP : 1));
};


/**
 * Снять прибавку здоровья рядовых: у элиты, командиров и хранителей свои множители
 */
Npc.prototype.dropTough = function () {
    this.maxHealth = Math.round(this.maxHealth / (this.toughX || 1));
    this.health = this.maxHealth;
    this.toughX = 1;
};


/**
 * Поднять уровень уже рождённого моба: сила и опыт растут по тем же формулам, прочие множители остаются
 */
Npc.prototype.raiseLevel = function (delta) {
    if (this.level == null || !delta) return;

    const level = this.level + delta,
        ratio = (perLevel) => (1 + perLevel * (level - 1)) / (1 + perLevel * (this.level - 1)),
        exp = (value) => MOB_EXP_BY_LEVEL[Math.min(value, MOB_EXP_BY_LEVEL.length - 1)];

    this.maxHealth = Math.round(this.maxHealth * ratio(MOB_HEALTH_PER_LEVEL));
    this.health = this.maxHealth;
    this.damageMultiplier = (this.damageMultiplier || 1) * ratio(MOB_DAMAGE_PER_LEVEL);
    this.exp = Math.round(this.exp * exp(level) / exp(this.level));
    this.level = level;
};


/**
 * Ранг моба: свой лист и множители здоровья/урона/скорости поверх рассчитанного уровня
 * @param rank - запись из ranks.js
 */
Npc.prototype.applyRank = function (rank) {
    if (!rank || this.level == null) return;

    this.character_id = rank.character_id;

    if (rank.healthX) {
        this.maxHealth = Math.round(this.maxHealth * rank.healthX);
        this.health = this.maxHealth;
    }
    if (rank.damageX) this.damageMultiplier = (this.damageMultiplier || 1) * rank.damageX;
    if (rank.speedX) {
        this.normalSpeed *= rank.speedX;
        this.attackSpeed *= rank.speedX;
        this.speed = this.normalSpeed;
    }
    if (rank.expX) this.exp = Math.round(this.exp * rank.expX);
    if (rank.skill) skills.init(this, rank.skill);
};


/**
 * Телепортация
 * @param teleport
 */
Npc.prototype.teleport = function (teleport) {
    this.room_id = teleport.target.room_id;
    this.x = teleport.target.x;
    this.y = teleport.target.y;

    this.target = null;
    this.targetOfAttack = null;

    //sound
    sound_event.add("teleport", teleport.room_id, teleport.x, teleport.y);
    sound_event.add("teleport", teleport.target.room_id, teleport.target.x, teleport.target.y);

    let
        x = this.x + this.width/2,
        y = this.y;
    events.room(teleport.target.room_id, 'entity', 'teleport-target', {
        room_id: teleport.target.room_id,
        x: x,
        y: y,
    });

    this.changed = true;
}



/**
 * Удар по мобу
 * @param hitPoints
 * @param attacker
 * @param source - чем: weapon, push, holera (для замера баланса)
 */
Npc.prototype.hit = function (hitPoints, attacker, source) {
    // Урон спутника засчитывается его хозяину-герою
    const companion = !!(attacker && attacker.kind === 'companion'),
        owner = attacker && attacker.type === 'player' ? attacker :
            attacker && attacker.owner && attacker.owner.type === 'player' ? attacker.owner : null;

    // Прибавка за набор трофеев - только к собственным ударам героя
    if (hitPoints > 0 && owner && owner === attacker) hitPoints *= trophies.damageX(owner, this.room_id);

    // Лишний урон по почти убитому не считаем
    if (hitPoints > 0 && owner) {
        balance.addDamage(owner, source, Math.min(hitPoints, Math.max(0, this.health - this.damage)), companion);
    }

    this.damage += hitPoints;
    if (hitPoints > 0) {
        this.lastDamagedAt = Date.now();
        if (this.boss && !this.bossFightAt) this.bossFightAt = Date.now();
    }

    if (hitPoints > 0 && owner) {
        this.damageByPlayer.set(owner, (this.damageByPlayer.get(owner) || 0) + hitPoints);
    }
};


/**
 * Движение игрока по контроллеру в комнате
 */
Npc.prototype.update = function () {

    this.age += STEP;

    //Сохраним старое, чтоб понимать - изменился ли
    let oldPos = {x: this.x, y: this.y},
        oldState = this.state,
        oldHealth = this.health;

    this.runEffects();

    // Навык NPC (командира или ранга): рывок и замах забирают управление на себя
    const busy = skills.control(this);

    if (!busy) {
        //Цель движения; торговец лавки стоит, пока рядом покупатель
        if (this.isVendorBusy()) {
            this.target = null;
        }
        else {
            let target = this.calculateTarget();
            if(target) this.target = target;
        }

        //Посчитаем цель атаки
        this.targetOfAttack = this.calculateTargetOfAttack();

        if(this.freeze){

            this.target = null;

            this.freeze = false;
        }

        //Движемся
        this.move();
    }

    //Расходимся с соседями, чтобы не сливаться в одного
    this.separate();

    //Скорректируем позицию по препятствиям
    this.correctPosition();

    //Выставим направление юнита
    this.setDirection();

    //применим урон
    this.applyDamage();

    //"Умрем" если нет здоровья
    //TODO: Умирать анимировано
    if (this.health <= 0) {
        this.health = 0;
        this.kill();
    }

    //Если не сдвинулись даже на пиксель - сбросим путь
    if(Math.floor(this.x) === Math.floor(oldPos.x) && Math.floor(this.y) === Math.floor(oldPos.y)){
        this.target = null;

        // Шли к луту, игроку или мобу и не сдвинулись - ближе не подойти, иначе будем выбирать его вечно
        if (this.targetLootId && !this.targetOfAttack) {
            this.unreachableLoot.add(this.targetLootId);
        }
        if (this.targetEntityId && !this.targetOfAttack) {
            this.ignoredTargets.set(this.targetEntityId, this.age + IGNORE_TARGET_TIME);
        }
    }

    //Проверим - не умерла ли цель атаки
    if(this.targetOfAttack && this.targetOfAttack.isDie()){
        this.targetOfAttack = null;
    }

    //Выставим состояние
    if (!busy) this.setState();


    if(this.x !== oldPos.x || this.y !== oldPos.y || this.state !== oldState || this.health !== oldHealth){
        this.changed = true;
    }

};


/**
 * Поправить позицию по препятствиям
 */
Npc.prototype.correctPosition = function () {

    const room = rooms.get(this.room_id);

    //Столкновение с препятствиями
    if(room.bariers) {
        for (let i in room.bariers){
            if(collisions.touchBar(this, room.bariers[i])){
                collisions.correctBarTouch(this, room.bariers[i]);
            }
        }
    }

    // Моб не остается в лагере
    if (this.avoidsCamp() && camps.pushOut(room, this)) this.resetPath();

    // Квестодатель не стоит на каменном круге: иначе клик по кругу попадает в него
    if (this.pushOutOfCircle(room)) this.resetPath();

    // Если уперлись в границу карты
    collisions.correctByRoomBorder(this, room);
};


Npc.prototype.runEffects = function () {

    if (this.effects) {

        for(let effectID in this.effects){
            this.effects[effectID].run(this);
        }

    }
};


/**
 * NPC для разговора и рядом игрок: стоит на месте, иначе уйдет из-под носа собеседника
 */
Npc.prototype.isTalker = function () {
    return !!shop.talker(this.room_id, this.character_id);
};


Npc.prototype.isVendorBusy = function () {
    if (!this.isTalker()) return false;

    const nearest = players.nearest(this.room_id, this.x, this.y, (player) => !player.die, this);

    return !!nearest && nearest.distance <= shop.TALK_KEEP_DISTANCE;
};


Npc.prototype.calculateTarget = function() {
    let target;

    const lootId = this.targetLootId;

    // Свой лут снимаем с учета, иначе сам себе помешает его выбрать
    if (this.targetLootId) {
        const room = rooms.get(this.room_id);
        if (room) room.claimLoot(this.targetLootId, -1);
    }

    this.targetLootId = null;
    this.targetEntityId = null;

    // Ушел дальше поводка от стойбища - бросаем всех и идем домой
    const home = this.leashHome();
    if (home) return {x: home.x, y: home.y};

    /*// Эффекты движения
    target = this.targetEffects();
    if(target) return target;*/

    // Идем к ближнему подходящему игроку (в поле зрения)
    target = this.targetPlayer();
    if(target && this.inHome(target)) return target;

    // Идем к ближнему подходящему мобу (в поле зрения)
    target = this.targetNpc();
    if(target && this.inHome(target)) return target;

    // Иначе пойдем за ближайшей монетой
    target = this.targetLoot(lootId);
    if(target && this.inHome(target) && !this.inCampPoint(target)) return target;

    this.targetEntityId = null;

    // Иначе - шляемся
    if(!this.target || !this.inWander(this.target) || this.inCampPoint(this.target)) return this.targetRandom();

    return null;


};


/**
 * Необходимость лута
 * @param loot
 * @returns {boolean}
 */
Npc.prototype.needed = function (loot) {
    return !!this.neededLoot[loot.type];
};


/**
 * "Подходящесть" лута для движения к нему
 * @param target
 * @param self
 * @returns {*}
 */
Npc.prototype.targetLootCondition = function(target, self) {
    return self.needed(target) && !self.unreachableLoot.has(target.ID) && !self.claimedLoot.has(target.ID);
};

Npc.prototype.targetLoot = function(lootId) {

    const room = rooms.get(this.room_id);

    if(!room || room.loot.isEmpty()) return false;

    // Ближайший лут ищем несколько раз в секунду, между поисками идем к выбранному, пока он цел
    this.lootSearchTicks--;
    if (this.lootSearchTicks > 0) {
        const item = lootId && room.loot.get(lootId);

        if (item && !item.isDie() && !this.unreachableLoot.has(lootId)) {
            this.targetLootId = lootId;
            room.claimLoot(lootId, 1);
            return {x: item.x, y: item.y};
        }

        // Шли к луту, а его съели - ищем сразу
        if (!lootId) return null;
    }
    this.lootSearchTicks = LOOT_SEARCH_TICKS;

    this.forgetEatenLoot(room);

    // Лут, к которому уже идут другие мобы комнаты
    this.claimedLoot = room.claimedLoot || this.claimedLoot;

    let nearest = room.loot.nearest(this.room_id, this.x, this.y, this.targetLootCondition, this);

    if(!nearest) return null;

    // Если в поле зрения - идем к луту
    if(nearest.distance <= this.viewDistance){
        this.targetLootId = nearest.id;
        room.claimLoot(nearest.id, 1);
        return nearest.pos;
    }

    return null;

};

// Убираем из недостижимого съеденный лут и лут другой комнаты
Npc.prototype.forgetEatenLoot = function (room) {
    if (this.unreachableLoot.size < 20) return;

    for (const id of this.unreachableLoot) {
        if (!room.loot.get(id)) this.unreachableLoot.delete(id);
    }
};


// Условие выбора цели плюс пропуск тех, к кому недавно не нашли пути
Npc.prototype.reachableCondition = function (condition) {
    return (target, self) => condition(target, self) && !self.isIgnoredTarget(target.ID);
};


Npc.prototype.isIgnoredTarget = function (id) {
    const until = this.ignoredTargets.get(id);

    if (until === undefined) return false;

    if (until <= this.age) {
        this.ignoredTargets.delete(id);
        return false;
    }

    return true;
};


/**
 * Условие пригодности игрока как цели
 * @param target
 * @param self
 * @returns {boolean}
 */
const playerCondition = function (target, self) {
    //По умолчанию - годятся все из другой фракции, кроме тех, кто в лагере
    return (target.fraction!==self.fraction) && !self.avoidsCampOf(target);
};

/**
 * Условие пригодности моба как цели
 * @param target
 * @param self - сам моб
 * @returns {boolean}
 */
const npcCondition = function(target, self) {
    //По умолчанию - годятся все которые не он же и из другой фракции, кроме тех, кто в лагере
    return (target.ID!==self.ID && target.fraction!==self.fraction) && !isTalkerUnit(target) && !self.avoidsCampOf(target);
};

// Квестодателя мобы не трогают
const isTalkerUnit = function (unit) {
    return !!unit.isTalker && unit.isTalker();
};

Npc.prototype.targetPlayerCondition = playerCondition;

/**
 * Если поблизости подходящий плеер - идем к нему
 * @returns {*}
 */
Npc.prototype.targetPlayer = function() {

    let nearest = players.nearest(this.room_id, this.x, this.y, this.reachableCondition(this.targetPlayerCondition), this);

    if(!nearest) return null;

    // Если в поле зрения - идем к игроку
    if(nearest.distance <= this.viewDistance){

        //Включаем атакующую скорость
        this.speed = this.attackSpeed;

        //Подошли на расстояние атаки - атакуем
        if(nearest.distance <= this.attackDistance) {

            this.freeze = true;

            return null;//{x: this.x, y: this.y};
        }
        else{
            this.targetEntityId = nearest.id;
            return nearest.pos;
        }
    }

    //Включаем нормальную скорость
    this.speed = this.normalSpeed;

    return null;

};


Npc.prototype.targetNpcCondition = npcCondition;

    /**
 * Если поблизости подходящий моб - идем к нему
 * @returns {*}
 */
Npc.prototype.targetNpc = function() {

    let room = rooms.get(this.room_id),
        npcs = room.npcs;

    let nearest = npcs.nearest(this.room_id, this.x, this.y, this.reachableCondition(this.targetNpcCondition), this);

    if(!nearest) return null;

    // Если в поле зрения - идем к
    if(nearest.distance <= this.viewDistance){

        //Включаем атакующую скорость
        this.speed = this.attackSpeed;

        //Подошли на расстояние атаки - атакуем
        if(nearest.distance <= this.attackDistance) {

            this.freeze = true;

            return null;
        }
        else{
            this.targetEntityId = nearest.id;
            return nearest.pos;
        }
    }

    //Включаем нормальную скорость
    this.speed = this.normalSpeed;

    return null;

};

/**
 * Шаримся (гуляем по локации)
 * @returns {{x: *, y: *}}
 */
/**
 * Точка внутри места обитания моба, если популяции велено держаться его (stayHome); иначе - любая
 * @param pos
 */
Npc.prototype.inHome = function (pos) {
    if (this.isTalker() && this.onCircle(pos)) return false;

    const population = this.population(),
        home = population && population.home,
        location = population && population.stayHome && population.location;

    // Стойбище: цель в пределах поводка
    if (home) return Math.hypot(pos.x - home.x, pos.y - home.y) <= (population.leash || LEASH);

    if (!location) return true;

    return pos.x >= location.left - HOME_MARGIN && pos.x <= location.right + HOME_MARGIN &&
        pos.y >= location.top - HOME_MARGIN && pos.y <= location.bottom + HOME_MARGIN;
};


/**
 * Популяция, к которой относится моб
 */
Npc.prototype.population = function () {
    const room = rooms.get(this.room_id);

    return room && room.populations && room.populations[this.population_id] || null;
};


/**
 * Точка для блуждания: у мобов стойбища - в радиусе стойбища (с запасом), у остальных - в месте обитания
 */
Npc.prototype.inWander = function (pos) {
    const camp = this.homeCamp();

    if (camp) return Math.hypot(pos.x - camp.x, pos.y - camp.y) <= camp.radius * CAMP_WANDER && !this.onCircle(pos);

    const population = this.population(),
        home = population && population.home;

    if (home) return Math.hypot(pos.x - home.x, pos.y - home.y) <= home.radius + HOME_MARGIN;

    return this.inHome(pos);
};


/**
 * Моб стойбища дальше поводка: возвращается домой и лечится, пока не войдет в радиус стойбища
 * @returns {{x, y}|null} - куда идти, null если вести себя как обычно
 */
Npc.prototype.leashHome = function () {
    const population = this.population(),
        home = population && population.home;

    if (!home) return null;

    const distance = Math.hypot(this.x - home.x, this.y - home.y);

    if (distance > (population.leash || LEASH)) this.returning = true;
    else if (distance <= home.radius) this.returning = false;

    if (!this.returning) return null;

    // Лечится только тот, кого давно не били: оттолкнуть моба за поводок и вылечить его нельзя
    if (Date.now() - (this.lastDamagedAt || 0) > LEASH_HEAL_DELAY) {
        this.health = Math.min(this.maxHealth, this.health + this.maxHealth * LEASH_HEAL * STEP);
    }
    this.speed = this.normalSpeed;

    return home;
};


// Лагерь ближайший к квестодателю: гулять он должен только в нем
Npc.prototype.homeCamp = function () {
    if (!this.isTalker()) return null;

    const room = rooms.get(this.room_id),
        list = room && room.camps || [];

    let best = null,
        bestDistance = Infinity;

    list.forEach((camp) => {
        const distance = Math.hypot(this.x - camp.x, this.y - camp.y);

        if (distance < bestDistance) {
            best = camp;
            bestDistance = distance;
        }
    });

    return best;
};


Npc.prototype.targetRandom = function () {

    const room = rooms.get(this.room_id),
        population = this.population(),
        home = population && population.home,
        camp = this.homeCamp();

    const random = () => {
        if (camp) {
            const angle = Math.random() * Math.PI * 2,
                distance = camp.radius * CAMP_WANDER * Math.sqrt(Math.random());

            return {x: camp.x + Math.cos(angle) * distance, y: camp.y + Math.sin(angle) * distance};
        }

        if (!home) return room.randomPos(this.width, this.height, population && population.location);

        const angle = Math.random() * Math.PI * 2,
            distance = home.radius * Math.sqrt(Math.random());

        return {x: home.x + Math.cos(angle) * distance, y: home.y + Math.sin(angle) * distance};
    };

    const circle = camp && this.isTalker() ? this.circle() : null,
        // Квестодатель гуляет только по свою сторону от круга, чтобы не проходить и не вставать на него
        sideOk = (pos) => {
            if (!camp || !circle) return true;

            const x = pos.x + this.width / 2;

            return circle.x >= camp.x ?
                x <= circle.x - CIRCLE_MARGIN - 1 :
                x >= circle.x + circle.width + CIRCLE_MARGIN + 1;
        };

    let pos = random();

    // Точка в лагере недостижима: пробуем другую
    for (let i = 0; i < 20 && (this.inCampPoint(pos) || this.onCircle(pos) || !sideOk(pos)); i++) {
        pos = random();
    }

    if (camp && (this.onCircle(pos) || !sideOk(pos))) {
        pos = {x: camp.x - camp.radius * CAMP_WANDER * 0.5, y: camp.y};
    }

    return pos;
};


// Каменный круг лагеря (этап 13) с запасом: квестодатель на нем не стоит, иначе клик по кругу попадает в него
const CIRCLE_MARGIN = 40;

Npc.prototype.circle = function (room) {
    room = room || rooms.get(this.room_id);

    return room && room.teleports ? room.teleports.find((teleport) => teleport.type === 'circle') || null : null;
};


Npc.prototype.onCircle = function (pos) {
    const circle = this.circle();

    if (!circle) return false;

    const x = pos.x + this.width / 2,
        y = pos.y - this.height / 2;

    return x > circle.x - CIRCLE_MARGIN && x < circle.x + circle.width + CIRCLE_MARGIN &&
        y > circle.y - circle.height - CIRCLE_MARGIN && y < circle.y + CIRCLE_MARGIN;
};


/**
 * Вытолкнуть квестодателя из зоны каменного круга на ближайшую сторону
 * @returns {boolean} - сдвинули ли
 */
Npc.prototype.pushOutOfCircle = function (room) {
    if (!this.isTalker()) return false;

    const circle = this.circle(room);

    if (!circle) return false;

    const cx = this.x + this.width / 2,
        cy = this.y - this.height / 2,
        left = circle.x - CIRCLE_MARGIN,
        right = circle.x + circle.width + CIRCLE_MARGIN,
        top = circle.y - circle.height - CIRCLE_MARGIN,
        bottom = circle.y + CIRCLE_MARGIN;

    if (cx <= left || cx >= right || cy <= top || cy >= bottom) return false;

    const dl = cx - left,
        dr = right - cx,
        dt = cy - top,
        db = bottom - cy;

    let nx = cx, ny = cy;

    if (dl <= dr && dl <= dt && dl <= db) nx = left - 1;
    else if (dr <= dt && dr <= db) nx = right + 1;
    else if (dt <= db) ny = top - 1;
    else ny = bottom + 1;

    this.x = nx - this.width / 2;
    this.y = ny + this.height / 2;

    return true;
};


/**
 * Мобы чужой фракции в лагерь не заходят, мирные (human) - свои в лагере
 */
Npc.prototype.avoidsCamp = function () {
    return this.fraction !== 'human';
};


/**
 * Цель в лагере и недоступна этому мобу
 * @param target - игрок или моб
 */
Npc.prototype.avoidsCampOf = function (target) {
    if (!this.avoidsCamp()) return false;

    return camps.contains(rooms.get(this.room_id), target);
};


/**
 * Точка (цель движения, лут) в лагере и недоступна этому мобу
 */
Npc.prototype.inCampPoint = function (point) {
    if (!this.avoidsCamp()) return false;

    return !!camps.find(rooms.get(this.room_id), point.x, point.y);
};


Npc.prototype.targetEffects = function(){

    if (this.effects) {

        //Толчок
        if("push" in this.effects){
            return this.effects.push.run(this);
        }
        //Заморозка
        if("freeze" in this.effects){
            return this.effects.freeze.run(this);
        }

        //Холера
        if("holera" in this.effects){
            return this.effects.holera.run(this);
        }

        //Щит
        if("shield" in this.effects){
            return this.effects.shield.run(this);
        }

    }

    return null;
};

//Рассчитаем цель атаки
Npc.prototype.calculateTargetOfAttack = function(){

    let targetOfAttack;

    targetOfAttack = this.targetOfAttackPlayer();
    if (targetOfAttack) return targetOfAttack;

    targetOfAttack = this.targetOfAttackNpc();
    if (targetOfAttack) return targetOfAttack;

    return null;
};


/**
 * Условие пригодности моба как цели атаки
 * @param target
 * @param self
 * @returns {boolean}
 */
Npc.prototype.targetOfAttackNpcCondition = npcCondition;

Npc.prototype.targetOfAttackNpc = function() {

    let room = rooms.get(this.room_id),
        npcs = room.npcs;

    let nearest = npcs.nearest(this.room_id, this.x, this.y, this.targetOfAttackNpcCondition, this);

    if(!nearest) return null;

    //Подошли на расстояние атаки - атакуем
    if(nearest.distance <= this.attackDistance) {

        let npc = npcs.get(nearest.id);

        this.bah(npc);

        return npc;
    }

    return null;

};


Npc.prototype.targetOfAttackPlayerCondition = playerCondition;

Npc.prototype.targetOfAttackPlayer = function() {

    let nearest = players.nearest(this.room_id, this.x, this.y, this.targetOfAttackPlayerCondition, this);

    if(!nearest) return null;

    //Подошли на расстояние атаки - атакуем
    if(nearest.distance <= this.attackDistance) {

        let npc = players.get(nearest.id);

        this.bah(npc);

        return npc;
    }

    return null;

};


/**
 * Возвращает информацию о мобе
 * @returns {{ID: *, x: *, y: *, character_id: *, state: *, room_id: *, width: *, height: *}}
 */
Npc.prototype.info = function(){
    const effects = [];

    for(let effectID in this.effects){
        effects.push(effectID);
    }

    return {
        ID: this.ID,
        x: round1(this.x),
        y: round1(this.y),
        character_id: this.character_id,
        state: this.state,
        direction: this.direction,

        room_id: this.room_id,

        width: this.width,
        height: this.height,

        content: this.content,
        level: this.level,
        // Семья моба и ранг: по ним клиент наводит подсказки и цели заданий
        family: this.family || undefined,
        rank: this.rank || undefined,
        // Пузырь над головой: с ним можно поговорить
        talk: shop.talker(this.room_id, this.character_id) ? 1 : undefined,

        maxHealth: this.maxHealth,
        health: Math.ceil(this.health),

        effects: effects,

        // Имя квестодателя, хранителя предела или спутника (обычные мобы берут имя из MOB_NAMES клиента)
        name: (shop.talker(this.room_id, this.character_id) || {}).name || this.guardianName || this.companionName || undefined,
        // Спутник героя: вид для клиента (стрелка, точка на миникарте)
        companion: this.kind === 'companion' ? this.companionKind : undefined,

        // Командир/хранитель: навык (shield, berserk, charge), замах рывка и ярость - для ауры и значков
        variant: this.variant || undefined,
        // Навык любого NPC (у командиров совпадает с variant, у рангов свой)
        skill: this.skill || undefined,
        elite: this.elite ? 1 : undefined,
        boss: this.boss ? 1 : undefined,
        // Своё имя босса подземелья (обычные боссы берут прозвище на клиенте)
        bossName: this.boss ? this.bossName : undefined,
        // Элиту, боссов и хранителей заморозка только замедляет
        slowed: this.slowed ? 1 : undefined,
        // После толчка или заморозки они на элиту и хранителей какое-то время не действуют
        immune: control.isImmune(this) ? 1 : undefined,
        alert: this.alert ? 1 : undefined,
        enraged: (this.enraged || this.rageBuff) ? 1 : undefined,
    }
};

Npc.prototype.isDie = function() {
    return this.die;
};

Npc.prototype.kill = function() {
    this.die = true;
};

Npc.prototype.onDie = function() {
    let room = rooms.get(this.room_id);

    // Хранитель предела: без обычной раздачи опыта/лута, награду выдает guardian.js
    if (this.guardian) {
        const winner = this.topDamager();
        this.damageByPlayer.clear();
        if (room && room.guardianDefeated) room.guardianDefeated(this, winner);
        return;
    }

    const killer = this.giveExp();

    // Вещь - с уровнем моба, оружие - класса того, кто нанес больше урона. Мирные (level == null) не роняют
    const dropBonus = this.variant ? COMMANDER_DROP_BONUS : (this.rank ? RANK_DROP_BONUS : 0);

    // Внутри Старого кладбища добыча лучше
    const rich = this.room_id === cemetery.ROOM && cemetery.inside(this.x, this.y);

    if (killer && this.elite) {
        require('../elite.js').reward(this, room, killer);
    }
    else if (killer && this.level != null && items.rollDrop(this.level, dropBonus + (rich ? cemetery.DROP_BONUS : 0), rush.dropMultiplier(this.room_id))) {
        // Командир роняет вещь не ниже редкой; ранг только получает прибавку к шансу
        const rare = this.variant || (rich && Math.random() < cemetery.RARE_CHANCE),
            item = items.generate(this.level, killer.className, rare ? 1 : undefined);
        room.addItem(this.x + 20, this.y + 6, item);
        balance.addItemDrop(item.rarity);
    }

    // Трофеи вида: падают на землю и подбираются в сумку
    if (room && this.level != null) {
        quest_items.rollDrops(this).forEach((trophy, index) => {
            room.addTrophy(this.x - 6 + index * 24, this.y + 6, trophy);
        });
    }

    let content = this.content;
    this.content = 0;

    //если что-то накопил - выроним мешок
    if (content > 0) {

        room.addSack(this.x, this.y+3, content);
    }

    //Поставим могилку
    let grave_id = Math.floor(Math.random()*characters.SPRITESET_GRAVES.size);
    room.addCartoon(this.x+20, this.y, characters.SPRITESET_GRAVES.ID, grave_id, 60.0);
};


// Кто нанес мобу больше всего урона среди игроков
Npc.prototype.topDamager = function() {
    let killer = null,
        killerDamage = 0;

    this.damageByPlayer.forEach((damage, player) => {
        if (damage > killerDamage && players.get(player.ID) === player) {
            killer = player;
            killerDamage = damage;
        }
    });

    return killer;
};


/**
 * Раздача опыта игрокам, бившим моба, пропорционально урону
 * @returns {Player|null} - кто нанес больше всех урона
 */
Npc.prototype.giveExp = function() {
    let total = 0, killer = null, killerDamage = 0;
    this.damageByPlayer.forEach((damage, player) => {
        total += damage;
        if (damage > killerDamage && players.get(player.ID) === player) {
            killer = player;
            killerDamage = damage;
        }
    });

    // Убийство засчитываем тому, кто нанес больше всех урона
    if (killer) {
        balance.addKill(killer, this.room_id);
        if (this.rank) balance.addRankKill(this.rank);
    }

    this.damageByPlayer.forEach((damage, player) => {
        if (players.get(player.ID) !== player) return;
        // Верность спутника: до addExp, чтобы он же сохранил счётчик в БД
        if (player.companion && player.companionEntity) require('../companions.js').onKill(player, this.room_id);
        player.addExp(Math.max(1, Math.round(this.exp * damage / total * rush.expMultiplier(this.room_id))));
        player.questProgress('kill', {mob: this.family, room: this.room_id, commander: !!this.variant, rank: this.rank || null, elite: !!this.elite});
        if (this.elite || this.boss) player.questProgress('elite-kill', {elite: !!this.elite, boss: !!this.boss, room: this.room_id});
        player.journalVictory(this);
        if (this.elite || this.boss) trophies.give(player, this, damage / total);
        if (this.family === 'skeleton' && this.room_id === cemetery.ROOM) cemetery.onSkeletonKill(player);
    });

    seals.onMobKill(this.room_id, !!this.variant,
        [...this.damageByPlayer.keys()].filter((player) => players.get(player.ID) === player));

    this.damageByPlayer.clear();

    return killer;
};


/**
 * Выставим направление юнита
 */
Npc.prototype.setDirection = function() {
    let target;
    //Если есть цель атаки - повернемся к ней
    if(this.targetOfAttack) {
        target = {x: this.targetOfAttack.x, y: this.targetOfAttack.y}
    }
    //иначе если есть - к ближайшей точке пути или цели движения
    else if(this.target){
        target = this.path.length ? this.path[0] : this.target;
    }
    else{
        return;
    }

    let x_increment = target.x - this.x,
        y_increment = target.y - this.y;

    if(x_increment===0 && y_increment===0){
        return;
    }

    //Выставим направление
    if(Math.abs(x_increment) > Math.abs(y_increment)){
        if(x_increment > 0){
            this.direction = 'east';
        }
        else{
            this.direction = 'west';
        }
    }
    else{
        if(y_increment > 0){
            this.direction = 'south';
        }
        else{
            this.direction = 'north';
        }
    }
};


/**
 * Выставим состояние юнита
 */
Npc.prototype.setState = function() {
    if(this.targetOfAttack){

        const weapon = this.weapons[this.currentWeapon],
            weaponType = weapon.type;
        //состояние атаки в зависимости от типа оружия
        if(weaponType==='gun'){
            this.state = 'shoot';
        }
        else if(weaponType==='spear'){
            this.state = 'thrust';
        }
        // Лечение (отрицательный урон): поднять руку к цели и держать, пока лечит
        else if(weaponType==='magic' && weapon.hitPoints < 0){
            this.state = 'heal';
        }
        else if(weaponType==='magic'){
            this.state = 'spellcast';
        }
        else{
            this.state = 'slash';
        }

    }
    else if(this.target){
        this.state = 'run';
    }
    else{
        this.state = 'default';
    }
};


/**
 * Движем юнит
 */
Npc.prototype.move = function() {
    if (!this.target) {
        this.resetPath();
        return;
    }

    this.updatePath();

    // Пути нет - стоим, пересчитаем позже
    if (!this.path.length) {
        this.target = null;
        return;
    }

    // Проходим весь шаг, даже если по дороге миновали точку пути
    let rest = this.speed * (this.slowed ? 0.5 : 1) * STEP;

    while (rest > 0 && this.path.length) {
        const point = this.path[0],
            x = point.x - this.x,
            y = point.y - this.y,
            l = Math.sqrt(x * x + y * y);

        if (l <= rest) {
            this.x = point.x;
            this.y = point.y;
            this.path.shift();
            rest -= l;
        }
        else {
            this.x += rest * x / l;
            this.y += rest * y / l;
            rest = 0;
        }
    }

    //Дошли до цели - сбросим её
    if (!this.path.length) {
        this.target = null;
        this.resetPath();
    }
};


/**
 * Отталкиваемся от слишком близких мобов. Каждый сдвигает только себя, сосед сделает то же в своем update
 */
Npc.prototype.separate = function () {
    const room = rooms.get(this.room_id);
    let dx = 0, dy = 0;

    room.npcs.each((id, other) => {
        if (other === this || other.isDie()) return;

        const minDistance = (this.width + other.width) / 2 * SEPARATION_FACTOR;
        let x = this.x - other.x,
            y = this.y - other.y,
            d = Math.sqrt(x * x + y * y);

        if (d >= minDistance) return;

        // В одной точке направления нет - расходимся в случайную сторону
        if (d === 0) {
            const angle = Math.random() * 2 * Math.PI;
            x = Math.cos(angle);
            y = Math.sin(angle);
            d = 1;
        }

        const overlap = (minDistance - d) / d;
        dx += x * overlap;
        dy += y * overlap;
    });

    const length = Math.sqrt(dx * dx + dy * dy);
    if (!length) return;

    // Половину перекрытия убирает каждый из пары, но не быстрее SEPARATION_SPEED
    const k = Math.min(0.5, SEPARATION_SPEED * STEP / length);
    this.x += dx * k;
    this.y += dy * k;
};


/**
 * Пересчет пути к цели, если она заметно сместилась
 */
Npc.prototype.updatePath = function () {
    const target = this.target,
        goal = this.pathGoal,
        shift = goal ? Math.hypot(target.x - goal.x, target.y - goal.y) : Infinity;

    this.pathAge += STEP;

    const needReplan = !goal ||
        this.pathRoomId !== this.room_id ||
        (shift > PATH_REPLAN_DISTANCE && this.pathAge >= PATH_REPLAN_INTERVAL);

    if (needReplan) {
        const room = rooms.get(this.room_id);

        this.path = findpath.findPath(room, {x: this.x, y: this.y}, {x: target.x, y: target.y}, this.width, this.height);
        this.pathGoal = {x: target.x, y: target.y};
        this.pathRoomId = this.room_id;
        this.pathAge -= PATH_REPLAN_INTERVAL * Math.floor(this.pathAge / PATH_REPLAN_INTERVAL);
    }
    else if (shift > 0 && this.path.length) {
        this.path[this.path.length - 1] = {x: target.x, y: target.y};
    }
};


Npc.prototype.resetPath = function () {
    this.path = [];
    this.pathGoal = null;
};


/**
 * Применим урон
 */
Npc.prototype.applyDamage = function () {
    if(this.damage > 0) {
        this.damage -= this.armor;
        this.damage -= this.protect;
        if(this.damage < 0) this.damage = 0;
    }
    this.protect = 0;

    //Применим урон (если с минусом - лечение)
    this.health -= this.damage;
    this.damage = 0;

    if(this.health > this.maxHealth) this.health = this.maxHealth;
};
