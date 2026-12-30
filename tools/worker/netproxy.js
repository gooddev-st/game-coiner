/**
 * Прокси-контейнер захода: после падения worker записывает причину, поднимает его и продолжает заход; расход не обнуляется
 */
const fs = require('fs');
const path = require('path');

const STATE = '/state',
    RETRIES = 2,
    WAIT = 20,
    // Как часто проверяем прокси, пока работает агент, и сколько раз поднимаем за заход
    CHECK = 3000,
    REVIVES = 5,
    // Так агент видит пропавший прокси. Сбой самого DeepSeek прокси называет иначе
    LOST = /EAI_AGAIN proxy|EHOSTUNREACH|ENETUNREACH|ECONNREFUSED|ECONNRESET|Unable to connect|socket connection was closed/i;

const isLost = (error) => LOST.test(String(error || '')) && !/DeepSeek недоступен/.test(error);


// Отдельная папка на заход: в ней прокси хранит расход между перезапусками. Пишет туда пользователь контейнера
function stateDir(home) {
    const folder = path.join(home, 'proxy');
    fs.rmSync(folder, {recursive: true, force: true});
    fs.mkdirSync(folder, {recursive: true});
    fs.chmodSync(folder, 0o777);
    return folder;
}


const args = (folder) => ['-v', folder + ':' + STATE, '-e', 'STATE_FILE=' + STATE + '/spent.json'];


// Что случилось с контейнером, одной строкой; пусто - работает. Docker сам его не перезапускает: причина бы стёрлась
async function diagnose(quiet, name) {
    const raw = await quiet('inspect', '-f', '{{.State.Running}}|{{.State.OOMKilled}}|{{.State.ExitCode}}|{{.State.FinishedAt}}|{{.State.Error}}', name);
    if (!raw) return 'контейнер прокси удалён';

    const [running, oom, code, finished, error] = String(raw).trim().split('|');
    if (running === 'true') return '';
    const reason = (String(await quiet('logs', '--tail', '40', name) || '').match(/^(?:\w*Error|прокси упал)\b.*$/gm) || []).pop();
    return 'прокси остановлен' + (oom === 'true' ? ', не хватило памяти' : code === '137' ? ', убит снаружи' : '') + ', код ' + code + ', ' + finished.slice(0, 19) + ' UTC' +
        (error ? ', ' + error : '') + (reason ? ', ' + reason.slice(0, 200) : '');
}


// Прокси снова отвечает? Остановленный запускаем, удалённый уже не вернуть
async function ready(quiet, name) {
    for (let i = 0; i < WAIT; i++) {
        const state = String(await quiet('inspect', '-f', '{{.State.Running}}', name) || '').trim();
        if (!state) return false;
        if (state !== 'true') await quiet('start', name);
        else if (String(await quiet('exec', name, 'node', '-e', "require('net').connect(8080,'127.0.0.1').on('connect',()=>{console.log('ok');process.exit()}).on('error',()=>process.exit(1))") || '').trim() === 'ok') return true;
        await new Promise((done) => setTimeout(done, 1000));
    }
    return false;
}


// Пока идёт агент, поднимает упавший прокси: запросы к модели агент какое-то время повторяет сам
function watch({quiet, name, stopped, note}) {
    let busy = false,
        revives = 0;
    const timer = setInterval(async () => {
        if (busy || stopped() || revives >= REVIVES) return;
        busy = true;
        const reason = await diagnose(quiet, name);
        // Удалённый контейнер не поднять, а при остановке захода его убирает worker
        if (/остановлен/.test(reason) && !stopped()) {
            revives++;
            note(reason);
            await quiet('start', name);
        }
        busy = false;
    }, CHECK);
    return () => clearInterval(timer);
}


// Заход агента под присмотром; если связь всё же пропала, продолжает его сессию. launch(session, again) -> {session, error, ...}
async function recover({launch: begin, session, quiet, name, stopped, say}) {
    const notes = [],
        note = (reason) => {
            notes.push('Пропала связь: ' + reason + '.');
            say(notes[notes.length - 1]);
        },
        launch = async (...args) => {
            const end = watch({quiet, name, stopped, note});
            try {
                return await begin(...args);
            }
            finally {
                end();
            }
        };
    let result = await launch(session, false);
    for (let i = 0; i < RETRIES && isLost(result.error) && result.session && !stopped(); i++) {
        note(await diagnose(quiet, name) || 'прокси работает, агент его не видел');
        if (!await ready(quiet, name) || stopped()) break;
        result = await launch(result.session, true);
    }
    if (isLost(result.error) && !notes.length) note(await diagnose(quiet, name) || 'прокси работает, агент его не видел');
    return Object.assign(result, {notes});
}


module.exports = {args, stateDir, diagnose, recover, isLost};
