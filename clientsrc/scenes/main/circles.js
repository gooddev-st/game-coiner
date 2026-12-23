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

// Печати пределов (этап 22): маска 1 - охота, 2 - тайна, 8 - осколки, 4 - хранитель побежден; приходит с сервера
let seals = {},
    shards = {},
    next = {};

export function setSeals(data) {
    seals = Object.assign({}, data.list || {});
    shards = Object.assign({}, data.shards || {});
    next = Object.assign({}, data.next || {});
}

// Хранитель побежден - проход открыт, и все три значка считаются собранными
export function guardianWon(roomId) {
    return !!(seals[roomId] & 4);
}

export function sealMask(roomId) {
    return guardianWon(roomId) ? 15 : seals[roomId] || 0;
}

export const SHARDS_NEED = 5;

export function shardCount(roomId) {
    return shards[roomId] || 0;
}

export function sealCount(roomId) {
    const mask = sealMask(roomId);
    return (mask & 1 ? 1 : 0) + (mask & 2 ? 1 : 0) + (mask & 8 ? 1 : 0);
}

export function sealIcons(roomId) {
    const mask = sealMask(roomId);
    return (mask & 1 ? '🔥' : '▫') + (mask & 2 ? '💎' : '▫') + (mask & 8 ? '🧩' : '▫');
}

// Врата пускают: дальше или в арену к хранителю
export function sealsComplete(roomId) {
    return (sealMask(roomId) & 11) === 11;
}

export function rematchReady(roomId) {
    return guardianWon(roomId) && Date.now() >= (next[roomId] || 0);
}

export function openedList() {
    return Array.from(opened);
}
