/**
 * Трекер ошибок и доработок. Писать может любой вошедший, список и картинки - только владельцам
 * (TRACKER_OWNER_IDS - id учёток через запятую). TRACKER=off отключает.
 * Картинки - только JPEG, лежат в базе и сервером не распаковываются
 */
const db = require('./db.js');
const auth = require('./auth.js');
const log = require('./log.js');

module.exports = {handle, start};

const ENABLED = process.env.TRACKER !== 'off',
    OWNERS = new Set(String(process.env.TRACKER_OWNER_IDS || '').split(',').map(Number).filter(Boolean)),
    KINDS = ['bug', 'idea'],
    STATUSES = ['new', 'work', 'check', 'done', 'declined'],
    TEXT_MAX = 2000,
    SHOT_MAX = 500 * 1024,
    SHOT_SIDE_MAX = 2000,
    SHOTS_PER_TASK = 3,
    STORAGE_MAX = 100 * 1024 * 1024,
    SHOT_KEEP_DAYS = 30,
    LIST_MAX = 200,
    HOUR = 60 * 60 * 1000,
    // Лимиты чужих задач: [штук, окно]
    LIMITS = {user: [10, HOUR], ip: [10, HOUR], all: [100, 24 * HOUR]};

const hits = new Map();


function start() {
    if (!ENABLED) return;

    cleanup();
    setInterval(cleanup, 24 * HOUR).unref();
}


// Картинки давно закрытых задач больше не нужны
function cleanup() {
    db.query("DELETE s FROM tracker_shot s JOIN tracker_task t ON t.id=s.task_id " +
        "WHERE t.status IN ('done','declined') AND t.updated_at < NOW() - INTERVAL ? DAY", [SHOT_KEEP_DAYS])
        .catch((err) => log('[tracker] очистка картинок: ' + err));
}


function fail(message) {
    const err = new Error(message);
    err.friendly = true;
    return err;
}


function handle(user, socket, data, ack) {
    if (typeof ack !== 'function') return;

    const isOwner = !!user && OWNERS.has(Number(user.id));

    Promise.resolve()
        .then(() => {
            if (!user || !user.id || !data || typeof data !== 'object') throw fail('Нужен вход в игру');
            if (data.action === 'info') return {enabled: ENABLED, owner: ENABLED && isOwner};
            if (!ENABLED) throw fail('Трекер отключён');
            if (data.action === 'create') return create(user, socket, isOwner, data);

            if (!isOwner) throw fail('Нет доступа');
            if (data.action === 'shot') return addShot(user, data);
            if (data.action === 'list') return list();
            if (data.action === 'shot-get') return getShot(data);
            if (data.action === 'status') return setStatus(data);

            throw fail('Неизвестное действие');
        })
        .then((result) => ack(Object.assign({ok: true}, result)))
        .catch((err) => {
            if (!err.friendly) log('[tracker] ' + (err.stack || err));
            ack({ok: false, error: err.friendly ? err.message : 'Ошибка сервера'});
        });
}


// Занимает место во всех счетчиках сразу, чтобы параллельные запросы не обошли лимит
function reserve(user, socket) {
    const now = Date.now(),
        counters = [['user', user.id], ['ip', auth.clientIp(socket)], ['all', '']].map(([name, value]) => {
            const [max, window] = LIMITS[name],
                key = name + ' ' + value,
                list = (hits.get(key) || []).filter((time) => time > now - window);

            hits.set(key, list);
            if (list.length >= max) throw fail('Слишком много сообщений, попробуйте позже');
            return list;
        });

    counters.forEach((list) => list.push(now));
}


const short = (value) => typeof value === 'string' ? value.slice(0, 100) : undefined;


// Где был герой - берем с сервера, про устройство - от клиента
function contextOf(user, client) {
    const hero = user.avatar,
        info = client && typeof client === 'object' ? client : {};

    return JSON.stringify({
        hero: hero ? hero.name : undefined,
        room: hero ? hero.room_id : undefined,
        x: hero ? Math.round(hero.x) : undefined,
        y: hero ? Math.round(hero.y) : undefined,
        level: hero ? hero.level : undefined,
        class: hero ? hero.className || undefined : undefined,
        version: short(info.version),
        device: short(info.device),
        screen: short(info.screen),
        browser: short(info.browser),
    });
}


function create(user, socket, isOwner, data) {
    const text = typeof data.text === 'string' ? data.text.trim() : '';

    if (!KINDS.includes(data.kind)) throw fail('Выберите тип');
    if (!text) throw fail('Напишите, что случилось');
    if (text.length > TEXT_MAX) throw fail('Не длиннее ' + TEXT_MAX + ' символов');
    if (!isOwner) reserve(user, socket);

    return db.query("INSERT INTO tracker_task (user_id, is_owner, kind, text, context, created_at, updated_at) VALUES (?, ?, ?, ?, ?, NOW(), NOW())",
        [user.id, isOwner ? 1 : 0, data.kind, text, contextOf(user, data.client)])
        .then((result) => ({id: result.insertId}));
}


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


function addShot(user, data) {
    const id = Number(data.id) || 0,
        buffer = data.data;

    if (!Buffer.isBuffer(buffer) || buffer.length > SHOT_MAX) throw fail('Картинка слишком большая');

    const size = jpegSize(buffer);
    if (!size || !size.width || !size.height || size.width > SHOT_SIDE_MAX || size.height > SHOT_SIDE_MAX) {
        throw fail('Нужна картинка JPEG не больше ' + SHOT_SIDE_MAX + ' точек по стороне');
    }

    return db.query("SELECT (SELECT COUNT(*) FROM tracker_task WHERE id=? AND user_id=?) AS own, " +
        "(SELECT COUNT(*) FROM tracker_shot WHERE task_id=?) AS shots, " +
        "(SELECT COALESCE(SUM(size), 0) FROM tracker_shot) AS total", [id, user.id, id])
        .then(([row]) => {
            if (!Number(row.own)) throw fail('Задача не найдена');
            if (Number(row.shots) >= SHOTS_PER_TASK) throw fail('Не больше ' + SHOTS_PER_TASK + ' картинок');
            if (Number(row.total) + buffer.length > STORAGE_MAX) throw fail('Место для картинок кончилось');

            return db.query("INSERT INTO tracker_shot (task_id, size, data) VALUES (?, ?, ?)", [id, buffer.length, buffer]);
        })
        .then(() => ({}));
}


function list() {
    return db.query("SELECT t.id, t.kind, t.status, t.text, t.context, t.comment, t.is_owner, u.login, " +
        "DATE_FORMAT(t.created_at, '%d.%m %H:%i') AS created, " +
        "(SELECT GROUP_CONCAT(s.id ORDER BY s.id) FROM tracker_shot s WHERE s.task_id=t.id) AS shots " +
        "FROM tracker_task t LEFT JOIN user u ON u.id=t.user_id " +
        "ORDER BY FIELD(t.status, 'check', 'new', 'work', 'done', 'declined'), t.id DESC LIMIT ?", [LIST_MAX])
        .then((rows) => ({
            tasks: rows.map((row) => ({
                id: row.id,
                kind: row.kind,
                status: row.status,
                text: row.text,
                context: parse(row.context),
                comment: row.comment || '',
                author: row.login || '?',
                foreign: !row.is_owner,
                created: row.created,
                shots: row.shots ? String(row.shots).split(',').map(Number) : [],
            })),
        }));
}


function parse(json) {
    try {
        return JSON.parse(json) || {};
    }
    catch (e) {
        return {};
    }
}


function getShot(data) {
    return db.query("SELECT data FROM tracker_shot WHERE id=?", [Number(data.id) || 0])
        .then(([row]) => {
            if (!row) throw fail('Картинка не найдена');
            return {data: row.data};
        });
}


function setStatus(data) {
    if (!STATUSES.includes(data.status)) throw fail('Неизвестный статус');

    const comment = typeof data.comment === 'string' ? data.comment.trim().slice(0, TEXT_MAX) : null;

    return db.query("UPDATE tracker_task SET status=?, comment=COALESCE(?, comment), updated_at=NOW() WHERE id=?",
        [data.status, comment || null, Number(data.id) || 0])
        .then((result) => {
            if (!result.affectedRows) throw fail('Задача не найдена');
            return {};
        });
}
