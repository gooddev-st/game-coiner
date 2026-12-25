/**
 * Окно «Достижения»: прогресс, награды и выбор титула под именем. Открывается со вкладки «Герой»
 */
import events from "../../../events";
import {register, opened} from "./modal";
import {drawPreview} from "./preview";

export default {update, show, hide, stop};

const REFRESH = 3000;

const panel = document.getElementById('achievements-panel'),
    backdrop = document.getElementById('achievements-backdrop'),
    rowsElement = document.getElementById('achievements-rows'),
    summary = document.getElementById('achievements-summary'),
    openButton = document.getElementById('hero-achievements');

let data = null,
    open = false,
    timer = null,
    rendered = '';

register('achievements', () => hide());

document.getElementById('achievements_close').addEventListener('click', hide, false);
backdrop.addEventListener('click', hide, false);
openButton.addEventListener('click', () => show(), false);

rowsElement.addEventListener('click', (e) => {
    const button = e.target.closest('[data-title]');
    if (!button || button.disabled) return;

    const code = +button.dataset.title;
    events.add('title-set', data && data.title === code ? 0 : code);
}, false);


// Закрывает только это окно, не панель героя под ним
function onKeydown(e) {
    if (e.code !== 'Escape' || !open) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    hide();
}


function update(value) {
    data = value;
    renderButton();
    if (open) render();
}


function stop() {
    hide();
    data = null;
    renderButton();
}


function show() {
    if (open || !data) return;

    opened('achievements');
    open = true;
    panel.style.display = 'block';
    backdrop.style.display = 'block';
    document.addEventListener('keydown', onKeydown, true);
    render();
    refresh();
    timer = setInterval(refresh, REFRESH);
}


function hide() {
    if (!open) return;

    open = false;
    clearInterval(timer);
    document.removeEventListener('keydown', onKeydown, true);
    panel.style.display = 'none';
    backdrop.style.display = 'none';
}


function refresh() {
    events.add('achievements');
}


function titleText() {
    const it = data.list.find((item) => item.num === Math.floor(data.title / 10));
    return it ? it.titles[data.title % 10 - 1] : '';
}


function totals() {
    return {
        done: data.list.reduce((sum, it) => sum + it.done, 0),
        total: data.list.reduce((sum, it) => sum + it.steps.length, 0),
    };
}


function renderButton() {
    openButton.style.display = data ? '' : 'none';
    if (!data) return;

    const {done, total} = totals();
    openButton.innerHTML = '<span>🏅 ' + (titleText() ? 'Титул «' + titleText() + '»' : 'Титул не выбран') + '</span><small>Достижения ' + done + ' / ' + total + ' ›</small>';
}


function row(it) {
    const full = it.done >= it.steps.length,
        need = it.steps[Math.min(it.done, it.steps.length - 1)],
        value = Math.min(it.value, need),
        sign = it.plus ? '+' : '';

    const titles = it.titles.map((title, index) => {
        const code = it.num * 10 + index + 1,
            earned = index < it.done,
            top = earned && index === it.done - 1;

        // Пройденные младшие ступени строки не выбираются: носить можно только высший открытый титул
        if (earned && !top) return '<span class="achievement-title passed">' + title + '</span>';

        return '<button type="button" class="achievement-title' + (code === data.title ? ' active' : '') + '" data-title="' + code + '"' +
            (top ? '' : ' disabled') + '>' + (top ? '' : '🔒 ' + sign + it.steps[index] + ' · ') + title + '</button>';
    }).join('');

    return '<div class="achievement">' +
        (it.mob ? '<canvas class="quest-mob" width="48" height="48" data-mob="' + it.mob + '"></canvas>' :
            '<span class="quest-icon" aria-hidden="true">' + it.icon + '</span>') +
        '<div class="achievement-body">' +
            '<div class="achievement-head"><b>' + it.name + '</b><span>' + (full ? '✔ всё' : sign + value + ' / ' + sign + need) + '</span></div>' +
            '<div class="quest-bar"><div style="width:' + (full ? 100 : 100 * value / need) + '%"></div></div>' +
            (full ? '' : '<small>За ступень 🪙 ' + data.coins[it.done] + '</small>') +
            '<div class="achievement-titles">' + titles + '</div>' +
        '</div></div>';
}


function render() {
    if (!data) return;

    const next = JSON.stringify(data);
    if (next === rendered && rowsElement.childElementCount) return;
    rendered = next;

    const {done, total} = totals();
    summary.textContent = 'Получено ' + done + ' из ' + total + '. В строке можно надеть только высший открытый титул: нажми, чтобы надеть его под имя, ещё раз — снять.';
    rowsElement.innerHTML = data.list.map(row).join('');
    drawMobs();
}


function drawMobs() {
    rowsElement.querySelectorAll('canvas.quest-mob').forEach((canvas) => drawPreview(canvas, canvas.dataset.mob, drawMobs));
}
