#!/usr/bin/env node
/**
 * Помощник на машине-воркере из контейнера агента: сборка клиента и headless Chrome хоста.
 * Работает только во время задачи воркера (каталог /dev-bridge смонтирован воркером):
 *   node tools/host.js build
 *   node tools/host.js browser start [--device=iphone|android|small|desktop] [--landscape] [--url=/game.html] [--login=...] [--password=...]
 *   node tools/host.js browser <wait|login|shot|tap|dtap|hold|swipe|type|eval|reload|errors|stop> [аргументы]
 * Снимок: node tools/host.js browser shot /tmp/1.png (путь лучше в /tmp, не в /work).
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const BRIDGE = process.env.COINER_DEV_BRIDGE || '/dev-bridge';
const USAGE = `Использование:
  node tools/host.js build
  node tools/host.js check                       (проверка входа в игру на сервере в контейнере)
  node tools/host.js smoke [--device=iphone|android|small|desktop] [--landscape] [--url=/game.html] [--report="подпись"] [--wait=4] [--no-login] [--shot=/tmp/1.png]
  node tools/host.js browser start [--device=iphone|android|small|desktop] [--landscape] [--url=/game.html] [--login=...] [--password=...]
  node tools/host.js browser wait 4
  node tools/host.js browser login
  node tools/host.js browser shot /tmp/1.png
  node tools/host.js browser report "подпись"   (снимок к отчёту для владельца, последние 3)
  node tools/host.js browser tap 195 300        (или CSS-селектор)
  node tools/host.js browser dtap|hold|swipe|type|eval|reload|errors|stop ...
Обычно достаточно: node tools/dev.js check server|client|all
Сборка и Chrome идут на машине-воркере, вне контейнера. Сервер подними в контейнере: node tools/dev.js server`;

const fail = (message, code = 1) => {
    console.error(message);
    process.exit(code);
};

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

async function send(cmd, args, timeout) {
    if (!fs.existsSync(BRIDGE)) fail('Помощник хоста доступен только во время работы агента: каталог ' + BRIDGE + ' не смонтирован');
    const reqDir = path.join(BRIDGE, 'req'),
        resDir = path.join(BRIDGE, 'res');
    let st;
    try {
        st = fs.statSync(reqDir);
    }
    catch (e) {
    }
    if (!st || !st.isDirectory()) fail('Помощник хоста ещё не готов: нет ' + reqDir);

    const id = Date.now() + '-' + process.pid + '-' + crypto.randomBytes(4).toString('hex'),
        tmp = path.join(reqDir, '.' + id + '.tmp'),
        file = path.join(reqDir, id + '.json'),
        resFile = path.join(resDir, id + '.json');
    fs.writeFileSync(tmp, JSON.stringify({id, cmd, args}), {mode: 0o666});
    try {
        fs.chmodSync(tmp, 0o666);
    }
    catch (e) {
    }
    fs.renameSync(tmp, file);

    const wait = async (ms) => {
        const end = Date.now() + ms;
        while (Date.now() < end) {
            if (fs.existsSync(resFile)) {
                let response;
                try {
                    response = JSON.parse(fs.readFileSync(resFile, 'utf8'));
                }
                catch (e) {
                    await sleep(40);
                    continue;
                }
                try {
                    fs.unlinkSync(resFile);
                }
                catch (e) {
                }
                return response;
            }
            await sleep(40);
        }
        try {
            fs.unlinkSync(file);
        }
        catch (e) {
        }
        fail('Помощник хоста не ответил за ' + Math.round(ms / 1000) + ' с (команда ' + cmd + ')');
    };
    return wait(timeout);
}

async function main() {
    const args = process.argv.slice(2);
    if (!args.length || args[0] === '--help' || args[0] === 'help') {
        console.log(USAGE);
        return;
    }
    let cmd, reqArgs, shotDest = null, timeout = 180000;
    if (args[0] === 'build') {
        if (args.length > 1) fail(USAGE);
        cmd = 'build';
        reqArgs = [];
        timeout = 20 * 60 * 1000;
    }
    else if (args[0] === 'check') {
        if (args.length > 1) fail(USAGE);
        cmd = 'check';
        reqArgs = [];
        timeout = 150000;
    }
    else if (args[0] === 'smoke') {
        cmd = 'smoke';
        shotDest = '/tmp/coiner-smoke.png';
        reqArgs = [];
        for (const arg of args.slice(1)) {
            if (arg.startsWith('--shot=')) shotDest = path.resolve(arg.slice('--shot='.length) || shotDest);
            else reqArgs.push(arg);
        }
        timeout = 300000;
    }
    else if (args[0] === 'browser') {
        const rest = args.slice(1);
        if (!rest.length) fail(USAGE);
        cmd = 'browser';
        if (rest[0] === 'shot') {
            reqArgs = ['shot'];
            shotDest = rest[1] ? path.resolve(rest[1]) : '/tmp/coiner-shot.png';
        }
        else {
            reqArgs = rest;
            if (rest[0] === 'wait') timeout = Math.max(timeout, (Number(rest[1]) || 0) * 1000 + 120000);
        }
    }
    else {
        fail(USAGE);
    }

    const response = await send(cmd, reqArgs, timeout);
    if (!response || !response.ok) fail((response && response.error) || 'Помощник хоста вернул ошибку');
    if (response.out && response.out !== 'ok') console.log(response.out);
    if (response.file) {
        const from = path.join(BRIDGE, 'shots', response.file);
        let dest = shotDest || '/tmp/coiner-shot.png';
        try {
            if (fs.statSync(dest).isDirectory()) dest = path.join(dest, 'shot.png');
        }
        catch (e) {
        }
        fs.mkdirSync(path.dirname(dest), {recursive: true});
        fs.copyFileSync(from, dest);
        console.log(dest);
    }
}

main().catch((e) => fail(e && e.message || String(e)));
