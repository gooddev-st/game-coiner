/**
 * Звуки окружения комнаты (TODO.md, этап 10г): фоновая петля, случайные звуки, звуки от объектов.
 * Работает через свою шину громкости (output), независимую от звуков событий.
 * До первого жеста игрока (AudioContext на паузе) ничего не запускает и не копит.
 */
import { ENV_BY_ID } from "../sounds";

const RANDOM_MIN = 4,
    RANDOM_MAX = 15,
    // Плавная смена комнаты, с
    FADE_OUT = 1.2,
    FADE_IN = 1.5,
    // Запас при остановке после затухания
    STOP_DELAY = 0.1,
    // Затухание по расстоянию по умолчанию, px
    REF_DISTANCE = 260,
    MAX_DISTANCE = 800;

export default class AmbienceEngine {
    constructor(ctx, output) {
        this.ctx = ctx;
        this.output = output;
        this.buffers = new Map(); // id → AudioBuffer
        this.decoded = new Map(); // src → Promise<AudioBuffer>
        this.plan = null;
        this.key = null;
        this.token = 0;
        this.ready = false;
        this.started = false;
        this.background = null;
        this.objects = [];
        this.randomTimer = 0;
        this.playing = new Set();
        this.onError = null;
    }

    decode(src) {
        let promise = this.decoded.get(src);
        if (!promise) {
            promise = fetch(src)
                .then((res) => {
                    if (!res.ok) throw new Error(`HTTP ${res.status}`);
                    return res.arrayBuffer();
                })
                .then((data) => this.ctx.decodeAudioData(data));
            promise.catch(() => this.decoded.delete(src));
            this.decoded.set(src, promise);
        }
        return promise;
    }

    loadId(id) {
        if (this.buffers.has(id)) return Promise.resolve(this.buffers.get(id));
        const def = ENV_BY_ID[id];
        if (!def || !def.src) return Promise.resolve(null);
        return this.decode(def.src).then((buf) => {
            this.buffers.set(id, buf);
            return buf;
        });
    }

    /**
     * Сменить окружение (при входе в комнату).
     * @param key - ключ комнаты (start, forest, ...; для пещер - dungeon)
     * @param plan - { background, random, objects } с уже известными координатами объектов
     */
    setRoom(key, plan) {
        if (key === this.key && this.plan === plan) return;
        this.key = key;
        this.plan = plan;
        this.token++;
        const token = this.token;
        this.ready = false;

        this.stopSources(FADE_OUT);

        const ids = new Set();
        if (plan.background) ids.add(plan.background.id);
        for (const r of plan.random || []) ids.add(r.id);
        for (const o of plan.objects || []) {
            if (o.kind === "loop") ids.add(o.id);
            for (const id of o.ids || []) ids.add(id);
        }
        for (const id of ids) {
            this.loadId(id).catch((e) => this.onError && this.onError(id, e));
        }
        Promise.all([...ids].map((id) => this.loadId(id).catch(() => null))).then(() => {
            if (token !== this.token) return;
            this.ready = true;
            this.startPending();
        });
    }

    /** Остановить всё (выход из сцены) */
    stop() {
        this.token++;
        this.key = null;
        this.plan = null;
        this.ready = false;
        this.stopSources(0.15);
        this.buffers.clear();
    }

    stopSources(fade) {
        const t = this.ctx.currentTime;
        const fadeNode = (src, gain) => {
            try {
                gain.gain.cancelScheduledValues(t);
                gain.gain.setValueAtTime(gain.gain.value, t);
                gain.gain.linearRampToValueAtTime(0, t + fade);
                src.stop(t + fade + STOP_DELAY);
            } catch (e) {}
            this.playing.delete(src);
        };
        if (this.background) {
            fadeNode(this.background.src, this.background.gain);
            this.background = null;
        }
        for (const o of this.objects) {
            if (o.node) fadeNode(o.node.src, o.node.gain);
        }
        this.objects = [];
        for (const p of this.playing) {
            try { p.src.stop(t + fade + STOP_DELAY); } catch (e) {}
        }
        this.playing.clear();
        this.started = false;
    }

    running() {
        return this.ctx.state === "running";
    }

    startPending() {
        if (!this.ready || !this.plan || !this.running()) return;
        if (this.started) return;
        this.started = true;
        const plan = this.plan;
        if (plan.background) this.startBackground(plan.background);
        this.objects = (plan.objects || []).map((o) => ({
            ...o,
            node: o.kind === "loop" ? this.startLoop(o) : null,
            timer: o.kind === "oneshot" ? Math.random() * (o.every ? o.every[1] : 2) : 0,
        }));
        this.randomTimer = RANDOM_MIN + Math.random() * (RANDOM_MAX - RANDOM_MIN);
    }

    makeSource(id, loop) {
        const def = ENV_BY_ID[id], buf = this.buffers.get(id);
        if (!def || !buf) return null;
        const src = this.ctx.createBufferSource(), gain = this.ctx.createGain();
        src.buffer = buf;
        src.loop = !!loop;
        gain.gain.value = 0;
        src.connect(gain);
        gain.connect(this.output);
        return { src, gain, def };
    }

    startBackground(bg) {
        const node = this.makeSource(bg.id, true);
        if (!node) return;
        const t = this.ctx.currentTime,
            def = bg.rate != null ? bg.rate : node.def.rate;
        if (def) node.src.playbackRate.value = def;
        node.gain.gain.setValueAtTime(0, t);
        node.gain.gain.linearRampToValueAtTime(node.def.volume * (bg.volume != null ? bg.volume : 1), t + FADE_IN);
        node.src.start(0);
        this.background = node;
        this.playing.add(node.src);
    }

    startLoop(o) {
        const node = this.makeSource(o.id, true);
        if (!node) return null;
        if (o.rate) node.src.playbackRate.value = o.rate;
        node.src.start(0);
        this.playing.add(node.src);
        return node;
    }

    playOneShot(id, volume, rate) {
        const node = this.makeSource(id, false);
        if (!node) return;
        node.gain.gain.value = volume;
        if (rate) node.src.playbackRate.value = rate;
        node.src.onended = () => {
            this.playing.delete(node.src);
            try { node.src.disconnect(); node.gain.disconnect(); } catch (e) {}
        };
        this.playing.add(node.src);
        node.src.start(0);
    }

    /** Затухание по расстоянию: 1 вблизи, 0 дальше maxDistance */
    attenuation(o, dx, dy) {
        if (dx == null || dy == null) return 1;
        const d = Math.hypot(dx, dy),
            ref = o.refDistance != null ? o.refDistance : REF_DISTANCE,
            max = o.maxDistance != null ? o.maxDistance : MAX_DISTANCE;
        if (d >= max) return 0;
        if (d <= ref) return 1;
        return 1 - (d - ref) / (max - ref);
    }

    /**
     * Каждый кадр: запуск после разблокировки, случайные звуки, громкость объектов по расстоянию до героя.
     * @param dt - секунд с прошлого кадра
     * @param heroX,heroY - положение героя в мире
     */
    update(dt, heroX, heroY) {
        if (!this.plan) return;
        if (!this.running()) return;
        if (!this.started) {
            this.startPending();
            if (!this.started) return;
        }
        const t = this.ctx.currentTime;
        if (dt > 0.25) dt = 0.25;

        // Случайные звуки
        const plan = this.plan;
        if (plan.random && plan.random.length) {
            this.randomTimer -= dt;
            if (this.randomTimer <= 0) {
                const entry = plan.random[Math.floor(Math.random() * plan.random.length)],
                    def = ENV_BY_ID[entry.id];
                if (def) {
                    const vol = def.volume * (entry.volume != null ? entry.volume : 1) * (0.5 + Math.random() * 0.5);
                    this.playOneShot(entry.id, vol, 0.92 + Math.random() * 0.16);
                }
                this.randomTimer = RANDOM_MIN + Math.random() * (RANDOM_MAX - RANDOM_MIN);
            }
        }

        // Объекты
        for (const o of this.objects) {
            const dx = heroX == null || o.x == null ? null : o.x - heroX;
            const dy = heroY == null || o.y == null ? null : o.y - heroY;
            const att = this.attenuation(o, dx, dy);
            if (o.kind === "loop" && o.node) {
                const target = o.node.def.volume * (o.volume != null ? o.volume : 1) * att;
                o.node.gain.gain.setTargetAtTime(target, t, 0.08);
            }
            else if (o.kind === "oneshot") {
                o.timer -= dt;
                if (o.timer <= 0) {
                    const range = o.every || [1.4, 3.2];
                    o.timer = range[0] + Math.random() * (range[1] - range[0]);
                    if (att > 0 && o.ids && o.ids.length) {
                        const id = o.ids[Math.floor(Math.random() * o.ids.length)],
                            def = ENV_BY_ID[id];
                        if (def) this.playOneShot(id, def.volume * (o.volume != null ? o.volume : 1) * att, 0.95 + Math.random() * 0.1);
                    }
                }
            }
        }
    }
}
