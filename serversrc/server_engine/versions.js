/**
 * Версии кода на игровых серверах. Свою сервер отдаёт по /socket.io/version (другие пути до него не проксируются),
 * версии соседей (TRACKER_PEERS - адреса через запятую) опрашивает и сравнивает со своей по git
 */
const {execFile} = require('child_process');
const log = require('./log.js');

module.exports = {attach, start, view};

const PATH = '/socket.io/version',
    REPO = process.env.GAME_REPO || '/opt/game-coiner.git',
    PEERS = String(process.env.TRACKER_PEERS || '').split(',').map((url) => url.trim().replace(/\/+$/, '')).filter((url) => /^https?:\/\/[^/]+$/.test(url)),
    POLL = 5 * 60 * 1000,
    TIMEOUT = 8000,
    SHA = /^[0-9a-f]{40}$/,
    // Блокировка деплоя и заметки игру не меняют
    CODE = ['--', '.', ':(exclude)*.md'];

const peers = new Map(PEERS.map((url) => [url, {name: new URL(url).host, state: 'wait'}]));

// Читаем один раз при запуске: это код, который работает, даже если в репозиторий уже пришёл новый
const own = git('log', '-1', '--format=%H %ct', 'master').then((line) => {
    const [sha, time] = line.split(' ');
    return {sha, time: Number(time) * 1000};
}).catch(() => null);


function git(...args) {
    return new Promise((done, fail) => execFile('git', ['--git-dir=' + REPO, ...args], {timeout: TIMEOUT},
        (err, out) => err ? fail(err) : done(out.trim())));
}


// Вызывать после подключения socket.io: он забирает себе все запросы /socket.io/
function attach(server) {
    const handlers = server.listeners('request').slice();
    server.removeAllListeners('request');
    server.on('request', async (req, res) => {
        if (req.url !== PATH) return handlers.forEach((handler) => handler.call(server, req, res));

        const version = await own;
        res.writeHead(version ? 200 : 404, {'Content-Type': 'application/json', 'Cache-Control': 'no-store'});
        res.end(JSON.stringify(version || {}));
    });
}


function start() {
    if (!PEERS.length) return;
    const poll = () => PEERS.forEach((url) => check(url).then((state) => {
        peers.set(url, Object.assign({name: new URL(url).host}, state));
    }).catch((err) => log('[versions] ' + url + ': ' + (err.message || err))));
    poll();
    setInterval(poll, POLL).unref();
}


const load = (url) => fetch(url, {signal: AbortSignal.timeout(TIMEOUT)});

async function check(url) {
    let answer, version;
    try {
        answer = await load(url + PATH);
        version = await answer.json().catch(() => ({}));
        if (answer.status >= 500) return {state: 'offline'};
    }
    catch (e) {
        return {state: 'offline'};
    }

    // Код без этого адреса: известна только версия клиента
    if (!SHA.test(version.sha)) {
        const page = await load(url + '/game.html').then((res) => res.text()).catch(() => ''),
            [, client = ''] = /CLIENT_VERSION = '([\d.]{1,12})'/.exec(page) || [];
        return {state: 'old', client};
    }

    const result = {state: 'ok', sha: version.sha, time: Number(version.time) || 0},
        mine = await own;
    if (!mine) return result;
    try {
        const count = (range) => git('rev-list', '--count', range, ...CODE).then(Number),
            [behind, ahead, files] = await Promise.all([count(version.sha + '..' + mine.sha), count(mine.sha + '..' + version.sha),
                git('diff', '--name-only', '--diff-filter=A', version.sha, mine.sha, '--', 'deploy/migrations')]);
        return Object.assign(result, {behind, ahead, migrations: files.split('\n').map((file) => file.split('/').pop().slice(0, 3)).filter(Boolean)});
    }
    catch (e) {
        // Такого коммита здесь нет: сосед обновлён раньше
        return Object.assign(result, {unknown: true});
    }
}


async function view() {
    return {own: await own, peers: [...peers.values()]};
}
