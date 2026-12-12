/**
 * Декларация звуков. Единый источник истины
 * для игры и static/sound-test.html.
 *
 * Поля:
 *   id        — идентификатор, совпадает с тем, что шлёт сервер в onSound
 *   src       — путь к файлу
 *   volume    — базовая громкость (0..1)
 *   group     — группа для UI тестилки
 *   max       — максимум одновременных экземпляров (по умолчанию 4)
 *   cooldown  — минимальный интервал между запусками, мс (по умолчанию 60)
 *   randomRate— рандомизация высоты ±N (для частых SFX)
 *   refDistance / maxDistance — для затухания по расстоянию
 *
 * Звуковые темы: у каждой темы тот же набор id, меняются только файлы и громкость.
 * Классическая - звуки, с которыми игра жила до тем; остальные темы - правки поверх неё.
 */
const COIN = { max: 4, cooldown: 50, randomRate: 0.05 };

// Кто каким оружием бьёт - serversrc/server_engine/weapons.js и npcs/*.js
const CLASSIC = [
    { id: "level_up", src: "sound/cash.mp3", volume: 0.4, group: "Общее" },

    { id: "npc_eat_coin", src: "sound/coin/coin3.wav", volume: 0.1, group: "Монеты", max: 3, cooldown: 100, randomRate: 0.05 },
    { id: "eat_coin_gold", src: "sound/coin/coin.wav", volume: 0.2, group: "Монеты", ...COIN },
    { id: "eat_coin_silver", src: "sound/coin/eat2.mp3", volume: 0.2, group: "Монеты", ...COIN },
    { id: "eat_coin_copper", src: "sound/coin/eat1.mp3", volume: 0.4, group: "Монеты", ...COIN },
    { id: "eat_coin0", src: "sound/coin/coin4.wav", volume: 0.4, group: "Монеты", ...COIN },
    { id: "eat_coin1", src: "sound/coin/coin5.wav", volume: 0.4, group: "Монеты", ...COIN },
    { id: "eat_coin2", src: "sound/coin/coin6.wav", volume: 0.4, group: "Монеты", ...COIN },
    { id: "eat_coin3", src: "sound/coin/coin7.wav", volume: 0.4, group: "Монеты", ...COIN },
    { id: "eat_coin4", src: "sound/coin/coin8.wav", volume: 0.4, group: "Монеты", ...COIN },

    { id: "teleport", src: "sound/teleport/flaunch.wav", volume: 0.1, group: "Телепорт" },
    { id: "push-effect", src: "sound/hit/dropLeather.ogg", volume: 0.4, group: "Умения" },
    { id: "freeze-effect", src: "sound/hit/frost.wav", volume: 0.4, group: "Умения" },
    { id: "holera-effect", src: "sound/hit/holera.wav", volume: 0.4, group: "Умения" },
    { id: "shield-effect", src: "sound/shield.wav", volume: 0.4, group: "Умения" },
    { id: "heal-up", src: "sound/hit/insect.ogg", volume: 1.0, group: "Умения" },

    { id: "weapon-claws1", src: "sound/hit/claws1.wav", volume: 0.4, group: "Когти: Гоблин" },
    { id: "weapon-claws2", src: "sound/hit/claws2.wav", volume: 0.4, group: "Когти: Гоблин" },
    { id: "weapon-claws3", src: "sound/hit/claws3.wav", volume: 0.4, group: "Когти: Гоблин" },

    { id: "weapon-chewing1", src: "sound/hit/bite-small.wav", volume: 0.4, group: "Укус: Кроко, Коил" },
    { id: "weapon-chewing2", src: "sound/hit/bite-small2.wav", volume: 0.4, group: "Укус: Кроко, Коил" },
    { id: "weapon-chewing3", src: "sound/hit/bite-small3.wav", volume: 0.4, group: "Укус: Кроко, Коил" },

    { id: "weapon-beetle1", src: "sound/hit/sword1.wav", volume: 0.4, group: "Жук" },
    { id: "weapon-beetle2", src: "sound/hit/sword2.wav", volume: 0.4, group: "Жук" },
    { id: "weapon-beetle3", src: "sound/hit/sword3.wav", volume: 0.4, group: "Жук" },

    { id: "weapon-paw1", src: "sound/hit/mnstr6.wav", volume: 0.4, group: "Лапы: Мертвец" },
    { id: "weapon-paw2", src: "sound/hit/mnstr10.wav", volume: 0.4, group: "Лапы: Мертвец" },
    { id: "weapon-paw3", src: "sound/hit/mnstr12.wav", volume: 0.4, group: "Лапы: Мертвец" },
    { id: "weapon-paw4", src: "sound/hit/mnstr15.wav", volume: 0.4, group: "Лапы: Мертвец" },

    { id: "weapon-spell1", src: "sound/hit/mnstr6.wav", volume: 0.4, group: "Магия: моб Маг" },
    { id: "weapon-spell2", src: "sound/hit/mnstr10.wav", volume: 0.4, group: "Магия: моб Маг" },
    { id: "weapon-spell3", src: "sound/hit/mnstr12.wav", volume: 0.4, group: "Магия: моб Маг" },
    { id: "weapon-spell4", src: "sound/hit/mnstr15.wav", volume: 0.4, group: "Магия: моб Маг" },

    { id: "weapon-slime1", src: "sound/hit/slime1.wav", volume: 0.4, group: "Скелет" },
    { id: "weapon-slime2", src: "sound/hit/slime2.wav", volume: 0.4, group: "Скелет" },
    { id: "weapon-slime3", src: "sound/hit/slime3.wav", volume: 0.4, group: "Скелет" },
    { id: "weapon-slime4", src: "sound/hit/slime4.wav", volume: 0.4, group: "Скелет" },

    { id: "weapon-bolt1", src: "sound/hit/slime1.wav", volume: 0.4, group: "Магия: герой Маг" },
    { id: "weapon-bolt2", src: "sound/hit/slime2.wav", volume: 0.4, group: "Магия: герой Маг" },
    { id: "weapon-bolt3", src: "sound/hit/slime3.wav", volume: 0.4, group: "Магия: герой Маг" },
    { id: "weapon-bolt4", src: "sound/hit/slime4.wav", volume: 0.4, group: "Магия: герой Маг" },

    { id: "weapon-sword1", src: "sound/hit/sword1.wav", volume: 0.4, group: "Мечи: Воин, Эльф, Орк, Пират, Тёмный" },
    { id: "weapon-sword2", src: "sound/hit/sword2.wav", volume: 0.4, group: "Мечи: Воин, Эльф, Орк, Пират, Тёмный" },
    { id: "weapon-sword3", src: "sound/hit/sword3.wav", volume: 0.4, group: "Мечи: Воин, Эльф, Орк, Пират, Тёмный" },

    { id: "weapon-bow1", src: "sound/hit/pistol.wav", volume: 0.4, group: "Выстрел: герой Стрелок" },
    { id: "weapon-bow2", src: "sound/hit/pistol.wav", volume: 0.4, group: "Выстрел: герой Стрелок" },
    { id: "weapon-bow3", src: "sound/hit/pistol.wav", volume: 0.4, group: "Выстрел: герой Стрелок" },

    { id: "weapon-pistol1", src: "sound/hit/pistol.wav", volume: 0.4, group: "Выстрел: моб Стрелок" },

    { id: "weapon-prof1", src: "sound/hit/pistol.wav", volume: 0.4, group: "Выстрел: Профессор" },
    { id: "weapon-prof2", src: "sound/hit/pistol.wav", volume: 0.4, group: "Выстрел: Профессор" },
    { id: "weapon-prof3", src: "sound/hit/pistol.wav", volume: 0.4, group: "Выстрел: Профессор" },

    { id: "weapon-doc1", src: "sound/hit/shotgun.wav", volume: 0.4, group: "Выстрел: Доктор" },
    { id: "weapon-doc2", src: "sound/hit/shotgun.wav", volume: 0.4, group: "Выстрел: Доктор" },
    { id: "weapon-doc3", src: "sound/hit/shotgun.wav", volume: 0.4, group: "Выстрел: Доктор" },

    // В классической теме смерть героя беззвучна
    { id: "hero_death", src: null, group: "Смерть героя" },
];

// Новая тема: что звучит иначе, чем в классической. Файлы - static/sound/fantasy, громкость выровнена при конвертации
const F = "sound/fantasy/";
const FANTASY = {
    "level_up": { src: F + "level-up.mp3", volume: 0.3 },
    "teleport": { src: F + "teleport.mp3", volume: 0.2 },
    "push-effect": { src: F + "push.mp3" },
    "freeze-effect": { src: F + "freeze.mp3" },
    "holera-effect": { src: F + "holera.mp3" },
    "shield-effect": { src: F + "shield.mp3" },
    "heal-up": { src: F + "heal.mp3" },

    "weapon-chewing1": { src: F + "beast1.mp3" },
    "weapon-chewing2": { src: F + "beast3.mp3" },
    "weapon-chewing3": { src: F + "beast5.mp3" },

    "weapon-beetle1": { src: "sound/hit/bite-small.wav" },
    "weapon-beetle2": { src: "sound/hit/bite-small2.wav" },
    "weapon-beetle3": { src: "sound/hit/bite-small3.wav" },

    "weapon-paw1": { src: F + "shade1.mp3" },
    "weapon-paw2": { src: F + "shade5.mp3" },
    "weapon-paw3": { src: F + "shade9.mp3" },
    "weapon-paw4": { src: F + "shade13.mp3" },

    // Маги бьют молнией: разряды и раскаты грома
    "weapon-spell1": { src: F + "lightning-explode2.mp3" },
    "weapon-spell2": { src: F + "lightning-explode4.mp3" },
    "weapon-spell3": { src: F + "lightning-explode5.mp3" },
    "weapon-spell4": { src: F + "lightning-shock.mp3" },

    "weapon-slime1": { src: F + "bone01.mp3" },
    "weapon-slime2": { src: F + "bone05.mp3" },
    "weapon-slime3": { src: F + "bone10.mp3" },
    "weapon-slime4": { src: F + "bone20.mp3" },

    "weapon-bolt1": { src: F + "lightning-shock.mp3" },
    "weapon-bolt2": { src: F + "lightning-zap6a.mp3" },
    "weapon-bolt3": { src: F + "lightning-explode5.mp3" },
    "weapon-bolt4": { src: F + "lightning-explode4.mp3" },

    // Стрелок - лук, Профессор и Доктор - рогатки
    "weapon-bow1": { src: F + "bow1.mp3" },
    "weapon-bow2": { src: F + "bow2.mp3" },
    "weapon-bow3": { src: F + "bow3.mp3" },
    "weapon-prof1": { src: F + "sling1.mp3" },
    "weapon-prof2": { src: F + "sling2.mp3" },
    "weapon-prof3": { src: F + "sling3.mp3" },
    "weapon-doc1": { src: F + "sling1.mp3" },
    "weapon-doc2": { src: F + "sling2.mp3" },
    "weapon-doc3": { src: F + "sling3.mp3" },

    "hero_death": { src: F + "death.mp3", volume: 0.3 },
};

function withChanges(base, changes) {
    return base.map(def => changes[def.id] ? { ...def, volume: 0.4, ...changes[def.id] } : def);
}

export const SOUND_THEMES = [
    { id: "classic", title: "Классическая", defs: CLASSIC },
    { id: "fantasy", title: "Новая", defs: withChanges(CLASSIC, FANTASY) },
];

export const DEFAULT_THEME = "classic",
    THEME_KEY = "sound-theme",
    // Своя тема из редактора на sound-test.html: { base: id темы-основы, changes: { id звука: { src, volume } } }
    CUSTOM_THEME = "custom",
    CUSTOM_KEY = "sound-theme-custom";

/**
 * Своя тема, сохранённая на этом устройстве, или null.
 * Берём только известные события и только src/volume: данные приходят из localStorage или вставкой в редакторе
 */
export function loadCustomTheme() {
    try {
        const data = JSON.parse(localStorage.getItem(CUSTOM_KEY));
        if (!data || typeof data.changes !== "object" || !data.changes) return null;
        const ids = new Set(CLASSIC.map(def => def.id)),
            changes = {};
        for (const [id, change] of Object.entries(data.changes)) {
            if (!ids.has(id) || !change || typeof change !== "object") continue;
            // null - событие без звука; путь - только к своим файлам из static/sound
            const src = change.src == null ? null : String(change.src);
            if (src !== null && (!/^sound\/[\w\-\/.]+$/.test(src) || src.includes(".."))) continue;
            changes[id] = {
                src,
                volume: Math.min(1, Math.max(0, Number(change.volume) || 0)),
            };
        }
        return { base: SOUND_THEMES.some(t => t.id === data.base) ? data.base : DEFAULT_THEME, changes };
    } catch (e) {
        return null;
    }
}

export function saveCustomTheme(custom) {
    try { localStorage.setItem(CUSTOM_KEY, JSON.stringify(custom)); } catch (e) {}
}

function builtinDefs(themeId) {
    const theme = SOUND_THEMES.find(t => t.id === themeId) || SOUND_THEMES.find(t => t.id === DEFAULT_THEME);
    return theme.defs;
}

/** Звуки темы; неизвестная тема - классическая, своя - правки поверх темы-основы */
export function themeDefs(themeId) {
    if (themeId === CUSTOM_THEME) {
        const custom = loadCustomTheme();
        if (!custom) return builtinDefs(DEFAULT_THEME);
        return builtinDefs(custom.base).map(def => custom.changes[def.id] ? { ...def, ...custom.changes[def.id] } : def);
    }
    return builtinDefs(themeId);
}

/** Тема, выбранная на этом устройстве (общая для игры и sound-test.html) */
export function savedTheme() {
    try {
        const id = localStorage.getItem(THEME_KEY);
        if (id === CUSTOM_THEME && loadCustomTheme()) return id;
        return SOUND_THEMES.some(t => t.id === id) ? id : DEFAULT_THEME;
    } catch (e) {
        return DEFAULT_THEME;
    }
}

export function saveTheme(themeId) {
    try { localStorage.setItem(THEME_KEY, themeId); } catch (e) {}
}

// Совместимость: звуки по умолчанию
export const SOUND_DEFS = CLASSIC;
