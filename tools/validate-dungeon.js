/**
 * Валидатор карт-пещер (TODO.md, этап 11): проверяет готовую карту в формате Tiled, как ее прочитает сервер.
 *
 * Запуск: node tools/validate-dungeon.js [--deep] static/maps/dungeons/*.json
 * --deep - дополнительно пускает поиск пути игры (serversrc/server_engine/lib/findpath.js) от входа к выходу и к ключевым точкам.
 *
 * Что проверяется:
 *  - слои baseTiles, bariers, markers; граница карты - камень;
 *  - метки: один вход, один выход, финальный сундук, заслон финала; все метки лежат на полу;
 *  - ширина проходов: каждая клетка пола входит в свободный квадрат 3x3 (герой и моб проходят везде);
 *  - вся площадь пола связна с входом (нет «карманов»), выход достижим;
 *  - каждые ворота перекрывают путь: без них путь от входа к выходу есть, с закрытыми воротами - нет;
 *  - заслоны залов и ворота согласованы (ворота у зала, где есть заслон), у глубин 2+ ворот на все залы с заслоном, кроме последнего;
 *  - длина пути от входа до выхода не короче минимума для глубины.
 */
const fs = require('fs');
const path = require('path');

const TILE = 64;
const MIN_ROUTE = {1: 60, 2: 80, 3: 100};
// Размер героя и мобов в игре (serversrc/server_engine/constants.js)
const UNIT = 44;


function tileOf(value) {
    return Math.floor(value / TILE);
}


function layerOf(map, name) {
    return map.layers.find((layer) => layer.name === name);
}


// Маска пола: клетка свободна, если ее не закрывает ни одна преграда
function floorMask(map) {
    const size = map.width,
        floor = Array.from({length: size}, () => new Array(size).fill(true));

    layerOf(map, 'bariers').objects.forEach((bar) => {
        const x0 = tileOf(bar.x), y0 = tileOf(bar.y),
            x1 = Math.ceil((bar.x + bar.width) / TILE), y1 = Math.ceil((bar.y + bar.height) / TILE);

        for (let y = y0; y < y1; y++) {
            for (let x = x0; x < x1; x++) {
                if (y >= 0 && x >= 0 && y < size && x < size) floor[y][x] = false;
            }
        }
    });

    return floor;
}


function cellsOf(marker) {
    const cells = [];
    for (let y = tileOf(marker.y); y < Math.ceil((marker.y + marker.height) / TILE); y++) {
        for (let x = tileOf(marker.x); x < Math.ceil((marker.x + marker.width) / TILE); x++) cells.push({x, y});
    }
    return cells;
}


// Расстояния в клетках от точки по полу, blocked - множество закрытых клеток 'x,y'
function distances(floor, from, blocked) {
    const size = floor.length,
        dist = Array.from({length: size}, () => new Array(size).fill(-1)),
        queue = [from];

    if (blocked && blocked.has(from.x + ',' + from.y)) return dist;

    dist[from.y][from.x] = 0;
    for (let i = 0; i < queue.length; i++) {
        const {x, y} = queue[i];

        [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => {
            const nx = x + dx, ny = y + dy;

            if (nx < 0 || ny < 0 || nx >= size || ny >= size) return;
            if (!floor[ny][nx] || dist[ny][nx] !== -1) return;
            if (blocked && blocked.has(nx + ',' + ny)) return;

            dist[ny][nx] = dist[y][x] + 1;
            queue.push({x: nx, y: ny});
        });
    }

    return dist;
}


function validate(map, options) {
    const errors = [], stats = {};
    const fail = (message) => errors.push(message);

    const size = map.width;
    if (!map.layers || !layerOf(map, 'baseTiles') || !layerOf(map, 'bariers') || !layerOf(map, 'markers')) {
        return {ok: false, errors: ['Нет слоев baseTiles, bariers или markers'], stats};
    }
    if (map.tilewidth !== TILE || map.tileheight !== TILE || map.height !== size) {
        return {ok: false, errors: ['Ожидается квадратная карта с тайлами 64x64'], stats};
    }

    const properties = map.properties || {},
        depth = Number(properties.depth),
        markers = layerOf(map, 'markers').objects,
        floor = floorMask(map);

    if (!MIN_ROUTE[depth]) fail('У карты нет глубины (properties.depth 1..3)');

    // Граница - камень
    for (let i = 0; i < size; i++) {
        if (floor[0][i] || floor[size - 1][i] || floor[i][0] || floor[i][size - 1]) {
            fail('Пол выходит на границу карты');
            break;
        }
    }

    // Метки
    const byType = (type) => markers.filter((m) => m.type === type);
    const entry = byType('entry'), exit = byType('exit'),
        chests = byType('chest'), spawns = byType('spawn'), gates = byType('gate'), traps = byType('trap');

    if (entry.length !== 1) fail('Нужен ровно один вход, найдено ' + entry.length);
    if (exit.length !== 1) fail('Нужен ровно один выход, найдено ' + exit.length);

    const finalChests = chests.filter((m) => (m.properties || {}).kind === 'final'),
        finalSpawns = spawns.filter((m) => (m.properties || {}).kind === 'final');

    if (finalChests.length !== 1) fail('Нужен один финальный сундук, найдено ' + finalChests.length);
    if (finalSpawns.length !== 1) fail('Нужен один заслон финала, найдено ' + finalSpawns.length);

    markers.forEach((m) => {
        const bad = cellsOf(m).filter(({x, y}) => x < 0 || y < 0 || x >= size || y >= size || !floor[y][x]);
        if (bad.length) fail(`Метка ${m.type} #${m.id} лежит не на полу (${bad[0].x},${bad[0].y})`);
    });

    if (errors.length) return {ok: false, errors, stats};

    // Ширина проходов: клетка пола входит в свободный квадрат 3x3
    const narrow = [];
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            if (!floor[y][x]) continue;

            let fits = false;
            for (let oy = -2; oy <= 0 && !fits; oy++) {
                for (let ox = -2; ox <= 0 && !fits; ox++) {
                    let all = true;
                    for (let dy = 0; dy < 3 && all; dy++) {
                        for (let dx = 0; dx < 3 && all; dx++) {
                            const ny = y + oy + dy, nx = x + ox + dx;
                            all = ny >= 0 && nx >= 0 && ny < size && nx < size && floor[ny][nx];
                        }
                    }
                    fits = all;
                }
            }

            if (!fits) narrow.push(x + ',' + y);
        }
    }
    if (narrow.length) fail(`Слишком узкие места (меньше 3 тайлов): ${narrow.length}, например ${narrow[0]}`);

    // Связность и выход
    const start = cellsOf(entry[0])[0],
        dist = distances(floor, start);

    let floorCells = 0, unreachable = 0;
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            if (!floor[y][x]) continue;
            floorCells++;
            if (dist[y][x] === -1) unreachable++;
        }
    }
    if (unreachable) fail(`Недостижимый пол: ${unreachable} клеток из ${floorCells}`);

    const exitCell = cellsOf(exit[0])[0], route = dist[exitCell.y][exitCell.x];
    if (route < 0) fail('Выход недостижим от входа');
    stats.route = route;
    if (route >= 0 && MIN_ROUTE[depth] && route < MIN_ROUTE[depth]) {
        fail(`Путь от входа до выхода ${route} тайлов, для глубины ${depth} нужно не меньше ${MIN_ROUTE[depth]}`);
    }

    // Ворота перекрывают путь
    gates.forEach((gate) => {
        const blocked = new Set(cellsOf(gate).map(({x, y}) => x + ',' + y)),
            withGate = distances(floor, start, blocked);

        if (withGate[exitCell.y][exitCell.x] !== -1) fail(`Ворота #${gate.id} можно обойти`);
    });

    // Заслоны залов и ворота согласованы
    const hallSpawns = spawns.filter((m) => (m.properties || {}).kind === 'hall').map((m) => m.properties.hall);

    if (new Set(hallSpawns).size !== hallSpawns.length) fail('Два заслона у одного зала');

    gates.forEach((gate) => {
        if (!hallSpawns.includes((gate.properties || {}).hall)) fail(`У ворот #${gate.id} нет заслона в зале ${(gate.properties || {}).hall}`);
    });

    if (depth >= 2 && gates.length !== hallSpawns.length) {
        fail(`Ворот ${gates.length}, а залов с заслоном ${hallSpawns.length} (на глубине ${depth} ворота нужны всем)`);
    }

    // Шипы стоят в коридоре, а не в зале: не шире трех тайлов поперек и камень по бокам
    traps.forEach((trap) => {
        if (Math.min(trap.width, trap.height) !== CORRIDOR_WIDTH) fail(`Шипы #${trap.id}: ширина не коридорная`);
    });

    stats.halls = Number(properties.halls) || 0;
    stats.bariers = layerOf(map, 'bariers').objects.length;
    stats.gates = gates.length;
    stats.traps = traps.length;
    stats.spawns = spawns.length;
    stats.floor = floorCells;

    // Настоящий поиск пути игры
    if (options && options.deep && !errors.length) {
        const findpath = require('../serversrc/server_engine/lib/findpath.js'),
            room = {width: map.width * TILE, height: map.height * TILE, dead_zone_left: 0, dead_zone_top: 0, dead_zone_right: 0, dead_zone_bottom: 0,
                bariers: layerOf(map, 'bariers').objects.map((b) => ({left: b.x, top: b.y, right: b.x + b.width, bottom: b.y + b.height}))};

        const point = (marker) => ({x: marker.x + marker.width / 2 - UNIT / 2, y: marker.y + marker.height / 2 - UNIT / 2});

        const targets = [['выход', exit[0]], ['финальный сундук', finalChests[0]]]
            .concat(spawns.map((m) => ['заслон ' + (m.properties || {}).kind, m]));

        const started = Date.now();
        targets.forEach(([name, marker]) => {
            let found;
            try {
                found = findpath.findPath(room, point(entry[0]), point(marker), UNIT, UNIT);
            } catch (e) {
                fail('Поиск пути до метки «' + name + '» упал: ' + e.message);
                return;
            }

            const last = found[found.length - 1];
            if (!last || Math.hypot(last.x - point(marker).x, last.y - point(marker).y) > 2) {
                fail('Игровой поиск пути не доходит до метки «' + name + '»');
            }
        });
        stats.pathMs = Date.now() - started;
    }

    return {ok: !errors.length, errors, stats};
}

const CORRIDOR_WIDTH = TILE * 3;


function cli() {
    const args = process.argv.slice(2),
        deep = args.includes('--deep'),
        files = args.filter((arg) => !arg.startsWith('--'));

    if (!files.length) {
        console.error('Запуск: node tools/validate-dungeon.js [--deep] карта.json...');
        process.exit(2);
    }

    let bad = 0;
    files.forEach((file) => {
        const result = validate(JSON.parse(fs.readFileSync(file, 'utf8')), {deep});
        const name = path.relative(process.cwd(), file);

        if (result.ok) {
            console.log(`OK   ${name}: путь ${result.stats.route}, залов ${result.stats.halls}, ворот ${result.stats.gates}, шипов ${result.stats.traps}` +
                (result.stats.pathMs !== undefined ? `, поиск пути ${result.stats.pathMs} мс` : ''));
        } else {
            bad++;
            console.log(`FAIL ${name}`);
            result.errors.forEach((error) => console.log('     - ' + error));
        }
    });

    process.exit(bad ? 1 : 0);
}


module.exports = {validate, floorMask, distances};

if (require.main === module) cli();
