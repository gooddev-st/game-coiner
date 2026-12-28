/**
 * Окно «Новогодний подарок»: показывается, когда герой забирает подарок под ёлкой.
 * Что лежало в подарке, присылает сервер (serversrc/server_engine/newyear.js)
 */
import {register, opened} from "./modal";
import {iconHtml, itemName, RARITY_COLORS, RARITY_NAMES, itemDetails} from "./inventory";

export default {show, close};

let element = null;

register('newyear-gift', () => close());


function escapeHtml(value) {
    return String(value).replace(/[&<>"]/g, (ch) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[ch]));
}


function row(icon, text) {
    return '<li class="newyear-gift-row"><span class="newyear-gift-icon">' + icon + '</span><span>' + text + '</span></li>';
}


function itemRow(item, ground) {
    const color = RARITY_COLORS[item.rarity] || RARITY_COLORS.common;
    return '<li class="newyear-gift-item">' +
        '<h3 style="color:' + color + '">' + iconHtml(item, 'item-icon-inline') + ' ' + escapeHtml(itemName(item)) + '</h3>' +
        '<p class="newyear-gift-rarity">' + escapeHtml(RARITY_NAMES[item.rarity] || 'вещь') + '</p>' +
        itemDetails(item, [], item.class) +
        (ground ? '<p class="newyear-gift-warn">Сумка полна — вещь лежит на земле рядом с тобой.</p>' : '') +
        '</li>';
}


function show(data) {
    close();
    if (!data) return;

    const POTION = '<img class="newyear-gift-potion" src="i/items/potion-heal.png" alt="">',
        rows = [];

    if (data.coins) rows.push(row('🪙', 'Монеты: <b>+' + Number(data.coins) + '</b>'));
    if (data.potion) rows.push(row(POTION, 'Зелье лечения: <b>+1</b>'));
    if (data.potionFull) rows.push(row(POTION, 'Зелья уже максимум — вместо него монеты'));
    if (data.item) rows.push(itemRow(data.item, data.ground));

    element = document.createElement('div');
    element.className = 'confirm-modal newyear-gift-modal';
    element.innerHTML = '<div class="confirm-box newyear-gift-box" role="dialog" aria-modal="true">' +
        '<button type="button" class="confirm-close" title="Закрыть (Esc)">✕</button>' +
        '<h2 class="newyear-gift-title">🎁 Новогодний подарок</h2>' +
        '<p class="newyear-gift-lead">Под ёлкой тебя ждал подарок:</p>' +
        '<ul class="newyear-gift-list">' + rows.join('') + '</ul>' +
        '<p class="newyear-gift-note">С Новым годом! Новый подарок — завтра.</p>' +
        '<button type="button" class="newyear-gift-ok">Спасибо!</button>' +
        '</div>';

    element.addEventListener('click', (e) => {
        if (e.target === element) close();
    }, false);
    element.querySelector('.confirm-close').addEventListener('click', () => close(), false);
    element.querySelector('.newyear-gift-ok').addEventListener('click', () => close(), false);

    document.addEventListener('keydown', onKey, true);
    document.body.appendChild(element);
    opened('newyear-gift');
    element.querySelector('.newyear-gift-ok').focus();
}


function close() {
    if (!element) return;

    document.removeEventListener('keydown', onKey, true);
    element.remove();
    element = null;
}


// Escape закрывает только это окно, не то, что под ним
function onKey(e) {
    if (e.key !== 'Escape' && e.code !== 'Escape') return;
    e.stopPropagation();
    close();
}
