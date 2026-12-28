/**
 * PIN для выкладки. Хранится только на этой машине, после 5 промахов нужен новый: ./worker.sh pin
 */
const crypto = require('crypto');
const fs = require('fs');

module.exports = {save, check};

const TRIES = 5;

const hash = (pin, salt) => crypto.scryptSync(pin, salt, 32).toString('hex');


function save(file, pin) {
    if (!/^\d{4,12}$/.test(pin)) throw new Error('PIN: от 4 до 12 цифр');
    const salt = crypto.randomBytes(16).toString('hex');
    fs.writeFileSync(file, JSON.stringify({salt, hash: hash(pin, salt), fails: 0}), {mode: 0o600});
}


// Текст отказа или пустая строка
function check(file, pin) {
    if (!fs.existsSync(file)) return 'На машине не задан PIN: ./worker.sh pin';
    const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (saved.fails >= TRIES) return 'PIN заблокирован, задайте новый на машине: ./worker.sh pin';

    const right = typeof pin === 'string' && pin.length <= 12 &&
        crypto.timingSafeEqual(Buffer.from(hash(pin, saved.salt), 'hex'), Buffer.from(saved.hash, 'hex'));
    saved.fails = right ? 0 : saved.fails + 1;
    fs.writeFileSync(file, JSON.stringify(saved), {mode: 0o600});
    return right ? '' : 'Неверный PIN, осталось попыток: ' + (TRIES - saved.fails);
}
