/**
 * Кристальные врата (этап 22): 5 вариантов переднего слоя arch1..5.png из ресурсов
 * + процедурная анимация в проёме и анимированный закрытый запор.
 */
const W = 128, H = 184;
const REGION = {x: 30, y: 74, w: 68, h: 106, r: 34};

const STYLES = {
    1: {style: 'flame', color: [255, 120, 35], fire: true},
    2: {style: 'vortex', color: [255, 125, 55], warm: true},
    3: {style: 'rings', color: [125, 235, 100]},
    4: {style: 'petals', color: [240, 120, 210]},
    5: {style: 'rays', color: [255, 190, 80]},
};

// Какой вариант врат у прохода вперёд из комнаты (по 2 раза каждый из 5)
const ROOM_STYLE = {
    start: 1, forest: 2, glade: 3, paradise: 4, pandora: 5,
    labirint: 1, maze: 2, desert: 3, tartar: 4, hell: 5,
};

function archPath(ctx, r) {
    const x = r.x, y = r.y, w = r.w, h = r.h, rad = r.r;
    ctx.beginPath();
    ctx.moveTo(x, y + h);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h);
    ctx.closePath();
}

function rgba(c, a) {
    return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')';
}

// Закрытые врата: глухая каменная плита/решётка с горящей печатью-замком
function drawClosedGate(ctx, r, time, v) {
    const cx = r.x + r.w / 2, cy = r.y + r.h * 0.52;
    ctx.save();
    archPath(ctx, r);
    ctx.clip();

    // тёмная каменная плита
    const g = ctx.createLinearGradient(0, r.y, 0, r.y + r.h);
    g.addColorStop(0, '#2b2521');
    g.addColorStop(0.5, '#191512');
    g.addColorStop(1, '#0b0908');
    ctx.fillStyle = g;
    ctx.fillRect(r.x, r.y, r.w, r.h);

    // кладка
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.lineWidth = 1;
    for (let y = r.y + 20; y < r.y + r.h; y += 22) {
        ctx.beginPath();
        ctx.moveTo(r.x, y);
        ctx.lineTo(r.x + r.w, y);
        ctx.stroke();
    }
    for (let row = 0, y = r.y; y < r.y + r.h; y += 22, row++) {
        const sx = r.x + ((row % 2) ? 14 : 24);
        for (let x = sx; x < r.x + r.w; x += 28) {
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x, Math.min(y + 22, r.y + r.h));
            ctx.stroke();
        }
    }
    // блик сверху и тень по краям плиты
    ctx.fillStyle = 'rgba(255,240,220,0.05)';
    ctx.fillRect(r.x, r.y, r.w, 6);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(r.x, r.y, 5, r.h);
    ctx.fillRect(r.x + r.w - 5, r.y, 5, r.h);

    const style = v.style;

    const closedPulse = 0.5 + 0.5 * Math.sin(time * 2.1 + v.id * 0.7);

    if (style === 'flame') {
        // железная решётка с поперечиной и тлеющими углями за ней
        for (let i = 0; i < 18; i++) {
            const p = ((time * (0.2 + (i % 5) * 0.07) + i * 0.137) % 1);
            const x = r.x + 6 + ((i * 29) % (r.w - 12));
            const y = r.y + r.h - p * r.h * 0.9;
            ctx.fillStyle = 'rgba(255,110,55,' + ((1 - p) * (0.35 + 0.3 * Math.sin(time * 4 + i))) + ')';
            ctx.fillRect(Math.round(x), Math.round(y), 2, 2);
        }
        for (let x = r.x + 9; x < r.x + r.w; x += 12) {
            ctx.fillStyle = 'rgba(0,0,0,0.7)';
            ctx.fillRect(x - 2, r.y, 5, r.h);
            ctx.fillStyle = '#3f404a';
            ctx.fillRect(x - 1, r.y, 3, r.h);
            ctx.fillStyle = '#7a7c8e';
            ctx.fillRect(x - 1, r.y, 1, r.h);
        }
        ctx.fillStyle = 'rgba(0,0,0,0.75)';
        ctx.fillRect(r.x, cy - 4, r.w, 8);
        ctx.fillStyle = '#454650';
        ctx.fillRect(r.x, cy - 3, r.w, 5);
        ctx.fillStyle = 'rgba(255,120,60,' + (0.12 + 0.18 * closedPulse) + ')';
        ctx.fillRect(r.x, cy - 3, r.w, 2);
    }
    else if (style === 'vortex') {
        // створки каменных дверей со стыком, который то вспыхивает, то гаснет
        ctx.fillStyle = '#070605';
        ctx.fillRect(cx - 2, r.y, 4, r.h);
        ctx.fillStyle = 'rgba(255,240,220,0.08)';
        ctx.fillRect(cx - 5, r.y, 3, r.h);
        ctx.fillRect(cx + 2, r.y, 3, r.h);
        const seam = ctx.createLinearGradient(0, r.y, 0, r.y + r.h);
        seam.addColorStop(0, 'rgba(255,110,60,0)');
        seam.addColorStop(0.35 + 0.2 * Math.sin(time * 1.6), 'rgba(255,130,70,' + (0.25 + 0.45 * closedPulse) + ')');
        seam.addColorStop(1, 'rgba(255,110,60,0)');
        ctx.fillStyle = seam;
        ctx.fillRect(cx - 1, r.y + 6, 2, r.h - 12);
        // медленно ползущие вверх искры по стыку
        for (let i = 0; i < 4; i++) {
            const p = ((time * 0.18 + i / 4) % 1);
            ctx.fillStyle = 'rgba(255,190,120,' + (0.5 * Math.sin(p * Math.PI)) + ')';
            ctx.fillRect(cx - 1, Math.round(r.y + r.h - p * r.h), 2, 3);
        }
        for (const x of [r.x + 8, r.x + r.w - 12, cx - 12, cx + 8]) {
            for (const y of [r.y + 18, r.y + r.h - 20]) {
                ctx.fillStyle = '#0b0a09';
                ctx.fillRect(x, y, 4, 4);
                ctx.fillStyle = 'rgba(255,150,85,' + (0.25 + 0.55 * closedPulse) + ')';
                ctx.fillRect(x, y, 2, 2);
            }
        }
    }
    else if (style === 'rings') {
        // запертое рунное колесо медленно поворачивается и «щёлкает» зубцами
        const spin = time * 0.35,
            wobble = Math.abs(Math.sin(time * 1.6)) * 1.5;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(spin);
        ctx.strokeStyle = 'rgba(0,0,0,0.7)';
        ctx.lineWidth = 4;
        for (let i = 0; i < 8; i++) {
            const a = i * Math.PI / 4;
            ctx.beginPath();
            ctx.moveTo(Math.cos(a) * 24, Math.sin(a) * 24);
            ctx.lineTo(Math.cos(a) * (30 + wobble), Math.sin(a) * (30 + wobble));
            ctx.stroke();
        }
        ctx.strokeStyle = '#4b453c';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(0, 0, 20, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.arc(0, 0, 29, 0, Math.PI * 2); ctx.stroke();
        for (let i = 0; i < 8; i++) {
            const a = i * Math.PI / 4;
            ctx.fillStyle = 'rgba(255,130,70,' + (0.35 + 0.55 * closedPulse * (i % 2 ? 1 : 0.5)) + ')';
            ctx.fillRect(Math.round(Math.cos(a) * 24) - 1, Math.round(Math.sin(a) * 24) - 1, 3, 3);
        }
        ctx.restore();
    }
    else if (style === 'petals') {
        // цепи крест-накрест, звенья бегут и натягиваются
        ctx.strokeStyle = 'rgba(0,0,0,0.75)';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(r.x + 2, r.y + 6); ctx.lineTo(r.x + r.w - 2, r.y + r.h - 6);
        ctx.moveTo(r.x + r.w - 2, r.y + 6); ctx.lineTo(r.x + 2, r.y + r.h - 6);
        ctx.stroke();
        ctx.strokeStyle = '#59534a';
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 4]);
        ctx.lineDashOffset = -time * 10;
        ctx.beginPath();
        ctx.moveTo(r.x + 2, r.y + 6); ctx.lineTo(r.x + r.w - 2, r.y + r.h - 6);
        ctx.stroke();
        ctx.lineDashOffset = time * 10;
        ctx.beginPath();
        ctx.moveTo(r.x + r.w - 2, r.y + 6); ctx.lineTo(r.x + 2, r.y + r.h - 6);
        ctx.stroke();
        ctx.setLineDash([]);
        // красные блики, пробегающие по цепям
        for (let i = 0; i < 2; i++) {
            const k = ((time * 0.4 + i * 0.5) % 1);
            const x = i ? r.x + r.w - 2 - k * (r.w - 4) : r.x + 2 + k * (r.w - 4);
            const y = r.y + 6 + k * (r.h - 12);
            ctx.fillStyle = 'rgba(255,150,80,' + (0.6 * Math.sin(k * Math.PI)) + ')';
            ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 3);
        }
        ctx.fillStyle = '#443d34';
        ctx.beginPath(); ctx.arc(cx, cy, 9, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#1a1612'; ctx.lineWidth = 2; ctx.stroke();
    }
    else if (style === 'rays') {
        // ромбовая решётка: узлы вспыхивают по очереди
        ctx.strokeStyle = 'rgba(0,0,0,0.55)';
        ctx.lineWidth = 1.5;
        for (let k = -r.h; k < r.w + r.h; k += 18) {
            ctx.beginPath();
            ctx.moveTo(r.x + k, r.y);
            ctx.lineTo(r.x + k + r.h, r.y + r.h);
            ctx.moveTo(r.x + k + r.h, r.y);
            ctx.lineTo(r.x + k, r.y + r.h);
            ctx.stroke();
        }
        for (let k = -r.h; k < r.w + r.h; k += 18) {
            for (let y = r.y; y < r.y + r.h; y += 18) {
                const x1 = r.x + k + (y - r.y), x2 = r.x + k + r.h - (y - r.y);
                for (const x of [x1, x2]) {
                    if (x < r.x || x > r.x + r.w) continue;
                    const wave = Math.max(0, Math.sin(time * 2.5 + (x + y) * 0.15));
                    ctx.fillStyle = 'rgba(255,135,70,' + (0.15 + 0.65 * wave) + ')';
                    ctx.fillRect(Math.round(x) - 1, y - 1, 2, 2);
                }
            }
        }
        ctx.fillStyle = 'rgba(60,52,44,0.8)';
        ctx.fillRect(r.x, cy - 3, r.w, 6);
    }
    // по краям плиты медленно бежит красноватая тень «дыхания»
    ctx.fillStyle = 'rgba(255,80,45,' + (0.05 + 0.08 * closedPulse) + ')';
    ctx.fillRect(r.x, r.y, r.w, r.h);

    // Красная печать-замок: пульсирующее свечение, кольцо и руна
    const pulse = 0.55 + 0.45 * Math.sin(time * 2.1 + v.id * 0.7);
    const glow = ctx.createRadialGradient(cx, cy, 1, cx, cy, 28);
    glow.addColorStop(0, 'rgba(255,205,120,' + (0.32 * pulse) + ')');
    glow.addColorStop(0.45, 'rgba(255,105,55,' + (0.35 * pulse) + ')');
    glow.addColorStop(1, 'rgba(255,70,40,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(cx - 32, cy - 32, 64, 64);

    ctx.fillStyle = 'rgba(20,12,9,0.92)';
    ctx.beginPath();
    ctx.arc(cx, cy, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#6b4a30';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 15, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255,170,90,' + (0.65 + 0.35 * pulse) + ')';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 11, 0, Math.PI * 2);
    ctx.stroke();
    // замковая руна: вертикаль, перекладины и дужка
    ctx.beginPath();
    ctx.moveTo(cx, cy - 7);
    ctx.lineTo(cx, cy + 7);
    ctx.moveTo(cx - 5, cy - 2);
    ctx.lineTo(cx + 5, cy - 2);
    ctx.moveTo(cx - 3, cy + 3);
    ctx.lineTo(cx + 3, cy + 3);
    ctx.stroke();
    for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4 + Math.PI / 8;
        ctx.fillStyle = 'rgba(255,190,110,' + (0.4 + 0.4 * pulse) + ')';
        ctx.fillRect(Math.round(cx + Math.cos(a) * 18 - 1), Math.round(cy + Math.sin(a) * 18 - 1), 2, 2);
    }

    ctx.restore();
}


// Проём: тёмный фон, тусклые руны (закрыто) или процедурная анимация (открыто)
function drawPortal(item, time) {
    const v = item.variant, r = v.region, c = v.color;
    item.off = item.off || Object.assign(document.createElement('canvas'), {width: W, height: H});
    const ctx = item.off.getContext('2d');
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    archPath(ctx, r);
    ctx.clip();

    // тёмный фон проёма
    const bg = ctx.createLinearGradient(0, r.y, 0, r.y + r.h);
    bg.addColorStop(0, '#040711');
    bg.addColorStop(1, '#101323');
    ctx.fillStyle = bg;
    ctx.fillRect(r.x, r.y, r.w, r.h);

    const cx = r.x + r.w / 2, cy = r.y + r.h * 0.55, base = r.y + r.h - 4;

    if (!item.open) {
        ctx.restore();
        drawClosedGate(ctx, r, time, v);
        return;
    }

    ctx.globalCompositeOperation = 'lighter';

    if (v.style === 'flame') {
        // языки пламени + искры; fire - тёплое живое пламя (красный → оранжевый → жёлтый → белый)
        const fire = !!v.fire;
        let g = ctx.createRadialGradient(cx, base - 6, 3, cx, cy + 20, r.h * 0.68);
        if (fire) {
            g.addColorStop(0, 'rgba(255,242,175,0.92)');
            g.addColorStop(0.25, 'rgba(255,170,55,0.72)');
            g.addColorStop(0.55, 'rgba(255,95,25,0.38)');
            g.addColorStop(1, 'rgba(95,15,5,0)');
        } else {
            g.addColorStop(0, 'rgba(225,252,255,0.85)');
            g.addColorStop(0.3, rgba(c, 0.5));
            g.addColorStop(1, 'rgba(20,50,120,0)');
        }
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(cx, cy + 22, r.w * 0.5, r.h * 0.62, 0, 0, Math.PI * 2);
        ctx.fill();
        // языки: дальние красные/оранжевые, ближе к центру — жёлтые и светлые
        const layers = fire ? [
            {color: 'rgba(235,65,20,0.26)', scale: 1.0, count: 6, inner: false},
            {color: 'rgba(255,130,35,0.30)', scale: 0.78, count: 5, inner: false},
            {color: 'rgba(255,205,75,0.38)', scale: 0.52, count: 4, inner: true},
            {color: 'rgba(255,248,210,0.45)', scale: 0.3, count: 3, inner: true},
        ] : [
            {color: 'rgba(80,180,255,0.17)', scale: 1.0, count: 4, inner: false},
            {color: 'rgba(150,230,255,0.2)', scale: 0.9, count: 4, inner: false},
        ];
        for (const layer of layers) {
            for (let i = 0; i < layer.count; i++) {
                const ph = time * (1.25 + i * 0.17 + layer.scale * 0.4) + i * 1.7 + layer.scale * 3;
                const bx = cx + Math.sin(ph) * (6 + (i % 4) * 2.2) * layer.scale;
                const sway = Math.sin(ph * 0.8 + 0.7) * 8 * layer.scale;
                const h = (r.h * (0.45 + ((i * 11) % 30) / 100) + Math.sin(ph * 1.4) * 8) * layer.scale;
                const w = (5 + (i % 3) * 2) * layer.scale;
                ctx.fillStyle = layer.color;
                ctx.beginPath();
                ctx.moveTo(bx - w, base);
                ctx.quadraticCurveTo(bx - w * 0.4 + sway, base - h * 0.55, bx + sway, base - h);
                ctx.quadraticCurveTo(bx + w * 0.5 + sway * 0.4, base - h * 0.5, bx + w, base);
                ctx.closePath();
                ctx.fill();
            }
        }
        // тлеющие угольки и искры
        sparks(ctx, time, {count: fire ? 54 : 46, x0: cx, y0: base, spread: r.w * 0.46, rise: r.h * 0.94, c, seed: 1, warm: fire});
        const g2 = ctx.createRadialGradient(cx, base - 2, 1, cx, base - 2, fire ? 28 : 26);
        g2.addColorStop(0, fire ? 'rgba(255,250,220,0.98)' : 'rgba(245,255,255,0.95)');
        g2.addColorStop(fire ? 0.35 : 0, fire ? 'rgba(255,200,90,0.75)' : 'rgba(245,255,255,0)');
        g2.addColorStop(1, fire ? 'rgba(255,90,25,0)' : rgba(c, 0));
        ctx.fillStyle = g2;
        ctx.beginPath();
        ctx.ellipse(cx, base - 2, fire ? 27 : 24, 11, 0, 0, Math.PI * 2);
        ctx.fill();
    }
    else if (v.style === 'vortex') {
        // вихрь на весь просвет: фон-свечение + большие эллиптические дуги + частицы по всей площади
        const warm = !!v.warm,
            hi = warm ? '255,246,200' : '235,252,255',
            edge = warm ? '85,20,8' : '15,35,100',
            arcLight = warm ? '255,228,140' : '220,248,255',
            sparkLight = warm ? '255,205,90' : '210,248,255';
        const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, r.h * 0.72);
        g.addColorStop(0, 'rgba(' + hi + ',0.95)');
        g.addColorStop(0.28, rgba(c, 0.55));
        g.addColorStop(0.7, rgba(c, 0.22));
        g.addColorStop(1, 'rgba(' + edge + ',0.15)');
        ctx.fillStyle = g;
        ctx.fillRect(r.x, r.y, r.w, r.h);

        ctx.lineCap = 'round';
        for (let i = 0; i < 5; i++) {
            const rx = r.w * (0.22 + i * 0.16) + Math.sin(time * 2 + i) * 1.5,
                ry = r.h * (0.18 + i * 0.16) + Math.sin(time * 1.7 + i) * 1.5,
                start = time * (1.1 - i * 0.12) * (i % 2 ? -1 : 1) + i * 1.3;
            ctx.strokeStyle = i % 2 ? rgba(c, 0.55) : 'rgba(' + arcLight + ',0.45)';
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.ellipse(cx, cy, rx, ry, 0, start, start + Math.PI * 1.35);
            ctx.stroke();
        }
        for (let i = 0; i < 46; i++) {
            const seed = (i * 0.618) % 1;
            const ang = time * (0.8 + seed * 0.6) * (i % 2 ? -1 : 1) + i * 0.9;
            const rr = (0.25 + seed * 0.75) * (0.8 + 0.2 * Math.sin(time * 1.7 + i));
            const px = cx + Math.cos(ang) * r.w * 0.48 * rr;
            const py = cy + Math.sin(ang) * r.h * 0.48 * rr;
            const a = 0.35 + 0.55 * (1 - seed);
            ctx.fillStyle = seed > 0.75 ? 'rgba(255,238,150,' + a + ')' : 'rgba(' + sparkLight + ',' + a + ')';
            ctx.fillRect(Math.round(px), Math.round(py), seed > 0.6 ? 2 : 1, seed > 0.6 ? 2 : 1);
        }
        // яркие вспышки у краёв, чтобы вихрь читался по всему просвету
        for (let i = 0; i < 6; i++) {
            const p = ((time * 0.3 + i / 6) % 1);
            const yy = r.y + 6 + p * (r.h - 12);
            const xx = cx + Math.sin(time * 1.3 + i * 2.1) * r.w * 0.38;
            ctx.fillStyle = rgba(c, (1 - p) * 0.45 * Math.sin(p * Math.PI));
            ctx.fillRect(Math.round(xx) - 2, Math.round(yy), 4, 2);
        }
    }
    else if (v.style === 'rings') {
        // зелёные рунные кольца, поднимающиеся от земли, и искры
        const g = ctx.createRadialGradient(cx, base - 8, 2, cx, base - 8, r.h * 0.68);
        g.addColorStop(0, 'rgba(225,255,205,0.8)');
        g.addColorStop(0.35, rgba(c, 0.42));
        g.addColorStop(1, rgba(c, 0));
        ctx.fillStyle = g;
        ctx.fillRect(r.x, r.y, r.w, r.h);
        for (let i = 0; i < 5; i++) {
            const p = ((time * 0.35 + i / 5) % 1);
            const yy = base - p * r.h * 0.72;
            const rx = r.w * (0.42 - p * 0.2);
            const ry = Math.max(2, rx * 0.3);
            ctx.strokeStyle = rgba(c, (1 - p) * 0.75);
            ctx.lineWidth = 1.5 + (1 - p) * 1.2;
            ctx.beginPath();
            ctx.ellipse(cx, yy, rx, ry, 0, 0, Math.PI * 2);
            ctx.stroke();
            // рунные засечки на кольце
            for (let k = 0; k < 6; k++) {
                const a = k * Math.PI / 3 + time * (i % 2 ? 0.8 : -0.8);
                ctx.fillStyle = rgba(c, (1 - p) * 0.8);
                ctx.fillRect(Math.round(cx + Math.cos(a) * rx - 1), Math.round(yy + Math.sin(a) * ry - 1), 2, 2);
            }
        }
        sparks(ctx, time, {count: 28, x0: cx, y0: base, spread: r.w * 0.34, rise: r.h * 0.8, c, seed: 5, up: true});
    }
    else if (v.style === 'petals') {
        // розовые лепестки-спирали вокруг центра + искры
        const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, r.h * 0.62);
        g.addColorStop(0, 'rgba(255,240,252,0.9)');
        g.addColorStop(0.3, rgba(c, 0.48));
        g.addColorStop(1, 'rgba(60,15,70,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(cx, cy, r.w * 0.5, r.h * 0.62, 0, 0, Math.PI * 2);
        ctx.fill();
        for (let i = 0; i < 6; i++) {
            const ang = time * (i % 2 ? -0.9 : 0.9) + i * Math.PI / 3;
            const r0 = 4, r1 = r.w * 0.46;
            const ex = cx + Math.cos(ang) * r1, ey = cy + Math.sin(ang) * r1 * 1.25;
            ctx.strokeStyle = i % 2 ? 'rgba(255,190,240,0.55)' : 'rgba(225,125,255,0.5)';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0 * 1.25);
            ctx.quadraticCurveTo(cx + Math.cos(ang + 0.6) * r1 * 0.7, cy + Math.sin(ang + 0.6) * r1 * 0.9, ex, ey);
            ctx.stroke();
        }
        sparks(ctx, time, {count: 34, x0: cx, y0: cy, spread: r.w * 0.42, rise: r.h * 0.6, c, seed: 9, swirl: true});
    }
    else if (v.style === 'rays') {
        // золотые лучи и парящие искры
        const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, r.h * 0.68);
        g.addColorStop(0, 'rgba(255,252,225,0.9)');
        g.addColorStop(0.35, rgba(c, 0.45));
        g.addColorStop(1, 'rgba(80,40,5,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(cx, cy, r.w * 0.52, r.h * 0.62, 0, 0, Math.PI * 2);
        ctx.fill();
        for (let i = 0; i < 6; i++) {
            const xx = r.x + 8 + i * (r.w - 16) / 5 + Math.sin(time * 1.4 + i) * 2;
            ctx.fillStyle = (i % 2 ? 'rgba(255,230,150,0.14)' : 'rgba(255,195,90,0.12)');
            ctx.fillRect(Math.round(xx - 2), r.y + 6, 4, r.h - 12);
        }
        // парящие ромбы-искры
        for (let i = 0; i < 5; i++) {
            const yy = r.y + 26 + ((time * 10 + i * 33) % (r.h - 40));
            const xx = cx + Math.sin(time * 1.2 + i * 2.1) * (10 + (i % 3) * 5);
            const s = 2 + (i % 2);
            ctx.fillStyle = 'rgba(255,238,170,' + (0.45 + 0.35 * Math.sin(time * 3 + i)) + ')';
            ctx.beginPath();
            ctx.moveTo(xx, yy - s); ctx.lineTo(xx + s, yy); ctx.lineTo(xx, yy + s); ctx.lineTo(xx - s, yy); ctx.closePath();
            ctx.fill();
        }
        sparks(ctx, time, {count: 30, x0: cx, y0: base, spread: r.w * 0.32, rise: r.h * 0.85, c, seed: 13});
    }

    ctx.globalCompositeOperation = 'source-over';
    ctx.restore();
}

function sparks(ctx, time, o) {
    for (let i = 0; i < o.count; i++) {
        const seed = (i * 0.6180339 + o.seed * 0.13) % 1;
        const speed = 0.28 + seed * 0.45;
        const p = ((time * speed + seed * 7) % 1);
        let yy, xx;
        if (o.swirl) {
            const ang = time * (0.7 + seed) + i * 1.3;
            const rad = o.spread * (0.4 + 0.6 * p);
            xx = o.x0 + Math.cos(ang) * rad;
            yy = o.y0 + Math.sin(ang) * rad * 1.3;
        } else if (o.up) {
            yy = o.y0 - p * o.rise;
            xx = o.x0 + Math.sin(i * 2.1 + time * (0.9 + seed)) * (5 + o.spread * p);
        } else {
            yy = o.y0 - p * o.rise;
            xx = o.x0 + Math.sin(i * 2.1 + time * (0.9 + seed)) * (o.spread * 0.6 + o.spread * 0.8 * p) + (seed - 0.5) * 8;
        }
        const sz = seed > 0.78 ? 2 : 1;
        const a = (1 - p) * 0.9;
        const col = o.warm ?
            (seed > 0.82 ? [255, 245, 190] : seed > 0.55 ? [255, 200, 80] : seed > 0.25 ? [255, 135, 45] : [220, 70, 25]) :
            (seed > 0.84 ? [255, 236, 150] : seed > 0.45 ? [215, 248, 255] : o.c);
        ctx.fillStyle = rgba(col, a);
        ctx.fillRect(Math.round(xx), Math.round(yy), sz, sz);
    }
}



let canvas = null;
const images = {},
    shadows = {};

function foreground(id) {
    if (!images[id]) {
        const image = new Image();
        image.src = '/i/gates/crystal' + id + '.png';
        images[id] = image;
    }
    return images[id];
}


// Тёмный силуэт переднего слоя для отбрасываемой тени
function shadowOf(id) {
    const img = foreground(id);
    if (!img.complete || !img.naturalWidth) return null;

    if (!shadows[id]) {
        const c = document.createElement('canvas');
        c.width = W;
        c.height = H;
        const s = c.getContext('2d');
        s.drawImage(img, 0, 0, W, H);
        s.globalCompositeOperation = 'source-in';
        s.fillStyle = 'rgba(0,0,0,0.55)';
        s.fillRect(0, 0, W, H);
        shadows[id] = c;
    }

    return shadows[id];
}


// Места под будущие руны на своде: три гнезда с тусклой заготовкой символа,
// заlit - соответствующая печать собрана
const SOCKETS = [
    {x: 42, y: 60, bit: 1, color: [255, 155, 70], glyph: 'flame'},
    {x: 64, y: 46, bit: 2, color: [120, 235, 255], glyph: 'diamond'},
    {x: 86, y: 60, bit: 4, color: [255, 220, 130], glyph: 'crown'},
];

function drawSockets(ctx, mask) {
    for (const s of SOCKETS) {
        const active = !!(mask & s.bit),
            col = s.color;

        // тень и внешний обод гнезда
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.beginPath();
        ctx.arc(s.x + 1.5, s.y + 2, 7.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#120f0c';
        ctx.beginPath();
        ctx.arc(s.x, s.y, 7, 0, Math.PI * 2);
        ctx.fill();

        const rim = ctx.createLinearGradient(s.x - 7, s.y - 7, s.x + 7, s.y + 7);
        rim.addColorStop(0, active ? '#e6d8aa' : '#7f7565');
        rim.addColorStop(0.45, active ? '#b39a66' : '#4e463b');
        rim.addColorStop(1, '#221d17');
        ctx.strokeStyle = rim;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(s.x, s.y, 6, 0, Math.PI * 2);
        ctx.stroke();

        // углубление
        const inner = ctx.createRadialGradient(s.x - 1, s.y - 1, 1, s.x, s.y, 4.5);
        inner.addColorStop(0, active ? rgba(col, 0.55) : '#0b0908');
        inner.addColorStop(1, active ? rgba(col, 0.16) : '#020202');
        ctx.fillStyle = inner;
        ctx.beginPath();
        ctx.arc(s.x, s.y, 4.5, 0, Math.PI * 2);
        ctx.fill();

        if (active) {
            const glow = ctx.createRadialGradient(s.x, s.y, 1, s.x, s.y, 11);
            glow.addColorStop(0, rgba(col, 0.45));
            glow.addColorStop(1, rgba(col, 0));
            ctx.fillStyle = glow;
            ctx.beginPath();
            ctx.arc(s.x, s.y, 11, 0, Math.PI * 2);
            ctx.fill();

            ctx.strokeStyle = rgba(col, 0.85);
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.arc(s.x, s.y, 4, 0, Math.PI * 2);
            ctx.stroke();
        }

        // заготовка руны: тусклая в пустом гнезде, яркая в собранном
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.strokeStyle = active ? rgba(col, 0.95) : 'rgba(130,116,96,0.38)';
        ctx.fillStyle = active ? rgba(col, 0.82) : 'rgba(105,93,78,0.22)';
        ctx.lineWidth = active ? 1.4 : 1;
        ctx.beginPath();
        if (s.glyph === 'flame') {
            ctx.moveTo(0, -3.2);
            ctx.lineTo(2.3, 0.9);
            ctx.lineTo(1.1, 3);
            ctx.lineTo(-1.1, 3);
            ctx.lineTo(-2.3, 0.9);
            ctx.closePath();
        }
        else if (s.glyph === 'diamond') {
            ctx.moveTo(0, -3.2);
            ctx.lineTo(2.4, 0);
            ctx.lineTo(0, 3.2);
            ctx.lineTo(-2.4, 0);
            ctx.closePath();
        }
        else {
            ctx.moveTo(-2.8, 2.2);
            ctx.lineTo(-3.1, -1.5);
            ctx.lineTo(-1.3, 0.1);
            ctx.lineTo(0, -2.4);
            ctx.lineTo(1.3, 0.1);
            ctx.lineTo(3.1, -1.5);
            ctx.lineTo(2.8, 2.2);
            ctx.closePath();
        }
        ctx.fill();
        ctx.stroke();
        ctx.restore();
    }
}


/**
 * Нарисовать врата в world-координатах: left/top - левый верхний угол кадра 128x184 (низ = top + 184)
 * mask - маска печатей комнаты (1 охота, 2 тайна, 4 хранитель) для гнёзд рун
 */
function drawGate(ctx, roomId, open, left, top, time, mask) {
    if (!canvas) {
        canvas = document.createElement('canvas');
        canvas.width = W;
        canvas.height = H;
    }

    const id = ROOM_STYLE[roomId] || 1,
        variant = Object.assign({id, region: REGION}, STYLES[id]),
        item = {variant, open, off: canvas};

    drawPortal(item, time);

    const off = canvas.getContext('2d');

    // внутренняя тень проёма: анимация уходит вглубь за кристаллы
    off.save();
    archPath(off, REGION);
    off.clip();
    let recess = off.createLinearGradient(0, REGION.y, 0, REGION.y + 34);
    recess.addColorStop(0, 'rgba(0,0,0,0.48)');
    recess.addColorStop(1, 'rgba(0,0,0,0)');
    off.fillStyle = recess;
    off.fillRect(REGION.x, REGION.y, REGION.w, REGION.h);
    recess = off.createLinearGradient(REGION.x, 0, REGION.x + 16, 0);
    recess.addColorStop(0, 'rgba(0,0,0,0.38)');
    recess.addColorStop(1, 'rgba(0,0,0,0)');
    off.fillStyle = recess;
    off.fillRect(REGION.x, REGION.y, REGION.w, REGION.h);
    recess = off.createLinearGradient(REGION.x + REGION.w - 16, 0, REGION.x + REGION.w, 0);
    recess.addColorStop(0, 'rgba(0,0,0,0)');
    recess.addColorStop(1, 'rgba(0,0,0,0.4)');
    off.fillStyle = recess;
    off.fillRect(REGION.x, REGION.y, REGION.w, REGION.h);
    off.restore();

    const img = foreground(id);
    if (img.complete && img.naturalWidth) {
        off.drawImage(img, 0, 0, W, H);

        // объём переднего слоя: свет сверху-слева, затемнение снизу и по краям (только по кристаллам)
        off.save();
        off.globalCompositeOperation = 'source-atop';
        const vert = off.createLinearGradient(0, 0, 0, H);
        vert.addColorStop(0, 'rgba(255,255,255,0.18)');
        vert.addColorStop(0.28, 'rgba(255,255,255,0)');
        vert.addColorStop(0.55, 'rgba(0,0,0,0)');
        vert.addColorStop(1, 'rgba(0,0,0,0.42)');
        off.fillStyle = vert;
        off.fillRect(0, 0, W, H);

        const horiz = off.createLinearGradient(0, 0, W, 0);
        horiz.addColorStop(0, 'rgba(255,255,255,0.1)');
        horiz.addColorStop(0.18, 'rgba(255,255,255,0)');
        horiz.addColorStop(0.78, 'rgba(0,0,0,0)');
        horiz.addColorStop(1, 'rgba(0,0,0,0.26)');
        off.fillStyle = horiz;
        off.fillRect(0, 0, W, H);
        off.restore();

        drawSockets(off, mask || 0);
    }

    ctx.save();
    ctx.imageSmoothingEnabled = false;

    // контактная тень на земле и отбрасываемая тень врат
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.beginPath();
    ctx.ellipse(left + W / 2, top + H - 3, 54, 11, 0, 0, Math.PI * 2);
    ctx.fill();

    const shadow = shadowOf(id);
    if (shadow) ctx.drawImage(shadow, left + 4, top + 6, W, H);

    ctx.drawImage(canvas, left, top, W, H);
    ctx.restore();
}

export default {drawGate, W, H, REGION, STYLES, ROOM_STYLE};
