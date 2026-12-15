#!/bin/sh
# Локальный запуск игры: nginx (клиент), игровой сервер и MariaDB из docker-compose.local.yml
# ./run.sh          - запустить
# ./run.sh restart  - перезапустить игровой сервер (после правок в serversrc/)
set -e
cd "$(dirname "$0")"

COMPOSE="docker compose -f docker-compose.local.yml"

if [ "$1" = "restart" ]; then
    $COMPOSE restart game-server
else
    $COMPOSE up -d
fi

echo "Игра:    http://localhost:8090/game.html"
echo "Логи:    $COMPOSE logs -f game-server"
