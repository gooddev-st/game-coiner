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
export default {start, stop, update, open: show, refresh, isOpen};

const panel = document.getElementById('circle-panel'),
    content = document.getElementById('circle-content'),
    closeButton = document.getElementById('circle_close'),
    closeX = document.getElementById('circle_close_x');

let started = false,
    // Выбранная комната: отправляет кнопка «Отправиться» на ее карточке
    expanded = null,
    // Комната круга, который только что открыт: пока не нажали кнопку, вместо списка поздравление
    celebrate = null,
    // Испытание хранителя предела для текущей комнаты (приходит с circle-open)
    trial = null;

closeButton && closeButton.addEventListener('click', hide, false);
closeX && closeX.addEventListener('click', hide, false);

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


/**
 * @param info - {discovered, room}: круг только что открыт - сначала поздравление
 */
function show(info) {
    if (!panel) return;
    opened('circle');
    expanded = null;
    celebrate = info && info.discovered ? info.room : null;
    trial = info && info.trial ? info.trial : null;
    panel.style.display = 'block';
    render();

    if (celebrate) {
        try {
            navigator.vibrate && navigator.vibrate([90, 50, 90]);
        }
        catch (e) {
        }
    }
}


function hide() {
    if (!panel) return;
    expanded = null;
    celebrate = null;
    trial = null;
    panel.classList.remove('circle-celebrate');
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
    // Обработчик кликов - до любой отрисовки: иначе кнопки поздравления не работали, пока не показан список
    bindOnce();

    panel.classList.toggle('circle-celebrate', !!celebrate);

    if (celebrate) {
        renderCelebrate();
        return;
    }

    const level = getHeroLevel(),
        questRooms = questsByRoom();

    // Все комнаты мира, кроме финиша: от легких к трудным
    // Только открытые круги: мир открывается постепенно
    const list = getRooms().filter((room) => room.ID !== 'finish' && (isOpened(room.ID) || room.ID === 'start')).sort((a, b) => a.min_level - b.min_level);

    content.innerHTML = trialHtml() + list.map((room) => cardHtml(room, level, questRooms)).join('') +
        (list.length <= 1 ? '<p class="inventory-hint">Других кругов ты пока не открыл. Иди пешком через проходы — встань на круг в новом пределе, и он откроется.</p>' : '');
    bindOnce();
}


function leftText(ms) {
    const total = Math.max(0, Math.ceil(ms / 1000)),
        min = Math.floor(total / 60),
        sec = String(total % 60).padStart(2, '0');
    return min + ':' + sec;
}


// Карточка испытания хранителя в окне круга
function trialHtml() {
    if (!trial) return '';

    const ready = !!trial.ready;
    let note;

    if (!trial.hasSeals) note = 'нужны все три руны предела';
    else if (trial.nextAt && trial.nextAt > Date.now()) note = 'вернётся через ' + leftText(trial.nextAt - Date.now());
    else note = trial.won ? 'испытание предела (награда раз в час)' : 'испытание предела';

    return '<div class="circle-card guardian-card' + (ready ? '' : ' locked') + '">' +
        '<button type="button" class="circle-head" data-trial' + (ready ? '' : ' aria-disabled="true"') + '>' +
        '<b>⚔️ ' + escape(trial.name) + '</b>' +
        '<small>' + note + '</small>' +
        (ready ? '<span class="circle-go">Бросить вызов</span>' : '') +
        '</button></div>';
}


// Круг только что открыт: радость, затем кнопка к списку
function renderCelebrate() {
    content.classList.remove('has-open');

    // Первый круг в игре (старт): объясняем, что это и как пользоваться
    if (celebrate === 'start') {
        content.innerHTML = '<div class="circle-joy">' +
            '<div class="circle-joy-icon">⭕</div>' +
            '<h3>Каменные круги</h3>' +
            '<p>У костра в каждом пределе стоит такой круг. Встань на него — и он откроется.</p>' +
            '<p>С открытого круга можно перенестись к любому другому открытому, а новые круги ищи пешком: проходы между пределами ведут вперёд.</p>' +
            '<div class="circle-joy-buttons"><button type="button" data-joy-stay>Понятно</button></div></div>';
        return;
    }

    content.innerHTML = '<div class="circle-joy">' +
        '<div class="circle-joy-icon">⭕</div>' +
        '<h3>Каменный круг открыт!</h3>' +
        '<p class="circle-joy-room">' + escape(roomName(celebrate)) + '</p>' +
        '<p>Теперь сюда можно вернуться из любого открытого круга.</p>' +
        '<div class="circle-joy-buttons"><button type="button" data-joy-go>Выбрать, куда желаете отправиться</button>' +
        '<button type="button" data-joy-stay class="circle-joy-stay">Остаться тут</button></div></div>';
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
        heroes = room.heroes || [],
        note = here ? '📍 вы здесь' : (locked ? '🔒 с ' + room.min_level + ' уровня' : 'с ' + room.min_level + ' уровня');

    return '<div class="circle-card' + (hasQuest ? ' quest' : '') + (here ? ' here' : '') + (locked ? ' locked' : '') + (selected ? ' selected' : '') + '" data-room="' + escape(room.ID) + '">' +
        '<button type="button" class="circle-head" data-toggle' + (locked || here ? ' aria-disabled="true"' : '') + '>' +
        '<b>' + escape(roomName(room.ID)) + '</b>' +
        '<small>' + note + ' · ' + mobLevels(room) + '</small>' +
        (heroes.length ? '<small>👥 ' + escape(heroes.join(', ')) + '</small>' : '') +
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
        if (e.target.closest('[data-joy-go]')) {
            celebrate = null;
            render();
            return;
        }
        if (e.target.closest('[data-joy-stay]')) {
            hide();
            return;
        }

        const trialButton = e.target.closest('[data-trial]');
        if (trialButton) {
            if (trialButton.getAttribute('aria-disabled') !== 'true') {
                events.add('guardian-start', {});
                hide();
            }
            return;
        }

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
