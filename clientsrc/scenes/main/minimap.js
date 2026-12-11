import ENVIRONMENTS from './rooms/environments';
import {getHeroLevel, getQuestsReady} from './unit';
import {roomName} from './ui/roomname';
import {addTab, isOpen as isSideOpen} from './ui/side';

/**
 * Карта комнаты: подложка и точки - герой, телепорты, квестодатели, игроки, вещи и мешки.
 * Два вида: радар в углу экрана и крупная карта во вкладке «Карта» панели героя (только просмотр).
 * Подложка загружаемых карт - готовый PNG (tools/minimap), случайных - цвет окружения.
 * Перерисовка раз в несколько кадров
 */
export default {setRoom, draw, reset};

// Менять при пересоздании PNG, чтобы браузер не брал старые из кэша
const MAP_VERSION = 1;

const REDRAW_EVERY = 4,
    RARITY_COLORS = {item_common: '#e0e0e0', item_rare: '#4da3ff', item_epic: '#c77dff'},
    ANGLES = {north: -Math.PI / 2, south: Math.PI / 2, east: 0, west: Math.PI};


class MapView {
    /**
     * @param canvas
     * @param zoom - размер точек и подписей
     * @param fit - function(): {width, height} - сколько места под карту, null - не рисовать
     */
    constructor(canvas, zoom, fit) {
        this.canvas = canvas;
        this.context = canvas && canvas.getContext('2d');
        this.zoom = zoom;
        this.fit = fit;
        this.width = 0;
        this.height = 0;
        this.box = null;
        this.labels = [];
    }

    /**
     * Размер по пропорциям комнаты в отведенном месте; подложка случайной комнаты рисуется под размер
     */
    resize() {
        const box = this.fit();
        if (!box || box.width <= 0 || box.height <= 0) return false;
        if (this.box && this.box.width === box.width && this.box.height === box.height && this.box.room === room) return true;
        this.box = {width: box.width, height: box.height, room};

        const ratio = window.devicePixelRatio || 1;
        this.scale = Math.min(box.width / room.width, box.height / room.height);
        this.width = Math.round(room.width * this.scale);
        this.height = Math.round(room.height * this.scale);

        // Четко на экранах с высокой плотностью: canvas в физических пикселях, рисуем в CSS-пикселях
        this.canvas.width = Math.round(this.width * ratio);
        this.canvas.height = Math.round(this.height * ratio);
        this.canvas.style.width = this.width + 'px';
        this.canvas.style.height = this.height + 'px';
        this.ratio = ratio;

        this.background = image || plainBackground(this.width, this.height, this.scale);
        return true;
    }

    draw(state) {
        if (!this.canvas || !room || !this.resize()) return;

        const ctx = this.context,
            w = this.width,
            h = this.height,
            zoom = this.zoom;

        ctx.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
        ctx.clearRect(0, 0, w, h);
        this.labels = [];

        const back = this.background;
        if (back && (back.complete === undefined || back.complete)) ctx.drawImage(back, 0, 0, w, h);
        else {
            ctx.fillStyle = '#3a3324';
            ctx.fillRect(0, 0, w, h);
        }

        const camera = state.camera;
        if (camera) {
            ctx.strokeStyle = 'rgba(255,255,255,0.55)';
            ctx.lineWidth = 1;
            ctx.strokeRect(Math.round(camera.x * this.scale) + 0.5, Math.round(camera.y * this.scale) + 0.5,
                Math.round(camera.width * this.scale), Math.round(camera.height * this.scale));
        }

        // Вещи и мешки; мелкие монеты не показываем
        for (const id in state.loots) {
            const loot = state.loots[id],
                color = RARITY_COLORS[loot.character_id] || (loot.character_id === 'sack' ? '#e0a030' : null);
            if (color) this.dot(loot.x + loot.width / 2, loot.y + loot.height / 2, 2 * zoom, color);
        }

        // Телепорты с подписью, куда ведут; рано - замок с уровнем
        ctx.font = 'bold ' + Math.round(9 * zoom) + 'px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        for (const id in state.teleports) {
            const teleport = state.teleports[id],
                x = teleport.x + teleport.width / 2,
                y = teleport.y + teleport.height / 2,
                target = teleport.target || {},
                locked = target.min_level > getHeroLevel();

            this.dot(x, y, 3.5 * zoom, locked ? '#8a8a8a' : '#4fc3f7', '#0b2a3a');
            this.label(locked ? '🔒' + target.min_level : roomName(target.room_id), x, y, 4 * zoom, locked ? '#d0d0d0' : '#bfefff');
        }

        let hero = null;
        for (const unit of state.units) {
            if (unit.room_id !== room.ID) continue;
            if (unit.isHero) {
                hero = unit;
                continue;
            }
            const x = unit.x + unit.width / 2,
                y = unit.y + unit.height / 2;

            if (unit.talk === 1) {
                this.dot(x, y, 4 * zoom, '#ffb800', '#3a2a00');
                if (getQuestsReady()) this.label('!', x, y, 4 * zoom, '#ffd54a');
            }
            else if (unit.name) {
                this.dot(x, y, 2.5 * zoom, '#64b5f6', '#0b1a2a');
            }
        }

        hero && this.drawHero(hero);
    }

    dot(worldX, worldY, radius, fill, stroke) {
        const ctx = this.context;
        ctx.beginPath();
        ctx.arc(worldX * this.scale, worldY * this.scale, radius, 0, Math.PI * 2);
        ctx.fillStyle = fill;
        ctx.fill();
        if (stroke) {
            ctx.lineWidth = 1;
            ctx.strokeStyle = stroke;
            ctx.stroke();
        }
    }

    /**
     * Подпись над точкой, внутри карты; перекрывающую уже нарисованную пропускаем
     */
    label(text, worldX, worldY, gap, color) {
        const ctx = this.context,
            size = Math.round(9 * this.zoom),
            half = ctx.measureText(text).width / 2 + 1,
            x = Math.min(this.width - half, Math.max(half, worldX * this.scale)),
            y = Math.max(size + 1, worldY * this.scale - gap),
            box = {left: x - half, right: x + half, top: y - size - 1, bottom: y};

        if (this.labels.some((it) => it.left < box.right && box.left < it.right && it.top < box.bottom && box.top < it.bottom)) return;
        this.labels.push(box);

        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(0,0,0,0.8)';
        ctx.strokeText(text, x, y);
        ctx.fillStyle = color;
        ctx.fillText(text, x, y);
    }

    // Герой - белый треугольник носом в сторону движения
    drawHero(hero) {
        const ctx = this.context,
            zoom = this.zoom,
            x = (hero.x + hero.width / 2) * this.scale,
            y = (hero.y + hero.height / 2) * this.scale,
            angle = ANGLES[hero.direction] !== undefined ? ANGLES[hero.direction] : Math.PI / 2;

        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(angle);
        ctx.scale(zoom, zoom);
        ctx.beginPath();
        ctx.moveTo(6, 0);
        ctx.lineTo(-4, -4.5);
        ctx.lineTo(-2, 0);
        ctx.lineTo(-4, 4.5);
        ctx.closePath();
        ctx.fillStyle = '#fff';
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = '#000';
        ctx.stroke();
        ctx.restore();
    }
}


const radarCanvas = document.getElementById('minimap'),
    mapCanvas = document.getElementById('map-canvas'),
    mapTitle = document.getElementById('map-title'),
    mapTab = document.getElementById('side-tab-map');

// Радар скрыт (книжная на телефоне) - не рисуем
const radar = new MapView(radarCanvas, 1, () => radarCanvas.getClientRects().length ? {width: 220, height: 160} : null);

// Вкладка: вся ширина и оставшаяся высота вкладки (без заголовка и легенды)
const bigMap = new MapView(mapCanvas, 1.5, () => {
    if (!isSideOpen('map')) return null;
    const content = mapTab.parentNode,
        style = getComputedStyle(content),
        width = content.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight),
        used = mapTab.offsetHeight - mapCanvas.offsetHeight,
        height = content.clientHeight - parseFloat(style.paddingBottom) - used - 4;
    return {width: Math.floor(width), height: Math.max(160, Math.floor(height))};
});

let room = null,
    clientRoom = null,
    image = null,
    lastState = null,
    frame = 0;

addTab('map', () => {
    bigMap.box = null;
    lastState && bigMap.draw(lastState);
});


/**
 * Новая комната
 * @param settings - комната с сервера (ID, type, width, height, map_file)
 * @param loaded - LoadedRoom или LightRoom
 * @param mobs - {min, max}: уровни мобов
 */
function setRoom(settings, loaded, mobs) {
    room = {ID: settings.ID, width: loaded.width || settings.width, height: loaded.height || settings.height};
    clientRoom = loaded;
    image = null;

    if (settings.type === 'loaded' && settings.map_file) {
        image = new Image();
        image.src = '/maps/minimap/' + settings.map_file.replace(/\.json$/, '.png') + '?v=' + MAP_VERSION;
    }

    radar.box = null;
    bigMap.box = null;
    radarCanvas && (radarCanvas.style.display = '');

    if (mapTitle) {
        const levels = mobs && mobs.min != null ? 'мобы ' + (mobs.min === mobs.max ? mobs.min : mobs.min + '–' + mobs.max) + ' ур.' : '';
        mapTitle.textContent = '📍 ' + roomName(settings.ID) + (levels ? ' · ' + levels : '');
    }
    frame = 0;
}


/**
 * Случайная комната: средний цвет окружения и камни/деревья пятнами
 */
function plainBackground(width, height, scale) {
    const env = ENVIRONMENTS[clientRoom.environment_id] || ENVIRONMENTS[0],
        mid = (c) => Math.round(c.start + c.rand / 2),
        canvas = document.createElement('canvas'),
        ctx = canvas.getContext('2d'),
        spot = Math.max(2, Math.round(scale * 40));

    canvas.width = width;
    canvas.height = height;
    ctx.fillStyle = 'rgb(' + mid(env.r) + ',' + mid(env.g) + ',' + mid(env.b) + ')';
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    (clientRoom.entities || []).forEach((entity) => {
        const x = (entity.x + entity.tile.width / 2) * scale,
            y = (entity.y + entity.tile.height / 2) * scale;
        ctx.fillRect(x - spot / 2, y - spot / 2, spot, spot);
    });
    return canvas;
}


function reset() {
    room = null;
    clientRoom = null;
    image = null;
    lastState = null;
    radarCanvas && (radarCanvas.style.display = 'none');
}


/**
 * @param state - {camera, units: [], teleports: {}, loots: {}}
 */
function draw(state) {
    if (!room) return;
    lastState = state;
    if (frame++ % REDRAW_EVERY) return;

    radarCanvas && radar.draw(state);
    mapCanvas && bigMap.draw(state);
}
