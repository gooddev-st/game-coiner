/**
 * Мертвец Npc
 */
module.exports = Dead;


const Npc = require("./npc");
const Weapon = require("../weapons").Paw;
const profiles = require("./profiles.js");
const characters = require('../characters.js');

const
    WIDTH = 44.0,
    HEIGHT = 44.0,
    VIEW_DISTANCE = 250;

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

    const profile = profiles.get('dead');

    this.fraction = 'dead';

    this.width = WIDTH;
    this.height = HEIGHT;
    this.initSpeed(profile.speed);

    this.viewDistance = VIEW_DISTANCE;
    this.attackDistance = profile.distance;

    this.maxHealth = this.health = profiles.baseHealth(profile);

    this.armor = 0;

    this.weapons['weapon1'] = new Weapon(profile.hit, profiles.increment(profile));

    this.exp = 80;

    this.level = 8;
    this.currentWeapon = 'weapon1';
}

Dead.prototype = Object.create(Npc.prototype);
