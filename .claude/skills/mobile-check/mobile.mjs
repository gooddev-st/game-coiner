#!/usr/bin/env node
/**
 * Эмуляция телефона или окна для локальной игры: отдельный headless Chrome под управлением DevTools Protocol.
 *   node mobile.mjs serve [--device=iphone|android|small|desktop] [--landscape] - держит браузер, запускать в фоне
 *   node mobile.mjs <команда> [аргументы]                                  - выполнить в нем (см. SKILL.md)
 */
import {spawn} from 'node:child_process';
import {createServer, request} from 'node:http';
import {mkdtempSync, rmSync, writeFileSync, existsSync, readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';

const SOCKET = join(tmpdir(), 'coiner-mobile.sock'),
    CHROME = process.env.CHROME_BIN || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    GAME = process.env.GAME_URL || 'http://127.0.0.1:8090/game.html',
    LOGIN = process.env.MOBILE_LOGIN || 'mobiletest',
    PASSWORD = process.env.MOBILE_PASSWORD || 'mobiletest-local';

const DEVICES = {
    desktop: {width: 1280, height: 800, scale: 1, touch: false, ua: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36'},
    iphone: {width: 390, height: 844, scale: 3, ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'},
    android: {width: 412, height: 915, scale: 2.625, ua: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36'},
    small: {width: 360, height: 640, scale: 2, ua: 'Mozilla/5.0 (Linux; Android 11) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36'},
};

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));


function assertLocal(url) {
    const host = new URL(url).hostname;
    if (!['localhost', '127.0.0.1', '[::1]'].includes(host)) throw new Error('Только локальная игра, а не ' + host);
}


async function serve(flags) {
    if (typeof WebSocket === 'undefined') throw new Error('Нужен Node 22+ (nvm use 26)');
    assertLocal(GAME);

    const device = Object.assign({}, DEVICES[flags.device || 'iphone']);
    if (!device.width) throw new Error('Устройства: ' + Object.keys(DEVICES).join(', '));
    if (flags.landscape) [device.width, device.height] = [device.height, device.width];
    const touchDevice = device.touch !== false;

    const profile = mkdtempSync(join(tmpdir(), 'coiner-mobile-')),
        chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profile,
            '--no-first-run', '--mute-audio', 'about:blank'], {stdio: 'ignore'});

    const quit = () => {
        chrome.kill();
        rmSync(SOCKET, {force: true});
        setTimeout(() => {
            rmSync(profile, {recursive: true, force: true, maxRetries: 5});
            process.exit(0);
        }, 500);
    };
    process.on('SIGINT', quit);
    process.on('SIGTERM', quit);

    const portFile = join(profile, 'DevToolsActivePort');
    for (let i = 0; i < 100 && !existsSync(portFile); i++) await sleep(100);
    const port = readFileSync(portFile, 'utf8').split('\n')[0],
        targets = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json(),
        ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
    await new Promise((done, fail) => { ws.onopen = done; ws.onerror = fail; });

    let id = 0;
    const waiting = new Map(), errors = [];
    ws.onmessage = ({data}) => {
        const message = JSON.parse(data);
        if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
        const call = waiting.get(message.id);
        if (!call) return;
        waiting.delete(message.id);
        message.error ? call.fail(new Error(message.error.message)) : call.done(message.result);
    };
    const send = (method, params = {}) => new Promise((done, fail) => {
        waiting.set(++id, {done, fail});
        ws.send(JSON.stringify({id, method, params}));
    });

    await send('Runtime.enable');
    await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride', {width: device.width, height: device.height, deviceScaleFactor: device.scale, mobile: touchDevice,
        screenOrientation: flags.landscape ? {type: 'landscapePrimary', angle: 90} : {type: 'portraitPrimary', angle: 0}});
    await send('Emulation.setTouchEmulationEnabled', {enabled: touchDevice, maxTouchPoints: touchDevice ? 5 : 1});
    await send('Emulation.setUserAgentOverride', {userAgent: device.ua});
    await send('Page.navigate', {url: GAME});

    async function evaluate(expression) {
        const res = await send('Runtime.evaluate', {expression, returnByValue: true, awaitPromise: true});
        if (res.exceptionDetails) throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
        return res.result.value;
    }

    // Точка: два числа или CSS-селектор видимого элемента
    async function point(args) {
        if (args.length >= 2 && !isNaN(args[0])) return {x: +args[0], y: +args[1]};
        const found = await evaluate(`(() => {
            const el = [...document.querySelectorAll(${JSON.stringify(args.join(' '))})].find((e) => e.getClientRects().length);
            if (!el) return null;
            el.scrollIntoView({block: 'nearest'});
            const r = el.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2,
                top = document.elementFromPoint(x, y);
            return {x, y, covered: el.contains(top) ? null : (top && (top.id || top.className))};
        })()`);
        if (!found) throw new Error('Не найден видимый элемент: ' + args.join(' '));
        return found;
    }

    async function touch(at, hold = 40) {
        if (touchDevice) {
            await send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: [{x: at.x, y: at.y}]});
            await sleep(hold);
            await send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []});
            return;
        }
        await send('Input.dispatchMouseEvent', {type: 'mousePressed', x: at.x, y: at.y, button: 'left', clickCount: 1});
        await sleep(hold);
        await send('Input.dispatchMouseEvent', {type: 'mouseReleased', x: at.x, y: at.y, button: 'left', clickCount: 1});
    }

    const covered = (at) => at.covered ? 'ok, но точку перекрывает: ' + at.covered : 'ok';

    const commands = {
        async tap(args) { const at = await point(args); await touch(at); return covered(at); },
        async dtap(args) {
            const at = await point(args);
            if (touchDevice) await send('Input.synthesizeTapGesture', {x: at.x, y: at.y, tapCount: 2, gestureSourceType: 'touch'});
            else {
                for (const clickCount of [1, 2]) {
                    await send('Input.dispatchMouseEvent', {type: 'mousePressed', x: at.x, y: at.y, button: 'left', clickCount});
                    await send('Input.dispatchMouseEvent', {type: 'mouseReleased', x: at.x, y: at.y, button: 'left', clickCount});
                }
            }
            return covered(at);
        },
        async hold(args) { const at = await point(args); await touch(at, 700); return covered(at); },
        async swipe([x1, y1, x2, y2]) {
            await send('Input.synthesizeScrollGesture', {x: +x1, y: +y1, xDistance: x2 - x1, yDistance: y2 - y1, gestureSourceType: touchDevice ? 'touch' : 'mouse'});
            return 'ok';
        },
        async type(args) { await send('Input.insertText', {text: args.join(' ')}); return 'ok'; },
        async login() {
            await evaluate(`(() => {
                document.getElementById('login-input').value = ${JSON.stringify(LOGIN)};
                document.getElementById('password-input').value = ${JSON.stringify(PASSWORD)};
                document.getElementById('login-button').click();
            })()`);
            // Новой учетке нужно подтверждение: повторяем пароль
            await sleep(2000);
            await evaluate(`(() => {
                const repeat = document.getElementById('password-repeat-input');
                if (!repeat || !repeat.getClientRects().length) return;
                repeat.value = ${JSON.stringify(PASSWORD)};
                document.getElementById('login-button').click();
            })()`);
            return 'ok';
        },
        async eval(args) { return JSON.stringify(await evaluate(args.join(' '))); },
        async reload() { await send('Page.reload', {ignoreCache: true}); return 'ok'; },
        async wait([seconds]) { await sleep(seconds * 1000); return 'ok'; },
        // Пиксель снимка равен CSS-пикселю: координаты с него можно передавать в tap
        async shot([file]) {
            const clip = {x: 0, y: 0, width: device.width, height: device.height, scale: 1 / device.scale};
            let image;
            // .jpg - для трекера, там снимок не больше 400 КБ
            for (const quality of /\.jpe?g$/i.test(file) ? [80, 60, 40] : [0]) {
                const {data} = await send('Page.captureScreenshot', Object.assign({clip}, quality ? {format: 'jpeg', quality} : {format: 'png'}));
                image = Buffer.from(data, 'base64');
                if (image.length <= 400 * 1024) break;
            }
            writeFileSync(file, image);
            return file;
        },
        async errors() { return errors.length ? errors.splice(0).join('\n') : 'ошибок нет'; },
        async stop() { setTimeout(quit, 100); return 'ok'; },
    };

    rmSync(SOCKET, {force: true});
    createServer((req, res) => {
        let body = '';
        req.on('data', (chunk) => body += chunk);
        req.on('end', async () => {
            try {
                const [name, ...args] = JSON.parse(body);
                if (!commands[name]) throw new Error('Команды: ' + Object.keys(commands).join(', '));
                res.end(await commands[name](args));
            }
            catch (e) {
                res.statusCode = 500;
                res.end(e.message);
            }
        });
    }).listen(SOCKET, () => console.log(`готов: ${device.width}x${device.height}, ${GAME}`));
}


function call(args, attempts = 20) {
    // Путь снимка - относительно того, кто вызывает, а не сервера
    if (args[0] === 'shot') args[1] = resolve(args[1] || 'mobile.png');

    const req = request({socketPath: SOCKET, method: 'POST', path: '/'}, (res) => {
        let body = '';
        res.on('data', (chunk) => body += chunk);
        res.on('end', () => {
            console.log(body);
            process.exitCode = res.statusCode === 200 ? 0 : 1;
        });
    });
    req.on('error', (e) => {
        // Браузер мог еще не подняться после serve
        if (attempts > 0 && ['ENOENT', 'ECONNREFUSED'].includes(e.code)) return setTimeout(() => call(args, attempts - 1), 250);
        console.error('Браузер не запущен: сначала node mobile.mjs serve (в фоне)');
        process.exitCode = 1;
    });
    req.end(JSON.stringify(args));
}


const args = process.argv.slice(2);
if (args[0] === 'serve') {
    const flags = Object.fromEntries(args.slice(1).map((a) => a.replace(/^--/, '').split('=')).map(([k, v]) => [k, v ?? true]));
    serve(flags).catch((e) => {
        console.error(e.message);
        process.exit(1);
    });
}
else {
    call(args);
}
