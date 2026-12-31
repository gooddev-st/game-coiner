import {addTab, isOpen as isSideOpen, setBadges} from "./side";
import rush from './rush';
import elite from './elite';
import boss from './boss';
import {roomName} from "./roomname";
import quests from "./quests";
import {getHeroLevel} from "../unit";
import {sealIcons} from "../circles";

/**
 * Вкладка «Мир»: карточки всех комнат по уровню входа - замок, уровни мобов, где герой, комнаты из заданий.
 * Телепорты меняют цель, поэтому связей между комнатами нет
 */
export default {setRooms, stop, update, refresh, isUnlocked};

// Комнаты мира с сервера (для окна каменного круга)
export function getRooms() {
    return rooms;
}

export function getCurrentRoom() {
    return current;
}

const content = document.getElementById('world-content');

const QUEST_ICONS = {kill: '⚔️', killAny: '⚔️', coins: '🪙', reach: '🧭', dungeon: '🕳️', gate: '🚪', merge: '✨', commander: '👑', rank: '⭐'};

let rooms = [],
    current = null;

// Какие комнаты герой уже видел открытыми по уровню: новая открывшаяся - синий кружок на вкладке
const SEEN_KEY = 'coiner_rooms_seen';

let lastLevel = null;

addTab('world', () => {
    checkNew(true);
    render();
});
quests.subscribe(refresh);
// Минуты до ухода элиты
setInterval(() => (elite.any() || boss.any()) && refresh(), 15000);


function refresh() {
    isSideOpen('world') && render();
}


// Пускает ли в комнату уровень героя
function isUnlocked(roomId) {
    const room = rooms.find((it) => it.ID === roomId);
    return !!room && room.min_level <= getHeroLevel();
}


/**
 * @param list - [{ID, min_level, mobs: {min, max}}] с сервера
 * @param roomId - где герой
 */
function setRooms(list, roomId) {
    if (Array.isArray(list)) rooms = list;
    if (roomId !== undefined) current = roomId;
    checkNew(isSideOpen('world'));
    isSideOpen('world') && render();
}


/**
 * Данные героя: вырос уровень - могла открыться новая комната
 */
function update(info) {
    if (!('level' in info) || info.level === lastLevel) return;
    lastLevel = info.level;
    checkNew(isSideOpen('world'));
}


function checkNew(markAll) {
    const level = getHeroLevel();
    if (!rooms.length || !level) return;

    const unlocked = rooms.filter((room) => room.min_level <= level).map((room) => room.ID);

    let seen = null;
    try {
        seen = JSON.parse(localStorage.getItem(SEEN_KEY));
    } catch (e) {}

    // Первый заход или вкладку открыли: все открытые считаем виденными
    if (!Array.isArray(seen) || markAll) {
        try {
            localStorage.setItem(SEEN_KEY, JSON.stringify(unlocked));
        } catch (e) {}
        setBadges('world', []);
        return;
    }

    setBadges('world', [{kind: 'new', count: unlocked.filter((id) => seen.indexOf(id) < 0).length}]);
}


function stop() {
    rooms = [];
    current = null;
    lastLevel = null;
    setBadges('world', []);
    content && (content.innerHTML = '');
}


function escape(text) {
    return String(text).replace(/[&<>"]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
}


function render() {
    if (!content) return;

    const level = getHeroLevel(),
        byRoom = {};

    quests.list().forEach((quest) => {
        if (!quest.room || quest.state === 'claimed') return;
        (byRoom[quest.room] = byRoom[quest.room] || []).push(quest);
    });

    const groups = {};
    rooms.forEach((room) => (groups[room.min_level] = groups[room.min_level] || []).push(room));

    content.innerHTML = Object.keys(groups).map(Number).sort((a, b) => a - b).map((minLevel) => {
        const locked = minLevel > level,
            cards = groups[minLevel].map((room) => card(room, locked, byRoom[room.ID] || [])).join('');

        return '<div class="world-group' + (locked ? ' locked' : '') + '">' +
            '<div class="world-level">' + (locked ? '🔒 ' : '') + 'С ' + minLevel + ' уровня</div>' +
            '<div class="world-cards">' + cards + '</div></div>';
    }).join('');
}


function card(room, locked, roomQuests) {
    const mobs = room.mobs || {},
        here = room.ID === current,
        hunt = elite.inRoom(room.ID),
        bossHere = boss.inRoom(room.ID),
        levels = mobs.min != null ? 'мобы ' + (mobs.min === mobs.max ? mobs.min : mobs.min + '–' + mobs.max) + ' ур.' : 'мирная';

    const questLines = roomQuests.map((quest) =>
        '<li class="' + (quest.state === 'done' ? 'done' : '') + '">' + (QUEST_ICONS[quest.kind] || '📜') + ' ' + escape(quest.text.replace(' (' + roomName(room.ID) + ')', '')) +
        (quest.state === 'done' ? ' ✓' : '') + '</li>').join('');

    return '<div class="world-card' + (here ? ' here' : '') + (locked ? ' locked' : '') + (roomQuests.length ? ' quest' : '') + '">' +
        '<b>' + escape(roomName(room.ID)) + '</b>' +
        (here ? '<span class="world-here">📍 Вы здесь</span>' : '') +
        (rush.room() === room.ID ? '<span class="world-rush">' + escape(rush.text()) + '</span>' : '') +
        (hunt ? '<span class="world-rush">' + escape(hunt.name) + (hunt.left ? ' · ещё ' + hunt.left + ' мин' : ' · скоро скроется') + '</span>' : '') +
        (bossHere ? '<span class="world-boss">' + escape(bossHere.name) + (bossHere.left ? ' · ещё ' + bossHere.left + ' мин' : ' · скоро скроется') + '</span>' : '') +
        '<small>' + levels + '</small>' +
        (room.ID !== 'finish' ? '<small>Руны: ' + sealIcons(room.ID) + '</small>' : '') +
        (questLines ? '<ul>' + questLines + '</ul>' : '') +
        '</div>';
}
