import events from "../../../events";
import {back} from "./modal";
import {addTab, open as openSide, isOpen as isSideOpen, setDot} from "./side";
import {setQuestsReady} from "../unit";
import {drawPreview} from "./preview";

/**
 * Задания (этап 7б): берутся у квестодателя, вкладка панели героя; из разговора с квестодателем (dialog.js)
 * открывается она же. Взять и сдать можно, пока он рядом. Трекер на экране - на ПК, пока панель закрыта
 */
export default {start, stop, update, open: show, readyCount, offerCount, subscribe, list: () => list};

const panel = document.getElementById('side-tab-quests'),
    content = document.getElementById('quests-content'),
    tracker = document.getElementById('quest-tracker'),
    backButton = document.getElementById('quests_back');

const ICONS = {kill: '⚔️', killAny: '⚔️', coins: '🪙', reach: '🧭', dungeon: '🕳️'};

// Вкладки списка: взятые (в работе), выполненные (ждут сдачи и сданные), проваленные
const TABS = [
    {id: 'taken', label: 'Взятые', states: ['active']},
    {id: 'done', label: 'Выполненные', states: ['done', 'claimed']},
    {id: 'failed', label: 'Проваленные', states: ['failed']},
];

let started = false,
    tab = 'taken',
    loaded = false,
    list = [],
    offers = [],
    canClaim = false;

const listeners = [];

backButton && backButton.addEventListener('click', () => back(), false);

content && content.addEventListener('click', (e) => {
    const tabButton = e.target.closest('button[data-tab]');
    if (tabButton) {
        tab = tabButton.dataset.tab;
        render();
        return;
    }

    const accept = e.target.closest('button[data-accept]');
    if (accept && !accept.disabled) {
        accept.disabled = true;
        events.add('quest-accept', accept.dataset.accept);
        return;
    }

    const button = e.target.closest('button[data-claim]');
    if (!button || button.disabled) return;
    button.disabled = true;
    events.add('quest-claim', +button.dataset.claim);
}, false);

addTab('quests', () => render());


function start() {
    if (started || !panel) return;
    started = true;
    events.on('quests', onQuests);
}


function stop() {
    if (!started) return;
    started = false;
    events.off('quests');
    loaded = false;
    list = [];
    offers = [];
    canClaim = false;
    setQuestsReady(false);
    setDot('quests', false);
    renderTracker();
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


// Сколько заданий предлагает квестодатель рядом
function offerCount() {
    return offers.length;
}


// В работе и ждущие сдачи: их показываем в трекере
function current() {
    return list.filter((quest) => quest.state === 'active' || quest.state === 'done');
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

    loaded = true;
    list = data.list;
    offers = data.offers || [];
    setQuestsReady(readyCount() > 0);
    setDot('quests', readyCount() > 0 || offers.length > 0);
    render();
    renderTracker();
    listeners.forEach((fn) => fn());
}


function isOpen() {
    return isSideOpen('quests');
}


function show() {
    openSide('quests');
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


function card(quest, action) {
    const percent = Math.round(100 * quest.progress / quest.need);

    return '<div class="quest-card quest-' + quest.state + '">' +
        (quest.mob ? '<canvas class="quest-mob" width="48" height="48" data-mob="' + escape(quest.mob) + '"></canvas>' :
            '<span class="quest-icon">' + (ICONS[quest.kind] || '📜') + '</span>') +
        '<div class="quest-body">' +
            '<b>' + escape(quest.text) + '</b>' +
            (quest.state === 'offered' ? '' : '<div class="quest-bar"><div style="width:' + percent + '%"></div></div>') +
            '<div class="quest-info">' + (quest.state === 'offered' ? '' : '<span>' + quest.progress + ' / ' + quest.need + '</span>') +
                '<span>' + rewardText(quest.reward || {}) + '</span></div>' +
        '</div>' +
        (action || '') +
    '</div>';
}


function render() {
    if (!isOpen()) return;

    backButton && (backButton.style.display = canClaim ? '' : 'none');

    if (!loaded) {
        content.innerHTML = '<p class="inventory-hint">Загрузка…</p>';
        return;
    }

    const active = TABS.find((it) => it.id === tab),
        mine = list.filter((quest) => active.states.includes(quest.state)).sort((a, b) => b.id - a.id);
    let html = '<div class="quest-tabs">' + TABS.map((it) => {
        const count = list.filter((quest) => it.states.includes(quest.state)).length;
        return '<button type="button" data-tab="' + it.id + '"' + (it.id === tab ? ' class="active"' : '') + '>' + it.label + (count ? '<b>' + count + '</b>' : '') + '</button>';
    }).join('') + '</div>';

    if (!canClaim && readyCount()) {
        html += '<p class="inventory-warning shop-away">Чтобы сдать, подойди к Профессору или Доктору.</p>';
    }

    html += mine.map((quest) => card(quest, quest.state === 'done' ?
        '<button type="button" data-claim="' + quest.id + '"' + (canClaim && quest.id ? '' : ' disabled') + '>Сдать</button>' :
        quest.state === 'claimed' ? '<span class="quest-claimed">✔ Сдано</span>' : '')).join('');

    if (!mine.length) {
        html += '<p class="inventory-hint">' + ({taken: 'Взятых заданий нет.', done: 'Выполненных заданий пока нет.', failed: 'Проваленных заданий нет.'}[tab]) + '</p>';
    }

    if (tab === 'taken') {
        if (canClaim && offers.length) {
            html += '<h4 class="quest-offers-title">Можно взять</h4>' +
                offers.map((offer) => card(offer, '<button type="button" data-accept="' + escape(offer.key) + '">Взять</button>')).join('');
        }
        else if (!canClaim) {
            html += '<p class="inventory-hint">Задания выдают Профессор и Доктора. Подойди к одному из них. Начатое и не сделанное к концу суток считается проваленным.</p>';
        }
    }
    if (tab === 'failed' && mine.length) {
        html += '<p class="inventory-hint">Хранятся последние проваленные и сданные задания.</p>';
    }

    content.innerHTML = html;

    // Кого убить - портрет моба
    content.querySelectorAll('canvas.quest-mob').forEach((canvas) => drawPreview(canvas, canvas.dataset.mob, render));
}


function renderTracker() {
    if (!tracker) return;

    const active = current();
    tracker.style.display = active.length ? '' : 'none';
    tracker.innerHTML = active.map((quest) => '<div class="quest-line' + (quest.state === 'done' ? ' quest-line-done' : '') + '">' +
        (quest.state === 'done' ? '✔ ' : '') + escape(quest.text) + ' <b>' + quest.progress + '/' + quest.need + '</b></div>').join('');
}
