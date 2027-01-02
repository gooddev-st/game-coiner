#!/bin/sh
# Подключить эту машину к трекеру: DeepSeek ждёт задач, пока окно открыто. Ctrl+C - остановить
# ./worker.sh                - к игре на проде
# ./worker.sh local [логин]  - к локальной игре (сама запустится), логин - владелец трекера, запоминается
# ./worker.sh autostart      - подключаться к проду самому при входе (Mac: launchd, Linux: systemd --user); autostart off - выключить
# ./worker.sh --memory=4     - поднять лимит памяти агента (в ГБ, обычно 2); можно и с local
# ./worker.sh --budget=0.5   - сколько долларов можно потратить за один заход (обычно 0.3); можно и с local
# ./worker.sh pin            - задать PIN для кнопок «Деплой» и «Откатить»
set -e
cd "$(dirname "$0")"

fail() { echo "$1" >&2; exit 1; }

# Свежий master перед запуском: после деплоя правок воркера простой перезапуск не должен оставлять старый код.
# Не трогаем чужую ветку или незакоммиченные правки; недоступная сеть запуск не останавливает.
update_code() {
    branch=$(git branch --show-current 2>/dev/null || true)
    if [ "$branch" != "master" ]; then
        echo "⚠️ Код воркера не обновлён: открыта ветка ${branch:-без ветки}, а не master" >&2
        return 0
    fi
    if [ -n "$(git status --porcelain)" ]; then
        echo "⚠️ Код воркера не обновлён: в рабочей копии есть незакоммиченные изменения" >&2
        return 0
    fi
    before=$(git rev-parse --short HEAD 2>/dev/null || true)
    if ! GIT_TERMINAL_PROMPT=0 git fetch -q origin master 2>/dev/null; then
        echo "⚠️ Код воркера не обновлён: не удалось получить origin/master" >&2
        return 0
    fi
    if GIT_TERMINAL_PROMPT=0 git merge --ff-only -q FETCH_HEAD 2>/dev/null; then
        after=$(git rev-parse --short HEAD 2>/dev/null || true)
        [ "$before" = "$after" ] || echo "Код воркера обновлён: $before -> $after"
    else
        echo "⚠️ Код воркера не обновлён: master не удалось перенести вперёд (есть свои коммиты?)" >&2
    fi
}

SERVER=https://game.good-dev.tech
CONFIG="$HOME/.config/coiner-worker"
COMPOSE="docker compose -f docker-compose.local.yml"

MEMORY=
BUDGET=
for ARG in "$@"; do
    shift
    case "$ARG" in
        --memory=*) MEMORY=$ARG ;;
        --budget=*) BUDGET=$ARG ;;
        *) set -- "$@" "$ARG" ;;
    esac
done
case "$MEMORY$BUDGET:$1" in
    ?*:pin|?*:autostart) fail "--memory и --budget работают только при обычном запуске" ;;
esac

case "$(git branch --show-current)" in
    task/bot-*) fail "Открыта ветка агента: перейдите в master, иначе запустится его код" ;;
esac
command -v node >/dev/null || fail "Нужен Node.js"

if [ "$1" = "pin" ]; then
    mkdir -p "$CONFIG"
    printf 'Новый PIN, от 4 до 12 цифр: '
    trap 'stty echo' EXIT
    stty -echo; read -r PIN; stty echo
    echo
    printf %s "$PIN" | node tools/worker/worker.js --set-pin
    echo "PIN сохранён"
    exit 0
fi

update_code

docker info >/dev/null 2>&1 || fail "Запустите Docker"
[ -s "$CONFIG/deepseek.key" ] || fail "Впишите ключ DeepSeek в $CONFIG/deepseek.key"
[ -d tools/worker/node_modules ] || (cd tools/worker && npm ci --no-audit --no-fund)

PLIST="$HOME/Library/LaunchAgents/tech.good-dev.coiner-worker.plist"
if [ "$1" = "autostart" ]; then
    case "$(uname)" in
        Darwin)
            launchctl bootout "gui/$(id -u)" "$PLIST" 2>/dev/null || true
            if [ "$2" = "off" ]; then
                rm -f "$PLIST"
                echo "Автозапуск выключен"
                exit 0
            fi
            mkdir -p "$(dirname "$PLIST")" "$HOME/Library/Logs"
            cat > "$PLIST" <<PLIST_END
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
    <key>Label</key><string>tech.good-dev.coiner-worker</string>
    <key>ProgramArguments</key><array><string>$PWD/worker.sh</string></array>
    <key>EnvironmentVariables</key><dict><key>PATH</key><string>$PATH</string></dict>
    <key>RunAtLoad</key><true/>
    <key>KeepAlive</key><true/>
    <key>ThrottleInterval</key><integer>60</integer>
    <key>ExitTimeOut</key><integer>600</integer>
    <key>StandardOutPath</key><string>$HOME/Library/Logs/coiner-worker.log</string>
    <key>StandardErrorPath</key><string>$HOME/Library/Logs/coiner-worker.log</string>
</dict></plist>
PLIST_END
            launchctl bootstrap "gui/$(id -u)" "$PLIST"
            echo "Автозапуск включён, журнал: $HOME/Library/Logs/coiner-worker.log"
            exit 0
            ;;
        Linux)
            command -v systemctl >/dev/null || fail "Нужен systemd (systemctl)"
            UNIT_DIR="$HOME/.config/systemd/user"
            UNIT="$UNIT_DIR/coiner-worker.service"
            LOG="$HOME/.local/state/coiner-worker/worker.log"
            if [ "$2" = "off" ]; then
                systemctl --user disable --now coiner-worker.service 2>/dev/null || true
                rm -f "$UNIT"
                systemctl --user daemon-reload
                echo "Автозапуск выключен"
                exit 0
            fi
            mkdir -p "$UNIT_DIR" "$(dirname "$LOG")"
            cat > "$UNIT" <<UNIT_END
[Unit]
Description=Coiner task worker
After=network-online.target docker.service
Wants=network-online.target

[Service]
Type=simple
WorkingDirectory=$PWD
ExecStart=$PWD/worker.sh
Environment="PATH=$PATH"
Restart=always
RestartSec=60
TimeoutStopSec=600
StandardOutput=append:$LOG
StandardError=append:$LOG

[Install]
WantedBy=default.target
UNIT_END
            systemctl --user daemon-reload
            systemctl --user enable coiner-worker.service
            systemctl --user restart coiner-worker.service
            echo "Автозапуск включён, журнал: $LOG"
            if [ "$(loginctl show-user "$USER" -p Linger --value 2>/dev/null)" != "yes" ]; then
                echo "Чтобы worker запускался без входа в систему: sudo loginctl enable-linger $USER"
            fi
            exit 0
            ;;
        *) fail "Автозапуск поддерживается только для Mac и Linux (systemd)" ;;
    esac
fi

if [ "$1" = "local" ]; then
    SERVER=http://localhost:3000
    [ -z "$2" ] || printf %s "$2" > "$CONFIG/local-login"
    [ -s "$CONFIG/local-login" ] || fail "Укажите логин локальной игры: ./worker.sh local <логин>"
    LOGIN=$(cat "$CONFIG/local-login")

    $COMPOSE up -d --wait game-db
    DB="$COMPOSE exec -T game-db mariadb -N -ugames -pgames games"
    $DB < deploy/migrations/048-tracker-run.sql
    TRACKER_OWNER_IDS=$(echo "SELECT id FROM user WHERE login=CONVERT(X'$(printf %s "$LOGIN" | xxd -p | tr -d '\n')' USING utf8mb4)" | $DB)
    [ -n "$TRACKER_OWNER_IDS" ] || fail "Логина «${LOGIN}» нет в локальной игре: войдите в неё один раз (./run.sh) или укажите другой"
    TRACKER_WORKERS=$(node tools/worker/worker.js --token-line --server=$SERVER)
    export TRACKER_OWNER_IDS TRACKER_WORKERS
    # Чтобы ./run.sh не сбросил доступ к трекеру
    printf 'export TRACKER_OWNER_IDS=%s TRACKER_WORKERS=%s\n' "$TRACKER_OWNER_IDS" "$TRACKER_WORKERS" > "$CONFIG/local.env"
    $COMPOSE up -d

    echo "Трекер: http://localhost:8090/tracker.html (логин $LOGIN)"
elif [ -n "$1" ]; then
    fail "./worker.sh, ./worker.sh local [логин], ./worker.sh autostart или ./worker.sh pin"
else
    echo "Трекер: $SERVER/tracker.html"
fi

# Пока worker работает, Mac не засыпает сам
if command -v caffeinate >/dev/null; then exec caffeinate -i node tools/worker/worker.js --server=$SERVER $MEMORY $BUDGET; fi
exec node tools/worker/worker.js --server=$SERVER $MEMORY $BUDGET
