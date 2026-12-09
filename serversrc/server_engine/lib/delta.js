/**
 * Сжатие сетевых сообщений: округление и рассылка только изменившихся полей
 */
module.exports = {round1, delta};


// Координаты клиенту хватает с точностью до 0.1
function round1(value) {
    return Math.round(value * 10) / 10;
}


/**
 * Поля next, отличающиеся от prev, плюс ID. Без prev - next целиком, без отличий - null
 */
function delta(prev, next) {
    if (!prev) return next;

    const result = {ID: next.ID};
    let changed = false;

    for (const key in next) {
        if (!same(prev[key], next[key])) {
            result[key] = next[key];
            changed = true;
        }
    }

    return changed ? result : null;
}


function same(a, b) {
    if (a === b) return true;
    if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;

    return JSON.stringify(a) === JSON.stringify(b);
}
