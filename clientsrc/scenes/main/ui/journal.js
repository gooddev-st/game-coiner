import events from "../../../events";
import {setSink} from "../../../logs";
import {register, opened} from "./modal";
import {RARITY_COLORS, itemName} from './inventory';
import {isTouchDevice} from '../touch';

/**
 * Журнал героя: события с сервера (journal.js) - уровни, смерти, вещи, лавка, задания, комнаты.
 * ПК: лента из последних строк поверх игры и окно истории (кнопка 📜, клавиша J).
 * Телефон: шторка на месте чата
 */
export default {start, stop};

const FEED_LINES = 4,
    FEED_LIFE = 6000, // мс строка видна в ленте
    MAX_ENTRIES = 200;

const ROOM_NAMES = {
    start: 'Старт', forest: 'Лес', glade: 'Поляна', paradise: 'Рай', pandora: 'Пандора', labirint: 'Лабиринт',
    maze: 'Путаница', desert: 'Пустыня', tartar: 'Тартар', hell: 'Ад', sea: 'Море', finish: 'Финиш',
};

// В какую комнату: «в Лес», «в Пустыню»
const ROOM_TO = {
    start: 'на Старт', forest: 'в Лес', glade: 'на Поляну', paradise: 'в Рай', pandora: 'на Пандору', labirint: 'в Лабиринт',
    maze: 'в Путаницу', desert: 'в Пустыню', tartar: 'в Тартар', hell: 'в Ад', sea: 'в Море', finish: 'на Финиш',
};

const MOB_NAMES = {
    gob: 'Гоблин', skeleton: 'Скелет', juk: 'Жук', gunner: 'Стрелок', dead: 'Мертвец', mag: 'Маг',
    kroko: 'Кроко', koil: 'Коил', darka: 'Тёмный', ork: 'Орк', elf: 'Эльф', pirat: 'Пират',
};

const CLASS_NAMES = {warrior: 'Воин', mage: 'Маг', shooter: 'Стрелок'};

const COLORS = {
    good: '#8fe36b',
    bad: '#ff6b5a',
    gold: '#ffb800',
    info: '#f3ead2',
    dim: '#b8a978',
};

const feed = document.getElementById('journal-feed'),
    panel = document.getElementById('journal-panel'),
    panelList = document.getElementById('journal-list'),
    closeButton = document.getElementById('journal_close'),
    shade = document.getElementById('journal-shade'),
    shadeHeader = document.getElementById('journal-header'),
    shadeList = document.getElementById('journal-shade-list'),
    shadeUnread = document.getElementById('journal-unread'),
    button = document.getElementById('journal_button'),
    badge = document.getElementById('journal_button_badge');

const isTouch = isTouchDevice;

let started = false,
    entries = [],
    unread = 0,
    localId = 0;

register('journal', () => hide());

[button, document.getElementById('journal_desk_button')].forEach((element) => element && element.addEventListener('click', (e) => {
    e.stopPropagation();
    if (isTouch) toggleShade();
    else isOpen() ? hide() : show();
}, false));

closeButton && closeButton.addEventListener('click', hide, false);
shadeHeader && shadeHeader.addEventListener('click', toggleShade, false);

// Шторка не пропускает касания в игру
shade && ['mousedown', 'mouseup', 'click', 'touchstart', 'touchend', 'touchmove', 'wheel'].forEach((name) => {
    shade.addEventListener(name, (e) => e.stopPropagation(), false);
});

// Важные игроку сообщения клиента (отключение от сервера) - в журнал, без записи на сервере
setSink((text) => addEntry({id: 'local' + (++localId), type: 'notice', data: {text}, t: Date.now()}, true));


function start() {
    if (started) return;
    started = true;
    events.on('journal', onJournal);
    document.addEventListener('keydown', onKeydown, false);
    if (isTouch && shade) shade.style.display = '';
}


function stop() {
    if (!started) return;
    started = false;
    events.off('journal');
    document.removeEventListener('keydown', onKeydown, false);
    entries = [];
    unread = 0;
    showUnread();
    feed && (feed.textContent = '');
    hide();
    if (shade) {
        shade.style.display = 'none';
        shade.classList.add('collapsed');
    }
}


function onJournal(eventName, type, data) {
    if (!data) return;

    if (type === 'history' && data.list) {
        // История могла прийти позже первых записей сессии: склеиваем по id
        const known = new Set(entries.map((entry) => entry.id));
        data.list.forEach((entry) => known.has(entry.id) || entries.push(entry));
        sortEntries();
        renderLists();
    }

    if (type === 'add' && data.entry) addEntry(data.entry, true);
}


function sortEntries() {
    entries.sort((a, b) => b.t - a.t);
    if (entries.length > MAX_ENTRIES) entries.length = MAX_ENTRIES;
}


function addEntry(entry, fresh) {
    if (entries.some((it) => it.id === entry.id)) return;

    entries.unshift(entry);
    sortEntries();
    renderLists();

    if (!fresh) return;
    showInFeed(entry);

    if (isTouch && shade && shade.classList.contains('collapsed')) {
        unread++;
        showUnread();
    }
}


/**
 * Текст записи: {icon, html, color}
 */
function describe(entry) {
    const d = entry.data || {},
        room = (id) => ROOM_NAMES[id] || id || '',
        mob = (id, level) => (MOB_NAMES[id] || 'Моб') + (level != null ? ' ' + level + ' ур.' : ''),
        item = (it) => it ? '<span style="color:' + (RARITY_COLORS[it.rarity] || COLORS.info) + '">' + escape(itemName(it)) + '</span>' : 'вещь',
        reward = (r) => [r.exp ? '+' + r.exp + ' опыта' : '', r.coins ? '+' + r.coins + ' 🪙' : '', r.item || r.items ? (r.items > 1 ? r.items + ' вещи' : 'вещь') : '']
            .filter(Boolean).join(', ');

    switch (entry.type) {
        case 'level':
            return {icon: '⭐', color: COLORS.gold, html: 'Уровень ' + d.level + ': здоровье ' + d.health + (d.damage ? ', урон +' + d.damage + '%' : '')};
        case 'class':
            return {icon: '🛡', color: COLORS.gold, html: 'Новый класс: ' + (CLASS_NAMES[d.class] || d.class)};
        case 'death':
            return {icon: '💀', color: COLORS.bad, html: (d.player ? 'Тебя убил игрок ' + escape(d.player) : d.mob ? 'Тебя убил ' + mob(d.mob, d.level) : 'Ты погиб') +
                    (d.room ? ' (' + room(d.room) + ')' : '')};
        case 'victory':
            return {icon: '⚔️', color: COLORS.good, html: 'Победа: ' + mob(d.mob, d.level) + (d.room ? ' (' + room(d.room) + ')' : '')};
        case 'item':
            return {icon: '🎁', color: COLORS.info, html: 'Найдено: ' + item(d.item)};
        case 'inventory-full':
            return {icon: '🎒', color: COLORS.bad, html: 'Инвентарь полон — вещь осталась на земле'};
        case 'buy':
            return {icon: '🧪', color: COLORS.info, html: 'Куплено зелье лечения −' + d.price + ' 🪙'};
        case 'sharpen':
            return {icon: '🗡', color: COLORS.info, html: 'Заточка: ' + item(d.item) + ' −' + d.price + ' 🪙'};
        case 'sell':
            return {icon: '💰', color: COLORS.info, html: 'Продано: ' + item(d.item) + ' +' + d.price + ' 🪙'};
        case 'quests-new':
            return {icon: '📜', color: COLORS.gold, html: 'Новые задания на день — у Профессора, Доктора или Наставника'};
        case 'quest-done':
            return {icon: '✔', color: COLORS.good, html: 'Выполнено: ' + escape(d.text || '')};
        case 'quest-claim':
            return {icon: '🏅', color: COLORS.gold, html: 'Сдано: ' + escape(d.text || '') + ' — ' + reward(d)};
        case 'quests-offline':
            return {icon: '🏅', color: COLORS.gold, html: 'Награда за вчерашние задания: ' + reward(d)};
        case 'room':
            return {icon: '🧭', color: COLORS.info, html: room(d.room) + (d.min != null ? ' — мобы ' + (d.min === d.max ? d.min : d.min + '–' + d.max) + ' ур.' : '')};
        case 'teleport-refuse':
            return {icon: '🔒', color: COLORS.dim, html: (ROOM_TO[d.room] || room(d.room)) + ' — с ' + d.need + ' уровня'};
        case 'notice':
            return {icon: '⚠️', color: COLORS.bad, html: escape(d.text || '')};
    }
    return {icon: '•', color: COLORS.dim, html: escape(entry.type)};
}


function lineHtml(entry, withTime) {
    const text = describe(entry);
    return (withTime ? '<span class="journal-time">' + time(entry.t) + '</span>' : '') +
        '<span class="journal-icon">' + text.icon + '</span>' +
        '<span class="journal-text" style="color:' + text.color + '">' + text.html + '</span>';
}


function showInFeed(entry) {
    if (!feed || isTouch) return;

    const line = document.createElement('div');
    line.className = 'journal-line';
    line.innerHTML = lineHtml(entry, false);
    feed.appendChild(line);

    while (feed.children.length > FEED_LINES) feed.removeChild(feed.firstChild);

    setTimeout(() => line.classList.add('fading'), FEED_LIFE);
    setTimeout(() => line.parentNode && line.parentNode.removeChild(line), FEED_LIFE + 800);
}


function renderLists() {
    if (panel && isOpen()) render(panelList);
    if (shade && isTouch) render(shadeList);
}


/**
 * История: новые сверху, разделители по дням
 */
function render(list) {
    if (!list) return;

    if (!entries.length) {
        list.innerHTML = '<p class="journal-empty">Здесь будут твои события: уровни, вещи, задания, сражения.</p>';
        return;
    }

    let day = null;
    list.innerHTML = entries.map((entry) => {
        const label = dayLabel(entry.t),
            head = label !== day ? '<div class="journal-day">' + label + '</div>' : '';
        day = label;
        return head + '<div class="journal-row">' + lineHtml(entry, true) + '</div>';
    }).join('');
}


function dayLabel(t) {
    const date = new Date(t),
        today = new Date(),
        yesterday = new Date(Date.now() - 24 * 3600 * 1000),
        same = (a, b) => a.toDateString() === b.toDateString();

    if (same(date, today)) return 'Сегодня';
    if (same(date, yesterday)) return 'Вчера';
    return date.toLocaleDateString('ru-RU', {day: 'numeric', month: 'long'});
}


function time(t) {
    const date = new Date(t);
    return String(date.getHours()).padStart(2, '0') + ':' + String(date.getMinutes()).padStart(2, '0');
}


function escape(text) {
    return String(text).replace(/[&<>"]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
}


function onKeydown(e) {
    if (isTouch) return;
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (e.repeat) return;

    if (e.code === 'KeyJ') isOpen() ? hide() : show();
    else if (e.code === 'Escape' && isOpen()) hide();
}


function isOpen() {
    return panel && panel.style.display !== 'none';
}


function show() {
    if (!panel) return;
    opened('journal');
    panel.style.display = 'block';
    render(panelList);
    panelList.scrollTop = 0;
}


function hide() {
    panel && (panel.style.display = 'none');
}


function toggleShade() {
    if (!shade) return;

    shade.classList.toggle('collapsed');
    if (!shade.classList.contains('collapsed')) {
        unread = 0;
        showUnread();
        render(shadeList);
        shadeList.scrollTop = 0;
    }
}


function showUnread() {
    const text = unread ? String(unread) : '';
    shadeUnread && (shadeUnread.textContent = text);
    badge && (badge.textContent = text);
}
