/**
 * Лагеря: круги безопасности с костром (TODO.md, этап 10б)
 */
module.exports = {
    find,
    contains,
    pushOut,
    center,
    REST_DELAY: 3,
    REST_HEAL: 0.03,
};

/**
 * Центр юнита: x - левый край, y - низ спрайта
 */
function center(entity) {
    return {
        x: entity.x + (entity.width || 0) / 2,
        y: entity.y - (entity.height || 0) / 2,
    };
}

/**
 * Лагерь, в круг которого попала точка
 * @param room
 * @param x
 * @param y
 * @param extra - насколько расширить круг
 */
function find(room, x, y, extra = 0) {
    if (!room || !room.camps) return null;

    for (const camp of room.camps) {
        const radius = camp.radius + extra;

        if ((x - camp.x) ** 2 + (y - camp.y) ** 2 < radius * radius) return camp;
    }

    return null;
}

/**
 * Юнит внутри лагеря
 */
function contains(room, entity) {
    const point = center(entity);

    return !!find(room, point.x, point.y);
}

/**
 * Выталкивает юнит из круга лагеря на его границу
 * @returns {boolean} - сдвинули ли
 */
function pushOut(room, entity) {
    const point = center(entity),
        camp = find(room, point.x, point.y);

    if (!camp) return false;

    let dx = point.x - camp.x,
        dy = point.y - camp.y,
        distance = Math.sqrt(dx * dx + dy * dy);

    if (!distance) {
        dx = 1;
        dy = 0;
        distance = 1;
    }

    entity.x += dx / distance * (camp.radius - distance + 1);
    entity.y += dy / distance * (camp.radius - distance + 1);

    return true;
}
