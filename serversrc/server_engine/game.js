/**
 * Игра в монеты
 * - Серверная часть
 */

module.exports.run = run;

const {performance} = require('perf_hooks');

//Константы
require('./constants.js')();

const User = require('./user');
const events = require('./events.js');
const sound_event = require('./sound_event.js');//звуковые события
const balance = require('./balance.js');
const net = require('./net.js');
const rush = require('./rush.js');
const elite = require('./elite.js');
const boss = require('./boss.js');
const dungeon = require('./dungeon.js');
const guardian = require('./guardian.js');

const world = require('./world.js');
const rooms = require('./rooms.js');
const classes = require('./classes.js');
const items = require('./items.js');
const users = require("./users"); //Пользователи
const auth = require("./auth.js");
const players = require("./players.js");//,// игроки
const Player = require('./player.js');
const effects = require("./effects.js");

const db = require('./db.js');
const chat = require('./chat.js');

const log = require("./log.js");
const tracker = require('./tracker.js');
const trackerWorker = require('./tracker_worker.js');
const quests = require('./quests.js');
const {round1, delta} = require('./lib/delta');


    var mainTimer = null;


/**
 * Старт игры
 * @param io
 */
function run(io) {

    events.init(io);

    world.init();

    tracker.start();

    rush.start();

    elite.start();
    boss.start();

    process.once('SIGTERM', saveAndExit);
    process.once('SIGINT', saveAndExit);

    start();

    auth.hashPlainPasswords().catch((err) => {
        log('[auth] не удалось захэшировать пароли');
        log(err);
    });

    //При новом подключении
    io.on('connection', (socket) => {

        net.watch(socket);

        let user = null,
            chatLogin = null,
            trackerUser = null,
            loggingIn = false;

        //Отправим приветствие (уведомление об ожидании логина)
        events.one(socket, "server", "hello", {version: 0.23, message: "Добро пожаловать на сервер игры в монеты"});

        // Проверка связи клиентом: просто отвечаем, клиент меряет время ответа
        socket.on('ping-check', (ack) => {
            if (typeof ack === 'function') ack();
        });

        //При получении логина. Повторные логины на том же сокете игнорируем: вход асинхронный и иначе создаст дубли
        socket.on('login', (account) => {
            if (user || chatLogin || loggingIn) return;
            loggingIn = true;

            login(account, socket, (addedUser, message, token) => {
                user = addedUser;

                db.updateUser(user.login);

                events.one(socket, "logged", "success", {
                    message: message,
                    login: user.login,
                    chat: user.chatAllowed,
                    hasAvatar: !!user.avatar,
                    token,
                });

                if (user.chatAllowed) chat.join(user.login, socket);
            }, (message, code) => {
                loggingIn = false;

                events.one(socket, "logged", "fail", {message, code});
            });

        });

        // Вход только в чат (страница chat.html): проверяем пароль и доступ, персонажа в мир не добавляем
        socket.on('chat-login', (account) => {
            if (user || chatLogin || loggingIn) return;
            if (!validAccount(account)) return;
            loggingIn = true;

            auth.authenticate(account, auth.clientIp(socket), false).then((row) => {
                loggingIn = false;

                if (!row.chat_allowed) {
                    // Вход по паролю уже завел сессию - отзываем, раз в чат нельзя
                    if (row.token) auth.endSession(row.token).catch((err) => log(err));
                    events.one(socket, "logged", "fail", {message: "Чат вам недоступен"});
                    return;
                }

                if (!socket.connected) return;

                chatLogin = row.login;
                chat.join(chatLogin, socket);
                events.one(socket, "logged", "success", {login: row.login, chat: true, token: row.token});
            }).catch((err) => {
                loggingIn = false;
                events.one(socket, "logged", "fail", {message: loginErrorMessage(err), code: err.friendly ? err.code : undefined});
            });
        });

        // Выход из учетки: токен этого браузера больше не действует.
        // Отвечаем ack, чтобы клиент точно дождался удаления до отключения
        socket.on('logout', (data, ack) => {
            const done = () => {
                if (typeof ack === 'function') ack();
            };

            if (!data || typeof data.token !== 'string') {
                done();
                return;
            }

            auth.endSession(data.token)
                .catch((err) => log(err))
                .then(done);
        });

        //При получении запроса на аватара
        socket.on('need-avatar', _ => {
            if (!user || !user.avatar || players.get(user.avatar.ID) === user.avatar) return;

            //"Покажем" аватара клиенту
            user.avatar.init();

            players.add(user.avatar.ID, user.avatar);
            Player.broadcastWorld();
        });

        socket.on('tracker', (data, ack) => tracker.handle(user || trackerUser, socket, data, ack));

        trackerWorker.connect(socket);

        // Вход со страницы tracker.html: без персонажа в мире и без отключения игры
        socket.on('tracker-login', (account, ack) => {
            if (user || chatLogin || loggingIn || typeof ack !== 'function') return;
            loggingIn = true;

            tracker.login(socket, account).then(({id, login, token}) => {
                loggingIn = false;
                trackerUser = {id, login};
                trackerWorker.watch(socket);
                ack({ok: true, login, token});
            }).catch((err) => {
                loggingIn = false;
                ack({ok: false, error: loginErrorMessage(err), code: err.friendly ? err.code : undefined});
            });
        });

        // Экран выбора персонажей (этап 23)
        socket.on('characters-open', () => {
            if (!user) return;
            leaveAvatar(user);
            sendCharacters(user);
        });

        socket.on('characters-list', () => {
            if (!user || !user.id) return;
            sendCharacters(user);
        });

        socket.on('character-select', (data) => {
            if (!user || !user.id) return;
            selectCharacter(user, data && typeof data === 'object' ? data.id : data, socket);
        });

        socket.on('character-create', (data) => {
            if (!user || !user.id) return;
            createCharacter(user, data, socket);
        });

        socket.on('character-rename', (data) => {
            if (!user || !user.id) return;
            renameCharacter(user, data, socket);
        });

        socket.on('character-archive', (data) => {
            if (!user || !user.id) return;
            archiveCharacter(user, data && typeof data === 'object' ? data.id : data, socket);
        });

        socket.on('character-restore', (data) => {
            if (!user || !user.id) return;
            restoreCharacter(user, data && typeof data === 'object' ? data.id : data, socket);
        });

        socket.on('disconnect', () => {
            if (chatLogin) chat.leave(chatLogin, socket);

            if (user) {
                chat.leave(user.login, socket);

                db.updateUser(user.login);

                leaveAvatar(user);

                if (users.get(user.id) === user) {
                    users.remove(user.id);
                }
            }

        });
    });
}


// Перезапуск (деплой): героев сохраняем, чтобы вернулись туда, где были
function saveAndExit() {
    const saves = [];

    players.each((id, player) => {
        quests.flush(player);
        saves.push(db.updateAvatar(player.info()));
    });

    const exit = () => process.exit(0);
    setTimeout(exit, 3000);
    // Задания пишутся без ожидания - даем им долю секунды
    Promise.all(saves).then(() => setTimeout(exit, 300));
}


function validAccount(account) {
    if (!account || typeof account.login !== 'string' || !account.login) return false;

    const {password, token} = account;

    if (typeof token === 'string' && token) return token.length <= 64 && [...account.login].length <= 20;

    return typeof password === 'string' && !!password;
}


function loginErrorMessage(err) {
    if (err.friendly) return err.message;

    log('Ошибка входа');
    log(err);
    return "Ошибка сервера, попробуйте позже";
}


//логин
function login(account, socket, callback, fail) {

    if (!validAccount(account)) {
        fail("Нужны логин и пароль");
        return;
    }

    if ([...account.login].length > 20 || (account.password && account.password.length > 64)) {
        fail("Логин до 20 символов, пароль до 64");
        return;
    }

    auth.authenticate(account, auth.clientIp(socket), true).then((row) => {
        kickUser(row.id);

        // Логин берем из БД: регистр при вводе может отличаться
        const user = new User({login: row.login}, socket, {
            id: row.id,
            current_avatar: row.current_avatar,
        });
        user.chatAllowed = !!row.chat_allowed;

        // У новой учетки персонажа нет: клиент откроет форму создания
        if (row.created) {
            users.add(user.id, user);
            log('создан новый пользователь: [' + row.login + ']');
            callback(user, "создан новый пользователь", row.token);
            return;
        }

        // Последний персонаж активен - входим в него сразу; архивный/отсутствует - покажем выбор
        return db.getAvatarRow(row.current_avatar)
            .then((avatarRow) => {
                if (!avatarRow || avatarRow.archived_at || Number(avatarRow.user_id) !== Number(user.id)) {
                    return false;
                }
                return loadAvatarForUser(user, avatarRow.id);
            })
            .catch((err) => {
                log("Ошибка загрузки персонажа " + row.current_avatar);
                log(err);
                return false;
            })
            .then(() => {
                if (!socket.connected) return;

                // Пока грузили персонажа, мог войти еще кто-то в ту же учётку
                kickUser(user.id);

                users.add(user.id, user);

                if (user.avatar) {
                    db.touchCharacter(user.avatarID).catch((err) => log(err));
                }

                callback(user, "успешный вход", row.token);
            });
    }).catch((err) => fail(loginErrorMessage(err), err.friendly ? err.code : undefined));
}


/**
 * Отключить уже вошедшего в учётку: героя сохраняем, сокет закрываем
 */
function kickUser(userId) {
    const existing = users.get(userId);
    if (!existing) return;

    events.one(existing.socket, 'another-coming', 'simple', {message: "Кто-то вошел с тем же логином"});

    leaveAvatar(existing);

    users.remove(userId);

    existing.socket.disconnect(true);
}


/**
 * Снять текущего героя с мира: сохранить, убрать из игроков и отписать сокет от игровых событий
 */
function leaveAvatar(user) {
    if (!user || !user.avatar) return;

    const player = user.avatar;

    user.avatar = null;
    user.avatarID = null;

    players.remove(player.ID);

    // Пещера и арена ждут героя, пропавшего из-за связи
    const room = rooms.get(player.room_id);
    if (room && room.instance) room.held = true;

    player.destroy();
    Player.broadcastWorld();
}


/**
 * Загрузить героя по id (вещи, задания, круги, печати, лимиты) и создать объект Player
 * @returns {Promise<boolean>} false - если персонаж не найден/чужой/в архиве
 */
function loadAvatarForUser(user, avatarId) {
    return db.getAvatarRow(avatarId).then((row) => {
        if (!row || row.archived_at || Number(row.user_id) !== Number(user.id)) {
            return false;
        }

        // Вещи и задания героя - до создания аватара: от вещей зависят параметры. Не прочитались - входим без них
        const orEmpty = (what) => (err) => {
            log("Ошибка чтения " + what + " аватара " + avatarId);
            log(err);
            return [];
        };

        return Promise.all([
            db.getItems(avatarId).catch(orEmpty("вещей")),
            db.getQuests(avatarId).catch(orEmpty("заданий")),
            db.getCircles(avatarId).catch(orEmpty("кругов")),
            db.getSeals(avatarId).catch((err) => {
                log("Ошибка чтения печатей аватара " + avatarId);
                log(err);
                return [];
            }),
            db.getLore(avatarId).catch((err) => {
                log("Ошибка чтения предания аватара " + avatarId);
                log(err);
                return [];
            }),
            db.getQuestLimits(avatarId).catch((err) => {
                log("Ошибка чтения лимитов заданий аватара " + avatarId);
                log(err);
                return {};
            }),
            db.getZone(avatarId, 'cemetery').catch((err) => {
                log("Ошибка чтения зон аватара " + avatarId);
                log(err);
                return null;
            }),
            db.getTreasures(avatarId).catch((err) => {
                log("Ошибка чтения ценностей аватара " + avatarId);
                log(err);
                return {};
            }),
            db.getChest(avatarId).catch((err) => {
                log("Ошибка чтения сундука аватара " + avatarId);
                log(err);
                return null;
            }),
        ]).then(([itemRows, questRows, circleRows, sealRows, loreRows, questLimits, zone, treasureRows, chestRow]) => {
            user.makeAvatar(Object.assign({}, row, {
                items: itemRows,
                quests: questRows,
                circles: circleRows,
                seals: sealRows,
                lore: loreRows,
                questLimits,
                zone,
                treasures: treasureRows,
                chest: chestRow,
            }));
            return true;
        });
    });
}


function friendlyError(message) {
    const err = new Error(message);
    err.friendly = true;
    return err;
}


function characterErrorMessage(err, fallback) {
    if (err && err.friendly) return err.message;
    if (err && (err.code === 'ER_DUP_ENTRY' || /Duplicate entry/i.test(err.message || ''))) return 'Это имя уже занято';
    return fallback;
}


function sendCharacters(user) {
    if (!user || !user.id) return;

    db.listCharacters(user.id)
        .then((list) => {
            const withLook = (row) => Object.assign({}, row, {
                appearance: items.appearance(row.equipment, row.class),
                equipment: undefined,
            });
            const data = {
                active: list.active.map(withLook),
                archived: list.archived.map(withLook),
            };
            if (list.active.length || list.archived.length) return data;

            // Первый персонаж: предлагаем имя по логину, свободное
            return suggestName(user.login).then((name) => Object.assign(data, {suggestedName: name}));
        })
        .then((data) => {
            events.one(user.socket, "characters", "list", data);
        })
        .catch((err) => {
            log("Ошибка чтения персонажей " + user.login);
            log(err);
            events.one(user.socket, "characters", "error", {message: "Не удалось загрузить список персонажей"});
        });
}


function sendCharactersError(socket, message, suggestedName) {
    events.one(socket, "characters", "error", {message, suggestedName});
}


/**
 * Свободное имя персонажа на основе base: само или с номером; '' - подобрать не вышло
 */
async function suggestName(base) {
    const name = validateCharacterName(base);
    if (!name) return '';

    for (let i = 1; i <= 20; i++) {
        const suffix = i === 1 ? '' : String(i),
            candidate = [...name].slice(0, 20 - suffix.length).join('') + suffix;

        if (!await db.characterNameExists(candidate)) return candidate;
    }

    return '';
}


/**
 * Имя персонажа: те же правила, что у логина, до 20 символов; null - неверное
 */
function validateCharacterName(value) {
    if (typeof value !== 'string') return null;

    const name = value.trim();

    if (!name || [...name].length > 20) return null;
    if (!/^[a-zA-Zа-яА-ЯёЁ0-9 +.\-_:"()]+$/.test(name)) return null;

    return name;
}


function enterCharacter(user, avatarId, socket) {
    return loadAvatarForUser(user, avatarId).then((ok) => {
        if (!ok) throw friendlyError('Персонаж недоступен');

        user.avatarID = Number(avatarId);

        db.setCurrentAvatar(user.id, user.avatarID).catch((err) => log(err));
        db.touchCharacter(user.avatarID).catch((err) => log(err));

        events.one(socket, "characters", "selected", {id: user.avatarID, message: "Персонаж выбран"});
    });
}


function selectCharacter(user, id, socket) {
    if (user.loading) return;

    const avatarId = Number(id);
    if (!avatarId) {
        sendCharactersError(socket, 'Персонаж недоступен');
        return;
    }

    user.loading = true;

    leaveAvatar(user);

    enterCharacter(user, avatarId, socket).then(
        () => { user.loading = false; },
        (err) => {
            user.loading = false;
            if (!err || !err.friendly) {
                log("Ошибка выбора персонажа " + user.login);
                log(err);
            }
            sendCharactersError(socket, characterErrorMessage(err, 'Не удалось выбрать персонажа'));
        }
    );
}


function createCharacter(user, data, socket) {
    if (user.loading) return;

    const name = validateCharacterName(data && data.name);
    if (!name) {
        sendCharactersError(socket, 'Имя: до 20 символов, буквы, цифры, пробел и +.-_:"()');
        return;
    }

    const classId = data && data.class;
    if (!classes.exists(classId)) {
        sendCharactersError(socket, 'Выберите класс');
        return;
    }

    const gender = data.gender === 'f' ? 'f' : 'm';

    user.loading = true;

    db.characterNameExists(name)
        .then(async (exists) => {
            if (exists) {
                const err = friendlyError('Это имя уже занято');
                err.suggestedName = await suggestName(name);
                if (err.suggestedName) err.message += ', свободно: ' + err.suggestedName;
                throw err;
            }

            const avatarData = {
                user_id: user.id,
                name,
                class: classId,
                character_id: classes.get(classId).characters[gender],

                coins_count: 0,
                level: 1,
                score: 0,
                exp: 0,

                speed: PLAYER_START_SPEED,
                normal_speed: PLAYER_START_SPEED,
                attack_speed: PLAYER_START_SPEED,

                room_id: PLAYER_START_ROOM,
                x: PLAYER_START_X,
                y: PLAYER_START_Y,

                health: PLAYER_START_HEALTH,
                maxHealth: PLAYER_START_HEALTH,
                potions: 0,
            };

            return db.createAvatar(avatarData);
        })
        .then((avatarId) => {
            const starter = items.starter(classId);
            starter.equipped = true;
            starter.cell = null;
            return db.createItem(avatarId, starter).then(() => avatarId);
        })
        .then((avatarId) => {
            leaveAvatar(user);
            return enterCharacter(user, avatarId, socket);
        })
        .then(
            () => { user.loading = false; },
            (err) => {
                user.loading = false;
                if (!err || !err.friendly) {
                    log("Ошибка создания персонажа " + user.login);
                    log(err);
                }
                sendCharactersError(socket, characterErrorMessage(err, 'Не удалось создать персонажа'), err && err.suggestedName);
            }
        );
}


function renameCharacter(user, data, socket) {
    const avatarId = Number(data && data.id);
    const name = validateCharacterName(data && data.name);

    if (!avatarId) {
        sendCharactersError(socket, 'Персонаж недоступен');
        return;
    }
    if (!name) {
        sendCharactersError(socket, 'Имя: до 20 символов, буквы, цифры, пробел и +.-_:"()');
        return;
    }

    db.getAvatarRow(avatarId)
        .then((row) => {
            if (!row || Number(row.user_id) !== Number(user.id) || row.archived_at) {
                throw friendlyError('Персонаж недоступен');
            }
            return db.characterNameExists(name, avatarId);
        })
        .then((exists) => {
            if (exists) throw friendlyError('Это имя уже занято');
            return db.renameCharacter(avatarId, name);
        })
        .then(() => {
            if (user.avatar && Number(user.avatar.db_id) === avatarId) {
                user.avatar.name = name;
            }
            sendCharacters(user);
        })
        .catch((err) => {
            if (!err || !err.friendly) {
                log("Ошибка переименования персонажа " + avatarId);
                log(err);
            }
            sendCharactersError(socket, characterErrorMessage(err, 'Не удалось переименовать персонажа'));
        });
}


function archiveCharacter(user, id, socket) {
    const avatarId = Number(id);
    if (!avatarId) {
        sendCharactersError(socket, 'Персонаж недоступен');
        return;
    }

    db.getAvatarRow(avatarId)
        .then((row) => {
            if (!row || Number(row.user_id) !== Number(user.id)) {
                throw friendlyError('Персонаж недоступен');
            }
            if (row.archived_at) return null;
            return db.archiveCharacter(avatarId);
        })
        .then((result) => {
            if (result === null) return;

            if (user.avatar && Number(user.avatar.db_id) === avatarId) {
                leaveAvatar(user);
            }
            db.clearCurrentAvatar(user.id, avatarId).catch((err) => log(err));

            sendCharacters(user);
        })
        .catch((err) => {
            if (!err || !err.friendly) {
                log("Ошибка архивации персонажа " + avatarId);
                log(err);
            }
            sendCharactersError(socket, characterErrorMessage(err, 'Не удалось отправить персонажа в архив'));
        });
}


function restoreCharacter(user, id, socket) {
    const avatarId = Number(id);
    if (!avatarId) {
        sendCharactersError(socket, 'Персонаж недоступен');
        return;
    }

    db.getAvatarRow(avatarId)
        .then((row) => {
            if (!row || Number(row.user_id) !== Number(user.id) || !row.archived_at) {
                throw friendlyError('Персонаж недоступен');
            }
            return db.restoreCharacter(avatarId);
        })
        .then(() => sendCharacters(user))
        .catch((err) => {
            if (!err || !err.friendly) {
                log("Ошибка восстановления персонажа " + avatarId);
                log(err);
            }
            sendCharactersError(socket, characterErrorMessage(err, 'Не удалось восстановить персонажа'));
        });
}


/**
 * Запуск основного цикла
 */
function start(){

    this.mainTimer = setInterval(function () {

        /*
         * Основной цикл
         */

        //Мир "живет"
        world.cleanUp();
        world.update();

        wakeRooms();

        //Комнаты "живут", спящие стоят
        rooms.each((room_id, room)=>{
            if (!room.awake) return;
            room.cleanUp();
            room.update();
        });

        //Соберем цели воздействия
        const targets = Object.assign( {}, players.list() );//игроки

        rooms.each((room_id, room)=>{
            if (!room.awake) return;
            Object.assign( targets,
                room.npcs.list() //мобы
            );
        });

        //Применим к ним эффекты
        for(let i=0;i<effects.size(); i++){

            let effect = effects.shift();
            if(effect!=undefined) {
                effect.attach(targets);
            }
        }

        //Движем плееров
        players.each((playerID, player)=>{
            player.update();
        });


        //Касания лута: лут неподвижен, поэтому новый лут проверяем со всеми в комнате, остальной - только с теми, кто изменился
        const targetsByRoom = {};
        for (const id in targets) {
            (targetsByRoom[targets[id].room_id] ||= []).push(targets[id]);
        }

        rooms.each((room_id, room)=>{
            const roomTargets = targetsByRoom[room.ID];
            if (!roomTargets) return;

            const changedTargets = roomTargets.filter((target) => target.changed);

            room.loot.each((id, loot)=>{
                loot.touch(loot.changed ? roomTargets : changedTargets);
            });
        });

        // Пещеры и арены хранителей: пустые удаляем
        dungeon.tick();
        guardian.tick();

        //Проверим как там телепорты
        rooms.each((room_id, room)=>{
            room.teleportsEach((id, teleport)=>{

                teleport.run(STEP);

                teleport.touch( players.list());
            });
        });

        //Рассылаем состояние игры клиентам
        sendGameState();



    }, INTERVAL);


    // Периодическая отсылка статистики
    this.statisticTimer = setInterval(_=>{
        db.getStatistic((info)=>{
            events.common("server", "statistic", info);
        });

    }, 10000);

    balance.start();
}


/**
 * Комната не спит, пока в ней есть активный игрок, и еще ROOM_SLEEP_DELAY после его ухода
 */
function wakeRooms() {
    const now = Date.now();

    players.each((playerID, player) => {
        if (!player.isActive(now)) return;

        const room = rooms.get(player.room_id);
        if (room) room.lastActiveTime = now;
    });

    rooms.each((room_id, room) => {
        room.awake = now - room.lastActiveTime < ROOM_SLEEP_DELAY;
    });
}


// Моб дальше этого от всех героев комнаты - за экраном, обновляем его реже (с запасом на отдаленную камеру)
const NEAR_RANGE = 1800,
    FAR_EVERY_MS = 1000;


function playersPositions(roomId) {
    const list = [];
    players.each((id, player) => {
        if (player.room_id === roomId) list.push(player);
    });
    return list;
}


function isNear(npc, watchers) {
    return watchers.some((player) => Math.abs(player.x - npc.x) < NEAR_RANGE && Math.abs(player.y - npc.y) < NEAR_RANGE);
}


function sendGameState(){

    // Время рассылки от старта сервера: клиент по нему плавно ведет юнитов между снимками
    const t = Math.round(performance.now());

    //Шлем информацию о плеерах: только изменившиеся поля
    players.each((playerID, player)=>{

        if(!player.changed) return;
        player.changed = false;

        //самому
        const allInfo = player.allInfo(),
            heroDelta = delta(player.sentAllInfo, allInfo);

        if (heroDelta) {
            events.one(player.socket, "hero", "hero-info", {info: heroDelta, t: t});
            player.sentAllInfo = allInfo;
        }

        //остальным в той же комнате - только общую. Вошедшие в комнату получают ее целиком
        const commonInfo = player.commonInfo(),
            commonDelta = delta(player.sentCommonInfo, commonInfo);

        if (commonDelta) {
            events.room_not_me(player.room_id, playerID, "room", "player-info", {info: commonDelta, t: t});
            player.sentCommonInfo = commonInfo;
        }
    });

    const now = Date.now();

    //Шлем информацию о комнатах: только комнатам с игроками и только если есть изменения
    const watchedRooms = new Set();
    players.each((playerID, player) => watchedRooms.add(player.room_id));

    rooms.each((room_id, room)=>{

        // Разовые события копим до этой рассылки; в спящей или невидимой комнате они не нужны
        const roomEvents = events.take_room(room.ID);

        // В спящей комнате ничего не меняется
        if (!room.awake) return;

        const watched = watchedRooms.has(room.ID),
            watchers = watched ? playersPositions(room.ID) : [];
        let room_info = {room_id: room.ID, npcs: {}, loot: {}, teleports: {}},
            hasChanges = false;

        // Флаги сбрасываем и в пустых комнатах: вошедший игрок получает комнату целиком через room.info()
        const collect = (changes) => (id, item) => {
            if (!item.changed) return;
            item.changed = false;
            if (!watched) return;

            changes[item.ID] = item.info();
            hasChanges = true;
        };

        // Мобов - только изменившимися полями. Пока комнату никто не видит, следующую рассылку начнем с полной
        room.npcs.each((id, npc) => {
            if (!npc.changed) return;

            // Далекого от всех героев комнаты моба шлем раз в FAR_EVERY_MS (флаг changed остается, разница накопится),
            // иначе на мобильной сети поток позиций забивает канал: ping не проходит, связь рвется
            if (watched && watchers.length && now - (npc.farSentAt || 0) < FAR_EVERY_MS && !isNear(npc, watchers)) return;

            npc.changed = false;

            if (!watched) {
                npc.sentInfo = null;
                return;
            }

            npc.farSentAt = now;
            const info = npc.info(),
                npcDelta = delta(npc.sentInfo, info);

            if (npcDelta) {
                room_info.npcs[npc.ID] = npcDelta;
                npc.sentInfo = info;
                hasChanges = true;
            }
        });
        room.loot.each(collect(room_info.loot));
        room.teleportsEach(collect(room_info.teleports));

        if (watched && roomEvents && roomEvents.length) {
            room_info.events = roomEvents;
            hasChanges = true;
        }

        if (hasChanges) {
            events.room(room.ID, "room", "all-info", {info: room_info, t: t});
        }
    });

    //Звуковые события - одним сообщением на комнату, только ее игрокам
    const soundsByRoom = new Map();
    for (const ev of sound_event.list()) {
        if (!soundsByRoom.has(ev.room_id)) soundsByRoom.set(ev.room_id, []);
        soundsByRoom.get(ev.room_id).push(Object.assign({ID: ev.ID, x: round1(ev.x), y: round1(ev.y)}, ev.shot));
    }
    soundsByRoom.forEach((list, room_id) => {
        events.room(room_id, "sound", "notice", {room_id: room_id, list: list});
    });
    sound_event.reset();
}


//Остановка ( из админ-панели, если будет:) )
function stop(){
    clearInterval(this.mainTimer);
    clearInterval(this.statisticTimer);
    balance.stop();
}
