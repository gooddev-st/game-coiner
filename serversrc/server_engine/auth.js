/**
 * Вход: хэш пароля (scrypt), токены сессий и ограничение подбора
 */
const crypto = require('crypto');
const {promisify} = require('util');
const db = require('./db.js');
const log = require('./log.js');

module.exports = {authenticate, hashPassword, verifyPassword, hashPlainPasswords, endSession, clientIp};

const scrypt = promisify(crypto.scrypt);

const HASH_RE = /^scrypt\$[0-9a-f]{32}\$[0-9a-f]{128}$/,
    SESSION_TTL = 90 * 24 * 3600 * 1000,
    MINUTE = 60 * 1000;

// [сколько раз, за какое время]
const LIMITS = {
    pair: [5, 5 * MINUTE],      // неверный пароль: адрес и логин
    ip: [30, 5 * MINUTE],       // неудачи с одного адреса
    login: [100, 60 * MINUTE],  // неудачи по одному логину со всех адресов
    register: [10, 60 * MINUTE], // новые учетки с одного адреса
    logged: [1, 5 * MINUTE]     // записи в журнал об отказах 'limit' и 'bad-token' с одного адреса
};

const hits = new Map();


async function hashPassword(password) {
    const salt = crypto.randomBytes(16);
    const key = await scrypt(password, salt, 64);

    return 'scrypt$' + salt.toString('hex') + '$' + key.toString('hex');
}


// Не хэш - пароль, заданный в БД вручную: сверяем как есть
async function verifyPassword(password, stored) {
    if (!HASH_RE.test(stored)) return password === stored;

    const [, salt, hash] = stored.split('$');
    const key = await scrypt(password, Buffer.from(salt, 'hex'), 64);

    return crypto.timingSafeEqual(key, Buffer.from(hash, 'hex'));
}


async function hashPlainPasswords() {
    const rows = await db.listPasswords();
    let count = 0;

    for (const row of rows) {
        if (HASH_RE.test(row.password)) continue;
        await db.replacePassword(row.id, row.password, await hashPassword(row.password));
        count++;
    }

    if (count) log('[auth] захэшировано паролей: ' + count);
}


const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');


async function startSession(userId) {
    const token = crypto.randomBytes(32).toString('hex');

    await db.deleteOldSessions(Date.now() - SESSION_TTL);
    await db.addSession(sha256(token), userId, Date.now());

    return token;
}


function endSession(token) {
    return db.deleteSession(sha256(token));
}


// За прокси на этой же машине настоящий адрес - последний в X-Forwarded-For
function clientIp(socket) {
    const address = socket.handshake.address,
        forwarded = socket.handshake.headers['x-forwarded-for'];

    if (forwarded && /^(::1|(::ffff:)?127\.)/.test(address)) return forwarded.split(',').pop().trim();

    return address;
}


function error(message, code) {
    const err = new Error(message);
    err.friendly = true;
    err.code = code;
    return err;
}


function recent(key, window) {
    const list = (hits.get(key) || []).filter((time) => time > Date.now() - window);
    hits.set(key, list);
    return list;
}


/**
 * Занять по попытке в каждом счетчике; бросает ошибку, если какой-то полон.
 * Возвращает функцию отмены: удачная попытка в счет не идет
 */
function reserve(counters) {
    for (const [kind, key] of counters) {
        const [max, window] = LIMITS[kind],
            list = recent(kind + ':' + key, window);

        if (list.length >= max) {
            const minutes = Math.ceil((list[0] + window - Date.now()) / MINUTE);
            throw error('Слишком много попыток, подождите ' + minutes + ' мин', 'limit');
        }
    }

    const lists = counters.map(([kind, key]) => hits.get(kind + ':' + key)),
        time = Date.now();
    lists.forEach((list) => list.push(time));

    return () => lists.forEach((list) => {
        const i = list.indexOf(time);
        if (i !== -1) list.splice(i, 1);
    });
}


// Логин приходит от клиента: экранируем и обрезаем, чтобы им нельзя было подделать или раздуть журнал
function logFailure(err, login, ip) {
    if (err.code === 'limit' || err.code === 'bad-token') {
        const list = recent('logged:' + err.code + ' ' + ip, LIMITS.logged[1]);
        if (list.length >= LIMITS.logged[0]) return;
        list.push(Date.now());
    }

    const reason = err.code === 'no-account' ? 'Нет такой учётки' : err.message;

    log('[auth] неудачный вход: ' + JSON.stringify(login.slice(0, 40)) + ' с ' + ip + ' - ' + reason);
}


setInterval(() => {
    for (const [key, list] of hits) {
        const window = LIMITS[key.split(':')[0]][1];
        if (!list.some((time) => time > Date.now() - window)) hits.delete(key);
    }
}, 10 * MINUTE).unref();


/**
 * Вход по токену или паролю. register - можно ли создать учетку (account.create подтвержден).
 * @returns {Promise<{id, login, current_avatar, chat_allowed, token, created}>} token - только после входа по паролю
 */
async function authenticate(account, ip, register) {
    try {
        return await checkAccount(account, ip, register);
    }
    catch (err) {
        if (err.friendly) logFailure(err, account.login, ip);
        throw err;
    }
}


async function checkAccount(account, ip, register) {
    const {login, password, token} = account;

    if (typeof token === 'string' && token) {
        const row = await db.getUserByLogin(login);

        if (!row || !await db.touchSession(sha256(token), row.id, Date.now(), Date.now() - SESSION_TTL)) {
            throw error('Вход устарел, введите пароль', 'bad-token');
        }

        return row;
    }

    const name = login.toLowerCase().trimEnd(),
        refund = reserve([['pair', ip + ' ' + name], ['ip', ip], ['login', name]]);

    let row;

    try {
        row = await db.getUserByLogin(login);

        if (!row) {
            // Несуществующий логин тоже тратит попытку: иначе его нечем ограничить
            if (!register) throw error('Неверный логин или пароль');
            if (account.create !== true) throw error('Учётки «' + login + '» нет', 'no-account');
        }
        else if (!await verifyPassword(password, row.password)) {
            throw error('Неверный пароль');
        }
    }
    catch (err) {
        if (!err.friendly) refund();
        throw err;
    }

    refund();

    if (row) {
        // Пароль задали вручную в БД - захэшируем
        if (!HASH_RE.test(row.password)) await db.replacePassword(row.id, row.password, await hashPassword(password));

        return Object.assign({}, row, {token: await startSession(row.id)});
    }

    // Новую учетку создаем только после подтверждения: опечатка в логине не должна ее заводить
    const refundRegister = reserve([['register', ip]]);

    let id;

    try {
        id = await db.createUser({login, password: await hashPassword(password)}, null);
    }
    catch (err) {
        refundRegister();
        throw err;
    }

    return {id, login, current_avatar: null, chat_allowed: 0, created: true, token: await startSession(id)};
}
