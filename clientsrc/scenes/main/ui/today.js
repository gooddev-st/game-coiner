/**
 * Карточка «Сегодня» при входе: подарок под ёлкой, дневные задания, лихорадка и элита.
 * Нажатие на строку закрывает карточку и ставит стрелку-подсказку к выбранной цели
 */
import {register, opened, anyOpen} from "./modal";
import guide from "../guide";
import newYear from "../newyear";
import rushUi from "./rush";
import eliteUi from "./elite";
import quests from "./quests";
import {roomName} from "./roomname";
import {getCurrentRoom} from "./world";

export default {start, stop, showOnEntry, show, hide, isOpen};

const panel = document.getElementById('today-panel'),
    backdrop = document.getElementById('today-backdrop'),
    rowsElement = document.getElementById('today-rows'),
    closeButton = document.getElementById('today_close');

const QUEST_ICONS = {kill: '⚔️', killAny: '⚔️', coins: '🪙', reach: '🧭', dungeon: '🕳️', commander: '👑', rank: '⭐', gate: '🚪', merge: '✨', elite: '★', claims: '📜', caves: '🕳️', sharpen: '🗡️'};

let started = false,
    open = false,
    shownOnEntry = false,
    timer = null,
    rows = [];

register('today', () => hide());

closeButton && closeButton.addEventListener('click', hide, false);
backdrop && backdrop.addEventListener('click', hide, false);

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
    document.addEventListener('keydown', onKeydown, false);
}


function stop() {
    if (!started) return;
    started = false;
    shownOnEntry = false;
    document.removeEventListener('keydown', onKeydown, false);
    hide();
}


function onKeydown(e) {
    if (e.code === 'Escape' && open) {
        e.preventDefault();
        hide();
    }
}


/**
 * Показать карточку один раз при входе в игру (если подсказки не выключены и нет открытого окна)
 */
function showOnEntry() {
    if (shownOnEntry) return;
    shownOnEntry = true;

    if (!guide.enabled() || anyOpen()) return;
    show();
}


function isOpen() {
    return open;
}


function show() {
    if (!panel || open) return;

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


function eliteLeft(ms) {
    const min = Math.max(0, Math.ceil(ms / 60000));
    return min ? 'ещё ' + min + ' мин' : 'скоро скроется';
}


function buildRows() {
    const list = [];

    if (newYear.inSeason()) {
        const ready = newYear.giftReady();
        list.push({
            key: 'gift', icon: '🎁',
            title: ready ? 'Подарок под ёлкой' : 'Подарок под ёлкой уже взят',
            note: ready ? 'в лагере' : 'следующий — завтра',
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
            key: 'rush', icon: '⚡',
            title: rushUi.title(rush.kind) + (rush.room === getCurrentRoom() ? ' здесь' : ' ' + rush.where),
            note: leftClock(rush.until - Date.now()),
            focus: {type: 'rush', room: rush.room},
        });
    }
    else {
        list.push({key: 'rush', icon: '⚡', title: 'Лихорадки сейчас нет', note: 'появится позже', disabled: true});
    }

    const elites = eliteUi.list();
    if (elites.length) {
        elites.forEach((elite) => list.push({
            key: 'elite:' + elite.room, icon: '⭐',
            title: elite.name,
            note: roomName(elite.room) + ' · ' + eliteLeft(elite.until - Date.now()),
            focus: {type: 'elite', room: elite.room},
        }));
    }
    else {
        list.push({key: 'elite', icon: '⭐', title: 'Элиты сейчас нет', note: 'появится позже', disabled: true});
    }

    return list;
}


function escape(text) {
    return String(text).replace(/[&<>"]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
}


function render() {
    if (!rowsElement) return;

    rows = buildRows();
    rowsElement.innerHTML = rows.map((row, index) =>
        '<button type="button" class="today-row' + (row.disabled ? ' disabled' : '') + '" data-index="' + index + '"' +
            (row.disabled ? ' disabled' : '') + '>' +
            '<span class="today-icon" aria-hidden="true">' + row.icon + '</span>' +
            '<span class="today-body"><b>' + escape(row.title) + '</b><small>' + escape(row.note) + '</small></span>' +
            (row.disabled ? '' : '<span class="today-go" aria-hidden="true">›</span>') +
        '</button>').join('');
}
