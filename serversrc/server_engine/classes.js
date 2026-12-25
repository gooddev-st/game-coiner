/**
 * Классы героев: оружие, скиллы и базовые параметры (до бонусов уровня)
 */
const {Sword, Pistol, MagicBolt} = require('./weapons');

const DEFAULT_CLASS = 'warrior';

// Перезарядка в секундах и стартовая готовность в процентах. Меняя числа, прогнать tools/balance-sim.js
const SKILLS = {
    push: {icon: 'push', cooldown: 6, value: 100.0},
    freeze: {icon: 'freeze', cooldown: 10, value: 100.0},
    holera: {icon: 'holera', cooldown: 6, value: 100.0},
    shield: {icon: 'shield', cooldown: 14, value: 100.0},
};

const CLASSES = {
    warrior: {
        weapon: () => new Sword(32, 350),
        attackDistance: 50,
        health: 160,
        // Броня за уровень: бьётся вплотную и получает больше ударов
        armorPerLevel: 1.5,
        speed: 190,
        skills: ['shield', 'push', 'holera'],
        characters: {m: 'warrior_m', f: 'warrior_f'},
    },
    mage: {
        weapon: () => new MagicBolt(40, 250),
        attackDistance: 120,
        health: 105,
        speed: 200,
        skills: ['freeze', 'holera', 'push'],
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
        skills: ['freeze', 'push'],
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
 * Набор скиллов класса: skill1, skill2... по порядку
 * @param id
 */
function makeSkills(id) {
    const skills = {};

    get(id).skills.forEach((skillId, i) => {
        const {icon, cooldown, value} = SKILLS[skillId];

        // increment - % в секунду
        skills['skill' + (i + 1)] = {id: skillId, icon, increment: 100 / cooldown, value};
    });

    return skills;
}


module.exports = {get, exists, makeSkills};
