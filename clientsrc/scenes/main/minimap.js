import ENVIRONMENTS from './rooms/environments';
import {getHeroLevel, getQuestsReady} from './unit';
import {roomName} from './ui/roomname';

/**
 * Миникарта (радар): подложка комнаты и точки - герой, телепорты, квестодатели, игроки, вещи и мешки.
 * Подложка загружаемых карт - готовый PNG (tools/minimap), случайных - цвет окружения.
 * Перерисовка раз в несколько кадров
 */
export default {setRoom, draw, reset};

// Менять при пересоздании PNG, чтобы браузер не брал старые из кэша
const MAP_VERSION = 1;

const MAX_WIDTH = 220,
    MAX_HEIGHT = 160,
    REDRAW_EVERY = 4,
    RARITY_COLORS = {item_common: '#e0e0e0', item_rare: '#4da3ff', item_epic: '#c77dff'};

const canvas = document.getElementById('minimap'),
    context = canvas && canvas.getContext('2d');

let room = null,
    scale = 1,
    width = 0,
    height = 0,
    ratio = 1,
    background = null,
    frame = 0;


/**
 * Новая комната: размер радара по ее пропорциям и подложка
 * @param settings - комната с сервера (ID, type, width, height, map_file, environment_id)
 * @param clientRoom - LoadedRoom или LightRoom
 */
function setRoom(settings, clientRoom) {
    if (!canvas) return;

    room = {ID: settings.ID, width: clientRoom.width || settings.width, height: clientRoom.height || settings.height};
    scale = Math.min(MAX_WIDTH / room.width, MAX_HEIGHT / room.height);
    width = Math.round(room.width * scale);
    height = Math.round(room.height * scale);

    // Четко на экранах с высокой плотностью: canvas в физических пикселях, рисуем в CSS-пикселях
    ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';
    canvas.style.display = '';

    if (settings.type === 'loaded' && settings.map_file) {
        background = new Image();
        background.src = '/maps/minimap/' + settings.map_file.replace(/\.json$/, '.png') + '?v=' + MAP_VERSION;
    }
    else {
        background = plainBackground(settings.environment_id, clientRoom);
    }
    frame = 0;
}


// Подписи этого кадра: перекрывающую уже нарисованную пропускаем
let labels = [];


/**
 * Случайная комната: средний цвет окружения и камни/деревья пятнами
 */
function plainBackground(environmentId, clientRoom) {
    const env = ENVIRONMENTS[environmentId] || ENVIRONMENTS[0],
        mid = (c) => Math.round(c.start + c.rand / 2),
        image = document.createElement('canvas'),
        ctx = image.getContext('2d');

    image.width = width;
    image.height = height;
    ctx.fillStyle = 'rgb(' + mid(env.r) + ',' + mid(env.g) + ',' + mid(env.b) + ')';
    ctx.fillRect(0, 0, image.width, image.height);

    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    (clientRoom.entities || []).forEach((entity) => {
        const x = (entity.x + entity.tile.width / 2) * scale,
            y = (entity.y + entity.tile.height / 2) * scale;
        ctx.fillRect(x - 1, y - 1, 2, 2);
    });
    return image;
}


function reset() {
    room = null;
    background = null;
    canvas && (canvas.style.display = 'none');
}


/**
 * @param state - {camera, units: [], teleports: {}, loots: {}}
 */
function draw(state) {
    if (!canvas || !room) return;
    if (frame++ % REDRAW_EVERY) return;
    if (!canvas.getClientRects().length) return; // скрыт (книжная на телефоне)

    const w = width,
        h = height;

    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, w, h);
    labels = [];
    if (background && (background.complete === undefined || background.complete)) {
        context.drawImage(background, 0, 0, w, h);
    }
    else {
        context.fillStyle = '#3a3324';
        context.fillRect(0, 0, w, h);
    }

    const camera = state.camera;
    if (camera) {
        context.strokeStyle = 'rgba(255,255,255,0.55)';
        context.lineWidth = 1;
        context.strokeRect(Math.round(camera.x * scale) + 0.5, Math.round(camera.y * scale) + 0.5,
            Math.round(camera.width * scale), Math.round(camera.height * scale));
    }

    // Вещи и мешки; мелкие монеты не показываем
    for (const id in state.loots) {
        const loot = state.loots[id],
            color = RARITY_COLORS[loot.character_id] || (loot.character_id === 'sack' ? '#e0a030' : null);
        if (color) dot(loot.x + loot.width / 2, loot.y + loot.height / 2, 2, color);
    }

    // Телепорты с подписью, куда ведут; рано - замок с уровнем
    context.font = 'bold 9px sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'bottom';
    for (const id in state.teleports) {
        const teleport = state.teleports[id],
            x = teleport.x + teleport.width / 2,
            y = teleport.y + teleport.height / 2,
            target = teleport.target || {},
            locked = target.min_level > getHeroLevel();

        dot(x, y, 3.5, locked ? '#8a8a8a' : '#4fc3f7', '#0b2a3a');
        label(locked ? '🔒' + target.min_level : roomName(target.room_id), x, y - 4, locked ? '#d0d0d0' : '#bfefff');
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
            dot(x, y, 4, '#ffb800', '#3a2a00');
            if (getQuestsReady()) label('!', x, y - 4, '#ffd54a');
        }
        else if (unit.name) {
            dot(x, y, 2.5, '#64b5f6', '#0b1a2a');
        }
    }

    if (hero) drawHero(hero);
}


function dot(worldX, worldY, radius, fill, stroke) {
    context.beginPath();
    context.arc(worldX * scale, worldY * scale, radius, 0, Math.PI * 2);
    context.fillStyle = fill;
    context.fill();
    if (stroke) {
        context.lineWidth = 1;
        context.strokeStyle = stroke;
        context.stroke();
    }
}


function label(text, worldX, worldY, color) {
    const half = context.measureText(text).width / 2 + 1,
        x = Math.min(width - half, Math.max(half, worldX * scale)),
        y = Math.max(10, worldY * scale),
        box = {left: x - half, right: x + half, top: y - 10, bottom: y};

    if (labels.some((it) => it.left < box.right && box.left < it.right && it.top < box.bottom && box.top < it.bottom)) return;
    labels.push(box);

    context.lineWidth = 3;
    context.strokeStyle = 'rgba(0,0,0,0.8)';
    context.strokeText(text, x, y);
    context.fillStyle = color;
    context.fillText(text, x, y);
}


// Герой - белый треугольник носом в сторону движения
const ANGLES = {north: -Math.PI / 2, south: Math.PI / 2, east: 0, west: Math.PI};

function drawHero(hero) {
    const x = (hero.x + hero.width / 2) * scale,
        y = (hero.y + hero.height / 2) * scale,
        angle = ANGLES[hero.direction] !== undefined ? ANGLES[hero.direction] : Math.PI / 2;

    context.save();
    context.translate(x, y);
    context.rotate(angle);
    context.beginPath();
    context.moveTo(6, 0);
    context.lineTo(-4, -4.5);
    context.lineTo(-2, 0);
    context.lineTo(-4, 4.5);
    context.closePath();
    context.fillStyle = '#fff';
    context.fill();
    context.lineWidth = 1.5;
    context.strokeStyle = '#000';
    context.stroke();
    context.restore();
}
