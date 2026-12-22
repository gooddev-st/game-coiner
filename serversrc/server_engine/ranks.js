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
    flibuster: {
        family: 'pirat',
        name: 'Флибустьер',
        genitive: 'флибустьеров',
        character_id: 'flibuster',
        healthX: 1.35,
        damageX: 1.15,
        speedX: 1.05,
        skill: 'charge',
    },
    corsair: {
        family: 'pirat',
        name: 'Корсар',
        genitive: 'корсаров',
        character_id: 'corsair',
        healthX: 1.6,
        damageX: 1.3,
        speedX: 1.05,
        skill: 'berserk',
    },
    bone_guard: {
        family: 'skeleton',
        name: 'Костяной страж',
        genitive: 'костяных стражей',
        character_id: 'bone_guard',
        healthX: 1.7,
        damageX: 1.2,
        speedX: 0.95,
        skill: 'shield',
    },
};


function get(kind) {
    if (!(kind in RANKS)) return null;
    return Object.assign({key: kind}, RANKS[kind]);
}


module.exports = {get, all: RANKS};
