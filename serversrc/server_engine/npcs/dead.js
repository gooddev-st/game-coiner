/**
 * Мертвец Npc
 */
module.exports = Dead;


const Npc = require("./npc");
const Weapon = require("../weapons").Paw;
const characters = require('../characters.js');

const
    WIDTH = 44.0,
    HEIGHT = 44.0,
    SPEED = 50,
    ATTACK_SPEED = 100,
    VIEW_DISTANCE = 250,
    ATTACK_DISTANCE = 50;

/**
 * Npc
 * @param ID
 * @param x
 * @param y
 * @param room_id
 * @param population_id
 * @constructor
 */
function Dead(ID, x, y, room_id, population_id) {

    Npc.call(this, ID, x, y, room_id, characters.CHARACTER_DEAD, population_id);

    this.fraction = 'dead';

    this.width = WIDTH;
    this.height = HEIGHT;
    this.initSpeed(SPEED, ATTACK_SPEED);

    this.viewDistance = VIEW_DISTANCE;
    this.attackDistance = ATTACK_DISTANCE;

    this.maxHealth = 1000;
    this.health = 1000;

    this.armor = 0;

    this.weapons['weapon1'] = new Weapon(75, 100);

    this.exp = 80;

    this.level = 8;
    this.currentWeapon = 'weapon1';
}

Dead.prototype = Object.create(Npc.prototype);
