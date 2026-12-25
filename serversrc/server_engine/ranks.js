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
    koil_flame: {
        family: 'koil',
        name: 'Пламенный коил',
        genitive: 'пламенных коилов',
        character_id: 'koil_flame',
        healthX: 1.45,
        damageX: 1.2,
        speedX: 1.05,
        skill: 'berserk',
    },
    kroko_devourer: {
        family: 'kroko',
        name: 'Кроко-пожиратель',
        genitive: 'кроко-пожирателей',
        character_id: 'kroko_devourer',
        healthX: 1.5,
        damageX: 1.2,
        speedX: 1.05,
        skill: 'charge',
    },
    juk_knight: {
        family: 'juk',
        name: 'Жук-рыцарь',
        genitive: 'жуков-рыцарей',
        character_id: 'juk_knight',
        healthX: 1.45,
        damageX: 1.15,
        skill: 'shield',
    },
    gunner_sniper: {
        family: 'gunner',
        name: 'Снайпер',
        genitive: 'снайперов',
        character_id: 'gunner_sniper',
        healthX: 1.2,
        damageX: 1.15,
        speedX: 1.05,
        skill: 'volley',
    },
    mag_archmage: {
        family: 'mag',
        name: 'Архимаг',
        genitive: 'архимагов',
        character_id: 'mag_archmage',
        // Бьет издалека и замораживает, поэтому сила обычного мага
        skill: 'frostbreath',
    },
    ork_warlord: {
        family: 'ork',
        name: 'Орк-воевода',
        genitive: 'орков-воевод',
        character_id: 'ork_warlord',
        healthX: 1.5,
        damageX: 1.25,
        skill: 'warcry',
    },
    elf_ranger: {
        family: 'elf',
        name: 'Эльф-следопыт',
        genitive: 'эльфов-следопытов',
        character_id: 'elf_ranger',
        healthX: 1.3,
        damageX: 1.25,
        speedX: 1.1,
        skill: 'charge',
    },
    darka_witch: {
        family: 'darka',
        name: 'Тёмная ведьма',
        genitive: 'тёмных ведьм',
        character_id: 'darka_witch',
        healthX: 1.3,
        damageX: 1.25,
        skill: 'frostbreath',
    },
    dead_knight: {
        family: 'dead',
        name: 'Мёртвый рыцарь',
        genitive: 'мёртвых рыцарей',
        character_id: 'dead_knight',
        healthX: 1.6,
        damageX: 1.25,
        speedX: 0.95,
        skill: 'sweep',
    },
};


function get(kind) {
    if (!(kind in RANKS)) return null;
    return Object.assign({key: kind}, RANKS[kind]);
}


module.exports = {get, all: RANKS};
