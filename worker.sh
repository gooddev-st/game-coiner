#!/bin/sh
# Подключить эту машину к трекеру: DeepSeek ждёт задач, пока окно открыто. Ctrl+C - остановить
# ./worker.sh                - к игре на проде
# ./worker.sh local [логин]  - к локальной игре (сама запустится), логин - владелец трекера, запоминается
set -e
cd "$(dirname "$0")"

fail() { echo "$1" >&2; exit 1; }

SERVER=https://game.good-dev.tech
CONFIG="$HOME/.config/coiner-worker"
COMPOSE="docker compose -f docker-compose.local.yml"

case "$(git branch --show-current)" in
    task/bot-*) fail "Открыта ветка агента: перейдите в master, иначе запустится его код" ;;
esac
command -v node >/dev/null || fail "Нужен Node.js"
docker info >/dev/null 2>&1 || fail "Запустите Docker"
[ -s "$CONFIG/deepseek.key" ] || fail "Впишите ключ DeepSeek в $CONFIG/deepseek.key"
[ -d tools/worker/node_modules ] || (cd tools/worker && npm ci --no-audit --no-fund)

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
    fail "./worker.sh или ./worker.sh local [логин]"
else
    echo "Трекер: $SERVER/tracker.html"
fi

# Пока worker работает, Mac не засыпает сам
if command -v caffeinate >/dev/null; then exec caffeinate -i node tools/worker/worker.js --server=$SERVER; fi
exec node tools/worker/worker.js --server=$SERVER
