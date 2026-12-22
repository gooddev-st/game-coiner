/**
 * Генератор карты Леса (этап 24): загружаемая комната 60x40 тайлов с лагерем, рекой, стойбищами и будущей зоной за квестом.
 * Запуск: node tools/generate-forest.js [файл]
 * Тайлы: static/i/tilesets/terrain_atlas.png и деревья tree_XX.png (как у maze/glade).
 */
const fs = require('fs');
const path = require('path');

const COLS = 60,
    ROWS = 40,
    TILE = 64,
    TREE_SIZE = 128,
    TREE_FIRSTGID = 1025,
    TREE_IMAGES = [0, 1, 2, 3, 8, 10, 11, 16, 17, 18, 23, 26],
    TREE_STEP = 72;

// Тайлы terrain_atlas (gid = индекс + 1)
const GRASS = [769, 770, 771, 772, 773, 770, 770],
    DIRT = [680, 681, 682, 683, 684, 682, 682],
    FLOOR_DECOR = [828, 829, 830, 924, 987, 1019],
    WATER_GROUP = [
        [362, 363, 364],
        [394, 395, 396],
        [426, 427, 428],
    ];

const CAMP = {x: 8, y: 8},
    // Мосты через реку: ряды, где вода и барьер выключаются
    BRIDGES = [12, 13, 14, 27, 28, 29],
    // Будущая зона «Старое кладбище»: стены по периметру, проход в левой стене
    ZONE = {left: 35, top: 4, right: 57, bottom: 23, gap: [13, 15]},
    // Внутренняя перегородка зоны с проходом посередине
    ZONE_WALL = {x: 45, parts: [[5, 9], [18, 22]]};

const out = process.argv[2] || path.join(__dirname, '../static/maps/forest.json');

let seed = 20261222;

function random() {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
}

function pick(list) {
    return list[Math.floor(random() * list.length)];
}

function inMap(c, r) {
    return c >= 0 && r >= 0 && c < COLS && r < ROWS;
}

function isBridge(r) {
    return BRIDGES.includes(r);
}

// Русло реки: извилистая полоса шириной 2-3 тайла примерно по центру карты
function riverCols(r) {
    const center = 29 + Math.round(Math.sin((r + 1) * 0.42) * 0.9),
        width = r % 7 === 0 ? 3 : 2,
        from = center - Math.floor((width - 1) / 2);

    return Array.from({length: width}, (_, i) => from + i);
}

const water = Array.from({length: ROWS}, () => new Array(COLS).fill(false));
for (let r = 0; r < ROWS; r++) {
    if (isBridge(r)) continue;
    riverCols(r).forEach((c) => { if (inMap(c, r)) water[r][c] = true; });
}

const grass = new Array(COLS * ROWS),
    dirt = new Array(COLS * ROWS).fill(false);

for (let i = 0; i < COLS * ROWS; i++) grass[i] = pick(GRASS);

function isDirt(c, r) {
    return inMap(c, r) && dirt[r * COLS + c];
}

function paintDirt(c, r) {
    if (inMap(c, r)) dirt[r * COLS + c] = true;
}

// Толстая линия из тайлов пути
function paintPath(points, radius = 0) {
    for (let i = 0; i < points.length - 1; i++) {
        let [c0, r0] = points[i], [c1, r1] = points[i + 1],
            dc = Math.abs(c1 - c0), dr = Math.abs(r1 - r0),
            sc = c0 < c1 ? 1 : -1, sr = r0 < r1 ? 1 : -1,
            err = dc - dr;

        for (;;) {
            for (let drr = -radius; drr <= radius; drr++) {
                for (let dcc = -radius; dcc <= radius; dcc++) {
                    if (Math.abs(drr) + Math.abs(dcc) <= radius) paintDirt(c0 + dcc, r0 + drr);
                }
            }
            if (c0 === c1 && r0 === r1) break;
            const e2 = 2 * err;
            if (e2 > -dr) { err -= dr; c0 += sc; }
            if (e2 < dc) { err += dc; r0 += sr; }
        }
    }
}

// Лагерь: вытоптанная земля вокруг центра
for (let r = CAMP.y - 5; r <= CAMP.y + 5; r++) {
    for (let c = CAMP.x - 5; c <= CAMP.x + 5; c++) {
        const dx = c - CAMP.x, dy = r - CAMP.y;
        if (dx * dx + dy * dy <= 24 && !water[r]?.[c]) paintDirt(c, r);
    }
}

// Основные тропы: лагерь -> северный мост -> калитка кладбища; лагерь -> гоблины -> южный мост; лагерь -> скелеты снаружи
paintPath([[8, 8], [8, 13], [27, 13]], 1);
paintPath([[27, 13], [32, 13], [34, 14], [35, 14]], 1);
paintPath([[8, 8], [8, 26], [14, 28], [21, 32]], 1);
paintPath([[21, 32], [27, 28], [33, 28], [38, 30], [46, 31]], 1);
paintPath([[8, 8], [8, 4], [20, 4], [21, 5]], 0);

// Зона кладбища: тропа от калитки к двум стойбищам
paintPath([[35, 14], [39, 14], [43, 12]], 1);
paintPath([[39, 14], [45, 13], [47, 16], [51, 18]], 1);

// Мосты: заменяем воду и траву на землю на всю ширину русла в рядах моста
for (const r of BRIDGES) {
    const cols = riverCols(r),
        from = Math.min(...cols) - 1,
        to = Math.max(...cols) + 1;

    for (let c = from; c <= to; c++) {
        if (!inMap(c, r)) continue;
        water[r][c] = false;
        paintDirt(c, r);
    }
}

// Декор на траве: мелкие грибы/цветы/камешки, без дорог и воды
const decor = new Array(COLS * ROWS).fill(0);
for (let r = 1; r < ROWS - 1; r++) {
    for (let c = 1; c < COLS - 1; c++) {
        if (!isDirt(c, r) && !water[r][c] && random() < 0.035) decor[r * COLS + c] = pick(FLOOR_DECOR);
    }
}

// Вода рисуется отдельным слоем: 3x3-группа по соседям
const waterData = new Array(COLS * ROWS).fill(0);
for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
        if (!water[r][c]) continue;
        const n = inMap(c, r - 1) && water[r - 1][c],
            s = inMap(c, r + 1) && water[r + 1][c],
            w = inMap(c - 1, r) && water[r][c - 1],
            e = inMap(c + 1, r) && water[r][c + 1],
            row = !n ? 0 : !s ? 2 : 1,
            col = !w ? 0 : !e ? 2 : 1;
        waterData[r * COLS + c] = WATER_GROUP[row][col];
    }
}

const baseTiles = new Array(COLS * ROWS);
for (let i = 0; i < COLS * ROWS; i++) baseTiles[i] = dirt[i] ? pick(DIRT) : grass[i];

// Преграды в тайлах: внешний бордюр, река, стены старого кладбища и внутренняя перегородка
const barriers = [],
    treeBarriers = [];

function addBarrier(rect, withTrees = true) {
    barriers.push(rect);
    if (withTrees) treeBarriers.push(rect);
}

// Внешний бордюр
addBarrier({x: 0, y: 0, w: COLS, h: 1});
addBarrier({x: 0, y: ROWS - 1, w: COLS, h: 1});
addBarrier({x: 0, y: 0, w: 1, h: ROWS});
addBarrier({x: COLS - 1, y: 0, w: 1, h: ROWS});

// Река: объединяем подряд идущие по вертикали клетки в один барьер (деревьями не засаживаем)
for (let c = 27; c <= 32; c++) {
    let from = null;
    for (let r = 0; r <= ROWS; r++) {
        const wet = r < ROWS && water[r][c];
        if (wet && from === null) from = r;
        if (!wet && from !== null) {
            addBarrier({x: c, y: from, w: 1, h: r - from}, false);
            from = null;
        }
    }
}

// Стены зоны старого кладбища
addBarrier({x: ZONE.left, y: ZONE.top, w: ZONE.right - ZONE.left + 1, h: 1});
addBarrier({x: ZONE.left, y: ZONE.bottom, w: ZONE.right - ZONE.left + 1, h: 1});
addBarrier({x: ZONE.right, y: ZONE.top, w: 1, h: ZONE.bottom - ZONE.top + 1});
addBarrier({x: ZONE.left, y: ZONE.top, w: 1, h: ZONE.gap[0] - ZONE.top});
addBarrier({x: ZONE.left, y: ZONE.gap[1] + 1, w: 1, h: ZONE.bottom - ZONE.gap[1]});
for (const [from, to] of ZONE_WALL.parts) {
    addBarrier({x: ZONE_WALL.x, y: from, w: 1, h: to - from + 1});
}

// Стойбища: прямоугольник задает место обитания (центр = home), lair - тип декораций
const lairs = [
    {name: 'goblin1', x: 11, y: 25, w: 8, h: 8, monster: 'gob', maxNum: 2, lair: 'goblin'},
    {name: 'goblin2', x: 18, y: 29, w: 7, h: 7, monster: 'gob', maxNum: 2, lair: 'goblin'},
    {name: 'skeleton_out', x: 17, y: 2, w: 8, h: 6, monster: 'skeleton', maxNum: 2, lair: 'graveyard'},
    {name: 'skeleton_zone1', x: 39, y: 8, w: 8, h: 8, monster: 'skeleton', maxNum: 3, lair: 'graveyard'},
    {name: 'skeleton_zone2', x: 47, y: 14, w: 8, h: 8, monster: 'skeleton', maxNum: 3, lair: 'graveyard'},
];

// Деревья вдоль стен-преград: их кроны закрывают барьер и он читается как лес
const treeObjects = [];

function treeAt(c, r) {
    const cx = (c + 0.5) * TILE + (random() - 0.5) * 18,
        cy = (r + 0.5) * TILE + (random() - 0.5) * 14;
    treeObjects.push({
        gid: TREE_FIRSTGID + pick(TREE_IMAGES),
        x: Math.round(cx - TREE_SIZE / 2),
        y: Math.round(cy - 100 + TREE_SIZE),
    });
}

function treeLine(rect, spacing = TREE_STEP) {
    const horizontal = rect.w >= rect.h,
        length = (horizontal ? rect.w : rect.h) * TILE,
        count = Math.max(1, Math.round(length / spacing));

    for (let i = 0; i < count; i++) {
        const along = (i + 0.5) / count;
        if (horizontal) {
            treeAt(rect.x + along * rect.w - 0.5, rect.y + rect.h / 2 - 0.5);
        }
        else {
            treeAt(rect.x + rect.w / 2 - 0.5, rect.y + along * rect.h - 0.5);
        }
    }
}

treeBarriers.forEach((rect) => treeLine(rect));

// Второй ряд деревьев у края карты, чтобы лес был гуще
[
    {x: 1, y: 1, w: COLS - 2, h: 1},
    {x: 1, y: ROWS - 2, w: COLS - 2, h: 1},
    {x: 1, y: 1, w: 1, h: ROWS - 2},
    {x: COLS - 2, y: 1, w: 1, h: ROWS - 2},
].forEach((rect) => treeLine(rect, 96));

// Проверка: центры стойбищ и тропы не должны оказаться внутри преград
const blocked = Array.from({length: ROWS}, () => new Array(COLS).fill(false));
barriers.forEach((b) => {
    for (let r = b.y; r < b.y + b.h; r++) for (let c = b.x; c < b.x + b.w; c++) {
        if (inMap(c, r)) blocked[r][c] = true;
    }
});

// Лес по всей карте: деревья на свободной траве, не на тропах, у воды, в лагере и стойбищах
const clearRects = lairs.map((lair) => ({
    left: lair.x - 1, top: lair.y - 1, right: lair.x + lair.w + 1, bottom: lair.y + lair.h + 1,
}));
const nearDirt = (c, r) => {
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        if (isDirt(c + dc, r + dr)) return true;
    }
    return false;
};
const inRect = (c, r, rect) => c >= rect.left && c < rect.right && r >= rect.top && r < rect.bottom;

for (let r = 2; r < ROWS - 2; r++) {
    for (let c = 2; c < COLS - 2; c++) {
        if (blocked[r][c] || water[r][c] || isDirt(c, r) || nearDirt(c, r)) continue;
        if (Math.hypot(c - CAMP.x, r - CAMP.y) <= 6.5) continue;
        if (clearRects.some((rect) => inRect(c, r, rect))) continue;

        const insideZone = c > ZONE.left && c < ZONE.right && r > ZONE.top && r < ZONE.bottom,
            southEast = c > ZONE.left + 1 && r > ZONE.bottom + 2,
            chance = insideZone ? 0.09 : southEast ? 0.34 : 0.26;

        if (random() < chance) treeAt(c, r);
    }
}

for (const lair of lairs) {
    const cx = lair.x + lair.w / 2 - 0.5,
        cy = lair.y + lair.h / 2 - 0.5;
    if (blocked[Math.floor(cy)]?.[Math.floor(cx)]) throw new Error('Стойбище ' + lair.name + ' внутри преграды');
}

// Простая проверка связности по тайлам от лагеря до всех стойбищ и прохода в зону
function reachable(fromC, fromR) {
    const seen = Array.from({length: ROWS}, () => new Array(COLS).fill(false)),
        queue = [[fromC, fromR]];
    seen[fromR][fromC] = true;

    while (queue.length) {
        const [c, r] = queue.shift();
        [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dc, dr]) => {
            const nc = c + dc, nr = r + dr;
            if (!inMap(nc, nr) || seen[nr][nc] || blocked[nr][nc]) return;
            seen[nr][nc] = true;
            queue.push([nc, nr]);
        });
    }
    return seen;
}

const seen = reachable(CAMP.x, CAMP.y);
function reachCheck(name, c, r) {
    if (!seen[Math.floor(r)]?.[Math.floor(c)]) throw new Error('Не достижимо от лагеря: ' + name + ' (' + c + ',' + r + ')');
}
lairs.forEach((lair) => reachCheck(lair.name, lair.x + lair.w / 2 - 0.5, lair.y + lair.h / 2 - 0.5));
reachCheck('вход в зону', ZONE.left, ZONE.gap[0] + 1);
reachCheck('северный мост', 28, 13);
reachCheck('южный мост', 28, 28);

// Объекты Tiled
let nextId = 1;
const barierObjects = barriers.map((b) => ({
    height: b.h * TILE, id: nextId++, name: '', rotation: 0, type: '', visible: true,
    width: b.w * TILE, x: b.x * TILE, y: b.y * TILE,
}));

const treeLayerObjects = treeObjects.map((tree) => ({
    gid: tree.gid, height: TREE_SIZE, id: nextId++, name: '', rotation: 0, type: '', visible: true,
    width: TREE_SIZE, x: tree.x, y: tree.y,
}));

const populationObjects = lairs.map((lair) => ({
    height: lair.h * TILE, id: nextId++, name: lair.name,
    properties: {
        lair: lair.lair,
        maxNum: lair.maxNum,
        monster: lair.monster,
        spawnTime: 30,
    },
    propertytypes: {lair: 'string', maxNum: 'int', monster: 'string', spawnTime: 'float'},
    rotation: 0, type: 'population', visible: true,
    width: lair.w * TILE, x: lair.x * TILE, y: lair.y * TILE,
}));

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
        objectLayer('bariers', barierObjects),
        objectLayer('cartoons', treeLayerObjects),
        objectLayer('populations', populationObjects),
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
    }],
    type: 'map', version: 1,
};

fs.writeFileSync(out, JSON.stringify(map));
console.log(`Карта ${out}: ${COLS}x${ROWS}, преград ${barierObjects.length}, деревьев ${treeLayerObjects.length}, стойбищ ${populationObjects.length}, воды ${waterData.filter(Boolean).length}`);
