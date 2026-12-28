#!/bin/sh
# Локальный запуск игры: nginx (клиент), игровой сервер и MariaDB из docker-compose.local.yml
# ./run.sh          - запустить
# ./run.sh restart  - перезапустить игровой сервер (после правок в serversrc/)
set -e
cd "$(dirname "$0")"

COMPOSE="docker compose -f docker-compose.local.yml"

# Доступ к локальному трекеру, записывает ./worker.sh local
TRACKER_ENV="$HOME/.config/coiner-worker/local.env"
[ ! -f "$TRACKER_ENV" ] || . "$TRACKER_ENV"

if [ "$1" = "restart" ]; then
    $COMPOSE restart game-server
else
    $COMPOSE up -d
fi

echo "Игра:    http://localhost:8090/game.html"
echo "Логи:    $COMPOSE logs -f game-server"
