/**
 * Единственный выход агента в сеть: DeepSeek (ключ подставляется здесь, агент его не видит) и npm.
 * REQUEST_LIMIT - сколько запросов к модели можно за один запуск
 */
const http = require('http');
const https = require('https');
const net = require('net');
const fs = require('fs');

const KEY = fs.readFileSync('/run/deepseek.key', 'utf8').trim(),
    LIMIT = Number(process.env.REQUEST_LIMIT) || 300,
    PREFIX = '/deepseek',
    ROUTES = ['POST /chat/completions', 'GET /models'],
    TUNNELS = ['registry.npmjs.org:443'];

let used = 0;

function refuse(res, code, message) {
    console.log('отказ: ' + message);
    res.writeHead(code, {'content-type': 'application/json'});
    res.end(JSON.stringify({error: {message}}));
}

const server = http.createServer((req, res) => {
    const path = req.url.startsWith(PREFIX + '/') ? req.url.slice(PREFIX.length).replace(/^\/v1(?=\/)/, '') : '';

    if (!ROUTES.includes(req.method + ' ' + path)) return refuse(res, 403, 'адрес не разрешён: ' + req.method + ' ' + req.url.slice(0, 200));
    if (++used > LIMIT) return refuse(res, 403, 'исчерпан лимит запросов к модели на запуск: ' + LIMIT);

    const headers = {host: 'api.deepseek.com', authorization: 'Bearer ' + KEY};
    ['content-type', 'content-length', 'transfer-encoding', 'accept'].forEach((name) => {
        if (req.headers[name]) headers[name] = req.headers[name];
    });

    const upstream = https.request({host: 'api.deepseek.com', method: req.method, path, headers}, (answer) => {
        console.log(used + '/' + LIMIT + ' ' + path + ' ' + answer.statusCode);
        res.writeHead(answer.statusCode, {'content-type': answer.headers['content-type'] || 'application/json'});
        answer.on('error', () => res.destroy());
        answer.pipe(res);
    });

    upstream.on('error', (err) => res.headersSent ? res.destroy() : refuse(res, 502, 'DeepSeek недоступен: ' + err.code));
    res.on('close', () => upstream.destroy());
    req.pipe(upstream);
});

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
