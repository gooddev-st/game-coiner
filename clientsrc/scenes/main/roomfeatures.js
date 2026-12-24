/**
 * Особые зоны/объекты пределов (этап 20): тёмные коридоры Тартара, лава Ада,
 * источники Рая, сундуки в тупиках Лабиринта. Позиции приходят с сервера в room.features.
 */
export default {set, reset, drawGround, chests, drawChest, hitChest, lights};

let features = {};

function set(value) {
    features = value || {};
}

function reset() {
    features = {};
}

function dark() {
    return features.dark || [];
}

function lavas() {
    return features.lava || [];
}

function springs() {
    return features.springs || [];
}

function chests() {
    return features.chests || [];
}


function drawGround(camera) {
    const ctx = camera.context;

    // Тёмные коридоры Тартара
    dark().forEach((rect) => {
        const x = rect.x - camera.x, y = rect.y - camera.y;
        ctx.save();
        const grad = ctx.createLinearGradient(x, y, x, y + rect.h);
        grad.addColorStop(0, 'rgba(8,4,22,0.25)');
        grad.addColorStop(0.5, 'rgba(5,2,16,0.62)');
        grad.addColorStop(1, 'rgba(8,4,22,0.25)');
        ctx.fillStyle = grad;
        ctx.fillRect(x, y, rect.w, rect.h);
        ctx.strokeStyle = 'rgba(120,80,200,0.28)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 2, y + 2, rect.w - 4, rect.h - 4);
        ctx.restore();
    });

    // Лава Ада (только визуал)
    const time = performance.now() / 1000;
    lavas().forEach((pool) => {
        const x = pool.x - camera.x, y = pool.y - camera.y,
            pulse = 0.5 + 0.5 * Math.sin(time * 1.8 + pool.x * 0.01);
        ctx.save();
        const glow = ctx.createRadialGradient(x, y, 4, x, y, Math.max(pool.rx, pool.ry) * 1.5);
        glow.addColorStop(0, 'rgba(255,170,30,' + (0.32 + 0.12 * pulse) + ')');
        glow.addColorStop(1, 'rgba(255,60,0,0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.ellipse(x, y, pool.rx * 1.7, pool.ry * 1.7, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#3a0b04';
        ctx.beginPath();
        ctx.ellipse(x, y, pool.rx + 7, pool.ry + 6, 0, 0, Math.PI * 2);
        ctx.fill();

        const lava = ctx.createRadialGradient(x - pool.rx * 0.2, y - pool.ry * 0.25, 4, x, y, Math.max(pool.rx, pool.ry));
        lava.addColorStop(0, '#fff0a0');
        lava.addColorStop(0.35, '#ff9a1a');
        lava.addColorStop(0.75, '#e23805');
        lava.addColorStop(1, '#7a1502');
        ctx.fillStyle = lava;
        ctx.beginPath();
        ctx.ellipse(x, y, pool.rx, pool.ry, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = 'rgba(255,220,110,' + (0.35 + 0.35 * pulse) + ')';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(x, y, pool.rx * 0.62, pool.ry * 0.55, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
    });

    // Источники Рая
    springs().forEach((spring) => {
        const x = spring.x - camera.x, y = spring.y - camera.y,
            wave = (time * 0.7 + spring.y * 0.01) % 1;
        ctx.save();
        const glow = ctx.createRadialGradient(x, y, 6, x, y, spring.r * 1.5);
        glow.addColorStop(0, 'rgba(140,235,255,0.35)');
        glow.addColorStop(1, 'rgba(80,180,255,0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(x, y, spring.r * 1.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#2a5c72';
        ctx.beginPath();
        ctx.arc(x, y, spring.r + 7, 0, Math.PI * 2);
        ctx.fill();

        const water = ctx.createRadialGradient(x - spring.r * 0.25, y - spring.r * 0.3, 4, x, y, spring.r);
        water.addColorStop(0, '#e5fbff');
        water.addColorStop(0.45, '#6fd3f2');
        water.addColorStop(1, '#1f6f95');
        ctx.fillStyle = water;
        ctx.beginPath();
        ctx.arc(x, y, spring.r, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = 'rgba(230,250,255,' + (0.55 * (1 - wave)) + ')';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, y, spring.r * (0.3 + 0.65 * wave), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
    });
}


function drawChest(camera, chest) {
    const ctx = camera.context,
        x = chest.x - camera.x,
        y = chest.y - camera.y,
        w = 56, h = 34,
        left = x - w / 2,
        top = y - h;

    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(x, y + 2, w * 0.62, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    const body = ctx.createLinearGradient(left, top, left + w, y);
    body.addColorStop(0, '#5d4a8f');
    body.addColorStop(1, '#2b204b');
    ctx.fillStyle = body;
    ctx.strokeStyle = '#151022';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.rect(left, top, w, h);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#7b62b8';
    ctx.beginPath();
    ctx.rect(left - 3, top - 12, w + 6, 16);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffd24a';
    ctx.strokeStyle = '#7a5200';
    ctx.lineWidth = 1;
    [left + 8, left + w - 12].forEach((band) => {
        ctx.fillRect(band, top - 12, 5, h + 12);
        ctx.strokeRect(band, top - 12, 5, h + 12);
    });
    ctx.fillRect(x - 5, top - 2, 10, 11);
    ctx.strokeRect(x - 5, top - 2, 10, 11);

    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0,0,0,0.8)';
    ctx.strokeText('Сундук', x, top - 18);
    ctx.fillStyle = '#e8dcff';
    ctx.fillText('Сундук', x, top - 18);
    ctx.restore();
}


function hitChest(x, y) {
    return chests().find((chest) =>
        x >= chest.x - 40 && x <= chest.x + 40 && y >= chest.y - 62 && y <= chest.y + 14) || null;
}


function lights() {
    const list = [];
    lavas().forEach((pool) => list.push({x: pool.x, y: pool.y}));
    springs().forEach((spring) => list.push({x: spring.x, y: spring.y}));
    return list;
}
