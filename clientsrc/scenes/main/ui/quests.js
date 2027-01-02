import events from "../../../events";
import {addTab, open as openSide, isOpen as isSideOpen, setBadges} from "./side";
import {setQuestsReady, setCaveQuests} from "../unit";
import {drawPreview} from "./preview";
import {getCurrentRoom} from "./world";
import {roomName, ROOM_NAMES} from "./roomname";
import gatePlan from "../gate_plan";
import {questGiverName} from "../names";
import {itemName, RARITY_NAMES} from "./inventory";

/**
 * Задания (этап 7б): вкладка панели героя показывает взятые и завершенные; новые берутся только в разговоре
 * с квестодателем (dialog.js). Сдать можно, пока он рядом. Трекер на экране - на ПК, пока панель закрыта
 */
export default {start, stop, update, open: show, readyCount, offerCount, subscribe, list: () => list, fillGiver, bindActions, resetDetail, setSleepingCircle, week: weekInfo};

const panel = document.getElementById('side-tab-quests'),
    content = document.getElementById('quests-content'),
    tracker = document.getElementById('quest-tracker');

const ICONS = {kill: '⚔️', killAny: '⚔️', collect: '🦴', coins: '🪙', reach: '🧭', dungeon: '🕳️', commander: '👑', rank: '⭐', gate: '🚪', merge: '✨', elite: '★', claims: '📜', caves: '🕳️', sharpen: '🗡️'};

// Задания без предела (старые, объединение вещей) собираются в отдельную группу
const GROUP_OTHER = '__other',
    ROOM_ORDER = Object.keys(ROOM_NAMES);

// Вкладки: текущие (сверху выполненные, ждущие сдачи; затем взятые; затем то, что можно взять) и завершенные (сданные и проваленные)
const TABS = [
    {id: 'current', label: 'Текущие'},
    {id: 'closed', label: 'Завершённые'},
];

let started = false,
    tab = 'current',
    // Фильтр по пределу: 'all', id комнаты или GROUP_OTHER
    regionFilter = 'all',
    // Раскрытые группы пределов: id -> true/false; по умолчанию раскрыт текущий предел
    groupOpen = {},
    loaded = false,
    list = [],
    offers = [],
    // Прошлые значения заданий (id -> {state, progress}): по ним видим, что изменилось, и подсвечиваем
    seen = null,
    // Когда задание менялось в последний раз (id -> мс): в трекере сверху те, где что-то произошло позже всех
    lastChange = {},
    canClaim = false,
    // Открытая карточка задания в окне квестодателя: 'offer:<key>' или 'quest:<id>'
    giverDetail = null,
    giverElement = null,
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

content && content.addEventListener('click', (e) => {
    const tabButton = e.target.closest('button[data-tab]');
    if (tabButton) {
        tab = tabButton.dataset.tab;
        render();
        return;
    }

    const regionButton = e.target.closest('button[data-quest-region]');
    if (regionButton) {
        const region = regionButton.dataset.questRegion;
        if (region === 'all') regionFilter = 'all';
        else if (regionFilter === region) regionFilter = 'all';
        else {
            regionFilter = region;
            groupOpen[region] = true;
        }
        render();
        return;
    }

    const groupButton = e.target.closest('button[data-quest-group]');
    if (groupButton) {
        groupOpen[groupButton.dataset.questGroup] = !groupButton.classList.contains('open');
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
        giverDetail = null;
        events.add('quest-accept', accept.dataset.accept);
        return;
    }

    const button = e.target.closest('button[data-claim]');
    if (!button || button.disabled) return;
    button.disabled = true;
    giverDetail = null;
    events.add('quest-claim', +button.dataset.claim);
}


function resetDetail() {
    giverDetail = null;
}


/**
 * Клик по строке задания открывает его карточку с описанием и кнопкой; «Назад» возвращает к списку
 */
function bindActions(element) {
    giverElement = element;
    element.addEventListener('click', (e) => {
        const back = e.target.closest('[data-quest-back]');
        if (back) {
            giverDetail = null;
            fillGiver(element);
            return;
        }

        const opener = e.target.closest('[data-quest-open]');
        if (opener) {
            giverDetail = opener.dataset.questOpen;
            fillGiver(element);
            return;
        }

        onAction(e);
    }, false);
}


function detailCard(quest, action, locked) {
    const icon = locked ? '🔒' : (ICONS[quest.kind] || '📜'),
        progress = quest.state === 'offered' || quest.state === 'active' || quest.state === 'done' ?
            '<span>' + quest.progress + ' / ' + quest.need + '</span>' : '',
        reward = rewardText(quest.reward || {}),
        // У квестодателя выполненное задание показывает текст после выполнения; название то же
        desc = quest.state === 'done' && quest.doneDesc ? quest.doneDesc : quest.desc;

    return '<div class="quest-detail">' +
        '<button type="button" class="quest-detail-back" data-quest-back>‹ Назад</button>' +
        '<div class="quest-detail-head"><span class="quest-detail-icon">' + icon + '</span><b>' + escape(quest.text) + '</b></div>' +
        (desc ? '<p class="quest-detail-desc">' + escape(desc) + '</p>' : '') +
        '<div class="quest-detail-info">' + progress + (reward ? '<span>' + reward + '</span>' : '') + '</div>' +
        (locked ? '<div class="quest-detail-lock">🔒 ' + escape(locked) + '</div>' : '') +
        (action || '') +
    '</div>';
}


/**
 * Задания для окна разговора с квестодателем: список и карточка выбранного задания
 */
function fillGiver(element) {
    if (!loaded) {
        element.innerHTML = '<p class="inventory-hint">Загрузка…</p>';
        return;
    }

    if (giverDetail && giverDetail.startsWith('offer:')) {
        const offer = offers.find((it) => it.key === giverDetail.slice(6));
        if (offer) {
            const action = offer.locked ? '<button type="button" class="quest-detail-action" disabled>Взять</button>' :
                '<button type="button" class="quest-detail-action" data-accept="' + escape(offer.key) + '">Взять</button>';
            element.innerHTML = detailCard(offer, action, offer.locked);
            element.scrollTop = 0;
            return;
        }
        giverDetail = null;
    }

    if (giverDetail && giverDetail.startsWith('quest:')) {
        const id = +giverDetail.slice(6),
            quest = list.find((it) => it.id === id && ((it.state === 'done' && claimableHere(it)) ||
                (it.state === 'active' && it.giver === getCurrentRoom())));
        if (quest) {
            const action = quest.state === 'done' ?
                '<button type="button" class="quest-detail-action" data-claim="' + quest.id + '"' + (quest.id ? '' : ' disabled') + '>Сдать</button>' : '';
            element.innerHTML = detailCard(quest, action, null);
            element.scrollTop = 0;
            return;
        }
        giverDetail = null;
    }

    // Взятые у него, то, что можно сдать ему и взять у него
    const taken = list.filter((quest) => quest.state === 'active' && quest.giver === getCurrentRoom()).sort((a, b) => a.id - b.id),
        ready = list.filter((quest) => quest.state === 'done' && claimableHere(quest)).sort((a, b) => a.id - b.id),
        available = offers.filter((offer) => !offer.locked),
        locked = offers.filter((offer) => offer.locked);

    let html = '';
    if (taken.length) {
        html += '<h4 class="quest-section-title">Взято <span class="quest-section-count">' + taken.length + '</span></h4>' +
            taken.map((quest) => row(quest, 'quest:' + quest.id)).join('');
    }

    if (ready.length) {
        html += '<h4 class="quest-section-title">Сдать <span class="quest-section-count">' + ready.length + '</span></h4>' +
            ready.map((quest) => row(quest, 'quest:' + quest.id)).join('');
    }

    if (available.length) {
        html += '<h4 class="quest-section-title">Можно взять <span class="quest-section-count">' + available.length + '</span></h4>' +
            available.map((offer) => row(offer, 'offer:' + offer.key)).join('');
    }

    if (locked.length) {
        html += '<h4 class="quest-section-title">Дальше по цепочке</h4>' +
            locked.map((offer) => row(offer, 'offer:' + offer.key)).join('');
    }

    if (offerCooldownText()) html += '<p class="inventory-hint">' + offerCooldownText() + '</p>';

    if (!html) html = '<p class="inventory-hint">Нечего сдавать и новых заданий нет. Загляни позже.</p>';

    element.innerHTML = html;
}


addTab('quests', () => {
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
    list = [];
    offers = [];
    canClaim = false;
    limit = {claims: 0, nextAt: 0};
    regionFilter = 'all';
    groupOpen = {};
    sleepingCircle = null;
    if (limitTimer) {
        clearInterval(limitTimer);
        limitTimer = null;
    }
    setQuestsReady(false);
    setCaveQuests([]);
    setBadges('quests', []);
    clearTimeout(trackerIdleTimer);
    clearTimeout(trackerHideTimer);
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


// «Яромиру (Срединье)» - кому сдавать; null, если любому
function giverLabel(quest) {
    if (!quest.giver) return null;
    return questGiverName(quest.giver, 1) + ' (' + roomName(quest.giver) + ')';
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
    setQuestsReady(readyCount() > 0);
    setCaveQuests(list);
    showBadges();
    scheduleLimitTimer();
    render();
    renderTracker(changes);
    changes.done.forEach(showDoneBanner);
    listeners.forEach((fn) => fn());
}


// Кружки на панели: зеленый - выполнено, не сдано; желтый - взято
function showBadges() {
    setBadges('quests', [
        {kind: 'ready', count: readyCount()},
        {kind: 'active', count: list.filter((quest) => quest.state === 'active' && !quest.week).length},
    ]);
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

    banner.innerHTML = '<b>✔ ' + (quest.week ? 'Недельное задание' : 'Задание') + ' выполнено</b><span>' + escape(quest.text) + '</span><em>Сдай ' + (giverLabel(quest) || 'квестодателю') + '</em>';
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
    if (reward.item) {
        if (typeof reward.item === 'object') {
            const rarity = RARITY_NAMES[reward.item.rarity];
            parts.push('🎁 ' + itemName(reward.item) + (rarity && reward.item.rarity !== 'common' ? ' (' + rarity + ')' : ''));
        }
        else parts.push(reward.rarity ? '🎁 редкая вещь' : '🎁 вещь');
    }
    return parts.join(' · ');
}


// Компактная строка задания для окна разговора: иконка, текст, прогресс или причина блокировки; клик открывает карточку
function row(quest, open) {
    const offered = quest.state === 'offered',
        locked = !!quest.locked,
        percent = Math.min(100, Math.round(100 * quest.progress / quest.need)),
        info = locked ? '<span class="quest-row-lock">' + escape(quest.locked) + '</span>' :
            (offered ? '' : '<span>' + quest.progress + '/' + quest.need + '</span>') +
            '<span>' + rewardText(quest.reward || {}) + '</span>';

    return '<div class="quest-row quest-' + quest.state + (locked ? ' quest-locked' : '') + (open ? ' quest-row-open' : '') + '"' +
        (open ? ' role="button" tabindex="0" data-quest-open="' + escape(open) + '"' : '') + '>' +
        '<span class="quest-row-icon">' + (locked ? '🔒' : (ICONS[quest.kind] || '📜')) + '</span>' +
        '<div class="quest-row-body" title="' + escape(quest.text) + '">' +
            '<div class="quest-row-text">' + escape(quest.text) + '</div>' +
            '<div class="quest-row-info">' + info + '</div>' +
            (offered || locked ? '' : '<div class="quest-row-bar"><div style="width:' + percent + '%"></div></div>') +
        '</div>' +
        (open ? '<span class="quest-row-arrow">›</span>' : '') +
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


function circleCard(quest) {
    return '<div class="quest-card quest-active"><span class="quest-icon">⭕</span><div class="quest-body">' +
        '<b>Пробуди круг</b><div class="quest-giver">Встань на круг камней у костра (' + escape(roomName(quest.room)) + ')</div></div></div>';
}


function card(quest, action) {
    if (quest.kind === 'circle') return circleCard(quest);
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
            '🏆 Сдай все три и получи эпическую вещь. Сдавать можно любому квестодателю.') + '</p>';
}


function questRegion(quest) {
    return quest.room || GROUP_OTHER;
}


function regionLabel(region) {
    return region === GROUP_OTHER ? 'Общие' : roomName(region);
}


// Порядок групп: текущий предел первым, остальные - по цепочке пределов, общие - в конце
function regionRank(region, currentRoom) {
    if (region === currentRoom) return -1;
    if (region === GROUP_OTHER) return 9999;

    const index = ROOM_ORDER.indexOf(region);
    return index >= 0 ? index : 1000;
}


function questOrder(a, b) {
    return (b.state === 'done') - (a.state === 'done') || b.progress / b.need - a.progress / a.need || a.id - b.id;
}


function groupQuests(quests, currentRoom) {
    const map = new Map();

    quests.forEach((quest) => {
        const region = questRegion(quest);
        if (!map.has(region)) map.set(region, []);
        map.get(region).push(quest);
    });

    return [...map.entries()]
        .sort((a, b) => regionRank(a[0], currentRoom) - regionRank(b[0], currentRoom))
        .map(([region, items]) => ({region, items: items.slice().sort(questOrder)}));
}


function regionChips(groups, currentRoom) {
    const total = groups.reduce((sum, group) => sum + group.items.length, 0),
        chip = (region, label, count, here) =>
            '<button type="button" class="quest-region-chip' + (here ? ' here' : '') + (regionFilter === region ? ' active' : '') +
                '" data-quest-region="' + escape(region) + '">' + escape(label) + '<b>' + count + '</b></button>';

    return '<div class="quest-regions">' + chip('all', 'Все', total, false) +
        groups.map((group) => chip(group.region, (group.region === currentRoom ? '📍 ' : '') + regionLabel(group.region),
            group.items.length, group.region === currentRoom)).join('') +
    '</div>';
}


function groupIsOpen(region, isCurrent, hasCurrent, first) {
    if (groupOpen[region] !== undefined) return groupOpen[region];
    return regionFilter !== 'all' || isCurrent || (!hasCurrent && first);
}


function groupHeader(group, currentRoom, hasCurrent, first) {
    const isCurrent = group.region === currentRoom,
        open = groupIsOpen(group.region, isCurrent, hasCurrent, first),
        ready = group.items.filter((quest) => quest.state === 'done').length;

    return '<button type="button" class="quest-group-head' + (open ? ' open' : '') + (isCurrent ? ' here' : '') +
        '" data-quest-group="' + escape(group.region) + '">' +
        '<span class="quest-group-arrow">' + (open ? '▾' : '▸') + '</span>' +
        '<span class="quest-group-name">' + (isCurrent ? '📍 ' : '') + escape(regionLabel(group.region)) + '</span>' +
        (isCurrent ? '<span class="quest-group-here">здесь</span>' : '') +
        '<span class="quest-group-meta">' + (ready ? '<b class="quest-group-ready">✔' + ready + '</b>' : '') +
            '<span class="quest-group-count">' + group.items.length + '</span></span>' +
    '</button>';
}


function questCardHtml(quest) {
    if (quest.kind === 'circle') return circleCard(quest);
    return card(quest, quest.state === 'done' ? claimButton(quest, canClaim && !!quest.id && claimableHere(quest)) : '');
}


function render() {
    if (!isOpen()) return;

    if (!loaded) {
        content.innerHTML = '<p class="inventory-hint">Загрузка…</p>';
        return;
    }

    const currentRoom = getCurrentRoom(),
        ready = list.filter((quest) => quest.state === 'done' && !quest.week).sort((a, b) => a.id - b.id),
        taken = list.filter((quest) => quest.state === 'active' && !quest.week)
            .sort((a, b) => b.progress / b.need - a.progress / a.need || a.id - b.id),
        // Новые сверху: по времени закрытия, у старых записей - по порядку взятия
        closed = list.filter((quest) => quest.state === 'claimed' || quest.state === 'failed')
            .sort((a, b) => (b.closedAt || 0) - (a.closedAt || 0) || b.id - a.id),
        items = ready.concat(taken);

    if (sleepingCircle) {
        items.push({id: -1, kind: 'circle', room: sleepingCircle, state: 'active', progress: 0, need: 1});
    }

    const groups = groupQuests(items, currentRoom),
        hasCurrent = groups.some((group) => group.region === currentRoom);

    if (regionFilter !== 'all' && !groups.some((group) => group.region === regionFilter)) regionFilter = 'all';

    let html = '<div class="quest-tabs">' + TABS.map((it) => {
        const badge = it.id === 'current' ? (readyCount() ? '✔' + readyCount() : (taken.length || '')) : '';
        return '<button type="button" data-tab="' + it.id + '"' + (it.id === tab ? ' class="active"' : '') + '>' + it.label + (badge ? '<b>' + badge + '</b>' : '') + '</button>';
    }).join('') + '</div>';

    if (tab === 'current') {
        if (!canClaim && readyCount()) {
            html += '<p class="inventory-warning shop-away">Чтобы сдать, подойди к тому, кто дал задание.</p>';
        }

        if (groups.length > 1) {
            const shown = groups.filter((group) => regionFilter === 'all' || group.region === regionFilter);

            html += regionChips(groups, currentRoom);
            shown.forEach((group, index) => {
                const open = groupIsOpen(group.region, group.region === currentRoom, hasCurrent, index === 0);

                html += groupHeader(group, currentRoom, hasCurrent, index === 0);
                if (open) html += group.items.map(questCardHtml).join('');
            });
        }
        else if (groups.length === 1) {
            html += groups[0].items.map(questCardHtml).join('');
        }

        if (!groups.length) {
            html += '<p class="inventory-hint">Взятых заданий нет.</p>';
        }

        if (canClaim && offers.length) {
            html += '<p class="inventory-hint">Чтобы взять новое задание, поговори с квестодателем.</p>';
        }
        else if (!canClaim) {
            html += '<p class="inventory-hint">Задания выдают квестодатели в уделах. Подойди к одному из них.</p>';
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
    TRACKER_IDLE_MS = 6000,
    // На телефоне после этого плашка прячется совсем, пока прогресс снова не изменится
    TRACKER_HIDE_MS = 10000;

let trackerIdleTimer = null,
    trackerHideTimer = null;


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
    clearTimeout(trackerHideTimer);
    trackerIdleTimer = setTimeout(() => tracker.classList.add('idle'), TRACKER_IDLE_MS);
    if (touch && (active.length || sleepingCircle)) {
        trackerHideTimer = setTimeout(() => tracker.style.display = 'none', TRACKER_HIDE_MS);
    }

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
            (done ? '<div class="quest-line-hint">Сдай ' + (giverLabel(quest) || 'квестодателю') + '</div>' :
                '<div class="quest-line-bar"><div style="width:' + percent + '%"></div></div>') +
        '</div>';
    }).join('') + (hidden > 0 ? '<div class="quest-line-more">и ещё ' + hidden + '</div>' : '');
}
