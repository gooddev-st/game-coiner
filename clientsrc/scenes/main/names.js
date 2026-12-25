/**
 * Названия мобов и классов для интерфейса
 */

export const MOB_NAMES = {
    gob: 'Гоблин', skeleton: 'Скелет', juk: 'Жук', gunner: 'Стрелок', dead: 'Мертвец', mag: 'Маг',
    kroko: 'Кроко', koil: 'Коил', darka: 'Тёмный', ork: 'Орк', elf: 'Эльф', pirat: 'Пират',
    gob_leader: 'Гоб-вожак', skeleton_reaper: 'Адский косарь',
    flibuster: 'Флибустьер', corsair: 'Корсар', bone_guard: 'Костяной страж',
    koil_flame: 'Пламенный коил', kroko_devourer: 'Кроко-пожиратель', juk_knight: 'Жук-рыцарь',
    gunner_sniper: 'Снайпер', mag_archmage: 'Архимаг', ork_warlord: 'Орк-воевода',
    elf_ranger: 'Эльф-следопыт', darka_witch: 'Тёмная ведьма', dead_knight: 'Мёртвый рыцарь',
    comp_guard: 'Страж', comp_shooter: 'Стрелок', comp_healer: 'Лекарь', comp_wolf: 'Волк',
    // Хранители пределов (этап 22)
    guardian_start: 'Хранитель Первых шагов', guardian_forest: 'Хранитель Леса',
    guardian_glade: 'Хранитель Грибного Предела', guardian_paradise: 'Хранитель Лазурного Предела',
    guardian_pandora: 'Хранитель Пандоры', guardian_labirint: 'Хранитель Лабиринта',
    guardian_maze: 'Хранитель Путаницы', guardian_desert: 'Хранитель Пустыни',
    guardian_tartar: 'Хранитель Тартара', guardian_hell: 'Хранитель Ада', guardian_sea: 'Хранитель Моря',
};

// Навыки мобов (командиры и ранги): иконка в мире/рамке, короткое имя и подсказка
export const COMMANDERS = {
    shield: {icon: '🛡️', title: 'щит', hint: 'ниже 50% здоровья ставит щит', tip: 'береги умения, пока щит держится'},
    berserk: {icon: '👑', title: 'берсерк', hint: 'ниже 30% здоровья впадает в ярость', tip: 'оставь умения на конец боя'},
    charge: {icon: '🐗', title: 'рывок', hint: 'замахивается и бьёт с разгона', tip: 'сбей замах или отойди вбок'},
    leader_rage: {icon: '📣', title: 'ярость вожака', hint: 'ниже 60% здоровья усиливает себя и гоблинов рядом', tip: 'бей вожака первым'},
    warcry: {icon: '📣', title: 'боевой клич', hint: 'ниже 50% здоровья усиливает себя и орков рядом', tip: 'бей воеводу первым'},
    sweep: {icon: '⚔️', title: 'широкий замах', hint: 'замахивается и бьёт по дуге перед собой', tip: 'сбей замах или зайди за спину'},
    volley: {icon: '🏹', title: 'залп', hint: 'несколько секунд стреляет вдвое чаще', tip: 'бей первым и сразу всем'},
    frostbreath: {icon: '❄️', title: 'ледяное дыхание', hint: 'замораживает игроков рядом', tip: 'держись подальше, если бьёшь издали'},
};

// Прозвище элитного моба - по его свойству
const ELITE_TITLES = {shield: 'Несокрушимый', berserk: 'Неистовый', charge: 'Стремительный', sweep: 'Беспощадный',
    warcry: 'Громовой', volley: 'Меткий', frostbreath: 'Ледяной'};

export function eliteName(characterId, skill) {
    return '★ ' + (MOB_NAMES[characterId] || 'Моб') + (ELITE_TITLES[skill] ? ' ' + ELITE_TITLES[skill] : '');
}

export function bossName(characterId, skill) {
    return '☠ ' + (MOB_NAMES[characterId] || 'Босс') + (ELITE_TITLES[skill] ? ' ' + ELITE_TITLES[skill] : '');
}

export const CLASS_NAMES = {warrior: 'Воин', mage: 'Маг', shooter: 'Стрелок'};

// NPC, с которыми говорят (как в serversrc/server_engine/shop.js)
export const NPC_NAMES = {prof: 'Профессор', doc: 'Доктор', mentor: 'Наставник'};


// Умения героя
export const SKILL_NAMES = {push: 'Толчок', freeze: 'Заморозка', holera: 'Холера', shield: 'Щит', charge: 'Рывок', whirl: 'Вихрь',
    blink: 'Скачок', lightning: 'Цепная молния', aimed: 'Меткий выстрел', volley: 'Залп'};
