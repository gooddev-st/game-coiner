/**
 * Генератор карты Леса (этап 24): загружаемая комната 60x40 тайлов.
 * Густой лес: сплошные заросли вокруг редких троп и полян (лагерь, деревня, стойбища, кладбище),
 * тёмная лесная земля, трава только мелкими пятнами на полянах.
 * Запуск: node tools/generate-forest.js [файл]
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
    // Исключённые спрайты леса (27-31 — слишком экзотические для этого леса): индексы tree_XX
    EXCLUDED_TREES = new Set([27, 28, 29, 30, 31]),
    TREE_IDS = Array.from({length: 32}, (_, i) => i).filter((i) => !EXCLUDED_TREES.has(i));

// Тайлы terrain_atlas (gid = индекс + 1)
// Земля: 714 — простая; 649-652 — плотная галька (случайно только между собой);
// 583/647/648 — вспаханные полосы по схеме FIELDS; края и углы — только в готовых зонах 3x3
const EARTH = [714],
    PEBBLE = [649, 650, 651, 652],
    FIELD_LEFT = 647,
    FIELD_MIDDLE = 583,
    FIELD_RIGHT = 648,
    PATH = PEBBLE,
    DECOR = [810, 811, 812, 813, 828, 829, 830, 924, 970, 1003, 987, 1019];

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

const CAMP = {x: 8, y: 8},
    // Мосты через реку: ряды без воды и барьеров, по ним проходит тропа
    BRIDGE_GROUPS = [[12, 13, 14], [27, 28, 29]],
    BRIDGES = BRIDGE_GROUPS.flat(),
    // Будущая зона «Старое кладбище»: стены по периметру, проход в левой стене
    ZONE = {left: 35, top: 4, right: 57, bottom: 23, gap: [13, 15]},
    // Внутренняя перегородка зоны с проходом посередине
    ZONE_WALL = {x: 45, parts: [[5, 9], [18, 22]]},
    CAVE = {x: 24.5, y: 19.5};

// Клетка стены зоны «Старое кладбище» (по периметру, кроме прохода в левой стене)
function isZoneWall(c, r) {
    if (c < ZONE.left || c > ZONE.right || r < ZONE.top || r > ZONE.bottom) return false;
    if (c === ZONE.left) return r < ZONE.gap[0] || r > ZONE.gap[1];
    return c === ZONE.right || r === ZONE.top || r === ZONE.bottom;
}

// Вспаханные полосы (горизонтально): слева 647, середина 583, справа 648 — только в полянах
const FIELDS = [
    {c: 17, r: 24, len: 5}, // поляна гоблинов, над стойбищем
    {c: 42, r: 36, len: 6}, // деревня, южная поляна
    {c: 50, r: 28, len: 4}, // деревня, восточная поляна
];

// Зоны из краёв/углов атласа (не случайно), 0 — клетка не трогается:
// outer — квадрат 3x3 с внешними углами, inner — с внутренними,
// pair — две зоны, соединённые мостиком (взаимодействуют между собой)
const PEBBLE_TEMPLATES = {
    outer: [
        [681, 682, 683],
        [713, 714, 715],
        [745, 746, 747],
    ],
    inner: [
        [684, 746, 685],
        [715, 650, 713],
        [716, 682, 717],
    ],
    pair: [
        [0, 0, 0, 0, 0, 0, 684, 746, 685],
        [683, 681, 682, 683, 745, 685, 715, 650, 713],
        [0, 713, 714, 715, 650, 713, 716, 682, 717],
        [0, 745, 746, 747, 713, 748, 0, 0, 0],
    ],
};
const PEBBLE_ZONES = [
    {type: 'pair', c: 43, r: 32}, // деревня: две зоны с мостиком
    {type: 'inner', c: 50, r: 6}, // зона старого кладбища
];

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
        width = 3,
        from = center - Math.floor((width - 1) / 2);

    return Array.from({length: width}, (_, i) => from + i);
}

const idx = (c, r) => r * COLS + c;
const water = Array.from({length: ROWS}, () => new Array(COLS).fill(false));
for (let r = 0; r < ROWS; r++) {
    if (isBridge(r)) continue;
    riverCols(r).forEach((c) => { if (inMap(c, r)) water[r][c] = true; });
}

// Проходимые клетки: поляны и тропы. Всё остальное — сплошные заросли с барьерами.
const walkable = Array.from({length: ROWS}, () => new Array(COLS).fill(false)),
    pathMask = Array.from({length: ROWS}, () => new Array(COLS).fill(false)),
    clearingKind = Array.from({length: ROWS}, () => new Array(COLS).fill(null));

function markWalkable(c, r, kind) {
    if (!inMap(c, r)) return;
    walkable[r][c] = true;
    if (kind) clearingKind[r][c] = kind;
}

function clearEllipse(cx, cy, rx, ry, kind) {
    for (let r = Math.floor(cy - ry); r <= Math.ceil(cy + ry); r++) {
        for (let c = Math.floor(cx - rx); c <= Math.ceil(cx + rx); c++) {
            if (!inMap(c, r)) continue;
            const dx = (c + 0.5 - cx) / rx,
                dy = (r + 0.5 - cy) / ry;
            if (dx * dx + dy * dy <= 1) markWalkable(c, r, kind);
        }
    }
}

function clearRect(x0, y0, x1, y1, kind) {
    for (let r = y0; r <= y1; r++) for (let c = x0; c <= x1; c++) markWalkable(c, r, kind);
}

function carvePath(points, width = 2) {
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
clearEllipse(8.5, 8.5, 6.2, 6.2, 'camp');
clearEllipse(18, 30, 9, 6.5, 'goblin');
clearEllipse(47, 32, 9.5, 5.5, 'village');
clearEllipse(21, 5.5, 6, 4, 'cemetery');
clearEllipse(CAVE.x, CAVE.y, 4.5, 4, 'cave');
clearRect(36, 5, 56, 22, 'zone');
clearRect(33, 13, 36, 15, 'zone');

// Тропы
carvePath([[8, 8], [8, 13], [27, 13], [35, 14]], 2);
carvePath([[36, 14], [39, 14], [43, 12]], 2);
carvePath([[39, 14], [45, 13], [47, 16], [51, 18]], 2);
carvePath([[8, 8], [8, 26], [14, 28], [21, 32]], 2);
carvePath([[21, 32], [27, 28], [33, 28], [38, 30], [44, 30]], 2);
carvePath([[8, 8], [8, 4], [20, 4], [21, 5]], 2);
carvePath([[22, 13], [22, 21], [24, 21]], 2);

// Мосты: на всю ширину русла в рядах моста
for (const group of BRIDGE_GROUPS) {
    let minC = COLS, maxC = 0;
    for (const r of group) {
        const cols = riverCols(r);
        minC = Math.min(minC, ...cols);
        maxC = Math.max(maxC, ...cols);
    }
    for (const r of group) {
        for (let c = minC - 1; c <= maxC + 1; c++) {
            if (!inMap(c, r)) continue;
            water[r][c] = false;
            walkable[r][c] = true;
            pathMask[r][c] = true;
        }
    }
}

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

// Убираем одиночные выступы русла (клетки-«хвосты» в один тайл): 3x3-блок воды их не рисует,
// получались синие квадраты. За границей карты вода считается продолжающейся.
const waterBeforePrune = water.map((row) => row.slice());
for (;;) {
    const remove = [];
    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            if (!water[r][c]) continue;
            const n = r > 0 ? water[r - 1][c] : true,
                s = r < ROWS - 1 ? water[r + 1][c] : true,
                w = c > 0 ? water[r][c - 1] : true,
                e = c < COLS - 1 ? water[r][c + 1] : true;
            if (n + s + w + e <= 1) remove.push([r, c]);
        }
    }
    if (!remove.length) break;
    for (const [r, c] of remove) water[r][c] = false;
}
// Убираем «шахматные» клетки (вода со всех 4 сторон, но две диагонали — земля):
// одной клеткой 3x3-блока такой угол не нарисовать, получался синий квадрат с резким краем.
function waterComponents() {
    const seen = new Set();
    let count = 0;
    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            if (!water[r][c] || seen.has(r * COLS + c)) continue;
            count++;
            const queue = [[r, c]];
            seen.add(r * COLS + c);
            while (queue.length) {
                const [y, x] = queue.pop();
                for (const [dy, dx] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                    const ny = y + dy, nx = x + dx;
                    if (!inMap(nx, ny) || !water[ny][nx] || seen.has(ny * COLS + nx)) continue;
                    seen.add(ny * COLS + nx);
                    queue.push([ny, nx]);
                }
            }
        }
    }
    return count;
}
function checkerboardWater() {
    const cells = [];
    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            if (!water[r][c]) continue;
            const at = (cc, rr) => inMap(cc, rr) ? water[rr][cc] : true;
            const n = at(c, r - 1), e = at(c + 1, r), s = at(c, r + 1), w = at(c - 1, r);
            if (!n || !e || !s || !w) continue;
            const nw = at(c - 1, r - 1), ne = at(c + 1, r - 1), sw = at(c - 1, r + 1), se = at(c + 1, r + 1);
            if ((!nw && !se) || (!ne && !sw)) cells.push([r, c]);
        }
    }
    return cells;
}
for (let guard = 0; guard < 20; guard++) {
    const bad = checkerboardWater();
    if (!bad.length) break;
    const [r, c] = bad[0],
        components = waterComponents();
    let fixed = false;
    for (const [dr, dc] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
        const nr = r + dr, nc = c + dc;
        if (!inMap(nc, nr) || !water[nr][nc]) continue;
        water[nr][nc] = false;
        if (waterComponents() <= components && checkerboardWater().length < bad.length) {
            fixed = true;
            break;
        }
        water[nr][nc] = true;
    }
    if (!fixed) break;
}

const formerWater = Array.from({length: ROWS}, (_, r) =>
    Array.from({length: COLS}, (_, c) => waterBeforePrune[r][c] && !water[r][c]));

// Вода: блок от 298; за границей карты считаем воду продолжающейся, чтобы река уходила за край
const waterData = new Array(COLS * ROWS).fill(0);
for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
        if (water[r][c]) waterData[idx(c, r)] = overlayTile(water, c, r, WATER_TILES, true);
    }
}

// Земля: тёмная лесная подстилка, светлые тропы, трава — только редкими пятнами на полянах
const baseTiles = new Array(COLS * ROWS),
    decor = new Array(COLS * ROWS).fill(0);

for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
        const i = idx(c, r),
            kind = clearingKind[r][c];
        let tile;

        if (pathMask[r][c]) {
            tile = pick(PATH);
        }
        else if (!walkable[r][c]) {
            tile = pick(EARTH);
        }
        else if (kind === 'camp' || kind === 'village') {
            random();
            tile = pick(EARTH);
        }
        else if (kind === 'goblin') {
            random(); // сохраняем последовательность случайных чисел карты
            tile = pick(EARTH);
        }
        else if (kind === 'cemetery' || kind === 'zone' || kind === 'cave') {
            random();
            tile = pick(EARTH);
        }
        else {
            tile = pick(EARTH);
        }
        baseTiles[i] = tile;

        if (!pathMask[r][c] && walkable[r][c] && !water[r][c] && random() < 0.035) {
            decor[i] = pick(DECOR);
        }
    }
}

const special = new Set(),
    zoneCells = new Set();

// Вспаханные полосы поверх земли (только по схеме: 647 + 583... + 648)
for (const field of FIELDS) {
    if (field.len < 3 || field.c < 0 || field.r < 0 || field.c + field.len > COLS || field.r >= ROWS) {
        throw new Error('Некорректное поле: ' + JSON.stringify(field));
    }
    for (let i = 0; i < field.len; i++) {
        const c = field.c + i,
            r = field.r;
        if (!walkable[r][c] || pathMask[r][c] || water[r][c]) {
            throw new Error(`Поле выходит за поляну/попадает на тропу: c=${c}, r=${r}`);
        }
        baseTiles[idx(c, r)] = i === 0 ? FIELD_LEFT : i === field.len - 1 ? FIELD_RIGHT : FIELD_MIDDLE;
        decor[idx(c, r)] = 0;
        special.add(idx(c, r));
    }
}

// Зоны гальки: только готовыми шаблонами, поверх простой земли; зоны могут находиться рядом и соединяться
for (const zone of PEBBLE_ZONES) {
    const template = PEBBLE_TEMPLATES[zone.type];
    if (!template) throw new Error('Неизвестный тип зоны: ' + zone.type);
    for (let dr = 0; dr < template.length; dr++) {
        for (let dc = 0; dc < template[dr].length; dc++) {
            const gid = template[dr][dc];
            if (!gid) continue;
            const c = zone.c + dc,
                r = zone.r + dr;
            // Поля не перекрываем; наложение/стыковку зон разрешаем (кто последний — тот и кладёт тайл)
            if (!inMap(c, r) || !walkable[r][c] || pathMask[r][c] || water[r][c] ||
                (special.has(idx(c, r)) && !zoneCells.has(idx(c, r)))) {
                throw new Error(`Зона ${zone.type} не помещается: c=${c}, r=${r}`);
            }
            baseTiles[idx(c, r)] = gid;
            decor[idx(c, r)] = 0;
            zoneCells.add(idx(c, r));
        }
    }
}

// Травяная подстилка (отдельный слой): тёмная — весь лес под деревьями, светлая — пятна на полянах
// Тёмную подстилку строим по фактически поставленным деревьям (после расстановки)
const darkGrass = Array.from({length: ROWS}, () => new Array(COLS).fill(false)),
    lightGrass = Array.from({length: ROWS}, () => new Array(COLS).fill(false));
const GRASS_PATCHES = [
    {cx: 7.5, cy: 5.0, rx: 2.2, ry: 1.4}, // лагерь
    {cx: 23.5, cy: 26.0, rx: 1.8, ry: 1.5}, // поляна гоблинов
    {cx: 40.8, cy: 33.5, rx: 1.6, ry: 1.4}, // деревня
];
for (const patch of GRASS_PATCHES) {
    for (let r = Math.floor(patch.cy - patch.ry - 1); r <= Math.ceil(patch.cy + patch.ry + 1); r++) {
        for (let c = Math.floor(patch.cx - patch.rx - 1); c <= Math.ceil(patch.cx + patch.rx + 1); c++) {
            if (!inMap(c, r)) continue;
            const dx = (c + 0.5 - patch.cx) / patch.rx,
                dy = (r + 0.5 - patch.cy) / patch.ry;
            if (dx * dx + dy * dy > 1) continue;
            const i = idx(c, r);
            if (!walkable[r][c] || pathMask[r][c] || water[r][c] || special.has(i) || zoneCells.has(i)) continue;
            lightGrass[r][c] = true;
        }
    }
}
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


// Преграды: вода и стены зоны (клетками), лес — только стволами деревьев (добавляются после расстановки)
const blocked = Array.from({length: ROWS}, () => new Array(COLS).fill(false));
for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) blocked[r][c] = !walkable[r][c];

const solid = Array.from({length: ROWS}, (_, r) =>
    Array.from({length: COLS}, (_, c) => water[r][c] || isZoneWall(c, r)));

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

const barriers = mergeMask(solid);

// Стойбища: центр прямоугольника = home
const lairs = [
    {name: 'goblin1', x: 11, y: 25, w: 8, h: 8, monster: 'gob', maxNum: 2, lair: 'goblin'},
    {name: 'goblin2', x: 18, y: 29, w: 7, h: 7, monster: 'gob', maxNum: 2, lair: 'goblin'},
    {name: 'skeleton_out', x: 17, y: 2, w: 8, h: 6, monster: 'skeleton', maxNum: 2, lair: 'graveyard'},
    {name: 'skeleton_zone1', x: 39, y: 8, w: 8, h: 8, monster: 'skeleton', maxNum: 3, lair: 'graveyard', level: 6},
    {name: 'skeleton_zone2', x: 47, y: 14, w: 8, h: 8, monster: 'skeleton', maxNum: 3, lair: 'graveyard', level: 6},
    // Вожак стережет сундук
    {name: 'skeleton_boss', x: 50, y: 6, w: 5, h: 5, monster: 'skeleton', maxNum: 1, lair: 'graveyard', level: 7, commander: 'berserk', spawnTime: 120},
];

// Декоративные метки: деревни/хижины и плотные кладбища (кресты/надгробия)
const marks = [
    {kind: 'hut', c: 5, r: 11},
    {kind: 'hut', c: 12, r: 5},
    {kind: 'village', c: 47, r: 32},
    {kind: 'cemetery', c: 21, r: 5},
    {kind: 'cemetery', c: 42, r: 10},
    {kind: 'cemetery', c: 52, r: 18},
];

// Деревья в зарослях: у кромки леса плотнее, в глубине — тоже сплошной массой.
// Входы пещеры/будущей зоны и площадки у построек не загораживаем кронами.
const trees = [],
    protectedRects = [
        // Пещера: груда камней и подход спереди
        {left: (CAVE.x - 2.6) * TILE, top: (CAVE.y - 3.2) * TILE, right: (CAVE.x + 2.6) * TILE, bottom: (CAVE.y + 2.2) * TILE},
        // Проход в будущую зону старого кладбища
        {left: 32 * TILE, top: 11 * TILE, right: 38 * TILE, bottom: 17 * TILE},
        // Лагерь: круг, врата, костёр, хижины
        {left: (8.5 - 6.2) * TILE, top: (8.5 - 6.2) * TILE, right: (8.5 + 6.2) * TILE, bottom: (8.5 + 6.2) * TILE},
        // Деревня: хижины и плетни
        {left: (47 - 9.5) * TILE, top: (32 - 5.5) * TILE, right: (47 + 9.5) * TILE, bottom: (32 + 5.5) * TILE},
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
        gid: TREE_FIRSTGID + TREE_IDS[Math.floor(random() * TREE_IDS.length)],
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
        if (!blocked[r][c] || water[r][c] || formerWater[r][c]) continue;
        treeAt(c, r);
    }
}

// Стены зоны — видимый плотный ряд деревьев: на каждой клетке стены обязательно есть дерево
const treeCells = new Set(trees.map((t) => idx(t.c, t.r)));
for (let r = ZONE.top; r <= ZONE.bottom; r++) {
    for (let c = ZONE.left; c <= ZONE.right; c++) {
        if (isZoneWall(c, r) && !treeCells.has(idx(c, r))) treeAt(c, r, true);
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

// Коллизия леса: небольшие прямоугольники по стволам (у стен зоны уже есть преграда на всю клетку)
for (const tree of trees) {
    if (isZoneWall(tree.c, tree.r)) continue;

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

// Проверка: все стойбища и важные точки достижимы от лагеря по тайлам
function reachable(fromC, fromR) {
    const seen = Array.from({length: ROWS}, () => new Array(COLS).fill(false)),
        queue = [[fromC, fromR]];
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

const seen = reachable(CAMP.x, CAMP.y);
function reachCheck(name, c, r) {
    if (!seen[Math.floor(r)]?.[Math.floor(c)]) throw new Error('Не достижимо от лагеря: ' + name + ' (' + c + ',' + r + ')');
}

lairs.forEach((lair) => reachCheck(lair.name, lair.x + lair.w / 2 - 0.5, lair.y + lair.h / 2 - 0.5));
marks.forEach((mark) => reachCheck(mark.kind, mark.c, mark.r));
reachCheck('вход в зону', ZONE.left, ZONE.gap[0] + 1);
reachCheck('северный мост', 28, 13);
reachCheck('южный мост', 28, 28);
reachCheck('пещера', CAVE.x, CAVE.y + 1);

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
    }],
    type: 'map', version: 1,
};

fs.writeFileSync(out, JSON.stringify(map));
console.log(`Карта ${out}: ${COLS}x${ROWS}, преград ${barierObjects.length} (стволов ${treeLayerObjects.length - trees.filter((t) => isZoneWall(t.c, t.r)).length}), деревьев ${treeLayerObjects.length}, стойбищ ${populationObjects.length}, меток ${lairObjects.length}, воды ${waterData.filter(Boolean).length}, травы ${grassData.filter(Boolean).length}`);
