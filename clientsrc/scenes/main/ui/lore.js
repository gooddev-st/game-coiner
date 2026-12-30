/**
 * Окно «Былое»: открытые фрагменты предания. Открывается из разговора с квестодателем («Расскажи, что было раньше»).
 * Тексты и порядок глав приходят с сервера (lore.js)
 */
import {register, opened, back} from "./modal";

export default {start, stop, update, has, open, hide};

const panel = document.getElementById('lore-panel'),
    title = document.getElementById('lore-title'),
    body = document.getElementById('lore-body'),
    closeButton = document.getElementById('lore_close'),
    closeX = document.getElementById('lore_close_x'),
    backButton = document.getElementById('lore_back');

let started = false,
    list = [];

register('lore', () => hide());

closeButton && closeButton.addEventListener('click', hide, false);
closeX && closeX.addEventListener('click', hide, false);
backButton && backButton.addEventListener('click', () => {
    hide();
    back();
}, false);


function start() {
    if (started || !panel) return;
    started = true;
    document.addEventListener('keydown', onKeydown, false);
}


function stop() {
    if (!started) return;
    started = false;
    document.removeEventListener('keydown', onKeydown, false);
    hide();
    list = [];
}


function onKeydown(e) {
    if (!panel || panel.style.display === 'none') return;
    if (e.code !== 'Escape' && e.code !== 'KeyE') return;
    e.preventDefault();
    e.stopImmediatePropagation();
    hide();
}


function update(data) {
    list = (data && data.list) || [];
}


function has() {
    return list.length > 0;
}


function escape(text) {
    return String(text).replace(/[&<>"]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
}


function render() {
    let html = '', last = '';

    list.forEach((item) => {
        if (item.chapter !== last) {
            html += '<h3 class="lore-chapter">' + escape(item.chapter) + '</h3>';
            last = item.chapter;
        }
        html += '<p class="lore-text">' + escape(item.text) + '</p>';
    });

    title.textContent = 'Былое';
    body.innerHTML = html;
}


function open() {
    if (!panel || !list.length) return;
    opened('lore');
    render();
    panel.style.display = 'block';
    body.scrollTop = 0;
}


function hide() {
    if (panel) panel.style.display = 'none';
}
