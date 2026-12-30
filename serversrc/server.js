const http = require('http');
const game_server = require('./server_engine/game');
const versions = require('./server_engine/versions.js');


const {Server} = require('socket.io');

const PORT = Number(process.env.PORT) || 3000;
// Без HOST слушаем все интерфейсы (нужно в Docker), на VPS за nginx - 127.0.0.1
const HOST = process.env.HOST || undefined;

const httpServer = http.createServer();

// Клиент загружается с другого хоста, поэтому разрешаем подключения с любого origin
const io = new Server(httpServer, {
    cors: {origin: '*'},
    // Соседние рассылки почти одинаковы, поэтому словарь между сообщениями сохраняем.
    // Окно и память малы: около 100 КБ на игрока, на серверах меньше 1 ГБ
    perMessageDeflate: {
        zlibDeflateOptions: {level: 1, windowBits: 13, memLevel: 7},
        clientNoContextTakeover: true,
    },
});

versions.attach(httpServer);
game_server.run(io);

httpServer.listen(PORT, HOST, () => {
    console.log('Сервер работает');
});
