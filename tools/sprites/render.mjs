/**
 * Сборка LPC-листов мобов через Universal LPC Spritesheet Character Generator.
 * Генератор должен быть запущен локально (npx vite --port 5179 в его папке).
 * Запуск: node render.mjs [моб ...]  - из recipes.json в static/i/lpc/<моб>.png и credits/<моб>.txt
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const GENERATOR = process.env.LPC_GENERATOR || path.resolve(import.meta.dirname, '../../../game-coiner-resources/lpc-generator');
const URL = process.env.LPC_URL || 'http://localhost:5179/';
const OUT_DIR = path.resolve(import.meta.dirname, '../../static/i/lpc');
const CREDITS_DIR = path.resolve(import.meta.dirname, 'credits');
// Наша раскладка - первые 21 ряд стандартного листа: spellcast, thrust, walk, slash, shoot, hurt
const SHEET_WIDTH = 832, SHEET_HEIGHT = 1344, FRAME = 64;
const ROWS = {spellcast: [0, 4], thrust: [4, 4], walk: [8, 4], slash: [12, 4], shoot: [16, 4], hurt: [20, 1]};

const { chromium } = createRequire(path.join(GENERATOR, 'package.json'))('playwright');

const recipes = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'recipes.json'), 'utf8'));
const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(recipes);

fs.mkdirSync(CREDITS_DIR, {recursive: true});

const browser = await chromium.launch({channel: 'chrome'});
const page = await browser.newPage({acceptDownloads: true});
let failed = false;

const toHash = (parts) => Object.entries(parts)
    .map(([key, value]) => encodeURIComponent(key) + '=' + encodeURIComponent(value.replace(/ /g, '_')))
    .join('&');

const fileUrl = (file) => 'data:image/png;base64,' + fs.readFileSync(file).toString('base64');


/**
 * Персонаж из частей генератора: data URL листа 832×1344 и текст авторов
 */
async function renderParts(name, parts) {
    const hash = toHash(parts);
    await page.goto('about:blank');
    await page.goto(URL + '?debug=false#' + hash, {waitUntil: 'networkidle'});
    await page.waitForFunction(() => window.canvasRenderer && window.canvasRenderer.canvas);

    // Ждем, пока картинка перестанет меняться
    let previous = '';
    for (let i = 0; i < 20; i++) {
        await page.waitForTimeout(500);
        const current = await page.evaluate(() => window.canvasRenderer.canvas.toDataURL().length + ':' + location.hash);
        if (current === previous) break;
        previous = current;
    }

    // Генератор переписывает hash под то, что смог найти: пропавшие части - ошибка в рецепте
    const resolved = Object.fromEntries(new URLSearchParams((await page.evaluate(() => location.hash)).slice(1)));
    const missing = Object.keys(parts).filter((key) => !resolved[key]);
    const changed = Object.keys(parts).filter((key) => resolved[key] && resolved[key] !== parts[key].replace(/ /g, '_'));
    if (missing.length || changed.length) {
        console.error(name + ': не найдено ' + JSON.stringify(missing) + ', заменено ' + JSON.stringify(changed.map((k) => k + '=' + resolved[k])));
        failed = true;
    }

    const sheet = await page.evaluate(([w, h]) => {
        const out = document.createElement('canvas');
        out.width = w;
        out.height = h;
        out.getContext('2d').drawImage(window.canvasRenderer.canvas, 0, 0, w, h, 0, 0, w, h);
        return out.toDataURL('image/png');
    }, [SHEET_WIDTH, SHEET_HEIGHT]);

    const [download] = await Promise.all([
        page.waitForEvent('download'),
        page.evaluate(() => [...document.querySelectorAll('#download-buttons button')].find((b) => b.textContent.includes('Credits (TXT)')).click()),
    ]);
    const creditsFile = path.join(CREDITS_DIR, '.tmp.txt');
    await download.saveAs(creditsFile);
    const credits = fs.readFileSync(creditsFile, 'utf8');
    fs.unlinkSync(creditsFile);

    return {sheet, credits};
}


/**
 * Склейка на холсте: base, поверх - ряды из других листов, и слои под/над персонажем
 * @param base - data URL листа
 * @param rows - [{anim, sheet}] ряды анимации anim берем из sheet
 * @param layers - [{anim, under, url}] картинки анимации (кадры 64px в ряд по направлениям)
 */
async function compose(base, rows, layers) {
    await page.goto('about:blank');
    return page.evaluate(async ([base, rows, layers, ROWS, w, h, frame]) => {
        const load = (src) => new Promise((ok, fail) => {
            const image = new Image();
            image.onload = () => ok(image);
            image.onerror = fail;
            image.src = src;
        });
        const out = document.createElement('canvas');
        out.width = w;
        out.height = h;
        const ctx = out.getContext('2d');

        const top = (anim) => ROWS[anim][0] * frame, height = (anim) => ROWS[anim][1] * frame;

        for (const layer of layers.filter((l) => l.under)) ctx.drawImage(await load(layer.url), 0, top(layer.anim));
        ctx.drawImage(await load(base), 0, 0);
        for (const row of rows) {
            ctx.clearRect(0, top(row.anim), w, height(row.anim));
            ctx.drawImage(await load(row.sheet), 0, top(row.anim), w, height(row.anim), 0, top(row.anim), w, height(row.anim));
        }
        for (const layer of layers.filter((l) => !l.under)) ctx.drawImage(await load(layer.url), 0, top(layer.anim));

        return out.toDataURL('image/png');
    }, [base, rows, layers, ROWS, SHEET_WIDTH, SHEET_HEIGHT, FRAME]);
}


for (const name of names) {
    const recipe = recipes[name];
    if (!recipe) { console.error(name + ': нет рецепта'); failed = true; continue; }

    // Служебные поля рецепта начинаются с "_", остальное - части генератора
    const parts = Object.fromEntries(Object.entries(recipe).filter(([key]) => !key.startsWith('_')));
    const credits = [];
    let sheet;

    if (recipe._base) {
        // Готовый лист из base/, авторы - в credits/<моб>.base.txt
        sheet = fileUrl(path.join(import.meta.dirname, recipe._base));
        const baseCredits = path.join(CREDITS_DIR, name + '.base.txt');
        if (fs.existsSync(baseCredits)) credits.push(fs.readFileSync(baseCredits, 'utf8'));
    }
    else {
        const main = await renderParts(name, parts);
        sheet = main.sheet;
        credits.push(main.credits);
    }

    // _rows: {анимация: {части}} - эти ряды из персонажа с замененными частями (например, посох для каста)
    const rows = [];
    for (const [anim, override] of Object.entries(recipe._rows || {})) {
        const variant = await renderParts(name, {...parts, ...override});
        rows.push({anim, sheet: variant.sheet});
        credits.push(variant.credits);
    }

    // _layers: {анимация: [файлы из spritesheets генератора]} - для готовых листов; "background" - под персонажем
    const layers = [];
    for (const [anim, files] of Object.entries(recipe._layers || {})) {
        for (const file of files) {
            layers.push({anim, under: file.includes('/background/'), url: fileUrl(path.join(GENERATOR, 'spritesheets', file))});
        }
        if (recipe._layersCredits) credits.push(recipe._layersCredits);
    }

    if (rows.length || layers.length) sheet = await compose(sheet, rows, layers);

    fs.writeFileSync(path.join(OUT_DIR, name + '.png'), Buffer.from(sheet.split(',')[1], 'base64'));
    // Блок авторов начинается со строки файла без отступа; одинаковые блоки из разных листов - один раз
    const blocks = credits.flatMap((c) => c.trim().split(/\n+(?=\S)/)).map((b) => b.trim());
    fs.writeFileSync(path.join(CREDITS_DIR, name + '.txt'), [...new Set(blocks)].join('\n\n') + '\n');

    console.log(name + ': ok');
}

await browser.close();

// Общий файл авторов рядом с листами: части LPC требуют указания авторства
// comp_wolf собирает render-wolf.mjs
const all = [...Object.keys(recipes), 'comp_wolf'].filter((k) => fs.existsSync(path.join(CREDITS_DIR, k + '.txt')))
    .map((k) => '=== ' + k + '.png ===\n\n' + fs.readFileSync(path.join(CREDITS_DIR, k + '.txt'), 'utf8').trim())
    .join('\n\n');
fs.writeFileSync(path.join(OUT_DIR, 'CREDITS-mobs.txt'),
    'Листы собраны из частей Universal LPC Spritesheet Character Generator\n' +
    'https://github.com/LiberatedPixelCup/Universal-LPC-Spritesheet-Character-Generator\n\n' + all + '\n');

process.exit(failed ? 1 : 0);
