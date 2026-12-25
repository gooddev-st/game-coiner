/**
 * Босс по расписанию (этап 9б): где он сейчас и сколько ему осталось
 */
import {bossName} from "../names";

export default {set, get, inRoom, any};

let boss = null;


// state: {room, character_id, skill, left - секунд} или null
function set(state) {
    boss = state ? {
        room: state.room,
        name: bossName(state.character_id, state.skill),
        until: Date.now() + state.left * 1000,
    } : null;
}


function get() {
    return boss && boss.until > Date.now() ? boss : null;
}


function any() {
    return !!get();
}


// {name, left} - сколько минут осталось; 0 - время вышло, но с ним еще дерутся
function inRoom(room) {
    const current = get();
    return current && current.room === room ? {name: current.name, left: Math.max(0, Math.ceil((current.until - Date.now()) / 60000))} : null;
}
