/**
 * Игра в монеты
 * - Серверная часть
 */

module.exports.run = run;

//Константы
require('./constants.js')();

const User = require('./user');
const events = require('./events.js');
const sound_event = require('./sound_event.js');//звуковые события
const balance = require('./balance.js');
const dungeon = require('./dungeon.js');
const guardian = require('./guardian.js');

const world = require('./world.js');
const rooms = require('./rooms.js');
const users = require("./users"); //Пользователи
const players = require("./players.js");//,// игроки
const effects = require("./effects.js");

const db = require('./db.js');
const chat = require('./chat.js');

const log = require("./log.js");
const {round1, delta} = require('./lib/delta');


    var mainTimer = null;


/**
 * Старт игры
 * @param io
 */
function run(io) {

    events.init(io);

    world.init();

    start();

    //При новом подключении
    io.on('connection', (socket) => {

        let user = null,
            chatLogin = null,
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

            login(account, socket, (addedUser, message) => {
                user = addedUser;

                db.updateUser(user.login);

                events.one(socket, "logged", "success", {message: message, chat: user.chatAllowed});

                if (user.chatAllowed) chat.join(user.login, socket);
            }, (message) => {
                loggingIn = false;

                events.one(socket, "logged", "fail", {message: message});
            });

        });

        // Вход только в чат (страница chat.html): проверяем пароль и доступ, персонажа в мир не добавляем
        socket.on('chat-login', (account) => {
            if (user || chatLogin || loggingIn) return;
            if (!account || typeof account.login !== 'string' || typeof account.password !== 'string') return;
            loggingIn = true;

            db.getUser(account, (res) => {
                loggingIn = false;

                if (!res.length || !res[0].chat_allowed) {
                    events.one(socket, "logged", "fail", {message: res.length ? "Чат вам недоступен" : "Неверный логин или пароль"});
                    return;
                }

                chatLogin = account.login;
                chat.join(chatLogin, socket);
                events.one(socket, "logged", "success", {chat: true});
            });
        });

        //При получении запроса на аватара
        socket.on('need-avatar', _ => {
            if (!user || players.get(user.avatar.ID) === user.avatar) return;

            //"Покажем" аватара клиенту
            user.avatar.init();

            players.add(user.avatar.ID, user.avatar);
        });

        socket.on('disconnect', () => {
            if (chatLogin) chat.leave(chatLogin, socket);

            if (user) {
                chat.leave(user.login, socket);

                db.updateUser(user.login);
                user.avatar && user.avatar.destroy();

                players.remove(user.avatar.ID);

                if(users.get(user.login)){
                    users.remove(user.login);
                }
            }

        });
    });
}


//логин
function login(account, socket, callback, fail) {

    if (!account || typeof account.login !== 'string' || typeof account.password !== 'string' || !account.login || !account.password) {
        fail("Нужны логин и пароль");
        return;
    }

    if ([...account.login].length > 20 || account.password.length > 64) {
        fail("Логин до 20 символов, пароль до 64");
        return;
    }


    let user = users.get(account.login);

    // Если есть вошедший с таким логином и сокетом - отдаем этого
    if(user && socket===user.socket){

        callback(user, "пользователь уже авторизован");

    }
    else{

        //Посмотрим в БД такого пользователя (типа авторизация)
        db.getUser(account, (res)=>{
            let userData;

            //Если есть
            if(res.length>0){

                //Если уже вошли с таким акком и это не тот же
                // - дисконнектим старого и коннектим нового
                if(user){
                    events.one(user.socket, 'another-coming', 'simple', {message: "Кто-то вошел с тем же логином"});
                    user.socket.disconnect(true);

                    //Пристегиваем к пользователю новый сокет
                    user.reset(socket);
                }

                userData = {
                    current_avatar: res[0].current_avatar
                };

                user = new User( account, socket, userData );
                user.chatAllowed = !!res[0].chat_allowed;

                db.getAvatar(user.avatarID, (res)=>{
                    // Вещи и задания героя - до создания аватара: от вещей зависят параметры. Не прочитались - входим без них
                    const orEmpty = (what) => (err) => {
                        log("Ошибка чтения " + what + " аватара " + user.avatarID);
                        log(err);
                        return [];
                    };

                    Promise.all([
                        db.getItems(user.avatarID).catch(orEmpty("вещей")),
                        db.getQuests(user.avatarID).catch(orEmpty("заданий")),
                        db.getCircles(user.avatarID).catch(orEmpty("кругов")),
                        db.getSeals(user.avatarID).catch((err) => {
                            log("Ошибка чтения печатей аватара " + user.avatarID);
                            log(err);
                            return [];
                        }),
                        db.getQuestLimits(user.avatarID).catch((err) => {
                            log("Ошибка чтения лимитов заданий аватара " + user.avatarID);
                            log(err);
                            return {};
                        }),
                    ])
                        .then(([itemRows, questRows, circleRows, sealRows, questLimits]) => {
                            user.makeAvatar(Object.assign({}, res[0], {items: itemRows, quests: questRows, circles: circleRows, seals: sealRows, questLimits}));

                            users.add(account.login, user);

                            callback(user, "успешный вход");
                        });
                });
            }

            //Если нет - создадим и вернем
                //TODO: Тут можно сделать выбор аватара
            else{
                // Логин занят, а пароль не подошел - отказ, а не новый пользователь
                db.userExists(account.login).then((exists) => {
                    if (exists) {
                        fail("Неверный пароль");
                    }
                    else {
                        createUser(account, socket, callback);
                    }
                }).catch(() => fail("Ошибка сервера, попробуйте позже"));
            }
        });

    }
}


function createUser(account, socket, callback) {
    let user, userData;

    //Параметры нового аватара
    const avatarData = {
        name: account.login,
        character_id: false, //Выдаст случайный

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

    };

    log('Создадим аватара');
    log(avatarData);

    //Создадим аватара
    db.createAvatar(avatarData, (avatarID) => {

        //Создадим пользователя
        //TODO: тут можно бы ругаться на отсутствие игрока или уже существующий логин
        db.createUser(account, avatarID);

        userData = {
            current_avatar: avatarID,
        };

        user = new User(account, socket, userData);

        avatarData.ID = 'avatar'+avatarID;
        user.makeAvatar(avatarData);

        users.add(account.login, user);

        log('создан новый пользователь: [' + account.login + ']');

        callback(user, "создан новый пользователь");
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

    // Время рассылки: клиент по нему плавно ведет юнитов между снимками
    const t = Date.now();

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
