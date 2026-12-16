/**
 * Фоновая предзагрузка карт и картинок комнат, куда герой еще не заходил: чтобы вход в комнату не ждал сеть.
 * На экономии трафика и сети медленнее 4G не грузим впрок - там комнату догружаем перед входом (сервер ждет
 * 'room-ready', player.js), а вживую это видно по плашке «Загрузка комнаты»
 */
import {preloadRoomFiles} from './rooms/loadedroom';

export default {start, stop};

// Пауза перед началом, чтобы не мешать загрузке текущей комнаты
const START_DELAY = 4000;
const GAP = 1500;

let timer = null,
    token = 0;


function allowed() {
    const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (!connection) return true;

    // Только на быстрой сети: на 3G фоновая загрузка забивает канал, и игра теряет связь с сервером
    return !connection.saveData && (!connection.effectiveType || connection.effectiveType === '4g');
}


/**
 * @param files - карты комнат (map_file), которые есть в мире
 * @param ready - функция: текущая комната загружена и связь с сервером есть
 */
function start(files, ready) {
    stop();
    if (!allowed() || !files || !files.length) return;

    const mine = ++token,
        queue = [...new Set(files)];

    const next = () => {
        if (mine !== token || !queue.length) return;

        // Текущая комната еще грузится - не отнимаем у нее канал
        if (!ready() || !allowed()) {
            timer = setTimeout(next, 1000);
            return;
        }

        // Связь с сервером потеряна или комната сменилась - сразу прекращаем
        preloadRoomFiles(queue.shift(), () => mine !== token || !ready() || !allowed()).then(() => {
            timer = setTimeout(next, GAP);
        });
    };

    timer = setTimeout(next, START_DELAY);
}


function stop() {
    token++;
    clearTimeout(timer);
    timer = null;
}
