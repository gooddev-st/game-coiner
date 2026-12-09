/**
 * Замер баланса: раз в минуту в лог - по классам игроки онлайн, опыт, убийства, смерти, средний уровень
 */
const log = require('./log');
const players = require('./players.js');

const INTERVAL = 60 * 1000;

let counters = {};
let timer = null;


function counter(className) {
    const key = className || 'none';
    if (!counters[key]) counters[key] = {exp: 0, kills: 0, deaths: 0};
    return counters[key];
}


function addExp(player, value) {
    counter(player.className).exp += value;
}


function addKill(player) {
    counter(player.className).kills++;
}


function addDeath(player) {
    counter(player.className).deaths++;
}


function report() {
    const online = {};

    players.each((id, player) => {
        const key = player.className || 'none';
        if (!online[key]) online[key] = {count: 0, levels: 0};
        online[key].count++;
        online[key].levels += player.level;
    });

    const classes = new Set([...Object.keys(online), ...Object.keys(counters)]);
    if (!classes.size) return;

    const parts = [...classes].sort().map((key) => {
        const c = counters[key] || {exp: 0, kills: 0, deaths: 0},
            o = online[key] || {count: 0, levels: 0},
            avgLevel = o.count ? (o.levels / o.count).toFixed(1) : '-',
            expPerPlayer = o.count ? Math.round(c.exp / o.count) : c.exp;

        return key + ': online ' + o.count + ', exp/min ' + c.exp + ' (' + expPerPlayer + ' per player), kills ' + c.kills + ', deaths ' + c.deaths + ', avg level ' + avgLevel;
    });

    log('[balance] ' + parts.join(' | '));
    counters = {};
}


function start() {
    if (!timer) timer = setInterval(report, INTERVAL);
}


function stop() {
    clearInterval(timer);
    timer = null;
}


module.exports = {addExp, addKill, addDeath, start, stop};
