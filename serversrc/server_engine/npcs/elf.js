/**
 * Эльф Npc
 */
module.exports = Elf;


const Npc = require("./npc");
const Weapon = require("../weapons").Sword;
const profiles = require("./profiles.js");
const characters = require('../characters.js');

const
    WIDTH = 44.0,
    HEIGHT = 44.0,
    VIEW_DISTANCE = 250;

/**
 * Эльф
 * @param ID
 * @param x
 * @param y
 * @param room_id
 * @constructor
 */
function Elf(ID, x, y, room_id, population_id) {

    Npc.call(this, ID, x, y, room_id, characters.CHARACTER_ELF, population_id);

    const profile = profiles.get('elf');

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

Elf.prototype = Object.create(Npc.prototype);
