#!/usr/bin/env node
/**
 * Спрайты входа в пещеру и проёмов в стене (TODO.md, этап 11д).
 * Рисует PNG без внешних зависимостей (чистый Node + zlib):
 *   static/i/cave_arch.png - лист 168x124, состояния closed (решетка), open (мерцание), pulse (пульсация задания)
 *   static/i/cave_hole.png - лист 144x116, состояния back (наружу) и exit (победа)
 * Запуск: node tools/make-cave-sprites.js
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const OUT = path.resolve(__dirname, '../static/i');

// --- PNG ---
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
    CRC_TABLE[n] = c >>> 0;
}
function crc32(buf) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
}
function chunk(type, data) {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const name = Buffer.from(type, 'ascii');
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([name, data])));
    return Buffer.concat([len, name, data, crc]);
}
function encodePng(width, height, rgba) {
    const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(width, 0);
    ihdr.writeUInt32BE(height, 4);
    ihdr[8] = 8;
    ihdr[9] = 6;
    ihdr[10] = 0;
    ihdr[11] = 0;
    ihdr[12] = 0;
    const raw = Buffer.alloc((width * 4 + 1) * height);
    for (let y = 0; y < height; y++) {
        raw[y * (width * 4 + 1)] = 0;
        rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
    }
    const idat = zlib.deflateSync(raw, {level: 9});
    return Buffer.concat([signature, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}

// --- Растр с суперсэмплингом ---
class Raster {
    constructor(width, height, scale = 3) {
        this.width = width;
        this.height = height;
        this.scale = scale;
        this.pw = width * scale;
        this.ph = height * scale;
        this.pixels = new Float32Array(this.pw * this.ph * 4);
    }

    blend(px, py, r, g, b, a) {
        if (px < 0 || py < 0 || px >= this.pw || py >= this.ph || a <= 0) return;
        const i = (py * this.pw + px) * 4,
            da = this.pixels[i + 3],
            oa = a + da * (1 - a);
        if (oa <= 0) return;
        this.pixels[i] = (r * a + this.pixels[i] * da * (1 - a)) / oa;
        this.pixels[i + 1] = (g * a + this.pixels[i + 1] * da * (1 - a)) / oa;
        this.pixels[i + 2] = (b * a + this.pixels[i + 2] * da * (1 - a)) / oa;
        this.pixels[i + 3] = oa;
    }

    fill(test, color, bbox) {
        const S = this.scale,
            left = Math.max(0, Math.floor((bbox ? bbox[0] : 0) * S)),
            top = Math.max(0, Math.floor((bbox ? bbox[1] : 0) * S)),
            right = Math.min(this.pw, Math.ceil((bbox ? bbox[2] : this.width) * S)),
            bottom = Math.min(this.ph, Math.ceil((bbox ? bbox[3] : this.height) * S)),
            fn = typeof color === 'function' ? color : () => color;

        for (let py = top; py < bottom; py++) {
            for (let px = left; px < right; px++) {
                const x = (px + 0.5) / S, y = (py + 0.5) / S;
                if (!test(x, y)) continue;
                const c = fn(x, y);
                if (!c) continue;
                this.blend(px, py, c[0] / 255, c[1] / 255, c[2] / 255, (c[3] === undefined ? 255 : c[3]) / 255);
            }
        }
    }

    ellipse(cx, cy, rx, ry, color, clip, bbox) {
        const fn = typeof color === 'function' ? color : () => color;
        this.fill((x, y) => {
            if (clip && !clip(x, y)) return false;
            const dx = (x - cx) / rx, dy = (y - cy) / ry;
            return dx * dx + dy * dy <= 1;
        }, fn, bbox || [cx - rx - 1, cy - ry - 1, cx + rx + 1, cy + ry + 1]);
    }

    polygon(points, fill, stroke, strokeWidth = 1.5, clip) {
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        points.forEach(([x, y]) => {
            minX = Math.min(minX, x); maxX = Math.max(maxX, x);
            minY = Math.min(minY, y); maxY = Math.max(maxY, y);
        });
        const bbox = [minX - strokeWidth - 1, minY - strokeWidth - 1, maxX + strokeWidth + 1, maxY + strokeWidth + 1],
            fillFn = typeof fill === 'function' ? fill : () => fill,
            inside = (x, y) => {
                let hit = false;
                for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
                    const [xi, yi] = points[i], [xj, yj] = points[j];
                    if (((yi > y) !== (yj > y)) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) hit = !hit;
                }
                return hit;
            };
        if (fill) this.fill((x, y) => (!clip || clip(x, y)) && inside(x, y), fillFn, bbox);
        if (stroke) {
            const sw = strokeWidth / 2,
                strokeFn = typeof stroke === 'function' ? stroke : () => stroke;
            this.fill((x, y) => {
                if (clip && !clip(x, y)) return false;
                for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
                    const [x1, y1] = points[j], [x2, y2] = points[i];
                    const dx = x2 - x1, dy = y2 - y1,
                        len2 = dx * dx + dy * dy || 1,
                        t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / len2)),
                        d = Math.hypot(x - (x1 + dx * t), y - (y1 + dy * t));
                    if (d <= sw) return true;
                }
                return false;
            }, strokeFn, bbox);
        }
    }

    line(x1, y1, x2, y2, width, color, clip) {
        const sw = width / 2,
            fn = typeof color === 'function' ? color : () => color,
            bbox = [Math.min(x1, x2) - sw - 1, Math.min(y1, y2) - sw - 1, Math.max(x1, x2) + sw + 1, Math.max(y1, y2) + sw + 1],
            dx = x2 - x1, dy = y2 - y1, len2 = dx * dx + dy * dy || 1;
        this.fill((x, y) => {
            if (clip && !clip(x, y)) return false;
            const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / len2));
            return Math.hypot(x - (x1 + dx * t), y - (y1 + dy * t)) <= sw;
        }, fn, bbox);
    }

    // Дуга верхней полуокружности
    arc(cx, cy, radius, width, color, clip, from = Math.PI, to = Math.PI * 2, segments = 48) {
        const sw = width / 2,
            fn = typeof color === 'function' ? color : () => color,
            bbox = [cx - radius - sw - 1, cy - radius - sw - 1, cx + radius + sw + 1, cy + sw + 1];
        this.fill((x, y) => {
            if (clip && !clip(x, y)) return false;
            const d = Math.hypot(x - cx, y - cy);
            if (Math.abs(d - radius) > sw || y > cy + sw) return false;
            let a = Math.atan2(y - cy, x - cx);
            if (a < 0) a += Math.PI * 2;
            let f = from % (Math.PI * 2), t = to % (Math.PI * 2);
            if (f < 0) f += Math.PI * 2;
            if (t < 0) t += Math.PI * 2;
            if (f <= t) return a >= f && a <= t;
            return a >= f || a <= t;
        }, fn, bbox);
    }

    // Готовый кадр в RGBA8 (downsample)
    toBuffer() {
        const S = this.scale, out = Buffer.alloc(this.width * this.height * 4);
        for (let y = 0; y < this.height; y++) {
            for (let x = 0; x < this.width; x++) {
                let r = 0, g = 0, b = 0, a = 0;
                for (let sy = 0; sy < S; sy++) {
                    for (let sx = 0; sx < S; sx++) {
                        const i = (((y * S + sy) * this.pw) + (x * S + sx)) * 4,
                            pa = this.pixels[i + 3];
                        r += this.pixels[i] * pa;
                        g += this.pixels[i + 1] * pa;
                        b += this.pixels[i + 2] * pa;
                        a += pa;
                    }
                }
                const o = (y * this.width + x) * 4, n = S * S;
                out[o] = a > 0 ? Math.round(255 * r / a) : 0;
                out[o + 1] = a > 0 ? Math.round(255 * g / a) : 0;
                out[o + 2] = a > 0 ? Math.round(255 * b / a) : 0;
                out[o + 3] = Math.round(255 * a / n);
            }
        }
        return out;
    }
}

function rgba(r, g, b, a = 1) {
    return [r, g, b, a * 255];
}

function mix(c1, c2, t) {
    return [
        c1[0] + (c2[0] - c1[0]) * t,
        c1[1] + (c2[1] - c1[1]) * t,
        c1[2] + (c2[2] - c1[2]) * t,
        (c1[3] === undefined ? 255 : c1[3]) + ((c2[3] === undefined ? 255 : c2[3]) - (c1[3] === undefined ? 255 : c1[3])) * t,
    ];
}

function makeRandom(seed) {
    let state = (Math.abs(Math.floor(seed)) % 2147483646) + 1;
    return () => (state = (state * 16807) % 2147483647) / 2147483647;
}

function archInside(x, y, left, right, base, arcY, radius) {
    if (x < left || x > right || y > base) return false;
    if (y >= arcY) return true;
    const cx = (left + right) / 2, dx = x - cx, dy = y - arcY;
    return dx * dx + dy * dy <= radius * radius;
}

function strokeArch(raster, left, right, base, arcY, radius, width, color, clip) {
    const cx = (left + right) / 2;
    raster.line(left, base, left, arcY, width, color, clip);
    raster.line(right, arcY, right, base, width, color, clip);
    raster.arc(cx, arcY, radius, width, color, clip, Math.PI, Math.PI * 2, 64);
}

// --- Груда валунов и арка (вход снаружи, 168x124) ---
const ARCH_W = 168, ARCH_H = 124;

function drawRocks(raster, cx, base) {
    const rand = makeRandom(1);

    raster.ellipse(cx, base - 40, 92, 62, rgba(15, 12, 10, 0.5));

    const rows = [
        {y: 112, half: 12, step: 18, radius: 12},
        {y: 94, half: 34, step: 22, radius: 15},
        {y: 76, half: 50, step: 24, radius: 18},
        {y: 58, half: 58, step: 26, radius: 20},
        {y: 40, half: 62, step: 26, radius: 20},
        {y: 22, half: 64, step: 26, radius: 20},
    ];
    const shades = [[141, 133, 118], [122, 114, 100], [108, 101, 88]];

    rows.forEach((row) => {
        const count = Math.max(1, Math.round(2 * row.half / row.step)),
            step = count > 1 ? 2 * row.half / count : 0;
        for (let i = 0; i <= count; i++) {
            const radius = row.radius * (0.85 + rand() * 0.4),
                x = cx - row.half + i * step + (rand() - 0.5) * 8,
                y = base - row.y + (rand() - 0.5) * 6;
            drawBoulder(raster, x, y, radius, rand, shades);
        }
    });

    for (let i = 0; i < 6; i++) {
        const side = i % 2 ? 1 : -1;
        drawBoulder(raster, cx + side * (72 + rand() * 20), base - 4 + rand() * 10, 3 + rand() * 4, rand, shades);
    }
}

function drawBoulder(raster, x, y, radius, rand, shades) {
    const points = 8,
        shade = shades[Math.floor(rand() * shades.length)],
        poly = [];
    for (let i = 0; i < points; i++) {
        const angle = i * Math.PI * 2 / points + rand() * 0.3,
            r = radius * (0.8 + rand() * 0.3);
        poly.push([x + Math.cos(angle) * r, y + Math.sin(angle) * r * 0.85]);
    }
    raster.polygon(poly, (px, py) => {
        const t = Math.max(0, Math.min(1, ((px - (x - radius)) + (py - (y - radius))) / (4 * radius)));
        if (t < 0.45) return mix(rgba(176, 168, 152), rgba(shade[0], shade[1], shade[2]), t / 0.45);
        return mix(rgba(shade[0], shade[1], shade[2]), rgba(61, 55, 46), (t - 0.45) / 0.55);
    }, rgba(25, 21, 16, 0.85), 1.5);

    raster.ellipse(x - radius * 0.3, y - radius * 0.35, radius * 0.32, radius * 0.18, rgba(255, 255, 255, 0.14));
}

function drawCaveArchFrame(mode, frame, totalFrames) {
    const W = ARCH_W, H = ARCH_H,
        raster = new Raster(W, H),
        cx = W / 2, base = H,
        pulse = 0.5 + 0.5 * Math.sin(frame / totalFrames * Math.PI * 2),
        open = mode !== 'closed';

    drawRocks(raster, cx, base);

    const outerRadius = 41, innerRadius = 27,
        arcY = base - 27,
        outerLeft = cx - outerRadius, outerRight = cx + outerRadius,
        innerLeft = cx - innerRadius, innerRight = cx + innerRadius;

    // Каменная арка
    raster.fill((x, y) => archInside(x, y, outerLeft, outerRight, base, arcY, outerRadius), (x, y) => {
        const t = Math.max(0, Math.min(1, (y - (arcY - outerRadius)) / (base - (arcY - outerRadius))));
        return mix(rgba(138, 128, 112), rgba(77, 70, 59), t);
    }, [outerLeft - 2, arcY - outerRadius - 2, outerRight + 2, base + 2]);
    strokeArch(raster, outerLeft, outerRight, base, arcY, outerRadius, 2, rgba(44, 40, 34));

    // Камни кладки
    const mortar = rgba(30, 26, 20, 0.65);
    for (let i = 1; i < 7; i++) {
        const a = Math.PI + i * Math.PI / 7;
        raster.line(cx + Math.cos(a) * innerRadius, arcY + Math.sin(a) * innerRadius,
            cx + Math.cos(a) * outerRadius, arcY + Math.sin(a) * outerRadius, 1, mortar,
            (x, y) => archInside(x, y, outerLeft, outerRight, base, arcY, outerRadius));
    }
    for (let yy = arcY + 6; yy < base - 4; yy += 11) {
        raster.line(outerLeft, yy, innerLeft, yy, 1, mortar,
            (x, y) => archInside(x, y, outerLeft, outerRight, base, arcY, outerRadius));
        raster.line(innerRight, yy, outerRight, yy, 1, mortar,
            (x, y) => archInside(x, y, outerLeft, outerRight, base, arcY, outerRadius));
    }

    // Тёмный провал
    const innerTest = (x, y) => archInside(x, y, innerLeft, innerRight, base, arcY, innerRadius);
    raster.fill(innerTest, (x, y) => {
        const d = Math.hypot(x - cx, (y - (base - 16)) * 0.85) / (innerRadius + 18),
            t = Math.max(0, Math.min(1, d));
        return mix(rgba(1, 0, 3), rgba(21, 16, 32), t);
    }, [innerLeft - 1, arcY - innerRadius - 1, innerRight + 1, base + 1]);

    if (open) {
        // Мерцание изнутри: фиолетовый свет, в pulsat-кадрах ярче
        const strength = mode === 'pulse' ? 0.55 + 0.25 * pulse : 0.48 + 0.12 * pulse;
        raster.fill(innerTest, (x, y) => {
            const d = Math.hypot(x - cx, y - (base - 10)) / (innerRadius + 14),
                t = Math.max(0, 1 - d);
            return rgba(160, 100, 230, strength * t * t);
        }, [innerLeft, arcY - innerRadius, innerRight, base]);

        // Пара светлых искр в проёме
        for (let i = 0; i < 4; i++) {
            const phase = (frame / totalFrames + i * 0.27) % 1,
                sx = cx + Math.sin(i * 2.3 + frame * 0.7) * (innerRadius * 0.55),
                sy = base - 8 - phase * (innerRadius * 1.4),
                rr = 1.3 + 0.8 * Math.sin(phase * Math.PI);
            raster.ellipse(sx, sy, rr, rr, rgba(210, 170, 255, 0.55 * (1 - phase) + 0.15), innerTest);
        }
    }
    else {
        // Решётка: закрыто
        const grate = rgba(150, 150, 150, 0.9);
        for (let xx = innerLeft + 5; xx < innerRight; xx += 9) {
            raster.line(xx, arcY - innerRadius, xx, base, 3, grate, innerTest);
        }
        raster.line(innerLeft, base - 18, innerRight, base - 18, 3, grate, innerTest);

        // Лёгкий морозный блик на решётке (два кадра)
        if (frame % 2) {
            raster.fill(innerTest, (x, y) => {
                const d = Math.hypot(x - (cx + 8), y - (base - 42)) / 14;
                return rgba(190, 205, 235, 0.08 * Math.max(0, 1 - d));
            }, [innerLeft, arcY, innerRight, base]);
        }

        // Закрытый вход чуть темнее
        raster.fill((x, y) => archInside(x, y, outerLeft, outerRight, base, arcY, outerRadius), rgba(0, 0, 0, 0.22),
            [outerLeft, arcY - outerRadius, outerRight, base]);
    }

    if (mode === 'pulse') {
        // Золотая пульсация задания по внешнему контуру арки
        for (const [w, a] of [[10, 0.12], [6, 0.18], [3, 0.35 + 0.45 * pulse]]) {
            strokeArch(raster, outerLeft - 1, outerRight + 1, base, arcY, outerRadius + 1, w,
                rgba(255, 184, 0, a * (0.7 + 0.3 * pulse)));
        }
    }

    return raster.toBuffer();
}

// --- Проём в стене пещеры (внутри, 144x116) ---
const HOLE_W = 144, HOLE_H = 116;

function drawHoleFrame(kind, frame, totalFrames) {
    const W = HOLE_W, H = HOLE_H,
        raster = new Raster(W, H),
        cx = W / 2, base = H,
        pulse = 0.5 + 0.5 * Math.sin(frame / totalFrames * Math.PI * 2),
        tint = kind === 'exit' ? [90, 220, 160] : [160, 100, 230];

    const outerR = 62, innerR = 44, arcY = 66,
        left = cx - outerR, right = cx + outerR,
        iLeft = cx - innerR, iRight = cx + innerR,
        outerTest = (x, y) => archInside(x, y, left, right, base, arcY, outerR),
        innerTest = (x, y) => archInside(x, y, iLeft, iRight, base, arcY, innerR);

    // Каменный обод проёма
    raster.fill(outerTest, (x, y) => {
        const t = Math.max(0, Math.min(1, (y - (arcY - outerR)) / (base - (arcY - outerR))));
        return mix(rgba(116, 107, 95), rgba(50, 46, 40), t);
    }, [left - 1, arcY - outerR - 1, right + 1, base + 1]);

    // Неровные валуны по краю обода
    const rand = makeRandom(kind === 'exit' ? 7 : 3), shades = [[120, 112, 100], [96, 89, 78], [78, 72, 63]];
    for (let i = 0; i < 12; i++) {
        const a = Math.PI + (i + 0.5) * Math.PI / 12,
            rr = outerR - 3 + (rand() - 0.5) * 5,
            bx = cx + Math.cos(a) * rr,
            by = arcY + Math.sin(a) * rr,
            rad = 8 + rand() * 5;
        drawBoulder(raster, bx, by, rad, rand, shades);
    }
    for (const side of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
            drawBoulder(raster, cx + side * (outerR - 7 + rand() * 3), arcY + 10 + i * 15 + rand() * 4, 9 + rand() * 4, rand, shades);
        }
    }

    // Тёмный провал
    raster.fill(innerTest, (x, y) => {
        const d = Math.hypot(x - cx, (y - (base - 30)) * 0.8) / (innerR + 20),
            t = Math.max(0, Math.min(1, d));
        return mix(rgba(1, 0, 3), rgba(18, 14, 26), t);
    }, [iLeft - 1, arcY - innerR - 1, iRight + 1, base + 1]);

    // Цветное мерцание в проёме (в тон входу: фиолетовый «Наружу», зелёный «Выход»)
    const strength = 0.48 + 0.22 * pulse;
    raster.fill(innerTest, (x, y) => {
        const d = Math.hypot(x - cx, y - (base - 26)) / (innerR + 16),
            t = Math.max(0, 1 - d);
        return rgba(tint[0], tint[1], tint[2], strength * t * t);
    }, [iLeft, arcY - innerR, iRight, base]);

    for (let i = 0; i < 5; i++) {
        const phase = (frame / totalFrames + i * 0.23) % 1,
            sx = cx + Math.sin(i * 2.1 + frame * 0.8) * (innerR * 0.55),
            sy = base - 12 - phase * (innerR * 1.45),
            rr = 1.3 + 0.8 * Math.sin(phase * Math.PI);
        raster.ellipse(sx, sy, rr, rr, rgba(tint[0] + 40, tint[1] + 30, tint[2], 0.5 * (1 - phase) + 0.15), innerTest);
    }

    // Кладка и контур обода
    strokeArch(raster, left, right, base, arcY, outerR, 2, rgba(28, 24, 20, 0.9));
    strokeArch(raster, iLeft, iRight, base, arcY, innerR, 2.5, rgba(18, 15, 12, 0.95), outerTest);
    for (let i = 1; i < 6; i++) {
        const a = Math.PI + i * Math.PI / 6;
        raster.line(cx + Math.cos(a) * innerR, arcY + Math.sin(a) * innerR,
            cx + Math.cos(a) * outerR, arcY + Math.sin(a) * outerR, 1, rgba(30, 26, 20, 0.6), outerTest);
    }
    for (let yy = arcY + 12; yy < base - 4; yy += 14) {
        raster.line(left, yy, iLeft, yy, 1, rgba(30, 26, 20, 0.55), outerTest);
        raster.line(iRight, yy, right, yy, 1, rgba(30, 26, 20, 0.55), outerTest);
    }

    return raster.toBuffer();
}

function buildSheet(width, height, frames, cols, rows) {
    const sheetW = width * cols, sheetH = height * rows,
        out = Buffer.alloc(sheetW * sheetH * 4);
    frames.forEach((frame) => {
        const [col, row] = frame.at;
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const src = (y * width + x) * 4,
                    dst = ((row * height + y) * sheetW + col * width + x) * 4;
                out[dst] = frame.data[src];
                out[dst + 1] = frame.data[src + 1];
                out[dst + 2] = frame.data[src + 2];
                out[dst + 3] = frame.data[src + 3];
            }
        }
    });
    return {width: sheetW, height: sheetH, data: out};
}

function main() {
    const archFrames = [];
    const closedFrames = 2, openFrames = 4, pulseFrames = 4;
    for (let i = 0; i < closedFrames; i++) archFrames.push({at: [i, 0], data: drawCaveArchFrame('closed', i, closedFrames)});
    for (let i = 0; i < openFrames; i++) archFrames.push({at: [i, 1], data: drawCaveArchFrame('open', i, openFrames)});
    for (let i = 0; i < pulseFrames; i++) archFrames.push({at: [i, 2], data: drawCaveArchFrame('pulse', i, pulseFrames)});
    const archSheet = buildSheet(ARCH_W, ARCH_H, archFrames, 4, 3);
    fs.writeFileSync(path.join(OUT, 'cave_arch.png'), encodePng(archSheet.width, archSheet.height, archSheet.data));

    const holeFrames = [];
    for (let i = 0; i < 4; i++) holeFrames.push({at: [i, 0], data: drawHoleFrame('back', i, 4)});
    for (let i = 0; i < 4; i++) holeFrames.push({at: [i, 1], data: drawHoleFrame('exit', i, 4)});
    const holeSheet = buildSheet(HOLE_W, HOLE_H, holeFrames, 4, 2);
    fs.writeFileSync(path.join(OUT, 'cave_hole.png'), encodePng(holeSheet.width, holeSheet.height, holeSheet.data));

    console.log('cave_arch.png: ' + archSheet.width + 'x' + archSheet.height);
    console.log('cave_hole.png: ' + holeSheet.width + 'x' + holeSheet.height);
}

if (require.main === module) main();
module.exports = {drawCaveArchFrame, drawHoleFrame, ARCH_W, ARCH_H, HOLE_W, HOLE_H};
