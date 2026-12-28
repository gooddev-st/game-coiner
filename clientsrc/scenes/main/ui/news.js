/**
 * Окно «Что нового»: само открывается при входе, если есть непрочитанное, дальше - из меню и карточки «Сегодня».
 * Автоматически показанное считается прочитанным сразу, чтобы перезагрузка/смена комнаты не показывали его снова
 */
import {register, opened, anyOpen} from "./modal";
import list from "../news";

export default {showOnEntry, show, hide};

const SEEN_KEY = 'coiner_news_seen',
    // Новичку всё в игре новое: ему список не показываем
    NEWBIE_BELOW = 3;

const panel = document.getElementById('news-panel'),
    backdrop = document.getElementById('news-backdrop'),
    rowsElement = document.getElementById('news-rows'),
    heroMenu = document.getElementById('hero-menu');

let open = false,
    afterClose = null,
    // Хранилище браузера может быть недоступно: тогда помним до перезагрузки
    seenNow = 0;

register('news', () => hide());

['news_close', 'news_ok'].forEach((id) => document.getElementById(id).addEventListener('click', () => hide(), false));
backdrop.addEventListener('click', () => hide(), false);

// Пункт меню на телефоне и кнопка на ПК: показываем весь список
['news_button', 'menu_news'].forEach((id) => {
    const button = document.getElementById(id);
    button && button.addEventListener('click', (e) => {
        e.stopPropagation();
        heroMenu && heroMenu.classList.remove('open');
        show();
    }, false);
});


function seen() {
    try { return Math.max(seenNow, Number(localStorage.getItem(SEEN_KEY)) || 0); } catch (e) { return seenNow; }
}


function markSeen() {
    seenNow = list[0].id;
    try { localStorage.setItem(SEEN_KEY, seenNow); } catch (e) {}
}


/**
 * При входе в игру
 * @param level - уровень героя
 * @param next - что открыть после закрытия (или сразу, если показывать нечего)
 */
function showOnEntry(level, next) {
    if (seen() >= list[0].id) return next();

    if (level < NEWBIE_BELOW) {
        markSeen();
        return next();
    }
    // Уже открыто окно из прошлого раза: новости подождут следующего входа
    if (anyOpen()) return;

    // Метки «новое» считаем до того, как запомним список прочитанным
    const last = seen();
    show(last);
    markSeen();
    afterClose = next;
}


function show(lastSeen) {
    if (open) return;

    opened('news');
    open = true;
    render(lastSeen);
    panel.style.display = 'block';
    backdrop.style.display = 'block';
    panel.scrollTop = 0;
    rowsElement.scrollTop = 0;
    document.addEventListener('keydown', onKeydown, true);
}


function hide(silent) {
    if (!open) return;

    open = false;
    panel.style.display = 'none';
    backdrop.style.display = 'none';
    document.removeEventListener('keydown', onKeydown, true);

    const next = afterClose;
    afterClose = null;
    // Игра остановилась, а не игрок закрыл: останется непрочитанным
    if (silent) return;

    markSeen();
    next && next();
}


// Закрывает только это окно, не панель героя под ним
function onKeydown(e) {
    if (e.code !== 'Escape') return;
    e.preventDefault();
    e.stopImmediatePropagation();
    hide();
}


function render(lastSeen) {
    const last = lastSeen == null ? seen() : lastSeen;
    let date = '';

    rowsElement.innerHTML = list.map((it) => {
        const head = it.date === date ? '' : '<h3>' + it.date + '</h3>';
        date = it.date;

        return head + '<div class="news-row"><span class="quest-icon" aria-hidden="true">' + it.icon + '</span>' +
            '<div><b>' + it.title + (it.id > last ? ' <i>новое</i>' : '') + '</b><p>' + it.text + '</p></div></div>';
    }).join('');
}
