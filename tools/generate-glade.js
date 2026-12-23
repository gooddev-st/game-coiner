/**
 * Генератор карты Грибного Предела (этап 24): загружаемая комната 60x40 тайлов.
 * Болотистая низина: тёмная мокрая земля, крупные болота и заводи, кочки с травой,
 * гати-тропы через воду, чащи болотных деревьев, красные грибы и лилии.
 * Запуск: node tools/generate-glade.js [файл]
 */
const fs = require('fs');
const path = require('path');

const COLS = 60,
    ROWS = 40,
    TILE = 64,
    TREE_SIZE = 128,
    TREE_FIRSTGID = 1025,
    // Коллизия дерева — только по стволу у основания, крона выше не мешает ходить
    TRUNK_WIDTH = 26,
    TRUNK_HEIGHT = 22,
    // Болотные деревья: тёмные ели, сухие, светлый мох, ивы-пальмы; без ярких оранжевых крон
    SWAMP_TREES = [7, 8, 10, 11, 12, 13, 16, 17, 19, 20, 21, 22, 23, 24, 25, 26, 27, 30, 31],
    // Грибы и камни из andstones.png (2 колонки по 5 рядов, 64x32)
    ANDSTONES_FIRSTGID = 2049,
    MUSHROOM_IDS = [0, 2, 4, 6, 8],
    STONE_IDS = [1, 3, 5, 7, 9];

// Тайлы terrain_atlas (gid = индекс атласа + 1)
// Земля: 116 — бурая мокрая почва; 649-652 — плотная галька для гатей
const EARTH = [116],
    PEBBLE = [649, 650, 651, 652],
    PATH = PEBBLE,
    // Мелкий декор: растения, грибы, камни
    DECOR = [810, 811, 812, 813, 828, 829, 830, 924, 970, 1004, 987],
    // Топкие места: грязевые лужи и ямы (полупрозрачные поверх земли и гатей)
    MUD = [868, 1003],
    // Большой красный гриб (тайл 64x64)
    BIG_MUSHROOM = 1019,
    // Лилия на воде
    LILY = [967, 968, 969];

// Автотайлы-наложения (прозрачные края показывают землю под ними):
// вода от 298, светлая травяная подстилка от 22, тёмная — от 775
const WATER_TILES = {
    outerTL: 362, top: 363, outerTR: 364,
    left: 394, fill: 395, right: 396,
    outerBL: 426, bottom: 427, outerBR: 428,
    innerTL: 332, innerTR: 331, innerBL: 300, innerBR: 299,
    single: 298,
};
const GRASS_LIGHT_TILES = {
    outerTL: 86, top: 87, outerTR: 88,
    left: 118, fill: 119, right: 120,
    outerBL: 150, bottom: 151, outerBR: 152,
    innerTL: 56, innerTR: 55, innerBL: 24, innerBR: 23,
    single: 22,
};
const GRASS_DARK_TILES = {
    outerTL: 839, top: 840, outerTR: 841,
    left: 871, fill: 872, right: 873,
    outerBL: 903, bottom: 904, outerBR: 905,
    innerTL: 809, innerTR: 808, innerBL: 777, innerBR: 776,
    single: 775,
};

const CAMP = {x: 8.5, y: 8.5},
    CAVE = {x: 27.5, y: 7.5},
    GROVE = {x: 31.5, y: 20.5},
    GLOW = {x: 38.5, y: 28.5};

// Стойбища: центр прямоугольника = home. Гоблины — юго-запад, пираты — восток,
// командир пиратов — отдельное логово на юго-востоке.
const lairs = [
    {name: 'goblin1', x: 9, y: 25, w: 8, h: 7, monster: 'gob', maxNum: 2, lair: 'goblin'},
    {name: 'goblin2', x: 20, y: 31, w: 8, h: 6, monster: 'gob', maxNum: 1, lair: 'goblin'},
    {name: 'pirate1', x: 42, y: 10, w: 8, h: 7, monster: 'pirat', maxNum: 2, lair: 'village'},
    {name: 'pirate2', x: 45, y: 20.5, w: 8, h: 7, monster: 'pirat', maxNum: 2, lair: 'village'},
    {
        name: 'pirate_boss', x: 45, y: 31, w: 8, h: 6, monster: 'pirat', maxNum: 1, lair: 'hut',
        level: 6, commander: 'charge', spawnTime: 120,
    },
];

// Декоративные метки: хижины у лагеря и заброшенная деревня грибников в центре
const marks = [
    {kind: 'hut', c: 5, r: 11},
    {kind: 'hut', c: 12, r: 5},
    {kind: 'village', c: 31, r: 20},
    // Грибная роща на островке посреди южного болота
    {kind: 'glowgrove', c: 38, r: 28},
];

// Поляны и островки (координаты тайловые, центр клетки = c + 0.5)
const clearings = [
    {name: 'camp', cx: CAMP.x, cy: CAMP.y, rx: 6.5, ry: 6.0, kind: 'camp', mushrooms: 2},
    {name: 'cave', cx: CAVE.x, cy: CAVE.y, rx: 5.2, ry: 4.2, kind: 'cave', mushrooms: 1},
    {name: 'grove', cx: GROVE.x, cy: GROVE.y, rx: 6.0, ry: 5.0, kind: 'grove', mushrooms: 8},
    {name: 'glowgrove', cx: GLOW.x, cy: GLOW.y, rx: 5.0, ry: 4.2, kind: 'glowgrove', mushrooms: 3},
    ...lairs.map((lair) => ({
        name: lair.name,
        cx: lair.x + lair.w / 2,
        cy: lair.y + lair.h / 2,
        rx: lair === lairs[0] ? 6.8 : lair === lairs[1] ? 6.0
            : lair === lairs[2] ? 7.2 : lair === lairs[3] ? 6.5 : 6.0,
        ry: lair === lairs[0] ? 5.4 : lair === lairs[1] ? 4.2
            : lair === lairs[2] ? 5.5 : lair === lairs[3] ? 4.8 : 4.2,
        kind: lair.name === 'pirate_boss' ? 'boss' : lair.monster,
        mushrooms: lair.name === 'pirate_boss' ? 1 : 3,
    })),
];

// Болотные водоёмы: эллипсы с волнистым краем; всё, что попало на поляны и гати, сушится
const WATER_BODIES = [
    {cx: 16, cy: 14.5, rx: 5.5, ry: 4.5, phase: 0.4},
    {cx: 28, cy: 12.5, rx: 6.2, ry: 3.8, phase: 1.3},
    {cx: 23, cy: 24, rx: 5.0, ry: 4.0, phase: 2.1},
    {cx: 36, cy: 22, rx: 5.2, ry: 4.6, phase: 0.7},
    {cx: 39, cy: 29.5, rx: 6.5, ry: 4.2, phase: 2.8},
    {cx: 54.5, cy: 26, rx: 4.2, ry: 5.5, phase: 1.8},
    {cx: 51, cy: 5.5, rx: 5.5, ry: 3.2, phase: 0.2},
    {cx: 4.5, cy: 22, rx: 3.8, ry: 4.8, phase: 1.1},
    {cx: 18, cy: 36.5, rx: 4.0, ry: 2.4, phase: 2.4},
    {cx: 35, cy: 5.5, rx: 4.8, ry: 3.0, phase: 0.9},
];

const out = process.argv[2] || path.join(__dirname, '../static/maps/glade.json');

let seed = 20261223;

function random() {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
}

function pick(list) {
    return list[Math.floor(random() * list.length)];
}

function shuffle(list) {
    for (let i = list.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
}

function inMap(c, r) {
    return c >= 0 && r >= 0 && c < COLS && r < ROWS;
}

const idx = (c, r) => r * COLS + c;

// Проходимые клетки: поляны, островки и гати. Всё остальное — болотная чаща с деревьями.
const walkable = Array.from({length: ROWS}, () => new Array(COLS).fill(false)),
    pathMask = Array.from({length: ROWS}, () => new Array(COLS).fill(false)),
    clearingKind = Array.from({length: ROWS}, () => new Array(COLS).fill(null)),
    clearingId = Array.from({length: ROWS}, () => new Array(COLS).fill(-1));

function markWalkable(c, r, kind, id) {
    if (!inMap(c, r)) return;
    walkable[r][c] = true;
    if (kind) clearingKind[r][c] = kind;
    if (id != null) clearingId[r][c] = id;
}

function clearEllipse(cx, cy, rx, ry, kind, id) {
    for (let r = Math.floor(cy - ry); r <= Math.ceil(cy + ry); r++) {
        for (let c = Math.floor(cx - rx); c <= Math.ceil(cx + rx); c++) {
            if (!inMap(c, r)) continue;
            const dx = (c + 0.5 - cx) / rx,
                dy = (r + 0.5 - cy) / ry;
            if (dx * dx + dy * dy <= 1) markWalkable(c, r, kind, id);
        }
    }
}

function carvePath(points, width = 2) {
    points = points.map(([c, r]) => [Math.floor(c), Math.floor(r)]);

    // Узкая гать: одна клетка в ширину, шаги только по сторонам (без диагональных разрывов)
    if (width === 1) {
        const paintOne = (c, r) => {
            if (!inMap(c, r)) return;
            walkable[r][c] = true;
            pathMask[r][c] = true;
        };

        for (let i = 0; i < points.length - 1; i++) {
            let [c, r] = points[i];
            const [c1, r1] = points[i + 1],
                sc = Math.sign(c1 - c), sr = Math.sign(r1 - r);

            paintOne(c, r);
            while (c !== c1 || r !== r1) {
                const remainingC = Math.abs(c1 - c),
                    remainingR = Math.abs(r1 - r);
                if (remainingC >= remainingR && remainingC > 0) c += sc;
                else if (remainingR > 0) r += sr;
                else if (remainingC > 0) c += sc;
                paintOne(c, r);
            }
        }
        return;
    }

    const paint = (c, r) => {
        for (let dr = 0; dr < width; dr++) for (let dc = 0; dc < width; dc++) {
            if (!inMap(c + dc, r + dr)) continue;
            walkable[r + dr][c + dc] = true;
            pathMask[r + dr][c + dc] = true;
        }
    };

    for (let i = 0; i < points.length - 1; i++) {
        let [c0, r0] = points[i], [c1, r1] = points[i + 1],
            dc = Math.abs(c1 - c0), dr = Math.abs(r1 - r0),
            sc = c0 < c1 ? 1 : -1, sr = r0 < r1 ? 1 : -1,
            err = dc - dr;

        for (;;) {
            paint(c0, r0);
            if (c0 === c1 && r0 === r1) break;
            const e2 = 2 * err;
            if (e2 > -dr) { err -= dr; c0 += sc; }
            if (e2 < dc) { err += dc; r0 += sr; }
        }
    }
}

// Поляны
clearings.forEach((clearing, i) => {
    clearEllipse(clearing.cx, clearing.cy, clearing.rx, clearing.ry, clearing.kind, i);
});

const centerOf = (lair) => [lair.x + lair.w / 2, lair.y + lair.h / 2],
    [gob1c, gob1r] = centerOf(lairs[0]),
    [gob2c, gob2r] = centerOf(lairs[1]),
    [pir1c, pir1r] = centerOf(lairs[2]),
    [pir2c, pir2r] = centerOf(lairs[3]),
    [bossc, bossr] = centerOf(lairs[4]);

// Гати и тропы: от лагеря к пещере, стойбищам, деревне, Грибной роще и логову командира.
// Северная дорога к пещере и восточные тропы у пиратов шире; через болота и к роще ведут узкие гати.
carvePath([[CAMP.x, CAMP.y], [15, 8], [21, 7], [CAVE.x, CAVE.y]], 2);
carvePath([[CAMP.x, CAMP.y], [7.5, 15], [8.5, 21], [gob1c, gob1r]], 1);
carvePath([[CAMP.x, CAMP.y], [16, 12.5], [23, 15.5], [GROVE.x, GROVE.y]], 1);
carvePath([[CAVE.x, CAVE.y], [34, 8.5], [40, 10], [pir1c, pir1r]], 1);
carvePath([[GROVE.x, GROVE.y], [37, 16], [42, 14], [pir1c, pir1r]], 2);
carvePath([[GROVE.x, GROVE.y], [39, 21], [44, 22.5], [pir2c, pir2r]], 2);
carvePath([[pir1c, pir1r], [50, 18], [pir2c, pir2r]], 1);
carvePath([[gob1c, gob1r], [18, 31], [gob2c, gob2r]], 1);
carvePath([[gob1c, gob1r], [20, 25.5], [26, 22.5], [GROVE.x, GROVE.y]], 1);
carvePath([[pir2c, pir2r], [49, 29], [bossc, bossr]], 1);
carvePath([[gob2c, gob2r], [33, 35.5], [42, 35], [bossc, bossr]], 1);
carvePath([[CAVE.x, CAVE.y], [28, 13], [GROVE.x, GROVE.y]], 1);
// Тропы к Грибной роще на островке: с севера от деревни и с южной гати
carvePath([[GROVE.x, GROVE.y], [35, 24.5], [GLOW.x, GLOW.y]], 1);
carvePath([[GLOW.x, GLOW.y], [38.5, 35]], 1);

// Вода: эллипсы с волнистым краем, кроме проходимых полян и гатей
function isWaterShape(c, r) {
    const x = c + 0.5, y = r + 0.5;

    for (const body of WATER_BODIES) {
        const dx = (x - body.cx) / body.rx,
            dy = (y - body.cy) / body.ry,
            distance = Math.hypot(dx, dy),
            // Плавная рябь берега, детерминированная по координатам
            ripple = 0.16 * Math.sin(x * 0.75 + y * 0.55 + body.phase) +
                0.10 * Math.cos(x * 0.45 - y * 0.85 + body.phase * 1.7);

        if (distance <= 1 + ripple) return true;
    }
    return false;
}

const water = Array.from({length: ROWS}, (_, r) =>
    Array.from({length: COLS}, (_, c) => !walkable[r][c] && isWaterShape(c, r)));

// Чистка воды: убираем одиночные выступы, узкие полоски в одну клетку, диагональные
// «ниточки», шахматные клетки и мелкие лужи-осколки. Автотайл 3x3 иначе рисует синие
// квадраты и рваные берега. Оставляем только воду, входящую хотя бы в один блок 2x2.
const MIN_WATER_CELLS = 12;

function cleanWater() {
    const at = (c, r) => inMap(c, r) && !!water[r][c];

    for (let guard = 0; guard < 80; guard++) {
        let changed = false;

        // 1. Убираем всё тоньше 2 клеток по обеим осям (2x2-отверстие)
        const thin = [];
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                if (!water[r][c]) continue;
                let hasBlock = false;
                for (let dr = -1; dr <= 0 && !hasBlock; dr++) {
                    for (let dc = -1; dc <= 0; dc++) {
                        if (at(c + dc, r + dr) && at(c + dc + 1, r + dr) &&
                            at(c + dc, r + dr + 1) && at(c + dc + 1, r + dr + 1)) {
                            hasBlock = true;
                            break;
                        }
                    }
                }
                if (!hasBlock) thin.push([r, c]);
            }
        }
        if (thin.length) {
            for (const [r, c] of thin) water[r][c] = false;
            changed = true;
            continue;
        }

        // 2. Шахматные клетки (вода со всех сторон, но диагонали — земля)
        const bad = [];
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                if (!water[r][c]) continue;
                const n = at(c, r - 1), e = at(c + 1, r), s = at(c, r + 1), w = at(c - 1, r);
                if (!n || !e || !s || !w) continue;
                const nw = at(c - 1, r - 1), ne = at(c + 1, r - 1), sw = at(c - 1, r + 1), se = at(c + 1, r + 1);
                if ((!nw && !se) || (!ne && !sw)) bad.push([r, c]);
            }
        }
        if (bad.length) {
            for (const [r, c] of bad) water[r][c] = false;
            changed = true;
            continue;
        }

        // 3. Одиночные земляные дырки внутри водоёма заполняем водой (кроме троп)
        const holes = [];
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                if (water[r][c] || walkable[r][c]) continue;
                if (at(c, r - 1) && at(c + 1, r) && at(c, r + 1) && at(c - 1, r)) holes.push([r, c]);
            }
        }
        if (holes.length) {
            for (const [r, c] of holes) water[r][c] = true;
            changed = true;
            continue;
        }

        // 4. Компоненты: мелкие лужи-осколки не оставляем
        const seen = new Set(),
            small = [];
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                if (!water[r][c] || seen.has(r * COLS + c)) continue;
                const queue = [[r, c]],
                    cells = [];
                seen.add(r * COLS + c);
                while (queue.length) {
                    const [y, x] = queue.pop();
                    cells.push([y, x]);
                    for (const [dy, dx] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                        const ny = y + dy, nx = x + dx;
                        if (!inMap(nx, ny) || !water[ny][nx] || seen.has(ny * COLS + nx)) continue;
                        seen.add(ny * COLS + nx);
                        queue.push([ny, nx]);
                    }
                }
                if (cells.length < MIN_WATER_CELLS) small.push(...cells);
            }
        }
        if (small.length) {
            for (const [r, c] of small) water[r][c] = false;
            changed = true;
            continue;
        }

        if (!changed) break;
    }
}

cleanWater();

// Автотайл наложения по 8 соседям: края, внешние и внутренние углы
function overlayTile(mask, c, r, tiles, outside) {
    const at = (cc, rr) => inMap(cc, rr) ? !!mask[rr][cc] : outside,
        n = at(c, r - 1), e = at(c + 1, r), s = at(c, r + 1), w = at(c - 1, r),
        nw = at(c - 1, r - 1), ne = at(c + 1, r - 1), sw = at(c - 1, r + 1), se = at(c + 1, r + 1),
        missing = [!n, !e, !s, !w].filter(Boolean).length;

    if (missing === 4) return tiles.single;
    if (missing === 3) return tiles.fill;
    if (missing === 2) {
        if (!n && !w) return tiles.outerTL;
        if (!n && !e) return tiles.outerTR;
        if (!s && !w) return tiles.outerBL;
        if (!s && !e) return tiles.outerBR;
        return tiles.fill;
    }
    if (missing === 1) {
        if (!n) return tiles.top;
        if (!e) return tiles.right;
        if (!s) return tiles.bottom;
        return tiles.left;
    }
    if (!ne) return tiles.innerTR;
    if (!se) return tiles.innerBR;
    if (!sw) return tiles.innerBL;
    if (!nw) return tiles.innerTL;
    return tiles.fill;
}

// Вода: блок от 298; замкнутые водоёмы, за границей карты воды нет
const waterData = new Array(COLS * ROWS).fill(0);
for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
        if (water[r][c]) waterData[idx(c, r)] = overlayTile(water, c, r, WATER_TILES, false);
    }
}

// Земля: мокрая бурая почва, галька только на гатях
const baseTiles = new Array(COLS * ROWS),
    decor = new Array(COLS * ROWS).fill(0);

for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
        baseTiles[idx(c, r)] = pathMask[r][c] ? pick(PATH) : pick(EARTH);
    }
}

// Травяная подстилка: тёмный мох в чаще, светлые кочки на полянах
// Тёмную подстилку строим по фактически поставленным деревьям (после расстановки)
const darkGrass = Array.from({length: ROWS}, () => new Array(COLS).fill(false)),
    lightGrass = Array.from({length: ROWS}, () => new Array(COLS).fill(false));

clearings.forEach((clearing) => {
    const rx = clearing.rx * 0.72,
        ry = clearing.ry * 0.72;
    for (let r = Math.floor(clearing.cy - ry - 1); r <= Math.ceil(clearing.cy + ry + 1); r++) {
        for (let c = Math.floor(clearing.cx - rx - 1); c <= Math.ceil(clearing.cx + rx + 1); c++) {
            if (!inMap(c, r) || !walkable[r][c] || pathMask[r][c] || water[r][c]) continue;
            const dx = (c + 0.5 - clearing.cx) / rx,
                dy = (r + 0.5 - clearing.cy) / ry;
            if (dx * dx + dy * dy <= 1) lightGrass[r][c] = true;
        }
    }
});

// Маски травы чистим как воду: каждая клетка должна входить в блок 2x2. Иначе клетки-«хвосты»
// и полоски в одну клетку получают сплошной тайл-заливку и выглядят ровными зелёными квадратами.
function cleanOverlayMask(mask, outside) {
    const at = (c, r) => inMap(c, r) ? !!mask[r][c] : outside;

    for (let guard = 0; guard < 60; guard++) {
        const remove = [];
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                if (!mask[r][c]) continue;
                let hasBlock = false;
                for (let dr = -1; dr <= 0 && !hasBlock; dr++) {
                    for (let dc = -1; dc <= 0; dc++) {
                        if (at(c + dc, r + dr) && at(c + dc + 1, r + dr) &&
                            at(c + dc, r + dr + 1) && at(c + dc + 1, r + dr + 1)) {
                            hasBlock = true;
                            break;
                        }
                    }
                }
                if (!hasBlock) remove.push([r, c]);
            }
        }
        if (!remove.length) break;
        for (const [r, c] of remove) mask[r][c] = false;
    }
}

cleanOverlayMask(lightGrass, false);


// Декор: большие красные грибы на полянах, лилии на воде, мелкая трава/грибы/камни на земле
for (let i = 0; i < clearings.length; i++) {
    const clearing = clearings[i],
        cells = [];
    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            if (clearingId[r][c] !== i || !walkable[r][c] || pathMask[r][c] || water[r][c]) continue;
            const guard = clearing.name === 'camp' ? 2.5 : clearing.name === 'cave' ? 2.6 : 1.6;
            if (Math.hypot(c + 0.5 - clearing.cx, r + 0.5 - clearing.cy) < guard) continue;
            cells.push([c, r]);
        }
    }
    shuffle(cells);
    const count = Math.min(clearing.mushrooms, cells.length);
    for (let k = 0; k < count; k++) {
        const [c, r] = cells[k];
        decor[idx(c, r)] = BIG_MUSHROOM;
    }
}

const nearWater = (r, c, range = 2) => {
    for (let dr = -range; dr <= range; dr++) for (let dc = -range; dc <= range; dc++) {
        if (inMap(c + dc, r + dr) && water[r + dr][c + dc]) return true;
    }
    return false;
};

for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
        const i = idx(c, r);
        if (water[r][c]) {
            if (random() < 0.10) decor[i] = pick(LILY);
        }
        else if (walkable[r][c] && pathMask[r][c]) {
            // Разбитые и подтопленные грязевые участки на гатях
            if (!decor[i] && random() < 0.055) decor[i] = pick(MUD);
        }
        else if (walkable[r][c] && !decor[i]) {
            if (random() < 0.05) decor[i] = pick(DECOR);
            if (!decor[i] && random() < (nearWater(r, c) ? 0.11 : 0.025)) decor[i] = pick(MUD);
        }
    }
}

// Грибы и камни-объекты (andstones): не перекрывают тропы, лежат на земле и полянах
const mashroomObjects = [];
{
    const cells = [];
    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            if (!walkable[r][c] || water[r][c] || pathMask[r][c]) continue;
            if (Math.hypot(c + 0.5 - CAMP.x, r + 0.5 - CAMP.y) < 2.2) continue;
            cells.push([c, r]);
        }
    }
    shuffle(cells);
    const count = Math.min(48, cells.length);
    for (let k = 0; k < count; k++) {
        const [c, r] = cells[k],
            mushroom = random() < 0.55,
            ids = mushroom ? MUSHROOM_IDS : STONE_IDS,
            gid = ANDSTONES_FIRSTGID + pick(ids);

        mashroomObjects.push({
            gid, height: 32, id: 0, name: '', rotation: 0, type: '', visible: true, width: 64,
            x: Math.round((c + 0.5) * TILE - 32 + (random() - 0.5) * 16),
            y: Math.round((r + 0.5) * TILE + 20 + (random() - 0.5) * 12),
        });
    }
}

// Преграды: клетки воды
function mergeMask(mask) {
    const used = Array.from({length: ROWS}, () => new Array(COLS).fill(false)),
        rects = [];

    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            if (!mask[r][c] || used[r][c]) continue;

            let w = 0;
            while (c + w < COLS && mask[r][c + w] && !used[r][c + w]) w++;

            let h = 1;
            grow:
            while (r + h < ROWS) {
                for (let dx = 0; dx < w; dx++) {
                    if (!mask[r + h][c + dx] || used[r + h][c + dx]) break grow;
                }
                h++;
            }

            for (let dr = 0; dr < h; dr++) for (let dx = 0; dx < w; dx++) used[r + dr][c + dx] = true;
            rects.push({x: c * TILE, y: r * TILE, w: w * TILE, h: h * TILE});
        }
    }
    return rects;
}

const barriers = mergeMask(water);

// Деревья в чаще: у кромки воды/полян плотнее, в глубине — почти сплошь.
// Вход в пещеру и центр деревни с большими грибами не загораживаем кронами.
const trees = [],
    protectedRects = [
        // Лагерь: круг, врата, костёр, хижины
        {left: (CAMP.x - 6.5) * TILE, top: (CAMP.y - 6.0) * TILE, right: (CAMP.x + 6.5) * TILE, bottom: (CAMP.y + 6.0) * TILE},
        // Пещера: груда камней и подход спереди
        {left: (CAVE.x - 3.2) * TILE, top: (CAVE.y - 3.4) * TILE, right: (CAVE.x + 3.2) * TILE, bottom: (CAVE.y + 2.4) * TILE},
        // Деревня грибников: хижины и большие грибы
        {left: (GROVE.x - 5.8) * TILE, top: (GROVE.y - 4.8) * TILE, right: (GROVE.x + 5.8) * TILE, bottom: (GROVE.y + 4.8) * TILE},
    ];

function treeOverlapsProtected(x, y) {
    const top = y - TREE_SIZE,
        bottom = y,
        left = x,
        right = x + TREE_SIZE;

    return protectedRects.some((rect) => left < rect.right && right > rect.left && top < rect.bottom && bottom > rect.top);
}

function treeAt(c, r, force) {
    const cx = (c + 0.5) * TILE + (random() - 0.5) * 16,
        cy = (r + 0.5) * TILE + (random() - 0.5) * 14,
        x = Math.round(cx - TREE_SIZE / 2),
        y = Math.round(cy - 100 + TREE_SIZE);

    if (!force && treeOverlapsProtected(x, y)) return false;

    trees.push({
        gid: TREE_FIRSTGID + SWAMP_TREES[Math.floor(random() * SWAMP_TREES.length)],
        x,
        y,
        c,
        r,
    });
    return true;
}

const nearWalkable = (c, r) => {
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        if (inMap(c + dc, r + dr) && walkable[r + dr][c + dc]) return true;
    }
    return false;
};

for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
        if (walkable[r][c] || water[r][c]) continue;
        treeAt(c, r);
    }
}

// Тёмный мох только под фактически поставленными деревьями: в углах защитных зон без крон
// не остаётся ровных тёмно-зелёных квадратов на земле.
for (const tree of trees) darkGrass[tree.r][tree.c] = true;
cleanOverlayMask(darkGrass, true);

const grassData = new Array(COLS * ROWS).fill(0);
for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
        if (lightGrass[r][c]) grassData[idx(c, r)] = overlayTile(lightGrass, c, r, GRASS_LIGHT_TILES, false);
        else if (darkGrass[r][c]) grassData[idx(c, r)] = overlayTile(darkGrass, c, r, GRASS_DARK_TILES, true);
    }
}

// Коллизия леса: небольшие прямоугольники по стволам
for (const tree of trees) {
    const half = TRUNK_WIDTH / 2,
        cx = Math.max(tree.c * TILE + half + 4, Math.min((tree.c + 1) * TILE - half - 4, tree.x + TREE_SIZE / 2)),
        base = Math.max(tree.r * TILE + TRUNK_HEIGHT + 4, Math.min((tree.r + 1) * TILE - 2, tree.y));

    barriers.push({
        x: Math.round(cx - half),
        y: Math.round(base - TRUNK_HEIGHT),
        w: TRUNK_WIDTH,
        h: TRUNK_HEIGHT,
    });
}

// Проверка: все стойбища, метки и важные точки достижимы от лагеря по проходимым клеткам
function reachable(fromC, fromR) {
    const seen = Array.from({length: ROWS}, () => new Array(COLS).fill(false)),
        queue = [[fromC, fromR]];
    if (!inMap(fromC, fromR) || !walkable[fromR][fromC]) throw new Error('Старт недостижим: ' + fromC + ',' + fromR);
    seen[fromR][fromC] = true;

    while (queue.length) {
        const [c, r] = queue.shift();
        [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dc, dr]) => {
            const nc = c + dc, nr = r + dr;
            if (!inMap(nc, nr) || seen[nr][nc] || !walkable[nr][nc]) return;
            seen[nr][nc] = true;
            queue.push([nc, nr]);
        });
    }
    return seen;
}

const seen = reachable(Math.floor(CAMP.x), Math.floor(CAMP.y));
function reachCheck(name, c, r) {
    if (!seen[Math.floor(r)]?.[Math.floor(c)]) throw new Error('Не достижимо от лагеря: ' + name + ' (' + c + ',' + r + ')');
}

lairs.forEach((lair) => {
    const [c, r] = centerOf(lair);
    reachCheck(lair.name, c, r);
});
marks.forEach((mark) => reachCheck(mark.kind, mark.c, mark.r));
reachCheck('пещера', CAVE.x, CAVE.y + 1);
reachCheck('деревня грибников', GROVE.x, GROVE.y);
reachCheck('южная гать', 33, 35.5);

// Объекты Tiled
let nextId = 1;
const barierObjects = barriers.map((b) => ({
    height: b.h, id: nextId++, name: '', rotation: 0, type: '', visible: true,
    width: b.w, x: b.x, y: b.y,
}));

const treeLayerObjects = trees.map((tree) => ({
    gid: tree.gid, height: TREE_SIZE, id: nextId++, name: '', rotation: 0, type: '', visible: true,
    width: TREE_SIZE, x: tree.x, y: tree.y,
}));

const mashroomLayerObjects = mashroomObjects.map((object) => Object.assign({}, object, {id: nextId++}));

const populationObjects = lairs.map((lair) => ({
    height: lair.h * TILE, id: nextId++, name: lair.name,
    properties: {
        lair: lair.lair,
        maxNum: lair.maxNum,
        monster: lair.monster,
        spawnTime: lair.spawnTime || 30,
        ...(lair.level && {level: lair.level}),
        ...(lair.commander && {commander: lair.commander}),
    },
    propertytypes: {lair: 'string', maxNum: 'int', monster: 'string', spawnTime: 'float', level: 'int', commander: 'string'},
    rotation: 0, type: 'population', visible: true,
    width: lair.w * TILE, x: lair.x * TILE, y: lair.y * TILE,
}));

const lairObjects = marks.map((mark) => ({
    height: 0, id: nextId++, name: mark.kind,
    properties: {kind: mark.kind},
    propertytypes: {kind: 'string'},
    rotation: 0, type: 'lair', visible: true,
    width: 0, x: (mark.c + 0.5) * TILE, y: (mark.r + 0.5) * TILE,
}));

const markerObjects = [{
    height: 50, id: nextId++, name: 'cave', type: 'cave', rotation: 0, visible: true, width: 70,
    properties: {},
    x: CAVE.x * TILE - 35, y: CAVE.y * TILE,
}];

const tileLayer = (name, data) => ({
    data, height: ROWS, name, opacity: 1, type: 'tilelayer', visible: true, width: COLS, x: 0, y: 0,
});
const objectLayer = (name, objects) => ({
    draworder: 'topdown', name, objects, opacity: 1, type: 'objectgroup', visible: true, x: 0, y: 0,
});

const map = {
    height: ROWS, width: COLS, infinite: false,
    layers: [
        tileLayer('baseTiles', baseTiles),
        tileLayer('decor', decor),
        tileLayer('water', waterData),
        tileLayer('grass', grassData),
        objectLayer('bariers', barierObjects),
        objectLayer('cartoons', treeLayerObjects),
        objectLayer('mashrooms', mashroomLayerObjects),
        objectLayer('populations', populationObjects),
        objectLayer('lairs', lairObjects),
        objectLayer('markers', markerObjects),
    ],
    nextobjectid: nextId,
    orientation: 'orthogonal', renderorder: 'left-up', tiledversion: '1.1.4',
    tileheight: TILE, tilewidth: TILE,
    tilesets: [{
        columns: 32, firstgid: 1, image: 'terrain_atlas.png', imageheight: 2048, imagewidth: 2048,
        margin: 0, name: 'terrain_atlas', spacing: 0, tilecount: 1024, tileheight: TILE, tilewidth: TILE,
    }, {
        columns: 0, firstgid: TREE_FIRSTGID, grid: {height: 1, orientation: 'orthogonal', width: 1},
        margin: 0, name: 'trees', spacing: 0, tilecount: 32, tileheight: TREE_SIZE, tilewidth: TREE_SIZE,
        tiles: Object.fromEntries(Array.from({length: 32}, (_, i) => [i, {
            image: `tree_${String(i).padStart(2, '0')}.png`, imageheight: TREE_SIZE, imagewidth: TREE_SIZE,
        }])),
    }, {
        columns: 2, firstgid: ANDSTONES_FIRSTGID, image: 'andstones.png', imageheight: 164, imagewidth: 129,
        margin: 0, name: 'andstones', spacing: 0, tilecount: 10, tileheight: 32, tilewidth: 64,
    }],
    type: 'map', version: 1,
};

fs.writeFileSync(out, JSON.stringify(map));
console.log(`Карта ${out}: ${COLS}x${ROWS}, преград ${barierObjects.length}, деревьев ${treeLayerObjects.length}, грибов-объектов ${mashroomLayerObjects.length}, стойбищ ${populationObjects.length}, меток ${lairObjects.length}, воды ${waterData.filter(Boolean).length}, травы ${grassData.filter(Boolean).length}, грибов-тайлов ${decor.filter((gid) => gid === BIG_MUSHROOM).length}, лилий ${decor.filter((gid) => LILY.includes(gid)).length}, грязи ${decor.filter((gid) => MUD.includes(gid)).length}`);
