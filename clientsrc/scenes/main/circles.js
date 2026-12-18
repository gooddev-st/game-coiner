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

export function openedList() {
    return Array.from(opened);
}
