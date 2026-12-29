import {register, opened} from "./modal";
import {roomName} from "./roomname";
import {sealMask, sealCount, sealIcons, shardCount} from "../circles";

/**
 * Окно врат и пещеры (этап 22): почему закрыто и что делать. Легенда печатей показывается всегда полностью.
 */
export default {start, stop, openGate, openRematch, openCave, hide};

const panel = document.getElementById('gate-panel'),
    title = document.getElementById('gate-title'),
    body = document.getElementById('gate-body'),
    closeButton = document.getElementById('gate_close'),
    closeX = document.getElementById('gate_close_x');

let started = false;

register('gate', () => hide());

closeButton && closeButton.addEventListener('click', hide, false);
closeX && closeX.addEventListener('click', hide, false);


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


function onKeydown(e) {
    if (e.code === 'Escape' && panel && panel.style.display !== 'none') hide();
}


function show(titleText, html) {
    if (!panel) return;
    opened('gate');
    title.textContent = titleText;
    body.innerHTML = html;
    panel.style.display = 'block';
}


function hide() {
    if (panel) panel.style.display = 'none';
}


function giverName(roomId) {
    return roomId === 'start' ? 'Профессора' : 'Доктора';
}


function escape(text) {
    return String(text).replace(/[&<>"]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
}


export function openGate(info) {
    const room = info.room,
        mask = sealMask(room),
        sealRow = (bit, icon, name, text) =>
            '<li' + (mask & bit ? ' class="done"' : '') + '>' + (mask & bit ? '✅' : icon) +
            ' <b>' + name + '</b> — ' + text + '</li>';

    const levelLine = info.level < info.minLevel ?
        '<p class="gate-warn">🔒 Нужен ' + info.minLevel + ' уровень (сейчас ' + info.level + ').</p>' : '';

    const html = levelLine +
        '<p>Врата в <b>' + escape(roomName(info.target)) + '</b> закрыты. Для прохода нужны три печати предела <b>' +
            escape(roomName(room)) + '</b>:</p>' +
        '<ul class="gate-seals">' +
            sealRow(1, '🔥', 'Печать охоты', 'сдать задание «Убей …» или «Убей командира» у ' + giverName(room) + ' в этом пределе.') +
            sealRow(2, '💎', 'Печать тайны', 'пройти пещеру этого предела и сдать задание «Пройди пещеру» у ' + giverName(room) + '.') +
            sealRow(8, '🧩', 'Осколки ключа ' + (mask & 8 ? 5 : shardCount(room)) + '/5', 'падают с мобов этого предела всем, кто их бил; с командира сразу два.') +
        '</ul>' +
        '<p>С тремя печатями врата ведут в арену: победи хранителя, чтобы пройти дальше.</p>' +
        '<p>Собрано печатей: <span class="gate-progress">' + sealIcons(room) + '</span> (' + sealCount(room) + ' из 3)</p>';

    show('Врата в ' + roomName(info.target), html);
}


// Хранитель уже побежден и вернулся: пройти дальше или сразиться снова
export function openRematch(info) {
    show('Врата в ' + roomName(info.target),
        '<p>Проход открыт. Хранитель вернулся: за повторную победу дают опыт и монеты.</p>' +
        '<div class="panel-buttons"><button type="button" data-gate="pass">Пройти</button>' +
        '<button type="button" data-gate="fight">Сразиться снова</button></div>');

    body.querySelectorAll('[data-gate]').forEach((button) => button.addEventListener('click', () => {
        hide();
        info[button.dataset.gate]();
    }, false));
}


export function openCave(info) {
    const room = info.room,
        boss = info.bossName;

    show(boss ? 'Подземелье закрыто' : 'Пещера закрыта',
        '<p>Вход в ' + (boss ? 'подземелье' : 'пещеру') + ' сейчас закрыт: нужно активное задание <b>«Пройди пещеру»</b>.</p>' +
        '<p>Возьми его у <b>' + giverName(room) + '</b> в пределе «' + escape(roomName(room)) +
            '» — в разговоре выбери «Задания». В конце ' + (boss ? 'ждёт босс «' + escape(boss) + '»' : 'пещеры ждёт сундук с вещью') + '.</p>');
}
