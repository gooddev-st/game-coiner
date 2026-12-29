/**
 * События клиента/клиенту
 */
module.exports.init = init;
module.exports.one = emit;
module.exports.not_me = emit_not_to_me;
module.exports.common = emit_common_event;


const log = require("./log");
const players = require("./players");


let serverSocket = null;


function init(io) {
    serverSocket = io;
}


// Объект кодирует сам socket.io: строка JSON внутри его JSON кодировалась бы дважды
function emit(socket, eventName, type, data) {
    data.type = type;

    try{
        socket.emit(eventName, data);
    }
    catch(e){
        log(e.message);
        log(data);
    }
}


function emit_not_to_me(socket, eventName, type, data) {
    data.type = type;

    socket.broadcast.emit(eventName, data);

    //Логируем сообщения у которых есть message
    data.message && log(data.message);
}


function emit_common_event(eventName, type, data) {
    data.type = type;

    serverSocket.emit(eventName, data);

    //Логируем сообщения у которых есть message
    data.message && log(data.message);
}

// Разовые события комнаты: копятся до ближайшей рассылки позиций и уходят в ней же, с общей меткой t
const LATER_TYPES = new Set(['loot-create', 'loot-remove', 'npc-remove']);
const queued = {};

function later(eventName, type) {
    return eventName === 'entity' || LATER_TYPES.has(type);
}

module.exports.room = function (room_id, eventName, type, data) {
    if (later(eventName, type)) {
        (queued[room_id] || (queued[room_id] = [])).push({event: eventName, type: type, data: data || {}});
        return;
    }

    players.each((playerID, player)=>{
        if(player.room_id===room_id){
            emit(player.socket, eventName, type, data);
        }
    });
};

// Забрать накопленные события комнаты (дальше их кладут в all-info)
module.exports.take_room = function (room_id) {
    const list = queued[room_id];
    if (!list) return null;
    delete queued[room_id];
    return list;
};

module.exports.room_not_me = function (room_id, playerID, eventName, type, data) {
    players.each((ID, player)=>{
        if(player.room_id===room_id && ID!==playerID){
            emit(player.socket, eventName, type, data);
        }
    });
};