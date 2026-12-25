import ENVIRONMENTS from './rooms/environments';
import {getHeroLevel, getQuestsReady, caveQuestDepth, gateQuestActive} from './unit';
import {roomName} from './ui/roomname';
import {ROOM_COLORS, CAVE_KINDS} from './teleport';
import lairZones from './lairs';
import {isOpened as isCircleOpened, sealCount, sealsComplete} from './circles';
import {addTab, isOpen as isSideOpen} from './ui/side';

/**
 * Карта комнаты: подложка и точки - герой, телепорты, квестодатели, игроки, вещи и мешки.
 * Два вида: радар в углу экрана и крупная карта во вкладке «Карта» панели героя (только просмотр).
 * Подложка загружаемых карт - готовый PNG (tools/minimap), случайных - цвет окружения.
 * Перерисовка раз в несколько кадров
 */
export default {setRoom, draw, reset};

// Менять при пересоздании PNG, чтобы браузер не брал старые из кэша
const MAP_VERSION = 16;

const SELECT_TIME = 6000, // мс: сколько держится выбранный телепорт
    TELEPORT_HIT = 14, // px: насколько близко к точке считается попаданием по ней
    MIN_LIGHT = 120, // яркость подписи: темные цвета комнат (Тартар, Лабиринт) подсветляем, иначе не читаются
    TELEPORT_DEFAULT = [79, 195, 247],
    REDRAW_EVERY = 4,
    RARITY_COLORS = {item_common: '#e0e0e0', item_rare: '#4da3ff', item_epic: '#c77dff'},
    ANGLES = {north: -Math.PI / 2, south: Math.PI / 2, east: 0, west: Math.PI};


/**
 * Цвет телепорта по комнате, куда он ведет: точка - как пятно в центре телепорта, подпись - он же, но не темнее MIN_LIGHT
 */
function teleportColors(room_id) {
    const rgb = ROOM_COLORS[room_id] ? ROOM_COLORS[room_id].split(',').map(Number) : TELEPORT_DEFAULT,
        light = 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2],
        mix = light >= MIN_LIGHT ? 0 : (MIN_LIGHT - light) / (255 - light),
        text = rgb.map((c) => Math.round(c + (255 - c) * mix));

    return {dot: 'rgb(' + rgb.join(',') + ')', text: 'rgb(' + text.join(',') + ')'};
}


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
        // Точки телепортов последней отрисовки (для кликов) и выбранный телепорт: его подпись показываем всегда
        this.hits = [];
        this.selected = null;

        canvas && canvas.addEventListener('click', (e) => this.onClick(e));
    }

    /**
     * Нажатие (тап) на карту: ближайший телепорт получает подпись, нажатие мимо снимает выбор
     */
    onClick(e) {
        const rect = this.canvas.getBoundingClientRect(),
            x = (e.clientX - rect.left) * this.width / rect.width,
            y = (e.clientY - rect.top) * this.height / rect.height;

        let best = null,
            bestDistance = TELEPORT_HIT;

        for (const hit of this.hits) {
            const distance = Math.hypot(hit.x - x, hit.y - y);
            if (distance <= bestDistance) {
                best = hit;
                bestDistance = distance;
            }
        }

        this.selected = best && !(this.selected && this.selected.id === best.id) ? {id: best.id, until: Date.now() + SELECT_TIME} : null;
        lastState && this.draw(lastState);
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

        // Телепорты цветом комнаты, куда ведут, и подписью того же цвета; рано - замок с уровнем.
        // Выбранный нажатием рисуем первым с полной подписью: она вытесняет соседние, не поместившиеся рядом
        ctx.font = 'bold ' + Math.round(9 * zoom) + 'px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';

        if (this.selected && this.selected.until < Date.now()) this.selected = null;

        const selectedId = this.selected && this.selected.id,
            ids = Object.keys(state.teleports).sort((a, b) => (b === selectedId) - (a === selectedId));

        this.hits = [];
        for (const id of ids) {
            const teleport = state.teleports[id],
                x = teleport.x + teleport.width / 2,
                y = teleport.y + teleport.height / 2,
                target = teleport.target || {},
                locked = target.min_level > getHeroLevel(),
                // Уровня хватает, но не собраны печати предела
                questLocked = !locked && target.seals > 0 && !sealsComplete(teleport.room_id),
                // Вход в пещеру: золотой с заданием «Пройди пещеру», серый - закрыт
                caveClosed = teleport.kind === 'cave' && !caveQuestDepth(teleport.room_id),
                circleClosed = teleport.kind === 'circle' && !isCircleOpened(teleport.room_id),
                // Врата - цель активного задания через врата, но только когда печати собраны и уровень подходит
                gateQuest = teleport.kind === 'gate' && gateQuestActive(teleport.room_id) && !locked && sealsComplete(teleport.room_id),
                colors = teleport.kind === 'cave' ?
                    (caveClosed ? {dot: '#777777', text: '#999999'} : {dot: '#ffb800', text: '#ffb800'}) :
                    circleClosed || gateQuest ? {dot: '#ffd54a', text: '#ffd54a'} :
                    teleportColors(teleport.roomKey || target.room_id),
                chosen = id === selectedId,
                name = circleClosed ? 'Пробуди круг' : roomName(teleport.roomKey || target.room_id);

            this.hits.push({id, x: x * this.scale, y: y * this.scale});

            // Вход и выход пещеры - темный круг с цветной каймой и значком, чтобы не спутать с телепортом
            const cave = CAVE_KINDS.includes(teleport.kind) || teleport.kind === 'circle';

            if (cave) {
                this.dot(x, y, 5.5 * zoom, '#150d1f', colors.dot);
                this.ring(x, y, 5.5 * zoom, colors.text);
                this.label({cave: '🕳️', 'cave-exit': '🚪', 'cave-back': '↩️', circle: '⭕'}[teleport.kind], x, y, -3 * zoom, colors.text, true);
            }
            else {
                this.dot(x, y, 3.5 * zoom, colors.dot, 'rgba(255,255,255,0.9)');
                if (gateQuest) this.ring(x, y, 6.5 * zoom, '#ffd54a');
            }
            if (chosen) this.ring(x, y, 6.5 * zoom + (cave ? 2 * zoom : 0), colors.text);
            this.label(locked ? '🔒' + target.min_level + (chosen ? ' ' + name : '') :
                questLocked ? '🔒' + sealCount(teleport.room_id) + '/3' + (chosen ? ' ' + name + ': нужны печати' : '') :
                (gateQuest ? '🚪 ' : '') + name, x, y, (cave ? 9 : 4) * zoom, colors.text, chosen);
        }

        // Лагеря: круг безопасности и костер
        for (const camp of state.camps || []) {
            ctx.beginPath();
            ctx.arc(camp.x * this.scale, camp.y * this.scale, camp.radius * this.scale, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(255,150,60,0.18)';
            ctx.fill();
            ctx.lineWidth = 1;
            ctx.strokeStyle = 'rgba(255,170,80,0.6)';
            ctx.stroke();
            this.label('🔥', camp.x, camp.y, 0, '#ffb060');
        }

        // Стойбища мобов: красноватое пятно, значок и подпись
        for (const lair of state.lairs || []) {
            ctx.beginPath();
            ctx.arc(lair.x * this.scale, lair.y * this.scale, 250 * this.scale, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(210,60,50,0.14)';
            ctx.fill();
            ctx.lineWidth = 1;
            ctx.strokeStyle = 'rgba(230,90,70,0.45)';
            ctx.stroke();

            const icon = lairZones.ICONS[lair.kind] || '',
                name = lairZones.NAMES[lair.kind] || '';

            // На радаре тесно - только значок, на большой карте с названием
            this.label(zoom > 1 && name ? icon + ' ' + name : icon, lair.x, lair.y, 0, '#ff9a8a');
        }

        state.gate && this.label('🔒', state.gate.x, state.gate.y, 0, '#ffe9a8');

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
            else if (unit.boss) {
                this.dot(x, y, 5 * zoom, '#ff7a1a', '#4a1200');
                this.label('☠', x, y, 5 * zoom, '#ffb347', true);
            }
            else if (unit.elite) {
                this.dot(x, y, 4 * zoom, '#ffd23f', '#5a1d00');
                this.label('★', x, y, 4 * zoom, '#ffd23f', true);
            }
            else if (unit.companion) {
                this.dot(x, y, 3 * zoom, '#4caf50', '#0b2a12');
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

    // Кольцо вокруг выбранной точки
    ring(worldX, worldY, radius, color) {
        const ctx = this.context;
        ctx.beginPath();
        ctx.arc(worldX * this.scale, worldY * this.scale, radius, 0, Math.PI * 2);
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = color;
        ctx.stroke();
    }

    /**
     * Подпись над точкой, внутри карты; перекрывающую уже нарисованную пропускаем
     */
    label(text, worldX, worldY, gap, color, force) {
        const ctx = this.context,
            size = Math.round(9 * this.zoom),
            half = ctx.measureText(text).width / 2 + 1,
            x = Math.min(this.width - half, Math.max(half, worldX * this.scale)),
            y = Math.max(size + 1, worldY * this.scale - gap),
            box = {left: x - half, right: x + half, top: y - size - 1, bottom: y};

        if (!force && this.labels.some((it) => it.left < box.right && box.left < it.right && it.top < box.bottom && box.top < it.bottom)) return;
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
