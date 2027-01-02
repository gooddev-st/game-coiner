/**
 * Выкладка правки агента: перенос на свежий master, сборка и проверка в контейнерах, push в origin и на серверы, откат.
 * Все слияния - в объектах git, рабочей копии нет
 */
const {execFileSync} = require('child_process');
const fs = require('fs');
const path = require('path');
const {git, RISKY} = require('./changes.js');

// Собирает build-client.sh, руками и агентом не сливаются
const BUILT = ['static/js/client.js', 'static/js/chat.js', 'static/js/minimap-render.js', 'static/js/sound-engine.js', 'static/sound/files.json'],
    BUILT_FROM = /^(clientsrc\/|static\/sound\/|serversrc\/server_engine\/lib\/|build-client\.sh$)/,
    // На сервере не исполняются: их отставание на игру не влияет
    NOT_GAME = /^(clientsrc|tools|local|\.claude)\/|\.md$/i,
    // Код, который запущен на машинах-воркерах; после деплоя его нужно перезапустить
    WORKER = /^(tools\/worker\/|worker\.sh$)/,
    MIGRATION = /^deploy\/migrations\/[\w.-]+\.sql$/,
    // Номер js/client.js лежит в CLIENT_VERSION
    VERSION = /((?:js|css)\/[\w./-]+\?v=|CLIENT_VERSION\s*=\s*['"])(\d+(?:\.\d+)?)/g,
    LOCK = /(## Идущий деплой\s*\n\s*\n)([^\n]*)/;

module.exports = {review, publish, rollback, reapply, extract, preflight, BUILT};

const text = (repo, args, options) => git(repo, args, options).toString().trim();


function show(repo, commit, file) {
    try {
        return git(repo, ['show', commit + ':' + file]);
    }
    catch (e) {
        return null;
    }
}


// Дерево с заменёнными файлами: [{path, data: Buffer|null}]; null - удалить
function replaced(repo, tree, files) {
    if (!files.length) return text(repo, ['rev-parse', tree + '^{tree}']);

    const env = Object.assign({}, process.env, {GIT_INDEX_FILE: path.join(repo, 'publish-index')});
    git(repo, ['read-tree', tree], {env});
    const lines = files.map(({path: name, data}) => {
        if (data === null) return '0 ' + '0'.repeat(40) + '\t' + name + '\0';
        const mode = (text(repo, ['ls-tree', tree, '--', name]).split(' ')[0]) || '100644';
        return mode + ' ' + text(repo, ['hash-object', '-w', '--stdin'], {input: data}) + '\t' + name + '\0';
    });
    git(repo, ['update-index', '-z', '--index-info'], {env, input: lines.join('')});
    return text(repo, ['write-tree'], {env});
}


function commitTree(repo, tree, parent, message) {
    const who = {GIT_AUTHOR_NAME: 'Coiner worker', GIT_AUTHOR_EMAIL: 'worker@localhost',
        GIT_COMMITTER_NAME: 'Coiner worker', GIT_COMMITTER_EMAIL: 'worker@localhost'};
    return text(repo, ['commit-tree', tree, '-p', parent], {input: message + '\n', env: Object.assign({}, process.env, who)});
}


function changed(repo, from, to) {
    return text(repo, ['diff-tree', '-r', '--no-renames', '--name-status', '-z', from, to]).split('\0').filter(Boolean)
        .reduce((list, item, i, all) => i % 2 ? list : list.concat({status: item, name: all[i + 1]}), []);
}


const pages = (repo, commit) => text(repo, ['ls-tree', '--name-only', commit, 'static/']).split('\n').filter((name) => /\.html$/.test(name));


const assetOf = (head) => head.startsWith('CLIENT_VERSION') ? 'js/client.js' : head.slice(0, -3);


function versions(html) {
    return new Map([...html.matchAll(VERSION)].map(([, head, version]) => [assetOf(head), version]));
}


const setVersions = (html, pick) => html.replace(VERSION, (all, head, version) => head + (pick(assetOf(head), version) || version));


/**
 * Правка from -> to без собранных файлов и номеров версий: иначе они конфликтуют почти всегда.
 * Номера после слияния ставит bump
 */
function neutral(repo, from, to) {
    const files = [];

    changed(repo, from, to).forEach(({name, status}) => {
        if (BUILT.includes(name)) files.push({path: name, data: show(repo, from, name)});
        else if (/^static\/[^/]+\.html$/.test(name) && status === 'M') {
            const old = versions(show(repo, from, name).toString());
            files.push({path: name, data: Buffer.from(setVersions(show(repo, to, name).toString(), (asset) => old.get(asset)))});
        }
    });
    return commitTree(repo, replaced(repo, to, files), from, 'neutral');
}


// Перенести правку from -> to на master
function merge(repo, from, to, master) {
    const args = ['merge-tree', '--write-tree', '--no-messages', '--name-only', '-z', '--merge-base=' + from, master, neutral(repo, from, to)];
    let out;

    try {
        out = git(repo, args).toString();
    }
    catch (e) {
        if (e.status !== 1) throw e;
        out = e.stdout.toString();
    }
    const [tree, ...conflicts] = out.split('\0').filter(Boolean);
    return {tree: tree.trim(), conflicts: [...new Set(conflicts)]};
}


function increase(version) {
    if (!version.includes('.')) return String(Number(version) + 1);
    const digits = version.split('.')[1].length;
    return ((Math.round(Number(version) * 10 ** digits) + 1) / 10 ** digits).toFixed(digits);
}


// Новый номер каждому изменённому файлу, чтобы браузеры не взяли старый
function bump(repo, master, tree) {
    const assets = new Set(changed(repo, master, tree).filter(({name}) => /^static\/(js|css)\//.test(name)).map(({name}) => name.slice('static/'.length))),
        files = [];

    pages(repo, tree).forEach((name) => {
        const html = show(repo, tree, name).toString(),
            next = setVersions(html, (asset, version) => assets.has(asset) ? increase(version) : version);
        if (next !== html) files.push({path: name, data: Buffer.from(next)});
    });
    return replaced(repo, tree, files);
}


const migrations = (repo, from, to) => changed(repo, from, to).filter(({name}) => MIGRATION.test(name));


// Предупреждение о перезапуске воркеров, если правка меняет их код
function workerNotice(files) {
    const names = files.filter(({name}) => WORKER.test(name)).map(({name}) => name);
    if (!names.length) return '';
    return 'Изменён код воркера (' + names.slice(0, 5).join(', ') + (names.length > 5 ? ' и ещё ' + (names.length - 5) : '') +
        '): после деплоя перезапустите ./worker.sh на машинах';
}


/**
 * Что в правке требует отдельного подтверждения и сам diff
 */
function review(repo, branch, foreign) {
    const base = text(repo, ['merge-base', 'refs/heads/master', branch]),
        files = changed(repo, base, branch),
        warnings = [],
        risky = files.filter(({name}) => RISKY.test(name) && !MIGRATION.test(name)).map(({name}) => name),
        sql = files.filter(({name}) => MIGRATION.test(name)).map(({name}) => name),
        worker = workerNotice(files);

    if (foreign) warnings.push('Задачу написал посторонний: проверьте, что в изменениях нет лишнего');
    if (sql.length) warnings.push('Миграция базы, откат кода её не отменит: ' + sql.join(', '));
    if (worker) warnings.push(worker);
    if (risky.length) warnings.push('Скрипты, настройки или зависимости: ' + risky.join(', '));

    return {
        files: files.map(({status, name}) => status + ' ' + name),
        warnings,
        diff: git(repo, ['diff', '--no-color', '--no-ext-diff', '--no-textconv', base, branch, '--', '.', ...BUILT.map((name) => ':!' + name)]).toString().slice(0, 200000),
    };
}


function locked(repo, commit, line) {
    const page = show(repo, commit, 'COORDINATION.md').toString();
    return replaced(repo, commit, [{path: 'COORDINATION.md', data: Buffer.from(page.replace(LOCK, (all, head) => head + line))}]);
}


function lockLine(repo, commit) {
    const page = show(repo, commit, 'COORDINATION.md'),
        found = page && page.toString().match(LOCK);
    if (!found) throw new Error('в COORDINATION.md нет строки «Идущий деплой»');
    return found[2].trim();
}


const lockText = (env, title) => '- ' + env.machine + ': ' + title + ' (worker), ' + new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC';


// Свой замок от прерванного деплоя: та же машина и та же задача
function ownLock(line, machine, task) {
    const found = /^-\s*([ABC]):\s*(?:откат\s+)?№(\d+)\b/.exec(line);
    return !!found && found[1] === machine && Number(found[2]) === Number(task);
}


/**
 * Миграции и код на серверы. Сначала обязательные: их сбой отменяет деплой, done - где код уже меняли.
 * Затем необязательные (optional): их сбой - только предупреждение, отставшее догонит следующий деплой
 */
async function deliver(env, perServer, head, done) {
    const {repo, step} = env,
        // Миграцию, которую убирает сам откат, отставшему серверу применять незачем
        list = env.servers.map((server, i) => ({server, names: (perServer[i] || []).filter((name) => show(repo, head, name))})),
        prepare = ({server, names}) => {
            if (!names.length) return;
            step('резервная копия и миграции: ' + server.name);
            server.backup();
            names.forEach((name) => server.sql(git(repo, ['show', head + ':' + name])));
        },
        update = async ({server}) => {
            step('деплой: ' + server.name);
            server.push(head);
            await server.healthy(head);
        },
        required = list.filter(({server}) => !server.optional);

    required.forEach(prepare);
    for (const item of required) {
        done.push(item.server);
        await update(item);
    }
    env.deployed = required.map(({server}) => server.name);

    for (const item of list.filter(({server}) => server.optional)) {
        try {
            prepare(item);
            await update(item);
            env.deployed.push(item.server.name);
        }
        catch (e) {
            warn(env, item.server, e);
        }
    }
}


function warn(env, server, error) {
    env.warnings.push('⚠️ ' + server.name + ' не обновлён, деплой это не остановило: ' + error.message);
    env.step('⚠️ пропускаю ' + server.name);
}


// Довести до конца деплой, у которого после обрыва уже перенесены изменения и стоит замок в master
async function resume(env, {master, message, title, behind}) {
    const {repo, targets, step} = env,
        head = master,
        subject = text(repo, ['log', '-1', '--format=%s', head]);

    if (subject !== 'docs: deploy lock') throw new Error('в master уже есть эти изменения, но замок деплоя не от последнего переноса: нужна ручная проверка');

    let change, before;
    try {
        change = text(repo, ['rev-parse', head + '^']);
        before = text(repo, ['rev-parse', change + '^']);
    }
    catch (e) {
        throw new Error('не удалось разобрать прерванный деплой в master');
    }

    if (migrations(repo, before, change).some(({status}) => status !== 'A')) throw new Error('прерванный деплой менял уже существующую миграцию');

    const perServer = Array.isArray(behind) ? behind :
            env.servers.map(() => migrations(repo, before, change).map(({name}) => name)),
        hasMigrations = perServer.some((list) => list.length);

    step('продолжаю прерванный деплой');
    let current = head;
    const done = [],
        unlock = () => {
            current = commitTree(repo, locked(repo, current, '- нет'), current, 'docs: release deploy lock');
            targets.origin.push(current);
            git(repo, ['update-ref', 'refs/heads/master', current]);
        };

    try {
        await deliver(env, perServer, head, done);
    }
    catch (e) {
        step('возвращаю прежний код');
        const reverted = merge(repo, change, before, head),
            old = replaced(repo, reverted.tree, BUILT.map((name) => ({path: name, data: show(repo, before, name)}))),
            failed = [];
        current = commitTree(repo, bump(repo, head, old), head, 'Revert "' + message.split('\n')[0] + '"');
        try {
            targets.origin.push(current);
        }
        catch (error) {
            failed.push('origin: ' + error.message);
        }
        for (const server of done) {
            try {
                server.push(current);
                await server.healthy(current);
            }
            catch (error) {
                failed.push(server.name + ': ' + error.message);
            }
        }
        try {
            unlock();
        }
        catch (error) {
            failed.push('origin: ' + error.message);
        }
        const err = new Error(e.message + (failed.length ? '\n\n⚠️ ВЕРНУТЬ ПРЕЖНИЙ КОД НЕ УДАЛОСЬ, нужна помощь руками: ' + failed.join('; ') :
            done.length ? '\n\nПрежний код возвращён, игра работает.' : '\n\nНа серверах код не менялся.') +
            (hasMigrations ? '\nМиграции могли примениться и остались в базе.' : ''));
        err.reverted = {before, change, head: current};
        throw err;
    }

    unlock();
    const worker = workerNotice(changed(repo, before, change));
    if (worker) env.warnings.push('⚠️ ' + worker);
    return {before, change, head: current};
}


function extract(repo, tree, folder) {
    fs.rmSync(folder, {recursive: true, force: true});
    fs.mkdirSync(folder, {recursive: true});
    execFileSync('tar', ['-x', '-C', folder], {input: git(repo, ['archive', tree]), maxBuffer: 256 * 1024 * 1024});
}


// Собранное в контейнере забираем только по списку и только обычные файлы
function built(repo, tree, folder) {
    const files = BUILT.map((name) => {
        const file = path.join(folder, name);
        if (fs.realpathSync(path.dirname(file)) !== path.join(fs.realpathSync(folder), path.dirname(name)) || !fs.lstatSync(file).isFile()) {
            throw new Error('сборка подменила ' + name);
        }
        return {path: name, data: fs.readFileSync(file)};
    });
    return replaced(repo, tree, files);
}


/**
 * Собрать, проверить и выложить дерево поверх master.
 * env: {repo, folder, targets, machine, step, build(folder), check(folder, миграции)}
 */
async function release(env, {master, tree, message, title, migrate, ready, serverMigrations}) {
    const {repo, targets, step} = env,
        files = changed(repo, master, tree),
        needBuild = !ready && files.some(({name}) => BUILT_FROM.test(name)),
        worker = workerNotice(files),
        perServer = serverMigrations || env.servers.map(() => migrate.map(({name}) => name)),
        hasMigrations = perServer.some((list) => list.length);

    if (needBuild) {
        step('собираю клиент');
        extract(repo, tree, env.folder);
        await env.build(env.folder);
        tree = built(repo, tree, env.folder);
    }
    tree = bump(repo, master, tree);

    step('проверяю запуск и вход в игру');
    extract(repo, tree, env.folder);
    await env.check(env.folder, migrate.map(({name}) => ({name, sql: git(repo, ['show', tree + ':' + name])})), show(repo, master, 'local/init.sql'));

    const change = commitTree(repo, tree, master, message),
        head = commitTree(repo, locked(repo, change, lockText(env, title)), change, 'docs: deploy lock');

    step('вливаю в master');
    targets.origin.push(head);

    let current = head;
    const done = [],
        release = () => {
            current = commitTree(repo, locked(repo, current, '- нет'), current, 'docs: release deploy lock');
            targets.origin.push(current);
            git(repo, ['update-ref', 'refs/heads/master', current]);
        };

    try {
        await deliver(env, perServer, head, done);
    }
    catch (e) {
        step('возвращаю прежний код');
        const reverted = merge(repo, change, master, head);
        // Поверх правки ничего нет: обратный diff ложится без конфликтов, а собранные файлы берём прежние
        const old = replaced(repo, reverted.tree, BUILT.map((name) => ({path: name, data: show(repo, master, name)}))),
            failed = [];
        current = commitTree(repo, bump(repo, head, old), head, 'Revert "' + message.split('\n')[0] + '"');
        try {
            targets.origin.push(current);
        }
        catch (error) {
            failed.push('origin: ' + error.message);
        }
        for (const server of done) {
            try {
                server.push(current);
                await server.healthy(current);
            }
            catch (error) {
                failed.push(server.name + ': ' + error.message);
            }
        }
        try {
            release();
        }
        catch (error) {
            failed.push('origin: ' + error.message);
        }
        const err = new Error(e.message + (failed.length ? '\n\n⚠️ ВЕРНУТЬ ПРЕЖНИЙ КОД НЕ УДАЛОСЬ, нужна помощь руками: ' + failed.join('; ') :
            done.length ? '\n\nПрежний код возвращён, игра работает.' : '\n\nНа серверах код не менялся.') +
            (hasMigrations ? '\nМиграции могли примениться и остались в базе.' : ''));
        err.reverted = {before: master, change, head: current};
        throw err;
    }

    release();
    if (worker) env.warnings.push('⚠️ ' + worker);
    return {before: master, change, head: current};
}


function fresh(env, task) {
    env.step('обновляю master');
    env.targets.origin.fetch();
    const master = text(env.repo, ['rev-parse', 'refs/heads/master']),
        line = lockLine(env.repo, master);
    let stale = false;

    if (line !== '- нет') {
        if (!ownLock(line, env.machine, task)) throw new Error('сейчас идёт другой деплой: ' + line.replace(/^- /, ''));
        stale = true;
        env.step('снимаю старый замок деплоя: ' + line.replace(/^- /, ''));
    }

    // Каких миграций не хватает серверу; необязательный может отстать, его догоняем
    const missing = (server) => {
        const now = server.version();
        try {
            git(env.repo, ['merge-base', '--is-ancestor', now, master]);
        }
        catch (e) {
            throw new Error('на ' + server.name + ' версия, которой нет в master');
        }
        // Удалённая откатом миграция отставшему серверу не мешает
        const missed = migrations(env.repo, now, master).filter(({status}) => !server.optional || status !== 'D');
        if (missed.length && !stale && !server.optional) {
            throw new Error('в master есть незадеплоенные миграции (' + missed.map(({name}) => name).join(', ') + '), сначала нужен обычный деплой');
        }
        const bad = missed.filter(({status}) => status !== 'A');
        if (bad.length) throw new Error('нельзя применить миграции с ' + server.name + ' до master: ' + bad.map(({status, name}) => status + ' ' + name).join(', '));
        return missed.map(({name}) => name);
    };

    const behind = [];
    env.servers = [];
    env.deployed = [];
    env.warnings = [...(env.targets.skipped || [])];
    env.targets.servers.forEach((server) => {
        try {
            behind.push(missing(server));
            env.servers.push(server);
        }
        catch (e) {
            if (!server.optional) throw e;
            warn(env, server, e);
        }
    });
    return {master, stale, behind};
}


// Правка уже в master: убедиться, что она на обязательных серверах, отставшие обновить
async function confirm(env, {master, title, behind}) {
    const {repo, targets, step} = env,
        required = env.servers.filter(({optional}) => !optional);
    let lagging = false;

    for (const server of required) {
        step('правка уже в master, проверяю ' + server.name);
        const version = server.version();
        if (changed(repo, version, master).some(({name}) => !NOT_GAME.test(name))) lagging = true;
        else {
            try {
                await server.healthy(version);
            }
            catch (e) {
                step(server.name + ': ' + e.message);
                lagging = true;
            }
        }
    }
    if (!lagging) {
        env.deployed = required.map(({name}) => name);
        return {head: master, delivered: false};
    }

    step('проверяю запуск и вход в игру');
    extract(repo, master, env.folder);
    await env.check(env.folder, [], show(repo, master, 'local/init.sql'));

    const head = commitTree(repo, locked(repo, master, lockText(env, title)), master, 'docs: deploy lock');
    targets.origin.push(head);

    let current = head,
        failure = null;
    try {
        await deliver(env, behind, head, []);
    }
    catch (e) {
        failure = e;
    }
    try {
        current = commitTree(repo, locked(repo, head, '- нет'), head, 'docs: release deploy lock');
        targets.origin.push(current);
        git(repo, ['update-ref', 'refs/heads/master', current]);
    }
    catch (e) {
        if (!failure) throw e;
        failure.message += '\n⚠️ Замок деплоя не снят: ' + e.message;
    }
    if (failure) throw new Error('правка в master, но довыложить её не удалось, проверьте игру: ' + failure.message);
    return {head: current, delivered: true};
}


// Конфликтует ли ветка с текущим master (без записи ветки и без замка деплоя)
function preflight(repo, branch) {
    const master = text(repo, ['rev-parse', 'refs/heads/master']),
        base = text(repo, ['merge-base', 'refs/heads/master', branch]);
    return merge(repo, base, branch, master).conflicts;
}


/**
 * @returns {{conflict, released, confirmed}} conflict - дерево с метками для агента, confirmed - правка уже была в master
 */
async function publish(env, {branch, title, message, task}) {
    const {master, stale, behind} = fresh(env, task),
        base = text(env.repo, ['merge-base', master, branch]),
        {tree, conflicts} = merge(env.repo, base, branch, master);

    if (conflicts.length) return {conflict: {master, tree, files: conflicts}};

    const migrate = migrations(env.repo, master, tree);
    if (migrate.some(({status}) => status !== 'A')) throw new Error('правка меняет уже существующую миграцию');
    if (!changed(env.repo, master, tree).length) {
        if (stale) return {released: await resume(env, {master, message, title, behind})};
        return {confirmed: await confirm(env, {master, title, behind})};
    }

    const branchMigrations = migrate.map(({name}) => name),
        serverMigrations = env.servers.map((server, i) => behind[i].concat(branchMigrations));
    return {released: await release(env, {master, tree, message, title, migrate, serverMigrations})};
}


// Правка снова поверх master, из которого её убрали: чтобы агент её доделал
function reapply(repo, released, message) {
    const {tree, conflicts} = merge(repo, released.before, released.change, released.head);
    if (conflicts.length) throw new Error('правку не удалось вернуть агенту');
    return commitTree(repo, tree, released.head, message);
}


async function rollback(env, {released, title, task}) {
    const {master, behind} = fresh(env, task),
        {tree, conflicts} = merge(env.repo, released.change, released.before, master);

    if (conflicts.length) throw new Error('после правки эти же места уже меняли (' + conflicts.join(', ') + '), откатить можно только вручную');

    // Собранные файлы: если поверх правки клиент не меняли - прежние, иначе их пересоберёт release
    const same = BUILT.every((name) => String(show(env.repo, master, name)) === String(show(env.repo, released.change, name))),
        restored = same ? replaced(env.repo, tree, BUILT.map((name) => ({path: name, data: show(env.repo, released.before, name)}))) : tree;

    return release(env, {master, tree: restored, message: 'Revert "' + title + '"', title: 'откат ' + title, migrate: [], ready: same, serverMigrations: behind});
}
