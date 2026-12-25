/**
 * Охота на элиту: в каких комнатах она сейчас и сколько еще пробудет
 */
import {eliteName} from "../names";

export default {set, inRoom, any, list};

let elites = [];


// list: [{room, character_id, skill, left - секунд}]
function set(list) {
    elites = (list || []).map((it) => ({room: it.room, name: eliteName(it.character_id, it.skill), until: Date.now() + it.left * 1000}));
}


function any() {
    return elites.length > 0;
}


function list() {
    return elites.slice();
}


// {name, left} - сколько минут осталось; 0 - время вышло, но с ней еще дерутся
function inRoom(room) {
    const found = elites.find((it) => it.room === room);
    return found ? {name: found.name, left: Math.max(0, Math.ceil((found.until - Date.now()) / 60000))} : null;
}
