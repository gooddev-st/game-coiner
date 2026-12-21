/**
 * Комнаты
 */
module.exports.get = get;
module.exports.each = each;
module.exports.toArray = toArray;
module.exports.add = add;
module.exports.remove = remove;


const Room = require("./rooms/room");
const RandomRoom = require("./rooms/random");
const LoadedRoom = require("./rooms/loaded");

const log = require('./log');
require('./constants.js')();


// mob_level - прибавка к уровню рожденных в комнате мобов: +15% здоровья и урона и +20% опыта за уровень (TODO.md, этап 4)
// min_level - с какого уровня героя пускает телепорт в комнату (этап 7а)
const roomsSettings = [
    {
        ID: 'start',
        // Вход в пещеру для заданий «Пройди пещеру» (этап 11)
        cave: true,
        mob_level: 0,
        min_level: 1,
        type: 'random',
        width: 2000,
        height: 2000,

        environment_id: 1,
        entities_num: 30,

        dead_zone_left: 10,
        dead_zone_top: 65,
        dead_zone_right: 10,
        dead_zone_bottom: 0,

        coins_num: 50,
        coins_max_limit: 50,
        coins_generate_interval: 0.3,

        teleports_num: 0,
        cartoons_num: 20,

        // Лагерь у точки появления новичков
        camps: [{x: 500, y: 500, radius: 200}],

        // Стойбища (этап 10в): home - центр и радиус блуждания, leash - поводок: дальше моб возвращается
        populations: {
            'gob-east': {monster: 'gob', lair: 'goblin', maxNum: 3, interval: 20.0, home: {x: 1600, y: 420, radius: 250}, leash: 600},
            'gob-south': {monster: 'gob', lair: 'goblin', maxNum: 3, interval: 20.0, home: {x: 1600, y: 1600, radius: 250}, leash: 600},
            // Профессор держится лагеря: у него меняют класс
            'prof': {maxNum:1, interval: 10.0, stayHome: true, location: {left: 360, top: 360, right: 640, bottom: 640}},
        },
    },

    {
        ID: 'forest',
        // Вход в пещеру для заданий «Пройди пещеру» (этап 11)
        cave: true,
        mob_level: 1,
        // Уровни мобов по типам (этап 16): уровень, элита, здоровье и число задаются здесь
        mobs: {gob: {level: 2}, skeleton: {level: 3, variant: {skill: 'berserk', chance: 0.3}}},
        min_level: 2,
        type: 'random',
        width: 2000,
        height: 2000,

        environment_id: 0,
        entities_num: 250,

        dead_zone_left: 10,
        dead_zone_top: 65,
        dead_zone_right: 10,
        dead_zone_bottom: 0,

        coins_num: 30,
        coins_max_limit: 30,
        coins_generate_interval: 2.0,

        teleports_num: 0,
        cartoons_num: 100,

        camps: [{x: 600, y: 600, radius: 200}],

        populations: {
            'gob-camp': {monster: 'gob', lair: 'goblin', maxNum: 2, interval: 10.0, home: {x: 1050, y: 950, radius: 250}, leash: 600},
            'skeleton-north': {monster: 'skeleton', lair: 'graveyard', maxNum: 3, interval: 10.0, home: {x: 1700, y: 1200, radius: 250}, leash: 600},
            'skeleton-south': {monster: 'skeleton', lair: 'graveyard', maxNum: 3, interval: 10.0, home: {x: 1600, y: 1650, radius: 250}, leash: 600},
            'doc': {maxNum:1, interval: 30.0, stayHome: true, location: {left: 460, top: 460, right: 740, bottom: 740}},
        },
    },

    {
        ID: 'hell',
        mob_level: 6,
        // Уровни мобов по типам (этап 16): уровень, элита, здоровье и число задаются здесь
        mobs: {koil: {level: 10, variant: {skill: 'berserk', chance: 0.3}}, kroko: {level: 11}},
        min_level: 10,
        type: 'random',
        width: 800,
        height: 800,

        environment_id: 2,
        entities_num: 100,

        dead_zone_left: 10,
        dead_zone_top: 10,
        dead_zone_right: 10,
        dead_zone_bottom: 10,

        coins_num: 25,
        coins_max_limit: 145,
        coins_generate_interval: 0.4,

        teleports_num: 2,
        cartoons_num: 10,

        camps: [{x: 400, y: 600, radius: 200}],

        populations: {
            'doc': {maxNum: 1, interval: 30.0, stayHome: true, location: {left: 260, top: 460, right: 540, bottom: 740}},
            'kroko': {maxNum:3, interval: 10.0},
            'koil': {maxNum:3, interval: 7.0},
        },
    },

    {
        ID: 'paradise',
        // Вход в пещеру для заданий «Пройди пещеру» (этап 11)
        cave: true,
        mob_level: 2,
        // Уровни мобов по типам (этап 16): уровень, элита, здоровье и число задаются здесь
        mobs: {juk: {level: 5, variant: {skill: 'shield', chance: 0.3}}},
        min_level: 4,
        type: 'random',
        width: 1000,
        height: 3000,

        environment_id: 3,
        entities_num: 100,

        dead_zone_left: 10,
        dead_zone_top: 65,
        dead_zone_right: 10,
        dead_zone_bottom: 0,

        coins_num: 30,
        coins_max_limit: 30,
        coins_generate_interval: 0.5,

        teleports_num: 0,
        cartoons_num: 10,

        // Лагерь с Доктором: здесь сдают задания (этап 11)
        camps: [{x: 500, y: 1500, radius: 200}],

        populations: {
            'doc': {maxNum: 1, interval: 30.0, stayHome: true, location: {left: 360, top: 1360, right: 640, bottom: 1640}},
            'juk': {maxNum:6, interval: 10.0},
        },
    },

    {
        ID: 'pandora',
        // Вход в пещеру для заданий «Пройди пещеру» (этап 11)
        cave: true,
        mob_level: 2,
        // Уровни мобов по типам (этап 16): уровень, элита, здоровье и число задаются здесь
        mobs: {gunner: {level: 6, variant: {skill: 'shield', chance: 0.3}}},
        min_level: 5,
        type: 'random',
        width: 3000,
        height: 400,

        environment_id: 4,
        entities_num: 1000,

        dead_zone_left: 10,
        dead_zone_top: 10,
        dead_zone_right: 10,
        dead_zone_bottom: 0,

        coins_num: 30,
        coins_max_limit: 30,
        coins_generate_interval: 2.0,

        teleports_num: 0,
        cartoons_num: 10,

        // Лагерь с Доктором: здесь сдают задания (этап 11)
        camps: [{x: 1500, y: 200, radius: 200}],

        populations: {
            'doc': {maxNum: 1, interval: 30.0, stayHome: true, location: {left: 1360, top: 100, right: 1640, bottom: 300}},
            'gunner': {maxNum:8, interval: 10.0},
        },
    },

    {
        ID: 'tartar',
        // Вход в пещеру для заданий «Пройди пещеру» (этап 11)
        cave: true,
        mob_level: 4,
        // Уровни мобов по типам (этап 16): уровень, элита, здоровье и число задаются здесь
        mobs: {
            // В Тартаре скелеты - только ранг «Адский косарь»
            skeleton: {ranks: [{kind: 'skeleton_reaper', weight: 1, level: 10}]}, mag: {level: 10},
            dead: {level: 11, elite: true, health: 800, maxNum: 2},
        },
        min_level: 9,
        type: 'random',
        width: 3000,
        height: 3000,

        environment_id: 5,
        entities_num: 750,

        dead_zone_left: 10,
        dead_zone_top: 80,
        dead_zone_right: 10,
        dead_zone_bottom: 0,

        coins_num: 260,
        coins_max_limit: 260,
        coins_generate_interval: 0.3,

        teleports_num: 3,
        cartoons_num: 130,

        // Лагерь с Доктором: здесь сдают задания (этап 11)
        camps: [{x: 1500, y: 1500, radius: 200}],

        populations: {
            'doc': {maxNum: 1, interval: 30.0, stayHome: true, location: {left: 1360, top: 1360, right: 1640, bottom: 1640}},
            'skeleton': {maxNum:5, interval: 5.0},
            'dead': {maxNum:5, interval: 5.0},
            'mag': {maxNum:5, interval: 5.0},
        },
    },

    {
        ID: 'sea',
        // Вход в пещеру для заданий «Пройди пещеру» (этап 11)
        cave: true,
        mob_level: 6,
        // Уровни мобов по типам (этап 16): уровень, элита, здоровье и число задаются здесь
        mobs: {darka: {level: 11}, ork: {level: 12, variant: {skill: 'charge', chance: 0.3}}, pirat: {level: 12}, elf: {level: 13}},
        min_level: 11,
        type: 'random',
        width: 3000,
        height: 3000,

        environment_id: 7,
        entities_num: 140,

        dead_zone_left: 10,
        dead_zone_top: 80,
        dead_zone_right: 10,
        dead_zone_bottom: 0,

        coins_num: 60,
        coins_max_limit: 60,
        coins_generate_interval: 0.3,

        teleports_num: 3,
        cartoons_num: 0,

        // Лагерь с Доктором: здесь сдают задания (этап 11)
        camps: [{x: 1500, y: 1500, radius: 200}],

        populations: {
            'doc': {maxNum: 1, interval: 30.0, stayHome: true, location: {left: 1360, top: 1360, right: 1640, bottom: 1640}},
            'darka': {maxNum: 15, interval: 5.0},
            'ork': {maxNum: 5, interval: 5.0},
            'elf': {maxNum: 5, interval: 5.0},
            'pirat': {maxNum: 5, interval: 5.0},
            // 'doc': {maxNum: 2, interval: 5.0},
        },
    },

    {
        ID: 'finish',
        mob_level: 0,
        min_level: 1,
        // type: 'finish',
        type: 'loaded',

        file: 'finish.json',
        /*width: 3000,
        height: 200,

        environment_id: 6,
        entities_num: 0,

        dead_zone_left: 10,
        dead_zone_top: 10,
        dead_zone_right: 10,
        dead_zone_bottom: 0,*/

        coins_num: 0,
        coins_max_limit: 0,
        coins_generate_interval: 20.0,

        // Наставник - у входа после смерти, между стаями сверху и снизу
        populations: [
            {monster: 'mentor', maxNum: 1, spawnTime: 10.0, stayHome: true, location: {left: 160, top: 650, right: 460, bottom: 790}},
        ],

        /*teleports_num: 1,
        cartoons_num: 0,*/
    },

    {
        ID: 'glade',
        // Доктор у лагеря: задания предела (этап 16)
        quest_giver: 'doc',
        // Лагерь с каменным кругом: место ищется у точки прихода (rooms/loaded.js)
        camp: true,
        mob_level: 1,
        // Уровни мобов по типам (этап 16): уровень, элита, здоровье и число задаются здесь
        mobs: {gob: {level: 3}, pirat: {level: 4, variant: {skill: 'charge', chance: 0.3}}},
        min_level: 3,
        type: 'loaded',

        file: 'glade.json',

        coins_num: 101,
        coins_max_limit: 101,
        coins_generate_interval: 0.3,
    },

    {
        ID: 'labirint',
        // Лагерь с каменным кругом: место ищется у точки прихода (rooms/loaded.js)
        camp: true,
        mob_level: 2,
        // Уровни мобов по типам (этап 16): уровень, элита, здоровье и число задаются здесь
        mobs: {
            // Гоблины в Лабиринте - только ранг «Гоб-вожак»
            gob: {ranks: [{kind: 'gob_leader', weight: 1, level: 6}]}, koil: {level: 5}, juk: {level: 5},
            kroko: {level: 6}, skeleton: {level: 6}, ork: {level: 6, variant: {skill: 'charge', chance: 0.3}}, pirat: {level: 6},
            elf: {level: 7}, darka: {level: 7},
            // Рядовых мертвецов нет: они были в 10 раз толще остальных
            dead: {off: true},
        },
        min_level: 6,
        type: 'loaded',

        file: 'labirint.json',

        coins_num: 250,
        coins_max_limit: 250,
        coins_generate_interval: 0.2,

        teleports_num: 0,
    },

    {
        ID: 'desert',
        // Доктор у лагеря: задания предела (этап 16)
        quest_giver: 'doc',
        // Лагерь с каменным кругом: место ищется у точки прихода (rooms/loaded.js)
        camp: true,
        mob_level: 4,
        // Уровни мобов по типам (этап 16): уровень, элита, здоровье и число задаются здесь
        mobs: {koil: {level: 8}, kroko: {level: 9, variant: {skill: 'charge', chance: 0.3}}},
        min_level: 8,
        type: 'loaded',

        file: 'desert.json',

        coins_num: 100,
        coins_max_limit: 100,
        coins_generate_interval: 0.4,
    },

    {
        ID: 'maze',
        // Лагерь с каменным кругом: место ищется у точки прихода (rooms/loaded.js)
        camp: true,
        mob_level: 2,
        // Уровни мобов по типам (этап 16): уровень, элита, здоровье и число задаются здесь
        mobs: {
            // В Путанице гоблины и скелеты - только ранги
            gob: {ranks: [{kind: 'gob_leader', weight: 1, level: 7}]}, koil: {level: 6}, juk: {level: 6},
            gunner: {level: 7}, kroko: {level: 7}, skeleton: {ranks: [{kind: 'skeleton_reaper', weight: 1, level: 8}]}, mag: {level: 7, variant: {skill: 'shield', chance: 0.3}}, ork: {level: 7}, pirat: {level: 7},
            elf: {level: 8}, darka: {level: 8},
            dead: {level: 8, elite: true, health: 500, maxNum: 1},
        },
        min_level: 7,
        type: 'loaded',

        // Сгенерирована tools/generate-maze.js
        file: 'maze.json',

        coins_num: 120,
        coins_max_limit: 120,
        coins_generate_interval: 0.3,

        teleports_num: 0,
    },
];

const rooms = {};


//Породим комнаты на основе настроек
for(const i in roomsSettings){

    let settings = roomsSettings[i];

    let type = settings.type || 'easy';
    switch (type) {
        case 'loaded':
            rooms[settings.ID] = new LoadedRoom(settings);
            break;
        case 'random':
            rooms[settings.ID] = new RandomRoom(settings);
            break;
        default:
            rooms[settings.ID] = new Room(settings);
            break;
    }
}


//Инитим комнаты (После того как список комнат готов)
for(const i in rooms){
    rooms[i].initialize();
}

function get(room_id){
    if(room_id in rooms){
        return rooms[room_id];
    }

    return false;
}


function each(callback) {
    for(const i in rooms){
        callback(i, rooms[i]);
    }
}


// Постоянные комнаты мира: без пещер-экземпляров (в них нельзя попасть телепортом и случайным выбором)
function toArray() {
    const roomsArray = [];
    for(const i in rooms){
        if (rooms[i].instance) continue;
        roomsArray.push(rooms[i]);
    }
    return roomsArray;
}


/**
 * Комната-экземпляр (пещера): появляется на время прохождения
 */
function add(room) {
    rooms[room.ID] = room;
}


function remove(room_id) {
    if (rooms[room_id] && rooms[room_id].instance) delete rooms[room_id];
}
