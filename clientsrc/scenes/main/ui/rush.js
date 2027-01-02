/**
 * Лихорадка: плашка с таймером, вид и комната, где она идёт
 */

import {isTouchDevice} from "../touch";

export default {set, room, get, title, text, icon, effect};

const banner = document.getElementById('rush-banner');

// На телефоне лихорадка в чужой комнате показывается плашкой недолго, потом не мешает
const NOTICE_TIME = 8000;

const KINDS = {
    gold: {title: 'Золотая лихорадка', text: '⚡ Золотая лихорадка: монеты ×2', short: '⚡ ×2'},
    hunt: {title: 'Охотничья лихорадка', text: '✨ Охотничья: опыт за мобов ×1,5', short: '✨ опыт ×1,5'},
    invasion: {title: 'Нашествие', text: '⚔️ Нашествие: мобы ×2, вещи ×2', short: '⚔️ мобы ×2'},
};

let current = null,
    timer = null,
    heroRoom = null,
    noticeUntil = 0,
    stateKey = '';


function kindInfo(kind) {
    return KINDS[kind] || KINDS.gold;
}


function keyOf(state) {
    return state ? [state.room, state.kind || 'gold', state.where].join('|') : '';
}


// state: {room, kind, where, left - секунд} или null; roomId - комната героя
function set(state, roomId) {
    if (roomId !== undefined) heroRoom = roomId;

    const key = keyOf(state);
    if (key !== stateKey) {
        stateKey = key;
        noticeUntil = state && isTouchDevice ? Date.now() + NOTICE_TIME : 0;
    }

    current = state ? {
        room: state.room,
        kind: state.kind || 'gold',
        where: state.where,
        until: Date.now() + state.left * 1000,
    } : null;
    clearInterval(timer);
    timer = current ? setInterval(render, 1000) : null;
    render();
}


function get() {
    return current && current.until > Date.now() ?
        {room: current.room, kind: current.kind, where: current.where, until: current.until} : null;
}


function room() {
    const state = get();
    return state ? state.room : null;
}


function title(kind) {
    return kindInfo(kind).title;
}


function text(kind) {
    return kindInfo(kind || (current && current.kind)).text;
}


// Значок и действие вида: «⚡» и «монеты ×2»
function icon(kind) {
    return kindInfo(kind).text.split(' ')[0];
}


function effect(kind) {
    return kindInfo(kind).text.split(': ')[1];
}


function render() {
    if (!banner) return;

    const now = Date.now(),
        left = current ? Math.ceil((current.until - now) / 1000) : 0,
        visible = left > 0 && (!isTouchDevice || now < noticeUntil || current.room === heroRoom);
    banner.classList.toggle('show', visible);
    if (visible) {
        banner.textContent = kindInfo(current.kind).short + ' ' + current.where + ' · ' +
            Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0');
    }
}
