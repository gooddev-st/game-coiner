/**
 * Подложки миникарты для карт комнат (file: в serversrc/server_engine/rooms.js): static/maps/<map>.json -> static/maps/minimap/<map>.png
 * Рисует headless Chrome той же отрисовкой, что в игре (clientsrc/minimap-render.js, собирается webpack вместе с клиентом).
 * Пересоздает PNG, только если карта новее картинки; --force - все.
 * Запуск: node tools/minimap/minimap.mjs [--force]; Chrome - из CHROME или стандартного пути на Маке
 */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import os from 'node:os';
import {execFile} from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '../..'),
    STATIC = path.join(ROOT, 'static'),
    MAPS = path.join(STATIC, 'maps'),
    OUT = path.join(MAPS, 'minimap'),
    PAGE = path.join(import.meta.dirname, 'render.html'),
    BUNDLE = path.join(STATIC, 'js', 'minimap-render.js'),
    ROOMS = path.join(ROOT, 'serversrc', 'server_engine', 'rooms.js'),
    CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const TYPES = {'.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png'};

const force = process.argv.includes('--force');

if (!fs.existsSync(BUNDLE)) {
    console.error('Нет ' + BUNDLE + ': сначала собери клиент (webpack)');
    process.exit(1);
}
fs.mkdirSync(OUT, {recursive: true});

// Только карты, которые стоят в комнатах
const used = [...fs.readFileSync(ROOMS, 'utf8').matchAll(/\bfile:\s*'([^']+\.json)'/g)].map((m) => m[1]);

const maps = used.filter((file) => {
    const png = path.join(OUT, file.replace(/\.json$/, '.png'));
    return force || !fs.existsSync(png) || fs.statSync(png).mtimeMs < fs.statSync(path.join(MAPS, file)).mtimeMs;
});

if (!maps.length) {
    console.log('Все подложки свежие');
    process.exit(0);
}

// static/ - корень, как у игры (карты, тайлы, бандл); страница рисования - из tools
const server = http.createServer((req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0]),
        file = url === '/render.html' ? PAGE : path.join(STATIC, path.normalize(url));

    if (!file.startsWith(STATIC) && file !== PAGE || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        res.writeHead(404);
        res.end();
        return;
    }
    res.writeHead(200, {'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream'});
    fs.createReadStream(file).pipe(res);
});

// Chrome - асинхронно: сервер в этом же процессе должен отвечать ему
function render(url, profile) {
    return new Promise((resolve) => {
        execFile(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--user-data-dir=' + profile,
            '--virtual-time-budget=30000', '--dump-dom', url],
        {maxBuffer: 64 * 1024 * 1024, timeout: 90 * 1000}, (err, stdout) => resolve(stdout ? stdout.toString() : ''));
    });
}

server.listen(0, '127.0.0.1', async () => {
    const port = server.address().port,
        // Отдельный профиль: не мешаем открытому Chrome пользователя
        profile = fs.mkdtempSync(path.join(os.tmpdir(), 'minimap-chrome-'));
    let failed = 0;

    for (const file of maps) {
        const url = 'http://127.0.0.1:' + port + '/render.html?map=' + encodeURIComponent(file),
            dom = await render(url, profile);

        const png = dom.match(/data-png="data:image\/png;base64,([^"]+)"/),
            done = /<title>done<\/title>/.test(dom);

        if (!png) {
            console.error('✗ ' + file + ': Chrome не отдал картинку');
            failed++;
            continue;
        }
        const out = path.join(OUT, file.replace(/\.json$/, '.png'));
        fs.writeFileSync(out, Buffer.from(png[1], 'base64'));
        console.log((done ? '✓ ' : '? не все тайлы загрузились: ') + path.relative(ROOT, out));
    }

    server.close();
    fs.rmSync(profile, {recursive: true, force: true});
    process.exit(failed ? 1 : 0);
});
