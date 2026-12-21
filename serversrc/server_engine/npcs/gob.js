/**
 * Гоблин Npc
 */
module.exports = Gob;


const Npc = require("./npc");
const Weapon = require("../weapons").Claws;
const profiles = require("./profiles.js");
const characters = require('../characters.js');

const
    WIDTH = 44.0,
    HEIGHT = 44.0,
    VIEW_DISTANCE = 250;

/**
 * Гоблин
 * @param ID
 * @param x
 * @param y
 * @param room_id
 * @constructor
 */
function Gob(ID, x, y, room_id, population_id) {

    Npc.call(this, ID, x, y, room_id, characters.CHARACTER_GOB, population_id);

    const profile = profiles.get('gob');

    this.width = WIDTH;
    this.height = HEIGHT;

    this.viewDistance = VIEW_DISTANCE;
    this.attackDistance = profile.distance;

    this.initSpeed(profile.speed);

    this.maxHealth = this.health = profiles.baseHealth(profile);
    this.weapons['weapon1'] = new Weapon(profile.hit, profiles.increment(profile));

    this.exp = 10;

    this.level = 1;
}

Gob.prototype = Object.create(Npc.prototype);
