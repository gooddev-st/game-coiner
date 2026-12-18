import events from "../../../events";
import {register, opened} from "./modal";
import {roomName} from "./roomname";
import {getRooms, getCurrentRoom} from "./world";
import quests from "./quests";
import {getHeroLevel} from "../unit";

/**
 * Каменный круг (этап 13): окно со всеми комнатами мира. Открывает сервер, когда герой встал на круг;
 * закрывается, когда он сошел. Уровень и расстояние проверяет сервер
 */
export default {start, stop, update, open: show};

const panel = document.getElementById('circle-panel'),
    content = document.getElementById('circle-content'),
    closeButton = document.getElementById('circle_close');

let started = false,
    // Комната, в которую герой собирается: ждём подтверждения
    pending = null;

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
    if (e.code === 'Escape' && isOpen()) hide();
}


function isOpen() {
    return panel && panel.style.display !== 'none';
}


function show() {
    if (!panel) return;
    opened('circle');
    pending = null;
    panel.style.display = 'block';
    render();
}


function hide() {
    if (!panel) return;
    pending = null;
    panel.style.display = 'none';
}


function escape(text) {
    return String(text).replace(/[&<>"]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
}


function render() {
    if (pending) {
        renderConfirm();
        return;
    }

    const level = getHeroLevel(),
        questRooms = {};

    quests.list().forEach((quest) => {
        if (quest.room && quest.state !== 'claimed') questRooms[quest.room] = (questRooms[quest.room] || 0) + 1;
    });

    // Все комнаты мира, кроме финиша: от легких к трудным
    const list = getRooms().filter((room) => room.ID !== 'finish').sort((a, b) => a.min_level - b.min_level);

    content.innerHTML = list.map((room) => {
        const locked = room.min_level > level,
            here = room.ID === getCurrentRoom(),
            mobs = room.mobs || {},
            levels = mobs.min != null ? 'мобы ' + (mobs.min === mobs.max ? mobs.min : mobs.min + '–' + mobs.max) + ' ур.' : 'мирная',
            note = here ? '📍 вы здесь' : (locked ? '🔒 с ' + room.min_level + ' уровня' : 'с ' + room.min_level + ' уровня');

        return '<button type="button" class="circle-card' + (questRooms[room.ID] ? ' quest' : '') + (here ? ' here' : '') + '" data-room="' + escape(room.ID) + '"' +
            (locked || here ? ' disabled' : '') + '>' +
            '<b>' + escape(roomName(room.ID)) + '</b>' +
            '<small>' + note + ' · ' + levels + '</small>' +
            (questRooms[room.ID] ? '<small>📜 задание здесь</small>' : '') +
            '</button>';
    }).join('');

    content.querySelectorAll('button[data-room]').forEach((button) => {
        button.addEventListener('click', () => {
            pending = button.dataset.room;
            render();
        }, false);
    });
}


function renderConfirm() {
    const room = getRooms().find((it) => it.ID === pending);

    content.innerHTML = '<div class="circle-confirm"><p>Отправиться: <b>' + escape(roomName(pending)) + '</b>' +
        (room && room.min_level ? ' (с ' + room.min_level + ' уровня)' : '') + '?</p>' +
        '<div class="circle-confirm-buttons"><button type="button" data-go>Отправиться</button><button type="button" data-cancel>Назад</button></div></div>';

    content.querySelector('[data-go]').addEventListener('click', () => {
        events.add('circle-go', {room: pending});
        hide();
    }, false);
    content.querySelector('[data-cancel]').addEventListener('click', () => {
        pending = null;
        render();
    }, false);
}
