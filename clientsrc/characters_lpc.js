/**
 * Персонажи (LPC)
 */
import Lpc from "./engine/lpc";

const lpcs = {};

// Менять при пересборке листов, чтобы браузер не брал старые из кэша
const VERSION = 12;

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
    'flibuster': 'i/lpc/flibuster.png',
    'corsair': 'i/lpc/corsair.png',
    'bone_guard': 'i/lpc/bone_guard.png',
    'koil_flame': 'i/lpc/koil_flame.png',
    'kroko_devourer': 'i/lpc/kroko_devourer.png',
    'juk_knight': 'i/lpc/juk_knight.png',
    'gunner_sniper': 'i/lpc/gunner_sniper.png',
    'mag_archmage': 'i/lpc/mag_archmage.png',
    'ork_warlord': 'i/lpc/ork_warlord.png',
    'elf_ranger': 'i/lpc/elf_ranger.png',
    'darka_witch': 'i/lpc/darka_witch.png',
    'dead_knight': 'i/lpc/dead_knight.png',
    'comp_guard': 'i/lpc/comp_guard.png',
    'comp_shooter': 'i/lpc/comp_shooter.png',
    'comp_healer': 'i/lpc/comp_healer.png',
    'comp_wolf': 'i/lpc/comp_wolf.png',
    // Командиры мобов (этап 17): отдельные листы со шлемом, повязкой или другим оружием
    'skeleton_commander': 'i/lpc/skeleton_commander.png',
    'juk_commander': 'i/lpc/juk_commander.png',
    'gunner_commander': 'i/lpc/gunner_commander.png',
    'pirat_commander': 'i/lpc/pirat_commander.png',
    'ork_commander': 'i/lpc/ork_commander.png',
    'kroko_commander': 'i/lpc/kroko_commander.png',
    'mag': 'i/lpc/mag.png',
    'doc': 'i/lpc/doc.png',
    'mentor': 'i/lpc/mentor.png',
    // Накладывается на других персонажей (newyear.js)
    'holiday_hat': 'i/lpc/holiday_hat.png',
    // Хранители пределов (этап 22): свои имена на существующих листах
    'guardian_start': 'i/lpc/gob_leader.png',
    'guardian_forest': 'i/lpc/skeleton_reaper.png',
    'guardian_glade': 'i/lpc/pirat.png',
    'guardian_paradise': 'i/lpc/juk.png',
    'guardian_pandora': 'i/lpc/gunner.png',
    'guardian_labirint': 'i/lpc/ork.png',
    'guardian_maze': 'i/lpc/mag.png',
    'guardian_desert': 'i/lpc/kroko.png',
    'guardian_tartar': 'i/lpc/dead.png',
    'guardian_hell': 'i/lpc/darka.png',
    'guardian_sea': 'i/lpc/elf.png',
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

export default {get, layer}

// Прозрачные слои экипировки героев (tools/sprites/render-equip.mjs)
const layers = {};

function get(ID) {
    return lpcs[ID];
}

function layer(name) {
    if (!layers[name]) layers[name] = new Lpc('i/lpc/equip/' + name + '.png?v=' + VERSION);
    return layers[name];
}

function add(ID, filename) {
    lpcs[ID] = new Lpc(filename + '?v=' + VERSION);
}