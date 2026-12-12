/**
 * Классы героев: оружие, скиллы и базовые параметры (до бонусов уровня)
 */
const {Sword, Pistol, MagicBolt} = require('./weapons');

const DEFAULT_CLASS = 'warrior';

// Скорость восстановления (increment, % в секунду) и стартовая готовность
const SKILLS = {
    push: {icon: 'push', increment: 150.0, value: 0.0},
    freeze: {icon: 'freeze', increment: 25.0, value: 0.0},
    holera: {icon: 'holera', increment: 50.0, value: 0.0},
    shield: {icon: 'shield', increment: 10.0, value: 100.0},
};

const CLASSES = {
    warrior: {
        weapon: () => new Sword(32, 350),
        attackDistance: 50,
        health: 130,
        speed: 190,
        skills: ['shield', 'push', 'holera'],
        characters: {m: 'warrior_m', f: 'warrior_f'},
    },
    mage: {
        weapon: () => new MagicBolt(40, 250),
        attackDistance: 120,
        health: 80,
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
        health: 90,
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
        skills['skill' + (i + 1)] = {id: skillId, ...SKILLS[skillId]};
    });

    return skills;
}


module.exports = {get, exists, makeSkills};
