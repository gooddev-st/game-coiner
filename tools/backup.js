#!/usr/bin/env node
/**
 * Копия всего нужного для восстановления с обоих серверов в ~/coiner-backups (вне репозитория).
 *   node tools/backup.js         - снять копию
 *   node tools/backup.js status  - когда снималась последняя
 * Внутри хеши паролей и ключи: никому не передавать. Восстановление - deploy/RESTORE.md
 */
const {execFileSync} = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const SERVERS = {'a.good-dev.tech': 'root@a.good-dev.tech', '185.244.43.162': 'root@185.244.43.162'},
    DIR = process.env.COINER_BACKUP_DIR || path.join(os.homedir(), 'coiner-backups'),
    KEEP = 10,
    STALE_DAYS = 3,
    NAME = /^\d{8}-\d{6}$/;

// Свежий дамп и то, чего нет в репозитории: настройки, веб-сервер, замеры баланса
const REMOTE = 'set -e; systemctl start coiner-backup.service; cd /; ' +
    'tar -czf - "$(ls -t var/backups/coiner/games-*.sql.gz | head -n 1)" etc/game-coiner.env etc/caddy/Caddyfile var/lib/game-coiner ' +
    '$(ls etc/default/coiner-backup 2>/dev/null)';

// Только полные копии: с обоих серверов
const copies = () => fs.existsSync(DIR) ? fs.readdirSync(DIR).filter((name) => NAME.test(name)).sort() : [];

/**
 * Напоминание, если копии нет или она старая; иначе пусто
 */
function reminder() {
    const last = copies().pop(),
        days = last && Math.floor((Date.now() - fs.statSync(path.join(DIR, last)).mtimeMs) / (24 * 3600 * 1000));

    if (last && days < STALE_DAYS) return '';

    return (last ? 'Локальной копии для восстановления уже ' + days + ' дн.' : 'На этой машине нет копии для восстановления.') +
        ' Предложить владельцу: node tools/backup.js';
}

function pull() {
    process.umask(0o077);

    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15),
        partial = path.join(DIR, stamp + '.partial'),
        failed = [];

    fs.mkdirSync(partial, {recursive: true});

    Object.entries(SERVERS).forEach(([name, host]) => {
        try {
            const file = path.join(partial, name + '.tar.gz');
            fs.writeFileSync(file, execFileSync('ssh', ['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=20', host, REMOTE],
                {maxBuffer: 512 * 1024 * 1024}));

            const list = execFileSync('tar', ['-tzf', file], {encoding: 'utf8'});
            if (!/sql\.gz$/m.test(list) || !/game-coiner\.env$/m.test(list)) throw new Error('в архиве нет дампа или настроек');
            console.log(name + ': ' + Math.ceil(fs.statSync(file).size / 1024) + ' КБ');
        }
        catch (e) {
            failed.push(name);
            console.error(name + ': не получилось - ' + e.message.split('\n')[0]);
        }
    });

    if (failed.length) {
        console.error('Копия неполная, лежит в ' + partial);
        process.exit(1);
    }

    fs.renameSync(partial, path.join(DIR, stamp));
    copies().slice(0, -KEEP).forEach((name) => fs.rmSync(path.join(DIR, name), {recursive: true}));
    console.log('Сохранено: ' + path.join(DIR, stamp));
}

module.exports = {reminder};

if (require.main === module) {
    if (process.argv[2] === 'status') console.log(reminder() || 'Последняя копия: ' + path.join(DIR, copies().pop()));
    else pull();
}
