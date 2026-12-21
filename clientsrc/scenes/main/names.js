/**
 * Названия мобов и классов для интерфейса
 */

export const MOB_NAMES = {
    gob: 'Гоблин', skeleton: 'Скелет', juk: 'Жук', gunner: 'Стрелок', dead: 'Мертвец', mag: 'Маг',
    kroko: 'Кроко', koil: 'Коил', darka: 'Тёмный', ork: 'Орк', elf: 'Эльф', pirat: 'Пират',
    gob_leader: 'Гоб-вожак', skeleton_reaper: 'Адский косарь',
};

// Командиры мобов: иконка в мире/рамке, короткое имя и подсказка по навыку
export const COMMANDERS = {
    shield: {icon: '🛡️', title: 'щит', hint: 'ниже 50% здоровья ставит щит'},
    berserk: {icon: '👑', title: 'берсерк', hint: 'ниже 30% здоровья впадает в ярость'},
    charge: {icon: '🐗', title: 'рывок', hint: 'замахивается и бьёт с разгона'},
};

export const CLASS_NAMES = {warrior: 'Воин', mage: 'Маг', shooter: 'Стрелок'};

// NPC, с которыми говорят (как в serversrc/server_engine/shop.js)
export const NPC_NAMES = {prof: 'Профессор', doc: 'Доктор', mentor: 'Наставник'};
