#!/usr/bin/env node
/**
 * Короткие команды для исполнителя в контейнере: проверки, база, сервер, сборка и браузер через помощника хоста.
 *   node tools/dev.js db                 - применить миграции к локальной базе контейнера
 *   node tools/dev.js server [restart|logs|stop]
 *   node tools/dev.js build              - собрать клиент на хосте
 *   node tools/dev.js check server       - база, перезапуск сервера и вход в игру
 *   node tools/dev.js check client [--device=iphone] [--report="..."] - сборка и браузерный smoke
 *   node tools/dev.js check all [--device=iphone] [--report="..."]
 * Полные логи - в /tmp/coiner-dev-*.log; в выводе только итог и хвост ошибки.
 */
const {spawn, spawnSync} = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const path = require('path');

const ROOT = path.resolve(__dirname, '..'),
    SERVERSRC = path.join(ROOT, 'serversrc'),
    MIGRATIONS = path.join(ROOT, 'deploy/migrations'),
    SERVER_LOG = '/tmp/coiner-dev-server.log',
    SERVER_PID = '/tmp/coiner-dev-server.pid',
    MIGRATIONS_STAMP = '/tmp/coiner-dev-migrations.json',
    DEPS_STAMP = path.join(SERVERSRC, 'node_modules/.coiner-deps.stamp'),
    GAME_URL = 'http://127.0.0.1:3000/socket.io/socket.io.js';

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const tail = (text, lines = 25) => {
    const list = String(text || '').trim().split('\n').filter(Boolean);
    return list.slice(-lines).join('\n');
};
const fail = (message) => {
    console.error(message);
    process.exit(1);
};

function run(command, args, options = {}) {
    return spawnSync(command, args, Object.assign({cwd: ROOT, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, timeout: 300000}, options));
}

function host(args, timeout = 240000) {
    const result = run(process.execPath, [path.join(ROOT, 'tools/host.js'), ...args], {timeout});
    const out = ((result.stdout || '') + (result.stderr || '')).trim();
    if (result.error) fail('Помощник хоста: ' + result.error.message);
    if (result.status !== 0) fail(tail(out, 35) || 'Помощник хоста завершился с ошибкой');
    return out;
}

function serverReady() {
    return new Promise((done) => {
        const req = http.get(GAME_URL, {timeout: 1500}, (res) => {
            res.resume();
            done(res.statusCode === 200);
        });
        req.on('timeout', () => {
            req.destroy();
            done(false);
        });
        req.on('error', () => done(false));
    });
}

function stopServer() {
    let pid = 0;
    try {
        pid = Number(fs.readFileSync(SERVER_PID, 'utf8').trim());
    }
    catch (e) {
    }
    if (!pid) return;
    try {
        process.kill(pid, 'SIGTERM');
    }
    catch (e) {
    }
    try {
        fs.rmSync(SERVER_PID, {force: true});
    }
    catch (e) {
    }
}

function db() {
    let files;
    try {
        files = fs.readdirSync(MIGRATIONS).filter((name) => /\.sql$/.test(name)).sort();
    }
    catch (e) {
        throw new Error('нет каталога deploy/migrations');
    }
    let applied = {};
    try {
        applied = JSON.parse(fs.readFileSync(MIGRATIONS_STAMP, 'utf8'));
    }
    catch (e) {
    }
    const save = () => {
        const tmp = MIGRATIONS_STAMP + '.' + process.pid + '.tmp';
        fs.writeFileSync(tmp, JSON.stringify(applied));
        fs.renameSync(tmp, MIGRATIONS_STAMP);
    };
    let count = 0;
    for (const name of files) {
        const data = fs.readFileSync(path.join(MIGRATIONS, name)),
            hash = crypto.createHash('sha256').update(data).digest('hex');
        if (applied[name] === hash) continue;
        const result = run('mariadb', ['-h', 'game-db', '-u', 'games', '-pgames', 'games'], {input: data, timeout: 120000});
        if (result.error) throw new Error('mariadb: ' + result.error.message);
        if (result.status !== 0) throw new Error('миграция ' + name + ': ' + tail(result.stderr || result.stdout, 15));
        applied[name] = hash;
        save();
        count++;
    }
    console.log(count ? 'База обновлена: применено миграций ' + count + ' из ' + files.length :
        'База уже обновлена: новых миграций нет (' + files.length + ')');
}

function ensureDeps() {
    const lock = path.join(SERVERSRC, 'package-lock.json'),
        stamp = crypto.createHash('sha256').update(fs.readFileSync(lock)).digest('hex'),
        hasModules = fs.existsSync(path.join(SERVERSRC, 'node_modules'));
    let old = '';
    try {
        old = fs.readFileSync(DEPS_STAMP, 'utf8').trim();
    }
    catch (e) {
    }
    if (hasModules && old === stamp) return;
    console.log('Зависимости сервера: npm ci...');
    const result = run('npm', ['ci', '--omit=dev', '--no-audit', '--no-fund'], {cwd: SERVERSRC, timeout: 600000});
    if (result.error) throw new Error('npm ci: ' + result.error.message);
    if (result.status !== 0) throw new Error('npm ci не прошёл:\n' + tail((result.stdout || '') + '\n' + (result.stderr || '')));
    fs.writeFileSync(DEPS_STAMP, stamp);
}

async function startServer() {
    ensureDeps();
    stopServer();
    await sleep(300);
    const log = fs.openSync(SERVER_LOG, 'w'),
        child = spawn(process.execPath, ['server.js'], {
            cwd: SERVERSRC, env: process.env, detached: true, stdio: ['ignore', log, log],
        });
    child.unref();
    fs.closeSync(log);
    fs.writeFileSync(SERVER_PID, String(child.pid));
    for (let i = 0; i < 80; i++) {
        if (await serverReady()) {
            console.log('Сервер запущен: http://127.0.0.1:3000, лог ' + SERVER_LOG);
            return;
        }
        let alive = true;
        try {
            process.kill(child.pid, 0);
        }
        catch (e) {
            alive = false;
        }
        if (!alive) break;
        await sleep(500);
    }
    let output = '';
    try {
        output = fs.readFileSync(SERVER_LOG, 'utf8');
    }
    catch (e) {
    }
    stopServer();
    throw new Error('Сервер не поднялся за 40 секунд:\n' + tail(output, 30));
}

async function ensureServer() {
    if (!await serverReady()) await startServer();
}

async function main() {
    const [command, ...args] = process.argv.slice(2);
    if (!command || command === 'help' || command === '--help') {
        console.log(fs.readFileSync(__filename, 'utf8').split('*/')[0].replace(/^[^\n]*\n\/\*\*\n?/, '').replace(/^ \* ?/gm, '').trim());
        return;
    }

    if (command === 'db') {
        db();
        return;
    }

    if (command === 'server') {
        const action = args[0] || 'restart';
        if (action === 'logs') {
            let output = '';
            try {
                output = fs.readFileSync(SERVER_LOG, 'utf8');
            }
            catch (e) {
            }
            console.log(tail(output, 60) || 'Лог сервера пока пуст');
            return;
        }
        if (action === 'stop') {
            stopServer();
            console.log('Сервер остановлен');
            return;
        }
        if (action !== 'restart' && action !== 'start') throw new Error('Команды сервера: restart, logs, stop');
        await startServer();
        return;
    }

    if (command === 'build') {
        console.log(host(['build']));
        return;
    }

    if (command === 'check') {
        const what = args[0] || 'all',
            rest = args.slice(1);
        if (!['server', 'client', 'all'].includes(what)) throw new Error('dev.js check: server, client или all');
        if (what === 'server' || what === 'all') {
            db();
            await startServer();
            console.log('Проверка сервера: ' + host(['check']));
        }
        if (what === 'client' || what === 'all') {
            await ensureServer();
            console.log('Сборка клиента...');
            const built = host(['build']);
            console.log(tail(built, 3));
            console.log('Проверка клиента:\n' + host(['smoke', ...rest]));
        }
        return;
    }

    throw new Error('Неизвестная команда: ' + command + '. Смотри node tools/dev.js --help');
}

main().catch((e) => fail(e && e.message || String(e)));
