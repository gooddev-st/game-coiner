/**
 * Ближайший к точке объект комнаты, подходящий под условие: {id, distance, pos} или null
 * @param items - объекты по ID
 */
module.exports = function nearest(items, room_id, x, y, conditionFunc, self) {
    let bestId = null, best = null, bestDistance = Infinity;

    for (const id in items) {
        const item = items[id];

        if (item.room_id !== room_id || (conditionFunc && !conditionFunc(item, self))) continue;

        const xdiff = item.x - x,
            ydiff = item.y - y,
            distance = Math.sqrt(xdiff * xdiff + ydiff * ydiff);

        if (distance < bestDistance) {
            bestId = id;
            best = item;
            bestDistance = distance;
        }
    }

    return best ? {id: bestId, distance: bestDistance, pos: {x: best.x, y: best.y}} : null;
};
