// Генератор звуков окружения (этап 10г): процедурный синтез в WAV, без внешних ресурсов.
// Запуск: node tools/sounds/gen-env.js  (пишет static/sound/env/*.wav)
const fs = require('fs'), path = require('path');
const OUT = path.resolve(__dirname, '../../static/sound/env');
fs.mkdirSync(OUT, {recursive: true});

function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
function noise(n, r) { const a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = r() * 2 - 1; return a; }
function lp(a, sr, f) { const k = 1 - Math.exp(-2 * Math.PI * f / sr); let y = 0; return a.map(x => (y += k * (x - y))); }
function hp(a, sr, f) { const l = lp(a, sr, f); return a.map((x, i) => x - l[i]); }
function bp(a, sr, lo, hi) { const h = hp(a, sr, lo), l = lp(h, sr, hi); return l; }
function mix(a, b, g = 1) { const out = new Float32Array(Math.max(a.length, b.length)); for (let i = 0; i < out.length; i++) out[i] = (a[i] || 0) + (b[i] || 0) * g; return out; }
function gain(a, fn) { return a.map((x, i) => x * (typeof fn === 'function' ? fn(i / a.length, i) : fn)); }
function fade(a, sr, dur = 0.08) { const n = Math.min(Math.floor(dur * sr), a.length >> 1); const out = a.slice(); for (let i = 0; i < n; i++) { const k = i / n; out[i] *= k; out[out.length - 1 - i] *= k; } return out; }
function norm(a, peak = 0.85) { let m = 0; for (const x of a) m = Math.max(m, Math.abs(x)); if (m < 1e-6) return a; const k = peak / m, out = new Float32Array(a.length); for (let i = 0; i < a.length; i++) out[i] = a[i] * k; return out; }
function write(name, samples, sr) {
    const n = samples.length, buf = Buffer.alloc(44 + n * 2);
    buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVE', 8);
    buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
    buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
    buf.write('data', 36); buf.writeUInt32LE(n * 2, 40);
    for (let i = 0; i < n; i++) {
        const v = Math.max(-1, Math.min(1, samples[i]));
        buf.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
    }
    fs.writeFileSync(path.join(OUT, name), buf);
    console.log(name, (buf.length / 1024).toFixed(0) + ' KB');
}
const LOOP_SR = 11025, ONE_SR = 16000;
function loop(name, dur, fn) {
    const sr = LOOP_SR, n = Math.floor(dur * sr), r = rng(name.length * 977 + 13);
    let a = fn(n, sr, r);
    // Петля на стыке: короткий кроссфейд конца в начало
    const f = Math.floor(0.18 * sr), out = new Float32Array(n);
    for (let i = 0; i < n; i++) out[i] = a[i];
    for (let i = 0; i < f; i++) { const k = i / f; out[i] = a[i] * k + a[n - f + i] * (1 - k); }
    write(name, norm(out, 0.7), sr);
}
function one(name, dur, fn) {
    const sr = ONE_SR, n = Math.floor(dur * sr), r = rng(name.length * 131 + 7);
    let a = fn(n, sr, r);
    write(name, norm(fade(a, sr, Math.min(0.03, dur / 4)), 0.8), sr);
}
function sineSweep(sr, n, f0, f1, vib = 0, vibF = 0) {
    const a = new Float32Array(n); let ph = 0;
    for (let i = 0; i < n; i++) {
        const t = i / n, f = f0 + (f1 - f0) * t + (vib ? Math.sin(2 * Math.PI * vibF * i / sr) * vib : 0);
        ph += 2 * Math.PI * f / sr; a[i] = Math.sin(ph);
    }
    return a;
}

// --- Фоновые петли ---
loop('wind.wav', 6, (n, sr, r) => {
    const base = bp(noise(n, r), sr, 160, 620), mid = bp(noise(n, r), sr, 500, 1400);
    return gain(mix(base, mid, 0.35), (t, i) => 0.55 + 0.25 * Math.sin(2 * Math.PI * t * 2 + Math.sin(2 * Math.PI * t) * 1.4) + 0.12 * Math.sin(2 * Math.PI * t * 5));
});
loop('stream.wav', 5, (n, sr, r) => {
    const a = bp(noise(n, r), sr, 500, 3200), b = bp(noise(n, r), sr, 1200, 5000);
    return gain(mix(a, b, 0.4), (t) => 0.55 + 0.18 * Math.sin(2 * Math.PI * t * 7) + 0.12 * Math.sin(2 * Math.PI * t * 13 + 1));
});
loop('waves.wav', 6, (n, sr, r) => {
    const low = bp(noise(n, r), sr, 90, 900), hiss = bp(noise(n, r), sr, 1200, 4500);
    const e = (t) => { const s = Math.sin(Math.PI * ((t * 2) % 1)); return s * s; };
    return mix(gain(low, (t) => 0.25 + 0.75 * e(t)), gain(hiss, (t) => 0.1 + 0.5 * e(t)), 0.35);
});
loop('fireplace.wav', 6, (n, sr, r) => {
    const rumble = gain(lp(noise(n, r), sr, 220), 0.45);
    const a = new Float32Array(n);
    for (let i = 0; i < n; i++) a[i] = rumble[i];
    // треск: короткие вспышки отфильтрованного шума
    for (let k = 0; k < 75; k++) {
        const p = Math.floor(r() * (n - 400)), len = 25 + Math.floor(r() * 140), amp = 0.15 + r() * 0.55;
        const c = bp(noise(len, r), sr, 700 + r() * 900, 4500);
        for (let j = 0; j < len && p + j < n; j++) a[p + j] += c[j] * amp * Math.exp(-j / (len * 0.28));
    }
    return a;
});
loop('cave.wav', 6, (n, sr, r) => {
    const a = new Float32Array(n);
    for (let i = 0; i < n; i++) {
        const t = i / sr;
        a[i] = 0.35 * Math.sin(2 * Math.PI * 55 * t) + 0.22 * Math.sin(2 * Math.PI * 82.5 * t + 0.5) +
            0.15 * Math.sin(2 * Math.PI * 110.2 * t) + 0.06 * Math.sin(2 * Math.PI * 37 * t);
    }
    const air = gain(bp(noise(n, r), sr, 60, 360), (t) => 0.5 + 0.25 * Math.sin(2 * Math.PI * t));
    return mix(a, air, 0.9);
});
loop('fountain.wav', 6, (n, sr, r) => {
    const a = bp(noise(n, r), sr, 900, 5200), b = bp(noise(n, r), sr, 1800, 6500);
    return gain(mix(a, b, 0.45), (t, i) => 0.55 + 0.22 * Math.sin(i * 0.013) * Math.sin(i * 0.031) + 0.1 * Math.sin(i * 0.007));
});

// --- Случайные ---
function chirpSet(name, notes) {
    one(name, notes.reduce((s, x) => s + x.dur + x.gap, 0), (n, sr, r) => {
        let pos = 0; const out = new Float32Array(n);
        for (const note of notes) {
            const len = Math.floor(note.dur * sr), s = sineSweep(sr, len, note.f0, note.f1);
            for (let i = 0; i < len && pos + i < n; i++) out[pos + i] += s[i] * Math.sin(Math.PI * i / len) * (note.amp || 0.8);
            pos += Math.floor((note.dur + note.gap) * sr);
        }
        return out;
    });
}
chirpSet('bird1.wav', [{f0: 2600, f1: 3800, dur: 0.12, gap: 0.06}, {f0: 3000, f1: 2400, dur: 0.16, gap: 0.05}, {f0: 2700, f1: 3900, dur: 0.13, gap: 0.05}]);
chirpSet('bird2.wav', [{f0: 3400, f1: 4200, dur: 0.09, gap: 0.05}, {f0: 3400, f1: 4200, dur: 0.09, gap: 0.05}, {f0: 3600, f1: 2800, dur: 0.18, gap: 0.04}]);
chirpSet('bird3.wav', [{f0: 2200, f1: 3100, dur: 0.18, gap: 0.09}, {f0: 2400, f1: 2000, dur: 0.15, gap: 0.05}]);
chirpSet('bird4.wav', [{f0: 3800, f1: 3000, dur: 0.07, gap: 0.04}, {f0: 3800, f1: 3000, dur: 0.07, gap: 0.04}, {f0: 3800, f1: 3000, dur: 0.07, gap: 0.04}, {f0: 3200, f1: 4200, dur: 0.14, gap: 0.04}]);
one('horse.wav', 0.95, (n, sr, r) => {
    const out = new Float32Array(n); let ph = 0;
    for (let i = 0; i < n; i++) {
        const t = i / n, f = 720 - 360 * t + Math.sin(2 * Math.PI * 24 * i / sr) * 70 * (1 - t * 0.5);
        ph += 2 * Math.PI * f / sr;
        const env = Math.sin(Math.PI * Math.min(1, t * 1.4)) * (0.7 + 0.3 * Math.sin(2 * Math.PI * 16 * t));
        out[i] = (Math.sin(ph) * 0.6 + Math.sin(ph * 2) * 0.25 + Math.sin(ph * 0.5) * 0.2) * env;
    }
    const breath = gain(bp(noise(n, r), sr, 500, 2500), (t) => 0.25 * Math.sin(Math.PI * t));
    return mix(out, breath, 0.5);
});
one('raven.wav', 0.7, (n, sr, r) => {
    const out = new Float32Array(n);
    for (const [start, dur] of [[0, 0.26], [0.33, 0.3]]) {
        const s = Math.floor(start * sr), len = Math.floor(dur * sr);
        const body = sineSweep(sr, len, 620, 420, 30, 70);
        for (let i = 0; i < len && s + i < n; i++) {
            const env = Math.sin(Math.PI * i / len) * (0.65 + 0.35 * Math.sin(2 * Math.PI * 75 * i / sr));
            out[s + i] += (body[i] * 0.7 + Math.sin(i * 0.6) * 0.15) * env;
        }
    }
    return mix(out, gain(bp(noise(n, r), sr, 500, 2200), 0.12), 0.6);
});
function gull(name, fStart, notes) {
    one(name, notes[notes.length - 1].end + 0.05, (n, sr) => {
        const out = new Float32Array(n);
        for (const note of notes) {
            const s = Math.floor(note.start * sr), len = Math.floor((note.end - note.start) * sr);
            const body = sineSweep(sr, len, fStart, fStart * 0.62, fStart * 0.03, 18);
            for (let i = 0; i < len && s + i < n; i++) {
                const env = Math.sin(Math.PI * i / len) ** 0.7;
                out[s + i] += (body[i] * 0.7 + Math.sin(i * 0.4) * 0.12) * env;
            }
        }
        return out;
    });
}
gull('seagull1.wav', 1700, [{start: 0, end: 0.28}, {start: 0.34, end: 0.72}]);
gull('seagull2.wav', 1450, [{start: 0, end: 0.22}, {start: 0.27, end: 0.5}, {start: 0.56, end: 0.88}]);
function cricket(name, rate, f) {
    one(name, 1.25, (n, sr) => {
        const out = new Float32Array(n);
        for (let p = 0; p < n; p += Math.floor(sr / rate)) {
            const len = Math.floor(0.012 * sr);
            for (let i = 0; i < len && p + i < n; i++) {
                const env = Math.sin(Math.PI * i / len);
                out[p + i] += Math.sin(2 * Math.PI * f * i / sr) * env * (0.6 + 0.4 * Math.sin(i * 0.5));
            }
        }
        return gain(out, (t) => Math.sin(Math.PI * t) ** 0.5);
    });
}
cricket('cricket1.wav', 28, 4200);
cricket('cricket2.wav', 22, 3600);
one('bubbles.wav', 0.9, (n, sr, r) => {
    const out = new Float32Array(n);
    for (let k = 0; k < 11; k++) {
        const p = Math.floor(r() * (n - 1600)), len = 600 + Math.floor(r() * 700), f0 = 180 + r() * 180;
        const s = sineSweep(sr, len, f0, f0 * 2.4);
        for (let i = 0; i < len && p + i < n; i++) out[p + i] += s[i] * Math.sin(Math.PI * i / len) * 0.6;
    }
    return out;
});
one('crackle.wav', 1.1, (n, sr, r) => {
    const out = new Float32Array(n);
    for (let k = 0; k < 28; k++) {
        const p = Math.floor(r() * (n - 300)), len = 30 + Math.floor(r() * 120), amp = 0.25 + r() * 0.6;
        const c = bp(noise(len, r), sr, 900 + r() * 1200, 5500);
        for (let i = 0; i < len && p + i < n; i++) out[p + i] += c[i] * amp * Math.exp(-i / (len * 0.3));
    }
    return out;
});
one('drip.wav', 0.3, (n, sr) => {
    const s = sineSweep(sr, Math.floor(0.16 * sr), 950, 380);
    const out = new Float32Array(n);
    for (let i = 0; i < s.length; i++) { const e = Math.exp(-i / (0.045 * sr)); out[i] += s[i] * e; out[Math.floor(0.09 * sr) + i] += s[i] * e * 0.35; }
    return out;
});
one('growl.wav', 1.25, (n, sr, r) => {
    const out = new Float32Array(n); let ph = 0;
    for (let i = 0; i < n; i++) {
        const t = i / n, f = 62 + 28 * Math.sin(2 * Math.PI * 1.5 * t) + 8 * Math.sin(2 * Math.PI * 9 * t);
        ph += 2 * Math.PI * f / sr;
        const env = Math.sin(Math.PI * t) ** 0.8 * (0.65 + 0.35 * Math.sin(2 * Math.PI * 27 * i / sr));
        out[i] = (Math.sin(ph) * 0.6 + Math.sin(ph * 2) * 0.3 + Math.sin(ph * 3) * 0.15) * env;
    }
    return mix(out, gain(bp(noise(n, r), sr, 120, 700), (t) => 0.3 * Math.sin(Math.PI * t)), 0.7);
});
function hammer(name, pitch) {
    one(name, 0.4, (n, sr, r) => {
        const out = new Float32Array(n);
        const partials = [1, 1.53, 2.27, 3.4, 4.9];
        for (let k = 0; k < partials.length; k++) {
            const f = pitch * partials[k], amp = 0.7 / (k + 1);
            for (let i = 0; i < n; i++) out[i] += Math.sin(2 * Math.PI * f * i / sr) * amp * Math.exp(-i / ((0.08 / (1 + k * 0.35)) * sr));
        }
        const hit = bp(noise(Math.floor(0.02 * sr), r), sr, 1500, 6500);
        for (let i = 0; i < hit.length && i < n; i++) out[i] += hit[i] * 0.5 * Math.exp(-i / (0.005 * sr));
        return out;
    });
}
hammer('smith1.wav', 1250);
hammer('smith2.wav', 1480);
