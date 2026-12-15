/**
 * Генератор карт-пещер в формате Tiled для комнат-подземелий (TODO.md, этап 11).
 *
 * Запуск:
 *   node tools/generate-dungeon.js --depth 2 --seed 7 [--out файл] [--ascii]   одна карта
 *   node tools/generate-dungeon.js --pool [--per-depth 5] [--out-dir каталог]    пул по всем глубинам
 *
 * Форма: цепочка залов, соединенных коридорами шириной 3 тайла, плюс 1-2 тупика с маленькой камерой. Карта собирается
 * как функция от зерна (`generate(depth, seed)`), каждая карта проходит валидатор (`tools/validate-dungeon.js`);
 * неудачные зерна пропускаются.
 *
 * Слои карты: baseTiles (пол и камень), decor (пустой), bariers (камень прямоугольниками, как у остальных загружаемых комнат),
 * markers (точки для сервера: entry, exit, chest, spawn, gate, trap). Клиент должен пропускать слой markers
 * при отрисовке объектов (clientsrc/scenes/main/rooms/loadedroom.js).
 */
const fs = require('fs');
const path = require('path');
const {validate} = require('./validate-dungeon.js');

const TILE = 64;
const CORRIDOR = 3; // ширина коридора, тайлов
const MIN_GAP = 6; // минимум тайлов между залами по каждой оси (под коридор и ворота)

// Тайлы terrain_atlas.png (как в maze.json): пол из лабиринта, камень - черная пустота, а передняя грань стены (камень над
// полом) - кирпичный блок, чтобы стена читалась
const FLOOR_TILES = [640, 672];
const ROCK_TILE = 125;
const WALL_FACE_TILE = 882;

// Глубина -> размер карты (тайлов), число залов (с входным и финальным), минимум тайлов пути от входа до выхода
const DEPTHS = {
    1: {size: 56, halls: 5, minRoute: 60},
    2: {size: 64, halls: 6, minRoute: 80},
    3: {size: 72, halls: 7, minRoute: 100},
};

const MAX_ATTEMPTS = 400;


function makeRandom(seed) {
    let state = (Math.abs(Math.floor(seed)) % 2147483646) + 1;

    const random = () => {
        state = (state * 16807) % 2147483647;
        return (state - 1) / 2147483646;
    };

    return {
        random,
        int: (min, max) => min + Math.floor(random() * (max - min + 1)),
        pick: (list) => list[Math.floor(random() * list.length)],
    };
}


function emptyMask(size) {
    return Array.from({length: size}, () => new Array(size).fill(false));
}


function carve(mask, x, y, w, h) {
    for (let r = y; r < y + h; r++) {
        for (let c = x; c < x + w; c++) {
            if (r >= 0 && c >= 0 && r < mask.length && c < mask.length) mask[r][c] = true;
        }
    }
}


function rectsGap(a, b) {
    return Math.max(a.x - (b.x + b.w), b.x - (a.x + a.w), a.y - (b.y + b.h), b.y - (a.y + a.h));
}


function center(hall) {
    return {x: hall.x + Math.floor(hall.w / 2), y: hall.y + Math.floor(hall.h / 2)};
}


function inside(hall, cell) {
    return cell.x >= hall.x && cell.x < hall.x + hall.w && cell.y >= hall.y && cell.y < hall.y + hall.h;
}


// Залы случайными прямоугольниками с зазором: сначала входной, потом финал подальше от него, потом остальные.
// Порядок обхода: от входа к ближайшему соседу, финал в конце
function layoutHalls(rng, params) {
    const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

    const place = (halls, size, accept) => {
        for (let attempt = 0; attempt < 300; attempt++) {
            const hall = {
                w: size.w, h: size.h,
                x: rng.int(3, params.size - size.w - 3),
                y: rng.int(3, params.size - size.h - 3),
            };

            if (halls.every((other) => rectsGap(hall, other) >= MIN_GAP) && accept(hall)) {
                halls.push(hall);
                return hall;
            }
        }
        return null;
    };

    const halls = [],
        start = place(halls, {w: 7, h: 7}, () => true),
        final = start && place(halls, {w: 14, h: 11}, (hall) => dist(center(hall), center(start)) >= params.size * 0.55);

    if (!final) return null;

    const middles = [];
    for (let i = 1; i < params.halls - 1; i++) {
        const hall = place(halls, {w: rng.int(9, 12), h: rng.int(7, 10)}, () => true);
        if (!hall) return null;
        middles.push(hall);
    }

    const route = [start];
    let current = start;
    while (middles.length) {
        middles.sort((a, b) => dist(center(a), center(current)) - dist(center(b), center(current)));
        current = middles.shift();
        route.push(current);
    }
    route.push(final);

    return route;
}


// Клетки центральной линии коридора от центра зала A до центра зала B: сначала по x, потом по y (или наоборот)
function corridorCells(a, b, horizontalFirst) {
    const cells = [];
    let x = a.x, y = a.y;

    const walk = (dx, dy, steps, dir) => {
        for (let i = 0; i < steps; i++) {
            x += dx;
            y += dy;
            cells.push({x, y, dir});
        }
    };

    const sx = Math.sign(b.x - a.x), sy = Math.sign(b.y - a.y);

    cells.push({x, y, dir: horizontalFirst ? 'h' : 'v'});
    if (horizontalFirst) {
        walk(sx, 0, Math.abs(b.x - a.x), 'h');
        walk(0, sy, Math.abs(b.y - a.y), 'v');
    } else {
        walk(0, sy, Math.abs(b.y - a.y), 'v');
        walk(sx, 0, Math.abs(b.x - a.x), 'h');
    }

    return cells;
}


function carveCorridor(mask, cells) {
    cells.forEach((cell) => carve(mask, cell.x - 1, cell.y - 1, CORRIDOR, CORRIDOR));
}


// Поперечное сечение коридора в клетке чистое: три клетки свободны, по бокам камень, и так же на соседних клетках вдоль
function cleanCrossSection(mask, cell, size = 1) {
    const at = (x, y) => y >= 0 && x >= 0 && y < mask.length && x < mask.length && mask[y][x];

    for (let along = -size; along <= size; along++) {
        for (let side = -2; side <= 2; side++) {
            const x = cell.dir === 'h' ? cell.x + along : cell.x + side,
                y = cell.dir === 'h' ? cell.y + side : cell.y + along,
                wantFloor = Math.abs(side) <= 1;

            if (at(x, y) !== wantFloor) return false;
        }
    }

    return true;
}


function markerRect(cell, along, side, dir) {
    // Прямоугольник along (вдоль коридора) x side (поперек) тайлов с центром в клетке
    const w = dir === 'h' ? along : side, h = dir === 'h' ? side : along;
    return {x: cell.x - Math.floor(w / 2), y: cell.y - Math.floor(h / 2), w, h};
}


function build(depth, seed) {
    const params = DEPTHS[depth];
    const rng = makeRandom(seed * 1009 + depth);

    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
        const result = tryBuild(rng, params, depth);
        if (!result) continue;

        const check = validate(result.map);
        if (!check.ok) continue;

        // Путь по настоящему поиску пути игры - один раз на карту, он тяжелый
        const deep = validate(result.map, {deep: true});
        if (deep.ok) return {map: result.map, stats: deep.stats, attempts: attempt + 1};
    }

    return null;
}


function tryBuild(rng, params, depth) {
    const halls = layoutHalls(rng, params);
    if (!halls) return null;

    const size = params.size,
        mask = emptyMask(size);

    halls.forEach((hall) => carve(mask, hall.x, hall.y, hall.w, hall.h));

    // Коридоры между соседними залами маршрута
    const corridors = [];
    for (let i = 0; i < halls.length - 1; i++) {
        const cells = corridorCells(center(halls[i]), center(halls[i + 1]), rng.random() < 0.5);
        carveCorridor(mask, cells);
        corridors.push({from: i, to: i + 1, cells});
    }

    const markers = [];
    let nextId = 1;
    const add = (type, rect, properties) => {
        markers.push({
            id: nextId++, name: type, type, x: rect.x * TILE, y: rect.y * TILE, width: rect.w * TILE, height: rect.h * TILE,
            rotation: 0, visible: true, properties: properties || {},
        });
    };

    const start = halls[0], final = halls[halls.length - 1];

    // Вход: центр первого зала
    {
        const c = center(start);
        add('entry', {x: c.x - 1, y: c.y - 1, w: 2, h: 2});
    }

    // Залы: заслоны (кроме входного)
    for (let i = 1; i < halls.length; i++) {
        const hall = halls[i];
        add('spawn', {x: hall.x + 2, y: hall.y + 2, w: hall.w - 4, h: hall.h - 4},
            {kind: i === halls.length - 1 ? 'final' : 'hall', hall: i, area: (hall.w - 4) * (hall.h - 4)});
    }

    // Коридоры: ворота у выхода из зала i, заслон и шипы на прямом участке
    corridors.forEach((corridor, i) => {
        const outside = corridor.cells
            .map((cell, index) => ({cell, index}))
            .filter(({cell}) => !inside(halls[corridor.from], cell) && !inside(halls[corridor.to], cell));

        if (depth >= 2 && i >= 1) {
            // Ворота: первая чистая клетка через 2-8 клеток от выхода из зала i (зал i запирается, пока в нем есть заслон)
            const candidate = outside.slice(2, 10).find(({cell}) => cleanCrossSection(mask, cell));
            if (!candidate) return;

            const rect = markerRect(candidate.cell, 1, CORRIDOR, candidate.cell.dir);
            add('gate', rect, {hall: corridor.from});
            corridor.gate = candidate.index;
        }
    });

    // Заслон и шипы в коридорах длиннее 12 клеток вне залов
    corridors.forEach((corridor, i) => {
        const outside = corridor.cells
            .map((cell, index) => ({cell, index}))
            .filter(({cell}) => !inside(halls[corridor.from], cell) && !inside(halls[corridor.to], cell));

        if (outside.length < 12) return;

        const free = (candidate, minGap) => corridor.gate === undefined || Math.abs(candidate.index - corridor.gate) >= minGap;

        // Заслон в коридоре - со второй глубины и в коридорах после входного зала тоже
        const guard = outside.slice(4, outside.length - 4).filter((c) => cleanCrossSection(mask, c.cell) && free(c, 4));
        if (guard.length) {
            const c = guard[Math.floor(guard.length * 0.35)];
            add('spawn', markerRect(c.cell, 3, 3, c.cell.dir), {kind: 'corridor', corridor: i, area: 9});
        }

        if (depth >= 3) {
            const traps = outside.slice(4, outside.length - 4).filter((c) => cleanCrossSection(mask, c.cell) && free(c, 4));
            if (traps.length) {
                const c = traps[Math.floor(traps.length * 0.75)];
                add('trap', markerRect(c.cell, 3, CORRIDOR, c.cell.dir), {kind: 'spikes', corridor: i});
            }
        }
    });

    // Тупики с маленькой камерой: 1-2 штуки от прямых участков коридоров
    const branchCount = rng.int(1, 2);
    let branches = 0;
    const straight = [];
    corridors.forEach((corridor) => {
        corridor.cells.forEach((cell) => {
            if (!inside(halls[corridor.from], cell) && !inside(halls[corridor.to], cell) && cleanCrossSection(mask, cell, 2)) {
                straight.push(cell);
            }
        });
    });

    for (let attempt = 0; attempt < 80 && branches < branchCount && straight.length; attempt++) {
        const cell = straight[Math.floor(rng.random() * straight.length)],
            side = rng.random() < 0.5 ? -1 : 1,
            length = rng.int(6, 9),
            // Локальные координаты: along - от центральной линии коридора наружу, cross - вдоль коридора
            toWorld = (along, cross) => cell.dir === 'h' ?
                {x: cell.x + cross, y: cell.y + side * along} :
                {x: cell.x + side * along, y: cell.y + cross};

        // Область тупика: коридор шириной 3 от along=2 до along=2+length, камера 5x5 в конце
        const region = [];
        for (let along = 2; along < 2 + length; along++) {
            for (let cross = -1; cross <= 1; cross++) region.push(toWorld(along, cross));
        }
        for (let along = 2 + length; along < 2 + length + 5; along++) {
            for (let cross = -2; cross <= 2; cross++) region.push(toWorld(along, cross));
        }

        const free = region.every(({x, y}) => x >= 2 && y >= 2 && x < size - 2 && y < size - 2 && !mask[y][x]);
        if (!free) continue;

        // Вокруг области (кольцо в 1 тайл) нет другого пола, кроме самого коридора у основания
        const set = new Set(region.map(({x, y}) => x + ',' + y));
        let touches = false;
        region.forEach(({x, y}) => {
            for (let dy = -1; dy <= 1 && !touches; dy++) {
                for (let dx = -1; dx <= 1 && !touches; dx++) {
                    const nx = x + dx, ny = y + dy;
                    if (set.has(nx + ',' + ny) || !mask[ny][nx]) continue;
                    // Допустимо только касание коридора, из которого растет тупик (в двух клетках от основания)
                    const along = cell.dir === 'h' ? (ny - cell.y) * side : (nx - cell.x) * side;
                    if (along > 1) touches = true;
                }
            }
        });
        if (touches) continue;

        region.forEach(({x, y}) => { mask[y][x] = true; });
        // Основание: клетки вплотную к коридору (along=2 уже в region; соединение через along=1 - это сам коридор)
        branches++;

        const chamberCenter = toWorld(2 + length + 2, 0);
        add('spawn', {x: chamberCenter.x - 2, y: chamberCenter.y - 2, w: 5, h: 5}, {kind: 'branch', area: 25});
        add('chest', {x: chamberCenter.x, y: chamberCenter.y, w: 1, h: 1}, {kind: 'mini'});
    }

    // Финал: сундук в центре зала, выход в самом дальнем от входа в зал углу
    {
        const c = center(final),
            arrival = corridors[corridors.length - 1].cells[corridors[corridors.length - 1].cells.length - 1],
            corners = [
                {x: final.x + 2, y: final.y + 2},
                {x: final.x + final.w - 4, y: final.y + 2},
                {x: final.x + 2, y: final.y + final.h - 4},
                {x: final.x + final.w - 4, y: final.y + final.h - 4},
            ];

        corners.sort((a, b) => Math.hypot(b.x - arrival.x, b.y - arrival.y) - Math.hypot(a.x - arrival.x, a.y - arrival.y));
        add('chest', {x: c.x, y: c.y, w: 1, h: 1}, {kind: 'final'});
        add('exit', {x: corners[0].x, y: corners[0].y, w: 2, h: 2});
    }

    return {map: buildMap(mask, markers, nextId, {depth, halls: halls.length}), halls, corridors};
}


// Прямоугольники камня: строки сливаются по вертикали, если отрезок совпадает по началу и длине
function rockRects(mask) {
    const size = mask.length, open = new Map(), rects = [];

    for (let r = 0; r <= size; r++) {
        const runs = new Map();

        if (r < size) {
            for (let c = 0; c < size;) {
                if (mask[r][c]) { c++; continue; }
                const from = c;
                while (c < size && !mask[r][c]) c++;
                runs.set(from + ':' + (c - from), {x: from, w: c - from});
            }
        }

        // Закрываем прямоугольники, которые не продолжились в этой строке
        for (const [key, rect] of open) {
            if (runs.has(key)) {
                rect.h++;
                runs.delete(key);
            } else {
                rects.push(rect);
                open.delete(key);
            }
        }

        for (const [key, run] of runs) open.set(key, {x: run.x, y: r, w: run.w, h: 1});
    }

    return rects;
}


function buildMap(mask, markers, nextId, properties) {
    const size = mask.length,
        baseTiles = [],
        floorChoice = (r, c) => FLOOR_TILES[(r * 7 + c * 13) % FLOOR_TILES.length];

    for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
            if (mask[r][c]) baseTiles.push(floorChoice(r, c));
            else baseTiles.push(r + 1 < size && mask[r + 1][c] ? WALL_FACE_TILE : ROCK_TILE);
        }
    }

    const bariers = rockRects(mask).map((rect, i) => ({
        id: nextId + i, name: '', type: '', rotation: 0, visible: true,
        x: rect.x * TILE, y: rect.y * TILE, width: rect.w * TILE, height: rect.h * TILE,
    }));

    const tileLayer = (name, data) => ({data, height: size, name, opacity: 1, type: 'tilelayer', visible: true, width: size, x: 0, y: 0});
    const objectLayer = (name, objects) => ({draworder: 'topdown', name, objects, opacity: 1, type: 'objectgroup', visible: true, x: 0, y: 0});

    const propertyTypes = (props) => Object.fromEntries(Object.entries(props).map(([k, v]) => [k, typeof v === 'number' ? 'int' : 'string']));

    return {
        height: size, width: size, infinite: false,
        layers: [
            tileLayer('baseTiles', baseTiles),
            tileLayer('decor', new Array(size * size).fill(0)),
            objectLayer('bariers', bariers),
            objectLayer('markers', markers.map((m) => Object.assign({}, m, {propertytypes: propertyTypes(m.properties)}))),
        ],
        nextobjectid: nextId + bariers.length,
        orientation: 'orthogonal', renderorder: 'left-up', tiledversion: '1.1.4',
        tileheight: TILE, tilewidth: TILE,
        properties: properties,
        propertytypes: propertyTypes(properties),
        tilesets: [{
            columns: 32, firstgid: 1, image: 'terrain_atlas.png', imageheight: 2048, imagewidth: 2048,
            margin: 0, name: 'terrain_atlas', spacing: 0, tilecount: 1024, tileheight: TILE, tilewidth: TILE,
        }],
        type: 'map', version: 1,
    };
}


/**
 * Карта-пещера заданной глубины по зерну
 * @param depth - 1..3
 * @param seed - число
 * @returns {{map, stats, attempts}|null}
 */
function generate(depth, seed) {
    if (!DEPTHS[depth]) throw new Error('Глубина ' + depth + ': допустимо ' + Object.keys(DEPTHS).join(', '));
    return build(depth, seed);
}


function ascii(map) {
    const size = map.width, base = map.layers.find((l) => l.name === 'baseTiles').data;
    const grid = [];
    for (let r = 0; r < size; r++) {
        grid.push(base.slice(r * size, (r + 1) * size).map((t) => FLOOR_TILES.includes(t) ? '.' : '#'));
    }

    // Заслоны рисуем первыми, чтобы остальные метки их не закрывали
    const markers = map.layers.find((l) => l.name === 'markers').objects,
        symbols = {entry: 'E', exit: 'X', chest: 'C', spawn: 'm', gate: 'G', trap: '^'};

    markers.sort((a, b) => (b.type === 'spawn') - (a.type === 'spawn')).forEach((m) => {
        for (let y = m.y / TILE; y < (m.y + m.height) / TILE; y++) {
            for (let x = m.x / TILE; x < (m.x + m.width) / TILE; x++) grid[y][x] = symbols[m.type];
        }
    });

    return grid.map((row) => row.join('')).join('\n');
}


function cli() {
    const args = process.argv.slice(2),
        option = (name, fallback) => args.includes(name) ? args[args.indexOf(name) + 1] : fallback;

    if (args.includes('--pool')) {
        const perDepth = Number(option('--per-depth', 5)),
            dir = option('--out-dir', path.join(__dirname, '../static/maps/dungeons'));

        fs.mkdirSync(dir, {recursive: true});

        Object.keys(DEPTHS).forEach((depth) => {
            let made = 0;
            for (let seed = 1; made < perDepth && seed < 500; seed++) {
                const result = generate(Number(depth), seed);
                if (!result) continue;

                made++;
                const file = path.join(dir, `d${depth}-${String(made).padStart(2, '0')}.json`);
                fs.writeFileSync(file, JSON.stringify(result.map));
                const s = result.stats;
                console.log(`${path.relative(process.cwd(), file)} (зерно ${seed}): путь ${s.route} тайлов, залов ${s.halls}, преград ${s.bariers}, ворот ${s.gates}, шипов ${s.traps}`);
            }
            if (made < perDepth) console.log(`Глубина ${depth}: получилось только ${made} из ${perDepth}`);
        });
        return;
    }

    const depth = Number(option('--depth', 1)), seed = Number(option('--seed', 1)),
        result = generate(depth, seed);

    if (!result) {
        console.error(`Не удалось собрать карту (глубина ${depth}, зерно ${seed})`);
        process.exit(1);
    }

    const out = option('--out');
    if (out) fs.writeFileSync(out, JSON.stringify(result.map));
    if (args.includes('--ascii')) console.log(ascii(result.map));
    console.log(JSON.stringify(result.stats) + ', попыток ' + result.attempts);
}


module.exports = {generate, ascii, DEPTHS, TILE};

if (require.main === module) cli();
