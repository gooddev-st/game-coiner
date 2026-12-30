/**
 * Командиры (этап 17): моб группы с явным признаком и одним навыком из общего реестра skills.js.
 * make() превращает моба в командира; control() оставлен совместимым вызовом skills.control
 */
const skills = require('./skills.js');

const
    HEALTH_X = 2,
    DAMAGE_X = 1.3,
    EXP_X = 2,
    // Командирам доступны все навыки из общего реестра skills.js
    SKILLS = ['shield', 'berserk', 'charge', 'leader_rage', 'sweep', 'warcry', 'volley', 'frostbreath',
        'freeze', 'push', 'vampire', 'holera', 'blink', 'summon', 'buff', 'explode', 'mines'];

module.exports = {make, control, SKILLS, EXP_X};


/**
 * Сделать командиром: больше здоровья, урона и опыта
 */
function make(npc, skill) {
    if (!SKILLS.includes(skill) || npc.level == null) return false;

    npc.variant = skill;
    npc.dropTough();
    npc.maxHealth = Math.round(npc.maxHealth * HEALTH_X);
    npc.health = npc.maxHealth;
    npc.damageMultiplier = (npc.damageMultiplier || 1) * DAMAGE_X;
    npc.exp = Math.round(npc.exp * EXP_X);
    skills.init(npc, skill);

    return true;
}


function control(npc) {
    return skills.control(npc);
}
