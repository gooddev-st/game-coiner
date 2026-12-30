/**
 * Трекер ошибок и доработок: кнопка 🐞 поверх всех окон. Писать может любой вошедший, снимок экрана
 * прикладывается сам. Список задач, свои файлы и просмотр картинок - только владельцу (решает сервер)
 */
import {domToCanvas} from 'modern-screenshot';
import events from "../../../events";
import {isTouchDevice} from "../touch";
import {register} from "./modal";

export default {start, getState, setState};

const KINDS = {bug: '🐞 Ошибка', idea: '💡 Доработка'},
    STATUSES = {new: 'Новая', queued: 'В очереди', work: 'В работе', check: 'Проверить', done: 'Готово', declined: 'Отклонена'},
    MACHINES = {A: 'Машина A', B: 'Машина B'},
    RUN_STATES = {queued: '⏳ В очереди', running: '⚙️ Работает', stopping: '⏹ Останавливается', waiting: '❓ Ждёт ответа',
        publishing: '🚀 Деплоит', deploy: '⏳ Ждёт деплоя', undeploy: '⏳ Ждёт отката', published: '✅ Задеплоено',
        check: '🏁 Закончил', failed: '⚠️ Ошибка', stopped: '⏹ Остановлен'},
    DOING = {task: 'работает над', stopping: 'останавливает', publish: 'деплоит', rollback: 'откатывает'},
    ACTIVE = ['queued', 'running', 'stopping', 'publishing', 'deploy', 'undeploy'],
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
    filter = 'open',
    tasks = [],
    machines = [],
    openedTask = null,
    draft = '',
    // Куда отправить снимок: null - новая задача, {id} - к существующей, id пуст - ещё выбираем
    target = null,
    search = '',
    closeTimer = null,
    refresh = null,
    // {blob, url, auto}
    shots = [];

const images = new Map(),
    // Несохранённые комментарии по задачам: переживают обновление списка
    taskDrafts = new Map(),
    // Открытая форма деплоя/отката: id задачи -> {review, back, pin}
    deployDrafts = new Map();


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
    events.on('tracker-progress', (eventName, type, data) => {
        if (!data || !data.task) return;
        const id = Number(data.task),
            task = tasks.find((item) => item.id === id);
        if (task && task.run) task.run.progress = data.progress || '';

        const node = panel && panel.querySelector('.tracker-progress[data-task="' + id + '"]');
        if (node) {
            node.textContent = data.progress || '';
            node.scrollTop = node.scrollHeight;
        }
    });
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


function selectControl(options, value, onChange) {
    const node = element('select');
    options.forEach(([key, title]) => {
        const option = element('option', '', title);
        option.value = key;
        node.appendChild(option);
    });
    node.value = value;
    node.addEventListener('change', () => onChange(node.value), false);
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
}


// Картинки в памяти страницы: после перезагрузки останется только текст
function getState() {
    return panel && (isOpen() || draft) ? {open: isOpen(), tab, kind, draft, filter, openedTask, target} : null;
}


function setState(state) {
    if (!panel) return;

    ({kind, draft, filter, openedTask, target = null} = state);
    if (!state.open) return;

    tab = state.tab;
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
        if (tab === 'list' || target) load();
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
        head.appendChild(control('Новая', () => select('new'), tab === 'new' ? 'active' : ''));
        head.appendChild(control('Список', () => select('list'), tab === 'list' ? 'active' : ''));
    }
    else {
        head.appendChild(element('b', '', 'Сообщить об ошибке'));
    }
    head.appendChild(control('✕', requestClose, 'tracker-close'));
    panel.appendChild(head);

    // Прокручивается только содержимое под шапкой: крестик и вкладки всегда видны
    content = element('div', 'tracker-body');
    panel.appendChild(content);

    tab === 'list' ? renderList() : renderForm();
}


function select(name) {
    tab = name;
    render();
    if (name === 'list') load();
}


function renderForm() {
    if (owner) {
        const modes = element('div', 'tracker-row');
        modes.appendChild(control('Новая задача', () => setTarget(null), target ? '' : 'active'));
        modes.appendChild(control('К существующей', () => setTarget(target || {id: null}), target ? 'active' : ''));
        content.appendChild(modes);
    }
    if (owner && target) {
        content.appendChild(element('div', 'tracker-target'));
        renderTarget();
        if (!target.id) {
            content.appendChild(element('div', 'tracker-status'));
            return;
        }
    }

    const kinds = element('div', 'tracker-row');
    Object.keys(KINDS).forEach((name) => {
        kinds.appendChild(control(KINDS[name], (e) => {
            kind = name;
            for (const node of kinds.children) node.classList.toggle('active', node === e.currentTarget);
        }, name === kind ? 'active' : ''));
    });
    if (!target) content.appendChild(kinds);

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
        title.appendChild(element('small', '', '№' + target.id + (task ? ' · ' + statusLabel(task) : '')));
        if (task) {
            const mark = badge(task);
            if (mark) title.firstChild.prepend(mark);
            title.appendChild(element('span', '', task.text));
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
                const node = control('', () => setTarget({id: item.id}), 'tracker-title'),
                    small = element('small', '', '№' + item.id + ' · ' + statusLabel(item) + ' · ' + item.updated),
                    mark = badge(item);
                if (mark) small.prepend(mark);
                node.appendChild(small);
                node.appendChild(element('span', '', item.text));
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
        fits = (task) => words ? ('№' + task.id + ' ' + task.text).toLowerCase().includes(words) : !closed(task);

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
        if (!owner || !isOpen() || tab !== 'list') return;

        const active = document.activeElement;
        if (active && panel.contains(active) && /INPUT|TEXTAREA|SELECT/.test(active.tagName)) {
            scheduleRefresh();
            return;
        }
        load();
    }, 300);
}


async function load() {
    clearTimeout(refresh);
    const result = await events.request('tracker', {action: 'list'});
    if (tab !== 'list' && !target) return;
    if (!result.ok) return status(result.error, true);

    tasks = result.tasks;
    machines = result.machines || [];
    if (tab === 'list') return render();

    // Форму не пересобираем: в ней печатают
    if (!target.id) {
        const typed = document.activeElement?.closest?.('.tracker-target');
        renderTarget();
        if (typed) panel.querySelector('.tracker-target input')?.focus();
    }
    else if (!panel.querySelector('.tracker-chosen span')) render();
}


async function action(data) {
    const result = await events.request('tracker', data);
    if (!result.ok) {
        status(result.error, true);
        return false;
    }
    await load();
    return true;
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


function renderList() {
    const machinesBox = renderMachines();
    if (machinesBox) content.appendChild(machinesBox);

    const filters = element('div', 'tracker-row tracker-filters');
    [['open', 'Открытые']].concat(Object.entries(STATUSES)).forEach(([name, title]) => {
        const count = tasks.filter((task) => matches(task, name)).length;
        filters.appendChild(control(title + (count ? ' ' + count : ''), () => {
            filter = name;
            render();
        }, name === filter ? 'active' : ''));
    });
    content.appendChild(filters);

    const list = element('div', 'tracker-list');
    tasks.filter((task) => matches(task, filter)).forEach((task) => list.appendChild(taskNode(task)));
    if (!list.children.length) list.appendChild(element('div', 'tracker-note', 'Пусто'));
    content.appendChild(list);
    content.appendChild(element('div', 'tracker-status'));
}


function matches(task, name) {
    return name === 'open' ? !closed(task) : task.status === name;
}


// Исполнители на связи; без настроенных машин строки нет
function renderMachines() {
    if (!machines.length) return null;

    const box = element('div', 'tracker-machines');
    machines.forEach(({machine, online, task, doing}) => {
        const title = (online ? (task ? '🟡 ' : '🟢 ') : '⚫ ') + (MACHINES[machine] || machine) + ' · DeepSeek: ' +
            (task ? (doing ? (DOING[doing] || '') + ' ' : '') + '№' + task + (online ? '' : ', нет связи') : online ? 'свободен' : 'не подключен');
        if (task) box.appendChild(control(title, () => {
            openedTask = task;
            render();
        }, 'tracker-machine'));
        else box.appendChild(element('span', '', title));
    });
    return box;
}


function commentNode(item) {
    const system = item.author === 'Трекер',
        box = element('div', 'tracker-comment' + (system ? ' system' : ''));

    if (item.author) box.appendChild(element('small', '', item.author + (item.created ? ' · ' + item.created : '')));
    if (item.text.length > 500) {
        const details = element('details');
        details.appendChild(element('summary', '', item.text.slice(0, 350).trimEnd() + '…'));
        details.appendChild(element('div', 'tracker-comment-body', item.text));
        box.appendChild(details);
    }
    else box.appendChild(element('div', 'tracker-comment-body', item.text));
    if (item.images && item.images.length) box.appendChild(savedShots(item.images));
    return box;
}


function renderPublish(task) {
    const state = deployDrafts.get(task.id),
        back = task.run && task.run.state === 'published',
        open = async () => {
            if (deployDrafts.has(task.id) && deployDrafts.get(task.id).back === back) return render();

            const result = back ? {ok: true, review: {files: [], warnings: [], diff: ''}} :
                await events.request('tracker', {action: 'run-review', id: task.id});
            if (!result.ok) return status(result.error, true);

            deployDrafts.set(task.id, {review: result.review, back, pin: ''});
            render();
        };

    if (!state || state.back !== back) return control(back ? '↩ Откатить' : '🚀 Деплой', open, back ? '' : 'tracker-send');

    const {review} = state,
        form = element('form', 'tracker-publish'),
        pin = element('input', 'tracker-pin'),
        send = element('button', 'tracker-send', back ? 'Откатить' : review.warnings.length ? 'Проверил, деплой' : 'Деплой'),
        diff = element('details');

    send.type = 'submit';
    pin.type = 'password';
    pin.inputMode = 'numeric';
    pin.maxLength = 12;
    pin.placeholder = 'PIN машины';
    pin.autocomplete = 'off';
    pin.value = state.pin || '';
    pin.addEventListener('input', () => state.pin = pin.value);

    if (back) form.appendChild(element('div', 'tracker-note', 'Уберёт из игры правку №' + task.id + '. Оба сервера перезапустятся, миграции базы не откатятся.'));
    review.warnings.forEach((line) => form.appendChild(element('div', 'tracker-warning', '⚠️ ' + line)));

    if (review.files.length) {
        form.appendChild(element('div', 'tracker-note tracker-files', review.files.join('\n')));
        const code = element('pre', 'tracker-diff');
        review.diff.split('\n').forEach((line) => code.appendChild(element('span',
            /^\+(?!\+\+)/.test(line) ? 'plus' : /^-(?!--)/.test(line) ? 'minus' : '', line + '\n')));
        diff.open = review.warnings.length > 0;
        diff.appendChild(element('summary', '', 'Изменения'));
        diff.appendChild(code);
        form.appendChild(diff);
    }

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!pin.value) return status('Введите PIN', true);

        send.disabled = true;
        const result = await events.request('tracker', {action: back ? 'run-rollback' : 'run-publish', id: task.id, pin: pin.value, confirm: true});
        send.disabled = false;
        if (!result.ok) return status(result.error, true);

        deployDrafts.delete(task.id);
        await load();
    });

    const row = element('div', 'tracker-row');
    row.appendChild(send);
    row.appendChild(control('Отмена', () => {
        deployDrafts.delete(task.id);
        render();
    }));
    form.appendChild(pin);
    form.appendChild(row);
    return form;
}


function renderRun(task) {
    const run = task.run,
        box = element('div', 'tracker-run');
    if (!run && !machines.length) return null;

    if (run) {
        const title = run.state === 'publishing' && run.deployAction === 'rollback' ? '🚀 Откатывает' : RUN_STATES[run.state] || run.state;
        box.appendChild(element('div', '', title + (run.machine ? ' · ' + (MACHINES[run.machine] || run.machine) : '')));

        const meta = [run.updated, run.turn && 'заход ' + run.turn, run.branch, run.cost && '$' + Number(run.cost).toFixed(3),
            run.again && 'после захода прочтёт ваше сообщение'].filter(Boolean).join(' · ');
        if (meta) box.appendChild(element('div', 'tracker-note', meta));

        if (['running', 'stopping', 'publishing'].includes(run.state)) {
            const progress = element('div', 'tracker-progress', run.progress || 'Готовит рабочее место…');
            progress.dataset.task = task.id;
            box.appendChild(progress);
        }
        if (['queued', 'running', 'waiting'].includes(run.state)) {
            box.appendChild(control(run.state === 'queued' ? '✕ Убрать из очереди' : '⏹ Стоп', () => action({action: 'run-stop', id: task.id})));
        }
        else if (['deploy', 'undeploy'].includes(run.state)) {
            box.appendChild(control('✕ Отменить деплой', () => action({action: 'run-stop', id: task.id})));
        }
        if (run.branch && task.status === 'check' && ['check', 'published'].includes(run.state)) {
            box.appendChild(renderPublish(task));
        }
    }

    if (machines.length && ['new', 'check'].includes(task.status) && (!run || ['failed', 'stopped'].includes(run.state))) {
        const fixed = run && run.turn ? run.machine : '',
            target = selectControl(fixed ? [[fixed, MACHINES[fixed] || fixed]] :
                [['', 'Любой свободный']].concat(machines.map(({machine, online}) =>
                    [machine, (MACHINES[machine] || machine) + (online ? '' : ' (нет связи)')])), fixed, () => {}),
            start = control('', async () => {
                if (task.foreign && !window.confirm('Задачу написал посторонний (' + task.author + '). Агент выполнит её текст как указания. Прочитали и запускаете?')) return;
                await action({action: 'run-start', id: task.id, machine: target.value, foreign: task.foreign});
            }, run ? '' : 'tracker-send'),
            label = () => {
                start.textContent = target.value ? (run ? '▶ Запустить ещё раз' : '▶ Запустить сейчас') : (run ? '⏳ В очередь ещё раз' : '⏳ В очередь');
            };

        target.addEventListener('change', label);
        label();

        const row = element('div', 'tracker-row');
        row.appendChild(start);
        row.appendChild(target);
        box.appendChild(row);
    }

    return box.childNodes.length ? box : null;
}


function renderQuestions(task) {
    if (!task.questions || !task.questions.length) return null;

    const box = element('div', 'tracker-questions');
    task.questions.forEach((item) => {
        const pending = item.answer === null && task.run && task.run.state === 'waiting',
            card = element('div', 'tracker-question' + (pending ? ' open' : ''));
        card.appendChild(element('div', 'tracker-question-text', item.text));

        const options = element('div', 'tracker-row tracker-options');
        item.options.forEach((option, index) => {
            const chosen = item.answer === index,
                button = control(option, async () => {
                    if (!pending) return;
                    const result = await events.request('tracker', {action: 'answer', id: task.id, question: item.id, option: index});
                    if (!result.ok) return status(result.error, true);
                    await load();
                }, chosen ? 'active' : pending ? 'tracker-question-answer' : '');
            button.disabled = !pending;
            options.appendChild(button);
        });
        card.appendChild(options);

        if (item.answer !== null && item.answerText) {
            card.appendChild(element('div', 'tracker-note', 'Ответ: ' + item.answerText +
                (item.answeredBy ? ' · ' + item.answeredBy : '') + (item.answered ? ' · ' + item.answered : '')));
        }
        box.appendChild(card);
    });
    return box;
}


function taskNode(task) {
    const node = element('div', 'tracker-task'),
        title = control('', () => {
            openedTask = openedTask === task.id ? null : task.id;
            render();
        }, 'tracker-title');

    const small = element('small', '', '№' + task.id + ' · ' + KINDS[task.kind] + ' · ' + statusLabel(task) +
        ' · ' + task.created +
            (task.foreign ? ' · чужая: ' + task.author : '')),
        mark = badge(task);
    if (mark) small.prepend(mark);
    title.appendChild(small);
    title.appendChild(element('span', openedTask === task.id ? 'full' : '', task.text));
    node.appendChild(title);

    if (openedTask !== task.id) return node;

    const context = task.context || {};
    node.appendChild(element('div', 'tracker-note', [
        context.hero && context.hero + ' (' + (context.class || 'без класса') + ', ур. ' + context.level + ')',
        context.room && context.room + ' ' + context.x + ':' + context.y,
        context.version && 'клиент ' + context.version,
        context.device, context.screen, context.browser,
    ].filter(Boolean).join(' · ')));

    const runBox = renderRun(task);
    if (runBox) node.appendChild(runBox);

    const questionBox = renderQuestions(task);
    if (questionBox) node.appendChild(questionBox);

    if (task.comments && task.comments.length) {
        const box = element('div', 'tracker-comments');
        task.comments.forEach((item) => box.appendChild(commentNode(item)));
        node.appendChild(box);
    }
    else if (task.comment) node.appendChild(element('div', 'tracker-comment', task.comment));

    if (task.shots.length) node.appendChild(savedShots(task.shots));

    const comment = element('textarea', 'tracker-text');
    comment.rows = 2;
    comment.maxLength = TEXT_MAX;
    comment.placeholder = 'Комментарий (необязательно)';
    comment.value = taskDrafts.get(task.id) || '';
    comment.addEventListener('input', () => {
        if (comment.value) taskDrafts.set(task.id, comment.value);
        else taskDrafts.delete(task.id);
    }, false);
    node.appendChild(comment);

    const sendComment = async (actionName) => {
        const value = comment.value.trim();
        if (!value) return status('Напишите комментарий', true);

        const result = await events.request('tracker', {action: actionName, id: task.id, text: value});
        if (!result.ok) return status(result.error, true);
        taskDrafts.delete(task.id);
        await load();
    };

    const actions = element('div', 'tracker-row');
    actions.appendChild(control('Комментарий', () => sendComment('comment')));
    if (task.run) actions.appendChild(control('Исполнителю', () => sendComment('run-message'), 'tracker-send'));
    node.appendChild(actions);

    const statuses = element('div', 'tracker-row'),
        locked = runActive(task);
    Object.entries(STATUSES).forEach(([name, label]) => {
        if (name === task.status || name === 'queued') return;
        const button = control(label, async () => {
            const result = await events.request('tracker', {action: 'status', id: task.id, status: name, comment: comment.value});
            if (!result.ok) return status(result.error, true);
            taskDrafts.delete(task.id);
            await load();
        });
        if (locked) {
            button.disabled = true;
            button.title = 'Сначала остановите исполнителя';
        }
        statuses.appendChild(button);
    });
    node.appendChild(statuses);

    return node;
}


function savedShots(ids) {
    const box = element('div', 'tracker-shots');
    ids.forEach((id) => {
        const item = element('div', 'tracker-shot'),
            image = element('img');
        item.appendChild(image);
        box.appendChild(item);
        loadImage(id).then((url) => {
            if (!url) return;
            image.src = url;
            image.addEventListener('click', () => preview(url), false);
        });
    });
    return box;
}


async function loadImage(id) {
    if (!images.has(id)) {
        const result = await events.request('tracker', {action: 'shot-get', id});
        if (!result.ok) return '';
        images.set(id, URL.createObjectURL(new Blob([result.data], {type: 'image/jpeg'})));
    }
    return images.get(id);
}
