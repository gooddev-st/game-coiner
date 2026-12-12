/**
 * Латный Npc
 */
module.exports = Juk;


const Npc = require("./npc");
const Weapon = require("../weapons").Sword;
const characters = require('../characters.js');

const
    WIDTH = 44.0,
    HEIGHT = 44.0,
    SPEED = 100,
    ATTACK_SPEED = 250,
    VIEW_DISTANCE = 250,
    ATTACK_DISTANCE = 50;

/**
 * Латный
 * @param ID
 * @param x
 * @param y
 * @param room_id
 * @constructor
 */
function Juk(ID, x, y, room_id, population_id) {

    Npc.call(this, ID, x, y, room_id, characters.CHARACTER_JUK, population_id);

    this.width = WIDTH;
    this.height = HEIGHT;
    this.initSpeed(SPEED, ATTACK_SPEED);

    this.viewDistance = VIEW_DISTANCE;
    this.attackDistance = ATTACK_DISTANCE;

    this.weapons['weapon1'] = new Weapon(32, 200);
    // Бьёт как меч, а звучит по-своему
    this.weapons['weapon1'].sound = ['weapon-beetle1', 'weapon-beetle2', 'weapon-beetle3'];

    this.exp = 15;

    this.level = 3;
}

Juk.prototype = Object.create(Npc.prototype);
