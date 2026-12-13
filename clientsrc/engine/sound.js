/**
 * Звуковой движок на Web Audio.
 * - один AudioContext и шины master → sfx;
 * - наложение звуков (AudioBufferSourceNode), без обрыва предыдущего;
 * - cooldown и maxInstances на каждый SFX — защита от «пулемёта»;
 * - ошибки загрузки логируются, а не теряются.
 */
// Затухание по расстоянию по умолчанию, px мира: примерно полэкрана слышно в полную силу
const REF_DISTANCE = 300,
    MAX_DISTANCE = 1200,
    // Сколько файлов грузим одновременно
    LOAD_PARALLEL = 6,
    // За сколько секунд гаснет прежняя копия перезапускаемого звука
    RESTART_FADE = 0.03;

export default class SoundEngine {
    /**
     * @param {AudioContext} ctx
     * @param {GainNode} output — шина, к которой подключаемся (обычно sfxGain)
     */
    constructor(ctx, output) {
        this.ctx = ctx;
        this.output = output;
        this.buffers = new Map();   // id → AudioBuffer
        this.defs = new Map();      // id → { src, volume, max, cooldown, rate }
        this.active = new Map();    // id → { count, last }
        this.playing = new Set();   // звучащие сейчас источники - для stopAll
        this.restarting = new Map(); // id → звучащая копия звука с restart: новый запуск гасит её
        this.decoded = new Map();   // src → Promise<AudioBuffer>: один файл грузим один раз, в какой бы теме он ни был
        this._generation = 0;       // смена набора звуков отменяет недогруженный прежний
        this._disposed = false;
    }

    /**
     * Загрузить список звуков.
     * @param {Array<{id,src,volume?,max?,cooldown?,rate?}>} defs
     * @param {(id, ok, err?)=>void} [onProgress]
     */
    async load(defs, onProgress) {
        const generation = this._generation;
        for (const def of defs) this.defs.set(def.id, def);

        // Звука нет намеренно (например, в теме событие беззвучное) - грузить нечего
        const queue = defs.filter(def => def.src);
        // Несколько файлов сразу: по одному на сервере с задержкой загрузка шла десятки секунд
        const worker = async () => {
            while (queue.length) {
                const def = queue.shift();
                try {
                    const buf = await this.decode(def.src);
                    if (this._disposed || generation !== this._generation) return;
                    this.buffers.set(def.id, buf);
                    onProgress && onProgress(def.id, true);
                } catch (e) {
                    if (generation !== this._generation) return;
                    onProgress && onProgress(def.id, false, e);
                }
            }
        };
        await Promise.all(Array.from({ length: LOAD_PARALLEL }, worker));
    }

    /**
     * Сменить набор звуков (звуковую тему): звучащее глушим, прежние звуки забываем, грузим новые.
     * Файлы, уже загруженные раньше, берутся из памяти.
     */
    replace(defs, onProgress) {
        this._generation++;
        this.stopAll();
        this.defs.clear();
        this.buffers.clear();
        return this.load(defs, onProgress);
    }

    /** Поменять один звук (редактор темы): файл берётся из памяти, если уже загружался */
    async update(def) {
        this.defs.set(def.id, def);
        if (!def.src) {
            this.buffers.delete(def.id);
            return;
        }
        const generation = this._generation,
            buf = await this.decode(def.src);
        // За время загрузки звук могли поменять ещё раз
        if (this._disposed || generation !== this._generation || this.defs.get(def.id) !== def) return;
        this.buffers.set(def.id, buf);
    }

    decode(src) {
        let promise = this.decoded.get(src);
        if (!promise) {
            promise = fetch(src)
                .then(res => {
                    if (!res.ok) throw new Error(`HTTP ${res.status}`);
                    return res.arrayBuffer();
                })
                .then(data => this.ctx.decodeAudioData(data));
            // Неудачную загрузку не запоминаем: следующая попытка пойдёт в сеть заново
            promise.catch(() => this.decoded.delete(src));
            this.decoded.set(src, promise);
        }
        return promise;
    }

    /**
     * Проиграть звук по id.
     * @param {string} id
     * @param {{volume?:number, rate?:number, x?:number, y?:number}} [opts]
     * @returns {boolean} удалось ли запустить (false — нет буфера / cooldown / max)
     */
    play(id, opts) {
        if (this._disposed) return false;

        // До первого жеста игрока браузер держит контекст на паузе: запущенные сейчас звуки
        // копились бы и зазвучали разом при разблокировке - пропускаем их
        if (this.ctx.state !== 'running') return false;

        const def = this.defs.get(id);
        const buf = this.buffers.get(id);
        if (!def || !buf) return false;

        const now = performance.now();
        const st = this.active.get(id) || { count: 0, last: 0 };

        const cooldown = def.cooldown != null ? def.cooldown : 60;
        const max = def.max != null ? def.max : 4;

        if (now - st.last < cooldown) return false;
        // Перезапускаемый звук не копится: прежняя копия сейчас затихнет
        if (!def.restart && st.count >= max) return false;

        let vol = (opts && opts.volume != null) ? opts.volume
            : (def.volume != null ? def.volume : 0.4);

        // Затухание по расстоянию, если переданы координаты (смещение от героя):
        // до refDistance - полная громкость, дальше линейно до нуля на maxDistance, ещё дальше - не играем.
        // Проверяем до учёта копии: иначе неслышные далёкие звуки занимали бы места до конца жизни страницы
        if (opts && opts.x != null && opts.y != null) {
            const d = Math.hypot(opts.x, opts.y),
                ref = def.refDistance != null ? def.refDistance : REF_DISTANCE,
                maxDistance = def.maxDistance != null ? def.maxDistance : MAX_DISTANCE;
            if (d > maxDistance) return false;
            if (d > ref) vol *= 1 - (d - ref) / (maxDistance - ref);
        }

        if (def.restart) this.fadeOut(id);

        st.last = now;
        st.count++;
        this.active.set(id, st);

        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        if (opts && opts.rate) src.playbackRate.value = opts.rate;
        else if (def.rate) src.playbackRate.value = def.rate;

        // Небольшая рандомизация высоты для частых SFX (монеты, шаги)
        if (def.randomRate) {
            const r = 1 + (Math.random() * 2 - 1) * def.randomRate;
            src.playbackRate.value *= r;
        }

        const gain = this.ctx.createGain();
        gain.gain.value = vol;
        src.connect(gain);
        gain.connect(this.output);

        let released = false;
        const release = () => {
            if (released) return;
            released = true;
            this.playing.delete(src);
            if (this.restarting.get(id) && this.restarting.get(id).src === src) this.restarting.delete(id);
            st.count = Math.max(0, st.count - 1);
        };

        // Страховка: onended не всегда срабатывает (GC, suspend контекста)
        const fallback = setTimeout(release, (buf.duration * 1000) / src.playbackRate.value + 200);
        src.onended = () => {
            clearTimeout(fallback);
            release();
        };

        this.playing.add(src);
        if (def.restart) this.restarting.set(id, { src, gain });
        src.start(0);
        return true;
    }

    /** Быстро погасить звучащую копию перезапускаемого звука: обрыв без затухания щёлкает */
    fadeOut(id) {
        const prev = this.restarting.get(id);
        if (!prev) return;
        this.restarting.delete(id);
        const t = this.ctx.currentTime;
        try {
            prev.gain.gain.cancelScheduledValues(t);
            prev.gain.gain.setValueAtTime(prev.gain.gain.value, t);
            prev.gain.gain.linearRampToValueAtTime(0, t + RESTART_FADE);
            prev.src.stop(t + RESTART_FADE + 0.01);
        } catch (e) {}
    }

    /**
     * Прослушать файл, не назначая его событию (редактор темы). Новое прослушивание обрывает предыдущее.
     */
    async preview(src, volume) {
        const buf = await this.decode(src);
        if (this._disposed || this.ctx.state !== 'running') return;
        this.stopPreview();
        const source = this.ctx.createBufferSource(),
            gain = this.ctx.createGain();
        source.buffer = buf;
        gain.gain.value = volume != null ? volume : 0.4;
        source.connect(gain);
        gain.connect(this.output);
        source.onended = () => {
            this.playing.delete(source);
            if (this._preview === source) this._preview = null;
        };
        this._preview = source;
        this.playing.add(source);
        source.start(0);
    }

    stopPreview() {
        if (!this._preview) return;
        try { this._preview.stop(); } catch (e) {}
        this.playing.delete(this._preview);
        this._preview = null;
    }

    /** Заглушить всё звучащее (при выходе из сцены). */
    stopAll() {
        for (const src of this.playing) {
            try { src.stop(); } catch (e) {}
        }
        this.playing.clear();
        this.active.clear();
        this.restarting.clear();
    }

    /** Полный сброс (при выходе из игры). */
    dispose() {
        this._disposed = true;
        this.stopAll();
        this.buffers.clear();
        this.decoded.clear();
    }
}
