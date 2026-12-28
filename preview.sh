#!/bin/sh
# Посмотреть правку агента, не вливая её: отдельная игра на порту 8091 с копией локальной базы
# ./preview.sh 64    - открыть ветку task/bot-64 (другой номер - переключить)
# ./preview.sh stop  - закрыть
set -e
cd "$(dirname "$0")"

fail() { echo "$1" >&2; exit 1; }

export PREVIEW_DIR="$HOME/.local/share/coiner-worker/preview"
COMPOSE="docker compose -p coiner-preview -f tools/worker/preview.yml"
MAIN="docker compose -f docker-compose.local.yml"

if [ "$1" = "stop" ]; then
    $COMPOSE down 2>&1 | tail -1
    rm -rf "$PREVIEW_DIR"
    exit 0
fi

case "$1" in ''|*[!0-9]*) fail "Номер задачи: ./preview.sh 64, закрыть: ./preview.sh stop" ;; esac
BRANCH="task/bot-$1"
git rev-parse -q --verify "refs/heads/$BRANCH" >/dev/null || fail "Ветки $BRANCH нет"

$COMPOSE down >/dev/null 2>&1 || true
rm -rf "$PREVIEW_DIR"
mkdir -p "$PREVIEW_DIR"
git archive "$BRANCH" static serversrc | tar -x -C "$PREVIEW_DIR"

$MAIN up -d --wait game-db >/dev/null 2>&1
$COMPOSE up -d --wait game-db >/dev/null 2>&1
DB="$COMPOSE exec -T game-db mariadb -ugames -pgames games"
$MAIN exec -T game-db mariadb-dump -ugames -pgames --no-tablespaces games | $DB
git diff --name-only --diff-filter=A "origin/master...$BRANCH" -- deploy/migrations | sort | while read -r FILE; do
    echo "Миграция $FILE"
    git show "$BRANCH:$FILE" | $DB
done
$COMPOSE up -d >/dev/null 2>&1

printf 'Запускаю'
TRIES=0
until curl -sf -o /dev/null http://localhost:3001/socket.io/socket.io.js; do
    TRIES=$((TRIES + 1))
    [ $TRIES -lt 60 ] || { echo; $COMPOSE logs --tail 20 game-server; fail "Сервер этой ветки не запустился"; }
    printf .
    sleep 1
done
echo
echo "Правка №$1: http://localhost:8091/game.html (логины те же, прогресс здесь не сохраняется)"
echo "Закрыть:   ./preview.sh stop"
