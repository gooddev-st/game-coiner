/**
 * Каменные круги, которые герой открыл (приходят с сервера): круг рисуется тусклым, пока не открыт, и попадает в окно выбора, когда открыт
 */
let opened = new Set();

export function setOpened(list) {
    opened = new Set(list || []);
}

export function isOpened(roomId) {
    return opened.has(roomId);
}

// Печати пределов (этап 22): маска 1 - охота, 2 - тайна, 4 - хранитель; приходит с сервера
let seals = {};

export function setSeals(list) {
    seals = Object.assign({}, list || {});
}

export function sealMask(roomId) {
    return seals[roomId] || 0;
}

export function sealCount(roomId) {
    const mask = sealMask(roomId);
    return (mask & 1 ? 1 : 0) + (mask & 2 ? 1 : 0) + (mask & 4 ? 1 : 0);
}

export function sealIcons(roomId) {
    const mask = sealMask(roomId);
    return (mask & 1 ? '🔥' : '▫') + (mask & 2 ? '💎' : '▫') + (mask & 4 ? '👑' : '▫');
}

export function sealsComplete(roomId) {
    return sealMask(roomId) === 7;
}

export function openedList() {
    return Array.from(opened);
}
