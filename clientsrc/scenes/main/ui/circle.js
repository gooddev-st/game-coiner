import events from "../../../events";
import {register, opened} from "./modal";
import {roomName} from "./roomname";
import {getRooms, getCurrentRoom} from "./world";
import quests from "./quests";
import {getHeroLevel} from "../unit";
import {isOpened, setOpened} from "../circles";

/**
 * Каменный круг (этап 13): окно со всеми комнатами мира. Открывает сервер, когда герой встал на круг;
 * закрывается, когда он сошел. Уровень и расстояние проверяет сервер
 */
export default {start, stop, update, open: show, refresh};

const panel = document.getElementById('circle-panel'),
    content = document.getElementById('circle-content'),
    closeButton = document.getElementById('circle_close');

let started = false,
    // Выбранная комната: отправляет кнопка «Отправиться» на ее карточке
    expanded = null;

closeButton && closeButton.addEventListener('click', hide, false);

register('circle', () => hide());


function start() {
    if (started || !panel) return;
    started = true;
    document.addEventListener('keydown', onKeydown, false);
}


function stop() {
    if (!started) return;
    started = false;
    setOpened([]);
    document.removeEventListener('keydown', onKeydown, false);
    hide();
}


/**
 * Данные героя: сошел с круга - закрываем
 */
function update(info) {
    if (isOpen() && 'nearCircle' in info && !info.nearCircle) hide();
}


function onKeydown(e) {
    if (!isOpen()) return;

    if (e.code === 'Escape') {
        // Сначала снимаем выбор, потом закрываем окно
        if (expanded) select(null);
        else hide();
    }
    else if (e.code === 'ArrowDown' || e.code === 'ArrowUp') {
        const heads = Array.from(content.querySelectorAll('.circle-head:not([aria-disabled])')),
            index = heads.indexOf(document.activeElement);
        if (!heads.length) return;
        e.preventDefault();
        heads[(index + (e.code === 'ArrowDown' ? 1 : -1) + heads.length) % heads.length].focus();
    }
}


function isOpen() {
    return panel && panel.style.display !== 'none';
}


function show() {
    if (!panel) return;
    opened('circle');
    expanded = null;
    panel.style.display = 'block';
    render();
}


function hide() {
    if (!panel) return;
    expanded = null;
    panel.style.display = 'none';
}


function escape(text) {
    return String(text).replace(/[&<>"]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
}


// Список открытых кругов изменился: перерисовываем, если окно открыто
function refresh() {
    isOpen() && render();
}


function render() {
    const level = getHeroLevel(),
        questRooms = questsByRoom();

    // Все комнаты мира, кроме финиша: от легких к трудным
    // Только открытые круги: мир открывается постепенно
    const list = getRooms().filter((room) => room.ID !== 'finish' && isOpened(room.ID)).sort((a, b) => a.min_level - b.min_level);

    content.innerHTML = list.length > 1 ? list.map((room) => cardHtml(room, level, questRooms)).join('') :
        '<p class="inventory-hint">Других кругов ты пока не открыл. Иди пешком через проходы — встань на круг в новой комнате, и он откроется.</p>';
    bindOnce();
}


// Задания по комнатам (сданные не считаем)
function questsByRoom() {
    const result = {};

    quests.list().forEach((quest) => {
        if (quest.room && quest.state !== 'claimed') (result[quest.room] = result[quest.room] || []).push(quest);
    });

    return result;
}


function mobLevels(room) {
    const mobs = room.mobs || {};
    return mobs.min != null ? 'мобы ' + (mobs.min === mobs.max ? mobs.min : mobs.min + '–' + mobs.max) + ' ур.' : 'мирная';
}


function cardHtml(room, level, questRooms) {
    const locked = room.min_level > level,
        here = room.ID === getCurrentRoom(),
        selected = room.ID === expanded && !locked && !here,
        hasQuest = !!(questRooms[room.ID] || []).length,
        note = here ? '📍 вы здесь' : (locked ? '🔒 с ' + room.min_level + ' уровня' : 'с ' + room.min_level + ' уровня');

    return '<div class="circle-card' + (hasQuest ? ' quest' : '') + (here ? ' here' : '') + (locked ? ' locked' : '') + (selected ? ' selected' : '') + '" data-room="' + escape(room.ID) + '">' +
        '<button type="button" class="circle-head" data-toggle' + (locked || here ? ' aria-disabled="true"' : '') + '>' +
        '<b>' + escape(roomName(room.ID)) + '</b>' +
        '<small>' + note + ' · ' + mobLevels(room) + '</small>' +
        (hasQuest ? '<small>📜 задание здесь</small>' : '') +
        // Выбранная карточка: второй клик по ней отправляет героя
        (selected ? '<span class="circle-go">Отправиться</span>' : '') +
        '</button></div>';
}


// Выбрать комнату; перерисовываются только две карточки, список не прыгает
function select(roomId) {
    const previous = expanded;
    expanded = roomId;

    const level = getHeroLevel(),
        questRooms = questsByRoom(),
        rooms = getRooms();

    [previous, expanded].forEach((id) => {
        const room = id && rooms.find((it) => it.ID === id),
            old = id && content.querySelector('.circle-card[data-room="' + id + '"]');
        if (room && old) old.outerHTML = cardHtml(room, level, questRooms);
    });

    // outerHTML создает новый элемент: фокус возвращаем, чтобы Enter сразу подтверждал
    const head = expanded && content.querySelector('.circle-card[data-room="' + expanded + '"] .circle-head');
    if (head) {
        head.focus({preventScroll: true});
        head.scrollIntoView({block: 'nearest'});
    }
}


let bound = false;

function bindOnce() {
    if (bound) return;
    bound = true;

    content.addEventListener('click', (e) => {
        const card = e.target.closest('.circle-card');
        if (!card || !e.target.closest('[data-toggle]')) return;

        const room = card.dataset.room;

        // Недоступная карточка (мал уровень или текущая комната) снимает выбор
        if (card.classList.contains('locked') || card.classList.contains('here')) {
            if (expanded) select(null);
            return;
        }

        // Отправляет только кнопка «Отправиться»; клик в другом месте выбранной карточки просто повторяет выбор
        // С клавиатуры (Enter на выбранной карточке, detail 0) Enter тоже отправляет
        if (e.target.closest('.circle-go') || (e.detail === 0 && room === expanded)) {
            events.add('circle-go', {room});
            hide();
        }
        else if (room !== expanded) select(room);
    }, false);
}
