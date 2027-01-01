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
 *   restart   — новый запуск гасит звучащую копию и начинает звук заново (для повторяющихся длинных звуков)
 *   refDistance / maxDistance — для затухания по расстоянию
 *
 * Звуковые темы: у каждой темы тот же набор id, меняются только файлы и громкость.
 * Классическая - звуки, с которыми игра жила до тем; остальные темы - правки поверх неё.
 */
const COIN = { max: 4, cooldown: 50, randomRate: 0.05 };

// Кто каким оружием бьёт - serversrc/server_engine/weapons.js и npcs/*.js
const CLASSIC = [
    { id: "level_up", src: "sound/cash.mp3", volume: 0.4, group: "Общее" },
    { id: "boss_spawn", src: "sound/candidates/ogre1.wav", volume: 0.6, group: "Босс" },
    { id: "boss_defeat", src: "sound/candidates/jingle-achievement.mp3", volume: 0.5, group: "Босс" },

    { id: "cave_gate", src: "sound/hit/metalLatch.ogg", volume: 0.5, group: "Пещера" },
    { id: "cave_win", src: "sound/candidates/jingle-achievement.mp3", volume: 0.5, group: "Пещера" },

    { id: "npc_eat_coin", src: "sound/coin/coin3.mp3", volume: 0.1, group: "Монеты", max: 3, cooldown: 100, randomRate: 0.05 },
    { id: "eat_coin_gold", src: "sound/coin/coin.mp3", volume: 0.2, group: "Монеты", ...COIN },
    { id: "eat_coin_silver", src: "sound/coin/eat2.mp3", volume: 0.2, group: "Монеты", ...COIN },
    { id: "eat_coin_copper", src: "sound/coin/eat1.mp3", volume: 0.4, group: "Монеты", ...COIN },
    { id: "eat_coin0", src: "sound/coin/coin4.mp3", volume: 0.4, group: "Монеты", ...COIN },
    { id: "eat_coin1", src: "sound/coin/coin5.mp3", volume: 0.4, group: "Монеты", ...COIN },
    { id: "eat_coin2", src: "sound/coin/coin6.mp3", volume: 0.4, group: "Монеты", ...COIN },
    { id: "eat_coin3", src: "sound/coin/coin7.mp3", volume: 0.4, group: "Монеты", ...COIN },
    { id: "eat_coin4", src: "sound/coin/coin8.mp3", volume: 0.4, group: "Монеты", ...COIN },

    { id: "teleport", src: "sound/teleport/flaunch.mp3", volume: 0.1, group: "Телепорт" },
    { id: "push-effect", src: "sound/hit/dropLeather.mp3", volume: 0.4, group: "Умения" },
    { id: "freeze-effect", src: "sound/hit/frost.mp3", volume: 0.4, group: "Умения" },
    { id: "holera-effect", src: "sound/hit/holera.mp3", volume: 0.4, group: "Умения" },
    { id: "wolf-howl", src: "sound/hit/howl.mp3", volume: 0.4, group: "Умения" },
    { id: "shield-effect", src: "sound/shield.mp3", volume: 0.4, group: "Умения" },
    // Лечение тикает каждые ~0,5 с, а звук длиннее: каждый тик начинает его заново, без наслоения копий
    { id: "heal-up", src: "sound/hit/insect.mp3", volume: 1.0, group: "Умения", restart: true },

    { id: "weapon-claws1", src: "sound/hit/claws1.mp3", volume: 0.4, group: "Когти: Гоблин" },
    { id: "weapon-claws2", src: "sound/hit/claws2.mp3", volume: 0.4, group: "Когти: Гоблин" },
    { id: "weapon-claws3", src: "sound/hit/claws3.mp3", volume: 0.4, group: "Когти: Гоблин" },

    { id: "weapon-chewing1", src: "sound/hit/bite-small.mp3", volume: 0.4, group: "Укус: Кроко, Коил" },
    { id: "weapon-chewing2", src: "sound/hit/bite-small2.mp3", volume: 0.4, group: "Укус: Кроко, Коил" },
    { id: "weapon-chewing3", src: "sound/hit/bite-small3.mp3", volume: 0.4, group: "Укус: Кроко, Коил" },

    { id: "weapon-beetle1", src: "sound/hit/sword1.mp3", volume: 0.4, group: "Жук" },
    { id: "weapon-beetle2", src: "sound/hit/sword2.mp3", volume: 0.4, group: "Жук" },
    { id: "weapon-beetle3", src: "sound/hit/sword3.mp3", volume: 0.4, group: "Жук" },

    { id: "weapon-paw1", src: "sound/hit/mnstr6.mp3", volume: 0.4, group: "Лапы: Мертвец" },
    { id: "weapon-paw2", src: "sound/hit/mnstr10.mp3", volume: 0.4, group: "Лапы: Мертвец" },
    { id: "weapon-paw3", src: "sound/hit/mnstr12.mp3", volume: 0.4, group: "Лапы: Мертвец" },
    { id: "weapon-paw4", src: "sound/hit/mnstr15.mp3", volume: 0.4, group: "Лапы: Мертвец" },

    { id: "weapon-spell1", src: "sound/hit/mnstr6.mp3", volume: 0.4, group: "Магия: моб Маг" },
    { id: "weapon-spell2", src: "sound/hit/mnstr10.mp3", volume: 0.4, group: "Магия: моб Маг" },
    { id: "weapon-spell3", src: "sound/hit/mnstr12.mp3", volume: 0.4, group: "Магия: моб Маг" },
    { id: "weapon-spell4", src: "sound/hit/mnstr15.mp3", volume: 0.4, group: "Магия: моб Маг" },

    { id: "weapon-slime1", src: "sound/hit/slime1.mp3", volume: 0.4, group: "Скелет" },
    { id: "weapon-slime2", src: "sound/hit/slime2.mp3", volume: 0.4, group: "Скелет" },
    { id: "weapon-slime3", src: "sound/hit/slime3.mp3", volume: 0.4, group: "Скелет" },
    { id: "weapon-slime4", src: "sound/hit/slime4.mp3", volume: 0.4, group: "Скелет" },

    { id: "weapon-bolt1", src: "sound/hit/slime1.mp3", volume: 0.4, group: "Магия: герой Маг" },
    { id: "weapon-bolt2", src: "sound/hit/slime2.mp3", volume: 0.4, group: "Магия: герой Маг" },
    { id: "weapon-bolt3", src: "sound/hit/slime3.mp3", volume: 0.4, group: "Магия: герой Маг" },
    { id: "weapon-bolt4", src: "sound/hit/slime4.mp3", volume: 0.4, group: "Магия: герой Маг" },

    { id: "weapon-sword1", src: "sound/hit/sword1.mp3", volume: 0.4, group: "Мечи: Воин, Эльф, Орк, Пират, Тёмный" },
    { id: "weapon-sword2", src: "sound/hit/sword2.mp3", volume: 0.4, group: "Мечи: Воин, Эльф, Орк, Пират, Тёмный" },
    { id: "weapon-sword3", src: "sound/hit/sword3.mp3", volume: 0.4, group: "Мечи: Воин, Эльф, Орк, Пират, Тёмный" },

    { id: "weapon-bow1", src: "sound/hit/pistol.mp3", volume: 0.4, group: "Выстрел: герой Стрелок" },
    { id: "weapon-bow2", src: "sound/hit/pistol.mp3", volume: 0.4, group: "Выстрел: герой Стрелок" },
    { id: "weapon-bow3", src: "sound/hit/pistol.mp3", volume: 0.4, group: "Выстрел: герой Стрелок" },

    { id: "weapon-pistol1", src: "sound/hit/pistol.mp3", volume: 0.4, group: "Выстрел: моб Стрелок" },

    { id: "weapon-prof1", src: "sound/hit/pistol.mp3", volume: 0.4, group: "Выстрел: Профессор" },
    { id: "weapon-prof2", src: "sound/hit/pistol.mp3", volume: 0.4, group: "Выстрел: Профессор" },
    { id: "weapon-prof3", src: "sound/hit/pistol.mp3", volume: 0.4, group: "Выстрел: Профессор" },

    { id: "weapon-doc1", src: "sound/hit/shotgun.mp3", volume: 0.4, group: "Выстрел: Доктор" },
    { id: "weapon-doc2", src: "sound/hit/shotgun.mp3", volume: 0.4, group: "Выстрел: Доктор" },
    { id: "weapon-doc3", src: "sound/hit/shotgun.mp3", volume: 0.4, group: "Выстрел: Доктор" },

    // В классической теме смерть героя беззвучна
    { id: "hero_death", src: null, group: "Смерть героя" },
];

// Новая тема: что звучит иначе, чем в классической. Собрана в редакторе на sound-test.html.
// Файлы - static/sound/fantasy, громкость выровнена при конвертации
const F = "sound/fantasy/";
const FANTASY = {
    "level_up": { src: F + "level-up.mp3" },

    // Монеты тише
    "eat_coin_gold": { volume: 0.1 },
    "eat_coin_silver": { volume: 0.1 },
    "eat_coin_copper": { volume: 0.1 },
    "eat_coin0": { volume: 0.1 },
    "eat_coin1": { volume: 0.1 },
    "eat_coin2": { volume: 0.1 },
    "eat_coin3": { volume: 0.25 },
    "eat_coin4": { volume: 0.1 },

    // Маги бьют молнией
    "weapon-bolt1": { src: F + "lightning-explode4.mp3" },
    "weapon-bolt2": { src: F + "lightning-explode2.mp3" },
    "weapon-bolt3": { src: F + "lightning-explode4.mp3" },
    "weapon-bolt4": { src: F + "lightning-explode2.mp3" },

    // Стрелки - лук
    "weapon-bow1": { src: F + "bow1.mp3" },
    "weapon-bow2": { src: F + "bow3.mp3" },
    "weapon-bow3": { src: F + "bow2.mp3" },
    "weapon-pistol1": { src: F + "bow2.mp3" },

    // Профессор и Доктор - рогатки
    "weapon-prof1": { src: F + "sling1.mp3" },
    "weapon-prof2": { src: F + "sling3.mp3" },
    "weapon-prof3": { src: F + "sling4.mp3" },
    "weapon-doc1": { src: F + "sling1.mp3" },
    "weapon-doc2": { src: F + "sling2.mp3" },
    "weapon-doc3": { src: F + "sling5.mp3" },

    "hero_death": { src: F + "death.mp3" },
};

function withChanges(base, changes) {
    return base.map(def => changes[def.id] ? { ...def, volume: 0.4, ...changes[def.id] } : def);
}

export const SOUND_THEMES = [
    { id: "classic", title: "Классическая", defs: CLASSIC },
    { id: "fantasy", title: "Новая", defs: withChanges(CLASSIC, FANTASY) },
];

export const DEFAULT_THEME = "fantasy",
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

/** Звуки темы; неизвестная тема - тема по умолчанию, своя - правки поверх темы-основы */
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


// --- Звуки окружения комнат (этап 10г) ---
// Файлы - static/sound/env (процедурный синтез, tools/sounds/gen-env.js).
const E = "sound/env/";
export const ENV_DEFS = [
    { id: "env-wind", src: E + "wind.wav", volume: 0.55, loop: true },
    { id: "env-stream", src: E + "stream.wav", volume: 0.5, loop: true },
    { id: "env-waves", src: E + "waves.wav", volume: 0.6, loop: true },
    { id: "env-fireplace", src: E + "fireplace.wav", volume: 0.55, loop: true },
    { id: "env-cave", src: E + "cave.wav", volume: 0.55, loop: true },
    { id: "env-fountain", src: E + "fountain.wav", volume: 0.5, loop: true },

    { id: "env-bird1", src: E + "bird1.wav", volume: 0.4 },
    { id: "env-bird2", src: E + "bird2.wav", volume: 0.4 },
    { id: "env-bird3", src: E + "bird3.wav", volume: 0.4 },
    { id: "env-bird4", src: E + "bird4.wav", volume: 0.4 },
    { id: "env-horse", src: E + "horse.wav", volume: 0.3 },
    { id: "env-raven", src: E + "raven.wav", volume: 0.35 },
    { id: "env-seagull1", src: E + "seagull1.wav", volume: 0.35 },
    { id: "env-seagull2", src: E + "seagull2.wav", volume: 0.35 },
    { id: "env-cricket1", src: E + "cricket1.wav", volume: 0.28 },
    { id: "env-cricket2", src: E + "cricket2.wav", volume: 0.28 },
    { id: "env-bubbles", src: E + "bubbles.wav", volume: 0.4 },
    { id: "env-crackle", src: E + "crackle.wav", volume: 0.45 },
    { id: "env-drip", src: E + "drip.wav", volume: 0.4 },
    { id: "env-growl", src: E + "growl.wav", volume: 0.35 },
    { id: "env-smith1", src: E + "smith1.wav", volume: 0.55 },
    { id: "env-smith2", src: E + "smith2.wav", volume: 0.55 },
];

export const ENV_BY_ID = Object.fromEntries(ENV_DEFS.map((d) => [d.id, d]));

// План звуков комнаты:
// background - тихая петля; random - случайный звук раз в 4-15 с (громкость и высота случайны);
// objects - звуки от мест: loop (костер, громкость по расстоянию) или oneshot (кузница, стук раз в интервал)
const CAMPFIRE = { type: "campfire", id: "env-fireplace", kind: "loop", volume: 0.8, refDistance: 180, maxDistance: 700 };
const SMITH = { type: "smith", ids: ["env-smith1", "env-smith2"], kind: "oneshot", every: [1.4, 3.2], volume: 0.75, refDistance: 260, maxDistance: 850 };

export const ROOM_AMBIENCE = {
    start: {
        background: { id: "env-wind", volume: 0.6 },
        random: [{ id: "env-bird1" }, { id: "env-bird2" }, { id: "env-bird3" }, { id: "env-bird4" }, { id: "env-horse" }],
        objects: [CAMPFIRE, SMITH],
    },
    forest: {
        background: { id: "env-stream", volume: 0.65 },
        random: [{ id: "env-bird1" }, { id: "env-bird2" }, { id: "env-bird3" }, { id: "env-bird4" }, { id: "env-raven" }],
        objects: [CAMPFIRE],
    },
    glade: {
        background: { id: "env-wind", volume: 0.5 },
        random: [{ id: "env-cricket1" }, { id: "env-cricket2" }, { id: "env-bird1" }, { id: "env-bird2" }, { id: "env-bird3" }, { id: "env-bird4" }],
        objects: [],
    },
    sea: {
        background: { id: "env-waves", volume: 0.75 },
        random: [{ id: "env-seagull1" }, { id: "env-seagull2" }],
        objects: [],
    },
    hell: {
        background: { id: "env-fireplace", volume: 0.7, rate: 0.72 },
        random: [{ id: "env-crackle" }, { id: "env-bubbles" }],
        objects: [],
    },
    tartar: {
        background: { id: "env-cave", volume: 0.7 },
        random: [{ id: "env-drip" }, { id: "env-growl" }],
        objects: [],
    },
    labirint: {
        background: { id: "env-cave", volume: 0.65 },
        random: [{ id: "env-drip" }, { id: "env-growl" }],
        objects: [],
    },
    maze: {
        background: { id: "env-cave", volume: 0.65 },
        random: [{ id: "env-drip" }, { id: "env-growl" }],
        objects: [],
    },
    dungeon: {
        background: { id: "env-cave", volume: 0.65 },
        random: [{ id: "env-drip" }, { id: "env-growl" }],
        objects: [],
    },
    paradise: {
        background: { id: "env-fountain", volume: 0.65 },
        random: [{ id: "env-bird1" }, { id: "env-bird2" }, { id: "env-bird3" }, { id: "env-bird4" }],
        objects: [],
    },
    desert: {
        background: { id: "env-wind", volume: 0.6 },
        random: [{ id: "env-raven" }],
        objects: [],
    },
    pandora: {
        background: { id: "env-wind", volume: 0.5 },
        random: [{ id: "env-raven" }, { id: "env-drip" }],
        objects: [],
    },
    finish: {
        background: { id: "env-wind", volume: 0.4 },
        random: [{ id: "env-bird1" }, { id: "env-bird2" }],
        objects: [],
    },
};

// Правки окружения из редактора на sound-test.html: { комната: { background: {id, volume}, random: [{id, volume}] } }
export const AMBIENCE_KEY = "sound-ambience";

function cleanAmbienceEntry(entry) {
    if (!entry || typeof entry !== "object" || !ENV_BY_ID[entry.id]) return null;
    const out = { id: entry.id };
    if (entry.volume != null) out.volume = Math.min(2, Math.max(0, Number(entry.volume) || 0));
    return out;
}

export function loadAmbienceChanges() {
    try {
        const data = JSON.parse(localStorage.getItem(AMBIENCE_KEY) || "{}");
        if (!data || typeof data !== "object") return {};
        const out = {};
        for (const room of Object.keys(ROOM_AMBIENCE)) {
            const ch = data[room];
            if (!ch || typeof ch !== "object") continue;
            const clean = {};
            if (ch.background) {
                const bg = cleanAmbienceEntry(ch.background);
                if (bg) clean.background = bg;
            }
            if (Array.isArray(ch.random)) {
                clean.random = ch.random.map(cleanAmbienceEntry).filter(Boolean);
            }
            if (Object.keys(clean).length) out[room] = clean;
        }
        return out;
    } catch (e) {
        return {};
    }
}

export function saveAmbienceChanges(changes) {
    try { localStorage.setItem(AMBIENCE_KEY, JSON.stringify(changes || {})); } catch (e) {}
}

export function roomAmbience(roomId) {
    const base = ROOM_AMBIENCE[roomId] || ROOM_AMBIENCE.start,
        ch = loadAmbienceChanges()[roomId];
    if (!ch) return base;
    return {
        background: ch.background || base.background,
        random: ch.random || base.random,
        objects: base.objects,
    };
}
