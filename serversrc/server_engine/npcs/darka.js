/**
 * Тёмная магичка Npc
 */
module.exports = Darka;


const Heal = require("./heal");
const Weapon = require("../weapons").Magicsword;
const Weapon3 = require("../weapons").Curezzler;
const profiles = require("./profiles.js");
const characters = require('../characters.js');

const
    WIDTH = 44.0,
    HEIGHT = 44.0,
    VIEW_DISTANCE = 250;

/**
 * Доктор
 * @param ID
 * @param x
 * @param y
 * @param room_id
 * @param population_id
 * @constructor
 */
function Darka(ID, x, y, room_id, population_id) {

    Heal.call(this, ID, x, y, room_id, characters.CHARACTER_DARKA, population_id);

    const profile = profiles.get('darka');

    this.width = WIDTH;
    this.height = HEIGHT;
    this.initSpeed(profile.speed);

    this.maxHealth = this.health = profiles.baseHealth(profile);

    this.armor = 0;

    this.viewDistance = VIEW_DISTANCE;
    this.attackDistance = profile.distance;

    this.weapons['weapon1'] = new Weapon(profile.hit, profiles.increment(profile));

    this.exp = 25;

    this.level = 5;
    this.weapons['weapon3'] = new Weapon3(-20,200);
}

Darka.prototype = Object.create(Heal.prototype);
