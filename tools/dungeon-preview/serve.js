#!/usr/bin/env node
/**
 * Страница просмотра карт пещер: node tools/dungeon-preview/serve.js [порт]  ->  http://localhost:8766
 * Отдает index.html и static/ игры (карты, атлас), список карт - /api/maps. В игру и на прод не попадает.
 */
const http = require('http');
const fs = require('fs');
const path = require('path');

const STATIC = path.resolve(__dirname, '../../static');
const PAGE = path.join(__dirname, 'index.html');
const MAPS = path.join(STATIC, 'maps/dungeons');
const port = Number(process.argv[2]) || 8766;
const TYPES = {'.html': 'text/html; charset=utf-8', '.json': 'application/json', '.png': 'image/png'};

http.createServer((req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0]);
    res.setHeader('Cache-Control', 'no-store');

    if (url === '/api/maps') {
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify(fs.readdirSync(MAPS).filter((f) => f.endsWith('.json')).sort()));
        return;
    }

    const file = url === '/' ? PAGE : path.join(STATIC, path.normalize(url));
    if ((file !== PAGE && !file.startsWith(STATIC + path.sep)) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        res.writeHead(404);
        res.end();
        return;
    }
    res.writeHead(200, {'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream'});
    fs.createReadStream(file).pipe(res);
}).listen(port, '127.0.0.1', () => console.log('Просмотр пещер: http://localhost:' + port));
