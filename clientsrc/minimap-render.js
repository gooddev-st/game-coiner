/**
 * Страница для tools/minimap: рисует загружаемую карту целиком в уменьшенный canvas той же отрисовкой, что в игре,
 * и кладет PNG в атрибут data-png тела страницы
 */
import LoadedRoom from './scenes/main/rooms/loadedroom';

const SIZE = 600, // px по большей стороне
    WAIT = 20000;

const map = new URLSearchParams(location.search).get('map'),
    room = new LoadedRoom({ID: map, map_file: map}),
    started = Date.now();

(function wait() {
    const ready = room.layer.data && room.imageManager.loaded;
    if (!ready && Date.now() - started < WAIT) {
        setTimeout(wait, 50);
        return;
    }

    const scale = SIZE / Math.max(room.width, room.height),
        canvas = document.createElement('canvas'),
        context = canvas.getContext('2d');

    canvas.width = Math.round(room.width * scale);
    canvas.height = Math.round(room.height * scale);
    context.imageSmoothingQuality = 'high';
    context.scale(scale, scale);
    room.draw({x: 0, y: 0, width: room.width, height: room.height, context});

    document.body.setAttribute('data-png', canvas.toDataURL('image/png'));
    document.title = ready ? 'done' : 'timeout';
})();
