/**
 * Проверка картинок трекера: только JPEG, сервером не распаковываются
 */
module.exports = {problem};


// Размеры из заголовка JPEG; null - это не JPEG
function jpegSize(buffer) {
    if (buffer.length < 4 || buffer[0] !== 0xFF || buffer[1] !== 0xD8 ||
        buffer[buffer.length - 2] !== 0xFF || buffer[buffer.length - 1] !== 0xD9) return null;

    let pos = 2;

    while (pos + 9 < buffer.length && buffer[pos] === 0xFF) {
        const marker = buffer[pos + 1];

        // SOF0-SOF15, кроме таблиц и расширений
        if (marker >= 0xC0 && marker <= 0xCF && ![0xC4, 0xC8, 0xCC].includes(marker)) {
            return {height: buffer.readUInt16BE(pos + 5), width: buffer.readUInt16BE(pos + 7)};
        }
        pos += 2 + buffer.readUInt16BE(pos + 2);
    }

    return null;
}


// Что не так с картинкой; пусто - всё в порядке
function problem(buffer, sizeMax, sideMax) {
    if (!Buffer.isBuffer(buffer) || buffer.length > sizeMax) return 'Картинка слишком большая';

    const size = jpegSize(buffer);
    if (!size || !size.width || !size.height || size.width > sideMax || size.height > sideMax) {
        return 'Нужна картинка JPEG не больше ' + sideMax + ' точек по стороне';
    }
    return '';
}
