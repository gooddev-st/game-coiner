module.exports = Teleport;

const rooms = require('./rooms.js');
const GATE_QUESTS = require('./gatequests.js');
require('./constants')();

const
    WIDTH = 70,
    HEIGHT = 50,
    // Сколько секунд игрок должен простоять центром на телепорте, чтобы его перенесло. Проход насквозь короче
    STAND_TIME = 0.5;

function Teleport(room_id, x, y, character_id, target, type) {
    this.ID = 'teleport'+Math.floor(Math.random()*65536);
    this.type = type || 'random';

    this.room_id = room_id;
    this.x = x;
    this.y = y;
    this.width = WIDTH;
    this.height = HEIGHT;
    this.state = 'default';

    this.workTime = 0;

    this.character_id = character_id;

    this.target = {
        room_id: target.room_id,
        x: target.x,
        y: target.y
    };

    // Приходит в лагерь комнаты назначения (ее круг строится позже, x и y - запасные)
    this.toCamp = !!target.camp;

    this.changed = true;

    // Сколько уже стоят на телепорте: ID игрока -> секунды
    this.standing = new Map();
    // Кому уже отказали из-за уровня: ID игрока -> комната, чтобы не повторять, пока стоит
    this.refused = new Map();
}

Teleport.prototype.run = function(step){

    let oldState = this.state;

    if(this.workTime>0){
        this.workTime -= step;
        this.state = 'run';
    }

    if(this.workTime <= 0 && this.state==='run'){

        this.workTime = 0;

        this.state = 'default';

        if(this.type==='random' && this.room_id!=='finish') {
            //По деактивации - изменим цель на случайную
            this.randomizeTarget();
        }
    }

    if(this.state !== oldState){
        this.changed = true;
    }
};


// Точка прихода в лагере комнаты назначения, если он уже построен
Teleport.prototype.resolveTarget = function(){
    if (!this.toCamp) return;

    const room = rooms.get(this.target.room_id),
        landing = room && room.circleLanding;

    if (landing) {
        this.target.x = landing.x;
        this.target.y = landing.y;
    }
};


Teleport.prototype.randomizeTarget = function(){
    let roomsArray = rooms.toArray(),
        room_id = roomsArray[Math.floor(Math.random() * roomsArray.length)].ID;

    //Цели в финишной комнате - в стартовую
    if(room_id==='finish'){
        room_id = 'start';
    }

    let room = rooms.get(room_id),
        pos = room.randomPos(this.width, this.height);

    if (room.avoidLairs) room.avoidLairs(pos);

    // В загружаемых комнатах не выходим внутри препятствия
    if (room.correctPosition) {
        room.correctPosition(pos, this.width, this.height);
    }

    this.target = {
        room_id: room_id,
        x: pos.x,
        y: pos.y,
    };
};


Teleport.prototype.info = function(){
    this.resolveTarget();

    return {
        ID: this.ID,
        room_id: this.room_id,
        x: this.x,
        y: this.y,
        width: this.width,
        height: this.height,
        state: this.state,
        touched: this.changed,
        character_id: this.character_id,
        type: this.type,
        // Вход в пещеру: глубина - для подписи над входом
        depth: this.type === 'cave' ? require('./dungeon.js').depthOf(rooms.get(this.room_id)) : undefined,
        target: {...this.target, min_level: minLevel(this.target.room_id), quests: this.questsNeeded()}
    }
};

//Определение соприкосновения с игроками
Teleport.prototype.touch = function(players){
    let touchers = [];

    for(let i in players){
        //Если разные комнаты, то не касаются
        if(this.room_id !== players[i].room_id) continue;

        if(isStanding(this, players[i])){
            touchers.push(players[i]);
        }
    }

    // Сошедших с телепорта забываем
    const standing = new Map();
    for (const player of touchers) {
        standing.set(player.ID, (this.standing.get(player.ID) || 0) + STEP);
    }
    this.standing = standing;
    for (const id of this.refused.keys()) {
        if (!standing.has(id)) this.refused.delete(id);
    }

    if(touchers.length===0) return;

    //Переместим тех, кто простоял достаточно
    for(let i in touchers){

        //Если телепорт активен
        if(this.workTime<=0 && this.standing.get(touchers[i].ID) >= STAND_TIME) {

            // Каменный круг: окно выбора комнаты, один раз за стояние (этап 13)
            if (this.type === 'circle') {
                if (this.refused.get(touchers[i].ID) !== 'circle') {
                    this.refused.set(touchers[i].ID, 'circle');
                    touchers[i].openCircle();
                }
                continue;
            }

            this.resolveTarget();

            const need = minLevel(this.target.room_id);
            if (touchers[i].level < need) {
                this.refuse(touchers[i], need);
                continue;
            }

            // Проход вперед в первых пределах открывают сданные задания этого предела (gatequests.js)
            if (this.type === 'normal' && !this.questsDone(touchers[i])) continue;

            // Вход в пещеру работает только с заданием; выход из пещеры засчитывает задание
            if (this.type === 'cave') {
                if (!require('./dungeon.js').enter(touchers[i], this)) continue;
            }
            else if (this.type === 'cave-exit') {
                require('./dungeon.js').exit(touchers[i], this);
            }
            else if (this.type === 'cave-back') {
                require('./dungeon.js').leave(touchers[i], this);
            }
            else {
                // Переместим
                touchers[i].teleport(this);
            }
            this.standing.delete(touchers[i].ID);

            this.workTime = 3.0; //деактивируем на 3 секунды

        }
    }

    this.changed = true;
};


// Сколько заданий предела нужно сдать, чтобы пройти (0 - только уровень)
Teleport.prototype.questsNeeded = function () {
    return this.type === 'normal' ? GATE_QUESTS[this.room_id] || 0 : 0;
};


// Сданных заданий хватает; иначе сообщаем раз за стояние
Teleport.prototype.questsDone = function (player) {
    const need = this.questsNeeded(),
        have = (player.gateClaims && player.gateClaims[this.room_id]) || 0;

    if (have >= need) return true;

    if (this.refused.get(player.ID) !== 'quests') {
        this.refused.set(player.ID, 'quests');
        player.notice('Сдай задания квестодателя здесь: ' + have + ' из ' + need);
    }

    return false;
};


// Герой ниже порога комнаты: сообщаем раз за стояние, случайный телепорт после этого меняет цель
Teleport.prototype.refuse = function (player, need) {
    if (this.refused.get(player.ID) === this.target.room_id) return;
    this.refused.set(player.ID, this.target.room_id);

    player.notice('Туда с ' + need + ' уровня');
    player.journal('teleport-refuse', {room: this.target.room_id, need});

    if (this.type === 'random' && this.room_id !== 'finish') {
        this.workTime = 3.0;
    }
};


function minLevel(room_id) {
    const room = rooms.get(room_id);
    return room ? room.min_level : 1;
}


// Центр игрока внутри телепорта (y у объектов - нижний край)
function isStanding(item, player){
    const x = player.x + player.width / 2,
        y = player.y - player.height / 2;

    return item.x < x && x < item.x + item.width && item.y - item.height < y && y < item.y;
}