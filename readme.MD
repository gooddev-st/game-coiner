# Игра в монеты

Браузерная мультиплеерная 2D-игра. Сервер на Node.js (socket.io) держит всю игровую логику, клиент собирается webpack в `static/js/client.js`, данные игроков хранятся в MariaDB.

| Каталог | Что внутри |
|---|---|
| `serversrc/` | игровой сервер |
| `clientsrc/` | исходники клиента |
| `static/` | HTML, собранный клиент, спрайты, звуки, карты |
| `nginx/` | шаблон конфига nginx для `static-web` |
| `local/init.sql` | схема БД |
| `deploy/` | конфиги и хук деплоя для запуска на VPS без Docker |
| `tools/` | генераторы и утилиты: лабиринт (`generate-maze.js`), пещеры (`generate-dungeon.js`, `validate-dungeon.js`, `decorate-dungeon.js`, страница просмотра `dungeon-preview/`), арены хранителей (`generate-arenas.js`), подложки миникарты, спрайты |

## Трекер задач

Кнопка 🐞 в игре. Владелец видит список задач и прикладывает картинки; остальные только пишут. Настройки в `/etc/game-coiner.env`:

- `TRACKER_OWNER_IDS` - id учёток владельцев через запятую (`SELECT id FROM user WHERE login='...'`). Id на каждом сервере свой;
- `TRACKER=off` - отключить.

Локально: `TRACKER_OWNER_IDS=1 docker compose -f docker-compose.local.yml up -d game-server`.

Задачи с прода: `node tools/tracker.js list`, `show <id>`, `status <id> check "что сделано"` (`--local` - из локальной базы).

Разбирать задачи удобнее на странице `/tracker.html` (вход по логину владельца): приоритет и порядок, пакеты, дубли, комментарии, картинки, срок «Не раньше». Проверенное закрывают «✓ Принять» (можно несколько сразу), «✗ Вернуть» отправляет замечание исполнителю.

### Исполнители задач (DeepSeek)

`tools/worker` подключается к серверу и ждёт кнопки «В очередь» или «Запустить сейчас» в задаче на `/tracker.html`. Задачи в очереди идут общими для всех машин: сначала по приоритету, затем по ручному порядку (стрелки в плашке очереди); освободившаяся машина сама берёт следующую. Для конкретной машины можно сразу запустить задачу из окна. Агент (opencode) работает в контейнере над копией проекта: без git, ключей, домашнего каталога и интернета, кроме npm и DeepSeek через прокси. Ответить ему или вернуть на доработку - кнопка «Исполнителю». Итог - локальная ветка `task/bot-<номер>`.

«Деплой» показывает изменения и спрашивает PIN машины. После верного PIN деплой на этой машине разблокирован, пока не пройдёт 30 минут без деплоев: токен разблокировки хранится в браузере, общий для вкладок и переживает их закрытие, сам PIN не запоминается. Кнопка «Запереть» и выход из трекера снова включают запрос PIN. Откат всегда спрашивает PIN заново. Деплои идут по очереди: если одна машина уже выкладывает, следующая задача встаёт в очередь деплоев (видна в плашке очереди, можно отменить) и стартует сама после окончания текущей; одновременно идёт только один деплой. PIN (или разблокировка) проверяется сразу при постановке в очередь, а конкретный запуск запоминает разрешение и стартует без повторного запроса. Дальше worker сам переносит правку на свежий `master`, собирает клиент и ставит номера версий, в контейнере запускает сервер и входит в игру, вливает в `master`, применяет миграции (сначала резервная копия) и выкладывает на `prod` и `prod2`. Сначала обновляется `prod`: если игра на нём не поднялась, возвращается прежний код. Затем `prod2`: его сбой деплой не отменяет, в отчёте будет предупреждение, а пропущенные миграции и код он получит при следующем деплое. Не выкладывать на него с этой машины: `echo prod2 > ~/.config/coiner-worker/skip-servers` (вернуть - удалить файл; нужен перезапуск worker'а). После выкладки worker проверяет на сервере версию, файлы, перезапуск и ответ игры. Если правка уже в `master`, он только проверяет `prod` и, если тот отстал, обновляет его. Миграции не откатываются. При конфликте с `master` правку совмещает агент. «Откатить» убирает выложенную правку, она остаётся в ветке.

Во время работы агент может собрать клиент и проверить его в браузере через помощника на машине-воркере (вне контейнера): в контейнер монтируется канал `dev` (`/dev-bridge`), а в хосте запускается `tools/worker/hostdev.js`. Обычно агент зовёт короткий хелпер `node tools/dev.js check server|client|all` (сам применяет миграции, поднимает сервер и запускает сборку с браузерным smoke через `host.js smoke`); для нестандартных действий остаются `node tools/host.js build` (сборка в `/work/static/js` доверенными `package.json`/`webpack.config.js` из копии воркера, из `clientsrc` агента берутся только `.js`) и `node tools/host.js browser start|wait|login|shot|tap|eval|errors|stop` (headless Chrome хоста; сервер агент держит в контейнере на порту 3000, помощник сам отдаёт статику и направляет браузер на проброшенный порт). После задачи worker проверяет ветку через `git merge-tree` и заранее пишет в отчёт, если она конфликтует с `master`. Снимки сохраняются в `/tmp`. `browser report "подпись"` прикладывает снимок к отчёту в трекере: до 3 на заход, JPEG до 400 КБ, у задачи остаются снимки последнего захода с ними. Всего под них 20 МБ (таблица `tracker_report_shot`), при нехватке удаляются сначала у закрытых задач, затем самые старые; у закрытых - через 7 дней. Нужны Node.js 26 (версия из `.nvmrc`; воркер предупреждает при старте, если его Node старше, и эту же причину отдаёт агенту при сборке/браузере) и Chrome/chromium на машине-воркере (путь можно задать `COINER_CHROME`).

У локальной игры «Деплой» работает с песочницей в `~/.local/share/coiner-worker/localhost-3000/sandbox`, прод из неё недоступен; начать песочницу заново - удалить этот каталог. Посмотреть ветку рядом с обычной игрой: `./preview.sh <номер>` (порт 8091, копия локальной базы), закрыть - `./preview.sh stop`.

```bash
./worker.sh                 # подключить машину к проду; Ctrl+C - остановить
./worker.sh local <логин>   # к локальной игре, логин нужен только в первый раз
./worker.sh --memory=4      # лимит памяти агента в ГБ, обычно 2; не запустится, если в Docker столько не свободно
./worker.sh --budget=0.5    # сколько долларов можно потратить за один заход, обычно 0.3
./worker.sh pin             # задать PIN для «Деплой» и «Откатить»
./worker.sh autostart       # подключаться к проду при входе (Mac - launchd, Linux - systemd --user); выключить - autostart off
```

Нужны Docker, Node.js 26 (версия из `.nvmrc`; воркер предупреждает при старте, если Node старше; обновляется вручную), Chrome/chromium на машине-воркере (для проверки клиента агентом) и ключ DeepSeek в `~/.config/coiner-worker/deepseek.key` (права 600). При первом запуске на проде worker напечатает строку машины: её добавить в `TRACKER_WORKERS` в `/etc/game-coiner.env` и перезапустить сервер. Отозвать машину - убрать её строку. Если воркер прервался, запустить его снова: он продолжит начатое. Машина не вернётся - в трекере «Стоп» и запуск на другой машине с нуля, а для деплоя «Снять зависший деплой». Чтобы трекер показывал версии других игровых серверов, там же указать их адреса через запятую: `TRACKER_PEERS=https://g.good-dev.tech`. Запускать из `master`, а не из ветки агента. При обычном запуске `./worker.sh` сам подтягивает свежий `origin/master`, если открыт `master` и рабочая копия чистая; если ветка другая, есть незакоммиченные правки или нет связи с `origin`, он предупреждает и запускает код как есть.

Параметры `node tools/worker/worker.js`: `--model=deepseek/deepseek-v4-pro` (без картинок; по умолчанию `deepseek/deepseek-flash`), `--minutes=60` и `--requests=300` - пределы одного захода. Файлы задач - в `~/.local/share/coiner-worker`, после закрытия задачи удаляются.

Расход токенов ограничивает `tools/worker/agent/opencode.json`: переписка сжимается примерно со 128 тыс. токенов (`limit.context` минус `limit.output`), вывод команд обрезается до 16 КБ, уровень рассуждений - `low`. Правила агента - `tools/worker/agent/rules.md`. Изменения действуют после перезапуска worker'а.

Деньги считает прокси (`tools/worker/proxy/proxy.js`) по ценам из него же, с двойной ценой в пиковые часы DeepSeek (пн-пт, 01:00-04:00 и 06:00-10:00 UTC; китайские праздники не учтены). Заход останавливается, когда потрачен `--budget` или два больших запроса подряд прошли мимо кэша; новый запуск продолжает с того же места. Последний запрос может немного превысить лимит. Баланс, тариф и расход показаны вверху `/tracker.html`. Там же «Не брать задачи в пик»: из очереди в пиковые часы выдаются только срочные, остальные начнутся после пика.

## Резервные копии базы

Раз в сутки (около 02:30 UTC) таймер `coiner-backup.timer` складывает дамп в `/var/backups/coiner` и хранит 30 дней. Файлы лежат в `deploy/backup/`: скрипт - в `/usr/local/sbin/coiner-backup`, юниты - в `/etc/systemd/system/`.

Вторая копия: если в `/etc/default/coiner-backup` задан `COPY_TO=coiner-backup@<адрес>`, дамп уходит по SSH (ключ `/root/.ssh/coiner-backup`). На принимающем сервере пользователь `coiner-backup` может только принять дамп: в его `authorized_keys` - `restrict,command="/usr/local/sbin/coiner-backup-receive"`.

- Сделать копию сейчас: `systemctl start coiner-backup`; ошибки - `journalctl -u coiner-backup`.
- Копия на свою машину (дамп, настройки и ключи с обоих серверов): `node tools/backup.js`, складывается в `~/coiner-backups`. Что делать при потере сервера - `deploy/RESTORE.md`.
- Восстановить: `systemctl stop game-coiner && zcat <файл>.sql.gz | mariadb games && systemctl start game-coiner`.

## Карты пещер (этап 11)

Пещеры берутся из пула готовых карт в `static/maps/dungeons/` (`d<глубина>-<номер>.json`, глубины 1–3). Генератор и валидатор запускаются в Node (локально node нет — можно через Docker):

```bash
# пул: по 5 карт на глубину, неудачные зерна пропускаются
docker run --rm -v "$PWD":/w -w /w node:26-alpine node tools/generate-dungeon.js --pool --per-depth 5
# одна карта с текстовым превью: --depth 1..3 --seed N --ascii [--out файл]
# проверка готовых карт, включая игровой поиск пути от входа до всех меток
docker run --rm -v "$PWD":/w -w /w node:26-alpine node tools/validate-dungeon.js --deep static/maps/dungeons/*.json
```

Декор слоя `decor` (камешки, грибы, валуны у стен) расставляет `node tools/decorate-dungeon.js static/maps/dungeons/d1-01.json --seed 1`; метки он не закрывает.

Страница просмотра карт — подбор тайлов без игры: `node tools/dungeon-preview/serve.js`, затем http://localhost:8766. Нужен только Node; карты и атлас `terrain_atlas.png` берутся из `static/`. В странице выбираются группы тайлов из атласа (скала, пол, узкие стены), в атласе справа видны номера тайлов, клик по тайлу вписывает номер в поле. Группа — блок 3×3 из соседних тайлов атласа (край, угол, центр) плюс внутренние углы и обрыв; подробности — в `tools/dungeon-preview/index.html`. В генератор выбранные группы пока не встроены.

Валидатор проверяет: метки на полу, проходы не уже 3 тайлов, весь пол достижим от входа, выход достижим, каждые ворота нельзя обойти, длина пути не короче минимума для глубины. После правок генератора пул нужно пересоздать и закоммитить.

## Локальный запуск

Нужны Docker с Docker Compose v2 и Node.js 26 (только для сборки клиента, версия указана в `.nvmrc`).

1. Поднять контейнеры:
   ```bash
   docker compose -f docker-compose.local.yml up -d
   ```
   При первом старте MariaDB создаст таблицы из `local/init.sql`, сервер сам установит зависимости.

2. Открыть игру: http://localhost:8090/game.html  
   Логин и пароль любые: если пользователя нет, сервер его создаст.

| Сервис | Адрес |
|---|---|
| Клиент (nginx) | http://localhost:8090 |
| Игровой сервер (socket.io) | localhost:3000 |
| MariaDB | localhost:3336, пользователь `games` / пароль `games`, база `games` |

### Адрес игрового сервера

Клиент берёт адрес сервера из `/config.js`, который nginx формирует из переменной `GAME_SERVER_URL` контейнера `static-web`. По умолчанию локально это `http://localhost:3000`, на проде — `http://${SERVER_HOST}`. Переопределить можно в `.env` или при запуске, после чего пересоздать `static-web`:

```bash
GAME_SERVER_URL=http://192.168.1.10:3000 docker compose -f docker-compose.local.yml up -d static-web
```

### Сборка клиента

Собранные `static/js/*.js` лежат в репозитории, пересобирать нужно только после правок в `clientsrc/`.

Для коммита и деплоя — только production-сборка (сжатая, без карт исходников, `client.js` около 200 КБ):

```bash
./build-client.sh   # npm run build в clientsrc/; без Node.js собирает в контейнере node из .nvmrc
```

Заодно `build-client.sh` обновляет `static/sound/files.json` — список звуковых файлов для редактора тем на `sound-test.html`. Новый звук: положить файл в `static/sound/`, запустить сборку.

Для отладки — сборка с картами исходников и отслеживанием изменений. Её результат (около 2 МБ) не коммитить, перед коммитом запустить `./build-client.sh`:

```bash
cd clientsrc
npm ci
npm run watch                 # или npx webpack - одна отладочная сборка без отслеживания
```

### Полезные команды

```bash
# логи сервера
docker compose -f docker-compose.local.yml logs -f game-server

# перезапуск сервера после правок в serversrc/ (nodemon локально не используется)
docker compose -f docker-compose.local.yml restart game-server

# остановить
docker compose -f docker-compose.local.yml down

# остановить и удалить БД
docker compose -f docker-compose.local.yml down -v
```

## Ресурсы рядом с проектом

В `../` (папка `coiner`) лежат исходники графики и звуков, которые можно брать в игру. Большей частью это паки с OpenGameArt: LPC, Kenney и другие. Лицензию проверять по каждому файлу (LPC — CC-BY-SA/GPL), авторов дописывать в `static/i/lpc/CREDITS-mobs.txt` или в соседний CREDITS.

- `../sprites` — около 2800 файлов:
  - `npcs`, `avatars` — LPC-листы 832×1344, готовые NPC (`whitebeard`, `elfwhite`, `ork`…) и части одежды в zip;
  - `icons` — иконки умений (лучи, метели, атаки);
  - `FX`, `Effects`, `2d-special-effects`, `smoke`, `particles1` — взрывы, ауры, руны, телепорты;
  - `animals` — звери и птицы;
  - `tree`, `trees`, `tiles`, `formaps` — деревья, камни, тайлы;
  - `bags` — кнопки интерфейса.
- `../resourses`:
  - `i`, `maps` — исходники карт (tmx, json) и деревья для них;
  - `templates/population.json` — шаблон населения;
  - картинки домов и замков.
- `../map` — тайлсеты и черновики карт Tiled.
- `../sounds` — около 440 файлов:
  - `RPG Sound Pack` (battle, interface, inventory, NPC, world), `soundpack`, `OGG` (Kenney: книги, ремни, двери), `hit(s)`, `shots`;
  - заклинания и лечение (zip);
  - `music` — фоновые петли.
- `../lpc-generator` — генератор LPC-спрайтов. Классы героев собраны из него через `tools/sprites`.

## Прод

На проде используется `docker-compose.yml` (`run.sh`, `stop.sh`, `build.sh`, логи — `make logs`). Он рассчитан на внешнюю сеть `nginxproxy_network` с nginx-proxy, хосты и доступы к БД берутся из `.env`.

## VPS без Docker

Рассчитано на VPS с 1 ГБ ОЗУ и Debian 12 или Ubuntu 24.04. Сервер занимает около 100 МБ, MariaDB с профилем из `deploy/` — около 70 МБ. Игровой сервер слушает `127.0.0.1:3000`, наружу открыт только веб-сервер (nginx или Caddy): он отдаёт `static/` и проксирует `/socket.io/` на игровой сервер. Клиент подключается к тому же домену (`static/config.js`).

A-запись домена `game.good-dev.tech` должна указывать на VPS. Игра открывается по этому домену, а SSH-доступ к серверу (деплой, логи, миграции) — по хосту `a.good-dev.tech`.

Код лежит в bare-репозитории `/opt/game-coiner.git`, рабочая копия — `/opt/game-coiner`. Деплой — `git push` в этот репозиторий, см. [Деплой](#деплой).

1. Swap, чтобы установка пакетов не упиралась в память:
   ```bash
   fallocate -l 1G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
   echo '/swapfile none swap sw 0 0' >> /etc/fstab
   ```

2. Пакеты и Node.js 26:
   ```bash
   apt update && apt install -y git mariadb-server
   curl -fsSL https://deb.nodesource.com/setup_26.x | bash - && apt install -y nodejs
   ```

3. Код и хук деплоя. Клиент на VPS не собирается: `static/js/client.js` лежит в репозитории.
   ```bash
   useradd --system --home /opt/game-coiner --shell /usr/sbin/nologin game
   git clone --bare https://github.com/gooddev-st/game-coiner.git /opt/game-coiner.git
   mkdir /opt/game-coiner && git --git-dir=/opt/game-coiner.git --work-tree=/opt/game-coiner checkout -f master
   install -m 755 /opt/game-coiner/deploy/post-receive /opt/game-coiner.git/hooks/
   cd /opt/game-coiner/serversrc && npm ci --omit=dev
   ```

4. MariaDB:
   ```bash
   cp /opt/game-coiner/deploy/mariadb-small.cnf /etc/mysql/mariadb.conf.d/60-game-coiner.cnf
   systemctl restart mariadb
   mariadb -e "CREATE DATABASE games; CREATE USER 'games'@'127.0.0.1' IDENTIFIED BY 'пароль'; GRANT ALL ON games.* TO 'games'@'127.0.0.1';"
   mariadb games < /opt/game-coiner/local/init.sql
   ```
   Пользователь создаётся для `127.0.0.1`, а не `localhost`: из-за `skip-name-resolve` TCP-подключение не совпадёт с `localhost`.

5. Сервис:
   ```bash
   cp /opt/game-coiner/deploy/game-coiner.env.example /etc/game-coiner.env   # вписать пароль БД
   chmod 640 /etc/game-coiner.env && chgrp game /etc/game-coiner.env
   cp /opt/game-coiner/deploy/game-coiner.service /etc/systemd/system/
   systemctl daemon-reload && systemctl enable --now game-coiner
   ```

6. HTTPS — один из вариантов.

   **Caddy.** Подходит, если Caddy уже занимает 80/443 (например, с NaiveProxy) или nginx не нужен. Сертификат Caddy получает и продлевает сам. Дописать блок сайта в конец `/etc/caddy/Caddyfile` и перечитать конфиг:
   ```bash
   cp /etc/caddy/Caddyfile /etc/caddy/Caddyfile.bak
   (echo; cat /opt/game-coiner/deploy/Caddyfile.game-coiner) >> /etc/caddy/Caddyfile
   caddy validate --config /etc/caddy/Caddyfile && systemctl reload caddy
   ```
   Сайт с конкретным доменом приоритетнее catch-all блоков вроде `:443`, поэтому остальные сайты Caddy не затрагиваются. Email для Let's Encrypt можно указать директивой `tls email@example.com` в блоке сайта.

   **nginx.** Сертификат получаем, пока работает стандартный сайт nginx, затем включаем свой конфиг:
   ```bash
   apt install -y nginx certbot python3-certbot-nginx
   certbot certonly --nginx -d game.good-dev.tech
   cp /opt/game-coiner/deploy/nginx-game-coiner.conf /etc/nginx/sites-available/game-coiner
   ln -s /etc/nginx/sites-available/game-coiner /etc/nginx/sites-enabled/ && rm /etc/nginx/sites-enabled/default
   nginx -t && systemctl reload nginx
   ```
   Продление делает `certbot.timer`, ничего настраивать не нужно.

7. Файрвол (если используется `ufw`):
   ```bash
   ufw allow OpenSSH && ufw allow 80/tcp && ufw allow 443/tcp && ufw enable
   ```

Игра: https://game.good-dev.tech/game.html

### Деплой

Один раз добавить VPS как remote (нужен SSH-доступ по ключу):

```bash
git remote add prod root@a.good-dev.tech:/opt/game-coiner.git
```

Код на GitHub пушится от аккаунта `gooddev-st` (`origin`). Если в `gh` активен другой аккаунт, не переключать его, а подставить токен на один пуш:

```bash
git -c credential.helper= -c credential.helper='!f() { echo username=gooddev-st; echo "password=$(gh auth token -u gooddev-st)"; }; f' push origin master
```

Выкладка на серверы — push ветки `master` в оба remote:

```bash
git push prod master
git push prod2 master
```

Хук `deploy/post-receive` выкладывает код в `/opt/game-coiner`, запускает `npm ci` в `serversrc/`, если изменился `package-lock.json`, и перезапускает `game-coiner`, если изменилось то, что сервер читает при запуске: `serversrc/`, `static/maps/`, миграции (список `SERVER` в хуке; новый каталог, который читает сервер, добавить туда). Иначе игроков не отключает: в консоли будет «без перезапуска». Перезапустить вручную: `systemctl restart game-coiner`. Результат выводится в консоль push. Push других веток код не выкладывает. Клиент собирается локально: перед деплоем собрать его в режиме production (`./build-client.sh`), закоммитить `static/js/` и поднять версию скрипта в `static/game.html` (и `static/chat.html`, если менялся чат).

После правок самого хука в репозитории его нужно обновить на сервере:

```bash
ssh root@a.good-dev.tech install -m 755 /opt/game-coiner/deploy/post-receive /opt/game-coiner.git/hooks/
```

Логи:

```bash
ssh root@a.good-dev.tech journalctl -u game-coiner -f
```

Неудачные входы в игру, чат и трекер (логин, адрес, причина; пароль не пишется):

```bash
ssh root@a.good-dev.tech "journalctl -u game-coiner --since '7 days ago' -o short-iso | grep -F '[auth] неудачный вход'"
```

Неверный пароль и несуществующий логин пишутся каждый раз, отказы «Слишком много попыток» и «Вход устарел» - не чаще раза в 5 минут с адреса.

Замеры баланса: раз в минуту сервер пишет в журнал строку `[balance]`, но только если за минуту что-то произошло (убийства, опыт, лавка, задания), холостые минуты пропускаются. Кроме журнала, замеры пишутся в `/var/lib/game-coiner` (локально — `serversrc/.balance`, путь меняет `BALANCE_LOG_DIR`) и переживают переустановку кода и ротацию журнала:
- `minutes-ГГГГ-ММ-ДД.jsonl` — по строке на активную минуту: онлайн, по классам опыт/убийства/смерти/средний уровень, убийства и смерти по комнатам, убийства и опыт по уровню героя, вещи, лавка, задания;
- `daily.jsonl` — итог суток (UTC), пишется при смене даты и при остановке сервера (после перезапуска за сутки может быть несколько строк — их надо складывать).

```bash
ssh root@a.good-dev.tech "cat /var/lib/game-coiner/daily.jsonl"
```

После правок юнита: `cp /opt/game-coiner/deploy/game-coiner.service /etc/systemd/system/ && systemctl daemon-reload && systemctl restart game-coiner`.

Замер сети: раз в минуту, пока есть игроки, строка `[net]` в журнале и в `net-ГГГГ-ММ-ДД.jsonl` там же: КБ/с на игрока до сжатия (среднее и максимум) и после него (`wireKbps`), сообщений в секунду, сколько на WebSocket и на опросе, причины отключений.

## Чат

Общий чат на весь сервер: панель в игре и отдельная страница `chat.html`. Пишут и читают только пользователи с флагом `user.chat_allowed`:

```bash
ssh root@a.good-dev.tech "mariadb games -e \"UPDATE user SET chat_allowed=1 WHERE login='Логин'\""
```

Миграции базы лежат в `deploy/migrations/`, их можно запускать повторно. Перед деплоем кода, которому они нужны:

```bash
ssh root@a.good-dev.tech 'mariadb games' < deploy/migrations/002-chat-push.sql
```

Опыт героев (этап 1 RPG) — три миграции по порядку, до перезапуска сервера с новым кодом. 004 сбрасывает уровни только тем, кого еще не сбрасывали, поэтому повторный запуск безопасен:

```bash
for f in 003-avatar-exp 004-avatar-reset-levels 005-avatar-exp-not-null; do ssh root@a.good-dev.tech 'mariadb games' < deploy/migrations/$f.sql; done
```

Классы героев (этап 2 RPG):

```bash
ssh root@a.good-dev.tech 'mariadb games' < deploy/migrations/006-avatar-class.sql
```

Вещи героев (этап 5а RPG):

```bash
for f in 007-item 008-item-index; do ssh root@a.good-dev.tech 'mariadb games' < deploy/migrations/$f.sql; done
```

Лавка и зелья (этап 5б RPG):

```bash
ssh root@a.good-dev.tech 'mariadb games' < deploy/migrations/009-avatar-potions.sql
```

Задания (этап 7б RPG):

```bash
for f in 010-quest 011-quest-index; do ssh root@a.good-dev.tech 'mariadb games' < deploy/migrations/$f.sql; done
```

Журнал героя:

```bash
for f in 012-journal 013-journal-index; do ssh root@a.good-dev.tech 'mariadb games' < deploy/migrations/$f.sql; done
```

### Пуши

Уведомления о новых сообщениях (Web Push) включаются кнопкой 🔔 в шапке чата. Пуш получают подписанные пользователи, у которых чат сейчас не на экране. На те же устройства владельцам трекера (`TRACKER_OWNER_IDS`) приходят итоги исполнителя: закончил, вопрос, ошибка, деплой. На iPhone пуши работают только для сайта, добавленного на экран «Домой».

Нужны ключи VAPID. Локально сервер создает их сам в `serversrc/.vapid.json` (файл не в git). На проде - один раз сгенерировать и вписать в `/etc/game-coiner.env` (см. `deploy/game-coiner.env.example`), затем перезапустить сервис:

```bash
ssh root@a.good-dev.tech 'cd /opt/game-coiner/serversrc && node -e "console.log(require(\"web-push\").generateVAPIDKeys())"'
```

Если ключи сменить, старые подписки перестанут работать - пользователям придется включить уведомления заново.
