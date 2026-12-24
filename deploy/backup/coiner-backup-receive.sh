#!/bin/bash
# Прием копии с другого сервера: единственная команда, доступная его ключу
set -euo pipefail
umask 077

DIR=/var/lib/coiner-backup/dumps
file="$DIR/games-$(date -u +%Y%m%d-%H%M%S).sql.gz"

mkdir -p "$DIR"
trap 'rm -f "$file.part"' EXIT
head -c 200M > "$file.part"
zcat "$file.part" | tail -n 1 | grep -q 'Dump completed'
mv "$file.part" "$file"
find "$DIR" -name 'games-*.sql.gz' -mtime +30 -delete
