# LPC-листы мобов

Листы `static/i/lpc/<моб>.png` собираются из частей [Universal LPC Spritesheet Character Generator](https://github.com/LiberatedPixelCup/Universal-LPC-Spritesheet-Character-Generator) по рецептам из `recipes.json`.

1. Генератор лежит в `../game-coiner-resources/lpc-generator` (путь можно переопределить в `LPC_GENERATOR`), `npm ci`.
2. Запустить его: `npx vite --port 5179` в папке генератора (Node 22+).
3. `node render.mjs [моб ...]` — без аргументов собирает всех.

Рецепт — параметры hash генератора: `тип: "Название вариант"`. Если генератор не нашел часть, скрипт пишет об этом и завершается с ошибкой.

Служебные поля рецепта:
- `_rows: {анимация: {части}}` — ряды этой анимации берутся из персонажа с замененными частями (посох только в кадрах каста);
- `_base: "base/<файл>.png"` — взять готовый лист вместо сборки;
- `_layers: {анимация: [файлы из spritesheets генератора]}` — дорисовать к готовому листу (файлы из `background/` — под персонажа), `_layersCredits` — их авторы.

После пересборки листов поднять `VERSION` в `clientsrc/characters_lpc.js`.

Авторы частей — `credits/<моб>.txt` и общий `static/i/lpc/CREDITS-mobs.txt` (лицензии CC-BY-SA / GPL / OGA-BY требуют их сохранять).

`preview.html` — витрина: старый спрайт и кадры всех действий нового листа.

## Слои экипировки героев

`render-wolf.mjs` перекладывает кадры волка-спутника из `wolf/wolfsheet3.png` ([LPC Wolf Animation](https://opengameart.org/content/lpc-wolf-animation)) в `static/i/lpc/comp_wolf.png`. Генератор запускать не нужно.

`equip.json` + `render-equip.mjs` собирают прозрачные листы в `static/i/lpc/equip/`: базовые головные уборы и оружие классов (без надетой вещи), броню (муж/жен × редкость × ступень уровня), шлемы и оружие по классам. Запуск тот же, что и для мобов: генератор на `:5179`, затем `node render-equip.mjs [имя ...]` (без аргументов — всё и общий `equip/CREDITS.txt`). Базовые листы классов (`warrior_*`, `mage_*`, `shooter_*`) в `recipes.json` теперь без встроенной экипировки.
