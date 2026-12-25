import events from "../../../events";
import {back} from "./modal";
import {addTab, open as openSide, isOpen as isSideOpen, setBadges} from "./side";
import {setQuestsReady, setCaveQuests} from "../unit";
import {drawPreview} from "./preview";
import {getCurrentRoom} from "./world";
import {roomName} from "./roomname";
import gatePlan from "../gate_plan";

/**
 * Задания (этап 7б): берутся у квестодателя, вкладка панели героя; из разговора с квестодателем (dialog.js)
 * открывается она же. Взять и сдать можно, пока он рядом. Трекер на экране - на ПК, пока панель закрыта
 */
export default {start, stop, update, open: show, readyCount, offerCount, subscribe, list: () => list, fillGiver, bindActions, setSleepingCircle, week: weekInfo};

const panel = document.getElementById('side-tab-quests'),
    content = document.getElementById('quests-content'),
    tracker = document.getElementById('quest-tracker'),
    backButton = document.getElementById('quests_back');

const ICONS = {kill: '⚔️', killAny: '⚔️', coins: '🪙', reach: '🧭', dungeon: '🕳️', commander: '👑', rank: '⭐', gate: '🚪', merge: '✨', elite: '★', claims: '📜', caves: '🕳️', sharpen: '🗡️'};

// Вкладки: текущие (сверху выполненные, ждущие сдачи; затем взятые; затем то, что можно взять) и завершенные (сданные и проваленные)
const TABS = [
    {id: 'current', label: 'Текущие'},
    {id: 'closed', label: 'Завершённые'},
];

let started = false,
    tab = 'current',
    loaded = false,
    list = [],
    offers = [],
    // Прошлые значения заданий (id -> {state, progress}): по ним видим, что изменилось, и подсвечиваем
    seen = null,
    // Когда задание менялось в последний раз (id -> мс): в трекере сверху те, где что-то произошло позже всех
    lastChange = {},
    // Предложения квестодателя, которые герой уже видел во вкладке: красная точка про них больше не горит
    seenOffers = '',
    canClaim = false,
    // Лимит сдач (этап 21): {claims, nextAt} - после 3 сдач следующая доступна по времени nextAt
    limit = {claims: 0, nextAt: 0},
    limitTimer = null,
    // Когда сменятся недельные задания, мс
    weekEnds = 0,
    // Комната, где круг камней еще спит: цель без квестодателя и наград, засчитывается самим открытием круга
    sleepingCircle = null;

const listeners = [];

// После 3 заданий подряд новое у квестодателя появляется с паузой; сдача взятых заданий не ограничена
function offerCooldownText() {
    if (!limit || !limit.nextAt || Date.now() >= limit.nextAt) return '';

    const total = Math.max(0, Math.ceil((limit.nextAt - Date.now()) / 1000)),
        min = Math.floor(total / 60),
        sec = String(total % 60).padStart(2, '0');

    return 'Новое задание появится через ' + min + ':' + sec;
}


function claimButton(quest, enabled) {
    return '<button type="button" data-claim="' + quest.id + '"' + (enabled ? '' : ' disabled') + '>Сдать</button>';
}


// Раз в секунду обновляем подпись таймера, пока он идет
function scheduleLimitTimer() {
    if (limitTimer) {
        clearInterval(limitTimer);
        limitTimer = null;
    }

    if (!limit || !limit.nextAt || Date.now() >= limit.nextAt) return;

    limitTimer = setInterval(() => {
        if (!limit || !limit.nextAt || Date.now() >= limit.nextAt) {
            clearInterval(limitTimer);
            limitTimer = null;
        }

        if (isOpen()) render();
        listeners.forEach((fn) => fn());
    }, 1000);
}

backButton && backButton.addEventListener('click', () => back(), false);

content && content.addEventListener('click', (e) => {
    const tabButton = e.target.closest('button[data-tab]');
    if (tabButton) {
        tab = tabButton.dataset.tab;
        render();
        return;
    }

    const planButton = e.target.closest('button[data-gate-plan]');
    if (planButton && !planButton.disabled) {
        gatePlan.choose(planButton.dataset.gateRoom, planButton.dataset.gatePlan);
        render();
        renderTracker();
        return;
    }

    onAction(e);
}, false);


// Взять и сдать: кнопки и во вкладке, и в окне разговора с квестодателем
function onAction(e) {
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
}


/**
 * Кнопки «Взять» и «Сдать» внутри element (окно разговора)
 */
function bindActions(element) {
    element.addEventListener('click', onAction, false);
}


/**
 * Задания для окна разговора с квестодателем: что сдать и что можно взять
 */
function fillGiver(element) {
    if (!loaded) {
        element.innerHTML = '<p class="inventory-hint">Загрузка…</p>';
        return;
    }

    // Только то, что можно сдать ему и взять у него; взятые и несделанные - в журнале
    const ready = list.filter((quest) => quest.state === 'done' && claimableHere(quest)).sort((a, b) => a.id - b.id);

    let html = '';
    if (ready.length) {
        html += '<h4 class="quest-section-title">Сдать <span class="quest-section-count">' + ready.length + '</span></h4>' +
            ready.map((quest) => row(quest, claimButton(quest, !!quest.id))).join('');
    }

    if (offers.length) {
        html += '<h4 class="quest-section-title">Можно взять <span class="quest-section-count">' + offers.length + '</span></h4>' +
            offers.map((offer) => row(offer, '<button type="button" data-accept="' + escape(offer.key) + '">Взять</button>')).join('');
    }

    if (offerCooldownText()) html += '<p class="inventory-hint">' + offerCooldownText() + '</p>';

    if (!html) html = '<p class="inventory-hint">Нечего сдавать и новых заданий нет. Загляни позже.</p>';

    element.innerHTML = html;

    // Предложения на виду: красная точка про них больше не нужна
    if (seenOffers !== offersKey()) {
        seenOffers = offersKey();
        showBadges();
    }
}


addTab('quests', () => {
    seenOffers = offersKey();
    showBadges();
    render();
});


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
    seen = null;
    lastChange = {};
    seenOffers = '';
    list = [];
    offers = [];
    canClaim = false;
    limit = {claims: 0, nextAt: 0};
    sleepingCircle = null;
    if (limitTimer) {
        clearInterval(limitTimer);
        limitTimer = null;
    }
    setQuestsReady(false);
    setCaveQuests([]);
    setBadges('quests', []);
    renderTracker();
}


/**
 * @param roomId - комната со спящим кругом или null
 */
function setSleepingCircle(roomId) {
    if (roomId === sleepingCircle) return;
    sleepingCircle = roomId;
    render();
    renderTracker();
}


/**
 * Подписка: fn() - список заданий изменился (счетчик в диалоге)
 */
function subscribe(fn) {
    listeners.push(fn);
}


// Можно ли сдать здесь: без giver - любому квестодателю, иначе только тому, кто дал (в его комнате)
function claimableHere(quest) {
    return !quest.giver || quest.giver === getCurrentRoom();
}


// «Доктору (Лес)» - кому сдавать; null, если любому
function giverLabel(quest) {
    if (!quest.giver) return null;
    return (quest.giver === 'start' ? 'Профессору' : 'Доктору') + ' (' + roomName(quest.giver) + ')';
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

    const changes = diffQuests(data.list);

    loaded = true;
    list = data.list;
    offers = data.offers || [];
    limit = data.limit || {claims: 0, nextAt: 0};
    weekEnds = data.weekEnds || 0;
    // Вкладка открыта: предложения тут же на виду
    if (isSideOpen('quests')) seenOffers = offersKey();
    setQuestsReady(readyCount() > 0);
    setCaveQuests(list);
    showBadges();
    scheduleLimitTimer();
    render();
    renderTracker(changes);
    changes.done.forEach(showDoneBanner);
    listeners.forEach((fn) => fn());
}


function offersKey() {
    return offers.map((offer) => offer.text).sort().join('|');
}


// Кружки на панели: зеленый - выполнено, не сдано; желтый - взято; красная точка - есть что взять у квестодателя рядом
function showBadges() {
    setBadges('quests', [
        {kind: 'ready', count: readyCount()},
        {kind: 'active', count: list.filter((quest) => quest.state === 'active' && !quest.week).length},
        {kind: 'alert', count: offers.length > 0 && offersKey() !== seenOffers ? 1 : 0},
    ].filter((badge) => badge.kind !== 'alert' || badge.count));
}


/**
 * Что изменилось с прошлого списка: {bumped: id -> на сколько вырос прогресс, done: задания, ставшие выполненными}.
 * Время изменения пишем в lastChange. Первый список после входа ничего не отмечает - иначе при входе всплыли бы старые выполненные
 */
function diffQuests(next) {
    const changes = {bumped: new Map(), done: []},
        before = seen,
        now = Date.now();

    seen = {};
    next.forEach((quest) => {
        if (quest.id) seen[quest.id] = {state: quest.state, progress: quest.progress};
        if (!before || !quest.id) return;

        const old = before[quest.id];

        // Взяли новое задание
        if (!old) {
            if (!quest.week && (quest.state === 'active' || quest.state === 'done')) lastChange[quest.id] = now;
            return;
        }

        if (quest.progress > old.progress) {
            changes.bumped.set(quest.id, quest.progress - old.progress);
            lastChange[quest.id] = now;
        }
        if (quest.state === 'done' && old.state === 'active') {
            changes.done.push(quest);
            lastChange[quest.id] = now;
        }
    });

    return changes;
}


let bannerTimer = null;

// Крупная плашка «Задание выполнено» по центру: видно, что делать дальше. На телефоне еще и вибрация
function showDoneBanner(quest) {
    let banner = document.getElementById('quest-banner');
    if (!banner) {
        banner = document.createElement('div');
        banner.id = 'quest-banner';
        banner.className = 'quest-banner';
        document.body.appendChild(banner);
    }

    banner.innerHTML = '<b>✔ ' + (quest.week ? 'Недельное задание' : 'Задание') + ' выполнено</b><span>' + escape(quest.text) + '</span><em>Сдай ' + (giverLabel(quest) || 'Профессору или Доктору') + '</em>';
    // Клик по плашке закрывает ее сразу, не передавая событие в игру
    banner.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        clearTimeout(bannerTimer);
        banner.classList.remove('show');
    };
    // Перезапуск анимации, если уже показывалась
    banner.classList.remove('show');
    void banner.offsetWidth;
    banner.classList.add('show');

    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => banner.classList.remove('show'), 3500);

    try {
        navigator.vibrate && navigator.vibrate([90, 50, 90]);
    }
    catch (e) {
    }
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
    if (reward.item) parts.push(reward.rarity ? '🎁 редкая вещь' : '🎁 вещь');
    return parts.join(' · ');
}


// Компактная строка задания для окна разговора: иконка, текст в две строки максимум, прогресс и награда, кнопка
function row(quest, action) {
    const offered = quest.state === 'offered',
        percent = Math.min(100, Math.round(100 * quest.progress / quest.need));

    return '<div class="quest-row quest-' + quest.state + '">' +
        '<span class="quest-row-icon">' + (ICONS[quest.kind] || '📜') + '</span>' +
        '<div class="quest-row-body" title="' + escape(quest.text) + '">' +
            '<div class="quest-row-text">' + escape(quest.text) + '</div>' +
            '<div class="quest-row-info">' + (offered ? '' : '<span>' + quest.progress + '/' + quest.need + '</span>') +
                '<span>' + rewardText(quest.reward || {}) + '</span></div>' +
            (offered ? '' : '<div class="quest-row-bar"><div style="width:' + percent + '%"></div></div>') +
        '</div>' +
        (action || '') +
    '</div>';
}


function gatePlanRows(quest) {
    const selected = gatePlan.chosenKey(quest.room);

    return gatePlan.build(quest.room, list).map((item) =>
        '<button type="button" class="quest-seal-row' + (item.done ? ' done' : '') +
            (selected === item.key && !item.done ? ' selected' : '') + '"' +
            (item.done ? ' disabled' : '') + ' data-gate-room="' + escape(quest.room) + '" data-gate-plan="' + item.key + '">' +
            '<span class="quest-seal-icon">' + (item.done ? '✅' : item.icon) + '</span>' +
            '<span class="quest-seal-name">' + escape(item.name) + '</span>' +
            '<span class="quest-seal-text">' + escape(item.text) + '</span>' +
        '</button>').join('');
}


function gateCard(quest) {
    const plan = gatePlan.build(quest.room, list),
        ready = plan.every((item) => item.done);

    return '<div class="quest-card quest-active quest-gate">' +
        '<span class="quest-icon">🚪</span>' +
        '<div class="quest-body">' +
            '<b>Пройди через врата ' + escape(gatePlan.targetPhrase(quest.giver)) + '</b>' +
            '<div class="quest-gate-plan">' + gatePlanRows(quest) + '</div>' +
            (ready ? '<div class="quest-giver">Войди во врата и победи хранителя</div>' : '') +
            '<div class="quest-info"><span>' + escape(rewardText(quest.reward || {})) + '</span></div>' +
        '</div>' +
    '</div>';
}


function card(quest, action) {
    if (quest.kind === 'gate' && quest.state === 'active') return gateCard(quest);

    const percent = Math.round(100 * quest.progress / quest.need);

    return '<div class="quest-card quest-' + quest.state + '">' +
        (quest.mob ? '<canvas class="quest-mob" width="48" height="48" data-mob="' + escape(quest.mob) + '"></canvas>' :
            '<span class="quest-icon">' + (ICONS[quest.kind] || '📜') + '</span>') +
        '<div class="quest-body">' +
            '<b>' + escape(quest.text) + '</b>' +
            (giverLabel(quest) && (quest.state === 'active' || quest.state === 'done') ? '<div class="quest-giver">Сдать: ' + giverLabel(quest) + '</div>' : '') +
            (quest.state === 'offered' ? '' : '<div class="quest-bar"><div style="width:' + percent + '%"></div></div>') +
            '<div class="quest-info">' + (quest.state === 'offered' ? '' : '<span>' + quest.progress + ' / ' + quest.need + '</span>') +
                '<span>' + rewardText(quest.reward || {}) + '</span></div>' +
        '</div>' +
        (action || '') +
    '</div>';
}


// Задания этой недели: {done - сдано, ready - ждут сдачи, total, left - «3 д 5 ч»} или null
function weekInfo() {
    const quests = list.filter((quest) => quest.weekNow);
    if (!quests.length) return null;

    const hours = Math.max(0, Math.ceil((weekEnds - Date.now()) / 3600000)),
        days = Math.floor(hours / 24);

    return {
        done: quests.filter((quest) => quest.state === 'claimed').length,
        ready: quests.filter((quest) => quest.state === 'done').length,
        total: quests.length,
        left: (days ? days + ' д ' : '') + (hours % 24) + ' ч',
    };
}


function weekHtml() {
    const week = weekInfo();
    if (!week) return '';

    const allDone = week.done === week.total;

    return '<h4 class="quest-offers-title quest-week-title">На неделю <span>' + week.done + ' / ' + week.total + ' · обновятся через ' + week.left + '</span></h4>' +
        list.filter((quest) => quest.weekNow).sort((a, b) => a.week - b.week).map((quest) => card(quest, quest.state === 'done' ? claimButton(quest, canClaim && !!quest.id) :
            quest.state === 'claimed' ? '<span class="quest-claimed">✔ Сдано</span>' : '')).join('') +
        '<p class="inventory-hint">' + (allDone ? '🏆 Все задания недели сданы, эпическая вещь получена.' :
            '🏆 Сдай все три и получи эпическую вещь. Сдавать можно любому Профессору или Доктору.') + '</p>';
}


function render() {
    if (!isOpen()) return;

    backButton && (backButton.style.display = canClaim ? '' : 'none');

    if (!loaded) {
        content.innerHTML = '<p class="inventory-hint">Загрузка…</p>';
        return;
    }

    const ready = list.filter((quest) => quest.state === 'done' && !quest.week).sort((a, b) => a.id - b.id),
        taken = list.filter((quest) => quest.state === 'active' && !quest.week)
            .sort((a, b) => b.progress / b.need - a.progress / a.need || a.id - b.id),
        // Новые сверху: по времени закрытия, у старых записей - по порядку взятия
        closed = list.filter((quest) => quest.state === 'claimed' || quest.state === 'failed')
            .sort((a, b) => (b.closedAt || 0) - (a.closedAt || 0) || b.id - a.id);

    let html = '<div class="quest-tabs">' + TABS.map((it) => {
        const badge = it.id === 'current' ? (readyCount() ? '✔' + readyCount() : (taken.length || '')) : '';
        return '<button type="button" data-tab="' + it.id + '"' + (it.id === tab ? ' class="active"' : '') + '>' + it.label + (badge ? '<b>' + badge + '</b>' : '') + '</button>';
    }).join('') + '</div>';

    if (tab === 'current') {
        if (!canClaim && readyCount()) {
            html += '<p class="inventory-warning shop-away">Чтобы сдать, подойди к тому, кто дал задание.</p>';
        }

        if (sleepingCircle) {
            html += '<div class="quest-card quest-active"><span class="quest-icon">⭕</span><div class="quest-body">' +
                '<b>Пробуди круг</b><div class="quest-giver">Встань на круг камней у костра (' + escape(roomName(sleepingCircle)) + ')</div></div></div>';
        }

        html += ready.concat(taken).map((quest) => card(quest, quest.state === 'done' ?
            claimButton(quest, canClaim && !!quest.id && claimableHere(quest)) : '')).join('');

        if (!ready.length && !taken.length && !sleepingCircle) {
            html += '<p class="inventory-hint">Взятых заданий нет.</p>';
        }

        if (canClaim && offers.length) {
            html += '<h4 class="quest-offers-title">Можно взять</h4>' +
                offers.map((offer) => card(offer, '<button type="button" data-accept="' + escape(offer.key) + '">Взять</button>')).join('');
        }
        else if (!canClaim) {
            html += '<p class="inventory-hint">Задания выдают Профессор и Доктора. Подойди к одному из них. Начатое и не сделанное к концу суток считается проваленным.</p>';
        }

        if (canClaim && offerCooldownText()) {
            html += '<p class="inventory-hint">' + offerCooldownText() + '</p>';
        }

        html += weekHtml();
    }
    else {
        html += closed.map((quest) => card(quest, quest.state === 'claimed' ? '<span class="quest-claimed">✔ Сдано</span>' :
            '<span class="quest-failed-mark">✖ Провалено</span>')).join('');

        html += closed.length ? '<p class="inventory-hint">Хранятся последние сданные и проваленные задания.</p>' :
            '<p class="inventory-hint">Завершённых заданий пока нет.</p>';
    }

    content.innerHTML = html;

    // Кого убить - портрет моба
    content.querySelectorAll('canvas.quest-mob').forEach((canvas) => drawPreview(canvas, canvas.dataset.mob, render));
}


// Строк в трекере на телефоне: остальное сворачивается в «ещё N»
const TRACKER_LINES_TOUCH = 1,
    TRACKER_LINES_DESKTOP = 4,
    // Сколько секунд без изменений плашка остается яркой, потом бледнеет
    TRACKER_IDLE_MS = 6000;

let trackerIdleTimer = null;


function gateTracker(quest, bumped) {
    const rows = gatePlan.build(quest.room, list).map((item) =>
        '<div class="quest-seal-track' + (item.done ? ' done' : '') + '">' +
            '<span class="quest-seal-icon">' + (item.done ? '✅' : item.icon) + '</span>' +
            '<span class="quest-seal-name">' + escape(item.name) + '</span>' +
            '<span class="quest-seal-text">' + escape(item.done ? 'готово' : item.text) + '</span>' +
        '</div>').join('');

    return '<div class="quest-line quest-line-gate' + (bumped.has(quest.id) ? ' quest-line-bump' : '') + '">' +
        '<div class="quest-line-head"><span class="quest-line-text">🚪 Пройди через врата ' + escape(gatePlan.targetPhrase(quest.giver)) + '</span></div>' +
        '<div class="quest-gate-tracker">' + rows + '</div>' +
    '</div>';
}


function renderTracker(changes) {
    if (!tracker) return;

    const bumped = (changes && changes.bumped) || new Map(),
        touch = document.documentElement.classList.contains('touch');

    // Сверху то, что менялось позже всех (видно «собрал 12 из 40»); если перемен еще не было - выполненные, потом по близости к концу
    // Недельные - только когда по ним что-то произошло
    const active = current().filter((quest) => !quest.week || quest.state === 'done' || lastChange[quest.id])
        .sort((a, b) => (lastChange[b.id] || 0) - (lastChange[a.id] || 0) || (a.week || 0) - (b.week || 0) ||
        (b.state === 'done') - (a.state === 'done') ||
        b.progress / b.need - a.progress / a.need);

    tracker.style.display = active.length || sleepingCircle ? '' : 'none';

    // Изменилось - снова яркая, через TRACKER_IDLE_MS без перемен бледнеет, чтобы не мешать
    tracker.classList.remove('idle');
    clearTimeout(trackerIdleTimer);
    trackerIdleTimer = setTimeout(() => tracker.classList.add('idle'), TRACKER_IDLE_MS);

    // Строка спящего круга идет первой и занимает одно из мест
    const circleLine = sleepingCircle ? '<div class="quest-line"><div class="quest-line-head">' +
            '<span class="quest-line-text">⭕ Пробуди круг</span></div></div>' : '',
        shown = active.slice(0, (touch ? TRACKER_LINES_TOUCH : TRACKER_LINES_DESKTOP) - (sleepingCircle ? 1 : 0)),
        hidden = active.length - shown.length;

    tracker.innerHTML = circleLine + shown.map((quest) => {
        if (quest.kind === 'gate' && quest.state === 'active') return gateTracker(quest, bumped);

        const done = quest.state === 'done',
            percent = Math.min(100, Math.round(100 * quest.progress / quest.need));

        return '<div class="quest-line' + (done ? ' quest-line-done' : '') + (bumped.has(quest.id) ? ' quest-line-bump' : '') + '">' +
            '<div class="quest-line-head"><span class="quest-line-text">' + escape(quest.text) + '</span>' +
            (bumped.has(quest.id) ? '<i class="quest-line-delta">+' + bumped.get(quest.id) + '</i>' : '') +
            '<b>' + (done ? '✔' : quest.progress + '/' + quest.need) + '</b></div>' +
            (done ? '<div class="quest-line-hint">Сдай ' + (giverLabel(quest) || 'Профессору или Доктору') + '</div>' :
                '<div class="quest-line-bar"><div style="width:' + percent + '%"></div></div>') +
        '</div>';
    }).join('') + (hidden > 0 ? '<div class="quest-line-more">и ещё ' + hidden + '</div>' : '');
}
