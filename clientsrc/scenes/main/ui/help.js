/**
 * Панель "Игра в монеты" с правилами: сама показывается только при первом входе,
 * потом - по кнопке "Как играть" в полосе героя или в меню
 */

export default {start, stop};

const SEEN_KEY = 'coiner_help_seen';

const panel = document.querySelector('.game-title'),
    heroMenu = document.getElementById('hero-menu');

let started = false,
    shownAt = 0;


['help_button', 'menu_help'].forEach((id) => {
    const button = document.getElementById(id);
    if (button) button.addEventListener('click', onHelpClick, false);
});

const closeButton = document.getElementById('help_close');
if (closeButton) closeButton.addEventListener('click', hide, false);


function start() {
    if (started) return;
    started = true;

    // Любое действие в игре скрывает панель
    document.addEventListener('keydown', onAction, false);
    document.addEventListener('mousedown', onAction, false);
    document.addEventListener('touchstart', onAction, {passive: true});

    if (!seen()) show();
}


function stop() {
    if (!started) return;
    started = false;

    document.removeEventListener('keydown', onAction, false);
    document.removeEventListener('mousedown', onAction, false);
    document.removeEventListener('touchstart', onAction, {passive: true});

    hide();
}


function onHelpClick(e) {
    // Иначе этот же клик закроет меню и панель
    e.stopPropagation();
    heroMenu && heroMenu.classList.remove('open');
    show();
}


function onAction(e) {
    if (isHidden()) return;
    if (e.target.closest && e.target.closest('#help_button, #menu_help, #menu_button')) return;
    // Нажатие, которым панель только что открыли, не в счет
    if (Date.now() - shownAt < 300) return;
    hide();
}


function show() {
    if (!panel) return;
    panel.classList.remove('hidden');
    shownAt = Date.now();
}


function hide() {
    if (!panel || isHidden()) return;
    panel.classList.add('hidden');
    try {
        localStorage.setItem(SEEN_KEY, '1');
    }
    catch (e) {}
}


function isHidden() {
    return !panel || panel.classList.contains('hidden');
}


function seen() {
    try {
        return localStorage.getItem(SEEN_KEY) === '1';
    }
    catch (e) {
        return false;
    }
}
