/**
 * Арены хранителей пределов (этап 22): три маленькие карты с заданной формой, тайлы и декор - как у пещер.
 * Запуск: node tools/generate-arenas.js (пишет static/maps/arenas/*.json)
 */
const fs = require('fs');
const path = require('path');
const {buildMap, TILE} = require('./generate-dungeon.js');
const {decorate} = require('./decorate-dungeon.js');

const BORDER = 3; // камень слева и справа от самого широкого ряда

// '.' - пол, '#' - камень, L - левый верхний угол лавы 3x3, G - место хранителя, E - левый верхний угол входа 2x2
const ARENAS = {
    crypt: [
        '...........',
        '...........',
        '..#..G..#..',
        '...........',
        '...........',
        '...........',
        '...........',
        '..#.....#..',
        '...........',
        '...........',
        '....E......',
        '...........',
        '...........',
    ],
    lair: [
        '###.....###',
        '##.......##',
        '#....G....#',
        '#.........#',
        '.........#.',
        '...........',
        '...........',
        '.#.........',
        '...........',
        '#.........#',
        '#...E.....#',
        '##.......##',
        '###.....###',
    ],
    dark: [
        '##.......##',
        '#.........#',
        'L....G..L..',
        '...........',
        '...........',
        '...........',
        '...........',
        '...........',
        '...........',
        '...........',
        'L...E...L..',
        '#.........#',
        '##.......##',
    ],
};


function build(name, rows, seed) {
    const size = Math.max(rows.length, rows[0].length) + BORDER * 2,
        left = Math.floor((size - rows[0].length) / 2),
        top = Math.floor((size - rows.length) / 2),
        mask = Array.from({length: size}, () => new Array(size).fill(false)),
        markers = [],
        lava = [];

    const add = (type, x, y, side) => markers.push({
        id: markers.length + 1, name: type, type, x: x * TILE, y: y * TILE, width: side * TILE, height: side * TILE,
        rotation: 0, visible: true, properties: {},
    });

    rows.forEach((row, r) => [...row].forEach((char, c) => {
        const x = left + c, y = top + r;
        if (char !== '#') mask[y][x] = true;
        if (char === 'G') add('guardian', x, y, 1);
        if (char === 'E') add('entry', x, y, 2);
        if (char === 'L') lava.push({x, y, w: 3, h: 3});
    }));

    // depth 3 - декор без луж посреди арены
    const map = buildMap(mask, markers, markers.length + 1, {depth: 3, arena: name}, lava);

    return decorate(map, seed);
}


const dir = path.join(__dirname, '../static/maps/arenas');
fs.mkdirSync(dir, {recursive: true});

Object.entries(ARENAS).forEach(([name, rows], index) => {
    fs.writeFileSync(path.join(dir, name + '.json'), JSON.stringify(build(name, rows, index + 1)));
    console.log('static/maps/arenas/' + name + '.json');
});
