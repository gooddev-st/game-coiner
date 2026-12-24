#!/bin/bash
# Дамп базы игры раз в сутки; COPY_TO в /etc/default/coiner-backup - куда слать вторую копию
set -euo pipefail
umask 077

DIR=/var/backups/coiner
KEEP_DAYS=30
file="$DIR/games-$(date -u +%Y%m%d-%H%M%S).sql.gz"

mkdir -p "$DIR"
trap 'rm -f "$file.part"' EXIT
mariadb-dump --single-transaction --quick --hex-blob --default-character-set=utf8mb4 games | gzip > "$file.part"
zcat "$file.part" | tail -n 1 | grep -q 'Dump completed'
mv "$file.part" "$file"
find "$DIR" -name 'games-*.sql.gz' -mtime +"$KEEP_DAYS" -delete

if [ -r /etc/default/coiner-backup ]; then . /etc/default/coiner-backup; fi
if [ -n "${COPY_TO:-}" ]; then
    ssh -T -i /root/.ssh/coiner-backup -o UserKnownHostsFile=/root/.ssh/coiner-backup.known_hosts \
        -o BatchMode=yes -o ConnectTimeout=20 "$COPY_TO" < "$file"
fi
echo "$file $(stat -c %s "$file")"
