/**
 * Предсказание движения своего героя: идет по тапу и клавишам сразу, не дожидаясь сервера.
 * Путь и столкновения считает тот же код, что на сервере; сервер главный - разошлись, герой возвращается к нему
 */

import events from '../../events.js'
import linkQuality from '../../linkquality.js'
import findpath from '../../../serversrc/server_engine/lib/findpath.js'
import collisions from '../../../serversrc/server_engine/lib/collisions.js'


export default {start, setRoom, setWalls, openGate, frame, enabled, setEnabled};

const KEY = 'coiner_prediction',
    DIRECTIONS = ['left', 'up', 'right', 'down'],
    ATTACKS = ['slash', 'shoot', 'thrust'],
    // Серверное положение - это наше недавнее: сколько храним пройденное, мс (с запасом на большой пинг)
    HISTORY = 4000,
    // Расхождение с пройденным, которое не правим, и сумма поправки, после которой сразу ставим героя как на сервере, px
    TOLERANCE = 12,
    SNAP = 120,
    // За сколько поправка плавно гасится, с
    CORRECTION_TIME = 0.4,
    // Сервер столько не двигает героя, хотя мы идем: путь у него другой или его нет, мс (плюс запас на пинг)
    SERVER_STILL = 800,
    // Кадр дольше - вкладка была скрыта: начинаем с серверного положения, с
    FRAME_GAP = 0.25,
    // В комнатах с большим числом препятствий путь считаем только по ближним: иначе телефон замирает
    MANY_BARIERS = 150,
    AREA_MARGIN = 200,
    AREA_GRID = 256;

let started = false,
    room = null,
    // Препятствия комнаты, невидимые стены от сервера и открытые ворота пещеры
    baseBariers = [],
    walls = [],
    gates = [],
    openedGates = {},
    wallsKey = '',
    pos = null,
    path = [],
    pressed = {},
    history = [],
    direction = 'south',
    server = null,
    serverMoved = 0,
    pathStarted = 0,
    // Остаток поправки к предсказанному положению: гасим плавно, не тянем каждый кадр к старой точке
    correctionX = 0,
    correctionY = 0,
    area = null,
    last = 0;


function start() {
    if (started) return;
    started = true;

    events.on('hero-target', onTarget);
    events.on('keydown', (_, name) => { if (DIRECTIONS.includes(name)) pressed[name] = true; });
    events.on('keyup', (_, name) => { delete pressed[name]; });
    events.on('controllerReset', () => { pressed = {}; path = []; });
}


function enabled() {
    try { return localStorage.getItem(KEY) === 'on'; } catch (e) { return false; }
}


function setEnabled(value) {
    try { localStorage.setItem(KEY, value ? 'on' : 'off'); } catch (e) {}
    reset();
}


function parseBariers(flat) {
    const list = [];
    for (let i = 0; flat && i < flat.length; i += 4) {
        list.push({left: flat[i], top: flat[i + 1], right: flat[i + 2], bottom: flat[i + 3]});
    }
    return list;
}


// Комната из события «change»: препятствия, невидимые стены и мертвые зоны
function setRoom(settings, hiddenWalls) {
    const flat = settings.bariers;
    baseBariers = parseBariers(flat);
    walls = parseBariers(hiddenWalls);
    wallsKey = (hiddenWalls || []).join();
    gates = (settings.dungeon && settings.dungeon.gates) || [];
    openedGates = {};
    gates.forEach((gate) => { if (gate.open) openedGates[gate.id] = true; });

    area = null;
    room = flat ? {
        bariers: [],
        width: settings.width,
        height: settings.height,
        dead_zone_left: settings.dead_zone[0],
        dead_zone_top: settings.dead_zone[1],
        dead_zone_right: settings.dead_zone[2],
        dead_zone_bottom: settings.dead_zone[3],
    } : null;
    refreshBariers();
    reset();
}


// Невидимые стены от сервера: закрытый вход в пещеру, запертые ворота
function setWalls(hiddenWalls) {
    const flat = hiddenWalls || [],
        key = flat.join();
    if (key === wallsKey) return;
    wallsKey = key;
    walls = parseBariers(flat);
    refreshBariers();
}


// Ворота пещеры открылись: убираем их препятствие
function openGate(id) {
    if (openedGates[id]) return;
    openedGates[id] = true;
    refreshBariers();
}


function refreshBariers() {
    if (!room) return;

    const opened = gates.filter((gate) => openedGates[gate.id]),
        keep = (bar) => opened.every((gate) => Math.abs(bar.left - gate.x) > 0.5 || Math.abs(bar.top - gate.y) > 0.5 ||
            Math.abs(bar.right - (gate.x + gate.width)) > 0.5 || Math.abs(bar.bottom - (gate.y + gate.height)) > 0.5);

    room.bariers = baseBariers.filter(keep).concat(walls);
    area = null;
    findpath.invalidate(room);
}


function reset() {
    pos = null;
    path = [];
    history = [];
    correctionX = 0;
    correctionY = 0;
}


function onTarget(_, target) {
    if (!pos || !room) return;

    const finish = {x: target.x - pos.width / 2, y: target.y + pos.height / 2};

    if (!path.length) pathStarted = performance.now();
    path = findpath.findPath(around(pos, finish), pos, finish, pos.width, pos.height);
}


// Комната только с препятствиями вокруг отрезка; граф пути кешируется по объекту
function around(from, to) {
    if (room.bariers.length <= MANY_BARIERS) return room;

    const low = (a, b) => Math.floor((Math.min(a, b) - AREA_MARGIN) / AREA_GRID) * AREA_GRID,
        high = (a, b) => Math.ceil((Math.max(a, b) + AREA_MARGIN) / AREA_GRID) * AREA_GRID,
        left = low(from.x, to.x),
        right = high(from.x, to.x),
        top = low(from.y, to.y),
        bottom = high(from.y, to.y),
        key = [left, right, top, bottom].join();

    if (!area || area.key !== key) {
        const bariers = room.bariers.filter((it) => it.right > left && it.left < right && it.bottom > top && it.top < bottom);
        area = {key: key, room: Object.assign({}, room, {bariers: bariers})};
    }

    return area.room;
}


/**
 * Раз в кадр после интерполяции: ставит героя в предсказанное положение
 */
function frame(unit) {
    const now = performance.now(),
        dt = (now - last) / 1000,
        data = unit && unit.data;
    last = now;

    if (!room || !data || unit.dying || !enabled() || !events.isConnected() || !(data.speed > 0) || data.health <= 0) {
        reset();
        return;
    }

    if (!pos || dt > FRAME_GAP || Math.hypot(data.x - server.x, data.y - server.y) > SNAP) {
        reset();
        pos = {x: data.x, y: data.y, width: data.width, height: data.height};
        server = {x: data.x, y: data.y};
        serverMoved = now;
        return;
    }

    let serverNew = false;
    if (data.x !== server.x || data.y !== server.y) {
        server = {x: data.x, y: data.y};
        serverMoved = now;
        serverNew = true;
    }

    applyCorrection(dt);

    const from = {x: pos.x, y: pos.y};
    step(data.speed * dt);

    const dx = pos.x - from.x,
        dy = pos.y - from.y,
        moving = Math.hypot(dx, dy) > 0.1;

    if (moving) {
        direction = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'east' : 'west') : (dy > 0 ? 'south' : 'north');
    }

    reconcile(now, dt, serverNew);

    unit.x = pos.x;
    unit.y = pos.y;

    // Удар решает сервер: его позу и направление не трогаем
    if (!ATTACKS.includes(unit.state)) {
        if (moving) {
            unit.state = 'run';
            unit.direction = direction;
        }
        else {
            unit.state = 'default';
        }
    }
}


function step(distance) {
    const {x, y} = pos;

    const keyX = (pressed.right ? 1 : 0) - (pressed.left ? 1 : 0),
        keyY = (pressed.down ? 1 : 0) - (pressed.up ? 1 : 0);

    // Стоим - столкновения не считаем: иначе они мешают вернуться к серверному положению
    if (!keyX && !keyY && !path.length) return;

    if (keyX || keyY) {
        const scale = keyX && keyY ? Math.SQRT1_2 : 1;
        path = [];
        pos.x += keyX * distance * scale;
        pos.y += keyY * distance * scale;
    }
    else {
        while (path.length && distance > 0) {
            const dx = path[0].x - pos.x,
                dy = path[0].y - pos.y,
                length = Math.hypot(dx, dy);

            if (length <= distance) {
                pos.x = path[0].x;
                pos.y = path[0].y;
                distance -= length;
                path.shift();
            }
            else {
                pos.x += dx * distance / length;
                pos.y += dy * distance / length;
                distance = 0;
            }
        }
    }

    for (const barier of room.bariers) {
        if (collisions.touchBar(pos, barier)) collisions.correctBarTouch(pos, barier);
    }
    collisions.correctByRoomBorder(pos, room);

    // Как на сервере: уперлись и не сдвинулись на пиксель - путь сброшен
    if (path.length && Math.floor(pos.x) === Math.floor(x) && Math.floor(pos.y) === Math.floor(y)) path = [];
}


// Остаток поправки тратим равномерно за CORRECTION_TIME, затем столкновения поправят путь
function applyCorrection(dt) {
    if (!correctionX && !correctionY) return;

    const k = Math.min(1, dt / CORRECTION_TIME),
        shiftX = correctionX * k,
        shiftY = correctionY * k;

    pos.x += shiftX;
    pos.y += shiftY;
    correctionX -= shiftX;
    correctionY -= shiftY;

    // Пройденное смещается вместе с героем: сервер сравниваем с путем целиком, а не со старой точкой
    for (const point of history) {
        point.x += shiftX;
        point.y += shiftY;
    }

    if (Math.abs(correctionX) < 0.05 && Math.abs(correctionY) < 0.05) {
        correctionX = 0;
        correctionY = 0;
    }
}


function reconcile(now, dt, serverNew) {
    const idle = !path.length && !Object.keys(pressed).length,
        // На большом пинге сервер может не слать движение дольше: путь не сбрасываем, пока он не замолчит надолго
        stillLimit = Math.max(SERVER_STILL, (linkQuality.getRtt() || 0) * 2 + 400),
        still = now - serverMoved;

    if (!idle && still > stillLimit && now - pathStarted > stillLimit) {
        path = [];
        correctionX = 0;
        correctionY = 0;
    }

    // Ближайшая к серверу точка пройденного - это наше положение в момент серверного снимка
    if (serverNew && history.length) {
        let near = history[0],
            error = Infinity;
        for (const point of history) {
            const d = Math.hypot(server.x - point.x, server.y - point.y);
            if (d < error) {
                error = d;
                near = point;
            }
        }

        if (error > SNAP) {
            pos.x = server.x;
            pos.y = server.y;
            correctionX = 0;
            correctionY = 0;
            path = [];
            history = [];
        }
        else if (error > TOLERANCE) {
            // Запоминаем разницу целиком и гасим ее плавно: герой не идет назад каждый кадр
            correctionX = server.x - near.x;
            correctionY = server.y - near.y;
        }
        else {
            // Сервер почти совпал - старую поправку не тратим, иначе она уведет героя мимо
            correctionX = 0;
            correctionY = 0;
        }
    }

    // Оба стоят: доводим до серверного положения
    if (idle && still > 200) {
        const k = Math.min(1, dt * 10);
        pos.x += (server.x - pos.x) * k;
        pos.y += (server.y - pos.y) * k;
        correctionX = 0;
        correctionY = 0;
    }

    history.push({t: now, x: pos.x, y: pos.y});
    while (history[0].t < now - HISTORY) history.shift();
}
