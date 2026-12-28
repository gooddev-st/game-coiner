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

// Владельцы трекера, им же уходят пуши об итогах
const OWNERS = new Set(String(process.env.TRACKER_OWNER_IDS || '').split(',').map(Number).filter(Boolean));

module.exports = {OWNERS, connect, watch, start, stop, move, message, publish, view, isActive, author};

const WORKERS = new Map(String(process.env.TRACKER_WORKERS || '').split(',')
        .map((pair) => pair.trim().split(':')).filter(([machine, hash]) => /^[AB]$/.test(machine) && /^[0-9a-f]{64}$/.test(hash || ''))),
    ACTIVE = ['queued', 'running', 'stopping', 'publishing'],
    RESULTS = ['check', 'waiting', 'failed', 'stopped', 'published'],
    // Статус задачи после захода
    TASK_STATUS = {check: 'check', waiting: 'work', failed: 'new', stopped: 'new', published: 'check'},
    PROGRESS_MAX = 2000,
    RESULT_MAX = 8000;

// Машина -> {socket, since}
const online = new Map(),
    // Открытые страницы трекера
    pages = new Set();

// Состояния меняем по одному: иначе два worker'а возьмут один запуск
let queue = Promise.resolve();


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
    pages.add(socket);
    socket.on('disconnect', () => pages.delete(socket));
}


// Страницы перечитывают список сами
function changed() {
    pages.forEach((socket) => socket.emit('tracker-changed'));
}


function wake() {
    online.forEach(({socket}) => socket.emit('worker-wake'));
}


const NEWS = {check: 'закончил 🏁', waiting: 'вопрос ❓', failed: 'ошибка ⚠️'};

// «Стоп» нажимает сам владелец, о нём не пишем. Итог деплоя и отката - в тексте
function notify(run, state, comment) {
    const title = run.state === 'publishing' ? '🚀' : NEWS[state];
    if (!title) return;

    push.notify([...OWNERS], {title: '№' + run.task_id + ' ' + title, body: comment.replace(/\s+/g, ' ') || 'Подробности в трекере',
        url: '/tracker.html#' + run.task_id, tag: 'tracker-' + run.task_id})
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
    const runs = await db.query("SELECT r.*, DATE_FORMAT(r.updated_at, '%d.%m %H:%i') AS updated FROM tracker_run r"),
        byTask = new Map(runs.map((run) => [run.task_id, {
            state: run.state, machine: run.machine, turn: run.turn, branch: run.branch, again: !!run.again,
            progress: run.progress || '', cost: Number(run.cost), queuePos: Number(run.queue_pos), updated: run.updated,
        }]));

    return {
        byTask,
        machines: [...WORKERS.keys()].sort().map((machine) => {
            const busy = runs.find((run) => run.machine === machine && ['running', 'stopping', 'publishing'].includes(run.state));
            return {machine, online: online.has(machine), task: busy ? busy.task_id : null};
        }),
    };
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
        // Сессия и файлы захода лежат на той машине, где он был
        if (run && run.turn && machine && machine !== run.machine) throw fail('Эту задачу продолжает только машина ' + run.machine);

        const target = run && run.turn ? run.machine : machine,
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
        if (!run || !['queued', 'running', 'waiting'].includes(run.state)) throw fail('Останавливать нечего');

        if (run.state === 'running') {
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
    await db.query("UPDATE tracker_run SET state=?, again=0, updated_at=NOW() WHERE id=?", [state, run.id]);
    await db.query("UPDATE tracker_task SET status=?, updated_at=NOW() WHERE id=?", [TASK_STATUS[state], run.task_id]);
}


// Комментарий уже записан: отдать его агенту сейчас или сразу после текущего захода
function message(data) {
    return serial(async () => {
        const run = await getRun(data.id);
        if (!run) throw fail('Исполнитель эту задачу не брал');
        if (run.state === 'stopping') throw fail('Исполнитель останавливается, повторите через минуту');
        if (run.state === 'publishing') throw fail('Идёт деплой, повторите, когда закончится');

        if (run.state === 'running') {
            await db.query("UPDATE tracker_run SET again=1 WHERE id=?", [run.id]);
        }
        else if (run.state !== 'queued') {
            const pos = await nextQueuePos();
            await db.query("UPDATE tracker_run SET state='queued', queue_pos=?, updated_at=NOW() WHERE id=?", [pos, run.id]);
            await db.query("UPDATE tracker_task SET status='queued', updated_at=NOW() WHERE id=?", [run.task_id]);
        }

        wake();
        changed();
        return {};
    });
}


const ask = (worker, data) => new Promise((done) => worker.socket.timeout(20000).emit('worker-publish', data,
    (err, answer) => done(err ? {ok: false, error: 'Машина не ответила'} : answer)));


// action: review - что изменится, publish - в игру, rollback - вернуть как было
async function publish(data, action) {
    const from = action === 'rollback' ? 'published' : 'check',
        {run, task, worker} = await serial(async () => {
            const run = await getRun(data.id);
            if (!run || run.state !== from || !run.branch) throw fail(action === 'rollback' ? 'Откатывать нечего' : 'Готовой правки нет');
            const worker = online.get(run.machine);
            if (!worker) throw fail('Машина ' + run.machine + ' не на связи');
            const [task] = await db.query("SELECT id, text, is_owner, status FROM tracker_task WHERE id=?", [run.task_id]);
            if (task.status !== 'check') throw fail('Задача не на проверке');
            if (action !== 'review') await db.query("UPDATE tracker_run SET state='publishing', progress='', updated_at=NOW() WHERE id=?", [run.id]);
            return {run, task, worker};
        }),
        answer = await ask(worker, {action, run: run.id, turn: run.turn, pin: text(data.pin, 12), confirm: data.confirm === true,
            task: {id: task.id, text: task.text, foreign: !task.is_owner}});

    if (action !== 'review') {
        if (!answer || !answer.ok) {
            await serial(() => db.query("UPDATE tracker_run SET state=? WHERE id=? AND turn=? AND state='publishing'", [from, run.id, run.turn]));
        }
        changed();
    }
    if (!answer || !answer.ok) throw fail(text(answer && answer.error, 500) || 'Машина отказала');
    return action === 'review' ? {review: answer.review} : {};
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
        online.set(name, {socket, since: Date.now()});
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

    // Worker свободен и всё досдал: его незавершённый заход был потерян, выдаём заново, иначе - следующий
    socket.on('worker-next', (data, ack) => answer(ack, () => serial(async () => {
        mine();
        for (const run of await db.query("SELECT * FROM tracker_run WHERE machine=? AND state='stopping'", [machine])) await finish(run, 'stopped');
        await db.query("UPDATE tracker_run SET state='check' WHERE machine=? AND state='publishing'", [machine]);

        let [run] = await db.query("SELECT * FROM tracker_run WHERE machine=? AND state='running' ORDER BY id LIMIT 1", [machine]);

        if (!run) {
            [run] = await db.query("SELECT r.* FROM tracker_run r JOIN tracker_task t ON t.id=r.task_id " +
                "WHERE r.state='queued' AND r.machine IN ('', ?) ORDER BY t.priority, r.queue_pos, r.id LIMIT 1", [machine]);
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
            if (result.affectedRows) pages.forEach((page) => page.emit('tracker-progress', {task: Number(data.task) || 0, progress}));
        }).catch((err) => err.friendly || log('[worker] ' + err));
    });

    // Повторная сдача того же захода ничего не меняет
    socket.on('worker-done', (data, ack) => answer(ack, () => serial(async () => {
        mine();
        if (!data || !RESULTS.includes(data.state)) throw fail('Неизвестный итог');

        const [run] = await db.query("SELECT * FROM tracker_run WHERE id=? AND machine=? AND turn=? AND state IN ('running','stopping','publishing')",
            [Number(data.run) || 0, machine, Number(data.turn) || 0]);
        if (!run) return {};

        const again = (run.again || data.requeue === true) && ['check', 'waiting'].includes(data.state),
            comment = text(data.text, RESULT_MAX).trim(),
            pos = again ? await nextQueuePos() : 0;

        await finish(run, data.state);
        await db.query("UPDATE tracker_run SET session_id=?, branch=?, cost=cost+?, comment_id=GREATEST(comment_id, ?), state=?, queue_pos=IF(?, ?, queue_pos) WHERE id=?",
            [text(data.session, 64) || run.session_id, text(data.branch, 80) || run.branch, Math.min(Math.max(Number(data.cost) || 0, 0), 1000),
                Number(data.commentId) || 0, again ? 'queued' : data.state, again ? 1 : 0, pos, run.id]);
        if (again) await db.query("UPDATE tracker_task SET status='queued' WHERE id=?", [run.task_id]);
        if (comment) {
            await db.query("INSERT INTO tracker_comment (task_id, author, text, created_at) VALUES (?, ?, ?, NOW())",
                [run.task_id, author(machine), comment]);
        }

        if (!again) notify(run, data.state, comment);
        changed();
        return {};
    })));

    socket.on('disconnect', () => {
        if (!machine || !online.has(machine) || online.get(machine).socket !== socket) return;
        online.delete(machine);
        log('[worker] машина ' + machine + ' отключилась');
        changed();
    });
}


async function payload(run) {
    const [task] = await db.query("SELECT id, kind, text, context, is_owner FROM tracker_task WHERE id=?", [run.task_id]),
        comments = await db.query("SELECT id, author, text FROM tracker_comment WHERE task_id=? AND id>? ORDER BY id", [run.task_id, run.comment_id]),
        shots = await db.query("SELECT data FROM tracker_shot WHERE task_id=? ORDER BY id", [run.task_id]);

    return {
        id: run.id, turn: run.turn, session: run.session_id, branch: run.branch,
        task: {id: task.id, kind: task.kind, text: task.text, context: task.context, foreign: !task.is_owner},
        // Свои прошлые ответы агент помнит сам
        comments: comments.filter((item) => item.author !== author(run.machine || '')).map(({author, text}) => ({author, text})),
        commentId: comments.length ? comments[comments.length - 1].id : run.comment_id,
        shots: shots.map((shot) => shot.data),
    };
}
