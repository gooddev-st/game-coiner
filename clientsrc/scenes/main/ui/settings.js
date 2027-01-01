/**
 * Окно «⚙ Настройки» (TODO.md, этап 10а): качество эффектов комнаты. В 10г сюда же добавится звук.
 * Выбор хранится в браузере; не выбран - на телефоне «простые», на ПК «полные».
 * Если при полных эффектах кадров меньше 40 в секунду - до перезагрузки страницы работают «простые»
 */

import {register, opened} from "./modal";
import {isTouchDevice, isJoystickOn, setJoystickEnabled} from "../touch";
import guide from "../guide";
import predict from "../predict";
import newYear from "../newyear";

export default {start, show, hide, isActive, effects, reducedMotion, isLowered, brighter, setSoundHandler, soundSettings};

const EFFECTS_KEY = 'coiner_effects',
    LIGHT_KEY = 'coiner_light',
    TRACKER_KEY = 'coiner_quest_tracker',
    LEVELS = ['full', 'simple', 'off'],
    LIGHTS = ['normal', 'light'],
    SOUND_KEYS = {sfx: 'coiner_sound_sfx', ambience: 'coiner_sound_ambience', music: 'coiner_sound_music'},
    SOUND_DEFAULTS = {sfx: 100, ambience: 70, music: 50},
    MUTE_KEY = 'coiner_sound_mute',
    // Автоснижение: окно замера и порог
    FPS_WINDOW = 5,
    FPS_MIN = 40,
    // Сколько плохих окон подряд нужно и сколько секунд после старта не замеряем (загрузка комнаты)
    FPS_BAD_WINDOWS = 2,
    FPS_WARMUP = 10,
    // Кадр дольше - пауза (вкладка была скрыта, сборка мусора), в замер не идет
    FRAME_GAP = 0.25;

const panel = document.getElementById('settings-panel'),
    heroMenu = document.getElementById('hero-menu'),
    note = document.getElementById('settings-effects-note'),
    motionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

let soundHandler = null,
    started = false,
    active = false,
    lowered = false,
    measureTime = 0,
    measureFrames = 0,
    badWindows = 0,
    warmup = FPS_WARMUP;

register('settings', () => hide());


function start() {
    if (started || !panel) return;
    started = true;

    ['settings_button', 'menu_settings'].forEach((id) => {
        const button = document.getElementById(id);
        button && button.addEventListener('click', (e) => {
            // Иначе этот же клик закроет меню и окно
            e.stopPropagation();
            heroMenu && heroMenu.classList.remove('open');
            active ? hide() : show();
        }, false);
    });

    const close = document.getElementById('settings_close');
    close && close.addEventListener('click', hide, false);

    for (const input of panel.querySelectorAll('input[name="effects"]')) {
        input.addEventListener('change', () => {
            if (!input.checked) return;
            try { localStorage.setItem(EFFECTS_KEY, input.value); } catch (e) {}
            // Выбрал сам - автоснижение больше не вмешивается до перезагрузки
            lowered = false;
            measureTime = measureFrames = 0;
            render();
        }, false);
    }

    for (const input of panel.querySelectorAll('input[name="light"]')) {
        input.addEventListener('change', () => {
            if (!input.checked) return;
            try { localStorage.setItem(LIGHT_KEY, input.value); } catch (e) {}
            render();
        }, false);
    }

    const tracker = document.getElementById('settings-tracker');
    tracker && tracker.addEventListener('change', () => setTracker(tracker.checked), false);

    const hints = document.getElementById('settings-guide');
    hints && hints.addEventListener('change', () => guide.setEnabled(hints.checked), false);

    const joystick = document.getElementById('settings-joystick');
    joystick && joystick.addEventListener('change', () => setJoystickEnabled(joystick.checked), false);

    for (const kind of Object.keys(SOUND_KEYS)) {
        const slider = document.getElementById('settings-sound-' + kind);
        if (!slider) continue;
        slider.addEventListener('input', () => {
            setSoundValue(kind, Number(slider.value));
            renderSound();
            notifySound();
        }, false);
    }
    const mute = document.getElementById('settings-sound-mute');
    mute && mute.addEventListener('change', () => {
        try { localStorage.setItem(MUTE_KEY, mute.checked ? 'on' : 'off'); } catch (e) {}
        renderSound();
        notifySound();
    }, false);

    const prediction = document.getElementById('settings-prediction');
    prediction && prediction.addEventListener('change', () => predict.setEnabled(prediction.checked), false);

    const holiday = document.getElementById('settings-newyear');
    holiday && holiday.addEventListener('change', () => newYear.setEnabled(holiday.checked), false);

    // Клики в окне не должны уходить в игру (ходьба, выбор цели)
    for (const type of ['mousedown', 'mouseup', 'touchstart', 'touchend', 'click']) {
        panel.addEventListener(type, (e) => e.stopPropagation(), false);
    }

    document.addEventListener('keyup', (e) => {
        if (active && e.key === 'Escape') hide();
    }, false);
}


function show() {
    if (!panel) return;
    opened('settings');
    render();
    panel.style.display = 'block';
    active = true;
}

function hide() {
    if (!panel) return;
    panel.style.display = 'none';
    active = false;
}

function isActive() {
    return active;
}


function soundValue(kind) {
    let value = null;
    try { value = localStorage.getItem(SOUND_KEYS[kind]); } catch (e) {}
    const n = Number(value);
    return value != null && value !== '' && Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : SOUND_DEFAULTS[kind];
}


function setSoundValue(kind, value) {
    try { localStorage.setItem(SOUND_KEYS[kind], String(Math.min(100, Math.max(0, Math.round(value))))); } catch (e) {}
}


function soundMuted() {
    try { return localStorage.getItem(MUTE_KEY) === 'on'; } catch (e) { return false; }
}


/** Громкости звука (0..1) и «Выключить всё» */
function soundSettings() {
    return {
        sfx: soundValue('sfx') / 100,
        ambience: soundValue('ambience') / 100,
        music: soundValue('music') / 100,
        mute: soundMuted(),
    };
}


function setSoundHandler(fn) {
    soundHandler = fn;
    fn && fn(soundSettings());
}


function notifySound() {
    soundHandler && soundHandler(soundSettings());
}


function renderSound() {
    for (const kind of Object.keys(SOUND_KEYS)) {
        const slider = document.getElementById('settings-sound-' + kind),
            label = document.getElementById('settings-sound-' + kind + '-val');
        if (!slider) continue;
        slider.value = soundValue(kind);
        label && (label.textContent = slider.value + '%');
    }
    const mute = document.getElementById('settings-sound-mute');
    if (mute) mute.checked = soundMuted();
}


function chosen() {
    let value = null;
    try { value = localStorage.getItem(EFFECTS_KEY); } catch (e) {}
    if (LEVELS.includes(value)) return value;
    return isTouchDevice ? 'simple' : 'full';
}


/**
 * Светлее ли пещеры и тёмные пределы (настройка «Освещение»)
 */
function brighter() {
    let value = null;
    try { value = localStorage.getItem(LIGHT_KEY); } catch (e) {}
    return value !== 'normal';
}


function chosenLight() {
    let value = null;
    try { value = localStorage.getItem(LIGHT_KEY); } catch (e) {}
    return LIGHTS.includes(value) ? value : 'light';
}


/**
 * Уровень эффектов на этот кадр; dt - секунд с прошлого кадра (для замера скорости)
 */
function effects(dt) {
    const level = chosen();
    if (level !== 'full') return level;
    if (lowered) return 'simple';

    if (warmup > 0) {
        warmup -= Math.min(dt, FRAME_GAP);
    }
    else if (dt > 0 && dt < FRAME_GAP) {
        measureTime += dt;
        measureFrames++;
        if (measureTime >= FPS_WINDOW) {
            badWindows = measureFrames / measureTime < FPS_MIN ? badWindows + 1 : 0;
            if (badWindows >= FPS_BAD_WINDOWS) {
                lowered = true;
                active && render();
            }
            measureTime = measureFrames = 0;
        }
    }
    return lowered ? 'simple' : 'full';
}


function isLowered() {
    return lowered;
}


/**
 * Новая комната грузится - первые секунды скорость не замеряем
 */
export function warmUp() {
    warmup = FPS_WARMUP;
    measureTime = measureFrames = 0;
    badWindows = 0;
}


function reducedMotion() {
    return !!(motionQuery && motionQuery.matches);
}


function trackerOn() {
    try { return localStorage.getItem(TRACKER_KEY) !== 'off'; } catch (e) { return true; }
}


function setTracker(value) {
    try { localStorage.setItem(TRACKER_KEY, value ? 'on' : 'off'); } catch (e) {}
    document.documentElement.classList.toggle('no-quest-tracker', !value);
}

// Выбор прошлого раза применяем при загрузке, до входа в игру
setTracker(trackerOn());


function render() {
    const tracker = document.getElementById('settings-tracker');
    if (tracker) tracker.checked = trackerOn();

    const hints = document.getElementById('settings-guide');
    if (hints) hints.checked = guide.enabled();

    const joystick = document.getElementById('settings-joystick');
    if (joystick) joystick.checked = isJoystickOn();

    const prediction = document.getElementById('settings-prediction');
    if (prediction) prediction.checked = predict.enabled();

    const holiday = document.getElementById('settings-newyear');
    if (holiday) {
        holiday.checked = newYear.enabled();
        holiday.closest('.settings-group').style.display = newYear.inSeason() ? '' : 'none';
    }

    renderSound();

    const level = chosen();
    for (const input of panel.querySelectorAll('input[name="effects"]')) {
        input.checked = input.value === level;
    }

    const light = chosenLight();
    for (const input of panel.querySelectorAll('input[name="light"]')) {
        input.checked = input.value === light;
    }
    if (note) {
        const notes = [];
        if (lowered) notes.push('Игра идет медленно - пока работают простые эффекты.');
        if (reducedMotion()) notes.push('В системе включено «Уменьшить движение» - частиц нет.');
        note.textContent = notes.join(' ');
        note.style.display = notes.length ? '' : 'none';
    }
}
