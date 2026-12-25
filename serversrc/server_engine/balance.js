/**
 * Замер баланса: раз в минуту в лог - по классам игроки онлайн, опыт, убийства, смерти, средний уровень;
 * убийства и опыт по уровню героя; убийства и смерти по комнатам; выпавшие вещи по редкости
 */
const fs = require('fs');
const path = require('path');
const log = require('./log');
const players = require('./players.js');

const INTERVAL = 60 * 1000;
// Уровни героя для сравнения классов
const LEVEL_BANDS = [{name: '1-5', to: 5}, {name: '6-10', to: 10}, {name: '11-15', to: 15}, {name: '16-20', to: 20}, {name: '21+', to: Infinity}];
// Куда писать замеры, чтобы они переживали переустановку и ротацию журнала (на проде - StateDirectory юнита)
const DIR = process.env.BALANCE_LOG_DIR || path.join(__dirname, '../.balance');

let counters = {};
let roomKills = {};
let deathRooms = {};
// Убийства и опыт по уровню героя: {уровень: {kills, exp}}
let levelStats = {};
let itemDrops = {};
// Убийства рангов мобов по виду (этап 18)
let rankKills = {};
// Лавка: монеты, потраченные на покупки, и полученные за продажу вещей
let shop = {spent: 0, sold: 0};
// Сданные задания по видам
let questsClaimed = {};
// Золотые лихорадки: сколько началось и сколько монет добавили
let rush = {count: 0, coins: 0, kinds: {}};
// Элитные мобы: появилось, убито, ушло
let elite = {spawned: 0, killed: 0, left: 0};
// Боссы: появилось, убито, ушло, секунд боя
let boss = {spawned: 0, killed: 0, left: 0, time: 0};
// Бои по классу и уровню: {'mage 6-10': {time - секунд, dealt: {weapon, push, holera}, taken, skills: {push: раз}, companionDealt}}
let fights = {};
// Падения спутников по видам: {guard: раз, shooter: раз, healer: раз}
let companionFalls = {};
let timer = null;
// Итоги суток (по UTC), пишутся при смене даты и при остановке
let day = newDay(null);


function counter(className) {
    const key = className || 'none';
    if (!counters[key]) counters[key] = {exp: 0, kills: 0, deaths: 0};
    return counters[key];
}


function roomKey(room_id) {
    // Пещеры-экземпляры (dungeon:N) и арены хранителей (arena:N) считаем одной строкой
    if (String(room_id).startsWith('dungeon:')) return 'dungeon';
    if (String(room_id).startsWith('arena:')) return 'arena';
    return room_id;
}


function levelCounter(level) {
    const key = level || 0;
    if (!levelStats[key]) levelStats[key] = {kills: 0, exp: 0};
    return levelStats[key];
}


function addExp(player, value) {
    counter(player.className).exp += value;
    levelCounter(player.level).exp += value;
}


function addKill(player, room_id) {
    counter(player.className).kills++;
    levelCounter(player.level).kills++;
    const key = roomKey(room_id);
    roomKills[key] = (roomKills[key] || 0) + 1;
}


function addItemDrop(rarity) {
    itemDrops[rarity] = (itemDrops[rarity] || 0) + 1;
}


function addRankKill(rank) {
    if (!rank) return;
    rankKills[rank] = (rankKills[rank] || 0) + 1;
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


function addRush(kind) {
    rush.count++;
    if (kind) rush.kinds[kind] = (rush.kinds[kind] || 0) + 1;
}


function addRushCoins(coins) {
    rush.coins += coins;
}


function fight(player) {
    const band = LEVEL_BANDS.find((it) => player.level <= it.to),
        key = (player.className || 'none') + ' ' + band.name;
    if (!fights[key]) fights[key] = newFight();
    return fights[key];
}


function newFight() {
    return {time: 0, dealt: {}, taken: 0, skills: {}, companionDealt: 0};
}


function addCombat(player, seconds) {
    fight(player).time += seconds;
}


function addDamage(player, source, value, companion) {
    const f = fight(player),
        dealt = f.dealt;
    dealt[source || 'other'] = (dealt[source || 'other'] || 0) + value;
    if (companion) f.companionDealt += value;
}


function addTaken(player, value) {
    fight(player).taken += value;
}


function addSkill(player, id) {
    const used = fight(player).skills;
    used[id] = (used[id] || 0) + 1;
}


function sumFights(target, source) {
    Object.keys(source).forEach((key) => {
        const to = target[key] = target[key] || newFight();
        to.time += source[key].time;
        to.taken += source[key].taken;
        to.companionDealt += source[key].companionDealt || 0;
        sum(to.dealt, source[key].dealt);
        sum(to.skills, source[key].skills);
    });
}


function roundFights(list) {
    const round = (values) => Object.fromEntries(Object.entries(values).map(([key, value]) => [key, Math.round(value)]));

    return Object.fromEntries(Object.entries(list).map(([key, f]) => {
        const dealt = round(f.dealt),
            total = Object.values(dealt).reduce((a, b) => a + b, 0),
            companionDealt = Math.round(f.companionDealt || 0);

        return [key, {
            time: Math.round(f.time), dealt, taken: Math.round(f.taken), skills: f.skills,
            companionDealt, companionShare: total ? Math.round(100 * companionDealt / total) : 0,
        }];
    }));
}


function addElite(what) {
    elite[what]++;
}


function addCompanionFall(kind) {
    const key = kind || 'other';
    companionFalls[key] = (companionFalls[key] || 0) + 1;
}


function addBoss(what, seconds) {
    boss[what]++;
    if (seconds) boss.time += seconds;
}


function addDeath(player) {
    counter(player.className).deaths++;
    const key = roomKey(player.room_id);
    deathRooms[key] = (deathRooms[key] || 0) + 1;
}


function append(file, record) {
    try {
        fs.mkdirSync(DIR, {recursive: true});
        fs.appendFileSync(path.join(DIR, file), JSON.stringify(record) + '\n');
    } catch (e) {
        log('[balance] не удалось записать ' + file + ': ' + e.message);
    }
}


function sum(target, source) {
    Object.keys(source).forEach((key) => {
        target[key] = (target[key] || 0) + source[key];
    });
}


function newDay(date) {
    return {date, minutes: 0, kills: 0, deaths: 0, exp: 0, rooms: {}, deathRooms: {}, levels: {}, drops: {}, ranks: {}, quests: {}, shop: {spent: 0, sold: 0}, elite: {spawned: 0, killed: 0, left: 0}, boss: {spawned: 0, killed: 0, left: 0, time: 0}, companionFalls: {}, fights: {}, peakOnline: 0};
}


function sumLevels(target, source) {
    Object.keys(source).forEach((level) => {
        const s = source[level];
        if (!target[level]) target[level] = {kills: 0, exp: 0};
        target[level].kills += s.kills;
        target[level].exp += s.exp;
    });
}


function flushDay() {
    if (day.date && day.minutes) append('daily.jsonl', Object.assign({}, day, {fights: roundFights(day.fights)}));
}


function report() {
    const online = {},
        companionOnline = {guard: 0, shooter: 0, healer: 0, wolf: 0};
    let onlineTotal = 0;

    players.each((id, player) => {
        const key = player.className || 'none';
        if (!online[key]) online[key] = {count: 0, levels: 0};
        online[key].count++;
        online[key].levels += player.level;
        onlineTotal++;
        if (player.companion && player.companion in companionOnline) companionOnline[player.companion]++;
    });

    // Доля урона спутника в общем уроне героев за минуту
    let totalDealt = 0,
        companionDealt = 0;
    Object.values(fights).forEach((f) => {
        totalDealt += Object.values(f.dealt).reduce((a, b) => a + b, 0);
        companionDealt += f.companionDealt || 0;
    });
    const companionShare = totalDealt > 0 ? Math.round(100 * companionDealt / totalDealt) : 0;

    // Холостые минуты (никто ничего не сделал) в лог не пишем
    const active = Object.keys(counters).length || Object.keys(roomKills).length || Object.keys(itemDrops).length ||
        Object.keys(rankKills).length || shop.spent || shop.sold || Object.keys(questsClaimed).length || rush.count || rush.coins ||
        elite.spawned || elite.killed || elite.left || boss.spawned || boss.killed || boss.left ||
        Object.keys(companionFalls).length || Object.keys(fights).length;

    if (active) {
        const classes = new Set([...Object.keys(online), ...Object.keys(counters)]);

        const parts = [...classes].sort().map((key) => {
            const c = counters[key] || {exp: 0, kills: 0, deaths: 0},
                o = online[key] || {count: 0, levels: 0},
                avgLevel = o.count ? (o.levels / o.count).toFixed(1) : '-',
                expPerPlayer = o.count ? Math.round(c.exp / o.count) : c.exp;

            return key + ': online ' + o.count + ', exp/min ' + c.exp + ' (' + expPerPlayer + ' per player), kills ' + c.kills + ', deaths ' + c.deaths + ', avg level ' + avgLevel;
        });

        const rooms = Object.keys(roomKills).sort().map((room_id) => room_id + ' ' + roomKills[room_id]);
        if (rooms.length) parts.push('kills by room: ' + rooms.join(', '));

        const deathRoomsList = Object.keys(deathRooms).sort().map((room_id) => room_id + ' ' + deathRooms[room_id]);
        if (deathRoomsList.length) parts.push('deaths by room: ' + deathRoomsList.join(', '));

        const levels = Object.keys(levelStats).sort((a, b) => a - b)
            .map((level) => level + ' kills ' + levelStats[level].kills + ', exp ' + levelStats[level].exp);
        if (levels.length) parts.push('by hero level: ' + levels.join(', '));

        const drops = Object.keys(itemDrops).sort().map((rarity) => rarity + ' ' + itemDrops[rarity]);
        if (drops.length) parts.push('items dropped: ' + drops.join(', '));

        const ranksList = Object.keys(rankKills).sort().map((rank) => rank + ' ' + rankKills[rank]);
        if (ranksList.length) parts.push('ranks killed: ' + ranksList.join(', '));
        if (shop.spent || shop.sold) parts.push('shop: spent ' + shop.spent + ', sold ' + shop.sold);

        const claimed = Object.keys(questsClaimed).sort().map((kind) => kind + ' ' + questsClaimed[kind]);
        if (claimed.length) parts.push('quests claimed: ' + claimed.join(', '));

        if (rush.count || rush.coins) parts.push('rush: started ' + rush.count + (Object.keys(rush.kinds).length ? ' (' + Object.keys(rush.kinds).sort().map((kind) => kind + ' ' + rush.kinds[kind]).join(', ') + ')' : '') + ', bonus coins ' + rush.coins);

        if (elite.spawned || elite.killed || elite.left) parts.push('elite: spawned ' + elite.spawned + ', killed ' + elite.killed + ', left ' + elite.left);
        if (boss.spawned || boss.killed || boss.left) parts.push('boss: spawned ' + boss.spawned + ', killed ' + boss.killed + ', left ' + boss.left + ', time ' + Math.round(boss.time) + ' s');

        const companionsList = Object.keys(companionOnline).sort().filter((kind) => companionOnline[kind] > 0)
            .map((kind) => kind + ' ' + companionOnline[kind]);
        if (companionsList.length) parts.push('companions online: ' + companionsList.join(', '));
        if (companionDealt > 0) parts.push('companion damage share: ' + companionShare + '%');

        const falls = Object.keys(companionFalls).sort().map((kind) => kind + ' ' + companionFalls[kind]);
        if (falls.length) parts.push('companion falls: ' + falls.join(', '));

        Object.keys(fights).sort().forEach((key) => {
            const f = fights[key],
                time = Math.max(1, f.time),
                total = Object.values(f.dealt).reduce((a, b) => a + b, 0),
                by = Object.keys(f.dealt).map((source) => source + ' ' + Math.round(100 * f.dealt[source] / (total || 1)) + '%'),
                used = Object.keys(f.skills).map((id) => id + ' ' + f.skills[id]);

            const fShare = total > 0 && f.companionDealt ? ', companion ' + Math.round(100 * f.companionDealt / total) + '%' : '';

            parts.push('fight ' + key + ': ' + Math.round(f.time) + ' s, dealt/s ' + Math.round(total / time) +
                (by.length ? ' (' + by.join(', ') + ')' : '') + fShare +
                ', taken/s ' + Math.round(f.taken / time) + (used.length ? ', used ' + used.join(', ') : ''));
        });

        log('[balance] ' + parts.join(' | '));

        const now = new Date(),
            date = now.toISOString().slice(0, 10),
            classStats = {};

        classes.forEach((key) => {
            const c = counters[key] || {exp: 0, kills: 0, deaths: 0},
                o = online[key] || {count: 0, levels: 0};
            classStats[key] = {online: o.count, avgLevel: o.count ? +(o.levels / o.count).toFixed(1) : null, exp: c.exp, kills: c.kills, deaths: c.deaths};
        });

        append('minutes-' + date + '.jsonl', {
            t: now.toISOString(), online: onlineTotal, classes: classStats,
            rooms: roomKills, deathRooms, levels: levelStats, drops: itemDrops, ranks: rankKills, shop, quests: questsClaimed, rush, elite, boss,
            companions: companionOnline, companionShare, companionFalls, fights: roundFights(fights),
        });

        if (day.date !== date) {
            flushDay();
            day = newDay(date);
        }
        day.minutes++;
        day.peakOnline = Math.max(day.peakOnline, onlineTotal);
        Object.values(counters).forEach((c) => {
            day.kills += c.kills;
            day.deaths += c.deaths;
            day.exp += c.exp;
        });
        sum(day.rooms, roomKills);
        sum(day.deathRooms, deathRooms);
        sumLevels(day.levels, levelStats);
        sum(day.drops, itemDrops);
        sum(day.ranks, rankKills);
        sum(day.quests, questsClaimed);
        sum(day.elite, elite);
        sum(day.boss, boss);
        sum(day.companionFalls, companionFalls);
        sumFights(day.fights, fights);
        day.shop.spent += shop.spent;
        day.shop.sold += shop.sold;
    }

    counters = {};
    roomKills = {};
    deathRooms = {};
    levelStats = {};
    itemDrops = {};
    rankKills = {};
    shop = {spent: 0, sold: 0};
    questsClaimed = {};
    rush = {count: 0, coins: 0, kinds: {}};
    elite = {spawned: 0, killed: 0, left: 0};
    boss = {spawned: 0, killed: 0, left: 0, time: 0};
    companionFalls = {};
    fights = {};
}


function start() {
    if (!timer) timer = setInterval(report, INTERVAL);
}


function stop() {
    flushDay();
    day = newDay(null);
    clearInterval(timer);
    timer = null;
}


module.exports = {addExp, addKill, addDeath, addItemDrop, addRankKill, addShopSpent, addShopSold, addQuest, addRush, addRushCoins, addElite, addBoss, addCompanionFall, addCombat, addDamage, addTaken, addSkill, start, stop};
