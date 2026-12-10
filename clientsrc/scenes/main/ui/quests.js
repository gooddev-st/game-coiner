import events from "../../../events";
import {register, opened, back} from "./modal";
import {setQuestsReady} from "../unit";

/**
 * Задания (этап 7б): 3 на сутки от сервера, окно открывается из разговора с квестодателем (dialog.js),
 * сдать можно, пока он рядом. Трекер на экране - на ПК
 */
export default {start, stop, update, open: show, readyCount, subscribe};

const panel = document.getElementById('quests-panel'),
    content = document.getElementById('quests-content'),
    tracker = document.getElementById('quest-tracker'),
    closeButton = document.getElementById('quests_close'),
    backButton = document.getElementById('quests_back');

const ICONS = {kill: '⚔️', killAny: '⚔️', coins: '🪙', reach: '🧭'};

let started = false,
    list = [],
    canClaim = false;

const listeners = [];

backButton && backButton.addEventListener('click', () => {
    hide();
    back();
}, false);

closeButton && closeButton.addEventListener('click', hide, false);

content && content.addEventListener('click', (e) => {
    const button = e.target.closest('button[data-claim]');
    if (!button || button.disabled) return;
    button.disabled = true;
    events.add('quest-claim', +button.dataset.claim);
}, false);

register('quests', () => hide());


function start() {
    if (started || !panel) return;
    started = true;
    events.on('quests', onQuests);
    document.addEventListener('keydown', onKeydown, false);
}


function stop() {
    if (!started) return;
    started = false;
    events.off('quests');
    document.removeEventListener('keydown', onKeydown, false);
    list = [];
    canClaim = false;
    setQuestsReady(false);
    renderTracker();
    hide();
}


/**
 * Подписка: fn() - список заданий изменился (счетчик в диалоге)
 */
function subscribe(fn) {
    listeners.push(fn);
}


function readyCount() {
    return list.filter((quest) => quest.state === 'done').length;
}


/**
 * Данные героя: рядом ли тот, кому можно сдать
 * @param info
 */
function update(info) {
    if (!panel || !('talk' in info)) return;

    const value = !!(info.talk && info.talk.options && info.talk.options.includes('quests'));
    if (value === canClaim) return;
    canClaim = value;
    render();
}


function onQuests(eventName, type, data) {
    if (!data || !data.list) return;

    list = data.list;
    setQuestsReady(readyCount() > 0);
    render();
    renderTracker();
    listeners.forEach((fn) => fn());
}


function onKeydown(e) {
    if (e.code === 'Escape' && isOpen()) hide();
}


function isOpen() {
    return panel && panel.style.display !== 'none';
}


function show() {
    if (!panel) return;
    opened('quests');
    panel.style.display = 'block';
    render();
}


function hide() {
    panel && (panel.style.display = 'none');
}


function escape(text) {
    return String(text).replace(/[&<>"]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
}


function rewardText(reward) {
    const parts = [];
    if (reward.exp) parts.push('✨ ' + reward.exp + ' опыта');
    if (reward.coins) parts.push('🪙 ' + reward.coins);
    if (reward.item) parts.push('🎁 вещь');
    return parts.join(' · ');
}


function render() {
    if (!isOpen()) return;

    backButton && (backButton.style.display = canClaim ? '' : 'none');

    if (!list.length) {
        content.innerHTML = '<p class="inventory-hint">Загрузка…</p>';
        return;
    }

    content.innerHTML = list.map((quest) => {
        const percent = Math.round(100 * quest.progress / quest.need);
        let action = '';

        if (quest.state === 'done') {
            action = '<button type="button" data-claim="' + quest.id + '"' + (canClaim && quest.id ? '' : ' disabled') + '>Сдать</button>';
        }
        else if (quest.state === 'claimed') {
            action = '<span class="quest-claimed">✔ Сдано</span>';
        }

        return '<div class="quest-card quest-' + quest.state + '">' +
            '<span class="quest-icon">' + (ICONS[quest.kind] || '📜') + '</span>' +
            '<div class="quest-body">' +
                '<b>' + escape(quest.text) + '</b>' +
                '<div class="quest-bar"><div style="width:' + percent + '%"></div></div>' +
                '<div class="quest-info"><span>' + quest.progress + ' / ' + quest.need + '</span><span>' + rewardText(quest.reward || {}) + '</span></div>' +
            '</div>' +
            action +
        '</div>';
    }).join('') +
        '<p class="inventory-hint">Новые задания — каждый день. Сдать можно Профессору, Доктору или Наставнику.</p>';

    if (!canClaim && readyCount()) {
        content.insertAdjacentHTML('afterbegin', '<p class="inventory-warning shop-away">Чтобы сдать, подойди к Профессору, Доктору или Наставнику.</p>');
    }
}


function renderTracker() {
    if (!tracker) return;

    const active = list.filter((quest) => quest.state !== 'claimed');
    tracker.style.display = active.length ? '' : 'none';
    tracker.innerHTML = active.map((quest) => '<div class="quest-line' + (quest.state === 'done' ? ' quest-line-done' : '') + '">' +
        (quest.state === 'done' ? '✔ ' : '') + escape(quest.text) + ' <b>' + quest.progress + '/' + quest.need + '</b></div>').join('');
}
