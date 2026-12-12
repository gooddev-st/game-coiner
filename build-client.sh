#!/bin/sh
# Сборка клиента для прода: static/js/*.js в режиме production. Запускать перед коммитом и деплоем.
# Если Node.js нет, собираем в контейнере node той же версии, что в .nvmrc
set -e
cd "$(dirname "$0")/clientsrc"

if command -v npx >/dev/null 2>&1; then
    [ -d node_modules ] || npm ci
    npm run build
else
    docker run --rm -u "$(id -u):$(id -g)" -v "$(cd .. && pwd)":/app -w /app/clientsrc \
        "node:$(cat ../.nvmrc)-alpine" sh -c '[ -d node_modules ] || npm ci; npm run build'
fi

# Список звуковых файлов для редактора тем на sound-test.html
(cd ../static && find sound -type f \( -name '*.mp3' -o -name '*.wav' -o -name '*.ogg' \) | LC_ALL=C sort |
    awk 'BEGIN { printf "[" } { printf "%s\"%s\"", (NR > 1 ? ",\n" : "\n"), $0 } END { print "\n]" }') > ../static/sound/files.json

ls -l ../static/js/client.js ../static/js/chat.js
