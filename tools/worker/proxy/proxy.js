/**
 * Единственный выход агента в сеть: DeepSeek (ключ подставляется здесь, агент его не видит) и npm.
 * Пределы одного захода: REQUEST_LIMIT - запросов к модели, BUDGET - долларов.
 * Расход пишет в журнал строками «расход <доллары>», его читает worker
 */
const http = require('http');
const https = require('https');
const net = require('net');
const fs = require('fs');

// Прокси мог упасть и подняться: пределы захода при этом не обнуляются
const STATE_FILE = process.env.STATE_FILE || '',
    saved = (() => {
        try {
            return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
        }
        catch (e) {
            return {};
        }
    })();

const KEY = fs.readFileSync('/run/deepseek.key', 'utf8').trim(),
    LIMIT = Number(process.env.REQUEST_LIMIT) || 300,
    BUDGET = Number(process.env.BUDGET) || 0.3,
    // Сбой кэша: столько больших запросов подряд почти целиком прошли мимо него
    MISS_TOKENS = 40000,
    MISSES = 2,
    // $ за 1 млн токенов вне пика, в пик вдвое дороже: https://api-docs.deepseek.com/quick_start/pricing
    PRICES = {
        'deepseek-flash': {hit: 0.003, miss: 0.15, output: 0.6},
        'deepseek-v4-pro': {hit: 0.022, miss: 0.66, output: 1.98},
    },
    // UTC, пн-пт, без учёта китайских праздников; повторены в static/tracker.js и serversrc/server_engine/tracker_worker.js
    PEAK_HOURS = [[1, 4], [6, 10]],
    BODY_MAX = 64 * 1024 * 1024,
    PREFIX = '/deepseek',
    ROUTES = ['POST /chat/completions', 'GET /models'],
    TUNNELS = ['registry.npmjs.org:443'],
    RELAY_PORT = Number(process.env.GAME_RELAY_PORT) || 0,
    RELAY_TARGET = String(process.env.GAME_TARGET || '');

let used = saved.used || 0,
    spent = saved.spent || 0,
    // Токены за заход: все входные, из них из кэша, ответы
    total = saved.total || {input: 0, cached: 0, output: 0},
    misses = 0;

function save() {
    if (!STATE_FILE) return;
    try {
        fs.writeFileSync(STATE_FILE + '.new', JSON.stringify({used, spent, total}));
        fs.renameSync(STATE_FILE + '.new', STATE_FILE);
    }
    catch (e) {
        console.log('расход не сохранён: ' + e.message);
    }
}

process.on('uncaughtException', (err) => {
    console.log('прокси упал: ' + String(err && err.stack || err).split('\n').slice(0, 3).join(' '));
    process.exit(1);
});

function refuse(res, code, message) {
    console.log('отказ: ' + message);
    res.writeHead(code, {'content-type': 'application/json'});
    res.end(JSON.stringify({error: {message}}));
}

function isPeak(date) {
    const day = date.getUTCDay(),
        hour = date.getUTCHours();
    return day > 0 && day < 6 && PEAK_HOURS.some(([from, to]) => hour >= from && hour < to);
}

// Незнакомая модель считается по самой дорогой цене
function price(model, usage, date) {
    const rate = PRICES[model] || PRICES['deepseek-v4-pro'],
        {hit, miss, output} = tokens(usage);
    return (hit * rate.hit + miss * rate.miss + output * rate.output) / 1e6 * (isPeak(date) ? 2 : 1);
}

function tokens(usage) {
    const total = Number(usage.prompt_tokens) || 0,
        hit = Number(usage.prompt_cache_hit_tokens) || 0;
    return {hit, miss: Math.max(0, total - hit), output: Number(usage.completion_tokens) || 0};
}


function account(model, usage, agentic) {
    const {hit, miss, output} = tokens(usage);
    total.input += hit + miss;
    total.cached += hit;
    total.output += output;
    spent += price(model, usage, new Date());
    // Сжатие переписки идёт без инструментов и всегда мимо кэша
    if (agentic) misses = miss >= MISS_TOKENS && miss > hit ? misses + 1 : 0;
    save();
    console.log('расход ' + spent.toFixed(6) + ', из кэша ' + hit + ', мимо ' + miss +
        ', всего токенов ' + [total.input, total.cached, total.output].join('/'));
}


// Расход приходит последним куском потока, а без потока - в самом ответе
function watchUsage(answer, done) {
    let tail = '',
        usage = null;
    const look = (line) => {
        if (!line.includes('"usage"')) return;
        try {
            usage = JSON.parse(line.replace(/^data:\s*/, '')).usage || usage;
        }
        catch (e) {
        }
    };
    const decoder = new TextDecoder();
    answer.on('data', (chunk) => {
        const lines = (tail + decoder.decode(chunk, {stream: true})).split('\n');
        tail = lines.pop();
        lines.forEach(look);
    });
    answer.on('close', () => {
        look(tail);
        done(usage);
    });
}


function readBody(req, done) {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
        size += chunk.length;
        if (size > BODY_MAX) return req.destroy();
        chunks.push(chunk);
    });
    req.on('end', () => done(Buffer.concat(chunks)));
}


const server = http.createServer((req, res) => {
    const path = req.url.startsWith(PREFIX + '/') ? req.url.slice(PREFIX.length).replace(/^\/v1(?=\/)/, '') : '';

    if (!ROUTES.includes(req.method + ' ' + path)) return refuse(res, 403, 'адрес не разрешён: ' + req.method + ' ' + req.url.slice(0, 200));
    if (spent >= BUDGET) return refuse(res, 403, 'исчерпан лимит денег на заход: $' + BUDGET + '. Новый запуск продолжит с этого места');
    if (misses >= MISSES) return refuse(res, 403, 'кэш DeepSeek не работает, запросы стали в десятки раз дороже (потрачено $' + spent.toFixed(2) + '). Запустите позже, работа продолжится с этого места');
    if (++used > LIMIT) return refuse(res, 403, 'исчерпан лимит запросов к модели на запуск: ' + LIMIT);
    save();

    readBody(req, (body) => forward(req, res, path, body));
});


function forward(req, res, path, body) {
    const headers = {host: 'api.deepseek.com', authorization: 'Bearer ' + KEY};
    let data = {};

    ['content-type', 'accept'].forEach((name) => {
        if (req.headers[name]) headers[name] = req.headers[name];
    });
    if (req.method === 'POST') {
        try {
            data = Object(JSON.parse(body));
        }
        catch (e) {
            return refuse(res, 400, 'запрос не разобран');
        }
        // Без этого поток не сообщает расход
        if (data.stream) body = Buffer.from(JSON.stringify(Object.assign(data, {stream_options: {include_usage: true}})));
        headers['content-length'] = body.length;
    }

    const upstream = https.request({host: 'api.deepseek.com', method: req.method, path, headers}, (answer) => {
        console.log(used + '/' + LIMIT + ' ' + path + ' ' + answer.statusCode);
        res.writeHead(answer.statusCode, {'content-type': answer.headers['content-type'] || 'application/json'});
        answer.on('error', () => res.destroy());
        if (req.method === 'POST' && answer.statusCode === 200) {
            watchUsage(answer, (usage) => usage ? account(data.model, usage, !!(data.tools && data.tools.length)) : console.log('расход неизвестен: ответ оборван'));
        }
        answer.pipe(res);
    });

    upstream.on('error', (err) => res.headersSent ? res.destroy() : refuse(res, 502, 'DeepSeek недоступен: ' + err.code));
    res.on('close', () => upstream.destroy());
    upstream.end(body);
}

server.on('connect', (req, client, head) => {
    client.on('error', () => client.destroy());

    if (!TUNNELS.includes(req.url)) {
        console.log('отказ: туннель ' + req.url.slice(0, 200));
        return client.end('HTTP/1.1 403 Forbidden\r\n\r\n');
    }

    const [host, port] = req.url.split(':'),
        upstream = net.connect(Number(port), host, () => {
            client.write('HTTP/1.1 200 OK\r\n\r\n');
            upstream.write(head);
            upstream.pipe(client).pipe(upstream);
        });

    upstream.on('error', () => client.destroy());
    client.on('close', () => upstream.destroy());
});

server.requestTimeout = 0;
server.listen(8080, () => console.log('прокси готов'));

// Игровой сервер агента в изолированной сети: пробросить его порт на хост напрямую нельзя,
// поэтому прокси-контейнер (он в обычной сети) принимает соединения и передаёт их в сеть задачи
if (RELAY_PORT && RELAY_TARGET) {
    const cut = RELAY_TARGET.lastIndexOf(':'),
        targetHost = cut > 0 ? RELAY_TARGET.slice(0, cut) : RELAY_TARGET,
        targetPort = cut > 0 ? Number(RELAY_TARGET.slice(cut + 1)) : 80;
    const relay = net.createServer((client) => {
        client.on('error', () => client.destroy());
        const upstream = net.connect(targetPort, targetHost, () => {
            client.pipe(upstream);
            upstream.pipe(client);
        });
        upstream.on('error', () => client.destroy());
        upstream.on('close', () => client.destroy());
        client.on('close', () => upstream.destroy());
    });
    relay.on('error', (err) => console.log('релей игры не запущен: ' + err.message));
    relay.listen(RELAY_PORT, '0.0.0.0', () => console.log('релей игры готов: ' + RELAY_PORT + ' -> ' + RELAY_TARGET));
}
