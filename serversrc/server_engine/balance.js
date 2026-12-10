/**
 * Замер баланса: раз в минуту в лог - по классам игроки онлайн, опыт, убийства, смерти, средний уровень;
 * убийства по комнатам - где на самом деле качаются; выпавшие вещи по редкости
 */
const log = require('./log');
const players = require('./players.js');

const INTERVAL = 60 * 1000;

let counters = {};
let roomKills = {};
let itemDrops = {};
// Лавка: монеты, потраченные на покупки, и полученные за продажу вещей
let shop = {spent: 0, sold: 0};
// Сданные задания по видам
let questsClaimed = {};
let timer = null;


function counter(className) {
    const key = className || 'none';
    if (!counters[key]) counters[key] = {exp: 0, kills: 0, deaths: 0};
    return counters[key];
}


function addExp(player, value) {
    counter(player.className).exp += value;
}


function addKill(player, room_id) {
    counter(player.className).kills++;
    roomKills[room_id] = (roomKills[room_id] || 0) + 1;
}


function addItemDrop(rarity) {
    itemDrops[rarity] = (itemDrops[rarity] || 0) + 1;
}


function addShopSpent(coins) {
    shop.spent += coins;
}


function addShopSold(coins) {
    shop.sold += coins;
}


function addQuest(kind) {
    questsClaimed[kind] = (questsClaimed[kind] || 0) + 1;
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

    const rooms = Object.keys(roomKills).sort().map((room_id) => room_id + ' ' + roomKills[room_id]);
    if (rooms.length) parts.push('kills by room: ' + rooms.join(', '));

    const drops = Object.keys(itemDrops).sort().map((rarity) => rarity + ' ' + itemDrops[rarity]);
    if (drops.length) parts.push('items dropped: ' + drops.join(', '));
    if (shop.spent || shop.sold) parts.push('shop: spent ' + shop.spent + ', sold ' + shop.sold);

    const claimed = Object.keys(questsClaimed).sort().map((kind) => kind + ' ' + questsClaimed[kind]);
    if (claimed.length) parts.push('quests claimed: ' + claimed.join(', '));

    log('[balance] ' + parts.join(' | '));
    counters = {};
    roomKills = {};
    itemDrops = {};
    shop = {spent: 0, sold: 0};
    questsClaimed = {};
}


function start() {
    if (!timer) timer = setInterval(report, INTERVAL);
}


function stop() {
    clearInterval(timer);
    timer = null;
}


module.exports = {addExp, addKill, addDeath, addItemDrop, addShopSpent, addShopSold, addQuest, start, stop};
