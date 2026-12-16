/**
 * Качество связи с сервером: индикатор с задержкой в углу и плашка поверх игры, когда со связью плохо.
 * Задержку меряем своим пингом: встроенный heartbeat socket.io замечает обрыв только через ~45 с
 */
import events from './events';
import ui from './engine/ui/ui';
import linkQuality from './linkquality';

export default {start};

const PING_EVERY = 2000,
    PING_TIMEOUT = 10000,
    // Столько без ответа - «сервер не отвечает»
    NO_ANSWER = 4000,
    // Задержка, после которой индикатор жёлтый и красный, а с красной - ещё и плашка
    SLOW = 300,
    VERY_SLOW = 1000;

const indicator = document.getElementById('net-status'),
    banner = document.getElementById('net-banner');

let started = false,
    rtt = null,
    lastAnswer = 0,
    waiting = false,
    offline = !navigator.onLine;


function start() {
    if (started) return;
    started = true;

    lastAnswer = performance.now();

    window.addEventListener('offline', () => { offline = true; update(); });
    window.addEventListener('online', () => { offline = false; lastAnswer = performance.now(); update(); });

    // В фоновой вкладке таймеры замедляются и пинг не шлём: после возврата не считаем это обрывом
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) lastAnswer = performance.now();
    });

    // Пока соединения нет, игра закрыта экраном ожидания: пишем там номер попытки и про интернет
    events.onReconnectAttempt((attempt) => {
        if (events.isKicked()) return;
        ui.waitScreen.show(offline
            ? 'Нет интернета, ждём сеть'
            : 'Связь потеряна, переподключаемся (попытка ' + attempt + ')');
    });

    setInterval(tick, PING_EVERY);
    setInterval(update, 1000);
    update();
}


function tick() {
    if (document.hidden || !events.isConnected() || waiting) return;

    waiting = true;
    events.ping(PING_TIMEOUT, (error, time) => {
        waiting = false;
        if (error) return;

        lastAnswer = performance.now();
        // Ответ после зависания связи о текущей задержке не говорит: ждём следующий.
        // Остальные сглаживаем, чтобы цифра не прыгала от одного медленного ответа
        if (time > NO_ANSWER) rtt = null;
        else rtt = rtt === null ? time : Math.round(rtt * 0.6 + time * 0.4);
        // Долгий ответ - тоже плохой канал, хотя бы для фоновых загрузок
        linkQuality.setRtt(time > NO_ANSWER ? time : rtt);
        update();
    });
}


function update() {
    const connected = events.isConnected(),
        silence = performance.now() - lastAnswer;

    let level, text, message = '';

    if (offline) {
        level = 'bad';
        text = 'нет сети';
        message = 'Нет интернета: ждём, когда сеть появится';
    }
    else if (!connected) {
        level = 'bad';
        text = 'нет связи';
    }
    else if (!document.hidden && silence > NO_ANSWER) {
        level = 'bad';
        text = 'нет ответа';
        message = 'Сервер не отвечает ' + Math.floor(silence / 1000) + ' с: связь нестабильна';
    }
    else if (rtt === null) {
        level = 'unknown';
        text = '…';
    }
    else {
        level = rtt >= VERY_SLOW ? 'bad' : rtt >= SLOW ? 'slow' : 'good';
        text = rtt + ' мс';
        if (rtt >= VERY_SLOW) message = 'Медленная связь: ответ сервера ' + (rtt / 1000).toFixed(1).replace('.', ',') + ' с';
    }

    indicator.className = 'net-status ' + level;
    indicator.lastElementChild.textContent = text;
    indicator.title = 'Связь с сервером: ' + (rtt === null ? 'нет данных' : 'задержка ' + rtt + ' мс');
    indicator.style.display = '';

    banner.textContent = message;
    banner.classList.toggle('show', !!message);
}
