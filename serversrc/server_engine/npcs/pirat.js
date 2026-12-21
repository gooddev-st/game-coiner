/**
 * Пират Npc
 */
module.exports = Pirat;


const Npc = require("./npc");
const Weapon = require("../weapons").Sword;
const profiles = require("./profiles.js");
const characters = require('../characters.js');

const
    WIDTH = 44.0,
    HEIGHT = 44.0,
    VIEW_DISTANCE = 250;

/**
 * Пират
 * @param ID
 * @param x
 * @param y
 * @param room_id
 * @constructor
 */
function Pirat(ID, x, y, room_id, population_id) {

    Npc.call(this, ID, x, y, room_id, characters.CHARACTER_PIRAT, population_id);

    const profile = profiles.get('pirat');

    this.width = WIDTH;
    this.height = HEIGHT;
    this.initSpeed(profile.speed);

    this.viewDistance = VIEW_DISTANCE;
    this.attackDistance = profile.distance;

    this.maxHealth = this.health = profiles.baseHealth(profile);
    this.weapons['weapon1'] = new Weapon(profile.hit, profiles.increment(profile));

    this.exp = 25;

    this.level = 5;
}

Pirat.prototype = Object.create(Npc.prototype);
