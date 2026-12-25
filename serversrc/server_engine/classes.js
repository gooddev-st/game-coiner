/**
 * Классы героев: оружие, скиллы и базовые параметры (до бонусов уровня)
 */
const {Sword, Pistol, MagicBolt} = require('./weapons');

const DEFAULT_CLASS = 'warrior';

// Перезарядка в секундах и стартовая готовность в процентах. Меняя числа, прогнать tools/balance-sim.js
const SKILLS = {
    push: {title: 'Толчок', icon: 'push', cooldown: 6, value: 100.0},
    freeze: {title: 'Заморозка', icon: 'freeze', cooldown: 10, value: 100.0},
    holera: {title: 'Холера', icon: 'holera', cooldown: 6, value: 100.0},
    shield: {title: 'Щит', icon: 'shield', cooldown: 14, value: 100.0},
    charge: {title: 'Рывок', icon: 'sword-fire', cooldown: 8, value: 100.0},
    whirl: {title: 'Вихрь', icon: 'wind-3', cooldown: 9, value: 100.0},
    blink: {title: 'Скачок', icon: 'wings', cooldown: 10, value: 100.0},
    lightning: {title: 'Цепная молния', icon: 'thunder-2', cooldown: 9, value: 100.0},
    aimed: {title: 'Меткий выстрел', icon: 'beam-light', cooldown: 6, value: 100.0},
    volley: {title: 'Залп', icon: 'needles', cooldown: 10, value: 100.0},
};

// skills - умение: уровень, с которого оно открыто
const CLASSES = {
    warrior: {
        weapon: () => new Sword(32, 350),
        attackDistance: 50,
        health: 160,
        // Броня за уровень: бьётся вплотную и получает больше ударов
        armorPerLevel: 1.5,
        speed: 190,
        skills: {shield: 1, charge: 3, push: 6, whirl: 10},
        characters: {m: 'warrior_m', f: 'warrior_f'},
    },
    mage: {
        weapon: () => new MagicBolt(40, 250),
        attackDistance: 120,
        health: 105,
        speed: 200,
        skills: {holera: 1, freeze: 3, blink: 6, lightning: 10},
        characters: {m: 'mage_m', f: 'mage_f'},
    },
    shooter: {
        weapon: () => {
            // Стреляет как пистолет, звучит по-своему (лук в новой звуковой теме)
            const weapon = new Pistol(50, 200);
            weapon.sound = ['weapon-bow1', 'weapon-bow2', 'weapon-bow3'];
            return weapon;
        },
        attackDistance: 200,
        health: 115,
        speed: 220,
        skills: {push: 1, aimed: 3, freeze: 6, volley: 10},
        // Заморозка слабее, чем у мага
        cooldowns: {freeze: 12},
        freezeTime: 2,
        characters: {m: 'shooter_m', f: 'shooter_f'},
    },
};


/**
 * Класс по id; для героя без класса - класс по умолчанию
 * @param id
 */
function get(id) {
    return CLASSES[id] || CLASSES[DEFAULT_CLASS];
}


function exists(id) {
    return id in CLASSES;
}


/**
 * Набор скиллов класса: skill1, skill2... по порядку. У закрытых locked - уровень, на котором откроются
 * @param id
 * @param level
 */
function makeSkills(id, level) {
    const skills = {};

    const heroClass = get(id);

    Object.entries(heroClass.skills).forEach(([skillId, openAt], i) => {
        const {icon, value} = SKILLS[skillId],
            cooldown = heroClass.cooldowns && heroClass.cooldowns[skillId] || SKILLS[skillId].cooldown,
            key = 'skill' + (i + 1);

        // increment - % в секунду
        skills[key] = {id: skillId, icon, increment: 100 / cooldown, value};
        if (level < openAt) skills[key].locked = openAt;
    });

    return skills;
}


/**
 * Открыть умения по уровню
 * @returns {string[]} id открытых сейчас
 */
function unlockSkills(skills, level) {
    const opened = Object.values(skills).filter((skill) => skill.locked && skill.locked <= level);

    opened.forEach((skill) => delete skill.locked);

    return opened.map((skill) => skill.id);
}


function skillTitle(id) {
    return SKILLS[id].title;
}


module.exports = {get, exists, makeSkills, unlockSkills, skillTitle};
