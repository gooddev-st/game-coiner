/**
 * Помощник на машине-воркере (вне контейнера агента): сборка клиента и headless Chrome.
 * Агент общается через общий каталог (/dev-bridge в контейнере):
 *   req/<id>.json - запросы {id, cmd, args}
 *   res/<id>.json - ответы {ok, out, error, file}
 *   shots/       - снимки для агента
 * Снимки к отчёту («browser report») складываются в каталог, которого агент не видит.
 * Сборка идёт доверенными файлами из копии воркера (SOURCE), а из /work берутся только исходники clientsrc/*.js.
 */
const {spawn} = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

const SOURCE = path.resolve(__dirname, '../..');
const MOBILE = path.join(SOURCE, '.claude/skills/mobile-check/mobile.mjs');
const BUILT = ['client.js', 'chat.js', 'minimap-render.js', 'sound-engine.js'];
const TRUSTED = ['package.json', 'package-lock.json', 'webpack.config.js'];
const BROWSER_COMMANDS = new Set(['wait', 'login', 'shot', 'tap', 'dtap', 'hold', 'swipe', 'type', 'eval', 'reload', 'errors']);
const REPORT_SHOTS = 3;
const DEVICES = ['iphone', 'android', 'small', 'desktop'];
const TYPES = {
    '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif',
    '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg',
    '.wav': 'audio/wav', '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.txt': 'text/plain; charset=utf-8',
    '.xml': 'application/xml; charset=utf-8', '.webmanifest': 'application/manifest+json',
};

let state = null;
const activeChildren = new Set();

function atomicWrite(file, data, mode = 0o644) {
    const tmp = path.join(path.dirname(file), '.' + path.basename(file) + '.' + process.pid + '.tmp');
    fs.writeFileSync(tmp, data, {mode});
    fs.chmodSync(tmp, mode);
    fs.renameSync(tmp, file);
}

function writeResponse(file, data) {
    atomicWrite(file, JSON.stringify(data), 0o666);
}

function ensureDir(dir, mode = 0o777) {
    fs.mkdirSync(dir, {recursive: true});
    fs.chmodSync(dir, mode);
}

function makeRealDir(root, rel) {
    const realRoot = fs.realpathSync(root);
    let current = root;
    for (const part of rel.split('/')) {
        current = path.join(current, part);
        let st = null;
        try {
            st = fs.lstatSync(current);
        }
        catch (e) {
        }
        if (!st) fs.mkdirSync(current);
        else if (!st.isDirectory() || st.isSymbolicLink()) throw new Error('/work/' + rel + ' подменён ссылкой');
    }
    if (fs.realpathSync(current) !== path.join(realRoot, rel)) throw new Error('/work/' + rel + ' вне каталога проекта');
    return current;
}

function safeStaticFile(rootReal, rel) {
    if (rel.includes('\0')) return null;
    const parts = rel.split('/').filter((part) => part && part !== '.');
    if (parts.some((part) => part === '..')) return null;
    try {
        const target = path.resolve(rootReal, parts.join('/'));
        if (target !== rootReal && !target.startsWith(rootReal + path.sep)) return null;
        const real = fs.realpathSync(target);
        if (real !== rootReal && !real.startsWith(rootReal + path.sep)) return null;
        const st = fs.statSync(real);
        if (st.isDirectory()) {
            const index = safeStaticFile(rootReal, [...parts, 'index.html'].join('/'));
            return index ? {file: index, st: fs.statSync(index)} : null;
        }
        return st.isFile() ? {file: real, st} : null;
    }
    catch (e) {
        return null;
    }
}

function startStatic(work, gamePort, log) {
    const root = path.join(work, 'static');
    let stRoot;
    try {
        stRoot = fs.lstatSync(root);
    }
    catch (e) {
        throw new Error('нет каталога /work/static');
    }
    if (!stRoot.isDirectory() || stRoot.isSymbolicLink()) throw new Error('/work/static подменён ссылкой');
    const rootReal = fs.realpathSync(root);
    const server = http.createServer((req, res) => {
        try {
            let currentReal;
            try {
                currentReal = fs.realpathSync(root);
            }
            catch (e) {
            }
            if (currentReal !== rootReal) {
                res.writeHead(404, {'Content-Type': 'text/plain; charset=utf-8'});
                res.end('Not Found');
                return;
            }
            if (req.method !== 'GET' && req.method !== 'HEAD') {
                res.writeHead(405, {'Content-Type': 'text/plain'});
                res.end('Method Not Allowed');
                return;
            }
            const url = new URL(req.url, 'http://127.0.0.1');
            if (url.pathname === '/config.js') {
                const body = 'window.GAME_SERVER_URL = ' + JSON.stringify('http://127.0.0.1:' + gamePort) + ';\n';
                res.writeHead(200, {'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'no-store',
                    'Content-Length': Buffer.byteLength(body)});
                res.end(req.method === 'HEAD' ? undefined : body);
                return;
            }
            let rel;
            try {
                rel = decodeURIComponent(url.pathname);
            }
            catch (e) {
                res.writeHead(400);
                res.end();
                return;
            }
            const found = safeStaticFile(rootReal, rel === '/' ? '/index.html' : rel);
            if (!found) {
                res.writeHead(404, {'Content-Type': 'text/plain; charset=utf-8'});
                res.end('Not Found');
                return;
            }
            const {file, st} = found,
                type = TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream',
                headers = {'Content-Type': type, 'Cache-Control': 'no-store', 'Accept-Ranges': 'bytes'};
            let start = 0, end = st.size - 1, status = 200;
            const range = req.headers.range && /^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
            if (range && st.size) {
                if (range[1] === '') end = Math.min(st.size - 1, Number(range[2]));
                else {
                    start = Number(range[1]);
                    if (range[2] !== '') end = Math.min(st.size - 1, Number(range[2]));
                }
                if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= st.size) {
                    res.writeHead(416, {'Content-Range': 'bytes */' + st.size});
                    res.end();
                    return;
                }
                status = 206;
                headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + st.size;
            }
            headers['Content-Length'] = st.size ? end - start + 1 : 0;
            res.writeHead(status, headers);
            if (req.method === 'HEAD' || !st.size) return res.end();
            fs.createReadStream(file, {start, end}).on('error', () => res.destroy()).pipe(res);
        }
        catch (e) {
            if (!res.headersSent) res.writeHead(500);
            res.end();
        }
    });
    return new Promise((done, fail) => {
        server.on('error', fail);
        server.listen(0, '127.0.0.1', () => {
            log('Статика для браузера: http://127.0.0.1:' + server.address().port + ' из /work/static');
            done(server);
        });
    });
}

function run(command, args, options) {
    return new Promise((done) => {
        const child = spawn(command, args, {cwd: options.cwd, env: options.env, stdio: ['ignore', 'pipe', 'pipe']});
        activeChildren.add(child);
        let out = '', finished = false;
        const add = (chunk) => {
            out = (out + chunk).slice(-200000);
        };
        child.stdout.setEncoding('utf8').on('data', add);
        child.stderr.setEncoding('utf8').on('data', add);
        const timer = setTimeout(() => {
            if (!finished) {
                out += '\n⏱ время вышло';
                child.kill('SIGKILL');
            }
        }, options.timeout || 600000);
        const finish = (code, signal, error) => {
            if (finished) return;
            finished = true;
            clearTimeout(timer);
            activeChildren.delete(child);
            done({code: code === null ? -1 : code, signal, out: (out + (error ? '\n' + error.message : '')).trim()});
        };
        child.on('error', (error) => finish(-1, null, error));
        child.on('close', (code, signal) => finish(code, signal));
    });
}

function hostEnv() {
    const env = Object.assign({}, process.env),
        bin = path.dirname(process.execPath);
    env.PATH = bin + path.delimiter + (env.PATH || '');
    return env;
}

function nvmrcVersion() {
    try {
        return fs.readFileSync(path.join(SOURCE, '.nvmrc'), 'utf8').trim();
    }
    catch (e) {
        return '';
    }
}

// Сборка и браузер идут на том же Node, что и воркер: версию обновляют руками, помощник только называет причину
function nodeProblem() {
    const raw = nvmrcVersion(),
        need = /^v?(\d+)(?:\.(\d+))?/.exec(raw);
    if (!need) return '';
    const [major, minor] = process.versions.node.split('.').map(Number);
    if (major < Number(need[1]) || (major === Number(need[1]) && need[2] && minor < Number(need[2]))) {
        return 'Нужен Node ' + raw + ' из .nvmrc (сейчас ' + process.version + '): обновите Node на машине-воркере (nvm use ' + raw + ')';
    }
    return '';
}

function requireNode() {
    const problem = nodeProblem();
    if (problem) throw new Error(problem);
}

function npmCommand() {
    const dir = path.dirname(process.execPath),
        candidates = process.platform === 'win32' ? ['npm.cmd'] : ['npm'];
    for (const name of candidates) {
        const file = path.join(dir, name);
        try {
            fs.accessSync(file, fs.constants.X_OK);
            return file;
        }
        catch (e) {
        }
    }
    return 'npm';
}

function copySource(srcRoot, dstRoot, rel) {
    const srcDir = path.join(srcRoot, rel),
        entries = fs.readdirSync(srcDir, {withFileTypes: true});
    for (const entry of entries) {
        if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
        if (entry.isSymbolicLink()) continue;
        const relPath = rel ? rel + '/' + entry.name : entry.name;
        if (entry.isDirectory()) {
            fs.mkdirSync(path.join(dstRoot, relPath), {recursive: true});
            copySource(srcRoot, dstRoot, relPath);
        }
        else if (entry.isFile()) {
            if (!/\.js$/.test(entry.name)) continue;
            if (rel === '' && entry.name === 'webpack.config.js') continue;
            if (/(^|\/)(webpack|babel|postcss|eslint|prettier|jest|vite|rollup|karma)\.config\.(js|cjs|mjs)$/i.test(relPath)) continue;
            const from = path.join(srcRoot, relPath),
                st = fs.lstatSync(from);
            if (!st.isFile()) continue;
            fs.copyFileSync(from, path.join(dstRoot, relPath));
        }
    }
}

function prepareSource(work, cache) {
    const src = path.join(work, 'clientsrc'),
        dst = path.join(cache, 'clientsrc');
    let st;
    try {
        st = fs.lstatSync(src);
    }
    catch (e) {
        throw new Error('нет каталога /work/clientsrc');
    }
    if (!st.isDirectory() || st.isSymbolicLink()) throw new Error('/work/clientsrc подменён ссылкой');
    fs.mkdirSync(dst, {recursive: true});
    for (const entry of fs.readdirSync(dst, {withFileTypes: true})) {
        if (entry.name === 'node_modules' || TRUSTED.includes(entry.name)) continue;
        fs.rmSync(path.join(dst, entry.name), {recursive: true, force: true});
    }
    for (const name of TRUSTED) {
        const from = path.join(SOURCE, 'clientsrc', name);
        if (!fs.existsSync(from)) throw new Error('в копии воркера нет clientsrc/' + name);
        fs.copyFileSync(from, path.join(dst, name));
    }
    copySource(src, dst, '');

    // Клиент импортирует общие серверные модули (findpath, collisions) из соседнего serversrc
    const libSrc = path.join(work, 'serversrc', 'server_engine', 'lib'),
        libDst = path.join(cache, 'serversrc', 'server_engine', 'lib');
    let libStat;
    try {
        libStat = fs.lstatSync(libSrc);
    }
    catch (e) {
        throw new Error('нет каталога /work/serversrc/server_engine/lib');
    }
    if (!libStat.isDirectory() || libStat.isSymbolicLink()) throw new Error('/work/serversrc/server_engine/lib подменён ссылкой');
    fs.rmSync(libDst, {recursive: true, force: true});
    fs.mkdirSync(libDst, {recursive: true});
    copySource(libSrc, libDst, '');
}

function soundFiles(work) {
    const root = path.join(work, 'static', 'sound'),
        list = [];
    (function walk(rel) {
        let entries;
        try {
            entries = fs.readdirSync(path.join(root, rel), {withFileTypes: true});
        }
        catch (e) {
            return;
        }
        for (const entry of entries) {
            if (entry.isSymbolicLink()) continue;
            const next = rel ? rel + '/' + entry.name : entry.name;
            if (entry.isDirectory()) walk(next);
            else if (entry.isFile() && /\.(mp3|wav|ogg)$/i.test(entry.name)) list.push('sound/' + next);
        }
    })('');
    list.sort();
    return '[' + list.map((name, i) => (i ? ',\n' : '\n') + JSON.stringify(name)).join('') + '\n]';
}

// Пустая строка - версия Node подходит
function nodeProblem() {
    const wanted = Number(fs.readFileSync(path.join(SOURCE, '.nvmrc'), 'utf8').trim().replace(/^v/, '').split('.')[0]);
    if (Number(process.versions.node.split('.')[0]) >= wanted) return '';
    return 'Воркер запущен на Node ' + process.version + ', нужен ' + wanted + '+: обновите Node на машине и перезапустите воркер';
}

function hashTree(hash, root, rel, onlyName) {
    let entries;
    try {
        entries = fs.readdirSync(path.join(root, rel), {withFileTypes: true}).sort((a, b) => a.name.localeCompare(b.name));
    }
    catch (e) {
        return;
    }
    for (const entry of entries) {
        if (entry.name === 'node_modules' || entry.name === '.git') continue;
        const name = rel ? rel + '/' + entry.name : entry.name,
            file = path.join(root, name);
        if (entry.isSymbolicLink()) continue;
        if (entry.isDirectory()) hashTree(hash, root, name, onlyName);
        else if (entry.isFile()) {
            hash.update(name + '\0');
            if (!onlyName) hash.update(fs.readFileSync(file));
        }
    }
}

// Входы сборки: исходники клиента, общие серверные модули и список звуков
function clientInputHash(cache, work) {
    const hash = crypto.createHash('sha256');
    hashTree(hash, path.join(cache, 'clientsrc'), '');
    hashTree(hash, path.join(cache, 'serversrc', 'server_engine', 'lib'), '');
    hashTree(hash, path.join(work, 'static', 'sound'), '', true);
    return hash.digest('hex');
}

async function buildClient(s) {
    const problem = nodeProblem();
    if (problem) throw new Error(problem);
    const cache = s.cache;
    prepareSource(s.work, cache);
    const clientsrc = path.join(cache, 'clientsrc'),
        lock = fs.readFileSync(path.join(clientsrc, 'package-lock.json')),
        stamp = crypto.createHash('sha256').update(lock).digest('hex'),
        stampFile = path.join(cache, 'deps.stamp'),
        inputHash = clientInputHash(cache, s.work),
        buildStamp = path.join(cache, 'build.stamp'),
        builtDir = path.join(cache, 'static', 'js'),
        jsDir = makeRealDir(s.work, 'static/js'),
        soundDir = makeRealDir(s.work, 'static/sound');
    let cached = false;
    try {
        cached = fs.readFileSync(buildStamp, 'utf8').trim() === inputHash &&
            BUILT.every((name) => fs.lstatSync(path.join(builtDir, name)).isFile());
    }
    catch (e) {
    }
    if (cached) {
        for (const name of BUILT) atomicWrite(path.join(jsDir, name), fs.readFileSync(path.join(builtDir, name)));
        atomicWrite(path.join(soundDir, 'files.json'), soundFiles(s.work));
        s.log('Клиент не изменился, сборка пропущена');
        return {ok: true, out: 'Клиент не изменился с прошлой сборки, /work/static/js уже актуален.'};
    }
    requireNode();
    const npm = npmCommand(),
        env = hostEnv();
    let installed = false;
    if (!fs.existsSync(path.join(clientsrc, 'node_modules')) || !fs.existsSync(stampFile) ||
        fs.readFileSync(stampFile, 'utf8').trim() !== stamp) {
        s.log('Сборка клиента на хосте: npm ci (первый раз может занять минуту)');
        const deps = await run(npm, ['ci', '--no-audit', '--no-fund'], {cwd: clientsrc, env, timeout: 300000});
        if (deps.code !== 0) throw new Error('npm ci на хосте не прошёл:\n' + deps.out.slice(-4000));
        atomicWrite(stampFile, stamp);
        installed = true;
    }
    fs.rmSync(builtDir, {recursive: true, force: true});
    const buildEnv = Object.assign({}, env, {WEBPACK_MODE: 'production'}),
        built = await run(npm, ['run', 'build'], {cwd: clientsrc, env: buildEnv, timeout: 600000});
    if (built.code !== 0) throw new Error('сборка клиента на хосте не прошла:\n' + built.out.slice(-4000));

    for (const name of BUILT) {
        const file = path.join(builtDir, name);
        let st;
        try {
            st = fs.lstatSync(file);
        }
        catch (e) {
            throw new Error('webpack не создал static/js/' + name);
        }
        if (!st.isFile()) throw new Error('webpack создал не обычный файл static/js/' + name);
        atomicWrite(path.join(jsDir, name), fs.readFileSync(file));
    }
    atomicWrite(path.join(soundDir, 'files.json'), soundFiles(s.work));
    atomicWrite(buildStamp, inputHash);
    s.log('Клиент собран на хосте' + (installed ? ' (зависимости установлены)' : ''));
    return {ok: true, out: 'Клиент собран на хосте в /work/static/js (client.js, chat.js, minimap-render.js, sound-engine.js). ' +
        (built.out ? 'Вывод webpack:\n' + built.out.slice(-2000) : '')};
}

function findChrome() {
    const names = ['google-chrome', 'google-chrome-stable', 'google-chrome-beta', 'chromium', 'chromium-browser',
            'chrome', 'brave-browser', 'microsoft-edge', 'yandex-browser', 'vivaldi'],
        candidates = [];
    if (process.env.COINER_CHROME) candidates.push(process.env.COINER_CHROME);
    if (process.env.CHROME_BIN) candidates.push(process.env.CHROME_BIN);
    if (process.platform === 'darwin') {
        const home = os.homedir();
        for (const root of ['/Applications', path.join(home, 'Applications')]) {
            candidates.push(
                path.join(root, 'Google Chrome.app/Contents/MacOS/Google Chrome'),
                path.join(root, 'Google Chrome Beta.app/Contents/MacOS/Google Chrome Beta'),
                path.join(root, 'Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary'),
                path.join(root, 'Chromium.app/Contents/MacOS/Chromium'),
                path.join(root, 'Brave Browser.app/Contents/MacOS/Brave Browser'),
                path.join(root, 'Microsoft Edge.app/Contents/MacOS/Microsoft Edge'),
                path.join(root, 'Yandex.app/Contents/MacOS/Yandex'),
                path.join(root, 'Vivaldi.app/Contents/MacOS/Vivaldi'));
        }
    }
    else if (process.platform === 'win32') {
        for (const base of [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA].filter(Boolean)) {
            candidates.push(path.join(base, 'Google/Chrome/Application/chrome.exe'),
                path.join(base, 'Chromium/Application/chrome.exe'),
                path.join(base, 'Microsoft/Edge/Application/msedge.exe'));
        }
        for (const dir of (process.env.PATH || '').split(path.delimiter)) {
            for (const name of names) candidates.push(path.join(dir, name + '.exe'));
        }
    }
    else {
        for (const dir of (process.env.PATH || '').split(path.delimiter)) {
            for (const name of names) candidates.push(path.join(dir, name));
        }
        for (const dir of ['/usr/bin', '/usr/local/bin', '/snap/bin']) {
            for (const name of names) candidates.push(path.join(dir, name));
        }
        candidates.push('/opt/google/chrome/google-chrome', '/opt/google/chrome/chrome',
            '/usr/lib/chromium/chromium', '/usr/lib/chromium-browser/chromium-browser');
    }
    for (const file of candidates) {
        try {
            // statSync, а не lstatSync: в /usr/bin и /snap/bin браузер обычно ссылка
            if (!fs.statSync(file).isFile()) continue;
            fs.accessSync(file, fs.constants.X_OK);
            return file;
        }
        catch (e) {
        }
    }
    return null;
}

function browserEnv(s, extra) {
    return Object.assign({}, s.env, extra || {});
}

async function stopBrowser(s) {
    const b = s.browser;
    if (!b) return;
    s.browser = null;
    await new Promise((done) => {
        let finished = false;
        const finish = () => {
            if (finished) return;
            finished = true;
            clearTimeout(timer);
            setTimeout(() => {
                try {
                    fs.rmSync(b.tempDir, {recursive: true, force: true, maxRetries: 5});
                }
                catch (e) {
                }
                done();
            }, 700);
        };
        const timer = setTimeout(() => {
            try {
                b.child.kill('SIGKILL');
            }
            catch (e) {
            }
            finish();
        }, 4000);
        if (b.child.exitCode !== null || b.child.signalCode !== null) {
            finish();
            return;
        }
        b.child.once('close', finish);
        try {
            b.child.kill('SIGTERM');
        }
        catch (e) {
            finish();
        }
    });
}

function gameReady(port) {
    return new Promise((done) => {
        const req = http.get({host: '127.0.0.1', port, path: '/socket.io/socket.io.js', timeout: 2000}, (res) => {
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

function browserOptions(args, smoke) {
    const options = {device: 'iphone', landscape: false, urlPath: '/game.html', login: 'mobiletest', password: 'mobiletest-local',
        wait: 4, report: '', noLogin: false};
    for (const arg of args) {
        if (arg === '--landscape') options.landscape = true;
        else if (arg === '--no-login' && smoke) options.noLogin = true;
        else if (arg.startsWith('--device=')) options.device = arg.slice('--device='.length);
        else if (arg.startsWith('--url=')) options.urlPath = arg.slice('--url='.length);
        else if (arg.startsWith('--login=')) options.login = arg.slice('--login='.length);
        else if (arg.startsWith('--password=')) options.password = arg.slice('--password='.length);
        else if (smoke && arg.startsWith('--wait=')) options.wait = Math.max(0, Math.min(60, Number(arg.slice('--wait='.length)) || 4));
        else if (smoke && arg.startsWith('--report=')) options.report = arg.slice('--report='.length).trim().slice(0, 120);
        else throw new Error('Неизвестный параметр: ' + arg + '. Можно: --device=iphone|android|small|desktop, --landscape, --url=/game.html' +
            (smoke ? ', --wait=4, --report="подпись", --no-login' : ''));
    }
    if (!DEVICES.includes(options.device)) throw new Error('Устройства: ' + DEVICES.join(', '));
    if (!options.urlPath.startsWith('/') || options.urlPath.startsWith('//')) {
        throw new Error('--url: только путь на локальном стенде, например /game.html');
    }
    return options;
}

async function startBrowser(s, args) {
    return launchBrowser(s, browserOptions(args, false));
}

async function launchBrowser(s, options) {
    const {device, landscape, urlPath, login, password} = options;
    if (!s.chrome) throw new Error('На машине-воркере не найден Chrome/chromium. Укажите COINER_CHROME=/путь/к/chrome или установите браузер');
    requireNode();

    if (!await gameReady(s.gamePort)) {
        throw new Error('Игровой сервер в контейнере не отвечает на порту 3000. Сначала запусти его: node tools/dev.js server');
    }
    await stopBrowser(s);
    const base = 'http://127.0.0.1:' + s.staticPort,
        pageUrl = new URL(urlPath, base).toString();
    if (new URL(pageUrl).origin !== base) throw new Error('--url: только путь на локальном стенде');
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'coiner-dev-')),
        env = {
            ...process.env, TMPDIR: tempDir, CHROME_BIN: s.chrome, GAME_URL: pageUrl,
            MOBILE_LOGIN: login, MOBILE_PASSWORD: password,
        },
        child = spawn(process.execPath, [MOBILE, 'serve', '--device=' + device, ...(landscape ? ['--landscape'] : [])],
            {cwd: SOURCE, env, stdio: ['ignore', 'pipe', 'pipe']});
    let stdout = '', stderr = '';
    child.stdout.setEncoding('utf8').on('data', (chunk) => stdout = (stdout + chunk).slice(-4000));
    child.stderr.setEncoding('utf8').on('data', (chunk) => stderr = (stderr + chunk).slice(-4000));

    await new Promise((done, fail) => {
        let finished = false;
        const finish = (error) => {
            if (finished) return;
            finished = true;
            clearInterval(poll);
            clearTimeout(timer);
            error ? fail(error) : done();
        };
        const poll = setInterval(() => {
            if (stdout.includes('готов:')) finish();
        }, 50);
        const timer = setTimeout(() => {
            try {
                child.kill('SIGTERM');
            }
            catch (e) {
            }
            finish(new Error('Chrome на хосте не запустился за 60 секунд: ' + (stderr || stdout).slice(-1000)));
        }, 60000);
        child.on('error', (error) => finish(new Error('Не запустился браузер на хосте: ' + error.message)));
        child.on('close', (code) => {
            if (!finished) finish(new Error('Chrome на хосте завершился (код ' + code + '): ' + (stderr || stdout).slice(-1000)));
        });
    }).catch(async (e) => {
        await stopBrowser({browser: {child, tempDir}});
        throw e;
    });

    s.browser = {child, tempDir, env, device, pageUrl, node: process.execPath};
    child.on('close', () => {
        if (s.browser && s.browser.child === child) {
            s.browser = null;
            setTimeout(() => {
                try {
                    fs.rmSync(tempDir, {recursive: true, force: true, maxRetries: 5});
                }
                catch (e) {
                }
            }, 500);
        }
    });
    s.log('Браузер на хосте: ' + pageUrl + ' (' + device + ')');
    return {ok: true, out: 'Браузер запущен на хосте: ' + pageUrl + ' (' + device + '). Дальше: browser wait 4, login, shot, tap, errors, stop'};
}

async function runMobile(s, args, timeout) {
    const b = s.browser;
    if (!b) throw new Error('Браузер не запущен: сначала node tools/host.js browser start');
    const result = await run(b.node, [MOBILE, ...args], {cwd: SOURCE, env: browserEnv(s, b.env), timeout: timeout || 120000});
    if (result.code !== 0) throw new Error((result.out || 'команда браузера не выполнена').slice(-2000));
    return result.out;
}

// Снимок для владельца: хранятся последние REPORT_SHOTS
async function reportShot(s, caption) {
    if (!s.report) throw new Error('Снимки к отчёту в этом заходе недоступны');
    if (!caption) throw new Error('Нужна подпись: browser report "что видно на снимке"');
    const file = path.join(s.report, Date.now() + '-' + crypto.randomBytes(3).toString('hex') + '.jpg'),
        out = await runMobile(s, ['shot', file], 120000);
    if (!fs.existsSync(file) || !fs.statSync(file).size) throw new Error('Снимок не создан: ' + out);

    s.reported.push({file, caption: caption.replace(/\s+/g, ' ').trim().slice(0, 120)});
    while (s.reported.length > REPORT_SHOTS) fs.rmSync(s.reported.shift().file, {force: true});
    fs.writeFileSync(path.join(s.report, 'list.json'), JSON.stringify(s.reported));
    return {ok: true, out: 'Снимок приложен к отчёту (' + s.reported.length + ' из ' + REPORT_SHOTS + ', при новых старые убираются)'};
}

async function serverCheck(s) {
    if (!await gameReady(s.gamePort)) {
        throw new Error('Игровой сервер в контейнере не отвечает на порту 3000. Сначала запусти его: node tools/dev.js server');
    }
    const result = await run(process.execPath, [path.join(__dirname, 'check.js'), 'http://127.0.0.1:' + s.gamePort],
        {cwd: __dirname, env: hostEnv(), timeout: 120000});
    if (result.code !== 0) throw new Error((result.out || 'проверка входа в игру не прошла').slice(-2000));
    return {ok: true, out: result.out || 'вход в игру работает'};
}

// Стандартная браузерная проверка: открыть, войти (если есть форма входа), проверить ошибки консоли и снять снимок
async function smokeBrowser(s, args) {
    const options = browserOptions(args, true);
    await launchBrowser(s, options);
    try {
        await runMobile(s, ['wait', String(options.wait)]);
        const state = JSON.parse(await runMobile(s, ['eval',
            '(() => { const input = document.getElementById("login-input"); return {ready: document.readyState, body: document.body ? document.body.innerText.trim().length : 0, login: !!(input && input.getClientRects().length)}; })()']));
        if (state.ready !== 'complete' || !state.body) throw new Error('Страница не загрузилась: ' + options.urlPath);
        const lines = ['страница открыта: ' + options.urlPath + ' (' + options.device + ')'];
        if (state.login && !options.noLogin) {
            await runMobile(s, ['login']);
            await runMobile(s, ['wait', '4']);
            const after = JSON.parse(await runMobile(s, ['eval',
                '(() => { const input = document.getElementById("login-input"); return !!(input && input.getClientRects().length); })()']));
            if (after) throw new Error('Вход в игру не выполнился: форма входа осталась на экране');
            lines.push('вход в игру выполнен');
        }
        else lines.push(state.login ? 'вход пропущен' : 'формы входа на странице нет');
        const errors = (await runMobile(s, ['errors'])).trim();
        if (errors && errors !== 'ошибок нет') throw new Error('Ошибки в консоли:\n' + errors.slice(-2000));
        const file = 'shot-' + Date.now().toString(36) + '-' + crypto.randomBytes(3).toString('hex') + '.png',
            hostFile = path.join(s.dev, 'shots', file);
        await runMobile(s, ['shot', hostFile]);
        let st;
        try {
            st = fs.statSync(hostFile);
        }
        catch (e) {
            throw new Error('Снимок не создан');
        }
        if (!st.isFile() || !st.size) throw new Error('Снимок пустой');
        fs.chmodSync(hostFile, 0o644);
        if (options.report) {
            await reportShot(s, options.report);
            lines.push('снимок приложен к отчёту: ' + options.report);
        }
        lines.push('ошибок консоли нет');
        return {ok: true, out: lines.join('\n'), file};
    }
    finally {
        try {
            await runMobile(s, ['stop'], 30000);
        }
        catch (e) {
        }
        await stopBrowser(s);
    }
}

async function browserCommand(s, args) {
    const [name, ...rest] = args;
    if (!name) throw new Error('Команды: start, stop, report, ' + [...BROWSER_COMMANDS].join(', '));
    if (name === 'start') return startBrowser(s, rest);
    if (name === 'stop') {
        if (!s.browser) return {ok: true, out: 'Браузер уже остановлен'};
        try {
            await runMobile(s, ['stop'], 30000);
        }
        catch (e) {
        }
        await stopBrowser(s);
        return {ok: true, out: 'Браузер остановлен'};
    }
    if (name === 'report') return reportShot(s, rest.join(' '));
    if (!BROWSER_COMMANDS.has(name)) throw new Error('Неизвестная команда браузера: ' + name + '. Команды: start, stop, report, ' + [...BROWSER_COMMANDS].join(', '));
    if (name === 'shot') {
        if (!s.browser) throw new Error('Браузер не запущен: сначала node tools/host.js browser start');
        const file = 'shot-' + Date.now().toString(36) + '-' + crypto.randomBytes(3).toString('hex') + '.png',
            hostFile = path.join(s.dev, 'shots', file);
        const out = await runMobile(s, ['shot', hostFile], 120000);
        let st;
        try {
            st = fs.statSync(hostFile);
        }
        catch (e) {
            throw new Error('Снимок не создан: ' + out);
        }
        if (!st.isFile() || !st.size) throw new Error('Снимок пустой: ' + out);
        fs.chmodSync(hostFile, 0o644);
        return {ok: true, out: 'ok', file};
    }
    let timeout = 120000;
    if (name === 'wait') timeout = Math.max(120000, (Number(rest[0]) || 0) * 1000 + 60000);
    const out = await runMobile(s, [name, ...rest.map(String)], timeout);
    return {ok: true, out};
}

async function handle(s, request) {
    const cmd = String(request.cmd || '');
    if (cmd === 'build') return buildClient(s);
    if (cmd === 'check') return serverCheck(s);
    if (cmd === 'smoke') return smokeBrowser(s, Array.isArray(request.args) ? request.args.map(String) : []);
    if (cmd === 'browser') return browserCommand(s, Array.isArray(request.args) ? request.args.map(String) : []);
    if (cmd === 'ping') return {ok: true, out: 'ok'};
    throw new Error('Неизвестная команда помощника: ' + cmd);
}

function poll() {
    const s = state;
    if (!s || s.processing) return;
    s.processing = true;
    (async () => {
        try {
            const dir = path.join(s.dev, 'req');
            let names = [];
            try {
                names = fs.readdirSync(dir).filter((name) => /^[\w.-]+\.json$/.test(name));
            }
            catch (e) {
            }
            names.sort();
            for (const name of names) {
                if (state !== s) return;
                const file = path.join(dir, name);
                let request;
                try {
                    request = JSON.parse(fs.readFileSync(file, 'utf8'));
                }
                catch (e) {
                    try {
                        fs.unlinkSync(file);
                    }
                    catch (error) {
                    }
                    continue;
                }
                const id = String(request.id || name.slice(0, -5)).replace(/[^\w.-]/g, '_');
                let response;
                try {
                    response = await handle(s, request);
                }
                catch (e) {
                    response = {ok: false, error: (e && e.message) || String(e)};
                }
                response.id = id;
                try {
                    writeResponse(path.join(s.dev, 'res', id + '.json'), response);
                }
                catch (e) {
                    s.log('Не записал ответ помощника: ' + e.message);
                }
                try {
                    fs.unlinkSync(file);
                }
                catch (e) {
                }
            }
        }
        catch (e) {
            s.log('Помощник хоста: ' + e.message);
        }
        finally {
            if (state === s) s.processing = false;
        }
    })();
}

async function start(options) {
    await stop();
    const dev = options.dev;
    ensureDir(dev);
    for (const name of ['req', 'res', 'shots']) ensureDir(path.join(dev, name));
    fs.mkdirSync(options.cache, {recursive: true});
    const log = options.log || (() => {});
    const staticServer = await startStatic(options.work, options.gamePort, log);
    const s = {
        task: options.task, work: options.work, dev, report: options.report || '', reported: [], cache: options.cache, gamePort: options.gamePort,
        staticServer, staticPort: staticServer.address().port, browser: null, processing: false, timer: null,
        env: Object.assign({}, process.env), chrome: findChrome(), log,
    };
    s.timer = setInterval(poll, 60);
    if (s.timer.unref) s.timer.unref();
    state = s;
    try {
        atomicWrite(path.join(dev, 'info.json'), JSON.stringify({helper: 1, chrome: !!s.chrome}), 0o644);
    }
    catch (e) {
    }
    log('Помощник хоста: сборка клиента, браузер ' + (s.chrome || 'не найден'));
    return {staticPort: s.staticPort, gamePort: s.gamePort, chrome: s.chrome, pageUrl: 'http://127.0.0.1:' + s.staticPort + '/game.html'};
}

async function stop() {
    const s = state;
    if (!s) return;
    state = null;
    clearInterval(s.timer);
    for (const child of activeChildren) {
        try {
            child.kill('SIGTERM');
        }
        catch (e) {
        }
    }
    await stopBrowser(s);
    await new Promise((done) => {
        try {
            if (s.staticServer.closeAllConnections) s.staticServer.closeAllConnections();
        }
        catch (e) {
        }
        s.staticServer.close(() => done());
        setTimeout(done, 1000);
    });
    try {
        fs.rmSync(path.join(s.dev, 'info.json'), {force: true});
    }
    catch (e) {
    }
}

process.on('exit', () => {
    if (state && state.browser) {
        try {
            state.browser.child.kill('SIGTERM');
        }
        catch (e) {
        }
    }
});

module.exports = {start, stop, nodeProblem};
