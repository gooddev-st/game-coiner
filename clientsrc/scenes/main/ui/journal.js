import events from "../../../events";
import {setSink} from "../../../logs";
import {addTab, isOpen as isSideOpen, setDot} from "./side";
import {RARITY_COLORS, itemName} from './inventory';
import {isTouchDevice} from '../touch';
import {ROOM_NAMES} from './roomname';
import {MOB_NAMES, CLASS_NAMES, SKILL_NAMES} from '../names';

/**
 * Журнал героя: события с сервера (journal.js) - уровни, смерти, вещи, лавка, задания, комнаты.
 * История - вкладка «Журнал» панели героя (клавиша J); на ПК еще лента последних строк поверх игры.
 * На телефоне ленты нет: счетчик новых записей на вкладке
 */
export default {start, stop};

const FEED_LINES = 4,
    FEED_LIFE = 6000, // мс строка видна в ленте
    MAX_ENTRIES = 200;

// В какую комнату: «в Лес», «в Пустыню»
const ROOM_TO = {
    start: 'в Срединье', forest: 'в Ванолесье', glade: 'в Свартгорье', paradise: 'в Альвозерье', pandora: 'в Иотунград', labirint: 'в Ниддавелье',
    maze: 'в Нифелье', desert: 'в Гиннунгу', tartar: 'в Хельград', hell: 'в Муспель', sea: 'в Асград', finish: 'в Гьялларброд',
};


const COLORS = {
    good: '#8fe36b',
    bad: '#ff6b5a',
    gold: '#ffb800',
    info: '#f3ead2',
    dim: '#b8a978',
};

const feed = document.getElementById('journal-feed'),
    list = document.getElementById('journal-list');

const isTouch = isTouchDevice;

let started = false,
    entries = [],
    unread = 0,
    localId = 0;

addTab('journal', () => {
    unread = 0;
    showUnread();
    render();
    const scroller = list && list.closest('.side-content');
    scroller && (scroller.scrollTop = 0);
});

// Важные игроку сообщения клиента (отключение от сервера) - в журнал, без записи на сервере
setSink((text) => addEntry({id: 'local' + (++localId), type: 'notice', data: {text}, t: Date.now()}, true));


function start() {
    if (started) return;
    started = true;
    events.on('journal', onJournal);
}


function stop() {
    if (!started) return;
    started = false;
    events.off('journal');
    entries = [];
    unread = 0;
    showUnread();
    feed && (feed.textContent = '');
}


function onJournal(eventName, type, data) {
    if (!data) return;

    if (type === 'history' && data.list) {
        // История могла прийти позже первых записей сессии: склеиваем по id
        const known = new Set(entries.map((entry) => entry.id));
        data.list.forEach((entry) => known.has(entry.id) || entries.push(entry));
        sortEntries();
        render();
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
    render();

    if (!fresh) return;
    showInFeed(entry);

    // На ПК новое видно в ленте, на телефоне - счетчик на вкладке
    if (isTouch && !isSideOpen('journal')) {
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
            return {icon: '⭐', color: COLORS.gold, html: 'Уровень ' + d.level + ': здоровье ' + d.health + (d.damage ? ', урон +' + d.damage + '%' : '') +
                    (d.skills ? '. Новое умение: ' + d.skills.map((id) => SKILL_NAMES[id] || escape(id)).join(', ') : '')};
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
            return {icon: '<img class="item-icon-inline" src="i/items/potion-heal.png" alt="">', color: COLORS.info, html: 'Куплено зелье лечения' + (d.count > 1 ? ' ×' + d.count : '') + ' −' + d.price + ' 🪙'};
        case 'sharpen':
            return {icon: '🗡', color: COLORS.info, html: 'Заточка: ' + item(d.item) + ' −' + d.price + ' 🪙'};
        case 'companion':
            return {icon: '🐾', color: COLORS.info, html: d.action === 'hire' ?
                'Нанят спутник: ' + escape(d.name) + (d.price ? ' −' + d.price + ' 🪙' : '') : 'Спутник отпущен'};
        case 'sell':
            return {icon: '💰', color: COLORS.info, html: 'Продано: ' + item(d.item) + ' +' + d.price + ' 🪙'};
        case 'quests-new':
            return {icon: '📜', color: COLORS.gold, html: 'Новые задания на день — у квестодателя'};
        case 'quest-done':
            return {icon: '✔', color: COLORS.good, html: 'Выполнено: ' + escape(d.text || '')};
        case 'quest-claim':
            return {icon: '🏅', color: COLORS.gold, html: 'Сдано: ' + escape(d.text || '') + ' — ' + reward(d)};
        case 'quest-fail':
            return {icon: '✖', color: COLORS.dim, html: (d.week ? 'Не выполнено до конца недели: ' : 'Не выполнено до конца суток: ') + escape(d.text || '')};
        case 'quests-offline':
            return {icon: '🏅', color: COLORS.gold, html: (d.week ? 'Награда за прошлую неделю: ' : 'Награда за вчерашние задания: ') + reward(d)};
        case 'week-done':
            return {icon: '🏆', color: COLORS.gold, html: 'Все задания недели сданы: эпическая вещь'};
        case 'room':
            return {icon: '🧭', color: COLORS.info, html: room(d.room) + (d.min != null ? ' — мобы ' + (d.min === d.max ? d.min : d.min + '–' + d.max) + ' ур.' : '')};
        case 'circle':
            return {icon: '⭕', color: COLORS.info, html: 'Открыт каменный круг: ' + room(d.room)};
        case 'merge':
            return {icon: '✨', color: COLORS.gold, html: 'Объединение вещей: ' + reward({item: d.item})};
        case 'zone':
            return {icon: '<img class="item-icon-inline" src="i/items/key-cemetery.png" alt="">', color: COLORS.gold, html: 'Найден ключ: открыто Старое кладбище'};
        case 'seal': {
            const icons = {hunt: '🔥', secret: '💎', shards: '<img class="item-icon-inline" src="i/items/shard.png" alt="">', guardian: '👑'},
                names = {hunt: 'охоты', secret: 'тайны', shards: 'памяти', guardian: 'хранителя'};
            return {icon: icons[d.seal] || '🔖', color: COLORS.gold, html: 'Руна ' + (names[d.seal] || '') + ': ' + room(d.room)};
        }
        case 'trophy':
            return {icon: '<img class="item-icon-inline" src="i/items/trophy-' + escape(d.mob) + '.png" alt="">', color: COLORS.gold, html: 'Трофей: ' + escape(d.name) + ' (' + room(d.room) + ')' +
                    (d.full ? '. Набор собран: +' + d.bonus + '% к урону в этом пределе' : '')};
        case 'achievement':
            return {icon: '🏅', color: COLORS.gold, html: (d.count ? 'Новых достижений: ' + d.count : 'Достижение: ' + escape(d.name) + ', титул «' + escape(d.title) + '»') + ' — +' + d.coins + ' 🪙'};
        case 'boss-win':
            return {icon: '👹', color: COLORS.gold, html: 'Босс «' + escape(d.name || 'Босс') + '» повержен (' + room(d.room) + ')'};
        case 'guardian-enter':
            return {icon: '⚔️', color: COLORS.info, html: 'Испытание предела: ' + room(d.room)};
        case 'guardian-win':
            return {icon: '👑', color: COLORS.gold, html: (d.room === 'sea' ? 'Хранитель Асграда повержен, новое Древо проросло (' + room(d.room) + ')' : 'Хранитель повержен (' + room(d.room) + ')') + ': ' + reward({exp: d.exp, coins: d.coins, item: d.item})};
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


/**
 * История: новые сверху, разделители по дням
 */
function render() {
    if (!list || !isSideOpen('journal')) return;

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


function showUnread() {
    setDot('journal', unread);
}
