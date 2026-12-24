# Восстановление игры

Что нужно: этот репозиторий (или GitHub `gooddev-st/game-coiner`) и копия из `~/coiner-backups/<дата>/`, снятая `node tools/backup.js`. В архиве сервера лежат дамп базы, `/etc/game-coiner.env`, `/etc/caddy/Caddyfile` и замеры баланса. Всё, что изменилось после копии, потеряно.

Основной сервер игры - `a.good-dev.tech`, восстанавливать из `a.good-dev.tech.tar.gz`. Второй сервер - из своего архива теми же шагами.

## Сломалась только база

На сервере: дампы за 30 дней лежат в `/var/backups/coiner`, копия основной базы - на втором сервере в `/var/lib/coiner-backup/dumps`.

```bash
systemctl stop game-coiner
zcat <файл>.sql.gz | mariadb games
systemctl start game-coiner
```

## Новый сервер с нуля

Ubuntu 24.04, вход `root` по SSH-ключу. Ниже `NEW=root@<адрес нового сервера>`, команды с `$NEW` - из корня репозитория.

### 1. Распаковать копию

```bash
mkdir -m 700 /tmp/coiner-restore && tar -xzf ~/coiner-backups/<дата>/a.good-dev.tech.tar.gz -C /tmp/coiner-restore
```

### 2. Пакеты

На сервере: MariaDB и git - `apt install mariadb-server git`; Node.js версии из `.nvmrc` (бинарник должен быть `/usr/bin/node`, пакеты NodeSource); Caddy из официального репозитория Caddy.

### 3. Пользователь, папки, настройки

```bash
ssh $NEW 'useradd --system --shell /usr/sbin/nologin game; mkdir -p /opt/game-coiner /var/lib/game-coiner; git init --bare -b master /opt/game-coiner.git'
scp deploy/post-receive $NEW:/opt/game-coiner.git/hooks/post-receive
scp deploy/game-coiner.service deploy/backup/coiner-backup.service deploy/backup/coiner-backup.timer $NEW:/etc/systemd/system/
scp deploy/backup/coiner-backup.sh $NEW:/usr/local/sbin/coiner-backup
scp deploy/mariadb-small.cnf $NEW:/etc/mysql/mariadb.conf.d/60-game-coiner.cnf
scp /tmp/coiner-restore/etc/game-coiner.env $NEW:/etc/game-coiner.env
scp /tmp/coiner-restore/etc/caddy/Caddyfile $NEW:/etc/caddy/Caddyfile
scp /tmp/coiner-restore/var/lib/game-coiner/* $NEW:/var/lib/game-coiner/
ssh $NEW 'chmod 755 /opt/game-coiner.git/hooks/post-receive; chmod 700 /usr/local/sbin/coiner-backup; chmod 640 /etc/game-coiner.env; chown -R game:game /var/lib/game-coiner; systemctl restart mariadb; systemctl daemon-reload'
```

`mariadb-small.cnf` рассчитан на сервер с 1 ГБ памяти, на большем его можно не ставить.

### 4. База

Пароль - `MYSQL_PASSWORD` из `game-coiner.env`. На сервере, в `mariadb`:

```sql
CREATE DATABASE games CHARACTER SET utf8mb4;
CREATE USER 'games'@'127.0.0.1' IDENTIFIED BY '<пароль>';
GRANT ALL PRIVILEGES ON games.* TO 'games'@'127.0.0.1';
```

```bash
zcat /tmp/coiner-restore/var/backups/coiner/games-*.sql.gz | ssh $NEW 'mariadb --default-character-set=utf8mb4 games'
```

Миграции из `deploy/migrations/`, вышедшие после даты копии, применить по порядку.

### 5. Код и запуск

```bash
git remote set-url prod $NEW:/opt/game-coiner.git
git push prod master
ssh $NEW 'systemctl enable game-coiner; systemctl enable --now coiner-backup.timer; systemctl reload caddy'
```

Push выкладывает код, ставит зависимости и запускает сервер.

### 6. Домен и проверка

- Направить DNS `game.good-dev.tech` на новый адрес; сертификат Caddy получит сам.
- `journalctl -u game-coiner -n 50` - без ошибок; войти в игру своим логином; открыть `/tracker.html`.
- Заменить адрес в `tools/tracker.js`, `tools/backup.js` и remote `prod` на всех машинах.
- Вторую копию дампов на другой сервер настроить по `readme.MD`, раздел «Резервные копии базы».
- Удалить `/tmp/coiner-restore`.
