/**
 * Страница трекера ошибок и доработок (tracker.html). Тексты задач пишут игроки - только textContent
 */
(function () {
    'use strict';

    const KINDS = {bug: '🐞 Ошибка', idea: '💡 Доработка'},
        DEPLOY = 'deploy',
        STATUSES = {new: 'Новая', queued: 'В очереди', work: 'В работе', check: 'На проверку', done: 'Готово', declined: 'Отклонена'},
        SORTS = {priority: 'По приоритету', updated: 'По обновлению', status: 'По статусу', id: 'По номеру (дате)',
            comments: 'По комментариям', group: 'По пакету', cost: 'По цене'},
        STATUS_ORDER = {deploy: 0, check: 1, work: 2, queued: 3, new: 4, done: 5, declined: 6},
        NO_CHANGES = {answer: '💬 ответ, без правок', empty: '⚠️ без правок'},
        NO_FILTER = {status: 'todo', priority: '', kind: '', group: '', machine: '', comments: false, search: ''},
        VIEW_KEY = 'coiner_tracker_view',
        DRAFTS_KEY = 'coiner_tracker_drafts',
        UNLOCKS_KEY = 'coiner_tracker_unlocks',
        MACHINES = {A: 'Машина A', B: 'Машина B', C: 'Машина C'},
        RUN_STATES = {queued: '⏳ В очереди', running: '⚙️ Работает', stopping: '⏹ Останавливается', waiting: '❓ Ждёт ответа',
            publishing: '🚀 Деплоит', deploy: '⏳ Ждёт деплоя', undeploy: '⏳ Ждёт отката', published: '✅ Задеплоено',
            check: '🏁 Закончил', failed: '⚠️ Ошибка', stopped: '⏹ Остановлен'},
        DOING = {task: 'работает над', stopping: 'останавливает', publish: 'деплоит', rollback: 'откатывает'},
        PRIORITIES = {1: 'Срочно', 2: 'Обычный', 3: 'Потом'},
        AGES = {today: 'Сегодня', week: 'За неделю', older: 'Старше'},
        SHOT_MAX = 500 * 1024,
        SHOT_SIDE = 1600,
        SHOTS = 3,
        TOASTS = 4,
        BUSY = ['queued', 'running', 'stopping', 'publishing', 'deploy', 'undeploy'],
        // Сколько живое обновление ждёт, пока открыт выпадающий список, мс
        HOLD = 20 * 1000,
        // Доли занятого места: предупредить, считать заполненным
        STORAGE_WARN = 0.8,
        STORAGE_FULL = 0.99,
        // Часы двойного тарифа DeepSeek, UTC, пн-пт; повторены в tools/worker/proxy/proxy.js и serversrc/server_engine/tracker_worker.js
        PEAK_HOURS = [[1, 4], [6, 10]],
        // Счёт прокси идёт в долларах, а показываем расход и цены в юанях DeepSeek
        USD_TO_CNY = 7.2,
        HOUR = 3600 * 1000,
        TEXT_MAX = 2000,
        TITLE_MAX = 80,
        // Ключ черновика новой задачи
        NEW_TASK = 'new',
        QUESTION_MARK = /^[^\p{L}\n]*ВОПРОС(?:\s*№?\s*\d+)?[\s*_]*:/mu,
        KEY = 'coiner_tracker';

    const app = document.getElementById('app'),
        images = new Map(),
        // Несохраненный ввод по задачам: переживает обновление списка
        drafts = new Map(),
        saved = stored(VIEW_KEY) || {},
        // Сортировка и фильтры запоминаются в браузере
        view = {sorts: Object.assign({}, saved.sorts), open: Object.assign({}, saved.open), filter: (() => {
            const filter = Object.assign({}, NO_FILTER, saved.filter),
                alias = {open: 'todo', new: 'todo', queued: 'todo', done: 'archive', declined: 'archive'};
            if (alias[filter.status]) filter.status = alias[filter.status];
            if (!['todo', 'work', DEPLOY, 'check', 'archive', 'all', 'waiting', 'failed', 'due'].includes(filter.status)) filter.status = NO_FILTER.status;
            return filter;
        })()};

    let socket = null,
        machines = [],
        // Полученные комментарии: номер -> комментарий
        comments = new Map(),
        servers = null,
        // Сколько задач стоит без исполнителя на связи
        stuck = 0,
        refresh = null,
        session = stored(KEY),
        tasks = [],
        storage = null,
        balance = null,
        costs = null,
        peakPause = false,
        selected = Number(location.hash.slice(1)) || null,
        ready = false,
        nodes = null,
        // Порядок листания в окне задачи: фиксируется при открытии
        queue = [],
        shown = null,
        picked = new Set(),
        sheet = null,
        focusComment = false;

    function stored(key) {
        try {
            return JSON.parse(localStorage.getItem(key));
        }
        catch (e) {
            return null;
        }
    }

    // Разблокировки деплоя: машина -> {token, until}. Общие для вкладок, поэтому читаем каждый раз; без хранилища - только в памяти
    const unlocks = {
        memory: {},
        all: () => Object.assign({}, unlocks.memory, stored(UNLOCKS_KEY)),
        get: (machine) => unlocks.all()[machine],
        save(all) {
            unlocks.memory = {};
            try {
                Object.keys(all).length ? localStorage.setItem(UNLOCKS_KEY, JSON.stringify(all)) : localStorage.removeItem(UNLOCKS_KEY);
            }
            catch (e) {
                unlocks.memory = all;
            }
        },
        set: (machine, item) => unlocks.save(Object.assign(unlocks.all(), {[machine]: item})),
        delete(machine) {
            const all = unlocks.all();
            delete all[machine];
            unlocks.save(all);
        },
    };

    function write(value) {
        session = value;
        if (!value) unlocks.save({});
        try {
            value ? localStorage.setItem(KEY, JSON.stringify(value)) : localStorage.removeItem(KEY);
        }
        catch (e) {
        }
    }

    // Недописанное переживает перезагрузку страницы. Пишем только изменённое здесь, чтобы не затереть черновики другой вкладки
    const written = new Map();

    function packDraft({comment, text, answers}) {
        const filled = Object.entries(answers || {}).filter(([, item]) => item.option !== null || item.text.trim());
        return JSON.stringify({comment: comment || undefined, text, answers: filled.length ? Object.fromEntries(filled) : undefined});
    }

    function saveDrafts() {
        const changes = [...drafts].map(([id, draft]) => [id, packDraft(draft)]).filter(([id, json]) => json !== (written.get(id) || '{}'));
        if (!changes.length) return;

        const all = stored(DRAFTS_KEY) || {};
        changes.forEach(([id, json]) => {
            written.set(id, json);
            if (json === '{}') delete all[id];
            else all[id] = JSON.parse(json);
        });
        try {
            localStorage.setItem(DRAFTS_KEY, JSON.stringify(all));
        }
        catch (e) {
        }
    }

    function restoreDrafts() {
        Object.entries(stored(DRAFTS_KEY) || {}).forEach(([id, draft]) => {
            const key = id === NEW_TASK ? id : Number(id);
            drafts.set(key, draft);
            written.set(key, packDraft(draft));
        });
    }

    // Ответы на закрытые вопросы и черновики пропавших задач больше не нужны
    function cleanDrafts() {
        for (const [id, draft] of drafts) {
            if (id === NEW_TASK) continue;
            const task = tasks.find((item) => item.id === id);
            if (!task) {
                draft.comment = '';
                delete draft.text;
            }
            const open = task ? openQuestions(task).map((item) => String(item.id)) : [];
            Object.keys(draft.answers || {}).forEach((key) => open.includes(key) || delete draft.answers[key]);
        }
        saveDrafts();
    }

    function saveView() {
        try {
            localStorage.setItem(VIEW_KEY, JSON.stringify(view));
        }
        catch (e) {
        }
    }

    function element(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    }

    function add(parent, ...children) {
        children.forEach((child) => child && parent.appendChild(child));
        return parent;
    }

    // Высота поля по тексту, предел - в стилях
    function grow(node) {
        node.style.height = 'auto';
        // Скрытое поле измерить нельзя
        if (node.offsetHeight) node.style.height = node.scrollHeight + node.offsetHeight - node.clientHeight + 'px';
    }

    function control(text, onClick, className) {
        const node = element('button', className, text);
        node.type = 'button';
        node.addEventListener('click', onClick);
        return node;
    }

    function select(options, value, onChange) {
        const node = element('select');
        options.forEach(([key, title]) => {
            const option = element('option', '', title);
            option.value = key;
            add(node, option);
        });
        node.value = value;
        node.addEventListener('change', () => onChange(node.value));
        return node;
    }

    // Уведомления копятся стопкой, нажатие убирает; undo - обработчик кнопки «Отменить»
    function toast(message, undo, time = undo ? 8000 : 5000) {
        let box = document.querySelector('.toasts');
        if (!box) add(document.body, box = element('div', 'toasts'));
        const node = element('div', 'toast', message);
        if (undo) add(node, control('Отменить', undo));
        node.addEventListener('click', () => node.remove());
        add(box, node);
        while (box.children.length > TOASTS) box.firstChild.remove();
        setTimeout(() => node.remove(), time);
    }

    // Одно действие над многими задачами: итог и все ошибки одним уведомлением. Возвращает номера, где получилось
    async function each(ids, data, title, undo) {
        const done = [],
            errors = [];
        for (const id of ids) {
            const result = await request('tracker', Object.assign({id}, typeof data === 'function' ? data(id) : data));
            if (result.ok) done.push(id);
            else errors.push('№' + id + ': ' + result.error);
        }
        await load();
        toast([title + ': ' + (done.map((id) => '№' + id).join(', ') || 'ни одной')].concat(errors).join('. '),
            done.length && undo ? () => undo(done) : null, errors.length ? 12000 : undefined);
        return done;
    }

    function request(event, data) {
        return new Promise((done) => {
            socket.timeout(15000).emit(event, data, (error, result) => done(error ? {ok: false, error: 'Нет связи'} : result));
        });
    }

    // Действие над задачами: при успехе перечитываем список
    async function action(data) {
        const result = await request('tracker', data);
        if (!result.ok) toast(result.error);
        else await load();
        return result.ok;
    }

    function showLogin(message) {
        ready = false;
        nodes = null;
        app.textContent = '';

        const form = element('form', 'login'),
            login = element('input'),
            password = element('input'),
            send = element('button', 'primary', 'Войти'),
            status = element('div', 'note', message || '');
        login.placeholder = 'Логин игры';
        login.autocomplete = 'username';
        password.placeholder = 'Пароль';
        password.type = 'password';
        password.autocomplete = 'current-password';

        form.addEventListener('submit', (e) => {
            e.preventDefault();
            send.disabled = true;
            enter({login: login.value.trim(), password: password.value});
        });
        add(app, add(form, element('h2', '', 'Трекер'), login, password, send, status));
    }

    async function enter(account, reconnect) {
        const result = await request('tracker-login', account);

        if (!result.ok) {
            // Связь или лимит - токен еще годится
            if (result.code === 'bad-token' || result.error === 'Нет доступа') write(null);
            return showLogin(result.error);
        }

        write({login: result.login, token: result.token || account.token});
        // При переподключении сохраняем набранное: не пересобираем страницу заново
        if (!(reconnect && ready && nodes)) showLayout();
        ready = true;
        await load();
        await processPendingAnswer();
        await processPendingDeploy();
    }

    function logout() {
        // Забыть разблокировки и на машинах; ответа не ждём
        Object.entries(unlocks.all()).forEach(([machine, {token}]) => request('tracker', {action: 'run-lock', machine, unlock: token}));
        try {
            localStorage.removeItem(DRAFTS_KEY);
        }
        catch (e) {
        }
        socket.emit('logout', {token: session.token}, () => location.reload());
        write(null);
    }

    // Поля ввода сверху не перерисовываются, чтобы не терять набранное
    function showLayout() {
        app.textContent = '';
        shown = null;

        const quick = element('form', 'quick'),
            text = element('textarea'),
            shots = element('div', 'shots'),
            kind = select(Object.entries(KINDS), 'bug', () => {}),
            priority = select(Object.entries(PRIORITIES), '2', () => {}),
            group = element('input'),
            count = element('small'),
            search = element('input'),
            add_ = element('button', 'primary', 'Добавить'),
            mstatus = control('', () => setSheet('summary'), 'mstatus'),
            mnew = control('+ Задача', () => setSheet('new'), 'primary'),
            mfilters = control('Фильтры', () => setSheet('filters'));

        nodes = {page: element('div', 'page'), machines: element('div', 'machines'), summary: element('div', 'summary'), queue: element('div', 'queue'),
            text, count, search, mstatus, mnew, mfilters, chips: element('div', 'row chips'), filters: element('div', 'row'),
            order: element('div', 'row'), storage: element('div', 'storage'), list: element('div', 'list'),
            peak: element('div', 'peak'), offline: element('div', 'offline'), servers: element('div', 'servers'), deepseek: element('div', 'deepseek'), money: element('div', 'money'), costs: element('div', 'deepseek costs'),
            toggle: element('div', 'toggle'), found: element('div', 'row found'), panel: element('div', 'panel'), picks: element('div', 'row picks'), shade: element('div', 'shade')};
        nodes.shade.hidden = true;

        text.placeholder = 'Новая задача' + (matchMedia('(pointer: coarse)').matches ? '' : ', картинку можно вставить через Ctrl+V');
        text.rows = 1;
        if (!drafts.has(NEW_TASK)) drafts.set(NEW_TASK, {});
        const draft = drafts.get(NEW_TASK);
        text.value = draft.text || '';
        text.addEventListener('input', () => {
            draft.text = text.value || undefined;
            saveDrafts();
            grow(text);
        });
        // На телефоне Enter - новая строка, там есть кнопка
        text.addEventListener('keydown', (e) => {
            if (e.key !== 'Enter' || e.shiftKey || e.isComposing || matchMedia('(pointer: coarse)').matches) return;
            e.preventDefault();
            if (!add_.disabled) quick.requestSubmit();
        });

        const attached = [],
            renderAttached = () => {
                shots.textContent = '';
                attached.forEach((item, index) => {
                    const image = element('img');
                    image.src = item.url;
                    image.addEventListener('click', () => preview(item.url));
                    add(shots, add(element('div', 'shot'), image, control('✕ Убрать', () => {
                        URL.revokeObjectURL(item.url);
                        attached.splice(index, 1);
                        renderAttached();
                    })));
                });
                shots.hidden = !attached.length;
            };
        nodes.attach = async (files) => {
            const free = SHOTS - attached.length;
            if (free <= 0) return toast('Не больше ' + SHOTS + ' картинок');
            try {
                const blobs = await Promise.all(files.filter((file) => file.type.startsWith('image/')).slice(0, free).map(toJpeg));
                attached.push(...blobs.slice(0, SHOTS - attached.length).map((blob) => ({blob, url: URL.createObjectURL(blob)})));
                renderAttached();
            }
            catch (e) {
                toast('Не удалось прочитать картинку');
            }
        };
        renderAttached();
        text.maxLength = TEXT_MAX;
        group.placeholder = 'Пакет';
        group.maxLength = 40;
        group.className = 'group';
        search.type = 'search';
        search.placeholder = 'Поиск по тексту и номеру';
        search.value = view.filter.search;
        search.addEventListener('input', () => change({search: search.value}));
        nodes.clear = control('✕', () => {
            search.value = '';
            change({search: ''});
            search.focus();
        });
        nodes.clear.title = 'Очистить поиск';
        quick.addEventListener('submit', async (e) => {
            e.preventDefault();
            const value = text.value.trim();
            if (!value) return;

            add_.disabled = true;
            const result = await request('tracker', {action: 'create', kind: kind.value, text: value,
                priority: Number(priority.value), group: group.value});
            if (!result.ok) {
                add_.disabled = false;
                return toast(result.error);
            }

            const errors = [];
            for (const item of attached.splice(0)) {
                const saved = await request('tracker', {action: 'shot', id: result.id, data: await item.blob.arrayBuffer()});
                if (!saved.ok) errors.push('картинка не сохранилась: ' + saved.error);
                URL.revokeObjectURL(item.url);
            }
            add_.disabled = false;
            renderAttached();

            text.value = '';
            delete draft.text;
            saveDrafts();
            grow(text);
            group.value = '';
            priority.value = '2';
            toast(['Добавлена №' + result.id].concat(errors).join('. '), null, errors.length ? 12000 : undefined);
            await load();
        });

        // Мимо окна - закрыть; выделение текста, законченное снаружи, не считается
        let pressed = false;
        nodes.shade.addEventListener('mousedown', (e) => pressed = e.target === nodes.shade);
        nodes.shade.addEventListener('click', (e) => pressed && e.target === nodes.shade && openTask(null));

        add(quick, text, picker('📎', true, (files) => nodes.attach(files)), kind, priority, group, add_, shots);
        nodes.sheetShade = element('div', 'sheet-shade');
        nodes.sheetShade.hidden = true;
        nodes.sheetShade.addEventListener('click', () => setSheet(null));

        const head = add(element('div', 'mobilehead'), mstatus, add(element('div', 'mhead-actions'), mnew, mfilters)),
            sheetHead = (title, extra) => add(element('div', 'sheet-head'), element('b', '', title), extra, control('✕', () => setSheet(null), 'sheet-close')),
            summaryWrap = add(element('div', 'sheet-wrap summary-wrap'), sheetHead('Сводка')),
            quickWrap = add(element('div', 'sheet-wrap quick-wrap'), sheetHead('Новая задача'), quick),
            toolsWrap = add(element('div', 'sheet-wrap tools-wrap'), sheetHead('Задачи', count),
                add(element('div', 'tools'), nodes.chips, add(element('div', 'row'), add(element('div', 'search'), search, nodes.clear), nodes.toggle, nodes.found),
                    add(nodes.panel, nodes.filters, nodes.order)));
        add(summaryWrap, nodes.peak, nodes.offline, add(nodes.deepseek, nodes.money, nodes.machines), nodes.servers, nodes.costs);
        add(app, add(nodes.page, head, summaryWrap, nodes.summary, nodes.queue, quickWrap, toolsWrap,
            nodes.picks, nodes.storage, nodes.list), nodes.sheetShade, nodes.shade);
        if (window.ResizeObserver) new ResizeObserver(() => {
            if (nodes && nodes.page) nodes.page.style.setProperty('--mhead', head.offsetHeight + 'px');
        }).observe(head);
        grow(text);
    }

    // Пока открыт выпадающий список, перерисовка закрыла бы его
    let touched = 0;
    const holding = () => document.activeElement?.tagName === 'SELECT' && Date.now() - touched < HOLD;
    ['pointerdown', 'keydown'].forEach((name) => document.addEventListener(name, (e) => {
        if (e.target.tagName === 'SELECT') touched = Date.now();
    }, true));
    document.addEventListener('change', (e) => e.target.tagName === 'SELECT' && (touched = 0), true);

    // Раскладывает комментарии по задачам. Сервер присылает только новые, прежние помним. Повторено в clientsrc/scenes/main/ui/tracker.js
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

    // live - обновление пришло само, а не после действия владельца
    async function load(live) {
        const result = await request('tracker', {action: 'list', since: lastComment()});
        if (!ready) return;
        if (live && holding()) {
            clearTimeout(refresh);
            refresh = setTimeout(() => load(true), 1000);
            return;
        }
        if (!result.ok) return toast(result.error);

        tasks = mergeComments(result);
        storage = result.storage;
        balance = result.balance || null;
        costs = result.costs || null;
        peakPause = !!result.peakPause;
        machines = result.machines || [];
        servers = result.servers || null;
        stuck = result.stuck || 0;
        for (const id of [...picked]) if (!tasks.some((task) => task.id === id)) picked.delete(id);
        cleanDrafts();
        render();
    }

    // Кто делает или делал задачу последним: {machine, who, busy}. Повторено в clientsrc/scenes/main/ui/tracker.js
    function executor(task) {
        const run = task.run,
            busy = !!run && BUSY.includes(run.state),
            last = [...task.comments].reverse().find(({author, text}) => /^(DeepSeek|Claude)/.test(author) && !/^Добавил Claude/.test(text)),
            [, who, letter] = last && last.author.match(/^(DeepSeek|Claude)(?: \(([A-Z])\))?/) || [],
            machine = busy && run.machine || letter || task.machine || run && run.machine || '';
        if (!machine) return null;
        return {machine, who: busy ? 'DeepSeek' : who || (run ? 'DeepSeek' : task.status === 'new' ? '' : 'Claude'), busy: busy || task.status === 'work'};
    }

    function badge(task) {
        const info = executor(task);
        if (!info) return null;
        const node = element('span', 'badge machine-' + info.machine + (info.busy ? ' busy' : ''), [info.machine, info.who].filter(Boolean).join(' · '));
        node.title = MACHINES[info.machine] + (info.who ? ', ' + info.who : '');
        return node;
    }

    const closed = (task) => task.status === 'done' || task.status === 'declined',
        // Готовая правка исполнителя, которую можно выложить кнопкой «Деплой»
        readyDeploy = (task) => task.status === 'check' && !!task.run && ['check', 'deploy'].includes(task.run.state) && !!task.run.branch,
        statusKey = (task) => readyDeploy(task) ? DEPLOY : task.status,
        statusLabel = (task) => statusKey(task) === DEPLOY ? 'К деплою' : STATUSES[task.status];

    const SORT_KEYS = {
        priority: (task) => task.priority,
        updated: (task) => -(task.updatedTs || 0),
        status: (task) => STATUS_ORDER[statusKey(task)],
        id: (task) => task.id,
        comments: (task) => -task.comments.length,
        group: (task) => task.group || '\uffff',
        cost: (task) => -(task.run ? task.run.cost : 0),
    };

    // У каждой вкладки своя сортировка
    function sorting() {
        const status = view.filter.status,
            own = view.sorts[status];
        return own && SORTS[own.sort] ? own : {sort: status === 'check' ? 'updated' : 'priority', desc: false};
    }

    // При равенстве новые первыми
    function sorted() {
        const {sort, desc} = sorting(),
            key = SORT_KEYS[sort],
            direction = desc ? -1 : 1;

        return [...tasks].sort((a, b) => {
            const x = key(a), y = key(b);
            return (x > y ? 1 : x < y ? -1 : 0) * direction || b.id - a.id;
        });
    }

    const hasStatus = (task, status) => {
        if (status === 'all') return true;
        if (status === 'todo') return task.status === 'new' || task.status === 'queued';
        if (status === 'work') return task.status === 'work';
        if (status === 'archive') return closed(task);
        if (status === DEPLOY) return readyDeploy(task);
        if (status === 'check') return !readyDeploy(task) && task.status === 'check';
        if (status === 'waiting') return !!task.run && task.run.state === 'waiting' && !closed(task);
        if (status === 'failed') return !!task.run && task.run.state === 'failed' && !closed(task);
        if (status === 'due') return task.status === 'new' && !!task.notBefore && !task.later;
        if (status === 'open') return !closed(task);
        return task.status === status;
    },
        // Задачу можно поставить в очередь выбранными
        canQueue = (task) => !closed(task) && (task.status === 'new' || task.status === 'check') &&
            (!task.run || ['failed', 'stopped'].includes(task.run.state)),
        // Вернуть можно любую проверяемую, принять - только то, что уже не ждёт деплоя
        canReturn = (task) => task.status === 'check' && (!task.run || !['publishing', 'deploy', 'undeploy'].includes(task.run.state)),
        canAccept = (task) => canReturn(task) && !readyDeploy(task) && noChanges(task) !== 'empty';

    function passes(task, status = view.filter.status) {
        const filter = view.filter,
            haystack = ['№' + task.id, task.title, task.text, task.group].concat(task.comments.map((item) => item.text)).join(' ').toLowerCase();

        return hasStatus(task, status) &&
            (!filter.priority || task.priority === Number(filter.priority)) &&
            (!filter.kind || task.kind === filter.kind) &&
            (!filter.group || task.group === filter.group) &&
            (!filter.machine || (task.machine || 'none') === filter.machine) &&
            (!filter.comments || task.comments.length > 0) &&
            haystack.includes(filter.search.trim().toLowerCase());
    }

    const visible = () => sorted().filter((task) => passes(task));

    const groups = () => [...new Set(tasks.map((task) => task.group).filter(Boolean))].sort();

    const changed = () => Object.keys(NO_FILTER).filter((key) => view.filter[key] !== NO_FILTER[key]).length;

    function change(filter) {
        Object.assign(view.filter, filter);
        saveView();
        render();
    }

    // Открыть вкладку целиком, без поиска и фильтров
    function showAll(status) {
        nodes.search.value = '';
        change(Object.assign({}, NO_FILTER, {status}));
    }

    // Сворачиваемые части страницы: costs, filters, queue
    function flip(name) {
        view.open[name] = !view.open[name];
        saveView();
        render();
    }

    function sortBy(sort, desc) {
        view.sorts[view.filter.status] = {sort, desc: !!desc};
        saveView();
        render();
    }

    const typing = () => nodes.shade.contains(document.activeElement) && /TEXTAREA|INPUT/.test(document.activeElement.tagName);

    function renderMobileHead() {
        if (!nodes || !nodes.mstatus) return;
        const expensive = isPeak(Date.now()),
            amount = balance && Number(balance.amount),
            low = !!balance && balance.currency === 'CNY' && amount < 10,
            symbol = balance && ({CNY: '¥', USD: '$'}[balance.currency] || balance.currency),
            machinesText = machines.map(({machine, online, task, outdated}) =>
                machine + (online ? (task ? '🟡' : '🟢') : '⚫') + (outdated ? '⚠️' : '')).join(' ');
        nodes.mstatus.textContent = [
            'Баланс ' + (balance ? (low ? '⚠️ ' : '') + amount.toFixed(2).replace('.', ',') + ' ' + symbol : 'нет данных'),
            'Тариф ' + (expensive ? 'пик ×2' : 'обычный'),
            machinesText,
        ].filter(Boolean).join(' · ') + ' ▾';
        nodes.mstatus.classList.toggle('warn', low || expensive || stuck > 0);
        nodes.mstatus.title = 'Сводка: баланс, тариф, машины, серверы, расходы';
    }

    function syncHeadButtons() {
        if (!nodes || !nodes.mfilters) return;
        const active = changed();
        nodes.mfilters.textContent = active ? 'Фильтры · ' + active : 'Фильтры';
        nodes.mfilters.classList.toggle('active', active > 0 || sheet === 'filters');
        nodes.mfilters.setAttribute('aria-pressed', sheet === 'filters');
        nodes.mnew.setAttribute('aria-pressed', sheet === 'new');
    }

    function setSheet(name) {
        if (!nodes) return;
        sheet = sheet === name ? null : name;
        nodes.page.classList.toggle('sheet-summary', sheet === 'summary');
        nodes.page.classList.toggle('sheet-new', sheet === 'new');
        nodes.page.classList.toggle('sheet-filters', sheet === 'filters');
        nodes.sheetShade.hidden = !sheet;
        syncHeadButtons();
        if (sheet === 'new') grow(nodes.text);
    }

    function render() {
        if (!nodes) return;
        const rows = visible();
        renderTools(rows.length);
        renderMachines();
        renderDeepseek();
        renderSummary();
        renderQueue();
        renderStorage();
        renderList(rows);
        // Пока в окне печатают, его не перерисовываем
        if (!typing()) renderModal();
    }

    function renderTools(count) {
        const filter = view.filter,
            {sort, desc} = sorting(),
            active = changed();

        nodes.search.classList.toggle('on', !!filter.search.trim());
        nodes.clear.hidden = !filter.search;
        nodes.count.textContent = count + ' из ' + tasks.length;
        syncHeadButtons();

        nodes.chips.textContent = '';
        [['todo', 'Очередь'], ['work', 'В работе'], [DEPLOY, 'К деплою'], ['check', 'Проверить'], ['archive', 'Архив'], ['all', 'Все']].forEach(([key, title]) => {
            add(nodes.chips, control(title + ' ' + tasks.filter((task) => hasStatus(task, key)).length,
                () => {
                    change({status: key});
                    setSheet(null);
                }, filter.status === key ? 'active' : ''));
        });
        const extra = {waiting: 'Ждут ответа', failed: 'Ошибки', due: 'Срок наступил'}[filter.status];
        if (extra) {
            add(nodes.chips, control(extra + ' ' + tasks.filter((task) => hasStatus(task, filter.status)).length,
                () => {
                    change({status: NO_FILTER.status});
                    setSheet(null);
                }, 'active'));
        }

        // Сохраненного пакета может уже не быть - держим его в списке, чтобы фильтр было видно
        const names = [...new Set(groups().concat(filter.group || []))];

        const hidden = Object.keys(NO_FILTER).filter((key) => !['status', 'search'].includes(key) && filter[key] !== NO_FILTER[key]).length;
        nodes.toggle.textContent = '';
        add(nodes.toggle, control((view.open.filters ? '▾' : '▸') + ' Фильтры' + (hidden ? ' · ' + hidden : ''), () => flip('filters'), hidden ? 'on' : ''));
        nodes.panel.classList.toggle('closed', !view.open.filters);

        nodes.filters.textContent = '';
        add(nodes.filters,
            select([['', 'Любой приоритет']].concat(Object.entries(PRIORITIES)), filter.priority, (value) => change({priority: value})),
            select([['', 'Все типы']].concat(Object.entries(KINDS)), filter.kind, (value) => change({kind: value})),
            select([['', 'Все пакеты']].concat(names.map((name) => [name, name])), filter.group, (value) => change({group: value})),
            select([['', 'Все машины']].concat(Object.entries(MACHINES), [['none', 'Не назначена']]), filter.machine,
                (value) => change({machine: value})));
        ['priority', 'kind', 'group', 'machine'].forEach((key, i) => nodes.filters.children[i].classList.toggle('on', !!filter[key]));
        add(nodes.filters,
            control('💬 С комментариями', () => change({comments: !filter.comments}), filter.comments ? 'active' : ''));

        nodes.found.textContent = '';
        add(nodes.found, element('small', '', 'Показано ' + count + ' из ' + tasks.length),
            (hidden > 0 || filter.search) && control('✕ Сбросить', () => {
                showAll(filter.status);
                setSheet(null);
            }));

        nodes.order.textContent = '';
        add(nodes.order,
            element('small', '', 'Сортировка'),
            select(Object.entries(SORTS), sort, (value) => sortBy(value)),
            control(desc ? '↓ Обратный' : '↑ Прямой', () => sortBy(sort, !desc)));

        const free = visible().filter((task) => canQueue(task) || canAccept(task));
        add(nodes.found, free.length > 0 && control('Выделить показанные', () => {
            free.forEach((task) => picked.add(task.id));
            render();
            setSheet(null);
        }));

        nodes.picks.textContent = '';
        nodes.picks.hidden = !picked.size;
        add(nodes.picks, element('small', '', 'Выбрано: ' + picked.size),
            chosen(canAccept).length && control('✓ Принять выбранные: ' + chosen(canAccept).length, acceptPicked, 'primary'),
            chosen(canQueue).length && control('⏳ В очередь выбранные: ' + chosen(canQueue).length, enqueuePicked, 'primary'),
            picked.size && control('Снять выделение', () => {
                picked.clear();
                render();
            }));
    }

    // Сводка того, что ждёт действия владельца
    function renderSummary() {
        const box = nodes.summary,
            items = [
                [DEPLOY, 'Ждут деплоя', tasks.filter(readyDeploy).length],
                ['waiting', 'Ждут ответа', tasks.filter((task) => hasStatus(task, 'waiting')).length],
                ['failed', 'Ошибки', tasks.filter((task) => hasStatus(task, 'failed')).length],
                ['due', 'Срок наступил', tasks.filter((task) => hasStatus(task, 'due')).length],
            ].filter(([, , count]) => count > 0);
        box.textContent = '';
        box.hidden = !items.length;
        if (!items.length) return;

        add(box, element('small', '', 'Требуют внимания:'));
        items.forEach(([key, title, count]) => add(box, control(title + ': ' + count,
            () => showAll(key), view.filter.status === key ? 'active' : '')));
    }

    const chosen = (fits) => tasks.filter((task) => picked.has(task.id) && fits(task));

    async function acceptPicked() {
        const list = chosen(canAccept);
        if (!list.length || !confirm('Принять задачи (' + list.length + '): ' + list.map((task) => '№' + task.id).join(', ') + '?')) return;

        (await each(list.map((task) => task.id), {action: 'status', status: 'done'}, 'Приняты', unaccept)).forEach((id) => picked.delete(id));
        render();
    }

    // Принятые по ошибке - снова на проверку
    const unaccept = (ids) => each(ids, {action: 'status', status: 'check'}, 'Снова на проверке');

    // Из окна после решения открываем следующую задачу
    async function decide(task, data) {
        const inside = selected === task.id,
            next = inside ? neighbour(1) : null;
        if (!await action(Object.assign({id: task.id}, data))) return false;
        if (inside && selected === task.id) openTask(next);
        return true;
    }

    async function accept(task) {
        const inside = selected === task.id;
        if (!await decide(task, {action: 'status', status: 'done'})) return;
        toast('№' + task.id + ' принята', async () => {
            await unaccept([task.id]);
            if (inside) openTask(task.id);
        });
    }

    // Снимки к комментарию: сначала снимки, потом комментарий с их номерами. При ошибке - null
    async function holdShots(images) {
        const ids = [];
        for (const {blob} of images) {
            const result = await request('tracker', {action: 'shot-hold', data: await blob.arrayBuffer()});
            if (!result.ok) {
                toast(result.error);
                return null;
            }
            ids.push(result.shot);
        }
        return ids;
    }

    async function attachToComment(task, files) {
        if (!drafts.has(task.id)) drafts.set(task.id, {});
        const draft = drafts.get(task.id),
            images = draft.images = draft.images || [],
            fit = files.filter((file) => file.type.startsWith('image/'));
        if (images.length + fit.length > SHOTS) toast('К комментарию не больше ' + SHOTS + ' картинок');
        try {
            for (const file of fit.slice(0, SHOTS - images.length)) {
                const blob = await toJpeg(file);
                images.push({blob, url: URL.createObjectURL(blob)});
            }
        }
        catch (e) {
            toast('Не удалось прочитать картинку');
        }
        if (selected === task.id) renderAttached(draft);
    }

    // Приложенное к комментарию; окно целиком не пересобираем, чтобы не сбить ввод
    function renderAttached(draft) {
        const box = nodes.shade.querySelector('footer .attached');
        if (!box) return;
        box.textContent = '';
        (draft.images || []).forEach((item, index) => {
            const image = element('img');
            image.src = item.url;
            image.addEventListener('click', () => preview(item.url));
            add(box, add(element('div', 'shot'), image, control('✕', () => {
                URL.revokeObjectURL(item.url);
                draft.images.splice(index, 1);
                renderAttached(draft);
            })));
        });
        box.hidden = !box.children.length;
    }

    // Отправить комментарий со снимками; send получает номера снимков. Не вышло - всё остаётся в поле
    async function sendDraft(draft, send) {
        const value = draft.comment || '',
            images = draft.images || [],
            ids = await holdShots(images);
        if (!ids) return false;

        draft.comment = '';
        draft.images = [];
        document.activeElement?.blur();
        if (await send(value.trim(), ids)) {
            images.forEach(({url}) => URL.revokeObjectURL(url));
            return true;
        }
        draft.comment = value;
        draft.images = images;
        renderModal();
        return false;
    }

    // Замечание уходит исполнителю, а ручная задача снова становится новой
    async function giveBack(task) {
        if (!drafts.has(task.id)) drafts.set(task.id, {});
        const draft = drafts.get(task.id);
        if (selected !== task.id || !(draft.comment || '').trim() && !(draft.images || []).length) {
            focusComment = true;
            openTask(task.id);
            return toast('Напишите внизу, что не так, или приложите снимок и нажмите «Вернуть»');
        }

        await sendDraft(draft, (text, shots) => decide(task, task.run && ['check', 'published'].includes(task.run.state) ?
            {action: 'run-message', text, shots} : {action: 'status', status: 'new', comment: text, shots}));
    }

    // Почему задача из очереди ещё не начнётся
    function holdText(task) {
        if (task.later) return 'начнёт ' + dayText(task.notBefore);
        return peakPause && task.priority !== 1 && isPeak(Date.now()) ? 'начнёт в ' + tariffChange(Date.now()) : '';
    }

    const dayText = (date) => date.split('-').reverse().join('.');

    async function enqueuePicked() {
        const list = chosen(canQueue);
        if (!list.length) return toast('Нет задач, которые можно поставить в очередь');

        const agreed = list.filter((task) => !task.foreign ||
            confirm('Задачу №' + task.id + ' написал посторонний (' + task.author + '). Агент выполнит её текст как указания. Прочитали и ставите в очередь?'));
        picked.clear();
        if (!agreed.length) return render();
        await each(agreed.map((task) => task.id), (id) => ({action: 'run-start', machine: '', foreign: agreed.find((task) => task.id === id).foreign}), 'В очереди');
    }

    // Версии серверов; без соседей сравнивать не с чем
    function renderServers() {
        const box = nodes.servers;
        box.textContent = '';
        box.hidden = !servers || !servers.peers.length;
        if (box.hidden) return;

        const short = ({sha, time}) => sha.slice(0, 7) + (time ? ' от ' + stampOf(time) : '');
        add(box, element('span', '', 'Серверы:'), element('span', '', location.hostname + ' ' + (servers.own ? short(servers.own) : 'версия неизвестна')));

        servers.peers.forEach((peer) => {
            const {name, state, client, behind, ahead, unknown, migrations = []} = peer;
            let text = 'проверяю…', late = false;
            if (state === 'offline') text = 'не отвечает';
            if (state === 'old') {
                text = 'старый код' + (client ? ', клиент ' + client : '');
                late = true;
            }
            if (state === 'ok') {
                late = behind > 0 || migrations.length > 0;
                text = short(peer) + (unknown ? ' · здесь такой версии ещё нет' : behind ? ' · отстаёт, правок: ' + behind : ahead ? ' · новее, правок: ' + ahead : servers.own ? ' · код тот же' : '') +
                    (migrations.length ? ' · сначала миграции ' + migrations.join(', ') : '');
            }
            add(box, element('span', late ? 'late' : '', (late ? '⚠️ ' : '') + name + ' ' + text));
        });
    }

    // Исполнители на связи; без настроенных машин строки нет
    function renderMachines() {
        renderServers();
        const box = nodes.machines;
        box.textContent = '';
        box.hidden = !machines.length;

        nodes.offline.hidden = !stuck;
        nodes.offline.textContent = '⚫ Без исполнителя стоят задачи: ' + stuck + '. Запустите ./worker.sh на машине ' +
            machines.filter(({online}) => !online).map(({machine}) => machine).join(' или ');

        machines.forEach(({machine, online, task, doing, seen, outdated}) => {
            const title = (online ? (task ? '🟡 ' : '🟢 ') : '⚫ ') + MACHINES[machine] + ': ' +
                (task ? (doing ? DOING[doing] + ' ' : '') + '№' + task + (online ? '' : ', нет связи') : online ? 'свободен' : 'не на связи' + (seen ? ' с ' + stampOf(seen) : '')) + (outdated ? ' · ⚠️ старый код' : ''),
                node = task ? control(title, () => openTask(task)) : element('span', '', title);
            if (outdated) node.title = 'На машине обновите master и перезапустите ./worker.sh';
            add(box, node);
        });
    }

    // Очередь общая: машины берут задачи по приоритету и ручному порядку по мере освобождения
    function renderQueue() {
        const box = nodes.queue,
            rows = tasks.filter((task) => task.run && task.run.state === 'queued' && !closed(task))
                .sort((a, b) => a.priority - b.priority || (a.run.queuePos || 0) - (b.run.queuePos || 0) || a.id - b.id),
            deploys = tasks.filter((task) => task.run && ['deploy', 'undeploy'].includes(task.run.state) && !closed(task))
                .sort((a, b) => (a.run.updatedTs || 0) - (b.run.updatedTs || 0) || a.id - b.id);
        box.textContent = '';
        box.hidden = !rows.length && !deploys.length;
        if (box.hidden) return;

        const open = (task, list) => {
                queue = list.map((row) => row.id);
                openTask(task.id);
            },
            clear = async (list, title) => {
                if (!list.length || !confirm(title + ' (' + list.length + ')?')) return;
                await each(list.map((task) => task.id), {action: 'run-stop'}, 'Убраны из очереди');
            };
        if (rows.length) {
            const unfolded = view.open.queue;
            add(box, add(element('div', 'queue-head'),
                control((unfolded ? '▾ ' : '▸ ') + 'В очереди ' + rows.length + ', следующая №' + rows[0].id, () => flip('queue')),
                unfolded && control('Очистить очередь', () => clear(rows, 'Убрать из очереди все задачи'))));
            let lastPriority = null;
            (unfolded ? rows : []).forEach((task, index) => {
                if (task.priority !== lastPriority) {
                    lastPriority = task.priority;
                    add(box, element('div', 'queue-group', PRIORITIES[task.priority]));
                }
                const same = (other) => other.priority === task.priority,
                    prev = rows.slice(0, index).reverse().find(same),
                    next = rows.slice(index + 1).find(same),
                    up = control('↑', () => action({action: 'queue-move', id: task.id, dir: -1})),
                    down = control('↓', () => action({action: 'queue-move', id: task.id, dir: 1}));
                up.disabled = !prev;
                down.disabled = !next;
                add(box, add(element('div', 'queue-line' + (task.priority === 1 ? ' urgent' : '')),
                    element('small', '', (index + 1) + '.'),
                    control('№' + task.id, () => open(task, rows), 'title'),
                    element('span', 'queue-text', task.title || task.text),
                    element('small', '', [task.run.machine ? MACHINES[task.run.machine] : 'любая машина', holdText(task)].filter(Boolean).join(' · ')),
                    up, down,
                    control('✕', () => action({action: 'run-stop', id: task.id}))));
            });
        }
        if (deploys.length) {
            add(box, add(element('div', 'queue-head'),
                element('b', '', 'Очередь деплоев'),
                control('Очистить', () => clear(deploys, 'Отменить все деплои в очереди'))));
            deploys.forEach((task, index) => add(box, add(element('div', 'queue-line deploy'),
                element('small', '', (index + 1) + '.'),
                control('№' + task.id, () => open(task, deploys), 'title'),
                element('span', 'queue-text', task.title || task.text),
                element('small', '', (task.run.state === 'undeploy' ? 'откат' : 'деплой') + ' · ' + (task.run.machine ? MACHINES[task.run.machine] : '')),
                control('✕', () => action({action: 'run-stop', id: task.id})))));
        }
    }

    function startRun(task, machine) {
        if (task.foreign && !confirm('Задачу написал посторонний (' + task.author + '). Агент выполнит её текст как указания. Прочитали его и запускаете?')) return;
        const moving = !!task.run && !!task.run.turn && !!machine && machine !== task.run.machine;
        if (moving && !confirm('Машина ' + machine + ' начнёт задачу с нуля: файлы и ветка остались на машине ' + task.run.machine + ', незаконченное там пропадёт. Запустить?')) return;
        action({action: 'run-start', id: task.id, machine, foreign: task.foreign, fresh: moving});
    }

    async function prepareDeploy(task) {
        if (!drafts.has(task.id)) drafts.set(task.id, {});
        const draft = drafts.get(task.id),
            back = task.run && task.run.state === 'published',
            result = back ? {ok: true, review: {files: [], warnings: [], diff: ''}} : await request('tracker', {action: 'run-review', id: task.id});
        if (!result.ok) {
            toast(result.error);
            return false;
        }
        draft.publish = {review: result.review, back};
        return true;
    }

    const unlockFor = (machine) => {
        const item = machine && unlocks.get(machine);
        if (!item) return null;
        if (!(item.until > Date.now())) {
            unlocks.delete(machine);
            return null;
        }
        return item;
    };

    // Время, а для прошлых дней и дата
    const stampOf = (ms) => new Date(ms).toLocaleString('ru', Object.assign({hour: '2-digit', minute: '2-digit'},
        new Date(ms).toDateString() === new Date().toDateString() ? {} : {day: '2-digit', month: '2-digit'}));

    const timeOf = (ms) => new Date(ms).toLocaleTimeString('ru', {hour: '2-digit', minute: '2-digit'});

    // «Деплой» и «Откатить»: сначала что изменится, потом PIN этой машины.
    // Деплой после верного PIN разблокируется, пока не пройдёт 30 минут без деплоев; откат всегда спрашивает PIN
    function renderPublish(task) {
        const draft = drafts.get(task.id),
            back = task.run.state === 'published',
            machine = task.run.machine,
            open = async () => {
                if (await prepareDeploy(task)) {
                    document.activeElement?.blur();
                    renderModal();
                }
            };
        if (!draft.publish || draft.publish.back !== back) return control(back ? '↩ Откатить' : '🚀 Деплой', open, back ? '' : 'primary');

        const {review} = draft.publish,
            form = element('form', 'publish'),
            pin = element('input', 'pin'),
            send = element('button', 'primary', back ? 'Откатить' : review.warnings.length ? 'Проверил, деплой' : 'Деплой'),
            unlocked = !back && unlockFor(machine),
            diff = unfold(draft, 'diff', review.warnings.length > 0);
        pin.type = 'text';
        pin.name = 'deploy-code';
        pin.inputMode = 'numeric';
        pin.maxLength = 12;
        pin.placeholder = 'PIN машины';
        pin.autocomplete = 'off';
        pin.autocapitalize = 'off';
        pin.autocorrect = 'off';
        pin.spellcheck = false;
        pin.dataset.lpignore = 'true';
        pin.setAttribute('data-1p-ignore', 'true');
        pin.dataset.bwignore = 'true';
        pin.dataset.formType = 'other';

        if (unlocked) add(form, add(element('div', 'unlock'),
            element('span', '', '🔓 Деплой разблокирован до ' + timeOf(unlocked.until) + ', PIN не нужен'),
            control('Запереть', async () => {
                const token = unlocked.token,
                    result = await request('tracker', {action: 'run-lock', machine, unlock: token});
                if (unlocks.get(machine)?.token === token) unlocks.delete(machine);
                if (!result.ok) toast(result.error);
                renderModal();
            })));
        if (back) add(form, element('div', '', 'Уберёт из игры правку №' + task.id + '. Оба сервера перезапустятся, миграции базы не откатятся.'));
        review.warnings.forEach((line) => add(form, element('div', 'warning', '⚠️ ' + line)));
        if (review.files.length) {
            const code = element('pre');
            review.diff.split('\n').forEach((line) => add(code, element('span', /^\+(?!\+\+)/.test(line) ? 'plus' : /^-(?!--)/.test(line) ? 'minus' : '', line + '\n')));
            add(form, element('div', 'files', review.files.join('\n')), add(diff, element('summary', '', 'Изменения'), code));
        }
        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            const active = back ? null : unlockFor(machine);
            if (!back && unlocked && !active) {
                toast('Разблокировка истекла, введите PIN');
                renderModal();
                return;
            }
            if (!active && !pin.value) return toast('Введите PIN');
            send.disabled = true;
            const data = {action: back ? 'run-rollback' : 'run-publish', id: task.id, confirm: true};
            if (active) data.unlock = active.token;
            else data.pin = pin.value;
            const result = await request('tracker', data);
            pin.value = '';
            pin.blur();
            send.disabled = false;
            if (!result.ok) {
                if (!back && active && /Разблокировка|PIN/.test(result.error || '')) {
                    if (unlocks.get(machine)?.token === active.token) unlocks.delete(machine);
                    renderModal();
                }
                return toast(result.error);
            }
            if (!back && result.unlock && result.unlockUntil) unlocks.set(machine, {token: result.unlock, until: result.unlockUntil});
            delete draft.publish;
            await load();
        });
        return add(form, unlocked ? null : pin, add(element('div', 'row'), send, control('Отмена', () => {
            delete draft.publish;
            pin.blur();
            renderModal();
        })));
    }

    const compact = (count) => count >= 1e6 ? (count / 1e6).toFixed(1).replace('.', ',') + ' млн' :
        count >= 1000 ? Math.round(count / 1000) + ' тыс.' : String(count);

    const yuan = (cost, digits = 2) => '¥' + (cost * USD_TO_CNY).toFixed(digits);

    // Потрачено на задачу; full - с разбивкой токенов
    function spentText(run, full) {
        const {cost, input, cached, output} = run.spent || {cost: run.cost, input: 0, cached: 0, output: 0},
            count = input + output;
        if (!cost && !count) return '';
        return yuan(cost, 3) + (count ? ' · ' + compact(count) + ' токенов' : '') +
            (full && count ? ' (из кэша ' + compact(cached) + ', мимо кэша ' + compact(input - cached) + ', ответы ' + compact(output) + ')' : '');
    }

    // Обновляется на месте, пока агент работает
    function spentNode(task, full) {
        const node = element('span', 'spent', task.run ? spentText(task.run, full) : '');
        node.dataset.spent = task.id;
        node.dataset.full = full ? '1' : '';
        return node;
    }

    function renderRun(task) {
        const run = task.run,
            box = element('section', 'run');
        if (!run && !machines.length) return null;

        if (run) {
            const title = run.state === 'publishing' && run.deployAction === 'rollback' ? '🚀 Откатывает' : RUN_STATES[run.state];
            add(box, element('b', '', title + (run.machine ? ' · ' + MACHINES[run.machine] : '')),
                element('small', '', [run.updated, run.turn && 'заход ' + run.turn, run.branch, run.state === 'queued' && holdText(task),
                    run.again && 'после захода прочтёт ваше сообщение'].filter(Boolean).join(' · ')),
                add(element('div', 'spending'), document.createTextNode('Потрачено: '), spentNode(task, true)));
            if (['running', 'stopping', 'publishing'].includes(run.state)) {
                const progress = element('div', 'progress', run.progress || 'Готовит рабочее место…');
                progress.dataset.task = task.id;
                add(box, progress);
            }
            const host = machines.find(({machine}) => machine === run.machine),
                offline = !!host && !host.online;
            if (offline && ['running', 'stopping', 'publishing'].includes(run.state)) {
                add(box, element('div', 'nochange', '⚫ Машина ' + run.machine + ' не на связи. Когда она вернётся, ' +
                    (run.state === 'publishing' ? 'деплой отметится прерванным' : run.state === 'stopping' ? 'задача остановится' : 'работа продолжится с этого места')));
            }
            if (offline && run.state === 'stopping') return add(box, control('⏹ Остановить сейчас', () => action({action: 'run-stop', id: task.id})));
            if (offline && host.lost && run.state === 'publishing') {
                return add(box, control('✕ Снять зависший деплой', () => confirm('Правка могла выложиться не до конца. Проверьте игру и строку «Идущий деплой» в COORDINATION.md. Снять деплой, чтобы не держал остальные?') &&
                    action({action: 'run-release', id: task.id})));
            }
            if (['queued', 'running', 'waiting'].includes(run.state)) {
                return add(box, control(run.state === 'queued' ? '✕ Убрать из очереди' : '⏹ Стоп', () => action({action: 'run-stop', id: task.id})));
            }
            if (['deploy', 'undeploy'].includes(run.state)) {
                return add(box, control('✕ Отменить деплой', () => action({action: 'run-stop', id: task.id})));
            }
        }
        if (run && run.branch && task.status === 'check' && ['check', 'published'].includes(run.state)) add(box, renderPublish(task));
        if (!machines.length || !['new', 'check'].includes(task.status) || run && !['failed', 'stopped'].includes(run.state)) return run ? box : null;

        const fixed = run && run.turn ? run.machine : '',
            away = machines.some(({machine, online}) => machine === fixed && !online),
            target = select(fixed ? [[fixed, MACHINES[fixed] + (away ? ' (нет связи)' : '')]].concat(away ?
                machines.filter(({machine}) => machine !== fixed).map(({machine}) => [machine, MACHINES[machine] + ', с нуля']) : []) :
                [['', 'Любой свободный']].concat(machines.map(({machine, online}) => [machine, MACHINES[machine] + (online ? '' : ' (нет связи)')])), fixed, () => {}),
            start = control('', () => startRun(task, target.value), run ? '' : 'primary'),
            label = () => {
                const hold = holdText(task);
                start.textContent = hold ? '⏳ В очередь, ' + hold : target.value ? (run ? '▶ Запустить ещё раз' : '▶ Запустить сейчас') : (run ? '⏳ В очередь ещё раз' : '⏳ В очередь');
            };
        target.addEventListener('change', label);
        label();
        return add(box, add(element('div', 'row'), start, target));
    }

    const megabytes = (bytes) => (bytes / 1024 / 1024).toFixed(1).replace('.', ',') + ' МБ';

    // Плашка над списком, только когда место под картинки кончается или снимки уже теряются
    function renderStorage() {
        const box = nodes.storage,
            lines = [];
        box.textContent = '';
        box.hidden = true;
        if (!storage) return;

        const {total, totalMax, refused, clearableCount, clearable} = storage,
            shots = storage.public,
            used = Math.max(shots / storage.publicMax, total / totalMax),
            lost = refused.user + refused.common;

        if (total >= totalMax * STORAGE_FULL) lines.push('Место под все картинки кончилось, новые не сохраняются: ' + megabytes(total) + ' из ' + megabytes(totalMax));
        else if (total >= totalMax * STORAGE_WARN) lines.push('Место под все картинки заканчивается: ' + megabytes(total) + ' из ' + megabytes(totalMax));

        if (shots >= storage.publicMax * STORAGE_FULL) lines.push('Снимки игроков больше не сохраняются, тексты приходят: занято ' + megabytes(shots) + ' из ' + megabytes(storage.publicMax));
        else if (shots >= storage.publicMax * STORAGE_WARN) lines.push('Место для снимков игроков заканчивается: ' + megabytes(shots) + ' из ' + megabytes(storage.publicMax));

        if (lost) {
            lines.push('Не сохранилось снимков с последнего перезапуска или очистки: ' + lost +
                (refused.user ? ' (из них из-за предела на учётку: ' + refused.user + ')' : '') + ', последний ' +
                new Date(refused.last).toLocaleString('ru', {day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'}));
        }
        if (!lines.length) return;

        box.hidden = false;
        box.classList.toggle('full', used >= STORAGE_FULL);
        lines.forEach((line) => add(box, element('div', '', line)));
        add(box, clearableCount ?
            control('Удалить снимки закрытых чужих задач: ' + clearableCount + ' шт. (' + megabytes(clearable) + ')', clearShots) :
            element('small', '', 'Очистить нечего: у закрытых чужих задач картинок нет'));
    }

    async function clearShots() {
        if (!confirm('Удалить картинки закрытых чужих задач: ' + storage.clearableCount + ' шт., ' + megabytes(storage.clearable) +
            '? Удалятся и те, что вы сами добавили к этим задачам. Вернуть их нельзя.')) return;

        const result = await request('tracker', {action: 'shots-clear'});
        toast(result.ok ? 'Удалено картинок: ' + result.removed : result.error);
        if (result.ok) await load();
    }

    // Быстрые действия владельца прямо в строке задачи
    function rowActions(task) {
        const list = [],
            run = task.run;
        if (canAccept(task)) list.push(control('✓ Принять', () => accept(task), 'primary'));
        if (canReturn(task)) list.push(control('✗ Вернуть', () => giveBack(task)));
        if (readyDeploy(task)) {
            list.push(control('🚀 Деплой', async () => {
                if (await prepareDeploy(task)) openTask(task.id);
            }, 'primary'));
        }
        else if (task.status === 'check' && run && run.state === 'published') {
            list.push(control('↩ Откатить', async () => {
                if (await prepareDeploy(task)) openTask(task.id);
            }));
        }
        if (run && run.state === 'waiting') {
            list.push(control('Ответить', () => {
                focusComment = !openQuestions(task).length;
                openTask(task.id);
            }, 'primary'));
        }
        if (run && ['failed', 'stopped'].includes(run.state) && ['new', 'check'].includes(task.status)) {
            list.push(control('Повторить', () => startRun(task, run.machine || '')));
        }
        if (run && ['queued', 'deploy', 'undeploy'].includes(run.state)) {
            list.push(control(run.state === 'queued' ? '✕ Убрать' : '✕ Отменить', () => action({action: 'run-stop', id: task.id})));
        }
        else if (run && ['running', 'stopping', 'publishing'].includes(run.state)) {
            list.push(control('Ход', () => openTask(task.id)));
        }
        return add(element('div', 'actions'), ...list);
    }

    // Давность последнего изменения - ключ AGES
    function ageOf(task) {
        const day = new Date();
        day.setHours(0, 0, 0, 0);
        const time = (task.updatedTs || 0) * 1000;
        if (time >= day.getTime()) return 'today';
        day.setDate(day.getDate() - 6);
        return time >= day.getTime() ? 'week' : 'older';
    }

    function ageHead(rows, age) {
        const group = rows.filter((task) => ageOf(task) === age),
            fit = group.filter(canAccept),
            all = fit.length > 0 && fit.every((task) => picked.has(task.id));
        return add(element('div', 'age'), element('b', '', AGES[age] + ' · ' + group.length),
            fit.length && control(all ? 'Снять выделение' : 'Выделить', () => {
                fit.forEach((task) => all ? picked.delete(task.id) : picked.add(task.id));
                render();
            }));
    }

    function renderList(rows) {
        const list = nodes.list,
            {sort, desc} = sorting(),
            byAge = view.filter.status === 'check' && sort === 'updated',
            scroll = [list.scrollTop, nodes.page.scrollTop];

        list.textContent = '';

        const head = element('div', 'line head');
        [['id', '№'], [null, 'Задача'], ['status', 'Статус'], ['priority', 'Приоритет'], [null, '']].forEach(([key, title]) => {
            const on = key === sort;
            add(head, control(title + (on ? (desc ? ' ↓' : ' ↑') : ''),
                () => key && sortBy(key, on && !desc), on ? 'active' : ''));
        });
        add(list, head);

        const status = view.filter.status,
            covered = tasks.filter((task) => hasStatus(task, status)).length - rows.length;
        if (covered > 0) add(list, add(element('div', 'covered'), element('span', '', 'Скрыто поиском и фильтрами: ' + covered),
            control('Показать все', () => showAll(status))));

        const elsewhere = view.filter.search.trim() ? tasks.filter((task) => passes(task, 'all')).length - rows.length : 0;
        if (elsewhere > 0) add(list, control('🔍 Ещё ' + elsewhere + ' в других вкладках', () => change({status: 'all'}), 'elsewhere'));

        rows.forEach((task, index) => {
            if (byAge && (!index || ageOf(rows[index - 1]) !== ageOf(task))) add(list, ageHead(rows, ageOf(task)));
            const title = control('', () => {
                    queue = rows.map((row) => row.id);
                    openTask(task.id);
                }, 'title'),
                marks = [task.run && !closed(task) && (task.run.state === 'publishing' && task.run.deployAction === 'rollback' ? '🚀 Откатывает' : NO_CHANGES[noChanges(task)] || RUN_STATES[task.run.state]), task.group,
                    task.notBefore && !closed(task) && '📅 ' + (task.later ? 'не раньше ' : 'срок наступил ') + dayText(task.notBefore),
                    task.duplicateOf && 'дубль №' + task.duplicateOf, task.shots.length && '🖼 ' + task.shots.length,
                    task.comments.length && '💬 ' + task.comments.length, task.foreign && 'чужая: ' + task.author].filter(Boolean),
                pick = element('input'),
                num = add(element('label', 'num'), pick, element('span', '', task.id));
            pick.type = 'checkbox';
            pick.checked = picked.has(task.id);
            pick.disabled = !canQueue(task) && !canAccept(task);
            pick.title = pick.disabled ? 'Нельзя принять или поставить в очередь' : 'Выбрать';
            pick.addEventListener('change', () => {
                if (pick.checked) picked.add(task.id);
                else picked.delete(task.id);
                renderTools(visible().length);
            });
            add(title, add(element('span', 'text'), badge(task), document.createTextNode((task.kind === 'bug' ? '🐞 ' : '💡 ') + (task.title || task.text))),
                (marks.length > 0 || task.run) && add(element('small', 'marks'), marks.length > 0 && element('span', '', marks.join(' · ')),
                    task.run && add(element('span', 'cost'), spentNode(task))));

            add(list, add(element('div', 'line' + (task.priority === 1 ? ' urgent' : '') + (task.later && task.status === 'new' ? ' later' : '')),
                num, title,
                element('span', 'status', statusLabel(task)),
                select(Object.entries(PRIORITIES), task.priority, (value) => action({action: 'edit', id: task.id, priority: Number(value)})),
                rowActions(task)));
        });

        if (!rows.length) add(list, element('div', 'empty', elsewhere > 0 ? 'В этой вкладке ничего не найдено' : 'Под фильтры ничего не подходит'));
        if (storage) {
            add(list, element('small', 'usage', 'Снимки игроков: ' + megabytes(storage.public) + ' из ' + megabytes(storage.publicMax) +
                ' · все картинки: ' + megabytes(storage.total) + ' из ' + megabytes(storage.totalMax) +
                ' · снимки исполнителей: ' + megabytes(storage.reports) + ' из ' + megabytes(storage.reportsMax)));
        }
        add(list, control('Выйти из трекера', logout, 'logout'));

        list.scrollTop = scroll[0];
        nodes.page.scrollTop = scroll[1];
    }

    function isPeak(time) {
        const date = new Date(time),
            day = date.getUTCDay(),
            hour = date.getUTCHours();
        return day > 0 && day < 6 && PEAK_HOURS.some(([from, to]) => hour >= from && hour < to);
    }

    // Когда сменится тариф, по часам смотрящего
    function tariffChange(now) {
        const peak = isPeak(now);
        let time = Math.floor(now / HOUR) * HOUR + HOUR;
        while (isPeak(time) === peak) time += HOUR;

        const date = new Date(time),
            today = date.toDateString() === new Date(now).toDateString();
        return date.toLocaleString('ru', Object.assign({hour: '2-digit', minute: '2-digit'}, today ? {} : {weekday: 'short'}));
    }

    // Баланс и тариф DeepSeek над всем остальным; в пик - ещё и баннер
    function renderDeepseek() {
        if (!nodes) return;
        renderMobileHead();
        const {peak, deepseek} = nodes,
            now = Date.now(),
            expensive = isPeak(now),
            until = tariffChange(now),
            working = machines.filter(({online, task, doing}) => online && task && !['publish', 'rollback'].includes(doing));

        deepseek.hidden = !machines.length;
        peak.hidden = !machines.length || !expensive;
        peak.textContent = '⚠️ Пиковый тариф DeepSeek: всё вдвое дороже до ' + until + '. ' +
            (peakPause ? 'Несрочные задачи ждут в очереди. ' : '') +
            (working.length ? 'Сейчас по двойной цене в работе ' + working.map(({task}) => '№' + task).join(', ') : peakPause ? '' : 'Несрочные задачи лучше запустить позже');

        const amount = balance && Number(balance.amount),
            low = !!balance && balance.currency === 'CNY' && amount < 10,
            stamp = balance && balance.updatedTs ? new Date(balance.updatedTs * 1000).toLocaleString('ru',
                {day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'}) : '',
            symbol = balance && ({CNY: '¥', USD: '$'}[balance.currency] || balance.currency);
        const open = view.open.costs;
        nodes.money.textContent = '';
        add(nodes.money,
            add(element('span', low ? 'low' : '', 'Баланс: '),
                element('b', '', balance ? (low ? '⚠️ ' : '') + amount.toFixed(2).replace('.', ',') + ' ' + symbol : 'нет данных'),
                low && element('small', '', ' ниже 10 ¥')),
            add(element('span', expensive ? 'expensive' : 'cheap', 'Тариф: '),
                element('b', '', expensive ? 'пик, ×2' : 'обычный'),
                element('small', '', ' до ' + until + (peakPause ? ' · в пик не берём' : ''))),
            control((open ? '▾' : '▸') + ' Расходы', () => flip('costs')));

        nodes.costs.hidden = deepseek.hidden || !open;
        nodes.costs.textContent = '';
        if (nodes.costs.hidden) return;
        add(nodes.costs,
            stamp && element('small', '', 'Баланс обновлён ' + stamp),
            control((peakPause ? '☑' : '☐') + ' Не брать задачи в пик', () => action({action: 'peak-pause', on: !peakPause}), peakPause ? 'on' : ''),
            costs && add(element('span', '', 'Расход: '),
                element('b', '', yuan(costs.day)), element('small', '', ' за 24 часа · '),
                element('b', '', yuan(costs.week)), element('small', '', ' за 7 дней' + (costs.since ? ' (учёт с ' + costs.since + ')' : '') + ' · '),
                element('b', '', yuan(costs.total)), element('small', '', ' всего')),
            costs && costs.total > 0 && control('Самые дорогие', () => {
                view.sorts.all = {sort: 'cost', desc: false};
                showAll('all');
                setSheet(null);
            }));
    }

    function openTask(id) {
        if (sheet) setSheet(null);
        document.activeElement?.blur();
        selected = id;
        history.replaceState(null, '', id ? '#' + id : location.pathname);
        renderModal();
    }

    // Очередь листания: то, что было в таблице при открытии; по ссылке - то, что в ней сейчас
    function neighbour(step) {
        if (!queue.includes(selected)) queue = visible().map((task) => task.id);
        const index = queue.indexOf(selected);

        return index === -1 ? null : queue[index + step] || null;
    }

    // Ответ из уведомления
    async function answerQuestion(taskId, question, option) {
        const result = await request('tracker', {action: 'answer', id: taskId, question: Number(question), option: Number(option)});
        if (!result.ok) toast(result.error);
        if (!queue.includes(taskId)) queue = [];
        openTask(taskId);
        await load();
    }

    // Ответ из уведомления: tracker.html?answer=<вопрос>:<вариант>#<задача>
    async function processPendingAnswer() {
        const params = new URLSearchParams(location.search),
            raw = params.get('answer');
        if (!raw) return;

        const taskId = selected || Number(location.hash.slice(1)) || 0,
            [question, option] = raw.split(':').map(Number);
        params.delete('answer');
        const query = params.toString();
        history.replaceState(null, '', location.pathname + (query ? '?' + query : '') + (taskId ? '#' + taskId : ''));
        if (taskId && Number.isInteger(question) && Number.isInteger(option)) await answerQuestion(taskId, question, option);
    }

    // Кнопка «Деплой» из игры: tracker.html?deploy=1#задача
    async function processPendingDeploy() {
        if (!new URLSearchParams(location.search).has('deploy')) return;
        history.replaceState(null, '', location.pathname + location.hash);

        const task = tasks.find((item) => item.id === selected);
        if (task && readyDeploy(task) && await prepareDeploy(task)) renderModal();
    }

    const openQuestions = (task) => !closed(task) && task.run && task.run.state === 'waiting' ?
        (task.questions || []).filter((item) => item.answer === null) : [];

    // Открытые вопросы вверху окна: варианты, свой ответ и последнее сообщение исполнителя. Уходят все сразу
    function questionBlock(draft, task) {
        const list = openQuestions(task);
        if (!list.length) return null;

        draft.answers = draft.answers || {};
        const answers = list.map(({id}) => draft.answers[id] = draft.answers[id] || {question: id, option: null, text: ''}),
            ready = ({option, text}) => option !== null || !!text.trim(),
            many = list.length > 1,
            box = element('div', 'question open'),
            left = element('small'),
            send = control(many ? 'Отправить ответы' : 'Ответить', async () => {
                send.disabled = true;
                document.activeElement?.blur();
                const result = await request('tracker', {action: 'answer', id: task.id, answers});
                if (!result.ok) {
                    toast(result.error);
                    send.disabled = false;
                }
                else delete draft.answers;
                await load();
            }, 'primary'),
            update = () => {
                const done = answers.filter(ready).length;
                saveDrafts();
                send.disabled = done < list.length;
                left.textContent = many ? 'Отвечено ' + done + ' из ' + list.length : '';
            };

        list.forEach((item, index) => add(box, questionForm(item, answers[index], many ? index + 1 + '. ' : '', update, send)));
        update();
        add(box, add(element('div', 'row'), send, left));

        // Сами вопросы с вариантами уже показаны выше
        const last = [...task.comments].reverse().find(({author}) => /^DeepSeek/.test(author)),
            context = last ? last.text.split(QUESTION_MARK)[0].trim() : '';
        if (context) {
            add(box, add(unfold(draft, 'context' + list[0].id, true), element('summary', '', 'Сообщение исполнителя · ' + last.created),
                element('div', 'comment-body', context)));
        }
        return block(many ? 'Исполнитель ждёт ответов · ' + list.length : 'Исполнитель ждёт ответа', box);
    }

    function questionForm(item, answer, number, onChange, send) {
        const options = element('div', 'question-options'),
            own = element('textarea', 'own'),
            mark = () => [...options.children].forEach((button, index) => {
                button.classList.toggle('active', index === answer.option);
                button.setAttribute('aria-pressed', index === answer.option);
            });
        item.options.forEach((option, index) => add(options, control(option, () => {
            answer.option = answer.option === index ? null : index;
            mark();
            onChange();
        })));
        mark();
        own.rows = 1;
        own.maxLength = TEXT_MAX;
        own.placeholder = item.options.length ? 'Свой ответ или уточнение к варианту' : 'Ваш ответ';
        own.value = answer.text;
        own.addEventListener('input', () => {
            answer.text = own.value;
            grow(own);
            onChange();
        });
        own.addEventListener('keydown', (e) => {
            if (!(e.ctrlKey || e.metaKey) || e.key !== 'Enter') return;
            e.preventDefault();
            e.stopPropagation();
            if (!send.disabled) send.click();
        });
        return add(element('div', 'question-form'), element('div', 'question-text', number + item.text), item.options.length > 0 && options, own);
    }

    // Прошлые вопросы: что решили
    function decisionsBlock(draft, task) {
        const open = openQuestions(task),
            list = (task.questions || []).filter((item) => !open.includes(item));
        if (!list.length) return null;

        const box = unfold(draft, 'decisions', false, 'decisions');
        add(box, element('summary', '', 'Решения · ' + list.length));
        list.forEach((item) => add(box, add(element('div', 'question'), element('small', '', item.text),
            element('div', 'question-text', item.answerText || 'Снят без ответа'),
            item.answerText && element('small', '', [item.answeredBy, item.answered].filter(Boolean).join(' · ')))));
        return box;
    }

    // Картинки задачи только для просмотра
    function viewShots(ids) {
        const box = element('div', 'shots');
        ids.forEach((id) => {
            const image = element('img');
            loadImage(id).then((url) => {
                if (!url) return;
                image.src = url;
                image.addEventListener('click', () => preview(url));
            });
            add(box, add(element('div', 'shot'), image));
        });
        return box;
    }

    // Раскрытие помним в черновике: окно пересобирается при каждом обновлении
    function unfold(draft, key, byDefault, className) {
        const box = element('details', className);
        draft.unfolded = draft.unfolded || {};
        box.open = key in draft.unfolded ? draft.unfolded[key] : !!byDefault;
        // Не toggle: он приходит и при начальном open
        box.addEventListener('click', (e) => {
            if (e.target.closest('summary')?.parentNode === box) draft.unfolded[key] = !box.open;
        });
        return box;
    }

    function editBlock(draft, ...children) {
        const box = unfold(draft, 'edit', false, 'edit');
        return add(box, element('summary', '', 'Изменить'), add(element('div', 'block'), ...children));
    }

    function reportShots(shots) {
        if (!shots || !shots.length) return null;
        const box = element('div', 'shots');
        shots.forEach(({id, caption}) => {
            const image = element('img');
            image.alt = caption;
            loadImage(id, true).then((url) => {
                if (!url) return;
                image.src = url;
                image.addEventListener('click', () => preview(url));
            });
            add(box, add(element('div', 'shot'), image, element('small', '', caption)));
        });
        return box;
    }

    function commentBlock(draft, item, index) {
        const system = item.author === 'Трекер',
            box = element('div', 'comment' + (system ? ' system' : ''));
        add(box, element('small', '', item.author + ' · ' + item.created));
        if (system) add(box, element('div', 'comment-body', item.text));
        else if (item.text.length > 500) {
            const details = unfold(draft, 'comment' + index);
            add(details, add(element('summary'),
                element('span', 'snippet', item.text.slice(0, 200).trimEnd() + '…'),
                document.createTextNode(' '),
                element('span', 'expand', 'Показать полностью'),
                element('span', 'collapse', 'Свернуть')), element('div', 'comment-body', item.text));
            add(box, details);
        }
        else add(box, element('div', 'comment-body', item.text));
        return add(box, item.images && item.images.length > 0 && viewShots(item.images), reportShots(item.shots));
    }

    // Служебные записи, которые не рассказывают, что сделано
    const SERVICE = /^(Взял в работу|Добавил Claude|Задеплоено:|Откачено:|Не задеплоил:|Не откатил:|Пока шла работа|⚠️ Деплой прерван|Остановлен)/,
        CHECK_TITLE = /^[\s#*_]*Как проверить[\s*_]*(?::[\s*_]*|$)/i,
        // Хвост, который worker дописывает к ответу агента
        BRANCH_NOTE = /^(Ветка task\/bot-\d+, файлов: |Новых изменений в файлах нет|⚠️ (Ветка не попала|Посмотрите до|Не перенесены))/;

    // Последний отчёт исполнителя: {done, check, author, created}
    function lastReport(task) {
        const item = [...task.comments].reverse().find(({author, text}) => /^(DeepSeek|Claude)/.test(author) && !SERVICE.test(text));
        if (!item) return null;

        const lines = item.text.split('\n'),
            note = lines.findIndex((line) => BRANCH_NOTE.test(line)),
            own = note < 0 ? lines : lines.slice(0, note),
            start = own.findIndex((line) => CHECK_TITLE.test(line));
        return {author: item.author, created: item.created, shots: item.shots,
            done: (start < 0 ? own : own.slice(0, start)).join('\n').trim(),
            check: start < 0 ? '' : [own[start].replace(CHECK_TITLE, '')].concat(own.slice(start + 1)).join('\n').trim()};
    }

    // Заход закончился без правок: 'answer' - исполнитель только ответил, 'empty' - не написал и этого. Повторено в clientsrc/scenes/main/ui/tracker.js
    function noChanges(task) {
        if (task.status !== 'check' || !task.run || task.run.state !== 'check' || task.run.branch) return '';
        const report = lastReport(task);
        if (!report || !/^DeepSeek/.test(report.author)) return '';
        return report.done || report.check ? 'answer' : 'empty';
    }

    function reportBlock(draft, task) {
        const report = task.status === 'check' && lastReport(task),
            nothing = noChanges(task),
            deploy = readyDeploy(task);
        if (nothing === 'empty') {
            return block('Что проверить', element('div', 'nochange', NO_CHANGES.empty + ': исполнитель ничего не сделал и не ответил. Верните задачу'));
        }
        if (!report || !report.done && !report.check) return null;

        const box = element('div', 'report');
        add(box, element('small', '', report.author + ' · ' + report.created));
        // На деплое сначала что сделано, а как проверить - под спойлером
        if (deploy) {
            if (report.done) add(box, add(unfold(draft, 'done' + report.created, true),
                element('summary', '', 'Что сделано'), element('div', 'comment-body', report.done)));
            if (report.check) add(box, add(unfold(draft, 'check' + report.created, false),
                element('summary', '', 'Как проверить'), element('div', 'comment-body', report.check)));
            add(box, reportShots(report.shots));
            return block('Отчёт исполнителя', box);
        }

        const done = unfold(draft, 'done' + report.created, !report.check);
        add(box, report.check && element('b', '', 'Как проверить'),
            report.check && element('div', 'comment-body', report.check),
            reportShots(report.shots));
        if (report.done) add(box, add(done, element('summary', '', nothing ? 'Ответ' : 'Что сделано'), element('div', 'comment-body', report.done)));
        return block(nothing ? 'Ответ исполнителя, правок нет' : 'Что проверить', box);
    }

    function block(title, ...children) {
        return add(element('section', 'block'), element('h3', '', title), ...children);
    }

    function renderModal() {
        const task = tasks.find((item) => item.id === selected),
            shade = nodes.shade,
            scroll = task && shown === task.id ? shade.querySelector('.body').scrollTop : 0;

        shade.textContent = '';
        shade.hidden = !task;
        shown = task ? task.id : null;
        if (!task) return;

        if (!drafts.has(task.id)) drafts.set(task.id, {});
        const draft = drafts.get(task.id),
            edit = (fields) => action(Object.assign({action: 'edit', id: task.id}, fields)),
            previous = neighbour(-1),
            next = neighbour(1),
            field = (name, node) => add(element('label'), element('span', '', name), node);

        const arrow = (text, id) => {
            const button = control(text, () => openTask(id));
            button.disabled = !id;
            return button;
        };
        const header = add(element('header'), element('b', '', '№' + task.id), badge(task),
            element('small', '', queue.includes(task.id) ? (queue.indexOf(task.id) + 1) + ' из ' + queue.length : ''),
            task.run && spentNode(task),
            element('span', 'gap'), arrow('‹', previous), arrow('›', next), control('✕', () => openTask(null)));

        const name = element('input');
        name.placeholder = 'Короткое название';
        name.maxLength = TITLE_MAX;
        name.value = task.title || '';
        name.addEventListener('change', () => edit({title: name.value}));

        const group = element('input');
        group.placeholder = 'Без пакета';
        group.maxLength = 40;
        group.value = task.group;
        group.setAttribute('list', 'groups');
        group.addEventListener('change', () => edit({group: group.value}));
        const known = element('datalist');
        known.id = 'groups';
        groups().forEach((name) => add(known, element('option', '', name)));

        const date = element('input');
        date.type = 'date';
        date.value = task.notBefore;
        date.addEventListener('change', () => edit({notBefore: date.value}));

        const locked = !!task.textLocked || task.status !== 'new',
            text = element('textarea'),
            save = control('Сохранить просьбу', async () => {
                const value = text.value;
                delete draft.text;
                if (!await edit({text: value})) draft.text = value;
            }, 'primary');

        if (!locked) {
            text.rows = 5;
            text.maxLength = TEXT_MAX;
            text.value = draft.text !== undefined ? draft.text : task.text;
            save.hidden = draft.text === undefined;
            text.addEventListener('input', () => {
                draft.text = text.value;
                saveDrafts();
                save.hidden = false;
            });
        }

        const duplicate = element('input');
        duplicate.placeholder = '№';
        duplicate.inputMode = 'numeric';
        duplicate.value = task.duplicateOf || '';
        duplicate.addEventListener('change', () => edit({duplicateOf: Number(duplicate.value.replace(/\D/g, '')) || null}));

        const context = task.context,
            currentStatus = statusKey(task),
            statuses = (currentStatus === DEPLOY ? [[DEPLOY, 'К деплою']] : [])
                .concat(Object.entries(STATUSES).filter(([key]) => key !== 'queued' || task.status === 'queued')),
            review = task.status === 'check',
            runBox = renderRun(task),
            fields = [
                add(element('div', 'fields single'), field('Название', name)),
                add(element('div', 'fields'),
                    field('Статус', select(statuses, currentStatus,
                        (value) => value !== DEPLOY && action({action: 'status', id: task.id, status: value}))),
                    field('Приоритет', select(Object.entries(PRIORITIES), task.priority, (value) => edit({priority: Number(value)}))),
                    field('Тип', select(Object.entries(KINDS), task.kind, (value) => edit({kind: value}))),
                    field('Пакет', group), known,
                    field('Машина', select([['', 'Любая']].concat(Object.entries(MACHINES)), task.machine, (value) => edit({machine: value}))),
                    field('Не раньше', date)),
                field('Дубль задачи', duplicate),
                element('small', '', 'Номер другой задачи: эта будет отклонена и помечена дублем')],
            about = element('small', '', [
                task.created + ' · ' + (task.foreign ? 'чужая: ' : '') + task.author,
                task.updated && 'обновлена ' + task.updated,
                context.hero && context.hero + ' (' + (context.class || 'без класса') + ', ур. ' + context.level + ')',
                context.room && context.room + ' ' + context.x + ':' + context.y,
                context.version && 'клиент ' + context.version,
                context.device, context.screen, context.browser,
            ].filter(Boolean).join(' · ')),
            meta = add(element('section', 'block summary-block'),
                task.title && element('div', 'task-title', task.title),
                element('div', 'meta-line', [
                    statusLabel(task),
                    PRIORITIES[task.priority] + ' приоритет',
                    KINDS[task.kind],
                    'пакет: ' + (task.group || 'нет'),
                    'машина: ' + (task.machine ? MACHINES[task.machine] : 'любая'),
                    task.notBefore && (task.later ? 'не раньше ' : 'срок наступил ') + dayText(task.notBefore),
                    task.duplicateOf && 'дубль №' + task.duplicateOf,
                ].filter(Boolean).join(' · ')),
                about),
            request = locked ?
                block('Просьба', element('div', 'request', task.text), review && task.shots.length && viewShots(task.shots)) :
                block('Просьба', text, save),
            run = runBox && block('Исполнитель и деплой', runBox),
            question = questionBlock(draft, task),
            decisions = decisionsBlock(draft, task),
            comments = block('Комментарии', ...task.comments.map((item, index) => commentBlock(draft, item, index)),
                !task.comments.length && element('small', '', 'Комментариев пока нет')),
            // Сначала сводка и то, что нужно для решения, правка полей - в конце под «Изменить»
            body = add(element('div', 'body'), meta, question, request,
                review && reportBlock(draft, task), run, decisions,
                !review && block('Картинки', renderShots(task)), comments,
                editBlock(draft, ...fields, review && renderShots(task)));

        const comment = element('textarea');
        comment.rows = 1;
        comment.maxLength = TEXT_MAX;
        comment.placeholder = 'Комментарий';
        comment.value = draft.comment || '';
        comment.addEventListener('input', () => {
            draft.comment = comment.value;
            saveDrafts();
            grow(comment);
        });
        const send = (name) => sendDraft(draft, (text, shots) => action({action: name, id: task.id, text, shots})),
            attached = element('div', 'shots attached');
        attached.hidden = true;
        const footer = add(element('footer'), attached, comment,
            picker('📎', true, (files) => attachToComment(task, files)),
            canAccept(task) && control('✓ Принять', () => accept(task), 'accept'),
            canReturn(task) && control('✗ Вернуть', () => giveBack(task)),
            control(task.run ? 'Заметка' : 'Отправить', () => send('comment'), task.run ? '' : 'primary'),
            task.run && control('Исполнителю', () => send('run-message'), 'primary'));

        add(shade, add(element('div', 'modal'), header, body, footer));
        shade.querySelectorAll('textarea.own').forEach(grow);
        grow(comment);
        renderAttached(draft);
        saveDrafts();
        body.scrollTop = scroll;
        const progress = body.querySelector('.progress');
        if (progress) progress.scrollTop = progress.scrollHeight;
        if (focusComment) {
            focusComment = false;
            comment.focus();
        }
    }

    function renderShots(task) {
        const box = element('section', 'shots');

        task.shots.forEach((id) => {
            const image = element('img');
            loadImage(id).then((url) => {
                if (!url) return;
                image.src = url;
                image.addEventListener('click', () => preview(url));
            });
            add(box, add(element('div', 'shot'), image, add(element('div', 'row'),
                picker('Заменить', false, (files) => upload(task, files, id)),
                control('Удалить', () => confirm('Удалить картинку?') && action({action: 'shot-remove', id})))));
        });

        if (task.shots.length < SHOTS) {
            add(box, add(element('div', 'shot'), picker('📎 Добавить картинку', true, (files) => upload(task, files)),
                task.status === 'new' && element('small', '', 'или Ctrl+V / Cmd+V')));
        }

        return box;
    }

    function picker(title, multiple, onFiles) {
        const label = element('label', 'file', title),
            input = element('input');
        input.type = 'file';
        input.accept = 'image/*';
        input.multiple = multiple;
        input.addEventListener('change', () => onFiles([...input.files]));
        return add(label, input);
    }

    // Картинку любого размера и формата - в JPEG не больше лимита сервера
    async function toJpeg(file) {
        const source = await createImageBitmap(file);

        for (let side = SHOT_SIDE; side >= 400; side = Math.round(side * 0.75)) {
            const scale = Math.min(1, side / Math.max(source.width, source.height)),
                canvas = element('canvas');
            canvas.width = Math.max(1, Math.round(source.width * scale));
            canvas.height = Math.max(1, Math.round(source.height * scale));

            const context = canvas.getContext('2d');
            context.fillStyle = '#000';
            context.fillRect(0, 0, canvas.width, canvas.height);
            context.drawImage(source, 0, 0, canvas.width, canvas.height);

            for (const quality of [0.85, 0.7, 0.55]) {
                const blob = await new Promise((done) => canvas.toBlob(done, 'image/jpeg', quality));
                if (blob && blob.size <= SHOT_MAX) return blob;
            }
        }

        throw new Error('Картинка не сжимается');
    }

    /**
     * @param replaced - картинка, вместо которой грузим: убираем ее после подготовки новой
     */
    async function upload(task, files, replaced) {
        const free = SHOTS - task.shots.length + (replaced ? 1 : 0);
        let blobs;

        try {
            blobs = await Promise.all(files.filter((file) => file.type.startsWith('image/')).slice(0, free).map(toJpeg));
        }
        catch (e) {
            return toast('Не удалось прочитать картинку');
        }
        if (!blobs.length) return;

        if (replaced && !await action({action: 'shot-remove', id: replaced})) return;
        for (const blob of blobs) await action({action: 'shot', id: task.id, data: await blob.arrayBuffer()});
    }

    // report - снимок исполнителя, у них своя нумерация
    async function loadImage(id, report) {
        const key = (report ? 'report-' : '') + id;
        if (!images.has(key)) {
            const result = await request('tracker', {action: report ? 'report-shot-get' : 'shot-get', id});
            if (!result.ok) return '';
            images.set(key, URL.createObjectURL(new Blob([result.data], {type: 'image/jpeg'})));
        }
        return images.get(key);
    }

    function preview(url) {
        const layer = element('div', 'preview'),
            image = element('img');
        image.src = url;
        layer.addEventListener('click', () => layer.remove());
        add(document.body, add(layer, image));
    }

    function connect() {
        socket = window.io(window.GAME_SERVER_URL);

        // Переподключение - новый сокет на сервере, входим заново
        socket.on('connect', () => {
            if (session) enter(session, true);
            else showLogin();
        });
        // Нажали уведомление, а трекер уже открыт
        navigator.serviceWorker?.addEventListener('message', ({data}) => {
            if (!ready || !data || !data.task) return;
            if (data.answer) {
                answerQuestion(Number(data.task), data.answer.question, data.answer.option);
                return;
            }
            openTask(data.task);
            load();
        });
        socket.on('tracker-changed', () => {
            clearTimeout(refresh);
            refresh = setTimeout(() => ready && !document.hidden && load(true), 300);
        });
        socket.on('tracker-balance', (value) => {
            balance = value || null;
            renderDeepseek();
        });
        setInterval(renderDeepseek, 30 * 1000);
        socket.on('tracker-progress', ({task: id, progress, spent}) => {
            const task = tasks.find((item) => item.id === id),
                node = document.querySelector('.progress');
            if (task && task.run) {
                task.run.progress = progress;
                if (spent) {
                    task.run.spent = spent;
                    task.run.cost = spent.cost;
                    document.querySelectorAll('[data-spent="' + Number(id) + '"]').forEach((item) => item.textContent = spentText(task.run, !!item.dataset.full));
                }
            }
            if (node && node.dataset.task === String(id)) {
                node.textContent = progress;
                node.scrollTop = node.scrollHeight;
            }
        });
        socket.on('disconnect', () => toast('Связь потеряна, переподключаемся'));
    }

    document.addEventListener('paste', (e) => {
        const task = ready && tasks.find((item) => item.id === selected);
        if (!ready || !nodes || !e.clipboardData) return;

        const files = [...e.clipboardData.items].filter((item) => item.kind === 'file').map((item) => item.getAsFile()).filter(Boolean);
        if (!files.length) return;

        e.preventDefault();
        // Новую задачу дополняют картинкой, в остальных снимок - к комментарию
        if (task && (task.status !== 'new' || e.target.closest?.('footer'))) attachToComment(task, files);
        else if (task) upload(task, files);
        else nodes.attach(files);
    });
    document.addEventListener('keydown', (e) => {
        const layer = document.querySelector('.preview');
        if (layer) {
            if (e.key === 'Escape') layer.remove();
            return;
        }
        if (sheet && e.key === 'Escape') {
            setSheet(null);
            return;
        }
        if (!ready || !selected) return;
        if (e.key === 'Escape') {
            if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return e.target.blur();
            return openTask(null);
        }
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
            const button = nodes?.shade.querySelector('footer button.primary');
            if (button && !button.disabled) {
                e.preventDefault();
                button.click();
            }
            return;
        }
        if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;

        const id = e.key === 'ArrowLeft' ? neighbour(-1) : e.key === 'ArrowRight' ? neighbour(1) : null;
        if (id) openTask(id);
    });
    // Другая вкладка разблокировала или заперла деплой
    window.addEventListener('storage', ({key}) => key === UNLOCKS_KEY && ready && nodes && !typing() && renderModal());
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden && ready && socket.connected) load(true);
    });

    restoreDrafts();
    const script = element('script');
    script.src = window.GAME_SERVER_URL + '/socket.io/socket.io.js';
    script.onload = connect;
    script.onerror = () => app.textContent = 'Игровой сервер недоступен, обновите страницу позже';
    add(document.head, script);
}());
