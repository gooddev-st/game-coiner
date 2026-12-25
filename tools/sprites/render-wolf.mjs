/**
 * Волк-спутник: перекладывает кадры LPC Wolf (tools/sprites/wolf/) в раскладку персонажа 832×1344,
 * чтобы клиент рисовал его как любого LPC-юнита. Генератор запускать не нужно, от него берется только playwright.
 * Запуск: node render-wolf.mjs - в static/i/lpc/comp_wolf.png
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const GENERATOR = process.env.LPC_GENERATOR || path.resolve(import.meta.dirname, '../../../game-coiner-resources/lpc-generator');
const SOURCE = path.join(import.meta.dirname, 'wolf/wolfsheet3.png');
const OUT = path.resolve(import.meta.dirname, '../../static/i/lpc/comp_wolf.png');

const { chromium } = createRequire(path.join(GENERATOR, 'package.json'))('playwright');

// Кадры исходника: сбоку 64×32 (вой 64×64), спереди и сзади 32×64
const side = (y, count, h = 32) => Array.from({length: count}, (_, i) => [320 + i * 64, y, 64, h]);
const tall = (x, y, count) => Array.from({length: count}, (_, i) => [x + i * 32, y, 32, 64]);

const FRAMES = {
    north: {walk: tall(160, 128, 4), run: tall(160, 192, 5), bite: tall(160, 256, 5), howl: tall(160, 0, 1)},
    west: {walk: side(288, 5), run: side(320, 5), bite: side(352, 5), howl: side(224, 4, 64)},
    south: {walk: tall(0, 128, 4), run: tall(0, 192, 5), bite: tall(0, 256, 5), howl: tall(0, 0, 5)},
    east: {walk: side(96, 5), run: side(128, 5), bite: side(160, 5), howl: side(32, 4, 64)},
};
const DEATH = side(0, 4);

const pick = (list, order) => order.map((i) => list[Math.min(i, list.length - 1)]);

// Ряд листа -> кадры. Первый кадр бега - стойка: его же клиент рисует, когда юнит стоит
const cells = [];
['north', 'west', 'south', 'east'].forEach((direction, i) => {
    const f = FRAMES[direction],
        bite = pick(f.bite, [0, 1, 2, 3, 4, 1]);

    cells.push([i, pick(f.howl, [0, 1, 2, 3, 3, 3, 2])]);
    cells.push([4 + i, bite]);
    cells.push([8 + i, [f.walk[0], ...pick(f.run, [1, 2, 3, 4, 0, 1, 2, 3])]]);
    cells.push([12 + i, bite]);
    cells.push([16 + i, bite]);
});
cells.push([20, pick(DEATH, [0, 1, 2, 3, 3, 3])]);

const browser = await chromium.launch({channel: 'chrome'});
const page = await browser.newPage();

const sheet = await page.evaluate(async ([src, cells]) => {
    const image = await new Promise((resolve, reject) => {
        const i = new Image();
        i.onload = () => resolve(i);
        i.onerror = reject;
        i.src = src;
    });
    const canvas = document.createElement('canvas');
    canvas.width = 832;
    canvas.height = 1344;
    const context = canvas.getContext('2d');
    // Серая шерсть вместо бурой
    context.filter = 'saturate(0.3) brightness(1.35)';

    cells.forEach(([row, frames]) => frames.forEach(([x, y, w, h], column) => {
        // Лапы - на той же линии, что и ноги персонажей
        context.drawImage(image, x, y, w, h, column * 64 + (64 - w) / 2, row * 64 + (64 - h) - (h === 32 ? 1 : 0), w, h);
    }));

    return canvas.toDataURL('image/png');
}, ['data:image/png;base64,' + fs.readFileSync(SOURCE).toString('base64'), cells]);

fs.writeFileSync(OUT, Buffer.from(sheet.split(',')[1], 'base64'));
await browser.close();
console.log(OUT);
