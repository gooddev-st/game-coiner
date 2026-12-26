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
    STATUSES = {new: 'Новая', work: 'В работе', check: 'Проверить', done: 'Готово', declined: 'Отклонена'},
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
    openedTask = null,
    draft = '',
    closeTimer = null,
    // {blob, url, auto}
    shots = [];

const images = new Map();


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
}


// Картинки в памяти страницы: после перезагрузки останется только текст
function getState() {
    return panel && (isOpen() || draft) ? {open: isOpen(), tab, kind, draft, filter, openedTask} : null;
}


function setState(state) {
    if (!panel) return;

    ({kind, draft, filter, openedTask} = state);
    if (!state.open) return;

    tab = state.tab;
    show();

    // Права могли еще не прийти: спросим, потом покажем нужное
    events.request('tracker', {action: 'info'}).then((info) => {
        if (!isOpen() || !info.ok) return;
        owner = !!info.owner;
        if (!owner) tab = 'new';
        render();
        if (tab === 'list') load();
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
    const kinds = element('div', 'tracker-row');
    Object.keys(KINDS).forEach((name) => {
        kinds.appendChild(control(KINDS[name], (e) => {
            kind = name;
            for (const node of kinds.children) node.classList.toggle('active', node === e.currentTarget);
        }, name === kind ? 'active' : ''));
    });
    content.appendChild(kinds);

    const text = element('textarea', 'tracker-text');
    text.maxLength = TEXT_MAX;
    text.rows = 5;
    text.placeholder = 'Что случилось или что доработать';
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
    send.appendChild(control('Отправить', submit, 'tracker-send'));
    content.appendChild(send);
    content.appendChild(element('div', 'tracker-status'));

    if (!isTouchDevice) text.focus();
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


async function load() {
    const result = await events.request('tracker', {action: 'list'});
    if (tab !== 'list') return;
    if (!result.ok) return status(result.error, true);

    tasks = result.tasks;
    render();
}


function renderList() {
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
    return name === 'open' ? task.status !== 'done' && task.status !== 'declined' : task.status === name;
}


function taskNode(task) {
    const node = element('div', 'tracker-task'),
        title = control('', () => {
            openedTask = openedTask === task.id ? null : task.id;
            render();
        }, 'tracker-title');

    title.appendChild(element('small', '', '№' + task.id + ' · ' + KINDS[task.kind] + ' · ' + STATUSES[task.status] +
        ' · ' + task.created + (task.foreign ? ' · чужая: ' + task.author : '')));
    title.appendChild(element('span', openedTask === task.id ? 'full' : '', task.text));
    node.appendChild(title);

    if (openedTask !== task.id) return node;

    const context = task.context;
    node.appendChild(element('div', 'tracker-note', [
        context.hero && context.hero + ' (' + (context.class || 'без класса') + ', ур. ' + context.level + ')',
        context.room && context.room + ' ' + context.x + ':' + context.y,
        context.version && 'клиент ' + context.version,
        context.device, context.screen, context.browser,
    ].filter(Boolean).join(' · ')));

    if (task.comment) node.appendChild(element('div', 'tracker-comment', task.comment));

    if (task.shots.length) {
        const box = element('div', 'tracker-shots');
        task.shots.forEach((id) => {
            const item = element('div', 'tracker-shot'),
                image = element('img');
            item.appendChild(image);
            box.appendChild(item);
            loadImage(id).then((url) => {
                image.src = url;
                image.addEventListener('click', () => preview(url), false);
            });
        });
        node.appendChild(box);
    }

    const comment = element('textarea', 'tracker-text');
    comment.rows = 2;
    comment.maxLength = TEXT_MAX;
    comment.placeholder = 'Комментарий (необязательно)';
    node.appendChild(comment);

    const actions = element('div', 'tracker-row');
    Object.entries(STATUSES).forEach(([name, label]) => {
        if (name === task.status) return;
        actions.appendChild(control(label, async () => {
            const result = await events.request('tracker', {action: 'status', id: task.id, status: name, comment: comment.value});
            if (!result.ok) return status(result.error, true);
            openedTask = null;
            load();
        }));
    });
    node.appendChild(actions);

    return node;
}


async function loadImage(id) {
    if (!images.has(id)) {
        const result = await events.request('tracker', {action: 'shot-get', id});
        if (!result.ok) return '';
        images.set(id, URL.createObjectURL(new Blob([result.data], {type: 'image/jpeg'})));
    }
    return images.get(id);
}
