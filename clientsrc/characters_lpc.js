/**
 * Персонажи (LPC)
 */
import Lpc from "./engine/lpc";

const lpcs = {};

// Менять при пересборке листов, чтобы браузер не брал старые из кэша
const VERSION = 6;

const lpcs_src = {
    'blond': 'i/lpc/blond.png',
    'girl': 'i/lpc/girl.png',
    'vitaly': 'i/lpc/elf.png',
    'levon': 'i/lpc/levon.png',
    'katy': 'i/lpc/katy.png',
    'kroko': 'i/lpc/Drake_fem.png',
    'koil': 'i/lpc/Drake_male.png',
    'elf': 'i/lpc/elfwhite.png',
    'darka': 'i/lpc/darka.png',
    'ork': 'i/lpc/ork.png',
    'skeleton': 'i/lpc/skeleton.png',
    // Собраны tools/sprites/render.mjs
    'gunner': 'i/lpc/gunner.png',
    'juk': 'i/lpc/juk.png',
    'pirat': 'i/lpc/pirat.png',
    'dead': 'i/lpc/dead.png',
    'prof': 'i/lpc/prof.png',
    'gob': 'i/lpc/gob.png',
    'gob_leader': 'i/lpc/gob_leader.png',
    'skeleton_reaper': 'i/lpc/skeleton_reaper.png',
    'mag': 'i/lpc/mag.png',
    'doc': 'i/lpc/doc.png',
    'mentor': 'i/lpc/mentor.png',
    // Классы героев
    'warrior_m': 'i/lpc/warrior_m.png',
    'warrior_f': 'i/lpc/warrior_f.png',
    'mage_m': 'i/lpc/mage_m.png',
    'mage_f': 'i/lpc/mage_f.png',
    'shooter_m': 'i/lpc/shooter_m.png',
    'shooter_f': 'i/lpc/shooter_f.png',
};

for(let id in lpcs_src){
    add(id, lpcs_src[id]);
}

export default {get}

function get(ID) {
    return lpcs[ID];
}

function add(ID, filename) {
    lpcs[ID] = new Lpc(filename + '?v=' + VERSION);
}