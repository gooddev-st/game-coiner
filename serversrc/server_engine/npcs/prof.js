/**
 * Профессор Npc
 */
module.exports = Prof;


const Heal = require("./heal");
const Weapon = require("../weapons").Pistol;
const characters = require('../characters.js');

const
    WIDTH = 44.0,
    HEIGHT = 44.0,
    SPEED = 100,
    VIEW_DISTANCE = 350,
    ATTACK_DISTANCE = 150;

/**
 * Npc
 * @param ID
 * @param x
 * @param y
 * @param room_id
 * @param character_id - персонаж или массив возможных персонажей
 * @param speed
 * @constructor
 */
function Prof(ID, x, y, room_id, population_id) {

    Heal.call(this, ID, x, y, room_id, characters.CHARACTER_MAN, population_id);

    this.fraction = 'human';

    this.width = WIDTH;
    this.height = HEIGHT;
    this.speed = SPEED;

    this.viewDistance = VIEW_DISTANCE;
    this.attackDistance = ATTACK_DISTANCE;

    this.weapons['weapon1'] = new Weapon();
    // Свой звук выстрела (рогатка в новой звуковой теме)
    this.weapons['weapon1'].sound = ['weapon-prof1', 'weapon-prof2', 'weapon-prof3'];

}

Prof.prototype = Object.create(Heal.prototype);
