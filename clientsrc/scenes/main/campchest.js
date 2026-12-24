/**
 * Сундук героя в лагере: рисуется на карте, по клику/тапу открывает окно сундука.
 * Позицию присылает сервер в данных комнаты (chest).
 */
export default {set, pos, active, y, draw, hit};

let spot = null;

function set(value) {
    spot = value && typeof value.x === 'number' && typeof value.y === 'number' ? {x: value.x, y: value.y} : null;
}

function pos() {
    return spot;
}

function active() {
    return !!spot;
}

function y() {
    return spot ? spot.y : 0;
}

function hit(x, y) {
    if (!spot) return false;
    return x >= spot.x - 38 && x <= spot.x + 38 && y >= spot.y - 62 && y <= spot.y + 14;
}

function draw(camera) {
    if (!spot) return;

    const ctx = camera.context,
        x = spot.x - camera.x,
        y = spot.y - camera.y,
        w = 58,
        h = 36,
        left = x - w / 2,
        top = y - h;

    ctx.save();

    // Тень
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(x, y + 2, w * 0.62, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Корпус
    const body = ctx.createLinearGradient(left, top, left + w, y);
    body.addColorStop(0, '#8a5a28');
    body.addColorStop(1, '#4b2e12');
    ctx.fillStyle = body;
    ctx.strokeStyle = '#2a1808';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.rect(left, top, w, h);
    ctx.fill();
    ctx.stroke();

    // Крышка
    ctx.fillStyle = '#a56b31';
    ctx.beginPath();
    ctx.rect(left - 3, top - 12, w + 6, 16);
    ctx.fill();
    ctx.stroke();

    // Золотые полосы и замок
    ctx.fillStyle = '#ffc83a';
    ctx.strokeStyle = '#7a5200';
    ctx.lineWidth = 1;
    [left + 8, left + w - 12].forEach((band) => {
        ctx.fillRect(band, top - 12, 5, h + 12);
        ctx.strokeRect(band, top - 12, 5, h + 12);
    });
    ctx.fillRect(x - 5, top - 2, 10, 11);
    ctx.strokeRect(x - 5, top - 2, 10, 11);

    // Подпись
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0,0,0,0.8)';
    ctx.strokeText('Сундук', x, top - 18);
    ctx.fillStyle = '#ffe9b5';
    ctx.fillText('Сундук', x, top - 18);

    ctx.restore();
}
