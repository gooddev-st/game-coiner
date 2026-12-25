/**
 * Сборка прозрачных слоёв экипировки героев (шлем, броня, оружие, классовые головные уборы и оружие без вещи).
 * Генератор должен быть запущен локально: npx vite --port 5179 в ../game-coiner-resources/lpc-generator
 * Запуск: node render-equip.mjs [имя ...]
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const GENERATOR = process.env.LPC_GENERATOR || path.resolve(import.meta.dirname, '../../../game-coiner-resources/lpc-generator');
const URL = process.env.LPC_URL || 'http://localhost:5179/';
const OUT_DIR = path.resolve(import.meta.dirname, '../../static/i/lpc/equip');
const CREDITS_FILE = path.resolve(import.meta.dirname, '../../static/i/lpc/equip/CREDITS.txt');
const SHEET_WIDTH = 832, SHEET_HEIGHT = 1344;

const { chromium } = createRequire(path.join(GENERATOR, 'package.json'))('playwright');
const config = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'equip.json'), 'utf8'));

const toHash = (parts) => Object.entries(parts)
    .map(([key, value]) => encodeURIComponent(key) + '=' + encodeURIComponent(value.replace(/ /g, '_')))
    .join('&');

const list = [];
const add = (name, parts) => list.push({name, parts});
const RARITIES = ['common', 'rare', 'epic'];
const SEXES = ['male', 'female'];

for (const klass of Object.keys(config.default_head)) add('default_head_' + klass, config.default_head[klass]);
for (const klass of Object.keys(config.default_weapon)) add('default_weapon_' + klass, config.default_weapon[klass]);

for (const rarity of RARITIES) for (const tier of ['0', '1']) {
    add('helmet_' + rarity + '_' + tier, config.helmet[rarity][tier]);
    for (const sex of SEXES) add('armor_' + sex + '_' + rarity + '_' + tier, Object.assign({sex}, config.armor[rarity][tier]));
    for (const klass of Object.keys(config.weapon)) add('weapon_' + klass + '_' + rarity + '_' + tier, config.weapon[klass][rarity][tier]);
}

const only = process.argv.slice(2);
const selected = only.length ? list.filter((it) => only.includes(it.name)) : list;
if (!selected.length) { console.error('нечего собирать'); process.exit(1); }

fs.mkdirSync(OUT_DIR, {recursive: true});

const browser = await chromium.launch({channel: 'chrome'});
const page = await browser.newPage({acceptDownloads: true});
let failed = false;
const credits = [];

async function render(name, parts) {
    const hash = toHash(parts);
    await page.goto('about:blank');
    await page.goto(URL + '?debug=false#' + hash, {waitUntil: 'networkidle'});
    await page.waitForFunction(() => window.canvasRenderer && window.canvasRenderer.canvas);

    let previous = '';
    for (let i = 0; i < 20; i++) {
        await page.waitForTimeout(400);
        const current = await page.evaluate(() => window.canvasRenderer.canvas.toDataURL().length + ':' + location.hash);
        if (current === previous) break;
        previous = current;
    }

    const resolved = Object.fromEntries(new URLSearchParams((await page.evaluate(() => location.hash)).slice(1)));
    const missing = Object.keys(parts).filter((key) => key !== 'sex' && !resolved[key]);
    const changed = Object.keys(parts).filter((key) => key !== 'sex' && resolved[key] && resolved[key] !== parts[key].replace(/ /g, '_'));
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

    fs.writeFileSync(path.join(OUT_DIR, name + '.png'), Buffer.from(sheet.split(',')[1], 'base64'));

    try {
        const [download] = await Promise.all([
            page.waitForEvent('download', {timeout: 5000}),
            page.evaluate(() => [...document.querySelectorAll('#download-buttons button')].find((b) => b.textContent.includes('Credits (TXT)')).click()),
        ]);
        const tmp = path.join(OUT_DIR, '.tmp-credits.txt');
        await download.saveAs(tmp);
        credits.push(fs.readFileSync(tmp, 'utf8'));
        fs.unlinkSync(tmp);
    }
    catch (e) {
        console.error(name + ': кредиты не скачались: ' + e.message);
        failed = true;
    }
}

for (const item of selected) {
    await render(item.name, item.parts);
    console.log(item.name + ': ok');
}

await browser.close();

if (!only.length) {
    const blocks = credits.flatMap((c) => c.trim().split(/\n+(?=\S)/)).map((b) => b.trim());
    fs.writeFileSync(CREDITS_FILE,
        'Слои экипировки собраны из частей Universal LPC Spritesheet Character Generator\n' +
        'https://github.com/LiberatedPixelCup/Universal-LPC-Spritesheet-Character-Generator\n\n' +
        [...new Set(blocks)].join('\n\n') + '\n');
}

process.exit(failed ? 1 : 0);
