/**
 * Карточка «Сегодня»: подарок под ёлкой, задания, лихорадка, элита и босс. При входе показывается один раз в день
 * (по Москве), дальше - из меню и клавишей Y. Нажатие на строку закрывает карточку и ставит стрелку к цели
 */
import {isTouchDevice} from "../touch";
import {register, opened, anyOpen} from "./modal";
import guide from "../guide";
import newYear from "../newyear";
import rushUi from "./rush";
import eliteUi from "./elite";
import bossUi from "./boss";
import quests from "./quests";
import news from "./news";
import {roomName} from "./roomname";
import {getCurrentRoom} from "./world";

export default {start, stop, showOnEntry, show, hide, isOpen};

const panel = document.getElementById('today-panel'),
    backdrop = document.getElementById('today-backdrop'),
    rowsElement = document.getElementById('today-rows'),
    closeButton = document.getElementById('today_close');

const QUEST_ICONS = {kill: '⚔️', killAny: '⚔️', coins: '🪙', reach: '🧭', dungeon: '🕳️', commander: '👑', rank: '⭐', gate: '🚪', merge: '✨', elite: '★', claims: '📜', caves: '🕳️', sharpen: '🗡️'};

// День по Москве: к нему привязаны подарок и задания, он же - ключ «уже показана сегодня»
const SEEN_KEY = 'coiner_today_seen',
    MSK_OFFSET = 3 * 3600 * 1000;

let started = false,
    open = false,
    shownDay = null,
    timer = null,
    rows = [],
    // Состав строк на экране: пока он тот же, меняем только тексты, чтобы не терять нажатие
    shape = '';

register('today', () => hide());

closeButton && closeButton.addEventListener('click', hide, false);
backdrop && backdrop.addEventListener('click', hide, false);
document.getElementById('today_news').addEventListener('click', () => news.show(), false);

['today_button', 'menu_today'].forEach((id) => {
    const button = document.getElementById(id);
    button && button.addEventListener('click', () => {
        button.blur();
        toggle();
    }, false);
});

rowsElement && rowsElement.addEventListener('click', (e) => {
    const button = e.target.closest('.today-row');
    if (!button || button.disabled) return;

    const row = rows[+button.dataset.index];
    if (!row || row.disabled) return;

    if (row.focus) guide.setFocus(row.focus);
    hide();
    row.action && row.action();
}, false);


function start() {
    if (started) return;
    started = true;
    document.addEventListener('keydown', onKeydown, true);
}


function stop() {
    if (!started) return;
    started = false;
    document.removeEventListener('keydown', onKeydown, true);
    hide();
}


function onKeydown(e) {
    // Закрывает только карточку, не панель героя под ней
    if (e.code === 'Escape' && open) {
        e.preventDefault();
        e.stopImmediatePropagation();
        hide();
        return;
    }

    if (isTouchDevice || e.code !== 'KeyY' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    toggle();
}


function dayKey() {
    return new Date(Date.now() + MSK_OFFSET).toISOString().slice(0, 10);
}


function shownToday() {
    const key = dayKey();
    if (shownDay === key) return true;
    try { return localStorage.getItem(SEEN_KEY) === key; } catch (e) { return false; }
}


function markToday() {
    const key = dayKey();
    shownDay = key;
    try { localStorage.setItem(SEEN_KEY, key); } catch (e) {}
}


/**
 * Показать карточку при первом входе за день (если подсказки не выключены и нет открытого окна)
 */
function showOnEntry() {
    if (shownToday() || !guide.enabled() || anyOpen()) return;
    show();
}


function toggle() {
    open ? hide() : started && show();
}


function isOpen() {
    return open;
}


function show() {
    if (!panel || open) return;

    markToday();
    opened('today');
    open = true;
    panel.style.display = 'block';
    backdrop && (backdrop.style.display = 'block');
    render();

    clearInterval(timer);
    timer = setInterval(() => open && render(), 1000);
}


function hide() {
    if (!panel || !open) return;

    open = false;
    clearInterval(timer);
    timer = null;
    panel.style.display = 'none';
    backdrop && (backdrop.style.display = 'none');
}


function leftClock(ms) {
    const total = Math.max(0, Math.ceil(ms / 1000)),
        min = Math.floor(total / 60),
        sec = String(total % 60).padStart(2, '0');
    return min + ':' + sec;
}


function mobLeft(until) {
    const ms = until - Date.now();
    return ms > 0 ? 'ещё ' + leftClock(ms) : 'скоро скроется';
}


// Новый подарок - в полночь по Москве
function giftLeft() {
    const day = 24 * 3600 * 1000,
        min = Math.ceil((day - (Date.now() + 3 * 3600 * 1000) % day) / 60000);
    return min >= 60 ? Math.floor(min / 60) + ' ч ' + min % 60 + ' мин' : min + ' мин';
}


function buildRows() {
    const list = [];

    if (newYear.inSeason()) {
        const ready = newYear.giftReady();
        list.push({
            key: 'gift', icon: '🎁',
            title: ready ? 'Подарок под ёлкой' : 'Подарок под ёлкой уже взят',
            note: ready ? 'в лагере' : 'следующий через ' + giftLeft(),
            disabled: !ready,
            focus: {type: 'gift'},
        });
    }

    const current = quests.list().filter((quest) => (quest.state === 'active' && !quest.week) || quest.state === 'done');
    if (current.length) {
        current.forEach((quest) => list.push({
            key: 'quest:' + quest.id,
            icon: QUEST_ICONS[quest.kind] || '📜',
            title: quest.text,
            note: quest.state === 'done' ? 'готово к сдаче' : quest.progress + '/' + quest.need,
            focus: {type: 'quest', id: quest.id},
        }));
    }
    else {
        list.push({
            key: 'giver', icon: '📜',
            title: 'Дневных заданий нет',
            note: 'возьми у Профессора или Доктора',
            focus: {type: 'giver'},
        });
    }

    const week = quests.week();
    if (week) {
        list.push({
            key: 'week', icon: '🏆',
            title: 'Задания недели: ' + week.done + ' из ' + week.total,
            note: week.done === week.total ? 'всё сдано, новые через ' + week.left : 'за все — эпическая вещь, ещё ' + week.left,
            action: () => quests.open(),
        });
    }

    const rush = rushUi.get();
    if (rush) {
        list.push({
            key: 'rush:' + rush.room, icon: rushUi.icon(rush.kind),
            title: rushUi.title(rush.kind) + (rush.room === getCurrentRoom() ? ' здесь' : ' ' + rush.where),
            note: rushUi.effect(rush.kind) + ' · ещё ' + leftClock(rush.until - Date.now()),
            focus: {type: 'rush', room: rush.room},
        });
    }
    else {
        list.push({key: 'rush', icon: '⚡', title: 'Лихорадки сейчас нет', note: 'появится позже', disabled: true});
    }

    const boss = bossUi.get(),
        elites = eliteUi.list();

    if (boss) {
        list.push({
            key: 'boss:' + boss.room, icon: '👹',
            title: 'Босс: ' + boss.name,
            note: roomName(boss.room) + ' · ' + mobLeft(boss.until),
            focus: {type: 'boss', room: boss.room},
        });
    }
    if (elites.length) {
        elites.forEach((elite) => list.push({
            key: 'elite:' + elite.room, icon: '⭐',
            title: elite.name,
            note: roomName(elite.room) + ' · ' + mobLeft(elite.until),
            focus: {type: 'elite', room: elite.room},
        }));
    }
    if (!boss && !elites.length) {
        list.push({key: 'elite', icon: '⭐', title: 'Элиты и босса сейчас нет', note: 'появится позже', disabled: true});
    }

    return list;
}


function escape(text) {
    return String(text).replace(/[&<>"]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
}


function render() {
    if (!rowsElement) return;

    rows = buildRows();

    const next = JSON.stringify(rows.map((row) => [row.key, row.icon, !!row.disabled]));
    if (next === shape && rowsElement.children.length === rows.length) {
        rows.forEach((row, index) => {
            const body = rowsElement.children[index].querySelector('.today-body');
            [[body.firstElementChild, row.title], [body.lastElementChild, row.note]].forEach(([element, text]) => {
                if (element.textContent !== text) element.textContent = text;
            });
        });
        return;
    }
    shape = next;

    rowsElement.innerHTML = rows.map((row, index) =>
        '<button type="button" class="today-row' + (row.disabled ? ' disabled' : '') + '" data-index="' + index + '"' +
            (row.disabled ? ' disabled' : '') + '>' +
            '<span class="today-icon" aria-hidden="true">' + row.icon + '</span>' +
            '<span class="today-body"><b>' + escape(row.title) + '</b><small>' + escape(row.note) + '</small></span>' +
            (row.disabled ? '' : '<span class="today-go" aria-hidden="true">›</span>') +
        '</button>').join('');
}
