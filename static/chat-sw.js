/**
 * Service worker пушей чата и трекера: показывает уведомление, по клику открывает чат или задачу
 */

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));


const isTracker = (url) => /\/tracker\.html/.test(url || '');


self.addEventListener('push', (event) => {
    let data = {};

    try {
        data = event.data ? event.data.json() : {};
    }
    catch (e) {
        data = {body: event.data ? event.data.text() : ''};
    }

    const actions = Array.isArray(data.actions) ? data.actions.filter((item) =>
            item && typeof item.action === 'string' && typeof item.title === 'string' && item.title).slice(0, 5) : [],
        url = data.url || '/chat.html',
        task = Number(data.task) || Number(String(url).split('#')[1]) || 0,
        show = () => self.registration.showNotification(data.title || 'Чат', {
            body: data.body || 'Новое сообщение',
            icon: 'i/chat-icon-192.png',
            badge: 'i/chat-badge-72.png',
            // Одно уведомление на чат и на задачу: новое заменяет старое, но снова звенит
            tag: data.tag || 'chat',
            renotify: true,
            silent: false,
            vibrate: [250, 120, 250],
            actions,
            data: {url, task},
        });

    // Трекер на экране этого устройства обновляется сам
    event.waitUntil(!isTracker(data.url) ? show() : self.clients.matchAll({type: 'window', includeUncontrolled: true}).then((windows) =>
        windows.some((client) => isTracker(client.url) && client.visibilityState === 'visible') || show()));
});


self.addEventListener('notificationclick', (event) => {
    event.notification.close();

    const info = event.notification.data || {},
        target = new URL(info.url || '/chat.html', self.location.origin),
        task = Number(info.task) || Number(target.hash.slice(1)) || 0,
        raw = String(event.action || '');
    let answer = null;

    if (raw.startsWith('answer:')) {
        const [, question, option] = raw.split(':').map(Number);
        if (Number.isInteger(question) && Number.isInteger(option)) answer = {question, option};
    }
    if (answer) {
        if (task) target.hash = String(task);
        target.searchParams.set('answer', answer.question + ':' + answer.option);
    }
    const url = target.href;

    // Уже открытая вкладка с чатом или игрой - на передний план, иначе открываем чат
    event.waitUntil(self.clients.matchAll({type: 'window', includeUncontrolled: true}).then((windows) => {
        if (isTracker(url)) {
            const page = windows.find((client) => isTracker(client.url));
            if (!page) return self.clients.openWindow(url);
            page.postMessage({task, answer});
            return page.focus();
        }

        const open = windows.find((client) => /\/(chat|game)\.html/.test(client.url));
        return open ? open.focus() : self.clients.openWindow(url);
    }));
});
