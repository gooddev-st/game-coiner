/**
 * Плашка «Загрузка комнаты» поверх холста, пока не пришла комната или не догрузились её карта и картинки.
 * На быстрой сети не мелькает: показываем, только если грузится дольше SHOW_DELAY
 */

const SHOW_DELAY = 300;

let waitingFor = undefined;
let since = 0;


export default {draw};


/**
 * @param camera
 * @param room - текущая комната или null, если сервер её ещё не прислал
 */
function draw(camera, room) {
    const progress = !room ? 0 : (room.loadProgress ? room.loadProgress() : 1);

    if (progress >= 1) {
        waitingFor = undefined;
        return;
    }

    const now = performance.now();
    if (waitingFor !== room) {
        waitingFor = room;
        since = now;
    }
    if (now - since < SHOW_DELAY) return;

    const ctx = camera.context,
        width = 220,
        height = 54,
        x = Math.round((camera.width - width) / 2),
        y = Math.round((camera.height - height) / 2),
        barX = x + 16,
        barY = y + 34,
        barWidth = width - 32,
        barHeight = 6;

    ctx.save();

    ctx.fillStyle = 'rgba(12,10,4,0.82)';
    roundRect(ctx, x, y, width, height, 10);
    ctx.fill();

    ctx.fillStyle = '#ffb800';
    ctx.font = '15px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Загрузка комнаты' + (room ? ' ' + Math.floor(progress * 100) + '%' : '…'), x + width / 2, y + 19);

    ctx.fillStyle = 'rgba(255,184,0,0.2)';
    roundRect(ctx, barX, barY, barWidth, barHeight, 3);
    ctx.fill();

    // Комнаты ещё нет - бегущий отрезок, иначе - доля загруженного
    let fillX = barX, fillWidth = barWidth * progress;
    if (!room) {
        const phase = ((now - since) % 1200) / 1200;
        fillWidth = barWidth * 0.3;
        fillX = barX + (barWidth - fillWidth) * phase;
    }
    if (fillWidth > 0) {
        ctx.fillStyle = '#ffb800';
        roundRect(ctx, fillX, barY, fillWidth, barHeight, 3);
        ctx.fill();
    }

    ctx.restore();
}


function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
}
