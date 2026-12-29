/**
 * Перенос файлов агента в ветку. Файлам агента не доверяем: они попадают в git только как объекты,
 * без рабочей копии, хуков и фильтров. Имена из SKIP агенту не отдаём и обратно не берём. Символические ссылки и всё, кроме обычных файлов, пропускаем
 */
const {execFileSync} = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const SKIP = new Set(['node_modules', '.git', '.env', '.idea', '.gigacode', '.balance', '.vapid.json', '.coiner-machine', 'CLAUDE.local.md', '.DS_Store']),
    FILE_MAX = 20 * 1024 * 1024,
    TOTAL_MAX = 60 * 1024 * 1024,
    COUNT_MAX = 20000,
    // Сработают не в игре, а при запуске или открытии проекта на машине
    RISKY = /^(\.[^/]+|tools|deploy|nginx)(\/|$)|(^|\/)(AGENTS\.md|CLAUDE[^/]*\.md|Makefile|Dockerfile[^/]*|docker-compose[^/]*|package(-lock)?\.json|webpack\.config\.js|opencode\.jsonc?|\.[^/]+|[^/]+\.sh)$/i;


module.exports = {git, commit, RISKY};


function git(repo, args, options) {
    return execFileSync('git', ['-c', 'core.hooksPath=/dev/null', '--git-dir=' + repo, ...args],
        Object.assign({maxBuffer: 256 * 1024 * 1024, stdio: ['pipe', 'pipe', 'pipe']}, options));
}


function walk(root) {
    const files = new Map(),
        skipped = [];
    let count = 0;

    (function visit(folder) {
        for (const entry of fs.readdirSync(path.join(root, folder), {withFileTypes: true})) {
            const name = folder ? folder + '/' + entry.name : entry.name;

            if (SKIP.has(entry.name) || entry.name.toLowerCase() === '.git') continue;
            if (++count > COUNT_MAX) throw new Error('агент создал слишком много файлов');
            if (entry.isDirectory()) visit(name);
            else if (!entry.isFile()) skipped.push(name);
            else {
                const stat = fs.lstatSync(path.join(root, name));
                if (stat.size > FILE_MAX) skipped.push(name);
                else files.set(name, stat.mode & 0o100 ? '100755' : '100644');
            }
        }
    }(''));

    return {files, skipped};
}


// generated - собираемые файлы: если изменились только они, правки нет
function commit({repo, work, parent, branch, message, generated = []}) {
    const base = new Map(git(repo, ['ls-tree', '-r', '-z', parent]).toString().split('\0').filter(Boolean).map((line) => {
            const [info, name] = [line.slice(0, line.indexOf('\t')), line.slice(line.indexOf('\t') + 1)],
                [mode, , sha] = info.split(' ');
            return [name, {mode, sha}];
        })),
        {files, skipped} = walk(work),
        changes = [];
    let index = '',
        total = 0;

    files.forEach((mode, name) => {
        const data = fs.readFileSync(path.join(work, name)),
            sha = crypto.createHash('sha1').update('blob ' + data.length + '\0').update(data).digest('hex'),
            old = base.get(name);
        if (old && old.sha === sha && old.mode === mode) return;

        total += data.length;
        if (total > TOTAL_MAX) throw new Error('изменений больше ' + TOTAL_MAX / 1024 / 1024 + ' МБ');
        git(repo, ['hash-object', '-w', '--stdin'], {input: data});
        index += mode + ' ' + sha + '\t' + name + '\0';
        changes.push((old ? '~ ' : '+ ') + name);
    });
    base.forEach((old, name) => {
        if (files.has(name) || skipped.includes(name) || name.split('/').some((part) => SKIP.has(part))) return;
        index += '0 ' + '0'.repeat(40) + '\t' + name + '\0';
        changes.push('- ' + name);
    });

    if (changes.every((line) => generated.includes(line.slice(2)))) changes.length = 0;

    if (changes.length) {
        const env = Object.assign({}, process.env, {GIT_INDEX_FILE: path.join(repo, 'worker-index'),
            GIT_AUTHOR_NAME: 'Coiner worker', GIT_AUTHOR_EMAIL: 'worker@localhost',
            GIT_COMMITTER_NAME: 'Coiner worker', GIT_COMMITTER_EMAIL: 'worker@localhost'});

        git(repo, ['read-tree', parent], {env});
        git(repo, ['update-index', '-z', '--index-info'], {env, input: index});
        const tree = git(repo, ['write-tree'], {env}).toString().trim(),
            created = git(repo, ['commit-tree', tree, '-p', parent], {env, input: message}).toString().trim();
        git(repo, ['update-ref', 'refs/heads/' + branch, created]);
    }

    return {changes, skipped, risky: changes.filter((line) => RISKY.test(line.slice(2)))};
}
