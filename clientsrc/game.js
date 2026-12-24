import ui from "./engine/ui/ui.js";

import events from "./events.js";

import netStatus from "./netstatus.js";

import sceneMain from "./scenes/main/index.js";
import characters from "./scenes/characters.js";
import tracker from "./scenes/main/ui/tracker.js";
import uistate from "./scenes/main/uistate.js";


/**
 * Основной класс клиента игры
 * class Game
 */
export default {run}


let started = false;

// Что сейчас на экране: 'main' - игра, 'characters' - выбор персонажа
let mode = 'idle';


/**
 * Запуск основного цикла
 */
function run() {
    if (started) return;
    started = true;

    // Пока соединяемся и входим, экран загрузки остаётся
    ui.waitScreen.show('Подключение к серверу');

    // Подключаемся к серверу
    events.init(onLogged);

    tracker.start();

    characters.start({onSelected: onCharacterSelected});

    // Событие списка персонажей пришло, пока играли: выходим в мирный режим выбора
    events.on('characters', (eventName, type) => {
        if (type === 'list' && mode === 'main') {
            mode = 'characters';
            uistate.clear();
            sceneMain.stop();
        }
    });

    // Пункт «Персонажи» в меню на ПК и телефоне
    ['menu_characters', 'characters_button'].forEach((id) => {
        const button = document.getElementById(id);
        button && button.addEventListener('click', (e) => {
            e.stopPropagation();
            const menu = document.getElementById('hero-menu');
            menu && menu.classList.remove('open');
            events.add('characters-open');
        }, false);
    });

    // Индикатор связи с сервером и плашка при проблемах
    netStatus.start();
}


function onLogged(data) {
    if (mode === 'main') return;

    // Был экран выбора персонажей (в том числе после обрыва связи) - остаёмся на нём
    if (mode === 'characters') {
        ui.waitScreen.hide();
        characters.show();
        return;
    }

    if (data && data.hasAvatar) {
        mode = 'main';
        characters.hide();
        ui.waitScreen.show('Вход в игру');
        startMain();
    }
    else {
        mode = 'characters';
        ui.waitScreen.hide();
        characters.show();
    }
}


function onCharacterSelected() {
    mode = 'main';
    ui.waitScreen.show('Вход в игру');
    startMain();
}


function startMain() {
    sceneMain.start(() => {
        if (mode === 'characters') {
            ui.waitScreen.hide();
            characters.show();
            return;
        }

        mode = 'idle';
        gameover();
    });
}


function gameover() {
    // Выбитое другим окном сообщение не перетираем
    if (events.isKicked()) return;

    // Сцена останавливается при обрыве связи и при выходе: socket.io переподключится, и спросим вход заново
    ui.waitScreen.show('Подключение к серверу');
}
