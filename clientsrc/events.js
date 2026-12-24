/**
 * События игры
 */
import log, {important} from "./logs.js";

import io from "socket.io-client";

import ui from "./engine/ui/ui.js";

import signIn from "./scenes/signin";

import account from "./account";

import linkQuality from "./linkquality";


export default {init, add, request, on, off, logout, disconnect, isKicked, ping, isConnected, onReconnectAttempt}

// Подключение к серверу
let serverSocket = null;

let logged = false;

// Ждём ввода логина, чтобы не открывать форму повторно на каждый hello
let signingIn = false;

// Вошли с тем же логином в другом окне - сами не переподключаемся, иначе окна выбивают друг друга
let kicked = false;

let onLogged = null;

// Событие входа: 'login' - в игру, 'chat-login' - только в чат (страница chat.html)
let loginEvent = 'login';

// Аккаунт, отправленный на вход: до успеха не храним пароль в localStorage
let pendingAccount = null;


function startSignIn(error, rejected) {
    signingIn = true;

    signIn.start(function (account) {
        signingIn = false;
        pendingAccount = account;

        // Пока вводили логин, соединение могло оборваться: тогда войдём по следующему hello
        if (serverSocket.connected) {
            add(loginEvent, account);
        }
    }, error, rejected);
}


/**
 * Инитим игровые события. Обработчики сокета навешиваются один раз, переподключение делает socket.io
 */
function init(callback, event) {
    onLogged = callback;
    loginEvent = event || 'login';

    if (serverSocket) return;

    // Сразу WebSocket, а где он не проходит - опрос
    serverSocket = io(window.GAME_SERVER_URL || "http://server.games.q-dev.ru",
        {transports: ['websocket', 'polling'], tryAllTransports: true});

    log('Подключаемся к серверу');

    on("server", (eventName, type, data)=>{

        if (type !== "hello" || logged) return;

        if(!(data.version && data.version <= 0.23)) {
            ui.waitScreen.show('Вышла новая версия: обновите страницу (Ctrl-F5)', false);
            return;
        }

        if (signingIn) return;

        //Получаем от пользователя аккаунт (из localStorage или через форму)
        startSignIn();
    });

    //После успешного входа (если неуспешный - сервер опять пошлет hello)
    on('logged', (eventName, type, data) => {
        if (type === 'success' && !logged) {
            logged = true;

            // Сохраняем только токен: пароль в localStorage не оседает
            if (data.token) {
                const saved = account.get(),
                    login = data.login || (pendingAccount && pendingAccount.login) || (saved && saved.login);
                if (login) account.set({login, token: data.token});
            }

            pendingAccount = null;
            onLogged(data || {});
        }

        // Неверный пароль: сохраненный вход забываем и спрашиваем заново
        if (type === 'fail' && !logged && !signingIn) {
            const rejected = data && data.code === 'no-account' && pendingAccount ?
                pendingAccount : (data && data.code === 'no-account' ? account.get() : null);
            pendingAccount = null;
            account.signout();

            startSignIn(data && data.message, rejected);
        }
    });

    on("another-coming", () => {
        kicked = true;
        ui.waitScreen.show('Вы вошли в другом окне. Обновите страницу, чтобы играть здесь', false);
    });

    // Действия при серверных проблемах
    serverSocket.on('connect_error', function () {
        log('Ошибка подключения к серверу');
    });

    serverSocket.on("disconnect", function (reason) {
        important('Вы отключены от сервера');

        logged = false;

        // Обрыв из-за сети (не выход и не отключение сервером): канал плох, фоновые загрузки отложим
        if (reason !== 'io server disconnect' && reason !== 'io client disconnect') linkQuality.markBad();

        if (kicked) return;

        ui.waitScreen.show('Связь потеряна, переподключаемся');

        // После обрыва сети socket.io переподключается сам, а после отключения сервером или клиентом (выход) - нет
        if (reason === 'io server disconnect' || reason === 'io client disconnect') {
            setTimeout(() => serverSocket.connect(), 1000);
        }
    });
}


// Обработчики по событиям. На сокет для каждого события вешается один слушатель, который их вызывает
const handlers = {};

// События только для клиента: сервер их не слушает
const LOCAL_EVENTS = new Set([
    'click', 'target', 'selectUnit', 'need-room',
    'mouse-down-right', 'mouse-up-right',
    'signout', 'end-choice',
]);

/**
 * Добавление игрового события
 * @param eventName
 * @param data
 */
function add(eventName, data) {

    // Если есть локальные обработчики - вызовем
    runHandlers(eventName, data);

    // шлем событие на сервер. Без связи не копим: после переподключения сервер их все равно отбросит до входа
    if (!LOCAL_EVENTS.has(eventName) && serverSocket.connected) {
        serverSocket.emit(eventName, data);
    }
}


// Запрос к серверу с ответом; без связи или ответа - {ok: false, error}
function request(eventName, data) {
    const offline = {ok: false, error: 'Нет связи с сервером'};

    if (!serverSocket || !serverSocket.connected) return Promise.resolve(offline);

    return new Promise((done) => {
        serverSocket.timeout(15000).emit(eventName, data, (error, result) => done(error || !result ? offline : result));
    });
}


function on(eventName, callback) {

    if(eventName in handlers===false){
        handlers[eventName] = [];

        serverSocket.on(eventName, (data) => dispatch(eventName, data));
    }
    handlers[eventName].push(callback);
}


// Событие с сервера - всем текущим обработчикам
function dispatch(eventName, data) {

    let type = data && data.type ? data.type : "simple";

    // Если в данных события есть поле message - в консоль; о входе с того же логина - и в журнал
    if (data && data.message) eventName === 'another-coming' ? important(data.message) : log(data.message);

    // Копия: обработчик может отписаться во время вызова
    for (const h of [...handlers[eventName]]) {
        h(eventName, type, data);
    }
}


/**
 * Отписка. Без handler - от всех обработчиков события
 */
function off(eventName, handler) {
    if(eventName in handlers===false) return;

    handlers[eventName] = handler
        ? handlers[eventName].filter((value) => value !== handler)
        : [];
}


// Запуск для локальных событий
function runHandlers(eventName, data) {
    //Если есть обработчики - запускаем
    if(eventName in handlers){
        for(const h of handlers[eventName]){
            h(eventName, data);
        }
    }
}


/**
 * Выход из учетки: сервер забывает токен этого браузера.
 * Ждем подтверждения (не дольше 500 мс), чтобы отключение не оборвало сообщение
 * @returns {Promise<void>}
 */
function logout() {
    const saved = account.get();
    account.signout();
    pendingAccount = null;

    if (!saved || !saved.token || !serverSocket || !serverSocket.connected) return Promise.resolve();

    return new Promise((done) => {
        let finished = false,
            timer = null;

        const finish = () => {
            if (finished) return;
            finished = true;
            if (timer) clearTimeout(timer);
            done();
        };

        timer = setTimeout(finish, 500);
        serverSocket.emit('logout', {token: saved.token}, finish);
    });
}


function disconnect() {
    serverSocket.close();
}


/**
 * Проверка связи: сервер сразу отвечает на ping-check. callback(ошибка или null, время ответа в мс)
 */
function ping(timeout, callback) {
    const started = performance.now();

    serverSocket.timeout(timeout).emit('ping-check', (error) => {
        callback(error || null, Math.round(performance.now() - started));
    });
}


function isConnected() {
    return !!serverSocket && serverSocket.connected;
}


// Номер попытки переподключения socket.io
function onReconnectAttempt(callback) {
    serverSocket.io.on('reconnect_attempt', callback);
}


function isKicked() {
    return kicked;
}
