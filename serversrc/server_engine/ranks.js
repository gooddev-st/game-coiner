/**
 * Ранги мобов (этап 18): отдельные виды с общей семьёй, своим листом, статами и навыком из skills.js.
 */
const RANKS = {
    gob_leader: {
        family: 'gob',
        name: 'Гоб-вожак',
        genitive: 'гоб-вожаков',
        character_id: 'gob_leader',
        healthX: 1.5,
        damageX: 1.15,
        skill: 'leader_rage',
    },
    skeleton_reaper: {
        family: 'skeleton',
        name: 'Адский косарь',
        genitive: 'адских косарей',
        character_id: 'skeleton_reaper',
        healthX: 1.4,
        damageX: 1.25,
        skill: 'sweep',
    },
};


function get(kind) {
    if (!(kind in RANKS)) return null;
    return Object.assign({key: kind}, RANKS[kind]);
}


module.exports = {get, all: RANKS};
