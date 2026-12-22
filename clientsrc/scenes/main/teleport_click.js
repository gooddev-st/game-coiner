/**
 * Клик по вратам и входу в пещеру (этап 22): хитбокс спрайта и точка входа спереди.
 */
let provider = () => ({});

export default {setProvider, pickAt, circleAt, entrancePoint};

// Размер кадра листа врат (128x184) и хитбокс камней пещеры
const GATE_W = 128, GATE_H = 184;
const CAVE_HALF = 84, CAVE_TOP = 132;


function setProvider(fn) {
    provider = fn;
}


function pickAt(x, y, touch) {
    const pad = touch ? 16 : 4,
        list = provider() || {};

    for (const id in list) {
        const teleport = list[id];

        if (teleport.kind === 'gate') {
            const left = teleport.x + teleport.width / 2 - GATE_W / 2,
                top = teleport.y - GATE_H;

            if (x >= left - pad && x <= left + GATE_W + pad && y >= top - pad && y <= teleport.y + 6 + pad) return teleport;
        }
        else if (teleport.kind === 'cave') {
            const cx = teleport.x + teleport.width / 2,
                base = teleport.y + 4;

            if (x >= cx - CAVE_HALF - pad && x <= cx + CAVE_HALF + pad && y >= base - CAVE_TOP - pad && y <= base + 16 + pad) return teleport;
        }
    }

    return null;
}


// Каменный круг под точкой: его овал имеет приоритет над квестодателем рядом
function circleAt(x, y, touch) {
    const padX = touch ? 20 : 10,
        padY = touch ? 16 : 8,
        list = provider() || {};

    for (const id in list) {
        const teleport = list[id];

        if (teleport.kind !== 'circle') continue;

        const rx = teleport.width / 2 + padX,
            ry = teleport.height / 2 + padY,
            dx = (x - (teleport.x + teleport.width / 2)) / rx,
            dy = (y - (teleport.y - teleport.height / 2)) / ry;

        if (dx * dx + dy * dy <= 1) return teleport;
    }

    return null;
}


// Точка, куда встанет герой: центр зоны входа (спереди врат/пещеры)
function entrancePoint(teleport) {
    return {
        x: teleport.x + teleport.width / 2,
        y: teleport.y - teleport.height / 2,
    };
}
