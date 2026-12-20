#!/usr/bin/env node
/**
 * Декор пещеры в слое decor: валуны, стоячие камни и сталагмиты у кромки скалы,
 * камешки, грибы, ростки, ямы и корни на полу. Состав зависит от глубины (properties.depth).
 * Использование: node tools/decorate-dungeon.js static/maps/dungeons/d1-01.json [--seed N]
 * Перезаписывает слой decor, остальное не трогает. Метки (вход, выход, сундук, заслоны, ворота) декором не закрываются.
 */
const fs = require('fs');

// Номера тайлов terrain_atlas (id = ряд * 32 + колонка + 1)
const PEBBLES = [828, 829, 830, 829, 830];
const BIG_ROCKS = [
    [[764, 765], [796, 797]],
    [[860, 861], [892, 893]],
];
const STANDING_STONE = [862, 894];
const SINGLE_BOULDER = [827];

const THEMES = {
    1: {
        stalagmites: [258],
        mushrooms: [924, 924, 970],
        redMushroom: 0.12,
        plants: [842, 843, 845, 810, 811],
        pits: [205, 237],
        roots: [398, 429],
    },
    2: {
        stalagmites: [259, 259, 258],
        mushrooms: [924, 924, 970, 1003],
        redMushroom: 0.18,
        plants: [810, 811, 812, 813, 845, 847],
        pits: [205, 207, 237],
        roots: [398, 429],
    },
    3: {
        stalagmites: [259, 259, 258],
        mushrooms: [924, 970, 1003],
        redMushroom: 0.22,
        plants: [810, 812, 813],
        pits: [205, 207, 237],
        roots: [398, 429],
    },
};

function makeRandom(seed) {
    let state = (Math.abs(Math.floor(seed)) % 2147483646) + 1;
    return () => (state = (state * 16807) % 2147483647) / 2147483647;
}

// Маска пола по bariers (не зависит от id тайлов)
function floorMask(map) {
    const size = map.width, tile = map.tilewidth,
        floor = Array.from({length: size}, () => new Array(size).fill(true)),
        bariers = map.layers.find((l) => l.name === 'bariers');
    (bariers ? bariers.objects : []).forEach((bar) => {
        const x0 = Math.floor(bar.x / tile), y0 = Math.floor(bar.y / tile),
            x1 = Math.ceil((bar.x + bar.width) / tile), y1 = Math.ceil((bar.y + bar.height) / tile);
        for (let r = y0; r < y1; r++) for (let c = x0; c < x1; c++) {
            if (r >= 0 && c >= 0 && r < size && c < size) floor[r][c] = false;
        }
    });
    return floor;
}

function rectGap(a, b) {
    return Math.max(a.x - (b.x + b.w), b.x - (a.x + a.w), a.y - (b.y + b.h), b.y - (a.y + a.h));
}

function decorate(map, seed) {
    const size = map.width, tile = map.tilewidth;
    const decorLayer = map.layers.find((l) => l.name === 'decor');
    const markers = map.layers.find((l) => l.name === 'markers').objects;
    const random = makeRandom(seed);
    const pick = (list) => list[Math.floor(random() * list.length)];
    const data = new Array(size * size).fill(0);

    const depth = (map.properties && map.properties.depth) || 2,
        theme = THEMES[depth] || THEMES[2];
    const floor = floorMask(map);
    const isFloor = (r, c) => r >= 0 && c >= 0 && r < size && c < size && floor[r][c];
    const isRock = (r, c) => r >= 0 && c >= 0 && r < size && c < size && !floor[r][c];
    const free = (r, c) => r >= 0 && c >= 0 && r < size && c < size && !data[r * size + c] && !reserved.has(r * size + c);

    // Клетки под метками и рядом с ними остаются чистыми
    const reserved = new Set();
    for (const m of markers) {
        const x0 = Math.floor(m.x / tile) - 1, y0 = Math.floor(m.y / tile) - 1,
            x1 = Math.ceil((m.x + m.width) / tile) + 1, y1 = Math.ceil((m.y + m.height) / tile) + 1;
        for (let r = y0; r < y1; r++) for (let c = x0; c < x1; c++) reserved.add(r * size + c);
    }

    const nearWall = (r, c) => [[-1, 0], [1, 0], [0, -1], [0, 1]].some(([dr, dc]) => !isFloor(r + dr, c + dc));
    const touchesFloor = (r, c, rows, cols) => {
        for (let dr = -1; dr <= rows; dr++) for (let dc = -1; dc <= cols; dc++) {
            if ((dr < 0 || dr >= rows || dc < 0 || dc >= cols) && isFloor(r + dr, c + dc)) return true;
        }
        return false;
    };

    const bigRects = [];
    const bigClear = (rect, gap = 2) => bigRects.every((other) => rectGap(rect, other) >= gap);

    // 1. Крупные валуны 2x2 на кромке скалы, с расстоянием друг от друга
    for (let r = 0; r < size - 1; r++) {
        for (let c = 0; c < size - 1; c++) {
            if (random() >= 0.22) continue;
            const cells = [[r, c], [r, c + 1], [r + 1, c], [r + 1, c + 1]];
            if (!cells.every(([rr, cc]) => isRock(rr, cc) && free(rr, cc))) continue;
            if (!touchesFloor(r, c, 2, 2)) continue;
            const rect = {x: c, y: r, w: 2, h: 2};
            if (!bigClear(rect, 2)) continue;
            const rock = pick(BIG_ROCKS);
            for (let dr = 0; dr < 2; dr++) for (let dc = 0; dc < 2; dc++) data[(r + dr) * size + c + dc] = rock[dr][dc];
            bigRects.push(rect);
        }
    }

    // 2. Стоячие камни 1x2 на кромке
    for (let r = 0; r < size - 1; r++) {
        for (let c = 0; c < size; c++) {
            if (random() >= 0.09) continue;
            if (!free(r, c) || !free(r + 1, c) || !isRock(r, c) || !isRock(r + 1, c)) continue;
            if (!touchesFloor(r, c, 2, 1)) continue;
            if (!bigClear({x: c, y: r, w: 1, h: 2}, 1)) continue;
            data[r * size + c] = STANDING_STONE[0];
            data[(r + 1) * size + c] = STANDING_STONE[1];
            bigRects.push({x: c, y: r, w: 1, h: 2});
        }
    }

    // 3. Одиночные валуны и сталагмиты в толще скалы у пола
    for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
            if (random() >= 0.07 || !isRock(r, c) || !free(r, c) || !touchesFloor(r, c, 1, 1)) continue;
            if (!bigClear({x: c, y: r, w: 1, h: 1}, 1)) continue;
            if (random() < 0.35) {
                data[r * size + c] = pick(SINGLE_BOULDER);
                bigRects.push({x: c, y: r, w: 1, h: 1});
            }
            else data[r * size + c] = pick(theme.stalagmites);
        }
    }

    // 4. Пол: камешки, грибы, ростки, редкие ямы и корни; чаще у стен
    for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
            if (!isFloor(r, c) || !free(r, c)) continue;
            const wall = nearWall(r, c), roll = random();

            if (wall && roll < 0.018) {
                data[r * size + c] = pick(theme.pits);
            }
            else if (wall && roll < 0.026) {
                data[r * size + c] = pick(theme.roots);
            }
            else if (roll < (wall ? 0.08 : 0.022)) {
                data[r * size + c] = random() < theme.redMushroom && wall ? 1019 : pick(theme.mushrooms);
            }
            else if (roll < (wall ? 0.15 : 0.045)) {
                data[r * size + c] = pick(theme.plants);
            }
            else if (roll < (wall ? 0.30 : 0.085)) {
                data[r * size + c] = pick(PEBBLES);
            }
        }
    }

    decorLayer.data = data;
    return map;
}

function cli() {
    const file = process.argv[2];
    if (!file) {
        console.error('Использование: node tools/decorate-dungeon.js файл.json [--seed N]');
        process.exit(1);
    }
    const i = process.argv.indexOf('--seed');
    const seed = i > 0 ? Number(process.argv[i + 1]) : 1;
    const map = decorate(JSON.parse(fs.readFileSync(file, 'utf8')), seed);
    fs.writeFileSync(file, JSON.stringify(map));
    const count = map.layers.find((l) => l.name === 'decor').data.filter(Boolean).length;
    console.log(`${file}: тайлов декора ${count}`);
}

if (require.main === module) cli();
module.exports = {decorate, floorMask};
