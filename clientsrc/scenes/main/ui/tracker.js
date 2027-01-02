/**
 * Трекер ошибок и доработок: кнопка 🐞 поверх всех окон. Писать может любой вошедший, снимок экрана
 * прикладывается сам. Владельцу ещё «Проверить» и «Сейчас» (права решает сервер), управление задачами - на tracker.html
 */
import {domToCanvas} from 'modern-screenshot';
import events from "../../../events";
import {isTouchDevice} from "../touch";
import {register} from "./modal";

export default {start, getState, setState};

const TABS = {new: 'Сообщить', check: 'Проверить', now: 'Сейчас'},
    NO_CHANGES = {answer: '💬 ответ, без правок', empty: '⚠️ без правок'},
    KINDS = {bug: '🐞 Ошибка', idea: '💡 Доработка'},
    STATUSES = {new: 'Новая', queued: 'В очереди', work: 'В работе', check: 'Проверить', done: 'Готово', declined: 'Отклонена'},
    MACHINES = {A: 'Машина A', B: 'Машина B', C: 'Машина C'},
    DOING = {task: 'работает над', stopping: 'останавливает', publish: 'деплоит', rollback: 'откатывает'},
    ACTIVE = ['queued', 'running', 'stopping', 'publishing', 'deploy', 'undeploy'],
    PAGE = 'tracker.html',
    // Сколько задач показывать за раз
    PORTION = 15,
    BALANCE_LOW = 10,
    UNDO_TIME = 8000,
    TEXT_MAX = 2000,
    SHOT_MAX = 500 * 1024,
    SHOT_SIDE = 1600,
    SHOTS = 3,
    CLOSE_TIME = 1500,
    // Снимок не сохранился: сообщение длиннее
    CLOSE_TIME_FAILED = 3500;

let button = null,
    panel = null,
    content = null,
    backdrop = null,
    swallowKeyup = false,
    owner = false,
    busy = false,
    sending = false,
    tab = 'new',
    kind = 'bug',
    limit = PORTION,
    tasks = [],
    machines = [],
    stuck = 0,
    balance = null,
    openedTask = null,
    accepted = null,
    draft = '',
    // Куда отправить снимок: null - новая задача, {id} - к существующей, id пуст - ещё выбираем
    target = null,
    search = '',
    closeTimer = null,
    refresh = null,
    // {blob, url, auto}
    shots = [];

const images = new Map(),
    // Полученные комментарии: номер -> комментарий
    comments = new Map();


function start() {
    if (button) return;

    button = element('button', 'tracker-button', '🐞');
    button.type = 'button';
    button.title = isTouchDevice ? 'Сообщить об ошибке' : 'Сообщить об ошибке (B)';
    button.style.display = 'none';
    button.addEventListener('click', open, false);

    backdrop = element('div', 'tracker-backdrop');
    backdrop.style.display = 'none';
    for (const type of ['mousedown', 'mouseup', 'touchstart', 'touchend', 'pointerdown', 'pointerup', 'wheel']) {
        backdrop.addEventListener(type, (e) => e.stopPropagation(), false);
    }
    // Клик мимо окна ничего не закрывает: в трекере вводят текст, его нельзя терять
    backdrop.addEventListener('click', (e) => {
        e.stopPropagation();
        e.preventDefault();
    }, false);

    panel = element('div', 'tracker-panel');
    panel.id = 'tracker-panel';
    panel.style.display = 'none';

    // Клики и клавиши трекера не должны доходить до игры и закрывать окна
    for (const node of [button, panel]) {
        for (const type of ['mousedown', 'mouseup', 'click', 'touchstart', 'touchend', 'pointerdown', 'pointerup', 'keydown']) {
            node.addEventListener(type, (e) => e.stopPropagation(), false);
        }
    }
    panel.addEventListener('keyup', (e) => {
        if (e.key !== 'Escape') return;
        e.stopPropagation();
        requestClose();
    }, false);

    document.body.appendChild(button);
    document.body.appendChild(backdrop);
    document.body.appendChild(panel);

    document.addEventListener('keydown', onHotkey, false);
    document.addEventListener('paste', onPaste, false);
    // Пока окно открыто, оно как модалка: фон и чужие горячие клавиши не срабатывают
    window.addEventListener('keydown', onModalKeydown, true);
    window.addEventListener('keyup', onModalKeyup, true);

    events.on('logged', (eventName, type) => {
        if (type !== 'success') return;
        events.request('tracker', {action: 'info'}).then((info) => {
            owner = !!info.owner;
            button.style.display = info.enabled ? '' : 'none';
        });
    });

    // Сервер снова ждет вход: прошлые права не действуют
    events.on('server', (eventName, type) => {
        if (type !== 'hello') return;
        button.style.display = 'none';
        close();
    });

    // Исполнитель, деплой или владелец изменили задачу: перечитываем открытый список
    events.on('tracker-changed', () => scheduleRefresh());
}


function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}


function control(text, onClick, className) {
    const node = element('button', className, text);
    node.type = 'button';
    node.addEventListener('click', onClick, false);
    return node;
}


const isOpen = () => panel.style.display !== 'none';

register('tracker', () => requestClose());


function isTypingInPanel(target) {
    return !!(target && target.closest && target.closest('#tracker-panel') &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable));
}


function onModalKeydown(e) {
    // Повтор Escape, пока клавиша ещё не отпущена, тоже не должен доходить до игры
    if (swallowKeyup && (e.key === 'Escape' || e.code === 'Escape')) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        return;
    }
    if (!isOpen()) return;

    if (e.key === 'Escape' || e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        swallowKeyup = true;
        requestClose();
        return;
    }
    // В поле трекера печатаем как обычно, остальные клавиши игры и окон не пропускаем
    if (isTypingInPanel(e.target)) return;

    e.stopPropagation();
    e.stopImmediatePropagation();
}


function onModalKeyup(e) {
    if (swallowKeyup) {
        e.stopPropagation();
        e.stopImmediatePropagation();
        if (e.key === 'Escape' || e.code === 'Escape') swallowKeyup = false;
        return;
    }
    if (!isOpen() || isTypingInPanel(e.target)) return;

    e.stopPropagation();
    e.stopImmediatePropagation();
}


function onHotkey(e) {
    if (e.code !== 'KeyB' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (button.style.display === 'none' || isOpen()) return;

    e.preventDefault();
    open();
}


async function open() {
    if (isOpen()) return close();
    if (busy) return;

    // Снимаем до открытия окна, чтобы оно не закрыло собой то, о чем пишем
    let auto = null;
    if (shots.length < SHOTS) {
        busy = true;
        button.classList.add('busy');
        auto = await capture().catch((err) => {
            console.log('Снимок экрана не получился', err);
            return null;
        });
        busy = false;
        button.classList.remove('busy');
    }

    // Прошлый автоснимок уже не нужен, картинки владельца - не для чужой учётки
    shots = shots.filter((shot) => owner && !shot.auto);
    if (auto && shots.length < SHOTS) shots.unshift(Object.assign(auto, {auto: true}));

    tab = 'new';
    show();
    if (owner) load();
}


// Картинки в памяти страницы: после перезагрузки останется только текст
function getState() {
    return panel && (isOpen() || draft) ? {open: isOpen(), tab, kind, draft, openedTask, target} : null;
}


function setState(state) {
    if (!panel) return;

    ({kind, draft, openedTask, target = null} = state);
    if (!state.open) return;

    tab = ['check', 'now'].includes(state.tab) ? state.tab : 'new';
    show();

    // Права могли еще не прийти: спросим, потом покажем нужное
    events.request('tracker', {action: 'info'}).then((info) => {
        if (!isOpen() || !info.ok) return;
        owner = !!info.owner;
        if (!owner) {
            tab = 'new';
            target = null;
        }
        render();
        if (owner) load();
    });
}


function show() {
    panel.style.display = 'block';
    backdrop && (backdrop.style.display = 'block');
    render();
}


// Есть ли несохранённые данные: текст в новой задаче, картинки или комментарий в списке
function hasUnsaved() {
    if (!isOpen()) return false;
    // Автоснимок экрана при открытии - не введённые данные: его удалить не жалко
    if (tab === 'new' && (draft.trim() || shots.some((shot) => !shot.auto))) return true;
    return [...panel.querySelectorAll('textarea')].some((node) => node.value.trim());
}


// Закрытие по действию игрока: с введёнными данными сначала спрашиваем
function requestClose() {
    if (hasUnsaved() && !window.confirm('Закрыть трекер? Введённые данные будут потеряны')) return;
    close();
}


function close() {
    if (!panel) return;
    clearTimeout(closeTimer);
    document.querySelector('.tracker-preview')?.remove();
    panel.style.display = 'none';
    backdrop && (backdrop.style.display = 'none');
}


async function capture() {
    const width = window.innerWidth,
        height = window.innerHeight,
        canvas = await domToCanvas(document.body, {
            width,
            height,
            scale: Math.min(1, SHOT_SIDE / Math.max(width, height)),
            backgroundColor: '#000000',
            font: false,
            timeout: 5000,
            debug: !!window.TRACKER_DEBUG,
            // Скрытое не видно на снимке, а его картинки без адреса держат снимок до таймаута
            filter: (node) => node !== button && node !== panel && node.type !== 'password' &&
                !(node instanceof Element && getComputedStyle(node).display === 'none'),
        });

    return toShot(canvas);
}


// Картинку любого размера и формата - в JPEG не больше лимита сервера
async function toShot(source) {
    let side = SHOT_SIDE;

    while (side >= 400) {
        const scale = Math.min(1, side / Math.max(source.width, source.height)),
            canvas = document.createElement('canvas');

        canvas.width = Math.max(1, Math.round(source.width * scale));
        canvas.height = Math.max(1, Math.round(source.height * scale));

        const context = canvas.getContext('2d');
        context.fillStyle = '#000';
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(source, 0, 0, canvas.width, canvas.height);

        for (const quality of [0.85, 0.7, 0.55]) {
            const blob = await new Promise((done) => canvas.toBlob(done, 'image/jpeg', quality));
            if (blob && blob.size <= SHOT_MAX) return {blob, url: URL.createObjectURL(blob)};
        }
        side = Math.round(side * 0.75);
    }

    throw new Error('Картинка не сжимается');
}


async function addFiles(files) {
    for (const file of files) {
        if (!file.type.startsWith('image/') || shots.length >= SHOTS) continue;
        try {
            const bitmap = await createImageBitmap(file);
            shots.push(await toShot(bitmap));
            bitmap.close();
        }
        catch (e) {
            status('Не удалось прочитать картинку', true);
        }
    }
    renderShots();
}


function onPaste(e) {
    if (!owner || !isOpen() || tab !== 'new' || !e.clipboardData) return;

    const files = [...e.clipboardData.items].filter((item) => item.kind === 'file').map((item) => item.getAsFile()).filter(Boolean);
    if (!files.length) return;

    e.preventDefault();
    addFiles(files);
}


function render() {
    panel.textContent = '';

    const head = element('header', 'tracker-head');
    if (owner) {
        head.classList.add('tabs');
        Object.keys(TABS).forEach((name) => {
            const node = control('', () => select(name), 'tracker-tab' + (tab === name ? ' active' : ''));
            node.dataset.tab = name;
            head.appendChild(node);
        });
    }
    else {
        head.appendChild(element('b', '', 'Сообщить об ошибке'));
    }
    head.appendChild(control('✕', requestClose, 'tracker-close'));
    panel.appendChild(head);
    renderCounts();

    // Прокручивается только содержимое под шапкой: крестик и вкладки всегда видны
    content = element('div', 'tracker-body');
    panel.appendChild(content);

    ({new: renderForm, check: renderCheck, now: renderNow})[tab]();
}


// Числа на вкладках: сколько задач проверить и сколько ждут владельца
function renderCounts() {
    const counts = {check: toCheck().length, now: tasks.filter((task) => readyDeploy(task) || !closed(task) && ['waiting', 'failed'].includes(task.run?.state)).length};
    panel.querySelectorAll('.tracker-tab').forEach((node) => {
        const name = node.dataset.tab;
        node.textContent = TABS[name];
        if (counts[name]) node.appendChild(element('span', 'tracker-count', String(counts[name])));
    });
}


// Выбор одного из вариантов с подписью, чтобы не путать с кнопками действий
function choice(title, options, value, onChange) {
    const row = element('div', 'tracker-row'),
        box = element('div', 'tracker-choice');
    Object.entries(options).forEach(([name, label]) => box.appendChild(control(label, (e) => {
        for (const node of box.children) node.classList.toggle('active', node === e.currentTarget);
        onChange(name);
    }, name === value ? 'active' : '')));
    row.appendChild(element('span', 'tracker-label', title));
    row.appendChild(box);
    return row;
}


function select(name) {
    tab = name;
    limit = PORTION;
    render();
    if (name !== 'new' || target) load();
}


function renderForm() {
    if (owner) {
        content.appendChild(choice('Куда', {new: 'Новая задача', old: 'К существующей'}, target ? 'old' : 'new',
            (name) => setTarget(name === 'new' ? null : target || {id: null})));
    }
    if (owner && target) {
        content.appendChild(element('div', 'tracker-target'));
        renderTarget();
        if (!target.id) {
            content.appendChild(element('div', 'tracker-status'));
            return;
        }
    }

    if (!target) content.appendChild(choice('Тип', KINDS, kind, (name) => kind = name));

    const text = element('textarea', 'tracker-text');
    text.maxLength = TEXT_MAX;
    text.rows = 5;
    text.placeholder = target ? 'Комментарий (можно только снимок)' : 'Что случилось или что доработать';
    text.value = draft;
    text.addEventListener('input', () => draft = text.value, false);
    content.appendChild(text);

    content.appendChild(element('div', 'tracker-shots'));

    if (owner) {
        const add = element('label', 'tracker-file', '📎 Добавить картинку'),
            input = element('input');
        input.type = 'file';
        input.accept = 'image/*';
        input.multiple = true;
        input.addEventListener('change', () => addFiles([...input.files]), false);
        add.appendChild(input);
        content.appendChild(add);

        if (!isTouchDevice) content.appendChild(element('div', 'tracker-note', 'Скриншот из буфера - Ctrl+V / Cmd+V'));
    }
    renderShots();

    const send = element('div', 'tracker-row');
    if (target) targetActions(send);
    else send.appendChild(control('Отправить', submit, 'tracker-send'));
    content.appendChild(send);
    content.appendChild(element('div', 'tracker-status'));

    if (!isTouchDevice) text.focus();
}


function setTarget(value) {
    target = value;
    search = '';
    render();
    if (target) load();
}


// Выбор задачи: поиск или то, что скорее всего проверяют сейчас
function renderTarget() {
    const box = panel.querySelector('.tracker-target');
    if (!box) return;
    box.textContent = '';

    const task = target.id && tasks.find((item) => item.id === target.id);
    if (target.id) {
        const row = element('div', 'tracker-row'),
            title = element('div', 'tracker-chosen');
        title.appendChild(task ? taskHead(task, true) : element('b', 'tracker-number', '№' + target.id));
        if (task) {
            title.appendChild(element('span', '', task.title || task.text));
            if (task.title) title.appendChild(element('span', 'tracker-about', task.text));
        }
        row.appendChild(title);
        row.appendChild(control('Другая', () => setTarget({id: null})));
        box.appendChild(row);
        return;
    }

    const input = element('input', 'tracker-text'),
        list = element('div', 'tracker-list'),
        fill = () => {
            list.textContent = '';
            const found = candidates();
            found.forEach((item) => {
                const node = control('', () => setTarget({id: item.id}), 'tracker-title');
                node.appendChild(taskHead(item, true));
                node.appendChild(element('span', '', item.title || item.text));
                list.appendChild(node);
            });
            if (!found.length) list.appendChild(element('div', 'tracker-note', tasks.length ? 'Ничего не найдено' : 'Загружаю…'));
        };
    input.type = 'search';
    input.placeholder = 'Номер или слова из задачи';
    input.value = search;
    input.addEventListener('input', () => {
        search = input.value;
        fill();
    }, false);
    box.appendChild(input);
    box.appendChild(list);
    fill();
}


function candidates() {
    const words = search.trim().toLowerCase(),
        order = {check: 0, work: 1},
        fits = (task) => words ? ('№' + task.id + ' ' + (task.title || '') + ' ' + task.text).toLowerCase().includes(words) : !closed(task);

    return tasks.filter(fits)
        .sort((a, b) => (words === String(b.id)) - (words === String(a.id)) || (order[a.status] ?? 2) - (order[b.status] ?? 2) || b.updatedTs - a.updatedTs)
        .slice(0, words ? 20 : 8);
}


// Вернуть можно готовую и закрытую, исполнителю - то, что он ведёт
function targetActions(box) {
    const task = tasks.find((item) => item.id === target.id);
    if (!task) return;

    const state = task.run && task.run.state,
        deploying = ['stopping', 'publishing', 'deploy', 'undeploy'].includes(state),
        ready = task.status === 'check' || closed(task);

    box.appendChild(control('Добавить', () => submitTo(task, 'comment'), ready || state ? '' : 'tracker-send'));
    if (deploying) return;
    if (ready) box.appendChild(control('Вернуть с замечанием', () => submitTo(task, ['check', 'published'].includes(state) ? 'run-message' : 'status'), 'tracker-send'));
    else if (state) box.appendChild(control('Исполнителю', () => submitTo(task, 'run-message'), 'tracker-send'));
}


async function submitTo(task, name) {
    const text = draft.trim();
    if (sending) return;
    if (!text && !shots.length) return status('Напишите комментарий или приложите снимок', true);
    if (task.foreign && name === 'run-message' && !window.confirm('Задачу написал посторонний (' + task.author + '). Отправить её исполнителю?')) return;

    sending = true;
    status('Отправляю…');
    const ids = [];
    let result = {ok: true};
    for (const shot of shots) {
        result = await events.request('tracker', {action: 'shot-hold', data: await shot.blob.arrayBuffer()});
        if (!result.ok) break;
        ids.push(result.shot);
    }
    if (result.ok) {
        result = await events.request('tracker', Object.assign({action: name, id: task.id, shots: ids},
            name === 'status' ? {status: 'new', comment: text} : {text}));
    }
    sending = false;
    if (!result.ok) return status(result.error, true);

    shots.forEach((shot) => URL.revokeObjectURL(shot.url));
    draft = '';
    shots = [];
    target = null;
    render();
    status(name === 'comment' ? 'Добавлено к №' + task.id : name === 'status' ? '№' + task.id + ' снова новая' : '№' + task.id + ' отправлена исполнителю');
}


function renderShots() {
    const box = panel.querySelector('.tracker-shots');
    if (!box) return;
    box.textContent = '';

    shots.forEach((shot) => {
        const item = element('div', 'tracker-shot'),
            image = element('img');
        image.src = shot.url;
        image.addEventListener('click', () => preview(shot.url), false);
        item.appendChild(image);
        item.appendChild(control('✕', () => {
            URL.revokeObjectURL(shot.url);
            shots = shots.filter((other) => other !== shot);
            renderShots();
        }));
        box.appendChild(item);
    });

    if (!owner && shots.length) {
        box.appendChild(element('div', 'tracker-note', 'Приложим снимок экрана, его увидит только разработчик. Не нужен - нажми ✕'));
    }
}


// Картинка во все окно трекера, по клику убирается
function preview(url) {
    const layer = element('div', 'tracker-preview'),
        image = element('img');
    image.src = url;
    layer.appendChild(image);
    // Слой вне окна: у окна transform, fixed внутри него не на весь экран
    for (const type of ['mousedown', 'mouseup', 'touchstart', 'touchend', 'pointerdown', 'pointerup']) {
        layer.addEventListener(type, (e) => e.stopPropagation(), false);
    }
    layer.addEventListener('click', (e) => {
        e.stopPropagation();
        layer.remove();
    }, false);
    document.body.appendChild(layer);
}


function status(message, isError) {
    const node = panel.querySelector('.tracker-status');
    if (!node) return;
    node.textContent = message;
    node.classList.toggle('error', !!isError);
}


function clientInfo() {
    const agent = navigator.userAgent,
        browser = agent.match(/(Edg|OPR|YaBrowser|Firefox|Chrome|Version)\/[\d.]+/),
        system = agent.match(/iPhone|iPad|Android|Mac OS X|Windows|Linux/);

    return {
        version: window.CLIENT_VERSION,
        device: isTouchDevice ? 'телефон' : 'ПК',
        screen: window.innerWidth + '×' + window.innerHeight + ' @' + (window.devicePixelRatio || 1),
        browser: (system ? system[0] + ' ' : '') + (browser ? browser[0] : ''),
    };
}


async function submit() {
    const text = draft.trim();
    if (sending) return;
    if (!text) return status('Напишите, что случилось', true);

    sending = true;
    status('Отправляю…');

    const result = await events.request('tracker', {action: 'create', kind, text, client: clientInfo()});
    if (!result.ok) {
        sending = false;
        return status(result.error, true);
    }

    let failed = 0;
    for (const shot of shots) {
        const sent = await events.request('tracker', {action: 'shot', id: result.id, data: await shot.blob.arrayBuffer()});
        if (!sent.ok) failed++;
        URL.revokeObjectURL(shot.url);
    }

    sending = false;
    draft = '';
    shots = [];

    if (!owner) {
        panel.textContent = '';
        panel.appendChild(element('div', 'tracker-thanks', 'Спасибо! Отправлено, №' + result.id +
            (failed ? '. Снимок не сохранился, но текст дошёл' : '')));
        clearTimeout(closeTimer);
        closeTimer = setTimeout(close, failed ? CLOSE_TIME_FAILED : CLOSE_TIME);
        return;
    }

    render();
    status('Отправлено, №' + result.id + (failed ? ' (картинок не сохранилось: ' + failed + ')' : ''), failed > 0);
}


function scheduleRefresh() {
    clearTimeout(refresh);
    refresh = setTimeout(() => {
        if (!owner || !isOpen() || tab === 'new' && !target) return;

        const active = document.activeElement;
        if (active && panel.contains(active) && /INPUT|TEXTAREA|SELECT/.test(active.tagName)) {
            scheduleRefresh();
            return;
        }
        load();
    }, 300);
}


// Раскладывает комментарии по задачам. Сервер присылает только новые, прежние помним. Повторено в static/tracker.js
function mergeComments(result) {
    // Пока сервер не перезапущен после выкладки, он отвечает по-старому
    if (!result.comments) return result.tasks;

    result.comments.forEach((item) => comments.set(item.id, item));
    const shots = new Map(result.commentShots.map(([id, images, reports]) => [id, {images, shots: reports}])),
        byTask = new Map();
    [...comments.values()].sort((a, b) => a.id - b.id).forEach((item) => {
        if (!byTask.has(item.task)) byTask.set(item.task, []);
        byTask.get(item.task).push(Object.assign({}, item, shots.get(item.id) || {images: [], shots: []}));
    });
    result.tasks.forEach((task) => task.comments = byTask.get(task.id) || []);
    return result.tasks;
}

const lastComment = () => Math.max(0, ...comments.keys());


async function load() {
    clearTimeout(refresh);
    const result = await events.request('tracker', {action: 'list', since: lastComment()});
    if (result.ok) {
        tasks = mergeComments(result);
        renderCounts();
    }
    if (!isOpen() || tab === 'new' && !target) return;
    if (!result.ok) return status(result.error, true);

    machines = result.machines || [];
    stuck = result.stuck || 0;
    balance = result.balance || null;
    if (tab !== 'new') {
        const scroll = content.scrollTop;
        render();
        content.scrollTop = scroll;
        return;
    }

    // Форму не пересобираем: в ней печатают
    if (!target.id) {
        const typed = document.activeElement?.closest?.('.tracker-target');
        renderTarget();
        if (typed) panel.querySelector('.tracker-target input')?.focus();
    }
    else if (!panel.querySelector('.tracker-chosen span')) render();
}


// Кто делает или делал задачу последним: {machine, who, busy}. Повторено в static/tracker.js
function executor(task) {
    const run = task.run,
        busy = runActive(task),
        last = [...task.comments].reverse().find(({author, text}) => /^(DeepSeek|Claude)/.test(author) && !/^Добавил Claude/.test(text)),
        [, who, letter] = last && last.author.match(/^(DeepSeek|Claude)(?: \(([A-Z])\))?/) || [],
        machine = busy && run.machine || letter || task.machine || run && run.machine || '';
    if (!machine) return null;
    return {machine, who: busy ? 'DeepSeek' : who || (run ? 'DeepSeek' : task.status === 'new' ? '' : 'Claude'), busy: busy || task.status === 'work'};
}


function badge(task) {
    const info = executor(task);
    return info && element('b', 'tracker-badge machine-' + info.machine + (info.busy ? ' busy' : ''), [info.machine, info.who].filter(Boolean).join(' · '));
}


const closed = (task) => task.status === 'done' || task.status === 'declined',
    readyDeploy = (task) => task.status === 'check' && !!task.run && ['check', 'deploy'].includes(task.run.state) && !!task.run.branch,
    statusLabel = (task) => readyDeploy(task) ? 'К деплою' : STATUSES[task.status] || task.status,
    runActive = (task) => !!task.run && ACTIVE.includes(task.run.state);


function pageLink(title, id, deploy) {
    const link = element('a', 'tracker-link', title + ' ↗');
    link.href = PAGE + (deploy ? '?deploy=1' : '') + (id ? '#' + id : '');
    link.target = '_blank';
    link.rel = 'noopener';
    return link;
}


// Номер слева, исполнитель справа. Статус нужен там, где задачи вперемешку
function taskHead(task, withStatus) {
    const head = element('div', 'tracker-top'),
        mark = badge(task);
    head.appendChild(element('b', 'tracker-number', '№' + task.id));
    head.appendChild(element('small', '', [withStatus && statusLabel(task), NO_CHANGES[noChanges(task)], task.updated, task.foreign && 'чужая: ' + task.author].filter(Boolean).join(' · ')));
    if (mark) head.appendChild(mark);
    return head;
}


const toCheck = () => tasks.filter((task) => task.status === 'check' && !readyDeploy(task) && !runActive(task));


// «Проверить»: готовое, что уже не ждёт деплоя; новое сверху
function renderCheck() {
    const list = toCheck().sort((a, b) => b.updatedTs - a.updatedTs),
        box = element('div', 'tracker-list');

    content.appendChild(element('div', 'tracker-status'));
    if (accepted && accepted.until > Date.now()) content.appendChild(acceptedNode());
    list.slice(0, limit).forEach((task) => box.appendChild(checkNode(task)));
    if (!list.length) box.appendChild(element('div', 'tracker-note', tasks.length ? 'Проверять нечего' : 'Загружаю…'));
    content.appendChild(box);
    if (list.length > limit) {
        content.appendChild(control('Ещё ' + Math.min(PORTION, list.length - limit) + ' из ' + (list.length - limit), () => {
            const scroll = content.scrollTop;
            limit += PORTION;
            render();
            content.scrollTop = scroll;
        }));
    }
}


function checkNode(task) {
    const node = element('div', 'tracker-task'),
        opened = openedTask === task.id,
        title = control('', () => {
            const scroll = content.scrollTop;
            openedTask = opened ? null : task.id;
            render();
            content.scrollTop = scroll;
        }, 'tracker-title');
    title.appendChild(taskHead(task));
    title.appendChild(element('span', opened ? 'full' : '', task.title || task.text));
    node.appendChild(title);
    if (!opened) return node;
    if (task.title) node.appendChild(element('span', 'tracker-about', task.text));

    if (task.shots.length) node.appendChild(savedShots(task.shots));
    const report = lastReport(task),
        nothing = noChanges(task);
    if (nothing === 'empty') node.appendChild(element('div', 'tracker-warning', 'Исполнитель ничего не сделал и не ответил. Верните задачу'));
    else if (report) {
        const box = element('div', 'tracker-report');
        if (report.check) {
            box.appendChild(element('b', '', 'Как проверить'));
            box.appendChild(element('div', 'tracker-comment-body', report.check));
        }
        if (report.done) {
            const details = element('details');
            details.open = !report.check;
            details.appendChild(element('summary', '', nothing ? 'Ответ исполнителя' : 'Что сделано'));
            details.appendChild(element('div', 'tracker-comment-body', report.done));
            box.appendChild(details);
        }
        if (report.shots.length) box.appendChild(savedShots(report.shots.map((shot) => shot.id), true));
        node.appendChild(box);
    }

    const row = element('div', 'tracker-row');
    if (nothing !== 'empty') row.appendChild(control('✓ Принять', () => accept(task), 'tracker-send'));
    // Снимок, сделанный при открытии трекера, уйдёт вместе с замечанием
    row.appendChild(control('✗ Вернуть', () => {
        tab = 'new';
        setTarget({id: task.id});
    }));
    row.appendChild(pageLink('Открыть в трекере', task.id));
    node.appendChild(row);
    return node;
}


// Живое обновление пересобирает список, поэтому помним принятую, а не строку
function acceptedNode() {
    const {id, until} = accepted,
        row = element('div', 'tracker-row');
    row.appendChild(element('span', '', '№' + id + ' принята'));
    row.appendChild(control('Отменить', async () => {
        accepted = null;
        const result = await events.request('tracker', {action: 'status', id, status: 'check'});
        if (!result.ok) return status(result.error, true);
        await load();
    }));
    setTimeout(() => row.remove(), until - Date.now());
    return row;
}


async function accept(task) {
    const result = await events.request('tracker', {action: 'status', id: task.id, status: 'done'});
    if (!result.ok) return status(result.error, true);

    accepted = {id: task.id, until: Date.now() + UNDO_TIME};
    await load();
}


// Последний отчёт исполнителя: {done, check, shots}. Разбор повторён в static/tracker.js
const SERVICE = /^(Взял в работу|Добавил Claude|Задеплоено:|Откачено:|Не задеплоил:|Не откатил:|Пока шла работа|⚠️ Деплой прерван|Остановлен)/,
    CHECK_TITLE = /^[\s#*_]*Как проверить[\s*_]*(?::[\s*_]*|$)/i,
    BRANCH_NOTE = /^(Ветка task\/bot-\d+, файлов: |Новых изменений в файлах нет|⚠️ (Ветка не попала|Посмотрите до|Не перенесены))/;

function lastReport(task) {
    const item = [...task.comments].reverse().find(({author, text}) => /^(DeepSeek|Claude)/.test(author) && !SERVICE.test(text));
    if (!item) return null;

    const lines = item.text.split('\n'),
        note = lines.findIndex((line) => BRANCH_NOTE.test(line)),
        own = note < 0 ? lines : lines.slice(0, note),
        start = own.findIndex((line) => CHECK_TITLE.test(line));
    return {author: item.author, shots: item.shots || [], done: (start < 0 ? own : own.slice(0, start)).join('\n').trim(),
        check: start < 0 ? '' : [own[start].replace(CHECK_TITLE, '')].concat(own.slice(start + 1)).join('\n').trim()};
}


// Заход закончился без правок: 'answer' - исполнитель только ответил, 'empty' - не написал и этого. Повторено в static/tracker.js
function noChanges(task) {
    if (task.status !== 'check' || !task.run || task.run.state !== 'check' || task.run.branch) return '';
    const report = lastReport(task);
    if (!report || !/^DeepSeek/.test(report.author)) return '';
    return report.done || report.check ? 'answer' : 'empty';
}


// «Сейчас»: исполнители, вопросы и то, что ждёт владельца
function renderNow() {
    const active = tasks.filter((task) => !closed(task)),
        inState = (...states) => active.filter((task) => task.run && states.includes(task.run.state)),
        waiting = inState('waiting'),
        queued = inState('queued').length,
        low = balance && balance.currency === 'CNY' && Number(balance.amount) < BALANCE_LOW;

    if (stuck) content.appendChild(element('div', 'tracker-warning', '⚫ Без исполнителя стоят задачи: ' + stuck));
    if (low) content.appendChild(element('div', 'tracker-warning', '⚠️ Баланс DeepSeek: ' + Number(balance.amount).toFixed(2).replace('.', ',') + ' ¥'));

    const box = element('div', 'tracker-machines');
    machines.forEach(({machine, online, task, doing, seen, outdated}) => box.appendChild(element('span', '',
        (online ? (task ? '🟡 ' : '🟢 ') : '⚫ ') + (MACHINES[machine] || machine) + ': ' +
        (task ? (doing ? DOING[doing] + ' ' : '') + '№' + task + (online ? '' : ', нет связи') : online ? 'свободен' :
            'не на связи' + (seen ? ' с ' + new Date(seen).toLocaleString('ru', {day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'}) : '')) +
        (outdated ? ' · ⚠️ старый код' : ''))));
    content.appendChild(box);
    content.appendChild(element('div', 'tracker-status'));

    if (waiting.length) content.appendChild(element('b', 'tracker-section', 'Ждут ответа · ' + waiting.length));
    waiting.forEach((task) => content.appendChild(questionNode(task)));
    section('Ждут деплоя', active.filter(readyDeploy), (task) => pageLink('Деплой', task.id, true));
    section('Ошибки исполнителя', inState('failed'), (task) => pageLink('Открыть', task.id));
    section('В работе', active.filter((task) => task.status === 'work' && !waiting.includes(task)), (task) => pageLink('Открыть', task.id));

    const row = element('div', 'tracker-row');
    row.appendChild(element('span', 'tracker-note', 'В очереди исполнителей: ' + queued));
    row.appendChild(pageLink('Открыть трекер'));
    content.appendChild(row);
}


function section(title, list, link) {
    if (!list.length) return;
    content.appendChild(element('b', 'tracker-section', title + ' · ' + list.length));
    list.forEach((task) => {
        const row = element('div', 'tracker-line'),
            text = element('div', 'tracker-chosen');
        text.appendChild(taskHead(task));
        text.appendChild(element('span', '', task.title || task.text));
        row.appendChild(text);
        row.appendChild(link(task));
        content.appendChild(row);
    });
}


// Отвечают на странице: без сообщения исполнителя рядом непонятно, о чём вопрос
function questionNode(task) {
    const open = (task.questions || []).filter((item) => item.answer === null),
        box = element('div', 'tracker-question'),
        about = element('div', 'tracker-chosen');
    about.appendChild(taskHead(task));
    about.appendChild(element('span', 'tracker-about', task.title || task.text));
    if (task.title) about.appendChild(element('span', 'tracker-about', task.text));
    box.appendChild(about);
    box.appendChild(element('div', 'tracker-question-text', '❓ ' + (open.length ? open[0].text : 'Исполнитель ждёт ответа')));
    if (open.length > 1) box.appendChild(element('div', 'tracker-note', 'и ещё вопросов: ' + (open.length - 1)));

    const link = pageLink('Посмотреть и ответить', task.id);
    link.classList.add('main');
    box.appendChild(link);
    return box;
}


// report - снимки исполнителя, у них своя нумерация
function savedShots(ids, report) {
    const box = element('div', 'tracker-shots');
    ids.forEach((id) => {
        const item = element('div', 'tracker-shot'),
            image = element('img');
        item.appendChild(image);
        box.appendChild(item);
        loadImage(id, report).then((url) => {
            if (!url) return;
            image.src = url;
            image.addEventListener('click', () => preview(url), false);
        });
    });
    return box;
}


async function loadImage(id, report) {
    const key = (report ? 'report-' : '') + id;
    if (!images.has(key)) {
        const result = await events.request('tracker', {action: report ? 'report-shot-get' : 'shot-get', id});
        if (!result.ok) return '';
        images.set(key, URL.createObjectURL(new Blob([result.data], {type: 'image/jpeg'})));
    }
    return images.get(key);
}
