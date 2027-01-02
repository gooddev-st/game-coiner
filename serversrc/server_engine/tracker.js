/**
 * Трекер ошибок и доработок. Писать и приложить один снимок может любой вошедший,
 * список и просмотр картинок - только владельцам
 * (TRACKER_OWNER_IDS - id учёток через запятую). TRACKER=off отключает.
 * Картинки - только JPEG, лежат в базе и сервером не распаковываются
 */
const db = require('./db.js');
const auth = require('./auth.js');
const log = require('./log.js');
const worker = require('./tracker_worker.js');
const versions = require('./versions.js');
const jpeg = require('./tracker_jpeg.js');
const {OWNERS} = worker;

module.exports = {handle, login, start};

const ENABLED = process.env.TRACKER !== 'off',
    KINDS = ['bug', 'idea'],
    STATUSES = ['new', 'queued', 'work', 'check', 'done', 'declined'],
    TEXT_MAX = 2000,
    TITLE_MAX = 80,
    SHOT_MAX = 500 * 1024,
    SHOT_SIDE_MAX = 2000,
    // Снимков у самой задачи, у комментария и вместе
    SHOTS_PER_TASK = 3,
    SHOTS_PER_COMMENT = 3,
    SHOTS_TOTAL = 12,
    // Сколько снимок к комментарию ждёт отправки комментария
    HOLD_TIME = 10 * 60 * 1000,
    SHOT_TEXT = 'Снимок экрана',
    STORAGE_MAX = 100 * 1024 * 1024,
    // Снимки не владельцев: на всех, на учётку и сколько ждём снимок после создания задачи
    PUBLIC_STORAGE_MAX = 20 * 1024 * 1024,
    PUBLIC_USER_MAX = 3 * 1024 * 1024,
    PUBLIC_SHOT_TIME = 10 * 60 * 1000,
    SHOT_KEEP_DAYS = 30,
    // Снимки, которые можно убрать кнопкой: закрытые задачи посторонних
    CLEARABLE = "(t.is_owner=0 AND t.status IN ('done','declined'))",
    LIST_MAX = 200,
    GROUP_MAX = 40,
    // Срочно, обычно, потом
    PRIORITIES = [1, 2, 3],
    // Пусто - любая
    MACHINES = ['', 'A', 'B', 'C'],
    HOUR = 60 * 60 * 1000,
    // Соседние номера могут записаться не по порядку, поэтому последние повторяем
    COMMENT_OVERLAP = 20,
    // Лимиты чужих задач: [штук, окно]
    LIMITS = {user: [10, HOUR], ip: [10, HOUR], all: [100, 24 * HOUR]};

const hits = new Map(),
    // Разрешения на один снимок: id задачи -> {userId, until}
    permits = new Map(),
    // Снимки к ещё не отправленному комментарию: номер -> {userId, buffer, until}
    held = new Map();

let heldId = 0;

// Чужие снимки пишем по одному, чтобы параллельные запросы не обошли пределы места
let publicQueue = Promise.resolve(),
    // Не сохранённые из-за места снимки: сколько упёрлось в предел учётки и в общий, время последнего
    refused = {user: 0, common: 0, last: null};


function start() {
    if (!ENABLED) return;

    cleanup();
    worker.watchHold();
    worker.watchOffline();
    versions.start();
    worker.recover().catch((err) => log('[tracker] очередь деплоя: ' + (err.message || err)));
    setInterval(cleanup, 24 * HOUR).unref();
}


// Картинки давно закрытых задач больше не нужны
function cleanup() {
    db.query("DELETE s FROM tracker_shot s JOIN tracker_task t ON t.id=s.task_id " +
        "WHERE t.status IN ('done','declined') AND t.updated_at < NOW() - INTERVAL ? DAY", [SHOT_KEEP_DAYS])
        .catch((err) => log('[tracker] очистка картинок: ' + err));
    worker.cleanupShots().catch((err) => log('[tracker] очистка снимков исполнителей: ' + err));
}


function fail(message) {
    const err = new Error(message);
    err.friendly = true;
    return err;
}


/**
 * Вход со страницы трекера: только владелец, персонаж в мир не добавляется
 */
async function login(socket, account) {
    if (!ENABLED) throw fail('Трекер отключён');

    const {login, password, token} = account && typeof account === 'object' ? account : {},
        secret = typeof token === 'string' && token ? token : password;

    if (typeof login !== 'string' || !login || [...login].length > 20 ||
        typeof secret !== 'string' || !secret || secret.length > 64) throw fail('Нужны логин и пароль');

    const row = await auth.authenticate({login, password, token}, auth.clientIp(socket), false);

    if (!OWNERS.has(Number(row.id))) {
        if (row.token) await auth.endSession(row.token);
        throw fail('Нет доступа');
    }

    return {id: row.id, login: row.login, token: row.token};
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

            if (data.action === 'shot' && !isOwner) return addPublicShot(user, data);

            if (!isOwner) throw fail('Нет доступа');
            if (data.action === 'shot') return addShot(user, data);
            if (data.action === 'shot-hold') return holdShot(user, data);
            if (data.action === 'list') {
                worker.watch(socket);
                return list(data);
            }
            if (data.action === 'run-start') return worker.start(data);
            if (data.action === 'run-stop') return worker.stop(data);
            if (data.action === 'run-release') return worker.release(data);
            if (data.action === 'peak-pause') return worker.setPeakPause(data);
            if (data.action === 'queue-move') return worker.move(data);
            if (data.action === 'run-review') return worker.publish(data, 'review');
            if (data.action === 'run-publish') return worker.publish(data, 'publish');
            if (data.action === 'run-rollback') return worker.publish(data, 'rollback');
            if (data.action === 'run-lock') return worker.lock(data);
            if (data.action === 'run-message') return worker.canMessage(data.id).then(() => addComment(user, data)).then(() => worker.message(user, data));
            if (data.action === 'shot-get') return getShot(data);
            if (data.action === 'report-shot-get') return worker.getReportShot(data);
            if (data.action === 'status') return setStatus(user, data);
            if (data.action === 'comment') return addComment(user, data);
            if (data.action === 'answer') return worker.answer(user, data);
            if (data.action === 'edit') return edit(data);
            if (data.action === 'shot-remove') return removeShot(data);
            if (data.action === 'shots-clear') return clearShots();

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
    const text = typeof data.text === 'string' ? data.text.trim() : '',
        priority = PRIORITIES.includes(Number(data.priority)) ? Number(data.priority) : 2,
        group = isOwner ? trimmed(data.group, GROUP_MAX) : '';

    if (!KINDS.includes(data.kind)) throw fail('Выберите тип');
    if (!text) throw fail('Напишите, что случилось');
    if (text.length > TEXT_MAX) throw fail('Не длиннее ' + TEXT_MAX + ' символов');
    if (!isOwner) reserve(user, socket);

    return db.query("INSERT INTO tracker_task (user_id, is_owner, kind, text, context, priority, group_name, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, NOW(), NOW())",
        [user.id, isOwner ? 1 : 0, data.kind, text, contextOf(user, data.client), priority, group])
        .then((result) => {
            if (!isOwner) permitShot(user, result.insertId);
            worker.changed();
            return {id: result.insertId};
        });
}


function permitShot(user, id) {
    const now = Date.now();

    for (const [key, permit] of permits) if (permit.until < now) permits.delete(key);
    permits.set(id, {userId: Number(user.id), until: now + PUBLIC_SHOT_TIME});
}


function checkShot(buffer) {
    const problem = jpeg.problem(buffer, SHOT_MAX, SHOT_SIDE_MAX);
    if (problem) throw fail(problem);
}


/**
 * Снимок не владельца: один, к своей только что созданной задаче.
 * Разрешение тратится любой попыткой, поэтому перебор и повторы до базы не доходят
 */
async function addPublicShot(user, data) {
    const id = typeof data.id === 'number' ? data.id : 0,
        buffer = data.data,
        permit = permits.get(id);

    if (!permit || permit.userId !== Number(user.id)) throw fail('Нет доступа');
    permits.delete(id);
    if (permit.until < Date.now()) throw fail('Снимок опоздал');
    checkShot(buffer);

    const saved = publicQueue.then(() => savePublicShot(user, id, buffer));
    publicQueue = saved.catch(() => {});
    return saved;
}


async function savePublicShot(user, id, buffer) {
    const [row] = await db.query("SELECT COALESCE(SUM(s.size), 0) AS total, COALESCE(SUM(IF(t.is_owner=0, s.size, 0)), 0) AS public, " +
        "COALESCE(SUM(IF(t.user_id=?, s.size, 0)), 0) AS mine FROM tracker_shot s JOIN tracker_task t ON t.id=s.task_id", [user.id]);

    const commonFull = Number(row.public) + buffer.length > PUBLIC_STORAGE_MAX || Number(row.total) + buffer.length > STORAGE_MAX;

    if (commonFull || Number(row.mine) + buffer.length > PUBLIC_USER_MAX) {
        refused[commonFull ? 'common' : 'user']++;
        refused.last = Date.now();
        throw fail('Место для картинок кончилось');
    }

    await db.query("INSERT INTO tracker_shot (task_id, size, data) VALUES (?, ?, ?)", [id, buffer.length, buffer]);
    worker.changed();
    return {};
}


// Владелец добавляет картинки к любой задаче
async function addShot(user, data) {
    const id = Number(data.id) || 0,
        buffer = data.data;

    checkShot(buffer);
    const [row] = await db.query("SELECT (SELECT COUNT(*) FROM tracker_task WHERE id=?) AS found, " +
        "(SELECT COUNT(*) FROM tracker_shot WHERE task_id=? AND comment_id IS NULL) AS shots", [id, id]);
    if (!Number(row.found)) throw fail('Задача не найдена');
    if (Number(row.shots) >= SHOTS_PER_TASK) throw fail('Не больше ' + SHOTS_PER_TASK + ' картинок');
    await checkRoom(id, [buffer]);

    // Исполнитель при доработке получает только снимки новых комментариев
    if (await worker.hasSession(id)) await insertComment(user, id, 'Картинка к задаче', [buffer]);
    else await db.query("INSERT INTO tracker_shot (task_id, size, data) VALUES (?, ?, ?)", [id, buffer.length, buffer]);
    worker.changed();
    return {};
}


async function checkRoom(id, buffers) {
    const [row] = await db.query("SELECT (SELECT COUNT(*) FROM tracker_shot WHERE task_id=?) AS shots, " +
        "(SELECT COALESCE(SUM(size), 0) FROM tracker_shot) AS total", [id]);
    if (Number(row.shots) + buffers.length > SHOTS_TOTAL) throw fail('У задачи не больше ' + SHOTS_TOTAL + ' картинок вместе с комментариями');
    if (buffers.reduce((sum, buffer) => sum + buffer.length, Number(row.total)) > STORAGE_MAX) throw fail('Место для картинок кончилось');
}


// Снимок к комментарию приходит раньше него, чтобы исполнитель не начал без снимка
function holdShot(user, data) {
    checkShot(data.data);

    const now = Date.now();
    for (const [key, item] of held) if (item.until < now) held.delete(key);
    const own = [...held].filter(([, item]) => item.userId === Number(user.id));
    if (own.length >= SHOTS_PER_COMMENT * 2) held.delete(own[0][0]);

    held.set(++heldId, {userId: Number(user.id), buffer: data.data, until: now + HOLD_TIME});
    return {shot: heldId};
}


function heldShots(user, ids) {
    if (!Array.isArray(ids) || !ids.length) return [];
    if (ids.length > SHOTS_PER_COMMENT) throw fail('Не больше ' + SHOTS_PER_COMMENT + ' картинок к комментарию');
    return ids.map((id) => {
        const item = held.get(Number(id));
        if (!item || item.userId !== Number(user.id) || item.until < Date.now()) throw fail('Снимок не дошёл, отправьте ещё раз');
        return item.buffer;
    });
}


// since - номер последнего известного клиенту комментария: старые заново не отправляем
function list(data) {
    const since = Number.isInteger(data.since) && data.since >= 0 ? data.since : null;

    return Promise.all([
        db.query("SELECT t.id, t.kind, t.status, t.text, t.title, t.context, t.is_owner, u.login, t.priority, " +
            "t.group_name, t.duplicate_of, t.machine, DATE_FORMAT(t.created_at, '%d.%m %H:%i') AS created, " +
            "(SELECT COUNT(*) FROM tracker_run r WHERE r.task_id=t.id AND r.turn>0) AS had_turn, " +
            "DATE_FORMAT(t.updated_at, '%d.%m %H:%i') AS updated, UNIX_TIMESTAMP(t.updated_at) AS updated_ts, " +
            "DATE_FORMAT(t.not_before, '%Y-%m-%d') AS not_before, COALESCE(t.not_before > CURDATE(), 0) AS later, " +
            "(SELECT GROUP_CONCAT(s.id ORDER BY s.id) FROM tracker_shot s WHERE s.task_id=t.id AND s.comment_id IS NULL) AS shots " +
            "FROM tracker_task t LEFT JOIN user u ON u.id=t.user_id " +
            "ORDER BY t.status IN ('done','declined'), FIELD(t.status, 'check', 'work', 'queued', 'new', 'done', 'declined'), " +
            "t.id DESC LIMIT ?", [LIST_MAX]),
        db.query("SELECT id, task_id, author, text, DATE_FORMAT(created_at, '%d.%m %H:%i') AS created " +
            "FROM tracker_comment WHERE id>? ORDER BY id", [Math.max((since || 0) - COMMENT_OVERLAP, 0)]),
        db.query("SELECT id, task_id, text, options, answer, answer_text, answered_by, closed, " +
            "DATE_FORMAT(created_at, '%d.%m %H:%i') AS created, DATE_FORMAT(answered_at, '%d.%m %H:%i') AS answered " +
            "FROM tracker_question ORDER BY id"),
        storage(),
        worker.view(),
        worker.reportShots(),
        versions.view(),
        db.query("SELECT id, comment_id FROM tracker_shot WHERE comment_id IS NOT NULL ORDER BY id"),
    ]).then(([rows, comments, questions, storage, workers, reports, servers, attached]) => ({
        servers,
        comments: since === null ? undefined : comments.map((item) => ({id: item.id, task: item.task_id, author: item.author, text: item.text, created: item.created})),
        // Снимки со временем удаляются, поэтому их номера приходят целиком
        commentShots: since === null ? undefined : commentShots(reports.byComment, attached),
        storage: Object.assign(storage, {reports: reports.size, reportsMax: reports.max}),
        machines: workers.machines,
        stuck: workers.stuck,
        balance: workers.balance,
        costs: workers.costs,
        peakPause: workers.peakPause,
        tasks: rows.map((row) => {
            const thread = since !== null ? [] : comments.filter((item) => item.task_id === row.id)
                .map(({id, author, text, created}) => ({author, text, created, shots: reports.byComment.get(id) || [],
                    images: attached.filter((shot) => shot.comment_id === id).map((shot) => shot.id)})),
                asked = questions.filter((item) => item.task_id === row.id).map((item) => ({
                    id: item.id,
                    text: item.text,
                    options: questionOptions(item.options),
                    // null - открыт, -1 - закрыт без выбора варианта
                    answer: item.answer !== null ? Number(item.answer) : Number(item.closed) ? -1 : null,
                    answerText: item.answer_text || '',
                    answeredBy: item.answered_by || '',
                    created: item.created,
                    answered: item.answered || null,
                }));

            return {
                id: row.id,
                kind: row.kind,
                status: row.status,
                text: row.text,
                title: row.title || '',
                textLocked: row.status !== 'new' || Number(row.had_turn) > 0,
                context: parse(row.context),
                comments: thread,
                questions: asked,
                comment: thread.length ? thread[thread.length - 1].text : '',
                author: row.login || '?',
                foreign: !row.is_owner,
                created: row.created,
                updated: row.updated,
                updatedTs: Number(row.updated_ts),
                priority: row.priority,
                group: row.group_name,
                machine: row.machine,
                notBefore: row.not_before || '',
                later: !!Number(row.later),
                run: workers.byTask.get(row.id) || null,
                duplicateOf: row.duplicate_of,
                shots: row.shots ? String(row.shots).split(',').map(Number) : [],
            };
        }),
    }));
}


// Номера снимков у комментариев: [комментарий, приложенные владельцем, из отчёта исполнителя]
function commentShots(reports, attached) {
    const images = new Map();
    attached.forEach(({id, comment_id}) => images.set(comment_id, (images.get(comment_id) || []).concat(id)));
    return [...new Set([...images.keys(), ...reports.keys()])].map((id) => [id, images.get(id) || [], reports.get(id) || []]);
}


// Занятое под картинки место для страницы трекера. Чужие - картинки задач посторонних
async function storage() {
    const [row] = await db.query("SELECT COALESCE(SUM(s.size), 0) AS total, COALESCE(SUM(IF(t.is_owner=0, s.size, 0)), 0) AS public, " +
        "COALESCE(SUM(IF(" + CLEARABLE + ", s.size, 0)), 0) AS clearable, COALESCE(SUM(" + CLEARABLE + "), 0) AS clearableCount " +
        "FROM tracker_shot s JOIN tracker_task t ON t.id=s.task_id");

    return {
        total: Number(row.total), totalMax: STORAGE_MAX,
        public: Number(row.public), publicMax: PUBLIC_STORAGE_MAX,
        clearable: Number(row.clearable), clearableCount: Number(row.clearableCount),
        refused,
    };
}


async function clearShots() {
    const result = await db.query("DELETE s FROM tracker_shot s JOIN tracker_task t ON t.id=s.task_id WHERE " + CLEARABLE);

    refused = {user: 0, common: 0, last: null};
    worker.changed();
    return {removed: result.affectedRows};
}


function parse(json) {
    try {
        return JSON.parse(json) || {};
    }
    catch (e) {
        return {};
    }
}


function questionOptions(json) {
    try {
        const value = JSON.parse(json);
        return Array.isArray(value) ? value.filter((item) => typeof item === 'string') : [];
    }
    catch (e) {
        return [];
    }
}


function getShot(data) {
    return db.query("SELECT data FROM tracker_shot WHERE id=?", [Number(data.id) || 0])
        .then(([row]) => {
            if (!row) throw fail('Картинка не найдена');
            return {data: row.data};
        });
}


const trimmed = (value, max) => typeof value === 'string' ? value.trim().slice(0, max) : '';


// Обновить задачу; affectedRows - найденные строки, даже если значения те же
function update(id, fields) {
    const names = Object.keys(fields);

    return db.query("UPDATE tracker_task SET " + names.map((name) => name + '=?, ').join('') + "updated_at=NOW() WHERE id=?",
        names.map((name) => fields[name]).concat(Number(id) || 0))
        .then((result) => {
            if (!result.affectedRows) throw fail('Задача не найдена');
        });
}


async function insertComment(user, id, text, shots = []) {
    const {insertId} = await db.query("INSERT INTO tracker_comment (task_id, author, text, created_at) VALUES (?, ?, ?, NOW())",
        [Number(id) || 0, user.login, text]);
    for (const buffer of shots) {
        await db.query("INSERT INTO tracker_shot (task_id, comment_id, size, data) VALUES (?, ?, ?, ?)", [Number(id) || 0, insertId, buffer.length, buffer]);
    }
}


// Комментарий и снимки из запроса, проверенные до записи
async function commentOf(user, data, value) {
    const shots = heldShots(user, data.shots),
        text = trimmed(value, TEXT_MAX) || (shots.length ? SHOT_TEXT : '');
    if (shots.length) await checkRoom(Number(data.id) || 0, shots);
    return {text, shots, forget: () => shots.length && data.shots.forEach((id) => held.delete(Number(id)))};
}


async function setStatus(user, data) {
    if (!STATUSES.includes(data.status)) throw fail('Неизвестный статус');
    if (data.status === 'queued') throw fail('В очередь ставят кнопкой у задачи');
    if (await worker.isActive(data.id)) throw fail('Сначала остановите исполнителя');

    const comment = await commentOf(user, data, data.comment);

    await update(data.id, {status: data.status});
    if (['done', 'declined'].includes(data.status)) await worker.closeQuestions(data.id);
    if (comment.text) await insertComment(user, data.id, comment.text, comment.shots);
    comment.forget();
    worker.changed();

    return {};
}


async function addComment(user, data) {
    const comment = await commentOf(user, data, data.text);
    if (!comment.text) throw fail('Напишите комментарий');

    await update(data.id, {});
    await insertComment(user, data.id, comment.text, comment.shots);
    comment.forget();
    worker.changed();

    return {};
}


function isDate(value) {
    if (typeof value !== 'string' || !/^20\d\d-\d\d-\d\d$/.test(value)) return false;
    const date = new Date(value + 'T00:00:00Z');
    return !isNaN(date) && date.toISOString().startsWith(value);
}


// Описание, тип, приоритет, пакет, срок и отметка дубля - что прислали
async function edit(data) {
    const id = Number(data.id) || 0,
        fields = {};

    if (data.title !== undefined) {
        fields.title = trimmed(data.title, TITLE_MAX);
        fields.title_manual = 1;
    }
    if (data.text !== undefined) {
        const [row] = await db.query("SELECT status, (SELECT COUNT(*) FROM tracker_run r WHERE r.task_id=t.id AND r.turn>0) AS turns FROM tracker_task t WHERE t.id=?", [id]);
        if (!row) throw fail('Задача не найдена');
        if (row.status !== 'new' || Number(row.turns) > 0) throw fail('Просьбу нельзя менять: задача уже была в работе');
        fields.text = typeof data.text === 'string' ? data.text.trim() : '';
        if (!fields.text) throw fail('Просьба не может быть пустой');
        if (fields.text.length > TEXT_MAX) throw fail('Не длиннее ' + TEXT_MAX + ' символов');
    }
    if (data.kind !== undefined) {
        if (!KINDS.includes(data.kind)) throw fail('Неизвестный тип');
        fields.kind = data.kind;
    }
    if (data.priority !== undefined) {
        if (!PRIORITIES.includes(data.priority)) throw fail('Неизвестный приоритет');
        fields.priority = data.priority;
    }
    if (data.machine !== undefined) {
        if (!MACHINES.includes(data.machine)) throw fail('Неизвестная машина');
        if (await worker.isActive(id)) throw fail('Сначала остановите исполнителя');
        fields.machine = data.machine;
    }
    if (data.group !== undefined) fields.group_name = trimmed(data.group, GROUP_MAX);
    if (data.notBefore !== undefined) {
        if (data.notBefore !== '' && !isDate(data.notBefore)) throw fail('Неизвестная дата');
        fields.not_before = data.notBefore || null;
    }
    if (data.duplicateOf !== undefined) {
        const other = Number(data.duplicateOf) || null;
        if (other && await worker.isActive(id)) throw fail('Сначала остановите исполнителя');

        if (other) {
            const [row] = await db.query("SELECT duplicate_of FROM tracker_task WHERE id=?", [other]);
            if (other === id || !row || row.duplicate_of) throw fail('Нужен номер другой задачи, не дубля');
            fields.status = 'declined';
        }
        fields.duplicate_of = other;
    }

    await update(id, fields);
    // Срок или приоритет мог снять ожидание
    if (data.notBefore !== undefined || data.priority !== undefined) worker.wake();
    worker.changed();

    return {};
}


function removeShot(data) {
    return db.query("DELETE FROM tracker_shot WHERE id=?", [Number(data.id) || 0]).then(() => {
        worker.changed();
        return {};
    });
}
