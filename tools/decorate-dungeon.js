#!/usr/bin/env node
/**
 * Декор пещеры в слое decor: камешки и грибы на полу у стен, крупные камни и стоячие камни в толще скалы.
 * Использование: node tools/decorate-dungeon.js static/maps/dungeons/d1-01.json [--seed N]
 * Перезаписывает слой decor, остальное не трогает. Метки (вход, выход, сундук, заслоны, ворота) декором не закрываются.
 */
const fs = require('fs');

// Номера тайлов terrain_atlas (id = ряд * 32 + колонка + 1)
const PEBBLES = [827, 828, 829, 830, 766, 798];
const MUSHROOMS = [924];
const BIG_ROCKS = [
    [[764, 765], [796, 797]],
    [[860, 861], [892, 893]],
];
const STANDING_STONE = [[862], [894]];
const STALAGMITES = [259];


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

function makeRandom(seed) {
    let state = (Math.abs(Math.floor(seed)) % 2147483646) + 1;
    return () => (state = (state * 16807) % 2147483647) / 2147483647;
}

function decorate(map, seed) {
    const size = map.width, tile = map.tilewidth;
    const decorLayer = map.layers.find((l) => l.name === 'decor');
    const markers = map.layers.find((l) => l.name === 'markers').objects;
    const random = makeRandom(seed);
    const pick = (list) => list[Math.floor(random() * list.length)];
    const data = new Array(size * size).fill(0);
    const floor = floorMask(map);

    const isFloor = (r, c) => r >= 0 && c >= 0 && r < size && c < size && floor[r][c];
    const isRock = (r, c) => r >= 0 && c >= 0 && r < size && c < size && !floor[r][c];

    // Клетки под метками и рядом с ними остаются чистыми
    const reserved = new Set();
    for (const m of markers) {
        const x0 = Math.floor(m.x / tile) - 1, y0 = Math.floor(m.y / tile) - 1,
            x1 = Math.ceil((m.x + m.width) / tile) + 1, y1 = Math.ceil((m.y + m.height) / tile) + 1;
        for (let r = y0; r < y1; r++) for (let c = x0; c < x1; c++) reserved.add(r * size + c);
    }

    const nearWall = (r, c) => [[-1, 0], [1, 0], [0, -1], [0, 1]].some(([dr, dc]) => !isFloor(r + dr, c + dc));

    // Пол: камешки и грибы, чаще у стен
    for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
            if (!isFloor(r, c) || reserved.has(r * size + c)) continue;
            const chance = nearWall(r, c) ? 0.14 : 0.025;
            if (random() >= chance) continue;
            data[r * size + c] = random() < 0.18 ? pick(MUSHROOMS) : pick(PEBBLES);
        }
    }

    // Скала: крупные камни и сталагмиты только на кромке, вплотную к полу
    const touchesOpen = (r, c, rows, cols) => {
        for (let dr = -1; dr <= rows; dr++) for (let dc = -1; dc <= cols; dc++) {
            if ((dr < 0 || dr >= rows || dc < 0 || dc >= cols) && isFloor(r + dr, c + dc)) return true;
        }
        return false;
    };
    const freeRock = (r, c) => isRock(r, c) && !data[r * size + c];
    for (let r = 0; r < size - 1; r++) {
        for (let c = 0; c < size - 1; c++) {
            if (random() >= 0.32) continue;
            if (!(freeRock(r, c) && freeRock(r, c + 1) && freeRock(r + 1, c) && freeRock(r + 1, c + 1))) continue;
            if (!touchesOpen(r, c, 2, 2)) continue;
            const rock = pick(BIG_ROCKS);
            for (let dr = 0; dr < 2; dr++) for (let dc = 0; dc < 2; dc++) data[(r + dr) * size + c + dc] = rock[dr][dc];
        }
    }
    for (let r = 0; r < size - 1; r++) {
        for (let c = 0; c < size; c++) {
            if (random() >= 0.14 || !freeRock(r, c) || !freeRock(r + 1, c) || !touchesOpen(r, c, 2, 1)) continue;
            data[r * size + c] = STANDING_STONE[0][0];
            data[(r + 1) * size + c] = STANDING_STONE[1][0];
        }
    }
    // Тёмные сталагмиты у кромки скалы
    for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
            if (random() >= 0.07 || !freeRock(r, c) || !touchesOpen(r, c, 1, 1)) continue;
            data[r * size + c] = pick(STALAGMITES);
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
module.exports = {decorate};
