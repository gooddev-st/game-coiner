/**
 * Отпечаток кода worker'а: сервер сравнивает свой с присланным и показывает в трекере, что машину пора обновить
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

function files(folder) {
    return fs.readdirSync(folder, {withFileTypes: true}).flatMap((item) => {
        const full = path.join(folder, item.name);
        if (item.isDirectory()) return item.name === 'node_modules' ? [] : files(full);
        return item.isFile() && /(\.(js|json|md|yml)|^Dockerfile|^ignore)$/.test(item.name) ? [full] : [];
    });
}

module.exports = () => {
    const hash = crypto.createHash('sha256');
    for (const file of files(__dirname).sort()) hash.update(path.relative(__dirname, file) + '\n').update(fs.readFileSync(file));
    return hash.digest('hex').slice(0, 12);
};
