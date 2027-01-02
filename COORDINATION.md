# Координация параллельной разработки

Две (или больше) машины/модели работают с одним репозиторием. Источник истины —
`origin/master`. Правила ниже обязательны для обеих сторон.

## Машины

- **A — основной ноутбук (личный).** Основная машина разработки; при расхождении
  решений по архитектуре и конфликтам приоритет у неё.
- **B — второй компьютер.** Работает по тем же правилам; перед началом и перед
  вливанием синхронизируется с `origin/master`.
- **C — третий компьютер.** Работает по тем же правилам; перед началом и перед
  вливанием синхронизируется с `origin/master`. Порядок подключения воркера -
  в `TODO.md`, «Машина C».

## Главные правила

1. `master` всегда пригоден к деплою. В `master` не разрабатывают напрямую.
2. Задача = отдельная ветка от свежего `origin/master`:
   ```bash
   git fetch origin
   git switch -c task/<короткое-имя> --no-track origin/master
   ```
3. Перед началом задачи и перед вливанием — `rebase` на `origin/master`.
4. Вливание в `master` только линейное (fast-forward), force-push в `master` запрещён.
   Если `push` отклонён — сделать `git fetch`, `rebase origin/master`, проверить, повторить.
5. Каждая модель сама мерджит свою задачу, но только после проверки и свежего rebase.
6. Задачи небольшие: ветка живёт часы или день, а не неделю.
7. Перед стартом задачи прочитать этот файл и добавить свою строку в «Активные задачи».
   После вливания в `master` — убрать строку или пометить выполненной.

## Активные задачи

**Машине A, следующая задача:** подключить ноутбук исполнителем DeepSeek. Шаги - в `TODO.md`, «Подключить ноутбук исполнителем». После подключения убрать эту строку.

| Задача | Ветка | Машина/модель | Статус | Владеет файлами/каталогами | Контракты и миграции |
|---|---|---|---|---|---|
| Обновление кода воркера при запуске | `task/worker-start-pull` | A | в master | `worker.sh`, `tools/worker/publish.js`; `readme.MD`, `TODO.md`, `COORDINATION.md` | нет |
| №153: меньше повторных проверок | `task/dev-cache` | A | в master | `tools/dev.js`; `tools/worker/hostdev.js`; `TODO.md` | нет |
| №153: хелпер проверок и preflight-конфликт | `task/dev-helper` | A | в master | `tools/dev.js`; `tools/host.js`; `tools/worker/hostdev.js`, `worker.js`, `check.js`, `agent/rules.md`; `COORDINATION.md`, `TODO.md` | новых событий и миграций нет; агентские команды `tools/dev.js` |
| Иконки вещей (PNG вместо эмодзи) | `task/item-icons` | A | в master | `clientsrc/scenes/main/ui/inventory.js`, `shop.js`, `merge.js`; `static/i/items/`; `static/css/style.css`; `static/game.html`; `static/js/client.js`; `TODO.md` | нет |
| Трекер задач в игре, логин в «Персонажах» | `task/tracker` | B | в master | `serversrc/server_engine/tracker.js`, `game.js`, `db.js`; `clientsrc/scenes/main/ui/tracker.js`, `modal.js`, `events.js`, `game.js`, `scenes/characters.js`; `tools/tracker.js`; `static/css/style.css`, `game.html`, `chat.html`, `js/`; `local/init.sql`; `TODO.md`, `readme.MD` | событие `tracker`; миграции `040`, `041`; `TRACKER_OWNER_IDS`, `TRACKER` |
| №8: окна и место после обрыва связи | `task/reconnect` | B | в master | `clientsrc/scenes/main/uistate.js`, `index.js`, `ui/{side,top10,shop,merge,dialog,tracker}.js`, `clientsrc/game.js`; `serversrc/server_engine/{game,player,dungeon,guardian,db}.js`; `static/game.html`, `static/js/client.js`; `TODO.md` | id комнат `dungeon:<предел>:<номер>`, `arena:<предел>:<номер>`; миграций нет |
| Страница трекера `tracker.html` | `task/tracker-page` | B | в master | `static/tracker.html`, `tracker.js`, `css/tracker.css`; `serversrc/server_engine/tracker.js`, `game.js`; `tools/tracker.js`; `local/init.sql`; `deploy/migrations/042-044`; `TODO.md` | событие `tracker-login`; миграции `042`, `043`, `044` (приоритет, пакет, дубль; лента комментариев) |
| Резервные копии базы | `task/db-backup` | B | в master | `deploy/backup/`, `readme.MD` | миграций нет; на серверах таймер `coiner-backup` |
| Очередь задач в трекере: машина, `next`/`take`/`add` | `task/machine` | B | в master | `tools/tracker.js`; `serversrc/server_engine/tracker.js`; `static/tracker.*`; `AGENTS.md`; `local/init.sql` | миграция `045` (поле `machine`) |
| Машина в трекере без привязки к агенту: `.coiner-machine` | `task/machine-config` | A | в master | `tools/tracker.js`; `AGENTS.md`; `.gitignore`; `COORDINATION.md`; `TODO.md` | нет |
| Индикатор обрыва связи поверх открытых окон | `task/offline-indicator` | A | в master | `static/css/style.css`; `static/game.html`; `COORDINATION.md`; `TODO.md` | нет |
| Стрелка-подсказка к открытым вратам важнее других заданий | `task/gate-hint` | A | в master | `clientsrc/scenes/main/guide.js`; `static/js/client.js`; `static/game.html`; `COORDINATION.md`; `TODO.md` | нет |
| Подсказка-задание в арене хранителя | `task/arena-hint` | A | в master | `clientsrc/scenes/main/guide.js`, `gate_plan.js`; `static/js/client.js`; `static/game.html`; `COORDINATION.md`; `TODO.md` | нет |
| Выходы из пещеры/арены сзади и с табличками | `task/exit-behind` | A | в master | `serversrc/server_engine/rooms/dungeon.js`; `clientsrc/scenes/main/teleport.js`, `roomname.js`; `static/js/client.js`; `static/game.html`; `COORDINATION.md`; `TODO.md` | нет |
| Сундук героя в лагере | `task/chest` | A | в master | `serversrc/server_engine/chest.js`, `player.js`, `game.js`, `quests.js`, `db.js`, `rooms/room.js`; `clientsrc/scenes/main/campchest.js`, `ui/chest.js`, `index.js`, `ui/ui.js`, `ui/modal.js`; `static/game.html`, `static/css/style.css`, `static/js/client.js`; `deploy/migrations/031-avatar-chest.sql`; `local/init.sql`; `COORDINATION.md`; `TODO.md` | миграция `031`; события `chest` (`open`/`update`), `chest-open`, `chest-deposit`, `chest-withdraw`; поле `item.storage`, таблица `avatar_chest` |
| Живые комнаты: тьма Тартара, лава Ада, источники Рая, сундуки Лабиринта | `task/live-rooms` | A | в master | `serversrc/server_engine/live_rooms.js`, `player.js`, `treasures.js`, `rooms/{random,loaded,room,dungeon}.js`; `clientsrc/scenes/main/roomfeatures.js`, `index.js`; `static/game.html`, `static/js/client.js`; `COORDINATION.md`; `TODO.md` | поле `room.features`, событие `labirint-chest`, ценность `labirint_key` |
| Тап по умению на телефоне применял чужое умение | `task/push-skill` | A | в master | `clientsrc/scenes/main/ui/skills.js`; `static/js/client.js`; `static/game.html`; `COORDINATION.md`; `TODO.md` | нет |
| Постоянная раскладка умений и окно настройки | `task/skills-layout` | A | в master | `clientsrc/scenes/main/ui/skills.js`; `static/game.html`, `static/css/style.css`, `static/js/client.js`; `COORDINATION.md`; `TODO.md` | нет |
| Локальная копия для восстановления | `task/restore` | B | в master | `tools/backup.js`, `tools/tracker.js`, `deploy/RESTORE.md`, `AGENTS.md`, `readme.MD` | миграций нет |
| Обучающий квест и подсказка объединения вещей | `task/merge-quest` | B | в master | `quests.js`, `player.js`; `ui/merge.js`, `dialog.js`, `shop.js`, `quests.js`, `world.js`, `guide.js`; `style.css`; `local/init.sql` | квест `merge`; поле `merged` в `inventory`; миграции `046`, `047` |
| Кнопки умений на телефоне: столбик, дуга, прозрачность вне боя | `task/skill-layout` | B | в master | `ui/skills.js`, `scenes/main/index.js`, `style.css` | миграций нет |
| Замер сети и WebSocket | `task/net-stats` | B | в master | `server_engine/net.js`, `game.js`; `clientsrc/events.js`; `readme.MD` | миграций нет; строка `[net]` и `net-*.jsonl` |
| Предсказание движения героя | `task/prediction` | B | в master | `scenes/main/predict.js`, `index.js`, `ui/settings.js`; `rooms/room.js` (bariers в info комнаты); `static/game.html` | миграций нет; клиент импортирует серверные `lib/findpath.js`, `lib/collisions.js` - после их правки пересобирать клиент |
| Золотая лихорадка (9а) | `task/rush` | B | в master | `server_engine/rush.js`, `balance.js`, `chat.js`, `player.js`; `ui/rush.js`, `ui/world.js`, `style.css` | миграций нет |
| №34: форма входа поверх экрана загрузки | `task/logout-screen` | B | в master | `static/css/style.css`, `static/game.html`, `static/chat.html`; `TODO.md` | миграций нет |
| №32: подойти к сундуку по клику | `task/chest-walk` | B | в master | `clientsrc/scenes/main/chest_click.js`, `talk_click.js`, `touch.js`, `camps.js`, `index.js`; `static/game.html`, `static/js/client.js`; `TODO.md` | миграций нет |
| №50: сбивание замаха, подсказки | `task/interrupt-tips` | B | в master | `serversrc/server_engine/npcs/skills.js`, `npcs/npc.js`, `effects/push.js`, `effects/freeze.js`; `clientsrc/scenes/main/ui/unitinfo.js`, `ui/skills.js`, `names.js`, `index.js`; `static/game.html`, `static/css/style.css`, `static/js/client.js`; `TODO.md` | событие `entity` `interrupt`, поле моба `immune`; миграций нет |
| №52: баланс мобов | `task/mob-balance` | B | в master | `serversrc/server_engine/npcs/npc.js`, `npcs/skills.js`, `npcs/commander.js`, `elite.js`, `ranks.js`; `tools/balance-sim.js`; `TODO.md` | только сервер, миграций нет |
| №49: умения мага и стрелка | `task/mage-shooter-skills` | B | в master | `serversrc/server_engine/hero_skills.js`, `classes.js`, `player.js`; `clientsrc/scenes/main/skillfx.js`, `projectiles.js`, `index.js`, `names.js`; `tools/balance-sim.js`; `static/game.html`, `static/js/client.js`; `TODO.md` | событие `entity` `blink`, виды снарядов `a` и `c`; миграций нет |
| №48: рывок и вихрь воина | `task/warrior-skills` | B | в master | `serversrc/server_engine/hero_skills.js`, `classes.js`, `player.js`; `clientsrc/scenes/main/skillfx.js`, `index.js`, `names.js`; `tools/balance-sim.js`; `static/game.html`, `static/js/client.js`; `TODO.md` | события `entity` `charge` и `whirl`; миграций нет |
| №47: умения открываются по уровням | `task/skill-levels` | B | в master | `serversrc/server_engine/classes.js`, `player.js`; `clientsrc/scenes/main/index.js`, `names.js`, `ui/skills.js`, `ui/journal.js`; `static/css/style.css`, `static/game.html`, `static/js/client.js`; `TODO.md` | поле `locked` в событии `skills`; миграций нет |
| №46: перезарядка умений, щит, здоровье классов, стойкость элиты | `task/class-skills` | B | в master | `serversrc/server_engine/classes.js`, `player.js`, `elite.js`, `lib/control.js`, `effects/{push,freeze,holera,shield}.js`, `npcs/{npc,skills}.js`; `clientsrc/scenes/main/ui/unitinfo.js`; `tools/balance-sim.js`; `static/game.html`, `static/js/client.js`; `TODO.md` | миграций нет |
| №43: карточка «Сегодня» при входе | `task/today-card` | A | в master | `clientsrc/scenes/main/ui/today.js`, `ui/ui.js`, `ui/modal.js`, `ui/rush.js`, `ui/elite.js`, `guide.js`, `newyear.js`, `scenes/main/index.js`, `touch.js`; `static/game.html`, `static/css/style.css`, `static/js/client.js`; `TODO.md` | миграций нет; без недельных заданий (№25) |
| №21: ранги остальных семей и пещеры | `task/mob-ranks` | A | в master | `serversrc/server_engine/{ranks,rooms,elite}.js`, `rooms/dungeon.js`, `npcs/skills.js`, `effects{,/freeze}.js`; `clientsrc/characters_lpc.js`, `scenes/main/names.js`; `static/i/lpc/`, `static/js/client.js`, `static/game.html`; `tools/sprites/`; `TODO.md` | миграций нет; новые ранги `koil_flame`, `kroko_devourer`, `juk_knight`, `gunner_sniper`, `mag_archmage`, `ork_warlord`, `elf_ranger`, `darka_witch`, `dead_knight`; навыки `warcry`, `volley`, `frostbreath` |
| №10: видимая экипировка на героях | `task/hero-gear` | A | в master | `serversrc/server_engine/{items,player,db,game}.js`; `clientsrc/characters_lpc.js`, `engine/lpc.js`, `scenes/main/{gear,unit}.js`, `ui/preview.js`, `scenes/characters.js`; `static/i/lpc/`, `static/js/client.js`, `static/game.html`; `tools/sprites/{recipes.json,equip.json,render-equip.mjs,README.md,credits/}`; `TODO.md` | миграций нет; поле `appearance` в allInfo/commonInfo/списке персонажей |
| №24: спутник, 12а | `task/companion` | A | в master | `serversrc/server_engine/{companions,characters}.js`, `npcs.js`, `npcs/{npc,companion}.js`, `rooms/room.js`, `player.js`; `clientsrc/characters_lpc.js`, `scenes/main/{names,unit,minimap}.js`, `ui/shop.js`; `static/game.html`, `static/css/style.css`, `static/js/client.js`; `static/i/lpc/comp_*.png`; `tools/sprites/`; `deploy/migrations/032-companion.sql`, `local/init.sql`; `TODO.md` | миграция `032` (`avatar.companion`, `avatar.companion_hired`); события `companion-hire`, `companion-dismiss`, `shop-result` actions `companion-*`; в `inventory update` поле `companion`; поля NPC `name`, `companion` |
| №54: заблокированные слоты умений скрыты полностью | `task/skills-locked-hide` | A | в master | `clientsrc/scenes/main/ui/skills.js`, `news.js`; `static/css/style.css`, `static/game.html`, `static/js/client.js`; `TODO.md` | миграций нет |
| №41: боссы по расписанию, 9б | `task/bosses` | A | в master | `serversrc/server_engine/{boss,balance,game,player}.js`, `npcs/npc.js`, `lib/control.js`; `clientsrc/scenes/main/{names,unit,minimap,index,sounds}.js`, `ui/{boss,world,unitinfo}.js`; `static/css/style.css`, `static/game.html`, `static/js/client.js`, `static/sound/files.json`; `TODO.md` | миграций нет; `hero boss` и `boss` в данных комнаты; поле NPC `boss`; `elite-kill` в questProgress; `addBoss` в balance |
| №33: виды лихорадки (9а) | `task/rush-kinds` | A | в master | `serversrc/server_engine/{rush,items,balance}.js`, `npcs/npc.js`; `clientsrc/scenes/main/ui/{rush,today,world}.js`; `static/game.html`, `static/js/client.js`; `TODO.md` | миграций нет; поле `kind` в `rush`/`hero rush`: `gold`, `hunt`, `invasion`; `rush.expMultiplier`, `rush.dropMultiplier` |
| №37: новогоднее оформление, шаг 1 | `task/new-year` | B | в master | `clientsrc/scenes/main/newyear.js`, `atmosphere.js`, `index.js`, `ui/settings.js`; `static/game.html`, `static/css/style.css`, `static/js/client.js`; `TODO.md` | миграций нет |
| №37: колпаки и подарок под ёлкой, шаг 2 | `task/new-year-gifts` | B | в master | `serversrc/server_engine/newyear.js`, `player.js`; `clientsrc/scenes/main/newyear.js`, `chest_click.js`, `index.js`, `unit.js`, `engine/lpc.js`, `characters_lpc.js`; `static/i/lpc/`, `static/game.html`, `static/js/client.js`; `TODO.md` | события `newyear-gift`, `hero`/`newyear`; `newyear_gift` в `avatar_treasure`; миграций нет |
| №38: сворачиваемая подсказка | `task/guide-collapse` | B | в master | `clientsrc/scenes/main/guide.js`, `touch.js`, `ui/roomname.js`, `clientsrc/scenes/characters.js`; `static/css/style.css`, `static/game.html`, `static/js/client.js`; `TODO.md` | миграций нет |
| №35, №36: автоснимок в трекере для всех, закрытие окна | `task/tracker-shots` | B | в master | `serversrc/server_engine/tracker.js`; `clientsrc/scenes/main/ui/tracker.js`; `tools/tracker.js`; `static/css/style.css`, `static/game.html`, `static/js/client.js`; `AGENTS.md`, `TODO.md` | миграций нет |
| №133: трекер в игре, связь с исполнителями | `task/tracker-ingame` | B | в master | `clientsrc/scenes/main/ui/tracker.js`; `static/tracker.*`, `static/css/tracker.css`, `style.css`, `static/game.html`, `static/js/client.js`; `serversrc/server_engine/tracker.js`, `tracker_worker.js`; `tools/worker/version.js`, `worker.js`; `TODO.md` | вход worker'а: поле `version`; миграций нет; после выкладки перезапустить воркеры |
| №134: версии серверов в трекере | `task/tracker-versions` | B | в master | `serversrc/server_engine/versions.js`, `serversrc/server.js`, `tracker.js`; `static/tracker.*`, `static/css/tracker.css`; `docker-compose.local.yml`, `readme.MD`, `TODO.md` | `GET /socket.io/version`; на `prod` переменная `TRACKER_PEERS`; миграций нет |
| №135: комментарии трекера без повторной загрузки | `task/tracker-lazy` | B | в master | `serversrc/server_engine/tracker.js`; `static/tracker.*`; `clientsrc/scenes/main/ui/tracker.js`, `static/game.html`, `static/js/client.js`; `TODO.md` | `list` с полем `since`; миграций нет |
| №133, замечания: вкладки и списки трекера в игре | `task/tracker-tabs` | B | в master | `clientsrc/scenes/main/ui/tracker.js`; `static/css/style.css`, `static/game.html`, `static/js/client.js`; `TODO.md` | миграций нет |
| №136: заходы исполнителя без правок | `task/tracker-nochange` | B | в master | `static/tracker.*`, `static/css/tracker.css`; `clientsrc/scenes/main/ui/tracker.js`, `static/game.html`, `static/js/client.js`; `tools/worker/worker.js`; `TODO.md` | миграций нет; после выкладки перезапустить воркеры |
| №138: воркер пропал посреди работы | `task/tracker-lost` | B | в master | `serversrc/server_engine/tracker_worker.js`, `tracker.js`; `static/tracker.*`; `readme.MD`, `TODO.md` | `run-release`, поле `fresh` у `run-start`; миграций нет |
| №139: падение прокси посреди захода | `task/worker-proxy` | B | в master | `tools/worker/netproxy.js`, `worker.js`, `proxy/proxy.js`; `TODO.md` | миграций нет; после выкладки перезапустить воркеры |
| №140: видно, что список трекера сужен | `task/tracker-filter` | B | в master | `static/tracker.html`, `tracker.js`, `css/tracker.css`; `TODO.md` | миграций нет, сервер не меняется |
| №141: разблокировка деплоя общая для вкладок | `task/tracker-unlock` | B | в master | `static/tracker.html`, `tracker.js`; `readme.MD`, `TODO.md` | миграций нет, сервер не меняется |
| №142: деплой без лишнего перезапуска игры | `task/deploy-restart` | B | в master | `deploy/post-receive`; `tools/worker/targets.js`; `serversrc/server_engine/versions.js`, `tracker_worker.js`; `AGENTS.md`, `readme.MD`, `TODO.md` | миграций нет; хук ставить на серверы только после перезапуска обоих воркеров |
| №39: место под картинки на странице трекера | `task/tracker-storage` | B | в master | `serversrc/server_engine/tracker.js`; `static/tracker.html`, `static/tracker.js`, `static/css/tracker.css`; `TODO.md` | действие `shots-clear`; миграций нет |
| №26: элитные мобы, лихорадка вскоре после входа | `task/elite` | B | в master | `serversrc/server_engine/{elite,rush,balance,game}.js`, `lib/idle.js`, `npcs/{npc,skills}.js`; `clientsrc/scenes/main/{unit,names,minimap,index}.js`, `ui/unitinfo.js`; `static/css/style.css`, `game.html`, `js/client.js`; `TODO.md` | событие `hero elite`; миграций нет |
| №40: охота на элиту, вкладка «Мир» | `task/elite-hunt` | B | в master | `serversrc/server_engine/{elite,balance,player}.js`; `clientsrc/scenes/main/{index,unit}.js`, `ui/{elite,world}.js`; `static/game.html`, `js/client.js`; `TODO.md` | поле `elites` в `room change` и `hero elite`; `gone` в `npc-remove`; миграций нет |
| №44, №45: план баланса классов, замер боёв | `task/class-measure` | B | в master | `serversrc/server_engine/{balance,player,weapons}.js`, `effects/{push,holera}.js`, `npcs/npc.js`; `tools/balance-sim.js`; `TODO.md` | третий аргумент `Npc.hit` - источник урона; миграций нет |
| №53: просвечивание декораций | `task/see-through` | B | в master | `clientsrc/scenes/main/{seethrough,index,entity,entities,entity_tiled,newyear,lairs,teleport}.js`; `static/game.html`, `js/client.js`; `TODO.md` | только клиент, версия 2.74 |
| №42: трофеи с элиты и боссов | `task/trophies` | B | в master | `serversrc/server_engine/trophies.js`, `treasures.js`, `player.js`, `npcs/npc.js`; `clientsrc/scenes/main/ui/{treasures,herotab,journal}.js`; `static/i/items/trophy-*.png`, `static/css/style.css`, `static/game.html`, `static/js/client.js`; `tools/sprites/make-trophies.mjs`; `TODO.md` | ключи `trophy:<предел>:<вид>` в `avatar_treasure`; поле `trophies` в событии `treasures`, `trophyBonus` у героя, запись журнала `trophy`; миграций нет |
| №25: недельные задания | `task/weekly` | B | в master | `serversrc/server_engine/weekly.js`, `quests.js`, `player.js`; `clientsrc/scenes/main/ui/{quests,today,journal,world}.js`, `guide.js`, `gate_plan.js`; `static/css/style.css`, `static/game.html`, `static/js/client.js`; `TODO.md` | недельные лежат в `quest` (`params.week`, `day` - понедельник, `slot` 1-3); поля `week`, `weekNow`, `weekEnds` в событии `quests`; миграций нет |
| №19: достижения и титулы | `task/achievements` | B | в master | `serversrc/server_engine/achievements.js`, `player.js`, `quests.js`, `guardian.js`, `trophies.js`; `clientsrc/scenes/main/ui/{achievements,ui,modal,journal}.js`, `unit.js`, `index.js`, `touch.js`; `static/css/style.css`, `static/game.html`, `static/js/client.js`; `TODO.md` | событие `hero achievements`, от клиента `achievements` и `title-set`; поле `title` у героя; ключи `ach*` в `avatar_treasure`; миграций нет |
| №57: спутник, 12б | `task/companion-orders` | A | в master | `serversrc/server_engine/{companions,player,items,dungeon,npcs/npc,npcs/companion,effects/push,effects}.js`; `clientsrc/scenes/main/ui/{companion,ui,index}.js`, `scenes/main/{unit,index}.js`; `static/game.html`, `static/css/style.css`, `static/js/client.js`; `deploy/migrations/033-companion-mode.sql`, `local/init.sql`; `TODO.md` | миграция `033` (`avatar.companion_mode`, `companion_bond`, `companion_bond_kills`); событие от клиента `companion-order`; поля героя `companionMode`, `companionBond`; поле NPC `say` в облачке |
| №58: спутник, 12в | `task/companion-gear` | A | в master | `serversrc/server_engine/{companions,items,player,db,dungeon,balance,quests,chest}.js`, `npcs/{npc,companion}.js`; `clientsrc/scenes/main/{unit,news}.js`, `ui/{inventory,shop,merge}.js`; `static/game.html`, `static/css/style.css`, `static/js/client.js`; `deploy/migrations/034-item-companion.sql`, `local/init.sql`; `TODO.md` | миграция `034` (`item.companion_equipped`); события от клиента `item-companion-equip`, `item-companion-unequip`; поле предмета `companionEquipped`; в balance `companions`, `companionFalls`, `companionDealt` |
| №59: «Что нового» в меню | `task/news-menu` | A | в master | `clientsrc/scenes/main/{news,ui/news,ui/modal}.js`; `static/game.html`, `static/css/style.css`, `static/js/client.js`; `TODO.md` | миграций нет; кнопки `menu_news` (телефон) и `news_button` (ПК) открывают окно `news` |
| №61: окна «Сегодня» и «Что нового» при входе | `task/entry-popups` | A | в master | `clientsrc/scenes/main/ui/{news,today}.js`, `clientsrc/scenes/main/news.js`; `static/game.html`, `static/js/client.js`; `TODO.md` | миграций нет; localStorage-ключи `coiner_news_seen`, `coiner_today_seen` (московская дата) |
| №62: монеты у Наставника | `task/mentor-coins` | A | в master | `clientsrc/scenes/main/ui/dialog.js`, `clientsrc/scenes/main/news.js`; `serversrc/server_engine/player.js`; `static/game.html`, `static/js/client.js`; `TODO.md` | миграций нет; в подсказке возвращения видны монеты и нехватка, кнопка неактивна при нехватке |
| №65: трекер как модалка и не закрывается случайно | `task/tracker-close` | A | в master | `clientsrc/scenes/main/ui/tracker.js`, `clientsrc/scenes/main/news.js`; `static/game.html`, `static/js/client.js`; `TODO.md` | миграций нет; пока трекер открыт, фон и горячие клавиши заблокированы; клик мимо окна не закрывает трекер; при неотправленных данных ✕/Escape спрашивают подтверждение |
| №55: карточка «Сегодня» по кнопке | `task/today-button` | B | в master | `clientsrc/scenes/main/ui/{today,rush}.js`, `guide.js`, `touch.js`; `static/css/style.css`, `static/game.html`, `static/js/client.js`; `TODO.md` | только клиент; миграций нет |
| №56: окно «Что нового» | `task/whats-new` | B | в master | `clientsrc/scenes/main/news.js`, `ui/{news,today,ui,modal}.js`, `index.js`, `touch.js`; `static/css/style.css`, `static/game.html`, `static/js/client.js`; `AGENTS.md`, `TODO.md` | только клиент; миграций нет |
| №22: сжатие WebSocket | `task/ws-deflate` | B | в master | `serversrc/server.js`, `serversrc/server_engine/net.js`; `readme.MD`, `TODO.md` | только сервер, миграций нет; поле `wireKbps` в `[net]` |
| №51: волк-спутник | `task/wolf` | B | в master | `companions.js`, `npcs/companion.js`, `effects/bite.js`, `player.js`, `balance.js`; клиент: `characters_lpc.js`, `sounds.js`, `ui/shop.js`, `ui/preview.js`, `ui/journal.js`, `news.js`; `tools/sprites/render-wolf.mjs` | клиент 2.87, стили 1.49, миграций нет |
| №68: вид героя в инвентаре не отстает от надетого | `task/inventory-gear` | A | в master | `clientsrc/scenes/main/ui/herotab.js`, `unit.js`, `news.js`; `static/game.html`, `js/client.js`; `COORDINATION.md`, `TODO.md` | миграций нет |
| №67: задания не берутся в панели героя | `task/quests-panel` | A | в master | `clientsrc/scenes/main/ui/quests.js`, `clientsrc/scenes/main/news.js`; `static/game.html`, `static/js/client.js`; `TODO.md`, `COORDINATION.md` | миграций нет |
| №64: подсказка объединения, когда вещей не хватает | `task/merge-empty` | A | в master | `clientsrc/scenes/main/ui/merge.js`, `ui/shop.js`, `clientsrc/scenes/main/news.js`; `static/css/style.css`, `static/game.html`, `static/js/client.js`; `TODO.md`, `COORDINATION.md` | миграций нет |
| №70: титулы — только высшая открытая ступень строки | `task/title-rank` | A | в master | `serversrc/server_engine/achievements.js`; `clientsrc/scenes/main/ui/achievements.js`, `clientsrc/scenes/main/news.js`; `static/css/style.css`, `static/game.html`, `static/js/client.js`; `TODO.md`, `COORDINATION.md` | миграций нет; `ach-title` нормализуется при чтении |
| №63: повторяемые задания ниже особых | `task/quest-order` | A | в master | `serversrc/server_engine/quests.js`; `clientsrc/scenes/main/news.js`; `static/game.html`, `static/js/client.js`; `TODO.md`, `COORDINATION.md` | миграций нет |
| №71: убрана лишняя кнопка «Назад к разговору» | `task/quests-back` | A | в master | `clientsrc/scenes/main/ui/quests.js`, `clientsrc/scenes/main/news.js`; `static/css/style.css`, `static/game.html`, `static/js/client.js`; `TODO.md`, `COORDINATION.md` | миграций нет |
| №72: окно «Персонажи» не подвисает | `task/characters-freeze` | A | в master | `clientsrc/scenes/main/ui/preview.js`, `engine/lpc.js`, `scenes/main/news.js`; `static/game.html`, `static/js/client.js`; `TODO.md` | миграций нет |
| №73: шапка трекера не прокручивается | `task/tracker-head` | A | в master | `clientsrc/scenes/main/ui/tracker.js`, `news.js`; `static/css/style.css`, `static/game.html`, `static/js/client.js`; `TODO.md` | миграций нет |
| №74: текст окна «Каменный круг» читаемее | `task/circle-readability` | A | в master | `static/css/style.css`, `static/game.html`, `static/js/client.js`; `clientsrc/scenes/main/news.js`; `TODO.md` | миграций нет |
| Модалки: закреплённые шапки и крестики | `task/modal-sticky-heads` | A | в master | `static/game.html`, `static/css/style.css`, `static/js/client.js`; `clientsrc/scenes/main/news.js`; `TODO.md` | миграций нет |
| №62: разговор с Наставником не закрывает полосу с монетами | `task/mentor-return-top` | A | в master | `clientsrc/scenes/main/ui/dialog.js`, `news.js`; `static/css/style.css`, `static/game.html`, `static/js/client.js`; `TODO.md` | миграций нет |
| №85: вход в пещеру в Аду перекрывался вратами | `task/hell-cave` | A | в master | `serversrc/server_engine/rooms/random.js`; `clientsrc/scenes/main/news.js`; `static/game.html`, `static/js/client.js`; `TODO.md` | миграций нет |
| Трекер: исполнители DeepSeek, этапы 1 и 2 | `task/tracker-worker` | B | в master | `worker.sh`, `preview.sh`, `run.sh`, `tools/worker/`, `tools/tracker.js`; `serversrc/server_engine/{tracker_worker,tracker,game}.js`; `static/tracker.{html,js}`, `static/css/tracker.css`; `docker-compose.local.yml`; `deploy/game-coiner.env.example`; `local/init.sql`; `readme.MD`, `AGENTS.md`, `TODO.md` | миграция `048` (`tracker_run`); `TRACKER_WORKERS`; события `worker-*`, `tracker-changed`, `tracker-progress`, действия трекера `run-start`, `run-stop`, `run-message`, `run-review`, `run-publish`, `run-rollback` |
| Трекер: блоки окна задачи, мобильные карточки, сортировка по обновлению | `task/tracker-ui-2` | A | в master | `serversrc/server_engine/tracker.js`; `static/tracker.js`, `static/css/tracker.css`, `static/tracker.html`; `TODO.md` | миграций нет; поля задачи `updated`, `updatedTs`; создание с `priority`/`group` |
| Трекер: вкладки, сводка, быстрые действия, live-обновление | `task/tracker-ui` | A | в master | `serversrc/server_engine/{tracker,tracker_worker}.js`; `static/tracker.js`, `static/css/tracker.css`, `static/tracker.html`; `TODO.md` | миграций нет; экспорт `changed` из `tracker_worker` |
| №130: вопросы исполнителя | `task/tracker-questions` | B | в master | `serversrc/server_engine/tracker.js`, `tracker_worker.js`; `static/tracker.js`, `static/tracker.html`, `static/css/tracker.css`; `local/init.sql`; `TODO.md` | `answer` принимает `text`; миграции `065`-`068` |
| №131: анкета исполнителя | `task/tracker-form` | B | в master | `serversrc/server_engine/tracker_worker.js`; `static/tracker.js`, `static/tracker.html`, `static/css/tracker.css`; `tools/worker/worker.js`, `tools/worker/agent/rules.md`; `TODO.md` | `answer` принимает `answers`; миграций нет; после выкладки перезапустить воркеры |
| №132: снимки к комментарию, метка машины | `task/tracker-shots` | B | в master | `serversrc/server_engine/tracker.js`, `tracker_worker.js`; `static/tracker.*`, `static/css/tracker.css`, `style.css`, `static/game.html`, `static/js/client.js`; `clientsrc/scenes/main/ui/tracker.js`; `local/init.sql`; `TODO.md` | событие `tracker`: `shot-hold`, поле `shots`; миграция `069` |
| Что делает машина в трекере | `task/machine-status` | A | в master | `serversrc/server_engine/tracker_worker.js`; `static/tracker.js`, `static/tracker.html`; `TODO.md` | миграций нет; поле `doing` у машин, `deployAction` у запуска |
| Очередь деплоев исполнителей в трекере | `task/deploy-queue` | A | в master | `serversrc/server_engine/{tracker,tracker_worker}.js`; `static/tracker.js`, `static/css/tracker.css`, `static/tracker.html`; `readme.MD`, `TODO.md` | миграций нет; состояния `deploy`/`undeploy`; PIN очереди деплоя только в памяти сервера |
| Вкладка «К деплою» в трекере | `task/tracker-deploy-tab` | A | в master | `static/tracker.js`, `static/tracker.html`; `TODO.md` | миграций нет; вкладка `deploy` (готовая правка исполнителя к выкладке) |
| Очередь задач для исполнителей в трекере | `task/tracker-queue` | A | в master | `serversrc/server_engine/{tracker,tracker_worker}.js`; `static/tracker.js`, `static/css/tracker.css`; `tools/tracker.js`; `deploy/migrations/035-tracker-queue.sql`; `local/init.sql`; `readme.MD`, `TODO.md` | миграция `035` (`tracker_run.queue_pos`); статус задачи `queued`; действие трекера `queue-move` |
| Воркер: меньше расход токенов DeepSeek | `task/worker-tokens` | B | в master | `tools/worker/worker.js`, `tools/worker/agent/`; `AGENTS.md`, `readme.MD`, `COORDINATION.md` | миграций нет |
| Воркер: лимит денег на заход, пиковый тариф и баланс вверху трекера, номера миграций | `task/worker-budget` | B | в master | `tools/worker/`, `worker.sh`; `static/tracker.{html,js}`, `static/css/tracker.css`; `readme.MD`, `COORDINATION.md` | миграций нет; диапазоны A `050–059`, B `060–069` |
| Трекер: приёмка, пауза в пик, срок «Не раньше», расходы, «Что проверить» | `task/tracker-five` | B | в master | `static/tracker.{html,js}`, `static/css/tracker.css`; `serversrc/server_engine/tracker*.js`; `tools/tracker.js`; `tools/worker/agent/rules.md`; `local/init.sql` | миграции `060`, `061`, `062` |
| Воркеры: обязательная проверка в браузере и снимки к отчёту | `task/worker-report-shots` | B | в master | `tools/worker/`, `tools/host.js`; `serversrc/server_engine/tracker*.js`; `static/tracker.{html,js}`, `static/css/tracker.css`; `.claude/skills/mobile-check/mobile.mjs` | миграция `063`; событие `worker-shot` |
| Трекер: деньги и токены на задачу, живое обновление | `task/task-spend` | B | в master | `static/tracker.{html,js}`, `static/css/tracker.css`; `serversrc/server_engine/tracker_worker.js`; `tools/worker/worker.js`, `tools/worker/proxy/proxy.js` | миграция `064` |
| Деплой: второй сервер необязательный, отключение на машине | `task/optional-server` | B | в master | `tools/worker/publish.js`, `targets.js`, `worker.js`; `AGENTS.md`, `COORDINATION.md`, `readme.MD` | миграций нет |
| Автозапуск воркера на Linux (systemd --user) | `task/worker-autostart-linux` | A | в master | `worker.sh`; `readme.MD`, `TODO.md`, `COORDINATION.md` | нет |
| №121: воркер не просит деплой, если изменились только собранные файлы | `task/worker-built` | B | в master | `tools/worker/{changes,publish,worker}.js` | миграций нет |
| №121: выложенная задача остаётся «Задеплоено», проверка файлов и перезапуска на сервере | `task/worker-published` | B | в master | `tools/worker/{publish,targets,worker}.js`; `serversrc/server_engine/tracker_worker.js`; `readme.MD` | миграций нет |
| Трекер: разблокировка деплоя на сессию | `task/deploy-pin-session` | A | в master | `serversrc/server_engine/{tracker,tracker_worker}.js`; `tools/worker/worker.js`; `static/tracker.{html,js}`, `static/css/tracker.css`; `readme.MD`, `TODO.md` | действия трекера `run-lock`; `run-publish` принимает `unlock`/отдаёт `unlock` и `unlockUntil`; новые действия worker'а `authorize`/`lock`; миграций нет |
| №126: трекер, приёмка | `task/tracker-review` | B | в master | `static/tracker.js`, `static/tracker.html`, `static/css/tracker.css`; `TODO.md` | нет |
| №127-129: трекер, помехи, место, ввод | `task/tracker-ui` | B | в master | `static/tracker.js`, `static/tracker.html`, `static/css/tracker.css`; `TODO.md` | нет |
| Неудачные входы в журнале сервера | `task/login-fail-log` | B | в master | `serversrc/server_engine/auth.js`; `readme.MD` | миграций нет |
| Машина C в трекере и воркере | `task/machine-c` | A | в master | `serversrc/server_engine/{tracker,tracker_worker}.js`; `clientsrc/scenes/main/ui/tracker.js`; `static/tracker.js`, `tracker.html`, `game.html`, `js/client.js`; `tools/tracker.js`, `tools/worker/{worker,publish}.js`; `AGENTS.md`, `COORDINATION.md`, `TODO.md` | миграций нет; буква машины `C`, диапазон миграций C `080–089`, строка `TRACKER_WORKERS` вида `C:...` |

Поля для заполнения:
- **Задача** — короткое название.
- **Ветка** — `task/...`.
- **Машина/модель** — например, `A` (эта машина) или `B` (вторая машина).
- **Статус** — `в работе`, `на проверке`, `в master`.
- **Владеет файлами/каталогами** — что задача меняет; общие файлы перечислять явно.
- **Контракты и миграции** — новые socket-события, поля БД, формат JSON карт, ID квестов/NPC,
  номер миграции.

## Зарезервированные номера миграций

- Машина A (основной ноутбук): `030–039`, затем `050–059` (последняя применённая в master — `035-tracker-queue.sql`)
- Машина B (второй компьютер): `060–069`, затем `070–079` (`040–049` закончились)
- Машина C (третий компьютер): `080–089`

Worker берёт диапазоны своей машины из этих строк и сообщает агенту свободные номера: формат `NNN–NNN` в обратных кавычках не менять.

Номер миграции резервировать в таблице активных задач до создания файла.
Диапазоны можно расширить, если закончатся, — дописать сюда.

## Правила для режимов работы

- **Разные независимые задачи (основной режим).** Каждая машина берёт задачу целиком:
  сервер + клиент + миграция. Не брать одновременно задачи, меняющие одни и те же файлы.
- **Одна задача пополам.** Сначала зафиксировать контракт (события, структуры данных,
  владение файлами). Серверная часть идёт в `master` первой; клиентская ветка делает
  `rebase origin/master` и проверяется против готового сервера. Общие файлы по возможности
  правит только один участник.
- **По очереди.** Первая модель доводит этап до `master` и пишет сюда, что готово и что
  осталось. Вторая начинает с `git pull --ff-only` и новой ветки.

## Общие и генерируемые файлы

- `static/js/client.js`, `static/chat.js`, `static/minimap-render.js`,
  `static/sound-engine.js`, `static/sound/files.json`, `static/maps/*`,
  `static/maps/minimap/*` **не мерджить вручную**. При конфликте взять исходники и пересобрать:
  - `./build-client.sh` — после слияния всех правок клиента;
  - `node tools/generate-forest.js` и аналогичные генераторы — если менялись исходники карт;
  - `node tools/minimap/minimap.mjs` — при необходимости.
  Версию `js/client.js?v=...` в `static/game.html` (и `static/chat.html` при правках чата)
  поднять один раз после финальной сборки.
- `TODO.md`: каждая задача добавляет свой короткий блок, не переписывая чужие.
  При конфликте оставлять оба блока.
- `local/init.sql`: изменения только по своей миграции, без переформатирования файла.
- `serversrc/server_engine/game.js`, `clientsrc/scenes/main/index.js` и подобные общие файлы:
  правки минимальные; логику по возможности выносить в отдельные модули, а в общем файле
  оставлять только регистрацию/подключение.

Перед вливанием в `master` проверку и сборку повторить **после последнего rebase**.

## Деплой

Деплоить можно обеим машинам, но по правилам:

1. Только из чистого `master`, совпадающего с `origin/master` (`git fetch`, `git status`,
   нет незакоммиченного и неотправленного).
2. Перед деплоем указать себя в строке «Идущий деплой», после — вернуть `нет`.
3. Порядок: новые миграции применить на обоих прод-серверах **до** пуша серверного кода,
   затем `git push prod master` и `git push prod2 master`.
   Второй сервер (`prod2`) необязательный: сначала полностью `prod`, затем `prod2`; его сбой или
   недоступность - только предупреждение, деплой не отменять и не откатывать. Перед следующей
   выкладкой на него применить миграции, которые он пропустил.
   Worker (`tools/worker`) деплоит по тем же правилам и сам ставит и снимает отметку.
4. Не деплоить, если в `master` попала недоделанная задача: в `master` попадает только
   целая и проверенная работа.

## Идущий деплой

- A: №165 Арка врат является препятствием выше, чем отображается на ка (worker), 2027-01-02 13:58 UTC
