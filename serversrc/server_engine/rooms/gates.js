/**
 * Размещение постоянных телепортов: рядом с центром комнаты (в лабиринтах - у точки прихода), подальше от краев, лагерей, стойбищ и препятствий
 */
const camps = require('../camps');
const findpath = require('../lib/findpath');
const collisions = require('../lib/collisions');
require('../constants')();

module.exports = {place, forward, findCampSpot, findCaveSpot};

const
    WIDTH = 70,
    HEIGHT = 50,
    EDGE = 150, // px: ближе к краю комнаты не ставим - там интерфейс и до края трудно дойти
    STEP = 40, // шаг сетки поиска
    GAP = 110, // между соседними телепортами
    BARIER_MARGIN = 30,
    CAMP_EXTRA = 80,
    LAIR_EXTRA = 100,
    LANDING_CLEARANCE = 160; // герой, пришедший по телепорту, не должен сразу оказаться на другом

// Куда ведут постоянные телепорты в эти комнаты
const LANDINGS = {
    start: [{x: PLAYER_START_X, y: PLAYER_START_Y}],
    forest: [{x: 300, y: 300}],
    glade: [{x: 400, y: 400}],
    labirint: [{x: 400, y: 400}],
    maze: [{x: 100, y: 220}],
};


// Постоянные проходы идут цепочкой, по одному вперед: открывать пределы по одному (обратно и куда угодно - каменный круг). Из Моря проходов нет
const FORWARD = {
    start: ['forest'],
    forest: ['glade'],
    glade: ['paradise'],
    paradise: ['pandora'],
    pandora: ['labirint'],
    labirint: ['maze'],
    maze: ['desert'],
    desert: ['tartar'],
    tartar: ['hell'],
    hell: ['sea'],
};
module.exports.FORWARD = FORWARD;


/**
 * Проходы вперед из комнаты: [{target}] для place. Приходят в лагерь той комнаты (Teleport.resolveTarget), x и y - запасные,
 * пока комната не построила лагерь
 */
function forward(room) {
    return (FORWARD[room.ID] || []).map((id) => {
        const landing = (LANDINGS[id] || [])[0] || {x: 400, y: 400};
        return {target: {room_id: id, x: landing.x, y: landing.y, camp: true}};
    });
}


/**
 * Ставит в комнате постоянные телепорты
 * @param room
 * @param specs - [{target, type}]
 */
function place(room, specs) {
    if (!specs.length) return;

    const taken = room.teleports.map((teleport) => ({x: teleport.x, y: teleport.y})),
        landings = LANDINGS[room.ID] || [],
        // В загружаемых комнатах (лабиринты) выход держим у точки прихода, чтобы не искать его по всей карте
        anchor = room.isLoaded && landings[0] ? landings[0] : {x: room.width / 2, y: room.height / 2},
        candidates = candidatePoints(room, landings, anchor);

    // Достижимость считаем от точки прихода, а если ее нет - от самой выгодной точки
    const origin = landings[0] || candidates[0];

    specs.forEach((spec) => {
        let pos = candidates.find((point) => taken.every((it) => Math.hypot(point.x - it.x, point.y - it.y) >= GAP) &&
            isReachable(room, origin, point));

        // Мало места: как раньше, у края
        if (!pos) pos = {x: 50 + taken.length * 100, y: 100};

        taken.push(pos);
        room.addTeleport(pos.x, pos.y, null, spec.target, spec.type || 'normal');
    });
}


// Точки сетки, подходящие под телепорт, ближайшие к якорю - первыми
function candidatePoints(room, landings, anchor) {
    const edgeX = Math.min(EDGE, Math.floor(room.width / 4)),
        edgeY = Math.min(EDGE, Math.floor(room.height / 4)),
        points = [];

    for (let x = edgeX; x <= room.width - edgeX - WIDTH; x += STEP) {
        for (let y = edgeY + HEIGHT; y <= room.height - edgeY; y += STEP) {
            if (isFree(room, x, y, landings)) points.push({x, y, distance: Math.hypot(x + WIDTH / 2 - anchor.x, y - HEIGHT / 2 - anchor.y)});
        }
    }

    return points.sort((a, b) => a.distance - b.distance);
}


function isFree(room, x, y, landings) {
    const cx = x + WIDTH / 2,
        cy = y - HEIGHT / 2;

    if (camps.find(room, cx, cy, CAMP_EXTRA)) return false;
    if (landings.some((it) => Math.hypot(cx - it.x, cy - it.y) < LANDING_CLEARANCE)) return false;

    const populations = Array.isArray(room.populations) ? room.populations : Object.values(room.populations || {});

    for (const population of populations) {
        if (population.home && Math.hypot(cx - population.home.x, cy - population.home.y) < population.home.radius + LAIR_EXTRA) return false;

        const area = population.location;
        if (area && cx > area.left - LAIR_EXTRA && cx < area.right + LAIR_EXTRA && cy > area.top - LAIR_EXTRA && cy < area.bottom + LAIR_EXTRA) return false;
    }

    const bar = {x: x - BARIER_MARGIN, y: y + BARIER_MARGIN, width: WIDTH + 2 * BARIER_MARGIN, height: HEIGHT + 2 * BARIER_MARGIN};

    return !(room.bariers || []).some((barier) => collisions.touchBar(bar, barier));
}


// До точки можно дойти от origin (в комнатах без препятствий - всегда)
function isReachable(room, origin, point) {
    if (!room.bariers || !room.bariers.length || !origin || origin === point) return true;

    const path = findpath.findPath(room, origin, {x: point.x, y: point.y}, UNIT_WIDTH, UNIT_HEIGHT);
    const last = path[path.length - 1];

    return !!last && Math.hypot(last.x - point.x, last.y - point.y) < 10;
}


/**
 * Место для лагеря в загружаемой комнате: свободный круг радиуса radius, ближайший к точке прихода (или центру)
 * @returns {{x, y}|null}
 */
function findCampSpot(room, radius) {
    const landing = (LANDINGS[room.ID] || [])[0],
        anchor = landing || {x: room.width / 2, y: room.height / 2},
        margin = radius + 20,
        points = [];

    for (let x = margin; x <= room.width - margin; x += STEP) {
        for (let y = margin; y <= room.height - margin; y += STEP) {
            if (clearance(room, x, y) >= radius) points.push({x, y, distance: Math.hypot(x - anchor.x, y - anchor.y)});
        }
    }

    points.sort((a, b) => a.distance - b.distance);

    return points.find((point) => isReachable(room, landing || points[0], point)) || null;
}


/**
 * Место для входа в пещеру в загружаемой комнате (этап 21): свободная точка, достижимая от лагеря/точки прихода,
 * не у лагеря, телепортов и стойбищ; сверху оставлено место под груду камней
 * @returns {{x, y}|null}
 */
function findCaveSpot(room) {
    const CAVE_WIDTH = 70,
        CAVE_HEIGHT = 50,
        ROCK_MARGIN = 132, // CAVE_ROCK_HEIGHT + 8 из rooms/room.js
        CAVE_EDGE = 80,
        CAVE_TELEPORT_GAP = 250,
        CAVE_CAMP_EXTRA = 200,
        landing = (LANDINGS[room.ID] || [])[0],
        camp = room.camps && room.camps[0],
        anchor = landing || (camp ? {x: camp.x, y: camp.y} : (room.circleLanding || {x: room.width / 2, y: room.height / 2})),
        origin = landing || (camp ? {x: camp.x, y: camp.y} : anchor),
        landings = LANDINGS[room.ID] || [],
        points = [];

    for (let x = CAVE_EDGE; x <= room.width - CAVE_EDGE - CAVE_WIDTH; x += STEP) {
        for (let y = Math.max(CAVE_EDGE + CAVE_HEIGHT, ROCK_MARGIN); y <= room.height - CAVE_EDGE; y += STEP) {
            const cx = x + CAVE_WIDTH / 2,
                cy = y - CAVE_HEIGHT / 2;

            if (!isFree(room, x, y, landings)) continue;
            if (camps.find(room, cx, cy, CAVE_CAMP_EXTRA)) continue;
            if ((room.teleports || []).some((it) => Math.hypot(cx - (it.x + it.width / 2), cy - (it.y - it.height / 2)) < CAVE_TELEPORT_GAP)) continue;

            points.push({x, y, distance: Math.hypot(cx - anchor.x, cy - anchor.y)});
        }
    }

    points.sort((a, b) => a.distance - b.distance);

    return points.find((point) => isReachable(room, origin, point)) || null;
}


// Расстояние от точки до ближайшего препятствия
function clearance(room, x, y) {
    let distance = Infinity;

    for (const barier of room.bariers || []) {
        const dx = Math.max(barier.left - x, 0, x - barier.right),
            dy = Math.max(barier.top - y, 0, y - barier.bottom);

        distance = Math.min(distance, Math.hypot(dx, dy));
    }

    return distance;
}
