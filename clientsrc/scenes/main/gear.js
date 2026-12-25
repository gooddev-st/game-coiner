/**
 * Видимая экипировка героев: базовый лист класса + прозрачные слои брони, шлема и оружия,
 * амулет - кулон и аура цвета редкости. Слои собраны tools/sprites/render-equip.mjs
 */
import spriteMap from '../../engine/spritemap';
import charactersLpc from '../../characters_lpc';

export default {isHeroCharacter, draw};

const PLAYER_RE = /^(warrior|mage|shooter)_([mf])$/;

const RARITY = {
    common: {rgb: '210,210,210', gem: '#d8d8d8'},
    rare: {rgb: '77,163,255', gem: '#4da3ff'},
    epic: {rgb: '199,125,255', gem: '#d39bff'},
};


function playerInfo(characterId) {
    const m = PLAYER_RE.exec(characterId || '');
    return m ? {klass: m[1], sex: m[2] === 'f' ? 'female' : 'male'} : null;
}


export function isHeroCharacter(characterId) {
    return !!playerInfo(characterId);
}


function frameOf(state, direction, frame) {
    const states = spriteMap.states,
        b = states[state] || states.default,
        dir = b[direction] ? direction : 'south',
        list = b[dir] || b.south;

    if (!list || !list.length) return null;
    return list[frame] || list[0];
}


function drawSheet(context, lpc, x, y, width, height, state, direction, frame, onReady) {
    if (!lpc.image) {
        if (onReady) lpc.whenReady(onReady);
        else lpc.load();
        return false;
    }

    const sprite = frameOf(state, direction, frame);
    if (!sprite) return true;

    context.drawImage(lpc.image, sprite.x, sprite.y, sprite.width, sprite.height, x, y, width, height);
    return true;
}


function layerName(prefix, rarity, tier) {
    const r = RARITY[rarity] ? rarity : 'common',
        t = tier ? 1 : 0;
    return prefix + r + '_' + t;
}


export function draw(context, options) {
    const {characterId, appearance, base, x, y, width, height, state, direction, frame, onReady} = options,
        info = playerInfo(characterId);

    if (!info || !base) {
        if (base) base.draw(context, x, y, state, direction, frame, width, height);
        return;
    }

    const look = appearance || {};

    if (look.amulet) drawAura(context, x, y, width, height, look.amulet);

    drawSheet(context, base, x, y, width, height, state, direction, frame, onReady);

    if (look.armor) {
        const prefix = 'armor_' + info.sex + '_';
        drawLayer(context, layerName(prefix, look.armor.rarity, look.armor.tier), x, y, width, height, state, direction, frame, onReady);
    }

    const head = look.helmet ? layerName('helmet_', look.helmet.rarity, look.helmet.tier) : 'default_head_' + info.klass;
    drawLayer(context, head, x, y, width, height, state, direction, frame, onReady);

    const weapon = look.weapon ? layerName('weapon_' + info.klass + '_', look.weapon.rarity, look.weapon.tier) : 'default_weapon_' + info.klass;
    drawLayer(context, weapon, x, y, width, height, state, direction, frame, onReady);

    if (look.amulet) drawPendant(context, x, y, width, height, look.amulet);
}


function drawLayer(context, name, x, y, width, height, state, direction, frame, onReady) {
    drawSheet(context, charactersLpc.layer(name), x, y, width, height, state, direction, frame, onReady);
}


function drawAura(context, x, y, width, height, amulet) {
    const color = RARITY[amulet.rarity] || RARITY.common,
        tier = amulet.tier ? 1 : 0,
        cx = x + width / 2,
        cy = y + height * 0.55,
        radius = width * (0.55 + 0.1 * tier),
        glow = context.createRadialGradient(cx, cy, radius * 0.15, cx, cy, radius);

    glow.addColorStop(0, 'rgba(' + color.rgb + ',' + (0.2 + 0.1 * tier) + ')');
    glow.addColorStop(1, 'rgba(' + color.rgb + ',0)');

    context.save();
    context.fillStyle = glow;
    context.beginPath();
    context.ellipse(cx, cy, radius, radius * 0.95, 0, 0, 2 * Math.PI);
    context.fill();
    context.restore();
}


function drawPendant(context, x, y, width, height, amulet) {
    const color = RARITY[amulet.rarity] || RARITY.common,
        tier = amulet.tier ? 1 : 0,
        cx = x + width / 2,
        cy = y + height * 0.38,
        size = Math.max(1.2, width * 0.035) * (1 + tier * 0.25);

    context.save();

    // Цепочка от плеч к кулону
    context.strokeStyle = 'rgba(60,45,20,0.8)';
    context.lineWidth = Math.max(0.6, width * 0.012);
    context.beginPath();
    context.moveTo(cx - width * 0.09, y + height * 0.3);
    context.lineTo(cx, cy - size);
    context.moveTo(cx + width * 0.09, y + height * 0.3);
    context.lineTo(cx, cy - size);
    context.stroke();

    // Камень цвета редкости
    context.shadowColor = color.gem;
    context.shadowBlur = 4 + tier * 4;
    context.fillStyle = color.gem;
    context.beginPath();
    context.moveTo(cx, cy - size);
    context.lineTo(cx + size * 0.8, cy);
    context.lineTo(cx, cy + size);
    context.lineTo(cx - size * 0.8, cy);
    context.closePath();
    context.fill();

    context.shadowBlur = 0;
    context.fillStyle = 'rgba(255,255,255,0.65)';
    context.beginPath();
    context.arc(cx - size * 0.2, cy - size * 0.2, Math.max(0.5, size * 0.22), 0, 2 * Math.PI);
    context.fill();

    if (tier) {
        context.fillStyle = 'rgba(255,255,255,0.85)';
        context.fillRect(cx + size * 1.3, cy - size * 1.2, Math.max(0.8, size * 0.35), Math.max(0.8, size * 0.35));
    }

    context.restore();
}
