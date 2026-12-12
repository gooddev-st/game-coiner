import ui from "./engine/ui/ui.js";

import events from "./events.js";

import netStatus from "./netstatus.js";

import sceneChoice from "./scenes/choice"
import sceneMain from "./scenes/main/index.js"


/**
 * Основной класс клиента игры
 * class Game
 */
export default {run}


    /**
     * Запуск основного цикла
     */
    function run() {

        // Пока соединяемся и входим, экран загрузки остаётся
        ui.waitScreen.show('Подключение к серверу');


        // Подключаемся к серверу
        events.init(function () {

            //выбор персонажа, если не выбран
            // sceneChoice.start(_=>{

                // Вошли: ждём героя и комнату от сервера
                ui.waitScreen.show('Вход в игру');

                // Стартуем основную сцену
                sceneMain.start(_ => {

                    gameover();

                });

            // });
        });

        // Индикатор связи с сервером и плашка при проблемах
        netStatus.start();


    }


    function gameover(){
        // Выбитое другим окном сообщение не перетираем
        if (events.isKicked()) return;

        // Сцена останавливается при обрыве связи и при выходе: socket.io переподключится, и спросим вход заново
        ui.waitScreen.show('Подключение к серверу');
    }
