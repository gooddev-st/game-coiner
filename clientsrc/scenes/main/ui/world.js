import {addTab, isOpen as isSideOpen} from "./side";
import {roomName} from "./roomname";
import quests from "./quests";
import {getHeroLevel} from "../unit";

/**
 * Вкладка «Мир»: карточки всех комнат по уровню входа - замок, уровни мобов, где герой, комнаты из заданий.
 * Телепорты меняют цель, поэтому связей между комнатами нет
 */
export default {setRooms, stop};

// Комнаты мира с сервера (для окна каменного круга)
export function getRooms() {
    return rooms;
}

export function getCurrentRoom() {
    return current;
}

const content = document.getElementById('world-content');

const QUEST_ICONS = {kill: '⚔️', killAny: '⚔️', coins: '🪙', reach: '🧭', dungeon: '🕳️'};

let rooms = [],
    current = null;

addTab('world', () => render());
quests.subscribe(() => isSideOpen('world') && render());


/**
 * @param list - [{ID, min_level, mobs: {min, max}}] с сервера
 * @param roomId - где герой
 */
function setRooms(list, roomId) {
    if (Array.isArray(list)) rooms = list;
    current = roomId;
    isSideOpen('world') && render();
}


function stop() {
    rooms = [];
    current = null;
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
        levels = mobs.min != null ? 'мобы ' + (mobs.min === mobs.max ? mobs.min : mobs.min + '–' + mobs.max) + ' ур.' : 'мирная';

    const questLines = roomQuests.map((quest) =>
        '<li class="' + (quest.state === 'done' ? 'done' : '') + '">' + (QUEST_ICONS[quest.kind] || '📜') + ' ' + escape(quest.text.replace(' (' + roomName(room.ID) + ')', '')) +
        (quest.state === 'done' ? ' ✓' : '') + '</li>').join('');

    return '<div class="world-card' + (here ? ' here' : '') + (locked ? ' locked' : '') + (roomQuests.length ? ' quest' : '') + '">' +
        '<b>' + escape(roomName(room.ID)) + '</b>' +
        (here ? '<span class="world-here">📍 Вы здесь</span>' : '') +
        '<small>' + levels + '</small>' +
        (questLines ? '<ul>' + questLines + '</ul>' : '') +
        '</div>';
}
