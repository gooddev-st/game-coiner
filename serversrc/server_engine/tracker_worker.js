/**
 * Исполнители задач трекера: worker'ы на машинах (tools/worker) сами подключаются к серверу и забирают запуски.
 * TRACKER_WORKERS - машина:sha256 токена через запятую; пусто - исполнителей нет.
 * У задачи одна запись tracker_run, каждый заход агента - новый turn:
 * queued -> running -> check | waiting | failed | stopped, снова в очередь - сообщением исполнителю.
 * Готовую правку выкладывает та же машина: check -> publishing -> published, откат возвращает в check. PIN проверяет она же
 */
const crypto = require('crypto');
const db = require('./db.js');
const log = require('./log.js');
const push = require('./push.js');
const jpeg = require('./tracker_jpeg.js');

// Владельцы трекера, им же уходят пуши об итогах
const OWNERS = new Set(String(process.env.TRACKER_OWNER_IDS || '').split(',').map(Number).filter(Boolean));

module.exports = {OWNERS, connect, watch, start, stop, release, move, message, answer, closeQuestions, canMessage, hasSession, publish, lock, view, balanceView, isActive, author, recover, changed, wake, watchHold, watchOffline, setPeakPause,
    reportShots, getReportShot, cleanupShots};

const WORKERS = new Map(String(process.env.TRACKER_WORKERS || '').split(',')
        .map((pair) => pair.trim().split(':')).filter(([machine, hash]) => /^[ABC]$/.test(machine) && /^[0-9a-f]{64}$/.test(hash || ''))),
    ACTIVE = ['queued', 'running', 'stopping', 'publishing', 'deploy', 'undeploy'],
    RESULTS = ['check', 'waiting', 'failed', 'stopped', 'published'],
    // Статус задачи после захода
    TASK_STATUS = {check: 'check', waiting: 'work', failed: 'new', stopped: 'new', published: 'check'},
    PROGRESS_MAX = 2000,
    RESULT_MAX = 14000,
    TITLE_MAX = 80,
    // Ниже этого остатка DeepSeek (в юанях) предупреждаем владельцев
    BALANCE_LOW = 10,
    // Часы двойного тарифа DeepSeek, UTC, пн-пт; повторены в static/tracker.js и tools/worker/proxy/proxy.js
    PEAK_HOURS = [[1, 4], [6, 10]],
    HOLD_CHECK = 30 * 1000,
    // Снимки к отчёту: на заход, размер, сторона, место на всех и сколько живут после закрытия задачи
    REPORT_SHOTS = 3,
    REPORT_SHOT_MAX = 400 * 1024,
    REPORT_SIDE_MAX = 2000,
    REPORT_STORAGE_MAX = 20 * 1024 * 1024,
    REPORT_KEEP_DAYS = 7,
    CAPTION_MAX = 120,
    QUESTION_MAX = 2000,
    ANSWER_MAX = 2000,
    OPTION_MAX = 200,
    OPTIONS_MIN = 2,
    OPTIONS_MAX = 5,
    QUESTIONS_MAX = 10,
    // Сколько задачи ждут исполнителей не на связи, прежде чем предупредить владельца
    OFFLINE_ALERT = 10 * 60 * 1000,
    OFFLINE_CHECK = 60 * 1000,
    // Короткий обрыв связи начатой работе не мешает
    OFFLINE_GRACE = 2 * 60 * 1000,
    // Сколько раз выдаём прерванный заход, прежде чем признать его ошибкой
    REISSUE_MAX = 3,
    BOOT = Date.now(),
    // Начало вопроса исполнителя; повторено в tools/worker/worker.js и static/tracker.js
    QUESTION_MARK = /^[^\p{L}\n]*ВОПРОС(?:\s*№?\s*\d+)?[\s*_]*:[\s*_]*/u;

// Машина -> {socket, since}
const online = new Map(),
    // Очередь деплоев: id запуска -> {permit, confirm, action, task}; разрешение запуска живёт только в памяти
    pendingDeploys = new Map(),
    // Что сейчас выкладывает машина: id запуска -> publish | rollback
    deployActions = new Map(),
    // Расход идущих заходов: id запуска -> {turn, cost, input, cached, output}; в базу попадает по окончании
    live = new Map(),
    // Прерванные заходы: «запуск:заход» -> сколько раз выдан снова
    reissued = new Map(),
    // Открытые страницы трекера
    pages = new Set();

// Состояния меняем по одному: иначе два worker'а возьмут один запуск
let queue = Promise.resolve(),
    // Последний остаток DeepSeek: {amount, currency, machine, updatedTs}
    balance = null,
    balanceLow = false,
    lostBefore = '';


function serial(action) {
    const result = queue.then(action);
    queue = result.catch(() => {});
    return result;
}


function fail(message) {
    const err = new Error(message);
    err.friendly = true;
    return err;
}


const text = (value, max) => typeof value === 'string' ? value.slice(0, max) : '';


function author(machine) {
    return 'DeepSeek (' + machine + ')';
}


function watch(socket) {
    if (!pages.has(socket)) socket.on('disconnect', () => pages.delete(socket));
    pages.add(socket);
}


// Страницы перечитывают список сами
function changed() {
    pages.forEach((socket) => socket.emit('tracker-changed'));
}


function balanceView() {
    return balance;
}


function broadcastBalance() {
    pages.forEach((socket) => socket.emit('tracker-balance', balance));
}


function wake() {
    online.forEach(({socket}) => socket.emit('worker-wake'));
}


function isPeak(date) {
    const day = date.getUTCDay(),
        hour = date.getUTCHours();
    return day > 0 && day < 6 && PEAK_HOURS.some(([from, to]) => hour >= from && hour < to);
}


async function peakPause() {
    const [row] = await db.query("SELECT value FROM tracker_setting WHERE name='peak_pause'");
    return !!row && row.value === '1';
}


async function setPeakPause(data) {
    await db.query("INSERT INTO tracker_setting (name, value) VALUES ('peak_pause', ?) ON DUPLICATE KEY UPDATE value=VALUES(value)",
        [data.on === true ? '1' : '0']);
    wake();
    changed();
    return {};
}


async function saveSetting(name, value) {
    await db.query("INSERT INTO tracker_setting (name, value) VALUES (?, ?) ON DUPLICATE KEY UPDATE value=VALUES(value)", [name, value]);
}


// Код worker'а рядом с сервером: может смениться без перезапуска. Локально в контейнере его нет, тогда не сравниваем
const workerCode = {version: '', until: 0};

function workerVersion() {
    if (workerCode.until > Date.now()) return workerCode.version;
    workerCode.until = Date.now() + 60 * 1000;
    try {
        workerCode.version = require('../../tools/worker/version.js')();
    }
    catch (e) {
        workerCode.version = '';
    }
    return workerCode.version;
}


// Когда машина была на связи, хранится в базе и переживает перезапуск сервера
const saveSeen = (machine) => saveSetting('seen_' + machine, String(Date.now())).catch((err) => log('[worker] связь: ' + err.message));


async function lastSeen() {
    const rows = await db.query("SELECT name, value FROM tracker_setting WHERE name LIKE 'seen%'");
    return new Map(rows.map(({name, value}) => [name.slice(5), Number(value) || 0]));
}


// Сколько машины нет на связи
const away = (seen, machine) => online.has(machine) ? 0 : Date.now() - (seen.get(machine) || BOOT),
    isLost = (seen, machine) => away(seen, machine) >= OFFLINE_ALERT;


// Задачи, которые стоят, потому что их исполнитель не на связи: ждут начала или уже начаты
async function stuckTasks(seen) {
    const urgentOnly = isPeak(new Date()) && await peakPause(),
        rows = await db.query("SELECT r.task_id, r.machine FROM tracker_run r JOIN tracker_task t ON t.id=r.task_id " +
            "WHERE r.state='queued' AND (t.not_before IS NULL OR t.not_before <= CURDATE())" + (urgentOnly ? " AND t.priority=1" : ""));
    const begun = await db.query("SELECT task_id, machine FROM tracker_run WHERE state IN ('running','stopping','publishing')");
    return rows.filter(({machine}) => machine ? !online.has(machine) : !online.size)
        .concat(begun.filter(({machine}) => away(seen, machine) >= OFFLINE_GRACE));
}


async function checkOffline() {
    for (const machine of online.keys()) await saveSeen(machine);

    const seen = await lastSeen(),
        lost = [...WORKERS.keys()].filter((machine) => isLost(seen, machine)).join();
    if (lost !== lostBefore) {
        lostBefore = lost;
        changed();
    }

    const stuck = await stuckTasks(seen),
        [flag] = await db.query("SELECT value FROM tracker_setting WHERE name='offline_alert'"),
        alerted = !!flag && flag.value === '1';
    if (!stuck.length) {
        if (alerted) await saveSetting('offline_alert', '0');
        return;
    }
    if (alerted) return;

    const late = stuck.filter(({machine}) => (machine ? [machine] : [...WORKERS.keys()]).every((name) => isLost(seen, name)));
    if (!late.length) return;

    await saveSetting('offline_alert', '1');
    push.notify([...OWNERS], {title: 'Исполнители не на связи ⚫', body: 'Стоят задачи: ' + late.length + ' (' + late.slice(0, 5).map((row) => '№' + row.task_id).join(', ') +
        '). Запустите ./worker.sh', url: '/tracker.html', tag: 'worker-offline'})
        .catch((err) => log('[worker] пуш: ' + err.message));
    changed();
}


function watchOffline() {
    if (WORKERS.size) setInterval(() => checkOffline().catch((err) => log('[worker] связь: ' + (err.message || err))), OFFLINE_CHECK).unref();
}


// Кончился пик или сменилась дата - ожидавшие задачи пора выдавать
function watchHold() {
    let previous = '';

    const check = async () => {
        try {
            const [row] = await db.query("SELECT DATE_FORMAT(CURDATE(), '%Y-%m-%d') AS today"),
                current = row.today + ' ' + isPeak(new Date());
            if (previous && previous !== current) {
                wake();
                changed();
            }
            previous = current;
        }
        catch (err) {
            log('[worker] ожидание: ' + (err.message || err));
        }
    };
    check();
    setInterval(check, HOLD_CHECK).unref();
}


// По дням расход известен с первой записи tracker_cost, общий - за всё время
async function costs() {
    const [[recent], [total]] = await Promise.all([
        db.query("SELECT COALESCE(SUM(IF(created_at > NOW() - INTERVAL 1 DAY, cost, 0)), 0) AS day, " +
            "COALESCE(SUM(IF(created_at > NOW() - INTERVAL 7 DAY, cost, 0)), 0) AS week, " +
            "IF(MIN(created_at) > NOW() - INTERVAL 7 DAY, DATE_FORMAT(MIN(created_at), '%d.%m'), '') AS since FROM tracker_cost"),
        db.query("SELECT COALESCE(SUM(cost), 0) AS total FROM tracker_run"),
    ]);

    return {day: Number(recent.day), week: Number(recent.week), since: recent.since || '', total: Number(total.total)};
}


const NEWS = {check: 'закончил 🏁', waiting: 'вопрос ❓', failed: 'ошибка ⚠️', published: 'закончил 🏁'};

// Название задачи в ответе исполнителя: строка «НАЗВАНИЕ: ...»
const TITLE_MARK = /^[^\p{L}\n]*НАЗВАНИЕ(?:\s+задачи)?[\s*_]*:/iu;

function parseTitle(value) {
    for (const raw of String(value || '').split(/\r?\n/)) {
        const line = raw.trim();
        if (!TITLE_MARK.test(line)) continue;
        const title = line.replace(TITLE_MARK, '').replace(/^[\s*_"]+|[\s*_"]+$/g, '').replace(/\s+/g, ' ').trim();
        if (title) return title.slice(0, TITLE_MAX);
    }
    return '';
}

function stripTitle(value) {
    return String(value || '').split(/\r?\n/).filter((line) => !TITLE_MARK.test(line.trim())).join('\n');
}

async function setAutoTitle(taskId, title) {
    if (!title) return;
    const result = await db.query("UPDATE tracker_task SET title=? WHERE id=? AND title_manual=0 AND title<>?",
        [title, Number(taskId) || 0, title]);
    if (result.affectedRows) changed();
}


// Вопросы исполнителя: строки «ВОПРОС: текст», под каждой 2-5 вариантов списком. Без вариантов - ответ своими словами
function parseQuestions(value) {
    const list = [];
    let item = null;

    for (const raw of String(value || '').split(/\r?\n/)) {
        const line = raw.trim();
        // Приписка воркера о ветке и файлах
        if (/^(Ветка task\/|⚠️ )/.test(line)) break;
        if (QUESTION_MARK.test(line)) {
            item = {text: line.replace(QUESTION_MARK, '').replace(/[\s*_]+$/, ''), options: [], ended: false};
            list.push(item);
            continue;
        }
        if (!item || !line || item.ended) continue;

        const match = /^(?:[-*•—–]|\d+\s*[.)])\s+(.+)$/.exec(line);
        if (match) {
            if (item.options.length < OPTIONS_MAX) item.options.push(match[1].trim().slice(0, OPTION_MAX));
        }
        else if (item.options.length) item.ended = true;
        else item.text = (item.text + '\n' + line).trim();
    }

    return list.filter((question) => question.text).slice(0, QUESTIONS_MAX).map(({text, options}) => options.length < OPTIONS_MIN ?
        {text: [text, ...options].join('\n').slice(0, QUESTION_MAX), options: []} : {text: text.slice(0, QUESTION_MAX), options});
}


// «Стоп» нажимает сам владелец, о нём не пишем. Итог деплоя и отката - в тексте
function notify(run, state, comment, questions) {
    const title = run.state === 'publishing' ? '🚀' : NEWS[state];
    if (!title) return;

    const [question] = questions,
        many = questions.length > 1;
    const message = {title: '№' + run.task_id + ' ' + title,
        body: ((many ? 'Вопросов: ' + questions.length + '. ' : '') + (question ? question.text : comment)).replace(/\s+/g, ' ') || 'Подробности в трекере',
        url: '/tracker.html#' + run.task_id, tag: 'tracker-' + run.task_id};

    // Анкету кнопками уведомления не заполнить
    if (question && !many && question.options.length) {
        message.task = run.task_id;
        message.actions = question.options.map((option, index) => ({
            action: 'answer:' + question.id + ':' + index,
            title: [...option].length > 40 ? [...option].slice(0, 39).join('') + '…' : option,
        }));
    }

    push.notify([...OWNERS], message)
        .catch((err) => log('[worker] пуш: ' + err.message));
}


async function getRun(taskId) {
    const [run] = await db.query("SELECT * FROM tracker_run WHERE task_id=?", [Number(taskId) || 0]);
    return run;
}


async function isActive(taskId) {
    const run = await getRun(taskId);
    return !!run && ACTIVE.includes(run.state);
}


async function view() {
    const runs = await db.query("SELECT r.*, DATE_FORMAT(r.updated_at, '%d.%m %H:%i') AS updated, UNIX_TIMESTAMP(r.updated_at) AS updated_ts FROM tracker_run r"),
        byTask = new Map(runs.map((run) => [run.task_id, {
            state: run.state, machine: run.machine, turn: run.turn, branch: run.branch, again: !!run.again,
            progress: run.progress || '', cost: spending(run).cost, spent: spending(run), queuePos: Number(run.queue_pos), updated: run.updated,
            updatedTs: Number(run.updated_ts), deployAction: deployActions.get(Number(run.id)) || '',
        }]));

    const seen = await lastSeen();

    return {
        byTask,
        balance,
        stuck: WORKERS.size ? (await stuckTasks(seen)).length : 0,
        costs: await costs(),
        peakPause: await peakPause(),
        machines: [...WORKERS.keys()].sort().map((machine) => {
            const busy = runs.find((run) => run.machine === machine && ['running', 'stopping', 'publishing'].includes(run.state)),
                doing = !busy ? null : busy.state === 'publishing' ?
                    (deployActions.get(Number(busy.id)) === 'rollback' ? 'rollback' : 'publish') :
                    busy.state === 'stopping' ? 'stopping' : 'task';
            const link = online.get(machine);
            return {machine, online: !!link, lost: isLost(seen, machine), task: busy ? busy.task_id : null, doing, seen: seen.get(machine) || 0,
                outdated: !!link && !!workerVersion() && link.version !== workerVersion()};
        }),
    };
}


const amount = (value, max) => Math.min(Math.max(Number(value) || 0, 0), max);

function usageOf(cost, tokens) {
    const {input, cached, output} = tokens && typeof tokens === 'object' ? tokens : {},
        count = (value) => Math.round(amount(value, 1e10));
    return {cost: amount(cost, 1000), input: count(input), cached: count(cached), output: count(output)};
}


// Всего на задачу вместе с идущим заходом
function spending(run) {
    const now = live.get(Number(run.id)),
        extra = now && now.turn === run.turn && ['running', 'stopping'].includes(run.state) ? now : usageOf(0);
    return {
        cost: Number(run.cost) + extra.cost, input: Number(run.tokens_in) + extra.input,
        cached: Number(run.tokens_cached) + extra.cached, output: Number(run.tokens_out) + extra.output,
    };
}


async function reportShots() {
    const rows = await db.query("SELECT id, comment_id, caption, size FROM tracker_report_shot ORDER BY position, id"),
        byComment = new Map();
    let size = 0;

    rows.forEach((row) => {
        size += row.size;
        if (!row.comment_id) return;
        if (!byComment.has(row.comment_id)) byComment.set(row.comment_id, []);
        byComment.get(row.comment_id).push({id: row.id, caption: row.caption});
    });
    return {byComment, size, max: REPORT_STORAGE_MAX};
}


async function getReportShot(data) {
    const [row] = await db.query("SELECT data FROM tracker_report_shot WHERE id=?", [Number(data.id) || 0]);
    if (!row) throw fail('Снимок не найден');
    return {data: row.data};
}


// Снимки давно закрытых задач и не попавшие ни в один отчёт
function cleanupShots() {
    return db.query("DELETE s FROM tracker_report_shot s LEFT JOIN tracker_task t ON t.id=s.task_id " +
        "WHERE t.id IS NULL OR (t.status IN ('done','declined') AND t.updated_at < NOW() - INTERVAL ? DAY) " +
        "OR (s.comment_id=0 AND s.created_at < NOW() - INTERVAL 1 DAY)", [REPORT_KEEP_DAYS]);
}


// Освободить место под новый снимок: сначала закрытые задачи, затем самые старые
async function freeShots(taskId, need) {
    const rows = await db.query("SELECT s.id, s.size, s.task_id FROM tracker_report_shot s LEFT JOIN tracker_task t ON t.id=s.task_id " +
        "ORDER BY COALESCE(t.status IN ('done','declined'), 1) DESC, s.created_at, s.id");
    let total = rows.reduce((sum, row) => sum + row.size, 0) + need;

    for (const row of rows) {
        if (total <= REPORT_STORAGE_MAX) break;
        if (row.task_id === taskId) continue;
        await db.query("DELETE FROM tracker_report_shot WHERE id=?", [row.id]);
        total -= row.size;
    }
}


// Повторная отправка того же снимка заменяет его
async function addReportShot(machine, data) {
    const position = Number(data && data.position),
        buffer = data && data.data,
        [run] = await db.query("SELECT task_id, turn FROM tracker_run WHERE id=? AND machine=? AND turn=? AND state='running'",
            [Number(data && data.run) || 0, machine, Number(data && data.turn) || 0]);
    if (!run) throw fail('Заход уже закончен');
    if (!Number.isInteger(position) || position < 0 || position >= REPORT_SHOTS) throw fail('Не больше ' + REPORT_SHOTS + ' снимков');

    const problem = jpeg.problem(buffer, REPORT_SHOT_MAX, REPORT_SIDE_MAX);
    if (problem) throw fail(problem);

    await freeShots(run.task_id, buffer.length);
    await db.query("REPLACE INTO tracker_report_shot (task_id, turn, position, caption, size, data, created_at) VALUES (?, ?, ?, ?, ?, ?, NOW())",
        [run.task_id, run.turn, position, text(data.caption, CAPTION_MAX), buffer.length, buffer]);
    return {};
}


// Привязать снимки захода к его отчёту; у задачи остаются только последние
async function linkShots(run, commentId) {
    const result = await db.query("UPDATE tracker_report_shot SET comment_id=? WHERE task_id=? AND turn=?", [commentId, run.task_id, run.turn]);
    if (result.affectedRows) await db.query("DELETE FROM tracker_report_shot WHERE task_id=? AND turn<>?", [run.task_id, run.turn]);
}


async function nextQueuePos() {
    const [row] = await db.query("SELECT COALESCE(MAX(queue_pos), 0) + 1 AS pos FROM tracker_run WHERE state='queued'");
    return Number(row.pos);
}


function start(data) {
    return serial(async () => {
        const id = Number(data.id) || 0,
            machine = typeof data.machine === 'string' ? data.machine : '',
            [task] = await db.query("SELECT status, is_owner FROM tracker_task WHERE id=?", [id]),
            run = await getRun(id);

        if (!task) throw fail('Задача не найдена');
        if (machine ? !WORKERS.has(machine) : !WORKERS.size) throw fail('Нет такого исполнителя');
        if (run && ACTIVE.includes(run.state)) throw fail('Исполнитель уже работает над задачей');
        if (run && run.state === 'waiting') throw fail('Исполнитель ждёт ответа, а не нового запуска');
        if (task.status === 'work') throw fail('Задача уже в работе вручную');
        if (!['new', 'check'].includes(task.status)) throw fail('Задача закрыта');
        if (!task.is_owner && data.foreign !== true) throw fail('Чужая задача: нужно подтверждение');
        // Сессия и файлы захода лежат на той машине, где он был: другая начинает с нуля
        const moving = !!run && !!run.turn && !!machine && machine !== run.machine;
        if (moving && (online.has(run.machine) || data.fresh !== true)) throw fail('Эту задачу продолжает только машина ' + run.machine);
        if (moving) await db.query("UPDATE tracker_run SET session_id='', branch='', comment_id=0, progress='' WHERE id=?", [run.id]);

        const target = run && run.turn && !moving ? run.machine : machine,
            pos = await nextQueuePos();
        if (run) await db.query("UPDATE tracker_run SET state='queued', machine=?, queue_pos=?, updated_at=NOW() WHERE id=?", [target, pos, run.id]);
        else await db.query("INSERT INTO tracker_run (task_id, machine, queue_pos, created_at, updated_at) VALUES (?, ?, ?, NOW(), NOW())", [id, target, pos]);
        await db.query("UPDATE tracker_task SET status='queued', machine=?, updated_at=NOW() WHERE id=?", [target, id]);

        wake();
        changed();
        return {};
    });
}


// Переставить задачу в очереди в пределах её приоритета
function move(data) {
    return serial(async () => {
        const run = await getRun(data.id),
            direction = Number(data.dir) === -1 ? -1 : 1;
        if (!run || run.state !== 'queued') throw fail('Задачи нет в очереди');

        const [task] = await db.query("SELECT priority FROM tracker_task WHERE id=?", [run.task_id]);
        if (!task) throw fail('Задача не найдена');

        const rows = await db.query("SELECT r.id FROM tracker_run r JOIN tracker_task t ON t.id=r.task_id " +
                "WHERE r.state='queued' AND t.priority=? ORDER BY r.queue_pos, r.id", [task.priority]),
            list = rows.map((row) => Number(row.id)),
            index = list.indexOf(Number(run.id)),
            swap = index + direction;
        if (index < 0 || swap < 0 || swap >= list.length) return {};

        [list[index], list[swap]] = [list[swap], list[index]];
        for (let i = 0; i < list.length; i++) {
            await db.query("UPDATE tracker_run SET queue_pos=? WHERE id=?", [i + 1, list[i]]);
        }

        changed();
        return {};
    });
}


function stop(data) {
    return serial(async () => {
        const run = await getRun(data.id);
        if (run && ['deploy', 'undeploy'].includes(run.state)) {
            pendingDeploys.delete(Number(run.id));
            await db.query("UPDATE tracker_run SET state=? WHERE id=?", [run.state === 'undeploy' ? 'published' : 'check', run.id]);
            changed();
            return {};
        }
        const offline = !!run && !online.has(run.machine);
        if (!run || !['queued', 'running', 'waiting'].includes(run.state) && !(offline && run.state === 'stopping')) throw fail('Останавливать нечего');

        // Без связи ждать некого; вернувшейся машине сервер велит остановиться при входе
        if (run.state === 'running' && !offline) {
            await db.query("UPDATE tracker_run SET state='stopping', again=0, updated_at=NOW() WHERE id=?", [run.id]);
            const worker = online.get(run.machine);
            if (worker) worker.socket.emit('worker-stop', {run: run.id});
        }
        else {
            await finish(run, 'stopped');
        }

        changed();
        return {};
    });
}


async function finish(run, state) {
    await closeQuestions(run.task_id);
    await db.query("UPDATE tracker_run SET state=?, again=0, updated_at=NOW() WHERE id=?", [state, run.id]);
    await db.query("UPDATE tracker_task SET status=?, updated_at=NOW() WHERE id=?", [TASK_STATUS[state], run.task_id]);
}


// Открытые вопросы задачи: с ответом владельца текстом или просто устарели
function closeQuestions(taskId, user, value) {
    const id = Number(taskId) || 0;
    if (!value) return db.query("UPDATE tracker_question SET closed=1 WHERE task_id=? AND closed=0", [id]);

    return db.query("UPDATE tracker_question SET closed=1, answer_text=?, answered_by=?, answered_at=NOW() WHERE task_id=? AND closed=0",
        [value, user.login, id]);
}


// До записи комментария, чтобы при отказе он не остался в переписке
async function canMessage(taskId) {
    const run = await getRun(taskId);
    if (!run) throw fail('Исполнитель эту задачу не брал');
    if (run.state === 'stopping') throw fail('Исполнитель останавливается, повторите через минуту');
    if (['publishing', 'deploy', 'undeploy'].includes(run.state)) throw fail('Задача в деплое, повторите, когда закончится');
}


async function hasSession(taskId) {
    const run = await getRun(taskId);
    return !!run && !!run.session_id;
}


// Комментарий уже записан: отдать его агенту сейчас или сразу после текущего захода
function message(user, data) {
    return serial(async () => {
        const run = await getRun(data.id);
        if (!run) throw fail('Исполнитель эту задачу не брал');
        if (run.state === 'stopping') throw fail('Исполнитель останавливается, повторите через минуту');
        if (['publishing', 'deploy', 'undeploy'].includes(run.state)) throw fail('Задача в деплое, повторите, когда закончится');

        if (run.state === 'running') {
            await db.query("UPDATE tracker_run SET again=1 WHERE id=?", [run.id]);
        }
        else if (run.state !== 'queued') {
            if (run.state === 'waiting') await closeQuestions(run.task_id, user, text(data.text, ANSWER_MAX).trim());
            const pos = await nextQueuePos();
            await db.query("UPDATE tracker_run SET state='queued', queue_pos=?, updated_at=NOW() WHERE id=?", [pos, run.id]);
            await db.query("UPDATE tracker_task SET status='queued', updated_at=NOW() WHERE id=?", [run.task_id]);
        }

        wake();
        changed();
        return {};
    });
}


// Ответы владельца: {question, option, text} - один вопрос или answers - список. У каждого вариант, свой текст или вариант с уточнением.
// Задача продолжается, когда открытых вопросов не осталось
function answer(user, data) {
    return serial(async () => {
        const id = Number(data.id) || 0,
            given = Array.isArray(data.answers) ? data.answers.slice(0, QUESTIONS_MAX) : [data],
            rows = await db.query("SELECT id, text, options, answer, closed, created_at FROM tracker_question WHERE task_id=? ORDER BY id", [id]),
            seen = new Set();

        const list = given.map((item) => {
            const question = item && rows.find((row) => row.id === Number(item.question));
            if (!question || seen.has(question.id)) throw fail('Вопрос не найден');
            seen.add(question.id);
            if (question.answer !== null) throw fail('На этот вопрос уже ответили');
            if (Number(question.closed)) throw fail('Вопрос уже закрыт, откройте задачу');

            let options = [];
            try {
                options = JSON.parse(question.options);
            }
            catch (e) {
                options = [];
            }
            const note = text(item.text, ANSWER_MAX).trim(),
                option = item.option === null || item.option === undefined ? null : Number(item.option);
            if (option === null && !note) throw fail('Выберите вариант или напишите ответ');
            if (option !== null && (!Array.isArray(options) || !Number.isInteger(option) || option < 0 || option >= options.length)) throw fail('Нет такого варианта');
            return {question, option, full: [option === null ? '' : options[option], note].filter(Boolean).join('\n')};
        });
        if (!list.length) throw fail('Нет ответов');

        const run = await getRun(id);
        if (!run || run.state !== 'waiting') throw fail('Исполнитель уже не ждёт ответа');

        const single = rows.filter((row) => String(row.created_at) === String(list[0].question.created_at)).length === 1,
            comment = single ? 'Ответ: ' + list[0].full :
                'Ответы:\n\n' + list.map(({question, full}) => question.text.slice(0, 300) + '\n→ ' + full).join('\n\n');
        if (Buffer.byteLength(comment) > 60000) throw fail('Ответы слишком длинные');

        for (const {question, option, full} of list) {
            await db.query("UPDATE tracker_question SET answer=?, answer_text=?, answered_by=?, answered_at=NOW(), closed=1 WHERE id=? AND closed=0",
                [option, full, user.login, question.id]);
        }
        await db.query("INSERT INTO tracker_comment (task_id, author, text, created_at) VALUES (?, ?, ?, NOW())", [id, user.login, comment]);

        if (!rows.some((row) => !Number(row.closed) && !seen.has(row.id))) {
            const pos = await nextQueuePos();
            await db.query("UPDATE tracker_run SET state='queued', queue_pos=?, updated_at=NOW() WHERE id=?", [pos, run.id]);
            await db.query("UPDATE tracker_task SET status='queued', updated_at=NOW() WHERE id=?", [id]);
            wake();
        }
        changed();
        return {};
    });
}


const ask = (worker, data) => new Promise((done) => worker.socket.timeout(20000).emit('worker-publish', data,
    (err, answer) => done(err ? {ok: false, error: 'Машина не ответила'} : answer)));


const deployState = (action) => action === 'rollback' ? 'undeploy' : 'deploy',
    fromState = (action) => action === 'rollback' ? 'published' : 'check',
    retryDeploys = (delay) => setTimeout(() => startNextDeploy().catch((err) => log('[worker] очередь деплоя: ' + (err.stack || err))), delay).unref();


// Выполнить следующую задачу очереди деплоев: одновременно идёт только один деплой
async function startNextDeploy() {
    let next = null;

    await serial(async () => {
        const [active] = await db.query("SELECT id FROM tracker_run WHERE state='publishing' LIMIT 1");
        if (active) return;

        const runs = await db.query("SELECT r.* FROM tracker_run r JOIN tracker_task t ON t.id=r.task_id " +
            "WHERE r.state IN ('deploy','undeploy') AND t.status='check' ORDER BY r.updated_at, r.id");
        for (const run of runs) {
            const entry = pendingDeploys.get(Number(run.id)),
                worker = online.get(run.machine);
            if (!entry || !worker) continue;

            const busy = await db.query("SELECT id FROM tracker_run WHERE machine=? AND id<>? AND state IN ('running','stopping','publishing') LIMIT 1",
                [run.machine, run.id]);
            if (busy.length) continue;

            await db.query("UPDATE tracker_run SET state='publishing', progress='', updated_at=NOW() WHERE id=? AND state IN ('deploy','undeploy')", [run.id]);
            next = {run, entry, worker};
            break;
        }
    });
    if (!next) return;

    const {run, entry, worker} = next,
        answer = await ask(worker, {action: entry.action, run: run.id, turn: run.turn, permit: entry.permit, confirm: entry.confirm, task: entry.task});

    if (!answer || !answer.ok) {
        const busy = !!(answer && /занята/i.test(answer.error || '')),
            error = text(answer && answer.error, 500) || 'Машина отказала';

        await serial(async () => {
            if (busy) {
                await db.query("UPDATE tracker_run SET state=? WHERE id=? AND state='publishing'", [deployState(entry.action), run.id]);
            }
            else {
                await db.query("UPDATE tracker_run SET state=? WHERE id=? AND state='publishing'", [fromState(entry.action), run.id]);
                pendingDeploys.delete(Number(run.id));
                await db.query("INSERT INTO tracker_comment (task_id, author, text, created_at) VALUES (?, 'Трекер', ?, NOW())",
                    [run.task_id, 'Деплой не запущен: ' + error]);
            }
        });
        changed();
        retryDeploys(busy ? 5000 : 100);
        return;
    }

    deployActions.set(Number(run.id), entry.action);
    pendingDeploys.delete(Number(run.id));
    changed();
}


// Снять деплой пропавшей машины: он держит очередь деплоев
function release(data) {
    return serial(async () => {
        const run = await getRun(data.id);
        if (!run || run.state !== 'publishing') throw fail('Задача не в деплое');
        if (online.has(run.machine)) throw fail('Машина ' + run.machine + ' на связи и ещё выкладывает');
        if (!isLost(await lastSeen(), run.machine)) throw fail('Машина пропала недавно, подождите 10 минут: деплой может ещё идти');

        await db.query("UPDATE tracker_run SET state=?, updated_at=NOW() WHERE id=?", [fromState(deployActions.get(Number(run.id))), run.id]);
        deployActions.delete(Number(run.id));
        await db.query("INSERT INTO tracker_comment (task_id, author, text, created_at) VALUES (?, 'Трекер', ?, NOW())",
            [run.task_id, 'Зависший деплой снят: машина ' + run.machine + ' пропала. Правка могла выложиться не до конца: проверьте игру и строку «Идущий деплой» в COORDINATION.md.']);
        changed();
        retryDeploys(100);
        return {};
    });
}


function recover() {
    return serial(async () => {
        const runs = await db.query("SELECT id, task_id, state FROM tracker_run WHERE state IN ('deploy','undeploy')");
        for (const run of runs) {
            await db.query("UPDATE tracker_run SET state=? WHERE id=?", [run.state === 'undeploy' ? 'published' : 'check', run.id]);
            await db.query("INSERT INTO tracker_comment (task_id, author, text, created_at) VALUES (?, 'Трекер', ?, NOW())",
                [run.task_id, 'Очередь деплоя сброшена после перезапуска сервера: нажмите «Деплой» ещё раз.']);
        }
        if (runs.length) changed();
    });
}


// action: review - что изменится, publish - в игру, rollback - вернуть как было
async function publish(data, action) {
    if (action === 'review') {
        const {run, task, worker} = await serial(async () => {
            const run = await getRun(data.id);
            if (!run || run.state !== 'check' || !run.branch) throw fail('Готовой правки нет');
            const worker = online.get(run.machine);
            if (!worker) throw fail('Машина ' + run.machine + ' не на связи');
            const [task] = await db.query("SELECT id, text, is_owner, status FROM tracker_task WHERE id=?", [run.task_id]);
            if (task.status !== 'check') throw fail('Задача не на проверке');
            return {run, task, worker};
        });
        const answer = await ask(worker, {action: 'review', run: run.id, turn: run.turn,
            task: {id: task.id, text: task.text, foreign: !task.is_owner}});
        if (!answer || !answer.ok) {
            const busy = !!(answer && /занята/i.test(answer.error || ''));
            if (!busy) throw fail(text(answer && answer.error, 500) || 'Машина отказала');
            return {review: {files: [], warnings: [text(answer.error, 300) + '. Деплой встанет в очередь и начнётся после освобождения машины'], diff: ''}};
        }
        return {review: answer.review};
    }

    const from = fromState(action),
        queuedState = deployState(action),
        pin = text(data.pin, 12),
        unlock = text(data.unlock, 64),
        confirm = data.confirm === true,
        info = await serial(async () => {
            const run = await getRun(data.id);
            if (!run || run.state !== from || !run.branch) throw fail(action === 'rollback' ? 'Откатывать нечего' : 'Готовой правки нет');
            const worker = online.get(run.machine);
            if (!worker) throw fail('Машина ' + run.machine + ' не на связи');
            const [task] = await db.query("SELECT id, text, is_owner, status FROM tracker_task WHERE id=?", [run.task_id]);
            if (task.status !== 'check') throw fail('Задача не на проверке');

            const [active] = await db.query("SELECT id FROM tracker_run WHERE state='publishing' LIMIT 1"),
                waiting = active ? [active] : await db.query("SELECT id FROM tracker_run WHERE state IN ('deploy','undeploy') LIMIT 1"),
                busy = !waiting.length && (await db.query("SELECT id FROM tracker_run WHERE machine=? AND id<>? AND state IN ('running','stopping','publishing') LIMIT 1",
                    [run.machine, run.id])).length;
            if (waiting.length || busy) {
                await db.query("UPDATE tracker_run SET state=?, updated_at=NOW() WHERE id=?", [queuedState, run.id]);
                return {queued: true, run, task, worker};
            }
            await db.query("UPDATE tracker_run SET state='publishing', progress='', updated_at=NOW() WHERE id=?", [run.id]);
            return {queued: false, run, task, worker};
        });

    const taskPayload = {id: info.task.id, text: info.task.text, foreign: !info.task.is_owner};
    const auth = await ask(info.worker, {action: 'authorize', operation: action, run: info.run.id, turn: info.run.turn,
        task: taskPayload, pin, unlock});
    if (!auth || !auth.ok) {
        await serial(() => db.query("UPDATE tracker_run SET state=? WHERE id=? AND turn=? AND state IN ('publishing', ?)",
            [from, info.run.id, info.run.turn, queuedState]));
        changed();
        throw fail(text(auth && auth.error, 500) || 'Машина отказала');
    }

    const granted = {};
    if (auth.unlock) granted.unlock = text(auth.unlock, 64);
    if (Number(auth.unlockUntil)) granted.unlockUntil = Number(auth.unlockUntil);
    const permit = text(auth.permit, 64);

    if (info.queued) {
        pendingDeploys.set(Number(info.run.id), {permit, confirm, action, task: taskPayload});
        changed();
        retryDeploys(0);
        return Object.assign({queued: true}, granted);
    }

    const answer = await ask(info.worker, {action, run: info.run.id, turn: info.run.turn, permit, confirm, task: taskPayload});
    if (!answer || !answer.ok) {
        const busy = !!(answer && /занята/i.test(answer.error || ''));
        if (busy) {
            const saved = await serial(() => db.query("UPDATE tracker_run SET state=?, updated_at=NOW() WHERE id=? AND turn=? AND state='publishing'",
                [queuedState, info.run.id, info.run.turn]));
            if (saved.affectedRows) {
                pendingDeploys.set(Number(info.run.id), {permit, confirm, action, task: taskPayload});
                changed();
                retryDeploys(5000);
                return Object.assign({queued: true}, granted);
            }
        }
        await serial(() => db.query("UPDATE tracker_run SET state=? WHERE id=? AND turn=? AND state='publishing'",
            [from, info.run.id, info.run.turn]));
        changed();
        throw fail(text(answer && answer.error, 500) || 'Машина отказала');
    }
    deployActions.set(Number(info.run.id), action);
    changed();
    return granted;
}


// Запереть разблокировку деплоя на машине: забыть токен и там, и на странице
async function lock(data) {
    const machine = typeof data.machine === 'string' ? data.machine : '',
        unlock = text(data.unlock, 64);
    if (!/^[ABC]$/.test(machine) || !unlock) throw fail('Нечего запереть');
    const worker = online.get(machine);
    if (!worker) throw fail('Машина ' + machine + ' не на связи');
    const answer = await ask(worker, {action: 'lock', unlock});
    if (!answer || !answer.ok) throw fail(text(answer && answer.error, 500) || 'Машина отказала');
    return {};
}


function connect(socket) {
    let machine = null;

    const answer = (ack, action) => {
        if (typeof ack !== 'function') return;
        Promise.resolve().then(action).then((result) => ack(Object.assign({ok: true}, result))).catch((err) => {
            if (!err.friendly) log('[worker] ' + (err.stack || err));
            ack({ok: false, error: err.friendly ? err.message : 'Ошибка сервера'});
        });
    };
    const mine = () => {
        if (!machine || !online.has(machine) || online.get(machine).socket !== socket) throw fail('Нужен вход исполнителя');
    };

    socket.on('worker-login', (data, ack) => answer(ack, async () => {
        const name = data && typeof data.machine === 'string' ? data.machine : '',
            token = data && typeof data.token === 'string' ? data.token.slice(0, 200) : '',
            hash = crypto.createHash('sha256').update(token).digest(),
            known = WORKERS.get(name);
        if (machine || !known || !crypto.timingSafeEqual(hash, Buffer.from(known, 'hex'))) throw fail('Машина или токен не подходят');

        const previous = online.get(name);
        machine = name;
        online.set(name, {socket, since: Date.now(), version: text(data.version, 20)});
        saveSeen(name);
        if (previous) previous.socket.emit('worker-replaced');
        log('[worker] машина ' + name + ' на связи');

        const current = Number(data.run) || 0,
            [run] = await db.query("SELECT state FROM tracker_run WHERE id=? AND machine=?", [current, name]),
            open = await db.query("SELECT r.task_id FROM tracker_run r JOIN tracker_task t ON t.id=r.task_id " +
                "WHERE r.machine=? AND t.status NOT IN ('done','declined')", [name]);
        changed();
        // Захода, который сервер не считает идущим, быть не должно
        return {stop: !!current && (!run || !['running', 'publishing'].includes(run.state)), keep: open.map((row) => row.task_id)};
    }));

    // Остаток баланса DeepSeek присылает worker с ключом; сервер его хранит и предупреждает владельцев
    socket.on('worker-balance', (data, ack) => answer(ack, () => {
        mine();
        const info = data && typeof data === 'object' ? data.balance : null,
            raw = info ? info.amount : null,
            amount = typeof raw === 'string' || typeof raw === 'number' ? Number(raw) : NaN,
            currency = text(info && info.currency, 8).toUpperCase();
        if (!Number.isFinite(amount) || amount < 0 || !currency) throw fail('Неизвестный баланс');

        balance = {amount, currency, machine, updatedTs: Math.floor(Date.now() / 1000)};
        const low = currency === 'CNY' && amount < BALANCE_LOW;
        if (low && !balanceLow) {
            balanceLow = true;
            push.notify([...OWNERS], {title: 'Баланс DeepSeek ниже ' + BALANCE_LOW + ' ¥',
                body: 'Осталось ' + amount.toFixed(2).replace('.', ',') + ' ¥',
                url: '/tracker.html', tag: 'deepseek-balance'})
                .catch((err) => log('[worker] пуш: ' + err.message));
        }
        else if (!low) balanceLow = false;
        broadcastBalance();
        return {};
    }));

    // Worker свободен и всё досдал: его незавершённый заход был потерян, выдаём заново, иначе - следующий
    socket.on('worker-next', (data, ack) => answer(ack, () => serial(async () => {
        mine();
        for (const run of await db.query("SELECT * FROM tracker_run WHERE machine=? AND state='stopping'", [machine])) await finish(run, 'stopped');
        for (const row of await db.query("SELECT id FROM tracker_run WHERE machine=? AND state='publishing'", [machine])) deployActions.delete(Number(row.id));
        await db.query("UPDATE tracker_run SET state='check' WHERE machine=? AND state='publishing'", [machine]);

        let [run] = await db.query("SELECT * FROM tracker_run WHERE machine=? AND state='running' ORDER BY id LIMIT 1", [machine]);

        // Worker уже брал этот заход и не сдал: падает на нём или его перезапустили
        if (run) {
            const key = run.id + ':' + run.turn,
                times = (reissued.get(key) || 0) + 1;
            reissued.set(key, times);
            if (times >= REISSUE_MAX) {
                const comment = 'Исполнитель прерывался на этой задаче ' + times + ' раза подряд, больше не выдаю. Посмотрите окно worker.sh на машине ' + machine + ' и запустите ещё раз: он продолжит с того же места.';
                reissued.delete(key);
                await finish(run, 'failed');
                await db.query("INSERT INTO tracker_comment (task_id, author, text, created_at) VALUES (?, 'Трекер', ?, NOW())", [run.task_id, comment]);
                notify(run, 'failed', comment, []);
                run = null;
            }
        }

        if (!run) {
            const pending = await db.query("SELECT id FROM tracker_run WHERE machine=? AND state IN ('deploy','undeploy') ORDER BY updated_at, id", [machine]),
                [activeDeploy] = await db.query("SELECT id FROM tracker_run WHERE state='publishing' LIMIT 1");
            if (!activeDeploy && pending.some((row) => pendingDeploys.has(Number(row.id)))) {
                retryDeploys(100);
                return {run: null};
            }

            const urgentOnly = isPeak(new Date()) && await peakPause();
            [run] = await db.query("SELECT r.* FROM tracker_run r JOIN tracker_task t ON t.id=r.task_id " +
                "WHERE r.state='queued' AND r.machine IN ('', ?) AND (t.not_before IS NULL OR t.not_before <= CURDATE()) " +
                (urgentOnly ? "AND t.priority=1 " : "") + "ORDER BY t.priority, r.queue_pos, r.id LIMIT 1", [machine]);
            if (!run) return {run: null};

            run.turn++;
            await db.query("UPDATE tracker_run SET state='running', machine=?, turn=?, progress='', updated_at=NOW() WHERE id=?",
                [machine, run.turn, run.id]);
            await db.query("UPDATE tracker_task SET machine=?, status='work' WHERE id=?", [machine, run.task_id]);
        }

        changed();
        return {run: await payload(run)};
    })));

    socket.on('worker-progress', (data) => {
        if (!data || typeof data !== 'object') return;
        serial(async () => {
            mine();
            const progress = text(data.progress, PROGRESS_MAX),
                result = await db.query("UPDATE tracker_run SET progress=?, session_id=IF(?='', session_id, ?) " +
                    "WHERE id=? AND machine=? AND turn=? AND state IN ('running','publishing')",
                    [progress, text(data.session, 64), text(data.session, 64), Number(data.run) || 0, machine, Number(data.turn) || 0]);
            if (!result.affectedRows) return;

            const [run] = await db.query("SELECT * FROM tracker_run WHERE id=?", [Number(data.run) || 0]);
            if (data.usage && typeof data.usage === 'object') live.set(Number(run.id), Object.assign(usageOf(data.usage.cost, data.usage.tokens), {turn: run.turn}));
            await setAutoTitle(run.task_id, parseTitle(progress));
            pages.forEach((page) => page.emit('tracker-progress', {task: run.task_id, progress, spent: spending(run)}));
        }).catch((err) => err.friendly || log('[worker] ' + err));
    });

    socket.on('worker-shot', (data, ack) => answer(ack, () => serial(() => {
        mine();
        return addReportShot(machine, data);
    })));

    // Повторная сдача того же захода ничего не меняет
    socket.on('worker-done', (data, ack) => answer(ack, () => serial(async () => {
        mine();
        if (!data || !RESULTS.includes(data.state)) throw fail('Неизвестный итог');

        const [run] = await db.query("SELECT * FROM tracker_run WHERE id=? AND machine=? AND turn=? AND state IN ('running','stopping','publishing')",
            [Number(data.run) || 0, machine, Number(data.turn) || 0]);
        if (!run) return {};

        const wasPublishing = run.state === 'publishing',
            again = (run.again || data.requeue === true) && ['check', 'waiting'].includes(data.state),
            raw = text(data.text, RESULT_MAX).trim(),
            autoTitle = parseTitle(raw),
            comment = stripTitle(raw).trim(),
            questions = !again && data.state === 'waiting' ? parseQuestions(comment) : [],
            pos = again ? await nextQueuePos() : 0,
            usage = usageOf(data.cost, data.tokens),
            {cost} = usage;

        live.delete(Number(run.id));
        reissued.delete(run.id + ':' + run.turn);
        await finish(run, data.state);
        await db.query("UPDATE tracker_run SET session_id=?, branch=?, cost=cost+?, tokens_in=tokens_in+?, tokens_cached=tokens_cached+?, tokens_out=tokens_out+?, comment_id=GREATEST(comment_id, ?), state=?, queue_pos=IF(?, ?, queue_pos) WHERE id=?",
            [text(data.session, 64) || run.session_id, text(data.branch, 80) || run.branch, cost, usage.input, usage.cached, usage.output,
                Number(data.commentId) || 0, again ? 'queued' : data.state, again ? 1 : 0, pos, run.id]);
        if (cost > 0) await db.query("INSERT INTO tracker_cost (task_id, machine, cost, created_at) VALUES (?, ?, ?, NOW())", [run.task_id, machine, cost]);
        await setAutoTitle(run.task_id, autoTitle);
        if (again) await db.query("UPDATE tracker_task SET status='queued' WHERE id=?", [run.task_id]);
        if (comment) {
            const added = await db.query("INSERT INTO tracker_comment (task_id, author, text, created_at) VALUES (?, ?, ?, NOW())",
                [run.task_id, author(machine), comment]);
            // У деплоя тот же номер захода, что и у отчёта
            if (!wasPublishing) await linkShots(run, added.insertId);
        }
        if (questions.length) {
            // Одним запросом: у вопросов одной анкеты общее время
            const inserted = await db.query("INSERT INTO tracker_question (task_id, run_id, text, options, created_at) VALUES " +
                questions.map(() => '(?, ?, ?, ?, NOW())').join(', '),
                questions.flatMap((item) => [run.task_id, run.id, item.text, JSON.stringify(item.options)]));
            questions[0].id = inserted.insertId;
        }

        if (wasPublishing) deployActions.delete(Number(run.id));
        if (!again) notify(run, data.state, comment, questions);
        changed();
        if (wasPublishing) retryDeploys(100);
        return {};
    })));

    socket.on('disconnect', () => {
        if (!machine || !online.has(machine) || online.get(machine).socket !== socket) return;
        online.delete(machine);
        saveSeen(machine);
        log('[worker] машина ' + machine + ' отключилась');
        changed();
    });
}


async function payload(run) {
    const [task] = await db.query("SELECT id, kind, title, text, context, is_owner FROM tracker_task WHERE id=?", [run.task_id]),
        comments = await db.query("SELECT id, author, text FROM tracker_comment WHERE task_id=? AND id>? ORDER BY id", [run.task_id, run.comment_id]),
        // Прежние снимки агент помнит, пока жива его переписка
        shots = (await db.query("SELECT comment_id, data FROM tracker_shot WHERE task_id=? ORDER BY id", [run.task_id]))
            .filter((shot) => !run.session_id || shot.comment_id > run.comment_id),
        withShots = (item) => {
            const files = shots.map((shot, index) => shot.comment_id === item.id ? index + 1 + '.jpg' : '').filter(Boolean);
            return item.text + (files.length ? '\n(снимки к этому сообщению: ' + files.join(', ') + ')' : '');
        };

    return {
        id: run.id, turn: run.turn, session: run.session_id, branch: run.branch,
        task: {id: task.id, kind: task.kind, title: task.title || '', text: task.text, context: task.context, foreign: !task.is_owner},
        // Свои прошлые ответы агент помнит сам
        comments: comments.filter((item) => item.author !== author(run.machine || '')).map((item) => ({author: item.author, text: withShots(item)})),
        commentId: comments.length ? comments[comments.length - 1].id : run.comment_id,
        shots: shots.map((shot) => shot.data),
    };
}
