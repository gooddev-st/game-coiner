/**
 * Латный Npc
 */
module.exports = Juk;


const Npc = require("./npc");
const Weapon = require("../weapons").Sword;
const profiles = require("./profiles.js");
const characters = require('../characters.js');

const
    WIDTH = 44.0,
    HEIGHT = 44.0,
    VIEW_DISTANCE = 250;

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

    const profile = profiles.get('juk');

    this.width = WIDTH;
    this.height = HEIGHT;
    this.initSpeed(profile.speed);

    this.viewDistance = VIEW_DISTANCE;
    this.attackDistance = profile.distance;

    this.maxHealth = this.health = profiles.baseHealth(profile);
    this.weapons['weapon1'] = new Weapon(profile.hit, profiles.increment(profile));
    // Бьёт как меч, а звучит по-своему
    this.weapons['weapon1'].sound = ['weapon-beetle1', 'weapon-beetle2', 'weapon-beetle3'];

    this.exp = 15;

    this.level = 3;
}

Juk.prototype = Object.create(Npc.prototype);
