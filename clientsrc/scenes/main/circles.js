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

// Сданные задания по пределам: открывают проход вперед в первых пределах (приходит с сервера)
let gateClaims = {};

export function setGateClaims(claimed) {
    gateClaims = Object.assign({}, claimed);
}

export function gateClaimed(roomId) {
    return gateClaims[roomId] || 0;
}

export function openedList() {
    return Array.from(opened);
}
