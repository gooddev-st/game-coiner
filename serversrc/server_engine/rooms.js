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


// mob_level - легаси-прибавка к уровню для комнат без mobs/пещер (этап 4); основные уровни мобов - в mobs (этап 21)
// min_level - с какого уровня героя пускает телепорт в комнату (этап 7а, растянуто на 2 уровня в этапе 21)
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
        // Лес - загружаемая карта (этап 24): лагерь, река, стойбища и старое кладбище за квест-зоной
        type: 'loaded',
        file: 'forest.json',
        camp: true,
        quest_giver: 'doc',

        dead_zone_left: 10,
        dead_zone_top: 65,
        dead_zone_right: 10,
        dead_zone_bottom: 0,

        coins_num: 30,
        coins_max_limit: 30,
        coins_generate_interval: 2.0,

        teleports_num: 0,
    },

    {
        ID: 'hell',
        cave: true,
        mob_level: 6,
        // Уровни мобов по типам (этап 21): уровень, элита, здоровье и число задаются здесь
        mobs: {
            koil: {ranks: [{kind: 'koil', weight: 2, level: 18}, {kind: 'koil_flame', weight: 1, level: 18}], variant: {skill: 'vampire', chance: 0.3}},
            kroko: {ranks: [{kind: 'kroko_devourer', weight: 1, level: 19}]},
        },
        min_level: 18,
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

        teleports_num: 0,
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
        // Уровни мобов по типам (этап 21)
        mobs: {koil: {level: 6}, juk: {level: 7, variant: {skill: 'push', chance: 0.3}}},
        min_level: 6,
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
            'koil': {maxNum:4, interval: 10.0},
        },
    },

    {
        ID: 'pandora',
        // Вход в пещеру для заданий «Пройди пещеру» (этап 11)
        cave: true,
        mob_level: 2,
        // Уровни мобов по типам (этап 21)
        mobs: {koil: {level: 8}, gunner: {level: 9, variant: {skill: 'volley', chance: 0.3}}},
        min_level: 8,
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
            'koil': {maxNum:4, interval: 10.0},
        },
    },

    {
        ID: 'tartar',
        // Вход в пещеру для заданий «Пройди пещеру» (этап 11)
        cave: true,
        mob_level: 4,
        // Уровни мобов по типам (этап 21)
        mobs: {
            // В Тартаре скелеты - ранги: адский косарь и костяной страж
            skeleton: {ranks: [
                {kind: 'skeleton_reaper', weight: 2, level: 17},
                {kind: 'bone_guard', weight: 1, level: 18},
            ]},
            mag: {ranks: [{kind: 'mag', weight: 2, level: 16}, {kind: 'mag_archmage', weight: 1, level: 16}], variant: {skill: 'summon', chance: 0.3}},
            dead: {level: 19, elite: true, health: 1110, maxNum: 2},
        },
        min_level: 16,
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

        teleports_num: 0,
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
        // Уровни мобов по типам (этап 21)
        mobs: {
            darka: {ranks: [{kind: 'darka', weight: 2, level: 20}, {kind: 'darka_witch', weight: 1, level: 20}], variant: {skill: 'shield', chance: 0.3}},
            ork: {ranks: [{kind: 'ork', weight: 2, level: 21}, {kind: 'ork_warlord', weight: 1, level: 21}], variant: {skill: 'buff', chance: 0.3}},
            pirat: {ranks: [{kind: 'flibuster', weight: 2, level: 21}, {kind: 'corsair', weight: 1, level: 22}]},
            elf: {ranks: [{kind: 'elf_ranger', weight: 1, level: 22}]},
        },
        min_level: 20,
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

        teleports_num: 0,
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
        // Вход в пещеру для заданий «Пройди пещеру» (этап 21)
        cave: true,
        // Лагерь с каменным кругом: место ищется у точки прихода (rooms/loaded.js)
        camp: true,
        mob_level: 1,
        // Уровни мобов по типам (этап 21)
        mobs: {gob: {level: 4}, pirat: {level: 5, variant: {skill: 'volley', chance: 0.3}}},
        min_level: 4,
        type: 'loaded',

        // Сгенерирована tools/generate-glade.js: болотистая низина 60x40
        file: 'glade.json',

        coins_num: 101,
        coins_max_limit: 101,
        coins_generate_interval: 0.3,
    },

    {
        ID: 'labirint',
        // Вход в пещеру для заданий «Пройди пещеру» (этап 21)
        cave: true,
        // Лагерь с каменным кругом: место ищется у точки прихода (rooms/loaded.js)
        camp: true,
        mob_level: 2,
        // Уровни мобов по типам (этап 21)
        mobs: {
            // Гоблины в Лабиринте - только ранг «Гоб-вожак»
            gob: {ranks: [{kind: 'gob_leader', weight: 1, level: 11}]},
            koil: {ranks: [{kind: 'koil', weight: 2, level: 10}, {kind: 'koil_flame', weight: 1, level: 10}]},
            juk: {ranks: [{kind: 'juk', weight: 2, level: 10}, {kind: 'juk_knight', weight: 1, level: 10}]},
            kroko: {level: 11}, skeleton: {level: 11},
            ork: {ranks: [{kind: 'ork', weight: 2, level: 11}, {kind: 'ork_warlord', weight: 1, level: 11}], variant: {skill: 'charge', chance: 0.3}},
            pirat: {level: 11},
            elf: {ranks: [{kind: 'elf', weight: 2, level: 12}, {kind: 'elf_ranger', weight: 1, level: 12}]},
            darka: {ranks: [{kind: 'darka', weight: 2, level: 11}, {kind: 'darka_witch', weight: 1, level: 11}]},
            // Рядовых мертвецов нет
            dead: {off: true},
        },
        min_level: 10,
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
        // Вход в пещеру для заданий «Пройди пещеру» (этап 21)
        cave: true,
        // Лагерь с каменным кругом: место ищется у точки прихода (rooms/loaded.js)
        camp: true,
        mob_level: 4,
        // Уровни мобов по типам (этап 21)
        mobs: {
            koil: {ranks: [{kind: 'koil', weight: 1, level: 14}, {kind: 'koil_flame', weight: 2, level: 14}]},
            kroko: {ranks: [{kind: 'kroko', weight: 1, level: 15}, {kind: 'kroko_devourer', weight: 2, level: 15}], variant: {skill: 'charge', chance: 0.3}},
        },
        min_level: 14,
        type: 'loaded',

        file: 'desert.json',

        coins_num: 100,
        coins_max_limit: 100,
        coins_generate_interval: 0.4,
    },

    {
        ID: 'maze',
        // Вход в пещеру для заданий «Пройди пещеру» (этап 21)
        cave: true,
        // Лагерь с каменным кругом: место ищется у точки прихода (rooms/loaded.js)
        camp: true,
        mob_level: 2,
        // Уровни мобов по типам (этап 21)
        mobs: {
            // В Путанице базовые гоблины, скелеты, пираты и прочие - ранги
            gob: {ranks: [{kind: 'gob_leader', weight: 1, level: 13}]},
            koil: {ranks: [{kind: 'koil_flame', weight: 1, level: 12}]},
            juk: {ranks: [{kind: 'juk_knight', weight: 1, level: 12}]},
            gunner: {ranks: [{kind: 'gunner_sniper', weight: 1, level: 13}]},
            kroko: {ranks: [{kind: 'kroko_devourer', weight: 1, level: 13}]},
            skeleton: {ranks: [{kind: 'skeleton_reaper', weight: 1, level: 14}]},
            mag: {ranks: [{kind: 'mag', weight: 2, level: 13}, {kind: 'mag_archmage', weight: 1, level: 13}], variant: {skill: 'shield', chance: 0.3}},
            ork: {ranks: [{kind: 'ork_warlord', weight: 1, level: 13}]},
            pirat: {ranks: [{kind: 'flibuster', weight: 1, level: 13}]},
            elf: {ranks: [{kind: 'elf_ranger', weight: 1, level: 14}]},
            darka: {ranks: [{kind: 'darka_witch', weight: 1, level: 14}]},
            dead: {level: 15, elite: true, health: 930, maxNum: 1},
        },
        min_level: 12,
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
