/**
 * «Старое кладбище»: решетка на проходе, пока нет ключа, и сундук внутри. Рисуется кодом
 */
export default {set, items, gate, ROOM: 'forest'};

let state = null;


function set(data) {
    state = data;
}


// Запертый проход (для миникарты) или null
function gate() {
    return state && !state.open ? {x: (state.gate.left + state.gate.right) / 2, y: (state.gate.top + state.gate.bottom) / 2} : null;
}


function stroke(context, x1, y1, x2, y2, width) {
    context.beginPath();
    context.moveTo(x1, y1);
    context.lineTo(x2, y2);
    context.strokeStyle = '#101015';
    context.lineWidth = width + 4;
    context.stroke();
    context.strokeStyle = '#9ba0ae';
    context.lineWidth = width;
    context.stroke();
}


function drawFence(camera) {
    const context = camera.context,
        area = state.gate,
        left = area.left - camera.x + 6,
        right = area.right - camera.x - 6,
        top = area.top - camera.y,
        bottom = area.bottom - camera.y;

    context.save();
    context.lineCap = 'round';

    // Кованые ворота на весь проход: темный проем, прутья с пиками и перекладины
    context.fillStyle = 'rgba(10,10,18,0.55)';
    context.fillRect(left, top, right - left, bottom - top);
    for (let x = left; x <= right; x += (right - left) / 3) stroke(context, x, top - 10, x, bottom, 4);
    for (let y = top + 14; y < bottom; y += 40) stroke(context, left, y, right, y, 3);

    context.font = 'bold 13px sans-serif';
    context.textAlign = 'center';
    context.lineWidth = 3;
    context.strokeStyle = '#000';
    context.fillStyle = '#ffe9a8';
    const x = (left + right) / 2,
        label = '🔒 Ключ у скелетов',
        middle = top - 40;
    context.strokeText(label, x, middle);
    context.fillText(label, x, middle);
    context.restore();
}


function drawChest(camera) {
    const context = camera.context,
        x = state.spot.x - camera.x,
        y = state.spot.y - camera.y,
        closed = state.chest;

    context.save();
    context.lineWidth = 3;
    context.strokeStyle = '#24140a';

    if (closed) {
        context.shadowColor = '#ffc21a';
        context.shadowBlur = 14 + Math.sin(Date.now() / 250) * 6;
    }

    context.fillStyle = '#7a4a22';
    context.fillRect(x - 24, y - 24, 48, 24);
    context.shadowBlur = 0;
    context.strokeRect(x - 24, y - 24, 48, 24);

    // Крышка: закрыта или откинута
    context.fillStyle = closed ? '#8f5a2b' : '#3b2412';
    context.fillRect(x - 24, closed ? y - 38 : y - 34, 48, closed ? 14 : 10);
    context.strokeRect(x - 24, closed ? y - 38 : y - 34, 48, closed ? 14 : 10);

    context.fillStyle = '#e8b62c';
    context.fillRect(x - 16, y - 24, 5, 24);
    context.fillRect(x + 11, y - 24, 5, 24);
    closed && context.fillRect(x - 5, y - 28, 10, 10);
    context.restore();
}


/**
 * Для общей отрисовки с сортировкой по высоте: {y, item}
 */
function items() {
    if (!state) return [];

    const list = [{y: state.spot.y, item: {draw: drawChest}}];
    if (!state.open) list.push({y: state.gate.bottom, item: {draw: drawFence}});

    return list;
}
