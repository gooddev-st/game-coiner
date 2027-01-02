/**
 *
 * Модуль игрока
 * @type {Player}
 */
module.exports = Player;

require('./constants.js')();

const log = require('./log');

const events = require("./events.js");
const players = require("./players.js");
const rooms = require("./rooms.js");
const effects = require("./effects.js");

const db = require('./db.js');
const quests = require('./quests.js');
const seals = require('./seals.js');
const treasures = require('./treasures.js');
const lore = require('./lore.js');
const trophies = require('./trophies.js');
const achievements = require('./achievements.js');
const newyear = require('./newyear.js');
const chest = require('./chest.js');
const liveRooms = require('./live_rooms.js');
const rush = require('./rush.js');
const elite = require('./elite.js');
const boss = require('./boss.js');
const journal = require('./journal.js');
const cemetery = require('./cemetery.js');

const classes = require('./classes.js');
const heroSkills = require('./hero_skills.js');
const items = require('./items.js');
const quest_items = require('./quest_items.js');
const companions = require('./companions.js');
const shop = require('./shop.js');
const balance = require('./balance.js');

const sound_event = require('./sound_event.js');//звуковые события
const camps = require('./camps.js');

const findpath = require('./lib/findpath'),
    collisions = require('./lib/collisions'),
    {round1} = require('./lib/delta');


/**
 * Константы персонажей
 */
const characters = require('./characters.js');

const
    PLAYER_WIDTH = 44.0,
    PLAYER_HEIGHT = 44.0,
    SPEED = 400,
    VIEW_DISTANCE = 50,
    ATTACK_DISTANCE = 50,

    SIN_45 = Math.sin(45.0);

const
    // Опыт для перехода на уровень: TO_LEVELS[n] - сколько нужно, чтобы стать уровнем n+1
    TO_LEVELS = [0,
        50, 150, 350, 700, 1200, 2000, 3200, 5000, 7500,
        11000, 16000, 23000, 32000, 45000, 62000, 85000, 115000, 155000, 210000,
        280000, 370000, 490000, 650000, 860000, 1150000, 1500000, 2000000, 2700000, 3600000
    ],
    MAX_LEVEL = TO_LEVELS.length - 1,

    // Бонусы за каждый уровень после первого
    LEVEL_HEALTH_BONUS = 0.1,
    LEVEL_DAMAGE_BONUS = 0.05,
    LEVEL_SPEED_BONUS = 10,
    MAX_SPEED = 400,
    BASE_ARMOR = 25,
    // Столько мс после удара герой считается в бою (замер баланса)
    COMBAT_TIME = 3000,
    // Как часто писать в журнал «Инвентарь полон», мс
    INVENTORY_FULL_EVERY = 60 * 1000;


/**
 * Возвращает случайного персонажа
 * @returns {*} character_id
 */
function getRandomCharacter() {

    const randomArray = [
        characters.CHARACTER_GIRL,
        characters.CHARACTER_BLOND,
    ];

    let key = Math.floor(Math.random() * randomArray.length);

    return randomArray[key];
}


/**
 * Уровень по опыту
 * @param exp
 */
function levelForExp(exp) {
    let level = 1;
    while (level < MAX_LEVEL && exp >= TO_LEVELS[level]) level++;
    return level;
}


/**
 * Игрок
 * @param id
 * @param name
 * @param socket
 * @param data
 * @constructor
 */
function Player(id, name, socket, data) {

    this.db_id = id
    this.ID = 'avatar'+id;
    this.type = 'player';

    //Для определения "свой-чужой"
    this.fraction = 'human';

    this.name = name;
    this.socket = socket;

    this.room_id = data.room_id;
    this.x = data.x;
    this.y = data.y;

    this.target = null;// Позиция куда идти

    //Путь движения
    this.path = [];

    this.targetOfAttack = null;

    // Выбранная клиентом цель: пока она в комнате, жива и в радиусе, бьём её первой
    this.selectedTarget = null;

    this.character_id = data.character_id || getRandomCharacter();
    this.state = 'default';
    this.direction = 'south';

    this.width = PLAYER_WIDTH;
    this.height = PLAYER_HEIGHT;


    this.viewDistance = VIEW_DISTANCE;
    //TODO: Расстояние атаки от оружия
    this.attackDistance = ATTACK_DISTANCE;


    this.className = classes.exists(data.class) ? data.class : null;
    // С кем рядом можно поговорить {npc, name, character_id, options} и что он дает: задания, лавку, возвращение после смерти
    this.talk = null;
    this.canShop = false;
    // Стоит на каменном круге: можно выбрать комнату (этап 13)
    this.nearCircle = false;
    // Круги, на которые герой вставал (в том числе стартовый: первый раз ему там объясняют, что это). Вернуться на старт круг позволяет и без этого
    this.circles = new Set(data.circles || []);
    // Ключ от Старого кладбища и день, когда открывали сундук
    this.cemeteryOpen = !!data.zone;
    this.cemeteryChestDay = data.zone ? data.zone.chest_day : null;
    // Печати пределов (этап 22): три печати открывают проход вперед
    seals.load(this, data.seals);
    treasures.load(this, data.treasures);
    lore.load(this, data.lore);

    this.score = data.score ? data.score : 0;
    this.exp = data.exp ? data.exp : 0;
    this.level = levelForExp(this.exp);
    this.updateLevelProgress();

    this.coins_count = data.coins_count ? data.coins_count : 0;

    // Особые механики пределов: тьма Тартара и бонус источника Рая
    this.darkTime = 0;
    this.springBuffUntil = 0;
    this.howlUntil = 0;

    // Вещи: надетые и в инвентаре; отдельно - вещи из сундука (storage=1)
    const itemRows = data.items || [];
    chest.load(this, data.chest, itemRows);
    this.items = loadItems(itemRows.filter((row) => Number(row.storage) !== 1));

    // Уже объединял вещи: обучающее задание и подсказка не нужны
    this.merged = !!data.merged;

    // Спутник (этап 12а–12б): вид из БД, был ли первый бесплатный найм, приказ, верность и сам Npc в комнате
    this.companion = companions.get(data.companion) ? data.companion : null;
    this.companionHired = !!Number(data.companion_hired);
    this.companionMode = companions.normalizeMode(data.companion_mode);
    this.companionBond = companions.clampBond(data.companion_bond);
    this.companionBondKills = companions.clampBondKills(data.companion_bond_kills);
    this.companionEntity = null;
    this.companionDownUntil = 0;

    // Задания на сутки: сегодняшние из БД, остальные заменит ensureDay при входе
    quests.load(this, data.quests, data.questLimits);

    // Зелья лечения из лавки и когда можно выпить следующее
    this.potions = Math.max(0, Math.min(shop.POTION.max, data.potions || 0));
    this.potionReadyAt = 0;

    // Скорость, здоровье, урон, броня - от класса, уровня и вещей
    this.recalcStats();
    this.health = Math.min(data.health || this.maxHealth, this.maxHealth);


    this.skills = {};
    this.currentSkill = null;


    // this.makeEffects = {};
    this.effects = {};

    this.weapons = {}; // Оружие
    this.currentWeapon = null;

    this.protect = 0;
    this.damage = 0;

    this.freeze = false;

    //Есть ли изменения для отсылки
    this.changed = true;

    /**
     * Контроллер
     */
    this.controller = {
        up: false,
        left: false,
        right: false,
        down: false,
        ctrl: false,
        mouseLeft: false,
        mouseRight: false,
        click: null,
        // Направления, нажатые с прошлого тика: короткое нажатие дает хотя бы один шаг, даже если отпустили до тика
        tapped: {},
    };

    this.setupClass();

    this.neededLoot = {'coin':1, 'sack':1, 'item':1, 'trophy':1};

    this.alredyInit = false;

    // Обработчики сокета этого героя: снимаем их при смене персонажа, не трогая чат и логин
    this.listeners = [];
    this.anyHandler = null;
}


/**
 * Подписать сокет на событие игры с запоминанием, чтобы снять при выходе из мира
 */
Player.prototype.on = function (eventName, handler) {
    this.socket.on(eventName, handler);
    this.listeners.push([eventName, handler]);
};


/**
 * Снять обработчики игрока с сокета (при смене персонажа или отключении)
 */
Player.prototype.detach = function () {
    for (const [eventName, handler] of this.listeners) {
        this.socket.off(eventName, handler);
    }
    this.listeners = [];

    if (this.anyHandler) {
        this.socket.offAny(this.anyHandler);
        this.anyHandler = null;
    }
};



// room_id вида 'dungeon:<предел>:<номер>' или 'arena:<предел>:<номер>'; false - это не они
Player.prototype.returnToEntrance = function () {
    const [kind, origin] = String(this.room_id).split(':'),
        room = (kind === 'dungeon' || kind === 'arena') && rooms.get(origin);

    if (!room) return false;

    const entrance = room.teleports.find((teleport) => teleport.type === (kind === 'dungeon' ? 'cave' : 'gate')),
        // Ниже входа, чтобы не зайти в него сразу; из Моря арену вызывают с круга
        spot = entrance ? {x: entrance.x + 13, y: entrance.y + 62} : room.circleLanding;

    if (!spot) return false;

    this.room_id = origin;
    this.x = spot.x;
    this.y = spot.y;

    return true;
};


Player.prototype.init = function () {

    if(this.alredyInit) return;
    this.alredyInit = true;


    //Отправим героя. Дальше hero-info шлет только изменения относительно него
    this.sentAllInfo = this.allInfo();
    events.one(this.socket, "hero", "hero-create", {info: this.sentAllInfo, message: "Выдан герой "+this.name});
    events.one(this.socket, "skills", "update", this.skills);
    this.sendInventory();
    journal.sendHistory(this);
    quests.ensureDay(this);
    quests.send(this);
    achievements.login(this);
    this.sendCircles();
    cemetery.send(this);
    seals.send(this);
    treasures.send(this);
    lore.send(this);
    newyear.send(this);

    //Отправим комнату, в которой герой
    let room = rooms.get(this.room_id);

    // Разговор, начатый до обрыва, мог продолжаться дальше дистанции начала
    this.resumeTalk = true;

    // Вернулся в свою пещеру или арену
    if (room && room.instance) room.held = false;

    // Пещеры и арены не переживают перезапуск сервера: ставим у входа в них
    if (room === false && this.returnToEntrance()) room = rooms.get(this.room_id);

    //Если нет такой комнаты - переместим в стартовую
    if(room===false){
        this.room_id = PLAYER_START_ROOM;
        this.x = PLAYER_START_X;
        this.y = PLAYER_START_Y;
        room = rooms.get(this.room_id);
    }

    this.startRoomLoading();
    companions.spawn(this);

    events.one(this.socket, "room", "change", {
        room: room.info(),
        players: players.listInRoom(room.ID, this.ID),
        mobs: mobLevels(room.ID),
        world: worldInfo(this),
        rush: rush.state(),
        elites: elite.state(),
        boss: boss.state(),
        walls: this.wallsInfo(this.room_id),
    });


    //Отправим игроков. Кроме самого
    /*players.each((playerID, player)=>{
        if(playerID !== this.ID) {
            events.one(this.socket, "room", "player-create", {info: player.commonInfo()});
        }
    });*/

    events.not_me(this.socket, "server", "info", {message: "Пришел игрок[" + this.name + "]"});


    //Заявим, что пришел игрок
    events.room_not_me(this.room_id, this.ID, "room", "player-create", {info: this.commonInfo()});


    //Навесим обработчики

    // Любое событие от клиента - игрок здесь; вкладку в фоне клиент сообщает сам
    this.lastActivity = Date.now();
    this.visible = true;
    this.anyHandler = () => {
        this.lastActivity = Date.now();
    };
    this.socket.onAny(this.anyHandler);
    this.on('visibility', (visible) => {
        this.visible = !!visible;
    });

    this.on('keydown', (key_name) => {
        switch(key_name){

            case "left":
            case "up":
            case "right":
            case "down":
                this.controller[key_name] = true;
                this.controller.tapped[key_name] = true;
                break;
            case "ctrl":
                this.controller.ctrl = true;
                break;
        }
        // log('Нажата клавиша '+key_name);
    });

    this.on('keyup', (key_name) => {
        switch(key_name){
            case "left":
                this.controller.left = false;
                break;
            case "up":
                this.controller.up = false;
                break;
            case "right":
                this.controller.right = false;
                break;
            case "down":
                this.controller.down = false;
                break;
            case "ctrl":
                this.controller.ctrl = false;
                break;
            case "fire":
                this.fire();
                break;
            case "skill1":
                this.fire("skill1");
                break;
            case "skill2":
                this.fire("skill2");
                break;
            case "skill3":
                this.fire("skill3");
                break;
            case "skill4":
                this.fire("skill4");
                break;
            case "skill5":
                this.fire("skill5");
                break;
            case "skill6":
                this.fire("skill6");
                break;
            case "skill7":
                this.fire("skill7");
                break;
            case "skill8":
                this.fire("skill8");
                break;
            case "skill9":
                this.fire("skill9");
                break;
            case "skill10":
                this.fire("skill10");
                break;
        }
    });

    this.on('hero-target', (target) => {

        this.controller.click = target;

    });

    // Клиент загрузил карту и картинки комнаты
    this.on('room-ready', () => {
        this.loadingUntil = 0;
    });

    this.on('mouse-down-left', (target) => {

        this.controller.mouseLeft = true;

    });

    this.on('mouse-up-left', (target) => {

        this.controller.mouseLeft = false;

    });

    this.on('controllerReset', _ => {
        this.controller.tapped = {};
        this.controller.left = false;
        this.controller.up = false;
        this.controller.right = false;
        this.controller.down = false;
        this.controller.ctrl = false;
        this.controller.click = null;
        this.controller.mouseLeft = false;
        this.target = null;
        this.path = [];
        this.targetOfAttack = null;
        this.selectedTarget = null;
    });

    this.on('select-class', (data) => this.selectClass(data));

    this.on('item-equip', (id) => this.equipItem(id));
    this.on('item-unequip', (id) => this.unequipItem(id));
    this.on('item-move', (data) => this.moveItem(data));
    this.on('item-companion-equip', (id) => this.companionEquipItem(id));
    this.on('item-companion-unequip', (id) => this.unequipCompanionItem(id));
    this.on('item-discard', (id) => this.discardItem(id));
    this.on('companion-hire', (data) => companions.hire(this, data && data.kind));
    this.on('companion-dismiss', () => companions.dismiss(this));
    this.on('companion-order', () => companions.order(this));
    this.on('chest-open', () => chest.open(this));
    this.on('chest-deposit', (id) => chest.deposit(this, id));
    this.on('chest-withdraw', (id) => chest.withdraw(this, id));
    this.on('labirint-chest', (id) => liveRooms.openChest(this, id));
    this.on('newyear-gift', () => newyear.open(this));

    this.on('shop-buy', (data) => this.shopBuy(data));
    this.on('shop-sell', (id) => this.shopSell(id));
    this.on('potion-use', () => this.usePotion());
    this.on('circle-go', (data) => this.circleGo(data));
    this.on('mentor-return', () => this.mentorReturn());
    this.on('guardian-start', () => require('./guardian.js').start(this));
    this.on('guardian-rematch', () => require('./guardian.js').rematch(this));
    this.on('guardian-pass', () => { this.rematch = null; this.rematchAt = 0; });
    this.on('quest-claim', (id) => quests.claim(this, id));
    this.on('quest-accept', (kind) => quests.accept(this, kind));
    this.on('achievements', () => achievements.send(this));
    this.on('title-set', (code) => achievements.setTitle(this, code));
    this.on('target-unit', (id) => {
        this.selectedTarget = id == null ? null : id;
        this.sendTargetInfo(id);
    });

    this.on('skill-change',(skill_id)=>{
        if(this.skills[skill_id] && !this.skills[skill_id].locked){
            this.currentSkill = skill_id;
        }
    });
};

/**
 * Будит ли игрок комнату: вкладка на экране или недавно было управление
 */
Player.prototype.isActive = function (now) {
    return this.visible !== false || now - this.lastActivity < PLAYER_IDLE_TIME;
};


Player.prototype.fire = function (skillID) {
    let skill;

    if(!skillID) {
        if (!this.currentSkill || !this.skills[this.currentSkill]) return;

        skill = this.skills[this.currentSkill];
    }
    else{
        if(!this.skills[skillID]) return;

        skill = this.skills[skillID];
    }

    if (skill.locked) {
        this.notice('«' + classes.skillTitle(skill.id) + '» откроется на ' + skill.locked + ' уровне');
        return;
    }

    if(skill.value === 100.0) {
        const refusal = heroSkills.use(this, skill.id);
        if (refusal) {
            this.notice(refusal);
            return;
        }

        skill.value = 0.0;
        balance.addSkill(this, skill.id);
        events.one(this.socket, "skills", "update", this.skills);


        if(skill.id==='push') {

            //Сбрасываем заморозку
            delete this.effects['freeze'];


            effects.push('push', {from: {room_id: this.room_id, x: this.x, y: this.y}, author: this});

            events.room(this.room_id, 'entity', 'push-effect', {
                room_id: this.room_id,
                x: this.x,
                y: this.y - 1,
            });

            sound_event.add('push-effect', this.room_id, this.x, this.y);
        }

        if(skill.id==='freeze'){
            effects.push('freeze', {
                from: {room_id: this.room_id, x: this.x, y: this.y},
                author: this,
                duration: classes.get(this.className).freezeTime,
            });

            sound_event.add('freeze-effect', this.room_id, this.x, this.y);
        }

        if(skill.id==='holera'){
            effects.push('holera', {from: {room_id: this.room_id, x: this.x, y: this.y}, author: this});

            sound_event.add('holera-effect', this.room_id, this.x, this.y);
        }

        if(skill.id==='shield'){
            effects.push('shield', {author: this});

            sound_event.add('shield-effect', this.room_id, this.x, this.y);
        }


    }
};


/**
 * Получаем и сбрасываем "цель по клику"
 */
Player.prototype.getClick = function () {
    let click = this.controller.click;
    this.controller.click = null;
    return click;
};



/**
 * Сброс плеера при подключении другого пользователя
 * @param socket
 */
Player.prototype.reset = function (socket) {
    this.socket = socket;

    // Новый сокет получит героя целиком
    this.sentAllInfo = null;

    //Сбросим кнопки и цель движения
    this.controller.tapped = {};
    this.controller.up = false;
    this.controller.left = false;
    this.controller.right = false;
    this.controller.down = false;
    this.controller.ctrl = false;
    this.target = null;
    this.path = [];
    this.targetOfAttack = null;
    this.selectedTarget = null;
};


/**
 * Поглощение лута
 * @param loot
 */
Player.prototype.eating = function (loot) {

    if (loot.type === 'item') return this.pickItem(loot.item);
    if (loot.type === 'trophy') return this.pickTrophy(loot.trophy, loot.quantity || 1);

    let
        x = loot.x + loot.width/2,
        y = loot.y - loot.height/2;

    const amount = rush.coins(loot, this.room_id);
    this.coins_count += amount;
    this.score += amount;

    this.hit(-20);

    //sound
    let eat_sounds = {
        "coin_gold": "eat_coin_gold",
        "coin_silver": "eat_coin_silver",
        "coin_copper": "eat_coin_copper",
    };

    const sounds = [
        'eat_coin0',
        'eat_coin1',
        'eat_coin2',
        'eat_coin3',
        'eat_coin4',
    ];

    let eat_sound = eat_sounds[loot.character_id] || sounds[Math.floor(Math.random()*sounds.length)];

    sound_event.add(eat_sound, this.room_id, x, y);

    this.questProgress('coins', {room: this.room_id, amount: amount});

    db.updateAvatar(this.info());
    this.changed = true;
};


/**
 * Опыт за бой; при переходе на уровень - бонусы и полное здоровье
 * @param value
 */
Player.prototype.addExp = function (value) {
    value = Math.round(value * this.expMultiplier);
    this.exp += value;
    balance.addExp(this, value);

    const level = levelForExp(this.exp);
    if (level > this.level) {
        this.level = level;
        this.recalcStats();
        this.health = this.maxHealth;

        const opened = classes.unlockSkills(this.skills, level);
        if (opened.length) {
            this.skillsDirty = true;
            this.notice('Новое умение: ' + opened.map(classes.skillTitle).join(', '), 4);
        }

        journal.add(this, 'level', {
            level,
            skills: opened.length ? opened : undefined,
            health: Math.round(this.maxHealth),
            damage: Math.round(LEVEL_DAMAGE_BONUS * (level - 1) * 100),
        });
        achievements.event(this, 'level');

        sound_event.add('level_up', this.room_id, this.x, this.y);
    }

    this.updateLevelProgress();
    // Наборы трофеев открываются по уровню
    treasures.send(this);

    db.updateAvatar(this.info());
    this.changed = true;
};


/**
 * Оружие, скиллы и дистанция атаки класса
 */
Player.prototype.setupClass = function () {
    const heroClass = classes.get(this.className);

    this.weapons = {weapon1: heroClass.weapon()};
    this.currentWeapon = 'weapon1';
    this.attackDistance = heroClass.attackDistance;

    this.skills = classes.makeSkills(this.className, this.level);
    if (!this.skills[this.currentSkill]) this.currentSkill = 'skill1';
};


/**
 * Выбор класса: первый раз - где угодно, смена - только в безопасной зоне
 * @param data - {class, gender: 'm' | 'f'}
 */
Player.prototype.selectClass = function (data) {
    if (!data || !classes.exists(data.class)) return;
    // Класс выбирается один раз: другой класс - это новый персонаж
    if (this.className) return;

    const gender = data.gender === 'f' ? 'f' : 'm';

    this.className = data.class;
    this.character_id = classes.get(this.className).characters[gender];

    this.setupClass();
    this.ensureStarterWeapon();
    this.recalcStats();
    this.health = Math.min(this.health, this.maxHealth);
    this.targetOfAttack = null;
    this.selectedTarget = null;

    events.one(this.socket, "skills", "update", this.skills);
    // Оружие другого класса перестает действовать - клиент покажет его серым
    this.sendInventory();
    journal.add(this, 'class', {class: this.className});

    db.updateAvatar(this.info());
    this.changed = true;
};


/**
 * Выдать надетое стартовое оружие, если у героя ещё нет никакого оружия
 */
Player.prototype.ensureStarterWeapon = function () {
    if ((this.items || []).some((item) => item.slot === 'weapon')) return;

    this.items = this.items || [];
    const item = items.starter(this.className);
    item.equipped = true;
    item.cell = null;
    this.items.push(item);
    this.recalcStats();

    db.createItem(this.db_id, item)
        .then((id) => {
            item.id = id;
            this.sendInventory();
        })
        .catch((err) => {
            log("Ошибка записи стартового оружия героя " + this.name);
            log(err);
            this.items = this.items.filter((it) => it !== item);
            this.recalcStats();
            this.sendInventory();
        });
};


/**
 * Параметры героя - в одном месте: база класса -> бонусы уровня -> надетые вещи.
 * Ничего не накапливается: пересчитывается целиком при входе, левелапе, выборе класса и смене вещей
 */
Player.prototype.recalcStats = function () {
    const bonusLevels = this.level - 1,
        heroClass = classes.get(this.className),
        gear = items.totals(this.items || [], this.className);

    this.maxHealth = Math.round(heroClass.health * (1 + LEVEL_HEALTH_BONUS * bonusLevels) * (1 + gear.health / 100));
    this.damageMultiplier = (1 + LEVEL_DAMAGE_BONUS * bonusLevels) * (1 + gear.damage / 100) *
        (this.springBuffUntil > Date.now() ? liveRooms.SPRING_DAMAGE : 1) *
        (this.howlUntil > Date.now() ? companions.HOWL_DAMAGE : 1);
    this.armor = BASE_ARMOR + (heroClass.armorPerLevel || 0) * this.level + gear.armor;
    this.skillRecharge = 1 + gear.recharge / 100;
    this.expMultiplier = 1 + gear.exp / 100;

    this.normalSpeed = Math.min(MAX_SPEED, heroClass.speed + LEVEL_SPEED_BONUS * bonusLevels + gear.speed);
    this.attackSpeed = this.normalSpeed;
    this.speed = this.normalSpeed;

    if (this.health > this.maxHealth) this.health = this.maxHealth;
    if (this.companionEntity) this.companionEntity.recalc(this);
    this.changed = true;
};


/**
 * Вещи из БД: надетые - по одной на слот, остальные - по свободным ячейкам
 * (ячейки могли разъехаться, если запись в БД не прошла)
 */
function loadItems(rows) {
    const list = [],
        slots = {},
        cells = {};
    let companionTaken = false;

    rows.forEach((row) => {
        const item = Object.assign({}, row, {
            equipped: !!row.equipped,
            companionEquipped: !!row.companion_equipped,
            quantity: Math.max(1, Number(row.quantity) || 1),
        });

        if (item.trophy) {
            item.equipped = false;
            item.companionEquipped = false;
            item.slot = 'trophy';
            if (item.cell == null || item.cell < 0 || item.cell >= items.INVENTORY_SIZE || cells[item.cell]) item.cell = null;
            else cells[item.cell] = true;
            list.push(item);
            return;
        }

        if (item.companionEquipped && !companionTaken && !item.equipped && items.companionFits(item)) {
            companionTaken = true;
            item.cell = null;
        }
        else if (item.equipped && !slots[item.slot]) {
            slots[item.slot] = true;
            item.companionEquipped = false;
            item.cell = null;
        }
        else {
            item.equipped = false;
            item.companionEquipped = false;
            if (item.cell == null || item.cell < 0 || item.cell >= items.INVENTORY_SIZE || cells[item.cell]) item.cell = null;
            else cells[item.cell] = true;
        }

        list.push(item);
    });

    // Без ячейки - в первую свободную; не влезли - лишние остаются в БД, но в игре не видны
    return list.filter((item) => {
        if (item.equipped || item.companionEquipped || item.cell != null) return true;

        for (let c = 0; c < items.INVENTORY_SIZE; c++) {
            if (!cells[c]) {
                cells[c] = true;
                item.cell = c;
                db.updateItemPlace(item);
                return true;
            }
        }
        return false;
    });
}


/**
 * Свободная ячейка инвентаря или null
 */
Player.prototype.freeCell = function () {
    const used = new Set(this.items.filter((item) => !item.equipped && !item.companionEquipped).map((item) => item.cell));

    for (let c = 0; c < items.INVENTORY_SIZE; c++) {
        if (!used.has(c)) return c;
    }
    return null;
};


/**
 * Подобрали вещь: сразу занимаем ячейку (две вещи подряд не попадут в одну), id - после записи в БД
 * @param item
 */
Player.prototype.pickItem = function (item) {
    const cell = this.freeCell();
    if (cell === null) return;

    item.equipped = false;
    item.companionEquipped = false;
    item.cell = cell;
    this.items.push(item);
    journal.add(this, 'item', {item: items.info(item)});

    sound_event.add('eat_coin1', this.room_id, this.x, this.y);
    events.one(this.socket, "inventory", "pick", {item: items.info(item)});
    quests.onItems(this);

    db.createItem(this.db_id, item)
        .then((id) => {
            item.id = id;
            this.sendInventory();
        })
        .catch((err) => {
            log("Ошибка записи вещи героя " + this.name);
            log(err);
            this.items = this.items.filter((it) => it !== item);
            this.sendInventory();
        });
};


/**
 * Место для трофея в сумке: есть ли стопка с запасом или свободная ячейка
 */
Player.prototype.trophyRoom = function (trophy) {
    const def = quest_items.get(trophy);
    if (!def) return false;

    const stack = (this.items || []).some((item) => item.trophy === trophy && (Number(item.quantity) || 1) < def.stack);
    return stack || this.freeCell() !== null;
};


/**
 * Подобрать трофей: досыпаем в существующую стопку или заводим новую ячейку
 */
Player.prototype.pickTrophy = function (trophy, quantity) {
    const def = quest_items.get(trophy);
    if (!def) return;

    quantity = Math.max(1, Number(quantity) || 1);

    // Сначала дозаполняем неполные стопки
    for (const stack of this.items || []) {
        if (quantity <= 0) break;
        if (stack.trophy !== trophy) continue;

        const have = Number(stack.quantity) || 1,
            add = Math.min(quantity, def.stack - have);
        if (add <= 0) continue;

        stack.quantity = have + add;
        quantity -= add;
        db.updateItemQuantity(stack);
    }

    if (quantity <= 0) {
        this.trophyPicked(trophy);
        this.sendInventory();
        return;
    }

    const cell = this.freeCell();
    if (cell === null) return;

    const item = quest_items.newItem(trophy, quantity);
    item.cell = cell;
    this.items.push(item);
    journal.add(this, 'item', {item: items.info(item)});

    sound_event.add('eat_coin1', this.room_id, this.x, this.y);
    events.one(this.socket, "inventory", "pick", {item: items.info(item)});
    quests.onItems(this);

    db.createItem(this.db_id, item)
        .then((id) => {
            item.id = id;
            this.sendInventory();
        })
        .catch((err) => {
            log("Ошибка записи трофея героя " + this.name);
            log(err);
            this.items = this.items.filter((it) => it !== item);
            this.sendInventory();
        });
};


Player.prototype.trophyPicked = function (trophy) {
    const def = quest_items.get(trophy);
    if (!def) return;

    journal.add(this, 'item', {item: items.info({trophy, quantity: 1})});
    sound_event.add('eat_coin1', this.room_id, this.x, this.y);
    quests.onItems(this);
};


/**
 * Списать трофеи из сумки (при сдаче задания «собери»)
 * @returns {number} - сколько списано
 */
Player.prototype.removeTrophies = function (trophy, quantity) {
    let left = Math.max(0, Number(quantity) || 0),
        removed = 0;

    for (const item of [...(this.items || [])]) {
        if (left <= 0) break;
        if (item.trophy !== trophy) continue;

        const have = Number(item.quantity) || 1,
            take = Math.min(have, left);

        left -= take;
        removed += take;

        if (take >= have) {
            this.items = this.items.filter((it) => it !== item);
            if (item.id) db.deleteItem(item.id);
        }
        else {
            item.quantity = have - take;
            if (item.id) db.updateItemQuantity(item);
        }
    }

    if (removed) {
        this.changed = true;
        this.sendInventory();
    }
    return removed;
};


Player.prototype.findItem = function (id) {
    return id ? this.items.find((item) => item.id === id) : null;
};


/**
 * Надеть вещь из инвентаря; надетая в этом слоте встает на ее место
 */
Player.prototype.equipItem = function (id) {
    const item = this.findItem(id);
    if (!item || item.equipped || item.companionEquipped || !items.fits(item, this.className)) return;

    const old = this.items.find((it) => it.equipped && it.slot === item.slot);
    if (old) {
        old.equipped = false;
        old.cell = item.cell;
        db.updateItemPlace(old);
    }

    item.equipped = true;
    item.cell = null;
    db.updateItemPlace(item);

    this.recalcStats();
    this.sendInventory();
};


/**
 * Ячейка для снятой вещи: выбранная клиентом, если она свободна, иначе первая свободная
 */
Player.prototype.unequipCell = function (data, item) {
    const wanted = data && typeof data === 'object' ? Number(data.cell) : NaN;
    if (Number.isInteger(wanted) && wanted >= 0 && wanted < items.INVENTORY_SIZE &&
        !this.items.some((it) => it !== item && !it.equipped && !it.companionEquipped && it.cell === wanted)) {
        return wanted;
    }
    return this.freeCell();
};


/**
 * Снять вещь в свободную ячейку
 * @param data - id вещи или {id, cell} - куда положить
 */
Player.prototype.unequipItem = function (data) {
    const id = data && typeof data === 'object' ? data.id : data,
        item = this.findItem(id);
    if (!item || !item.equipped) return;

    const cell = this.unequipCell(data, item);
    if (cell === null) return;

    item.equipped = false;
    item.cell = cell;
    db.updateItemPlace(item);

    this.recalcStats();
    this.sendInventory();
};


/**
 * Переставить вещь сумки в ячейку: пустая - просто перенести, занятая - поменять местами
 * @param data - {id, cell}
 */
Player.prototype.moveItem = function (data) {
    if (!data) return;

    const item = this.findItem(data.id),
        cell = Number(data.cell);

    if (!item || item.equipped || item.companionEquipped) return;
    if (!Number.isInteger(cell) || cell < 0 || cell >= items.INVENTORY_SIZE) return;
    if (item.cell === cell) return;

    const other = this.items.find((it) => !it.equipped && !it.companionEquipped && it.id && it.cell === cell),
        oldCell = item.cell;

    if (other && other !== item) {
        other.cell = oldCell;
        db.updateItemPlace(other);
    }

    item.cell = cell;
    db.updateItemPlace(item);
    this.sendInventory();
};


/**
 * Снаряжение спутника: амулет или шлем из сумки или с героя (бонусы действуют на спутника)
 */
Player.prototype.companionEquipItem = function (id) {
    if (!this.companion) {
        this.notice('Сначала найми спутника');
        return;
    }

    const item = this.findItem(id);
    if (!item || item.companionEquipped || !items.companionFits(item)) return;

    const old = this.items.find((it) => it.companionEquipped);

    if (item.equipped) {
        if (old) {
            const cell = this.freeCell();
            if (cell === null) {
                this.notice('Сумка полна');
                return;
            }
            old.companionEquipped = false;
            old.equipped = false;
            old.cell = cell;
            db.updateItemPlace(old);
        }
        item.equipped = false;
        item.cell = null;
    }
    else if (old) {
        old.companionEquipped = false;
        old.equipped = false;
        old.cell = item.cell;
        db.updateItemPlace(old);
        item.cell = null;
    }
    else {
        item.cell = null;
    }

    item.companionEquipped = true;
    item.equipped = false;
    db.updateItemPlace(item);

    this.recalcStats();
    this.sendInventory();
};


/**
 * Снять снаряжение спутника в свободную ячейку сумки
 * @param data - id вещи или {id, cell} - куда положить
 */
Player.prototype.unequipCompanionItem = function (data) {
    const id = data && typeof data === 'object' ? data.id : data,
        item = this.findItem(id);
    if (!item || !item.companionEquipped) return;

    const cell = this.unequipCell(data, item);
    if (cell === null) {
        this.notice('Сумка полна');
        return;
    }

    item.companionEquipped = false;
    item.equipped = false;
    item.cell = cell;
    db.updateItemPlace(item);

    this.recalcStats();
    this.sendInventory();
};


/**
 * Выбросить вещь насовсем
 */
Player.prototype.discardItem = function (id) {
    const item = this.findItem(id);
    if (!item) return;

    this.items = this.items.filter((it) => it !== item);
    db.deleteItem(item.id);

    if (item.equipped || item.companionEquipped) this.recalcStats();
    if (item.trophy) quests.onItems(this);
    this.sendInventory();
};


/**
 * Весь инвентарь клиенту: вещи (с id), размер и итоговые бонусы надетого
 */
Player.prototype.sendInventory = function () {
    events.one(this.socket, "inventory", "update", {
        size: items.INVENTORY_SIZE,
        // Цены лавки - сразу на вещи: клиент их только показывает
        items: this.items.filter((item) => item.id).map((item) => Object.assign(items.info(item), {
            sellPrice: shop.sellPrice(item),
            sharpenPrice: shop.sharpenPrice(item),
        })),
        totals: items.totals(this.items, this.className),
        heroClass: this.className,
        merged: this.merged,
        companion: companions.ui(this),
        shop: {
            potionPrice: shop.POTION.price,
            potionMax: shop.POTION.max,
            potionHeal: Math.round(shop.POTION.heal * 100),
            potionCooldown: shop.POTION.cooldown,
            sharpenBonus: shop.SHARPEN_BONUS,
            sharpenMax: shop.SHARPEN_MAX,
            mergePrice: shop.MERGE.price,
            mergeCount: shop.MERGE.count,
        },
    });
    // Обучающее задание зависит от сумки
    if (!this.merged && this.talk && this.talk.options.includes('quests')) quests.send(this);
};


/**
 * Ближайший NPC для разговора (shop.TALKERS) или null.
 * Начатый разговор держится до большего расстояния - NPC бродит
 * @param option - только тот, кто это дает ('shop', 'quests', 'return')
 */
Player.prototype.findTalker = function (option) {
    const room = rooms.get(this.room_id);
    if (!room) return null;

    const current = this.talk && this.talk.npc,
        nearest = room.npcs.nearest(this.room_id, this.x, this.y, (npc) => {
            const talker = shop.talker(this.room_id, npc.character_id);
            return !!talker && !npc.isDie() && (!option || talker.options.includes(option));
        }, this);

    if (!nearest) return null;

    const npc = room.npcs.npcs[nearest.id],
        limit = npc.ID === current || this.resumeTalk ? shop.TALK_KEEP_DISTANCE : shop.TALK_DISTANCE;
    return nearest.distance <= limit ? npc : null;
};


/**
 * Разговор с ближайшим NPC: кто и что дает
 */
Player.prototype.updateTalk = function () {
    const npc = this.findTalker(),
        talker = npc && shop.talker(this.room_id, npc.character_id),
        prev = this.talk || null,
        next = npc ? {npc: npc.ID, name: talker.name, character_id: npc.character_id, options: talker.options,
            phrase: talker.options.includes('quests') ? lore.phrase(this, this.room_id) : null} : null;

    this.resumeTalk = false;

    // Цена и доступность возвращения могут появиться/измениться, пока герой уже стоит у Наставника
    if (next && talker.options.includes('return')) next.back = this.returnOffer();

    if (JSON.stringify(next) === JSON.stringify(prev)) return;

    const hadQuests = !!(prev && prev.options.includes('quests'));

    this.talk = next;
    this.canShop = !!talker && talker.options.includes('shop');
    this.changed = true;

    // Квестодатель рядом: показываем его предложения, отошел - убираем
    if (hadQuests || (talker && talker.options.includes('quests'))) quests.send(this);
};


/**
 * Последняя смерть из журнала (новые записи первыми): куда Наставник вернет после перезахода
 * @param entries
 */
Player.prototype.recallDeath = function (entries) {
    if (this.lastDeath) return;

    const entry = entries.find((it) => it.type === 'death' && it.data && (it.data.origin || it.data.room) !== 'finish');
    if (!entry) return;

    const data = entry.data;
    this.lastDeath = {room: data.origin || data.room, mob: data.mob, level: data.level, player: data.player};
};


/**
 * Что Наставник предлагает: {room, mob, level, player, price, open} или null
 */
Player.prototype.returnOffer = function () {
    const death = this.lastDeath;
    if (!death || !rooms.get(death.room)) return null;

    return Object.assign({
        price: shop.returnPrice(this.level),
        open: death.room === 'start' || this.circles.has(death.room),
    }, death);
};


Player.prototype.mentorReturn = function () {
    if (this.die || this.isRoomLoading() || !this.findTalker('return')) return;

    const offer = this.returnOffer();
    if (!offer) return;

    if (!offer.open) {
        this.notice('Круг в этом пределе еще спит');
        return;
    }
    if (!this.pay(offer.price)) {
        this.notice('Не хватает монет: нужно ' + offer.price + ' 🪙, у тебя ' + this.coins_count);
        return;
    }

    const room = rooms.get(offer.room);
    let landing = room.circleLanding;

    if (!landing) {
        landing = room.randomPos(UNIT_WIDTH, UNIT_HEIGHT);
        if (room.avoidLairs) room.avoidLairs(landing);
        if (room.correctPosition) room.correctPosition(landing, UNIT_WIDTH, UNIT_HEIGHT);
    }

    this.teleport({
        type: 'circle',
        room_id: this.room_id,
        x: this.x,
        y: this.y,
        target: {room_id: offer.room, x: landing.x, y: landing.y},
    });
};


/**
 * Списать монеты за покупку в лавке
 */
Player.prototype.pay = function (price) {
    if (price == null || this.coins_count < price) return false;

    this.coins_count -= price;
    balance.addShopSpent(price);
    this.changed = true;
    return true;
};


/**
 * Результат операции в лавке для клиента (тосты/ошибки)
 */
Player.prototype.shopResult = function (ok, data) {
    events.one(this.socket, 'shop-result', 'result', Object.assign({ok: !!ok}, data || {}));
};


/**
 * Покупка в лавке: {what: 'potion', count?}, {what: 'sharpen', id} - заточка своего оружия,
 * {what: 'merge', ids} - объединение вещей
 */
Player.prototype.shopBuy = function (data) {
    const what = data && data.what;

    if (!what || !this.findTalker('shop')) {
        this.shopResult(false, {action: 'buy', what, reason: 'away'});
        return;
    }

    if (what === 'potion') {
        const count = data.count == null ? 1 : Number(data.count),
            price = shop.POTION.price;

        if (!Number.isInteger(count) || count < 1 || count > shop.POTION.max) {
            this.shopResult(false, {action: 'buy-potion', reason: 'count'});
            return;
        }
        if (this.potions + count > shop.POTION.max) {
            this.shopResult(false, {action: 'buy-potion', reason: 'max'});
            return;
        }
        if (!this.pay(count * price)) {
            this.shopResult(false, {action: 'buy-potion', reason: 'coins'});
            return;
        }

        this.potions += count;
        db.updateAvatar(this.info());
        sound_event.add('eat_coin0', this.room_id, this.x, this.y);
        journal.add(this, 'buy', {what: 'potion', count, price: count * price});
        this.shopResult(true, {action: 'buy-potion', count, price: count * price, potions: this.potions});
        return;
    }

    if (what === 'sharpen') {
        const item = this.findItem(data.id),
            price = item && shop.sharpenPrice(item);

        if (!item || price == null) {
            this.shopResult(false, {action: 'sharpen', reason: 'sharpen'});
            return;
        }
        if (!this.pay(price)) {
            this.shopResult(false, {action: 'sharpen', reason: 'coins'});
            return;
        }

        item.sharpen = (item.sharpen || 0) + 1;
        journal.add(this, 'sharpen', {item: items.info(item), price});
        this.questProgress('sharpen', {});
        db.updateItemSharpen(item);
        db.updateAvatar(this.info());

        if (item.equipped) this.recalcStats();
        this.sendInventory();
        sound_event.add('eat_coin0', this.room_id, this.x, this.y);
        this.shopResult(true, {action: 'sharpen', price, sharpen: item.sharpen});
        return;
    }

    if (what === 'merge') {
        this.shopMerge(data.ids);
        return;
    }

    this.shopResult(false, {action: 'buy', what, reason: 'count'});
};


/**
 * Объединить вещи из сумки. Старые удаляются только после записи новой
 */
Player.prototype.shopMerge = function (ids) {
    const fail = (reason) => this.shopResult(false, {action: 'merge', reason}),
        list = Array.isArray(ids) ? [...new Set(ids)].map((id) => this.findItem(id)) : [];

    if (list.length !== shop.MERGE.count || list.some((item) => !item || item.trophy || item.equipped || item.companionEquipped ||
        item.rarity !== list[0].rarity || item.rarity > shop.MERGE.maxRarity)) {
        return fail('items');
    }
    if (!this.pay(shop.MERGE.price)) return fail('coins');

    const result = items.merge(list, this.className);

    this.items = this.items.filter((item) => !list.includes(item));
    result.cell = this.freeCell();
    this.items.push(result);
    db.updateAvatar(this.info());

    db.createItem(this.db_id, result)
        .then((id) => {
            result.id = id;
            list.forEach((item) => db.deleteItem(item.id));
            journal.add(this, 'merge', {item: items.info(result), price: shop.MERGE.price});
            this.merged = true;
            db.updateAvatar(this.info());
            quests.progress(this, 'merge', {});
            quests.send(this);
            this.sendInventory();
            this.shopResult(true, {action: 'merge', price: shop.MERGE.price, id});
        })
        .catch((err) => {
            log("Ошибка объединения вещей героя " + this.name);
            log(err);
            this.items = this.items.filter((item) => item !== result).concat(list);
            this.coins_count += shop.MERGE.price;
            this.changed = true;
            db.updateAvatar(this.info());
            this.sendInventory();
            fail('error');
        });
};


/**
 * Продажа вещи из инвентаря (надетое не продается; заточка теряется вместе с вещью)
 */
Player.prototype.shopSell = function (id) {
    if (!this.findTalker('shop')) {
        this.shopResult(false, {action: 'sell', reason: 'away'});
        return;
    }

    const item = this.findItem(id);
    if (!item || item.trophy || item.equipped || item.companionEquipped) {
        this.shopResult(false, {action: 'sell', reason: 'items'});
        return;
    }

    const price = shop.sellPrice(item);

    this.items = this.items.filter((it) => it !== item);
    db.deleteItem(item.id);

    this.coins_count += price;
    balance.addShopSold(price);
    journal.add(this, 'sell', {item: items.info(item), price});
    db.updateAvatar(this.info());
    this.changed = true;

    this.sendInventory();
    sound_event.add('eat_coin_gold', this.room_id, this.x, this.y);
    this.shopResult(true, {action: 'sell', price, count: 1, ids: [item.id]});
};


/**
 * Выпить зелье лечения: +40% максимального здоровья, раз в 10 с
 */
Player.prototype.usePotion = function () {
    const now = Date.now();
    if (this.potions <= 0 || now < this.potionReadyAt || this.die || this.health >= this.maxHealth) return;

    this.potions--;
    this.potionReadyAt = now + shop.POTION.cooldown;
    this.health = Math.min(this.maxHealth, this.health + Math.round(this.maxHealth * shop.POTION.heal));

    events.one(this.socket, "inventory", "potion", {potions: this.potions, cooldown: shop.POTION.cooldown});
    db.updateAvatar(this.info());
    this.changed = true;
};


/**
 * Сколько опыта в текущем уровне набрано и сколько нужно всего (для полосы уровня)
 */
Player.prototype.updateLevelProgress = function () {
    if (this.level >= MAX_LEVEL) {
        this.levelupValue = 0;
        this.levelupCounter = 0;
        return;
    }

    this.levelupValue = TO_LEVELS[this.level] - TO_LEVELS[this.level - 1];
    this.levelupCounter = this.exp - TO_LEVELS[this.level - 1];
};


/**
 * Смена комнаты
 * @param room_id - id новой комнаты
 */
Player.prototype.changeRoom = function (room_id) {

    companions.remove(this, true);

    players.each((i, it)=>{
        if(it.ID!==this.ID) {
            //Отправим в старую комнату "уход"
            if (it.room_id === this.room_id) {
                events.one(it.socket, "room", "player-leave", {room_id: this.room_id, ID: this.ID, message: "Плеер "+this.name+" покинул комнату"});
            }
            //Отправим в новую комнату "приход"
            if (it.room_id === room_id) {
                events.one(it.socket, "room", "player-create", {info: this.commonInfo(), message: "В комнату вошел "+this.name});
            }
        }
    });


    let room = rooms.get(room_id);

    this.startRoomLoading();

    events.one(this.socket, "room", "change", {
        room: room.info(),
        players: players.listInRoom(room.ID, this.ID),
        mobs: mobLevels(room.ID),
        world: worldInfo(this),
        rush: rush.state(),
        elites: elite.state(),
        boss: boss.state(),
        walls: this.wallsInfo(room_id),
    });

    this.room_id = room_id;
    companions.spawn(this);
    broadcastWorld();
};


// Кто убил героя: моб - тип и уровень, игрок - имя
function killerInfo(attacker) {
    if (!attacker) return {};
    if (attacker.type === 'player') return {player: attacker.name};
    return {mob: attacker.kind, level: attacker.level};
}


// Уровни мобов, которые сейчас в комнате: {min, max}
// Последние уровни мобов по комнатам: всех перебили - показываем их, а не «мобов нет»
const lastMobLevels = {};

function mobLevels(room_id) {
    const room = rooms.get(room_id),
        levels = [];
    if (!room) return {};

    for (const id in room.npcs.npcs) {
        const level = room.npcs.npcs[id].level;
        if (level != null) levels.push(level);
    }
    if (levels.length) lastMobLevels[room_id] = {min: Math.min(...levels), max: Math.max(...levels)};
    return lastMobLevels[room_id] || {};
}


/**
 * Все комнаты для вкладок «Мир» и каменного круга: с какого уровня пускают, уровни мобов и кто из других героев сейчас там
 * @param self - герой, для которого строится список (себя в списке героев комнаты не показываем)
 */
function worldInfo(self) {
    const heroesByRoom = {};

    players.each((id, player) => {
        if (!player.room_id || (self && id === self.ID)) return;
        (heroesByRoom[player.room_id] || (heroesByRoom[player.room_id] = [])).push(player.name);
    });

    // map_file - чтобы клиент заранее загрузил карты комнат (preload.js)
    return rooms.toArray().map((room) => ({
        ID: room.ID,
        min_level: room.min_level,
        mobs: mobLevels(room.ID),
        map_file: room.mapFile,
        heroes: heroesByRoom[room.ID] || [],
    }));
}

// Разослать всем героям, где сейчас другие герои (при входе, выходе и смене комнаты)
function broadcastWorld() {
    players.each((id, player) => {
        events.one(player.socket, "hero", "world", {world: worldInfo(player)});
    });
}

Player.broadcastWorld = broadcastWorld;


// Событие для заданий: 'kill', 'coins', 'dungeon' (quests.progress)
Player.prototype.questProgress = function (event, data) {
    quests.progress(this, event, data);
    achievements.event(this, event, data);
};


/**
 * Данные выбранной цели для рамки/плашки: опыт за убийство и активные задания на этого моба
 */
Player.prototype.sendTargetInfo = function (id) {
    const room = rooms.get(this.room_id);
    if (!room || id == null) return;

    const npc = room.npcs.get(id);
    if (!npc || npc.die || npc.room_id !== this.room_id) return;

    const data = {id: id};
    if (npc.level != null) {
        data.exp = Math.max(1, Math.round(npc.exp * (this.expMultiplier || 1)));
        data.quests = quests.forTarget(this, npc);
    }

    events.one(this.socket, "target-info", "info", data);
};


// Сколько опыта нужно набрать в текущем уровне до следующего (шаг уровня, а не накопленный порог)
Player.prototype.expForNextLevel = function () {
    if (this.level >= MAX_LEVEL) return 0;
    return TO_LEVELS[this.level] - TO_LEVELS[this.level - 1];
};


// Запись в журнал героя (для модулей, которые не подключают journal.js сами)
Player.prototype.journal = function (type, data) {
    journal.add(this, type, data);
};


// Победа над мобом - в журнал, если он сильный (journal.victory)
Player.prototype.journalVictory = function (npc) {
    journal.victory(this, npc);
};


// Сообщение над героем
Player.prototype.notice = function (text, life) {
    events.one(this.socket, "hero", "notice", {text, life});
};


/**
 * Телепортация
 * @param teleport
 */
Player.prototype.teleport = function (teleport) {
    // Любой перенос (в т.ч. в другую комнату) отменяет выбранный повторный бой
    this.rematch = null;
    this.rematchAt = 0;

    this.x = teleport.target.x;
    this.y = teleport.target.y;

    //Сбросим цель движения
    this.target = null;
    this.path = [];
    this.targetOfAttack = null;
    this.selectedTarget = null;
    this.dash = null;

    const from = this.room_id,
        to = teleport.target.room_id;

    //Если перемещаемся в другую комнату - закажем смену
    if(from !== to){

        this.changeRoom(to);

        // Пещера/арена-экземпляр не комната мира: записи в журнал нет
        const targetRoom = rooms.get(to);
        if (!(targetRoom && targetRoom.instance) && teleport.type !== 'cave-back') {
            journal.add(this, 'room', Object.assign({room: to}, mobLevels(to)));
        }
    }

    // Задание через врата засчитывается при выходе в следующий предел: напрямую через врата или через арену хранителя
    if (from !== to) {
        let gateFrom = null;

        if (teleport.type === 'gate') gateFrom = teleport.room_id;
        else if (teleport.type === 'cave-exit') {
            const source = rooms.get(teleport.room_id);
            if (source && source.guardianRoom && source.origin) gateFrom = source.origin;
        }

        if (gateFrom) this.questProgress('gate', {room: gateFrom, to});
    }

    //sound
    sound_event.add("teleport", teleport.room_id, teleport.x, teleport.y);
    sound_event.add("teleport", teleport.target.room_id, teleport.target.x, teleport.target.y);

    let
        x = this.x - this.width,
        y = this.y + 1;
    events.room(teleport.target.room_id, 'entity', 'teleport-target', {
        room_id: teleport.target.room_id,
        x: x,
        y: y,
    });

    db.updateAvatar(this.info());
    this.changed = true;
};


// Дальше этого от центра круга окно выбора комнаты закрывается и переход не работает
const CIRCLE_REACH = 160;

// Каменный круг, на котором стоит герой
Player.prototype.findCircle = function () {
    const room = rooms.get(this.room_id);
    if (!room || !room.teleports) return null;

    const x = this.x + this.width / 2,
        y = this.y - this.height / 2;

    return room.teleports.find((teleport) => teleport.type === 'circle' &&
        Math.hypot(x - (teleport.x + teleport.width / 2), y - (teleport.y - teleport.height / 2)) <= CIRCLE_REACH) || null;
};


Player.prototype.updateCircle = function () {
    const near = !this.die && !!this.findCircle();

    if (near !== this.nearCircle) {
        this.nearCircle = near;
        this.changed = true;
    }
};


Player.prototype.sendCircles = function () {
    events.one(this.socket, "hero", "circles", {list: Array.from(this.circles)});
};


// Первый раз встал на круг комнаты: он открыт насовсем; true - открыт только что
Player.prototype.discoverCircle = function () {
    const room_id = this.room_id;
    if (this.circles.has(room_id)) return false;

    this.circles.add(room_id);
    journal.add(this, 'circle', {room: room_id});
    sound_event.add('level_up', room_id, this.x, this.y);
    this.sendCircles();

    db.addCircle(this.db_id, room_id)
        .catch((err) => console.log("Ошибка записи круга героя " + this.name, err));
    achievements.event(this, 'circle');

    return true;
};


// Встал на круг: открываем его, если еще не открыт, клиент показывает окно со списком комнат
Player.prototype.openCircle = function () {
    const discovered = this.discoverCircle();
    this.nearCircle = true;
    this.changed = true;
    const trial = require('./guardian.js').info(this, this.room_id),
        data = Object.assign({room: this.room_id, trial, world: worldInfo(this)}, discovered ? {discovered: true} : {});
    // Первый раз: окно сначала поздравляет с открытием, потом показывает список
    events.one(this.socket, "hero", "circle-open", data);
};


/**
 * Переход по каменному кругу: в любую комнату мира, куда пускает уровень, к ее кругу
 * @param data - {room}
 */
Player.prototype.circleGo = function (data) {
    const circle = this.findCircle();
    if (!circle || this.die || this.isRoomLoading() || !data) return;

    const room_id = data.room,
        room = rooms.get(room_id);

    if (!room || room.instance || room_id === 'finish' || room_id === this.room_id) return;

    if (room_id !== 'start' && !this.circles.has(room_id)) {
        this.notice('Этот круг еще не открыт');
        return;
    }

    if (this.level < room.min_level) {
        this.notice('Туда с ' + room.min_level + ' уровня');
        return;
    }

    let landing = room.circleLanding;

    if (!landing) {
        landing = room.randomPos(UNIT_WIDTH, UNIT_HEIGHT);
        if (room.avoidLairs) room.avoidLairs(landing);
        if (room.correctPosition) room.correctPosition(landing, UNIT_WIDTH, UNIT_HEIGHT);
    }

    this.teleport({
        type: 'circle',
        room_id: circle.room_id,
        x: circle.x,
        y: circle.y,
        target: {room_id: room_id, x: landing.x, y: landing.y},
    });
};


/**
 * Умения восстанавливаются
 */
Player.prototype.updateSkillsValues = function () {
    let changed = false;

    for(let skill_id in this.skills){
        let oldValue = this.skills[skill_id].value;

        this.skills[skill_id].value += this.skills[skill_id].increment*this.skillRecharge*STEP;
        if(this.skills[skill_id].value > 100.0){
            this.skills[skill_id].value = 100.0;
        }

        if(this.skills[skill_id].value != oldValue){
            changed = true;
        }
    }

    // Подзарядка меняет значения каждый тик: шлем не чаще SKILLS_SEND_MS, но последнее изменение не теряем
    if (changed) this.skillsDirty = true;

    const now = Date.now();
    if (this.skillsDirty && now - (this.skillsSentAt || 0) >= SKILLS_SEND_MS) {
        this.skillsDirty = false;
        this.skillsSentAt = now;
        events.one(this.socket, "skills", "update", this.skills);
    }
};

const SKILLS_SEND_MS = 250;

// Сколько максимум ждем клиента с загрузкой комнаты (медленная сеть), потом играем как есть
const ROOM_LOADING_MAX = 40000;


/**
 * Вход в комнату: пока клиент ее грузит (до 'room-ready'), герой стоит и неуязвим
 */
Player.prototype.startRoomLoading = function () {
    this.loadingUntil = Date.now() + ROOM_LOADING_MAX;
};


Player.prototype.isRoomLoading = function () {
    return Date.now() < (this.loadingUntil || 0);
};


/**
 * Удар по игроку
 * @param hitPoints
 */
Player.prototype.hit = function (hitPoints, attacker) {
    // Клиент еще грузит комнату: урон не проходит
    if (hitPoints > 0 && this.isRoomLoading()) return;

    //TODO: Защита, щиты и пр.
    this.damage += hitPoints;

    // Кто ударил последним - в журнал при смерти
    if (hitPoints > 0 && attacker && attacker !== this) this.lastAttacker = attacker;

    if (hitPoints > 0) this.combatAt = Date.now();
};


/**
 * Отдых в лагере: вне боя восстанавливает здоровье
 */
Player.prototype.updateCamp = function () {
    const rest = this.die || this.health >= this.maxHealth ||
        Date.now() - (this.combatAt || 0) < camps.REST_DELAY * 1000 ||
        !camps.contains(rooms.get(this.room_id), this);

    if (rest) {
        this.restTime = 0;
        return;
    }

    this.restTime = (this.restTime || 0) + STEP;

    if (this.restTime >= 1) {
        this.restTime -= 1;
        this.health = Math.min(this.maxHealth, this.health + Math.max(1, Math.round(this.maxHealth * camps.REST_HEAL)));
    }
};


/**
 * Удар текущим оружием
 * @param target
 */
Player.prototype.bah = function (target) {
    if(!this.currentWeapon || !this.weapons[this.currentWeapon]) return;

    const weapon = this.weapons[this.currentWeapon];

    this.combatAt = Date.now();

    weapon.bah(target, this);
};


/**
 * Движение игрока по контроллеру в комнате
 * @param room
 * @param step
 */
Player.prototype.update = function () {

    //Сохраняем, чтобы понять, что изменился
    let oldPos = {x: this.x, y: this.y},
        oldState = this.state,
        oldHealth = this.health;

    //Умерев - умрем
    if(this.die){
        this.makeDie();
    }

    companions.tick(this);

    if (Date.now() - (this.combatAt || 0) < COMBAT_TIME) balance.addCombat(this, STEP);

    //Восстановление энергии скилов
    this.updateSkillsValues();

    this.updateTalk();

    this.updateCamp();

    liveRooms.update(this, STEP);

    this.updateCircle();

    cemetery.correct(this);
    cemetery.update(this);

    quests.update(this, STEP);

    //Применим на себя эффекты
    this.runEffects();

    //Посчитаем цель движения
    let target = this.calculateTarget();
    if(target) this.target = target;

    // Комната у клиента еще грузится: стоим
    if (this.isRoomLoading()) {
        this.target = false;
        this.path = [];
    }

    //Посчитаем цель атаки
    this.targetOfAttack = this.calculateTargetOfAttack();

    //Если станилка - сбросим цель
    if(this.freeze){

        this.target = false;
        this.path = [];
        this.dash = null;

        this.freeze = false;
    }


    this.setDirection();

    const dashing = heroSkills.dash(this);
    if (dashing) {
        this.target = false;
        this.path = [];
    }

    //Движемся
    this.move();

    //Проверка не перешли ли преграды и норм ли цель
    this.correctPosition();


    //Проверим - не умерла ли цель атаки
    if(this.targetOfAttack && this.targetOfAttack.isDie()){
        this.targetOfAttack = null;
    }

    //Выставим состояние
    this.setState();
    if (dashing) this.state = 'run';

    this.applyDamage();

    //"Умрем" если нет здоровья
    //TODO: умирать анимировано
    if (this.health <= 0) {
        this.health = 0;
        this.kill();
    }


    //Если не сдвинулись даже на пиксель - сбросим путь
    if(Math.floor(this.x) === Math.floor(oldPos.x) && Math.floor(this.y) === Math.floor(oldPos.y)){
        this.path = [];
    }


    if (
        this.x !== oldPos.x || this.y !== oldPos.y ||
        this.state !== oldState ||
        this.health !== oldHealth
    ) {
        this.changed = true;
    }
};


function isTouch(barier, player){
    if (
        barier.left < player.x + player.width
        &&
        barier.right > player.x
        &&
        barier.top < player.y
        &&
        barier.bottom > player.y - player.height
    ) {
        return true;
    }
    return false;
}

/**
 * Поправим позицию по границам карты
 */
Player.prototype.correctMapBorder = function() {
    let room = rooms.get(this.room_id);
    // Если уперлись в границу - остановимся и поправим цель
    //TODO: поправлять путь
    if (this.x < 0 + room.dead_zone_left) {
        this.x = 0 + room.dead_zone_left;
        this.target && (this.target.x = this.x);
    }
    if (this.y - this.height < 0 + room.dead_zone_top) {
        this.y = 0 + this.height + room.dead_zone_top;
        this.target && (this.target.y = this.y);
    }
    if (this.x + this.width > (room.width - room.dead_zone_right)) {
        this.x = room.width - room.dead_zone_right - this.width;
        this.target && (this.target.x = this.x);
    }
    if (this.y > (room.height - room.dead_zone_bottom)) {
        this.y = room.height - room.dead_zone_bottom;
        this.target && (this.target.y = this.y);
    }
};

/**
 * Поправим позицию по препятствию
 * @param barier
 */
Player.prototype.correctTouch = function(barier) {
    let
        deepTop = this.y - barier.top,
        deepBottom = barier.bottom - (this.y-this.height),
        deepLeft = this.x + this.width - barier.left,
        deepRight = barier.right - this.x;

    let minDeep = Math.min(deepLeft, deepRight, deepTop, deepBottom);


    //  Выталкиваем по приоритетам
    //вверх
    if(deepTop===minDeep){
        this.y = barier.top - 1;
        this.target && (this.target.y = this.y);
    }
    else if(deepLeft===minDeep){
        this.x = barier.left - this.width - 1;
        this.target && (this.target.x = this.x);
    }
    else if(deepBottom===minDeep){
        this.y = barier.bottom + this.height + 1;
        this.target && (this.target.y = this.y);
    }
    else{
        this.x = barier.right + 1;
        this.target && (this.target.x = this.x);
    }
};


/**
 * Скорректируем цель движения по препятствиям
 */
// Невидимые стены для этого героя: закрытый вход в пещеру и запертые ворота кладбища
Player.prototype.blockedWalls = function(room_id){
    const id = room_id || this.room_id,
        room = rooms.get(id),
        walls = [];

    if (!room) return walls;

    // Вход в пещеру без задания «Пройди пещеру» закрыт физически: стена
    if (room.teleportsEach && room.teleports && room.teleports.some((it) => it.type === 'cave')) {
        const dungeon = require('./dungeon.js');

        room.teleportsEach((i, teleport) => {
            if (teleport.type !== 'cave' || dungeon.canEnter(this, teleport.room_id)) return;

            walls.push({left: teleport.x, right: teleport.x + teleport.width, top: teleport.y - teleport.height, bottom: teleport.y});
        });
    }

    const gate = cemetery.barrier(this, id);
    if (gate) walls.push(gate);

    return walls;
};

// Те же стены плоским списком для клиентского предсказания движения
Player.prototype.wallsInfo = function(room_id){
    return [].concat(...this.blockedWalls(room_id).map((it) => [it.left, it.top, it.right, it.bottom]));
};

Player.prototype.sendWalls = function(){
    events.one(this.socket, "hero", "walls", {walls: this.wallsInfo()});
};

/**
 * Скорректируем цель движения по препятствиям
 */
Player.prototype.correctPosition = function(){
    const room = rooms.get(this.room_id);

    //Столкновение с препятствиями
    if(room.bariers) {
        for (let i in room.bariers){
            if(collisions.touchBar(this, room.bariers[i])){
                collisions.correctBarTouch(this, room.bariers[i]);
            }
        }
    }

    for (const wall of this.blockedWalls()) {
        if (collisions.touchBar(this, wall)) collisions.correctBarTouch(this, wall);
    }

    cemetery.correct(this);

    // Если уперлись в границу карты
    collisions.correctByRoomBorder(this, room);
};


Player.prototype.kill = function(){
    this.die = true;
};


Player.prototype.isDie = function(){
    return this.die;
};


/**
 * Умирание
 */
Player.prototype.makeDie = function(){
    balance.addDeath(this);
    const killer = killerInfo(this.lastAttacker),
        // Из пещеры и арены возвращать некуда: берем комнату, из которой в них вошли
        origin = (rooms.get(this.room_id) || {}).origin;
    journal.add(this, 'death', Object.assign({room: this.room_id}, origin ? {origin} : {}, killer));
    // Гибель по пути через Чистилище не меняет, куда возвращать
    if (this.room_id !== 'finish') this.lastDeath = Object.assign({room: origin || this.room_id}, killer);
    this.lastAttacker = null;
    this.die = false;
    this.damage = 0;
    this.protect = 0;
    this.health = this.maxHealth;
    for(let effectID in this.effects) delete this.effects[effectID];
    this.state = 'default';
    this.direction = 'south';
    this.target = null;

    this.onDie();

    sound_event.add("hero_death", this.room_id, this.x, this.y);

    this.x = 100;
    this.y = 750;

    //Сменим комнату
    this.changeRoom("finish");

    sound_event.add("hero_death", this.room_id, this.x, this.y);

    let
        x = this.x - this.width,
        y = this.y + 1;
    events.room(this.room_id, 'entity', 'teleport-target', {
        room_id: this.room_id,
        x: x,
        y: y,
    });

    db.updateAvatar(this.info());
    this.changed = true;
};


Player.prototype.runEffects = function () {

    if (this.effects) {

        for(let effectID in this.effects){
            this.effects[effectID].run(this);
        }

    }
};


//Рассчитаем цель перемещения
Player.prototype.calculateTarget = function(){
    let target;

    // если есть клик
    let click = this.getClick();
    if(click){
        this.path = this.calculatePath(click);
    }

    //Движем с клавиатуры
    target = this.targetKeyboard();
    if(target){
        this.path = [];
        return target;
    }



    //Движемся по пути
    target = this.targetPath();
    if(target) return target;

    // Если нет цели - идем к ближнему подходящему мобу (в поле зрения)
    /*if(!this.target) {
        target = this.targetNpc();
        if (target) return target;
    }*/

    return null;
};


/**
 * Движение с клавиш
 * @returns {*}
 */
Player.prototype.targetKeyboard = function(){
    const controller = this.controller,
        tapped = controller.tapped;
    controller.tapped = {};

    let
        dx = 0,
        dy = 0;

    if (controller.left || tapped.left) {
        dx -= this.speed * STEP;
    }
    if (controller.up || tapped.up) {
        dy -= this.speed * STEP;
    }
    if (controller.right || tapped.right) {
        dx += this.speed * STEP;
    }
    if (controller.down || tapped.down) {
        dy += this.speed * STEP;
    }

    if (Math.abs(dx) > 0 || Math.abs(dy) > 0) {

        //Посчитаем перемещение
        let tx = (Math.abs(dy) > 0 ? SIN_45 : 1.0) * dx;
        let ty = (Math.abs(dx) > 0 ? SIN_45 : 1.0) * dy;

        return {
            x: this.x + tx,
            y: this.y + ty
        };
    }

    return null;
};


/**
 * Вычисление пути движения
 * @param pos
 * @returns {*[]}
 */
Player.prototype.calculatePath = function (pos) {
    if (pos) {
        //Отцентрировано по центру игрока
        const finish = {
            x: pos.x - this.width / 2,
            y: pos.y + this.height / 2
        };

        return findpath.findPath(rooms.get(this.room_id), {x: this.x, y: this.y}, finish, this.width, this.height);
    }
};


/**
 * Движение по пути
 * @returns {*}
 */
Player.prototype.targetPath = function(){

    if (this.path.length) {

        //Закончили шаг пути - удалим
        if(this.x===this.path[0].x && this.y===this.path[0].y){
            this.path.shift();
        }

        //Пустой путь
        if(!this.path.length){
            return null;
        }

        //На основании текущего куска пути посчитаем шаг
        let target = {x: this.x, y: this.y},
            increment = this.speed * STEP,
            dx = this.path[0].x - this.x,
            dy = this.path[0].y - this.y,
            l = Math.sqrt(dx * dx + dy * dy),
            x_increment = increment * dx / l,
            y_increment = increment * dy / l;

        if (Math.abs(x_increment) > Math.abs(dx)) x_increment = dx;
        if (Math.abs(y_increment) > Math.abs(dy)) y_increment = dy;

        target.x = this.x + x_increment;
        target.y = this.y + y_increment;

        return target;

    }

    return null;
};


/**
 * Условие пригодности как цели
 * @param target
 * @param self - игрок
 * @returns {boolean}
 */
Player.prototype.targetNpcCondition = function(target, self) {
    //По умолчанию - годятся все которые не он же и из другой фракции
    return (target.ID!==self.ID && target.fraction!==self.fraction);
};

/**
 * Если поблизости подходящий моб - идем к нему
 * @returns {*}
 */
Player.prototype.targetNpc = function() {

    let room = rooms.get(this.room_id),
        npcs = room.npcs;

    let nearest = npcs.nearest(this.room_id, this.x, this.y, this.targetNpcCondition, this);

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
            return nearest.pos;
        }
    }

    //Включаем нормальную скорость
    this.speed = this.normalSpeed;

    return null;

};

//Рассчитаем цель атаки
Player.prototype.calculateTargetOfAttack = function(){

    let targetOfAttack;

    targetOfAttack = this.targetOfAttackNpc();
    if (targetOfAttack) return targetOfAttack;

    return null;
};


/**
 * Условие пригодности как цели атаки
 * @param target
 * @param self - игрок
 * @returns {boolean}
 */
Player.prototype.targetOfAttackNpcCondition = function(target, self) {
    //По умолчанию - годятся все которые не он же и из другой фракции
    return (target.ID!==self.ID && target.fraction!==self.fraction);
};


Player.prototype.targetOfAttackNpc = function() {

    let room = rooms.get(this.room_id),
        npcs = room.npcs;

    // Из лагеря герой не атакует
    if (camps.contains(room, this)) return null;

    // Выбранная цель в приоритете, если она в этой комнате, жива и в радиусе удара
    const selected = this.selectedTargetNpc();
    if (selected && Math.hypot(selected.x - this.x, selected.y - this.y) <= this.attackDistance) {
        this.bah(selected);

        return selected;
    }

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


/**
 * Выбранный клиентом моб, если он ещё годится в цель: та же комната, жив, враг
 */
Player.prototype.selectedTargetNpc = function() {
    if (this.selectedTarget == null) return null;

    const room = rooms.get(this.room_id);
    if (!room) return null;

    const npc = room.npcs.get(this.selectedTarget);
    if (!npc || npc.room_id !== this.room_id || npc.isDie()) return null;
    if (!this.targetOfAttackNpcCondition(npc, this)) return null;

    return npc;
};


/**
 * Возвращает информацию об игроке для db
 */
Player.prototype.info = function(){
    return {
        id: this.db_id,
        name: this.name,
        character_id: this.character_id,

        coins_count: this.coins_count,

        level: this.level,
        score: this.score,
        exp: this.exp,
        class: this.className,

        speed: this.speed,
        normal_speed: this.normalSpeed,
        attack_speed: this.attackSpeed,

        room_id: this.room_id,
        x: this.x,
        y: this.y,

        maxHealth: this.maxHealth,
        health: this.health,

        potions: this.potions,

        merged: this.merged ? 1 : 0,
        companion: this.companion || null,
        companion_hired: this.companionHired ? 1 : 0,
        companion_mode: companions.normalizeMode(this.companionMode),
        companion_bond: companions.clampBond(this.companionBond),
        companion_bond_kills: companions.clampBondKills(this.companionBondKills),
    }
};


/**
 * Возвращает общедоступную информацию об игроке
 * @returns {{ID: *, x: *, y: *, character_id: *, state: *, level: *, room_id: *}}
 */
Player.prototype.commonInfo = function(){
    const effects = [];

    for(let effectID in this.effects){
        effects.push(effectID);
    }

    return {
        ID: this.ID,
        name: this.name,

        room_id: this.room_id,
        x: round1(this.x),
        y: round1(this.y),

        width: this.width,
        height: this.height,

        character_id: this.character_id,
        state: this.state,
        direction: this.direction,
        appearance: items.appearance(this.items, this.className),
        title: achievements.title(this),

        level: this.level,

        maxHealth: this.maxHealth,
        health: Math.ceil(this.health),

        effects: effects,
    }
};


/**
 * Возвращает информацию об игроке для самого игрока
 * @returns {{ID: *, x: *, y: *, character_id: *, state: *, coins_count: *, score: *, level: *, levelupValue: *, levelupCounter: *, speed: *, room_id: *, width: *, height: *}}
 */
Player.prototype.allInfo = function(){

    const effects = [];

    for(let effectID in this.effects){
        effects.push(effectID);
    }

    return {
        ID: this.ID,
        name: this.name,
        x: round1(this.x),
        y: round1(this.y),
        character_id: this.character_id,
        state: this.state,
        direction: this.direction,
        appearance: items.appearance(this.items, this.className),
        title: achievements.title(this),

        coins_count: this.coins_count,
        score: this.score,
        exp: this.exp,
        level: this.level,
        class: this.className,
        talk: this.talk,
        canShop: this.canShop,
        nearCircle: this.nearCircle,
        potions: this.potions,
        levelupValue: this.levelupValue,
        levelupCounter: this.levelupCounter,
        companion: this.companion || null,
        companionMode: companions.normalizeMode(this.companionMode),
        companionBond: companions.clampBond(this.companionBond),

        maxHealth: this.maxHealth,
        health: Math.ceil(this.health),

        // Для вкладки «Герой»: прибавка урона в %, броня
        damageBonus: Math.round((this.damageMultiplier - 1) * 100),
        armor: Math.round(this.armor),
        // Прибавка за набор трофеев в этом пределе, %
        trophyBonus: Math.round((trophies.damageX(this, this.room_id) - 1) * 100),

        speed: this.speed,

        room_id: this.room_id,

        width: this.width,
        height: this.height,

        effects: effects,
    }
};


Player.prototype.destroy = function(){

    companions.remove(this, true);

    events.not_me(this.socket, "server", "info", {message: "Игрок["+this.name+"] покинул этот мир"});

    events.room_not_me(this.room_id, this.ID, "room", "player-leave", {room_id: this.room_id, ID: this.ID});

    this.detach();

    quests.flush(this);
    db.updateAvatar(this.info());
};


Player.prototype.onDie = function() {
    let
        room = rooms.get(this.room_id),
        grave_id = Math.floor(Math.random()*characters.SPRITESET_GRAVES.size);

    room.addCartoon(this.x+20, this.y, characters.SPRITESET_GRAVES.ID, grave_id, 60.0);
};


Player.prototype.setDirection = function() {
    let target;
    //Если есть цель атаки - повернемся к ней
    if(this.targetOfAttack) {
        target = {x: this.targetOfAttack.x, y: this.targetOfAttack.y}
    }
    //иначе если есть - к цели движения
    else if(this.target){
        target = {x: this.target.x, y: this.target.y}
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
 * Необходимость лута
 * @param loot
 * @returns {boolean}
 */
Player.prototype.needed = function (loot) {
    // За вещью или трофеем идем, только если есть место
    if ((loot.type === 'item' && this.freeCell() === null) ||
        (loot.type === 'trophy' && !this.trophyRoom(loot.trophy))) {
        const now = Date.now();
        if (!this.fullNoticeAt || now - this.fullNoticeAt > INVENTORY_FULL_EVERY) {
            this.fullNoticeAt = now;
            journal.add(this, 'inventory-full', {});
        }
        return false;
    }

    return !!this.neededLoot[loot.type];
};


/**
 * Выставим состояние юнита
 */
Player.prototype.setState = function () {
    if(this.targetOfAttack){

        const weaponType = this.weapons[this.currentWeapon].type;
        //состояние атаки в зависимости от типа оружия
        if(weaponType==='gun'){
            this.state = 'shoot';
        }
        else if(weaponType==='spear'){
            this.state = 'thrust';
        }
        else if(weaponType==='magic'){
            // Выпад посохом: в кадрах каста LPC посох висит в воздухе, а в thrust - в руках
            this.state = 'thrust';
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

Player.prototype.move = function () {
    //Если есть цель
    if (this.target) {

        //Если уже пришли - сбросим цель
        if(
            this.x === this.target.x &&
            this.y === this.target.y
        ){
            this.target = null;
        }
        //Иначе - движемся
        else {

            let increment = this.speed * STEP,
                dx = this.target.x - this.x,
                dy = this.target.y - this.y,
                l = Math.sqrt(dx * dx + dy * dy),
                x_increment = increment * dx / l,
                y_increment = increment * dy / l;

            if (Math.abs(x_increment) > Math.abs(dx)) x_increment = dx;
            if (Math.abs(y_increment) > Math.abs(dy)) y_increment = dy;

            this.x += x_increment;
            this.y += y_increment;
        }

    }
};

Player.prototype.applyDamage = function () {
    //Применим урон (если с минусом - лечение)

    //Защита щита
    if(this.damage > 0) {
        this.damage -= this.armor;
        this.damage -= this.protect;
        this.damage *= 1 - (this.protectPart || 0);
        if(this.damage < 0) this.damage = 0;
        balance.addTaken(this, Math.min(this.damage, this.health));
    }
    this.protect = 0;
    this.protectPart = 0;

    this.health -= this.damage;
    this.damage = 0;

    if(this.health > this.maxHealth) this.health = this.maxHealth;
};
