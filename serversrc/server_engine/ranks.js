/**
 * Ранги мобов (этап 18): отдельные виды с общей семьёй, своим листом и статами.
 * Навыки рангов добавим вторым шагом.
 */
const RANKS = {
    gob_leader: {
        family: 'gob',
        name: 'Гоб-вожак',
        character_id: 'gob_leader',
        healthX: 1.5,
        damageX: 1.15,
    },
    skeleton_reaper: {
        family: 'skeleton',
        name: 'Адский косарь',
        character_id: 'skeleton_reaper',
        healthX: 1.4,
        damageX: 1.25,
    },
};


function get(kind) {
    if (!(kind in RANKS)) return null;
    return Object.assign({key: kind}, RANKS[kind]);
}


module.exports = {get, all: RANKS};
