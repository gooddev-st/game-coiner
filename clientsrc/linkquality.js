/**
 * Годится ли канал для фоновой загрузки. Одной подсказке браузера (4g/3g) верить нельзя: на «4G» бывает плохая связь,
 * поэтому смотрим на то, что видим сами:
 *  - живая задержка до сервера (netstatus.js);
 *  - скорость настоящих загрузок: слишком медленная картинка - канал плохой;
 *  - недавний обрыв связи с сервером (помним в localStorage, чтобы после перезагрузки страницы не повторить)
 */
export default {good, setRtt, getRtt, markBad, why};

const KEY = 'link-bad-at',
    // После обрыва или медленной загрузки не грузим впрок столько
    COOLDOWN = 30 * 60 * 1000,
    // Задержка до сервера, выше которой фоновая загрузка не нужна
    MAX_RTT = 300;

let rtt = null,
    badAt = 0;


function setRtt(value) {
    rtt = value;
}


function getRtt() {
    return rtt;
}


// Запомнить: связь плохая (обрыв, медленная загрузка)
function markBad() {
    badAt = Date.now();
    try {
        localStorage.setItem(KEY, String(badAt));
    }
    catch (e) {
    }
}


function lastBad() {
    if (badAt) return badAt;
    try {
        return Number(localStorage.getItem(KEY)) || 0;
    }
    catch (e) {
        return 0;
    }
}


// Причина отказа или '' если канал годится
function why() {
    const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;

    if (connection) {
        if (connection.saveData) return 'экономия трафика';
        if (connection.effectiveType && connection.effectiveType !== '4g') return 'сеть ' + connection.effectiveType;
        if (connection.downlink && connection.downlink < 2) return 'низкая скорость ' + connection.downlink + ' Мбит/с';
    }

    if (rtt !== null && rtt > MAX_RTT) return 'задержка ' + rtt + ' мс';
    if (Date.now() - lastBad() < COOLDOWN) return 'недавно была плохая связь';

    return '';
}


function good() {
    return !why();
}
