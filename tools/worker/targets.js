/**
 * Куда выкладывать: origin и игровые серверы. У локальной игры - песочница из копий, прод из неё недоступен
 */
const {execFileSync} = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {git} = require('./changes.js');

module.exports = {production, sandbox};

const run = (command, args, options) => {
    try {
        return execFileSync(command, args, Object.assign({stdio: ['pipe', 'pipe', 'pipe'], timeout: 180000, maxBuffer: 64 * 1024 * 1024}, options)).toString().trim();
    }
    catch (e) {
        throw new Error((command === 'ssh' ? 'сервер' : 'git') + ': ' + String(e.stderr || e.message).trim().slice(-400));
    }
};

// Недоступный сервер не должен держать деплой минутами
const SSH = ['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=10', '-o', 'ServerAliveInterval=10', '-o', 'ServerAliveCountMax=3'],
    GIT_ENV = {env: Object.assign({}, process.env, {GIT_SSH_COMMAND: 'ssh ' + SSH.join(' ')})},
    // Сбой такого сервера не отменяет деплой
    OPTIONAL = ['prod2'];

// Необязательные серверы, на которые с этой машины не выкладываем: имена remote через пробел
function disabled() {
    try {
        return fs.readFileSync(path.join(os.homedir(), '.config/coiner-worker/skip-servers'), 'utf8').split(/\s+/).filter((name) => OPTIONAL.includes(name));
    }
    catch (e) {
        return [];
    }
}

const push = (repo, url, sha, extra) => run('git', [...(extra || []), '-c', 'core.hooksPath=/dev/null', '--git-dir=' + repo, 'push', '-q', url, sha + ':refs/heads/master'], GIT_ENV);


function production(repo, source) {
    const url = (name) => run('git', ['-C', source, 'remote', 'get-url', name]),
        origin = url('origin'),
        // Аккаунт GitHub подставляем на одну команду, как в readme
        login = ['-c', 'credential.helper=', '-c', 'credential.helper=!f() { echo username=gooddev-st; echo "password=$(gh auth token -u gooddev-st)"; }; f'];

    const skip = disabled();

    return {
        note: '',
        skipped: skip.map((name) => '⚠️ ' + name + ' пропущен: деплой на него с этой машины отключён'),
        origin: {
            fetch: () => run('git', ['-c', 'core.hooksPath=/dev/null', '--git-dir=' + repo, 'fetch', '-q', origin, '+refs/heads/master:refs/heads/master']),
            push: (sha) => push(repo, origin, sha, login),
        },
        servers: ['prod', 'prod2'].filter((name) => !skip.includes(name)).map((name) => {
            const address = url(name),
                host = address.split(':')[0],
                ssh = (command, input) => run('ssh', [...SSH, host, command], {input: input || ''});

            return {
                name: host.split('@').pop(),
                optional: OPTIONAL.includes(name),
                version: () => run('git', ['ls-remote', address, 'refs/heads/master'], GIT_ENV).split(/\s/)[0],
                backup: () => ssh('systemctl start coiner-backup'),
                sql: (data) => ssh('mariadb games', data),
                push: (sha) => push(repo, address, sha),
                healthy: async (sha) => {
                    // Дважды с паузой: сервер, который падает вскоре после старта, systemd перезапускает
                    for (const pause of [3000, 6000]) {
                        await new Promise((done) => setTimeout(done, pause));
                        // Второй сервер иногда стартует дольше 40 секунд
                        ssh('test "$(git --git-dir=/opt/game-coiner.git rev-parse master)" = ' + sha + ' || { echo "на сервере другая версия" >&2; exit 1; }; ' +
                            'end=$(($(date +%s) + 120)); until systemctl is-active -q game-coiner && ' +
                            'curl -sf -m 5 -o /dev/null http://127.0.0.1:3000/socket.io/socket.io.js; do ' +
                            '[ $(date +%s) -lt $end ] || { echo "игра не отвечает" >&2; exit 1; }; sleep 2; done; ' +
                            // Хук мог упасть до выкладки файлов или перезапуска, а прежний процесс ещё отвечает
                            'git --git-dir=/opt/game-coiner.git --work-tree=/opt/game-coiner diff --quiet master || { echo "файлы на сервере не совпадают с git" >&2; exit 1; }; ' +
                            // Хук отмечает выкладку, дошедшую до конца; без перезапуска он обходится, если сервер не менялся
                            'mark=/opt/game-coiner.git/coiner-deployed; if [ -f $mark ]; then ' +
                            '[ "$(cat $mark)" = ' + sha + ' ] || { echo "выкладка не дошла до конца" >&2; exit 1; }; else ' +
                            'pushed=$(stat -c %Y /opt/game-coiner.git/refs/heads/master 2>/dev/null || echo 0); ' +
                            'started=$(date -d "$(systemctl show -p ActiveEnterTimestamp --value game-coiner)" +%s); ' +
                            '[ "$started" -ge "$pushed" ] || { echo "игра не перезапустилась после выкладки" >&2; exit 1; }; fi');
                    }
                },
            };
        }),
    };
}


function sandbox(repo, source, folder) {
    const place = (name) => path.join(folder, name + '.git');

    if (!fs.existsSync(folder)) {
        const origin = run('git', ['-C', source, 'remote', 'get-url', 'origin']);
        fs.mkdirSync(folder, {recursive: true});
        run('git', ['--git-dir=' + repo, 'fetch', '-q', origin, '+refs/heads/master:refs/heads/master']);
        ['origin', 'server-1', 'server-2'].forEach((name) => {
            run('git', ['init', '-q', '--bare', place(name)]);
            push(repo, place(name), 'refs/heads/master');
        });
    }

    return {
        note: 'Это песочница локальной игры: на прод ничего не ушло.',
        origin: {
            fetch: () => run('git', ['--git-dir=' + repo, 'fetch', '-q', place('origin'), '+refs/heads/master:refs/heads/master']),
            push: (sha) => push(repo, place('origin'), sha),
        },
        servers: ['server-1', 'server-2'].map((name) => ({
            name,
            optional: name === 'server-2',
            version: () => git(place(name), ['rev-parse', 'refs/heads/master']).toString().trim(),
            backup: () => {},
            sql: (data) => fs.appendFileSync(path.join(folder, name + '.sql'), data),
            push: (sha) => push(repo, place(name), sha),
            healthy: async () => {
                // Файл fail-<имя> изображает сервер, который не поднялся один раз
                const broken = path.join(folder, 'fail-' + name);
                if (!fs.existsSync(broken)) return;
                fs.unlinkSync(broken);
                throw new Error('игра не отвечает');
            },
        })),
    };
}
