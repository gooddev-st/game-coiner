#!/bin/sh
# Остановка локальной игры; база (volume db-data) сохраняется
# ./stop.sh --clean - заодно удалить базу
set -e
cd "$(dirname "$0")"

if [ "$1" = "--clean" ]; then
    docker compose -f docker-compose.local.yml down -v
else
    docker compose -f docker-compose.local.yml down
fi
