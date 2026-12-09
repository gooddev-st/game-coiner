/**
 * Крокодильша Npc
 */
module.exports = Kroko;


const Npc = require("./npc");
// const Weapon = require("../weapons").Claws;
const Weapon = require("../weapons").Chewing;
const characters = require('../characters.js');

const
    WIDTH = 44.0,
    HEIGHT = 44.0,
    SPEED = 100,
    VIEW_DISTANCE = 250,
    ATTACK_DISTANCE = 50;

/**
 * Крокодильша
 * @param ID
 * @param x
 * @param y
 * @param room_id
 * @constructor
 */
function Kroko(ID, x, y, room_id, population_id) {

    Npc.call(this, ID, x, y, room_id, characters.CHARACTER_KROKO, population_id);

    this.width = WIDTH;
    this.height = HEIGHT;
    this.speed = SPEED;

    this.viewDistance = VIEW_DISTANCE;
    this.attackDistance = ATTACK_DISTANCE;

    this.weapons['weapon1'] = new Weapon();

    this.exp = 12;

    this.level = 2;
}

Kroko.prototype = Object.create(Npc.prototype);
