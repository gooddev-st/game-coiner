const mysql = require('mysql2');
const moment = require('moment');
const log = require('./log');


const pool = mysql.createPool({
    host: process.env.MYSQL_HOST,
    database: process.env.MYSQL_DATABASE,
    user: process.env.MYSQL_USER,
    password: process.env.MYSQL_PASSWORD,
    connectionLimit: 5,
});

/**
 * Обвязка для удобства
 * @param sql
 * @param props
 * @returns {Promise<any>}
 */
function query(sql, props) {

    return new Promise((resolve, reject)=>{

        // pool.query сам берет и возвращает соединение, ошибки подключения тоже попадают в err
        pool.query(sql, props, (err, res)=>{
            if(err){
                reject(err);
            }
            else{
                resolve(res);
            }
        });
    });
}


module.exports.query = query;


/**
 * Создаем пользователя
 * @param account
 * @param avatarID
 */
module.exports.createUser = function (account, avatarID) {

    const data = {
        login: account.login,
        password: account.password,
        current_avatar: avatarID || null,
        lastvisit: moment().format("YYYY-MM-DD HH:mm:ss")
    };

    return query("INSERT INTO user SET ?", data)
        .then((res)=>res.insertId)
        .catch((err)=>{
            log("Ошибка записи игрока "+account.login);
            log(err);
            throw err;
        });
};


/**
 * Обновить время последнего визита пользователя
 * @param login
 */
module.exports.updateUser = function (login) {

    const lastvisit = moment().format("YYYY-MM-DD HH:mm:ss");

    query("UPDATE user SET lastvisit=? WHERE login=?", [lastvisit, login])
        .then(()=>{})
        .catch((err)=>{
            log("Ошибка обновления пользователя "+login);
            log(err);
        });
};


/**
 * Создаем аватар, возвращаем созданный id
 * @param data
 * @param callback
 */
module.exports.createAvatar = function(data, callback) {

    const row = Object.assign({}, data);
    if (!row.last_played_at) row.last_played_at = now();

    return query("INSERT INTO avatar SET ?", row)
        .then((res)=>{
            callback && callback(res.insertId);
            return res.insertId;
        })
        .catch((err)=>{
            log("Ошибка создания аватара "+(data.ID || data.name));
            log(err);
            throw err;
        });
};


module.exports.updateAvatar = function (data) {

    return query("UPDATE avatar SET ? WHERE id=?", [data, data.id])
        .then(()=>{})
        .catch( (err)=>{

        log("Ошибка записи аватара "+data.ID);
        log(err);
    });
};


module.exports.getUserByLogin = function (login) {
    return query("SELECT * FROM user WHERE login=?", [login]).then((res) => res[0] || null);
};


module.exports.listPasswords = function () {
    return query("SELECT id, password FROM user");
};


// Замена только если пароль с тех пор не поменяли
module.exports.replacePassword = function (id, oldPassword, newPassword) {
    return query("UPDATE user SET password=? WHERE id=? AND password=?", [newPassword, id, oldPassword]);
};


module.exports.addSession = function (tokenHash, userId, time) {
    return query("INSERT INTO user_session SET ?", {token_hash: tokenHash, user_id: userId, used_at: time});
};


/** @returns {Promise<boolean>} false - токена нет или он просрочен */
module.exports.touchSession = function (tokenHash, userId, time, minTime) {
    return query("UPDATE user_session SET used_at=? WHERE token_hash=? AND user_id=? AND used_at>=?", [time, tokenHash, userId, minTime])
        .then((res) => res.affectedRows > 0);
};


module.exports.deleteSession = function (tokenHash) {
    return query("DELETE FROM user_session WHERE token_hash=?", [tokenHash]);
};


module.exports.deleteOldSessions = function (minTime) {
    return query("DELETE FROM user_session WHERE used_at<?", [minTime]);
};


/**
 * Возвращает аватара по id
 * @param id
 * @param callback
 */
module.exports.getAvatar = function (id, callback) {
    query("SELECT\
          *\
        FROM avatar\
        WHERE id=?", [id])
        .then((res)=>{
            callback(res);
        })
        .catch((err)=> {
            log("Ошибка чтения аватара " + id);
            log(err);
        });
};


/**
 * Строка аватара по id (без вещей/заданий), null если нет
 * @returns {Promise<object|null>}
 */
module.exports.getAvatarRow = function (id) {
    return query("SELECT * FROM avatar WHERE id=?", [id]).then((res) => res[0] || null);
};


/**
 * Список персонажей аккаунта: активные и архивные (этап 23)
 * @returns {Promise<{active: Array, archived: Array}>}
 */
module.exports.listCharacters = function (userId) {
    return query(
        "SELECT id, name, class, level, character_id, room_id, archived_at, last_played_at FROM avatar " +
        "WHERE user_id=? ORDER BY last_played_at IS NULL, last_played_at DESC, id ASC",
        [userId]
    ).then((rows) => {
        const ids = rows.map((row) => row.id);
        if (!ids.length) return {active: [], archived: []};

        return query(
            "SELECT avatar_id, slot, class, level, rarity, equipped FROM item WHERE equipped=1 AND avatar_id IN (" +
                ids.map(() => '?').join(',') + ")",
            ids
        ).then((itemRows) => {
            const byAvatar = {};
            itemRows.forEach((item) => {
                (byAvatar[item.avatar_id] = byAvatar[item.avatar_id] || []).push(item);
            });
            rows.forEach((row) => {
                row.equipment = byAvatar[row.id] || [];
            });

            const active = [], archived = [];
            rows.forEach((row) => {
                (row.archived_at ? archived : active).push(row);
            });
            return {active, archived};
        });
    });
};


/**
 * Занято ли имя персонажа (с учётом архива); exceptId - сам персонаж при переименовании
 * @returns {Promise<boolean>}
 */
module.exports.characterNameExists = function (name, exceptId) {
    return query("SELECT id FROM avatar WHERE name=?", [name])
        .then((rows) => rows.some((row) => !exceptId || Number(row.id) !== Number(exceptId)));
};


module.exports.renameCharacter = function (id, name) {
    return query("UPDATE avatar SET name=? WHERE id=?", [name, id]);
};


module.exports.archiveCharacter = function (id) {
    return query("UPDATE avatar SET archived_at=? WHERE id=?", [now(), id]);
};


module.exports.restoreCharacter = function (id) {
    return query("UPDATE avatar SET archived_at=NULL WHERE id=?", [id]);
};


module.exports.touchCharacter = function (id) {
    return query("UPDATE avatar SET last_played_at=? WHERE id=?", [now(), id]);
};


module.exports.setCurrentAvatar = function (userId, avatarId) {
    return query("UPDATE user SET current_avatar=? WHERE id=?", [avatarId, userId]);
};


module.exports.clearCurrentAvatar = function (userId, avatarId) {
    return query("UPDATE user SET current_avatar=NULL WHERE id=? AND current_avatar=?", [userId, avatarId]);
};


/**
 * Вещи героя (надетые и в инвентаре); bonuses в БД - JSON-строка
 * @returns {Promise<Array>}
 */
module.exports.getItems = function (avatarId) {
    return query("SELECT * FROM item WHERE avatar_id=?", [avatarId])
        .then((rows) => rows.map((row) => Object.assign(row, {bonuses: parseJson(row.bonuses)})));
};


function parseJson(text) {
    try {
        return JSON.parse(text) || {};
    }
    catch (e) {
        return {};
    }
}


/**
 * Новая вещь героя, возвращает ее id
 * @returns {Promise<number>}
 */
module.exports.createItem = function (avatarId, item) {
    return query("INSERT INTO item SET ?", Object.assign(itemRow(item), {avatar_id: avatarId, created_at: now()}))
        .then((res) => res.insertId);
};


/**
 * Где лежит вещь: надета или в ячейке
 */
module.exports.updateItemPlace = function (item) {
    return query("UPDATE item SET equipped=?, companion_equipped=?, cell=?, storage=? WHERE id=?", [item.equipped ? 1 : 0, item.companionEquipped ? 1 : 0, item.cell, Number(item.storage) || 0, item.id])
        .catch((err) => {
            log("Ошибка записи вещи " + item.id);
            log(err);
        });
};


module.exports.updateItemQuantity = function (item) {
    return query("UPDATE item SET quantity=? WHERE id=?", [Number(item.quantity) || 1, item.id])
        .catch((err) => {
            log("Ошибка записи количества вещи " + item.id);
            log(err);
        });
};


module.exports.updateItemSharpen = function (item) {
    return query("UPDATE item SET sharpen=? WHERE id=?", [item.sharpen || 0, item.id])
        .catch((err) => {
            log("Ошибка записи заточки вещи " + item.id);
            log(err);
        });
};


module.exports.deleteItem = function (id) {
    return query("DELETE FROM item WHERE id=?", [id])
        .catch((err) => {
            log("Ошибка удаления вещи " + id);
            log(err);
        });
};


function itemRow(item) {
    return {
        slot: item.slot,
        class: item.class || null,
        level: item.level,
        rarity: item.rarity,
        bonuses: JSON.stringify(item.bonuses || {}),
        trophy: item.trophy || null,
        quantity: Number(item.quantity) || 1,
        sharpen: item.sharpen || 0,
        equipped: item.equipped ? 1 : 0,
        companion_equipped: item.companionEquipped ? 1 : 0,
        cell: item.cell,
        storage: Number(item.storage) || 0,
    };
}


/**
 * Задания героя; day - строкой 'YYYY-MM-DD', params и reward в БД - JSON-строки
 * @returns {Promise<Array>}
 */
module.exports.getQuests = function (avatarId) {
    return query("SELECT id, DATE_FORMAT(day, '%Y-%m-%d') AS day, slot, kind, params, need, progress, reward, state, closed_at FROM quest WHERE avatar_id=? ORDER BY id", [avatarId])
        .then((rows) => rows.map((row) => Object.assign(row, {
            params: parseJson(row.params),
            reward: parseJson(row.reward),
            closedAt: row.closed_at === null ? null : Number(row.closed_at),
        })));
};


/**
 * @returns {Promise<number>} id задания
 */
module.exports.createQuest = function (avatarId, quest) {
    return query("INSERT INTO quest SET ?", {
        avatar_id: avatarId,
        day: quest.day,
        slot: quest.slot,
        kind: quest.kind,
        params: JSON.stringify(quest.params),
        need: quest.need,
        progress: quest.progress,
        reward: JSON.stringify(quest.reward),
        state: quest.state,
    }).then((res) => res.insertId);
};


module.exports.updateQuest = function (quest) {
    return query("UPDATE quest SET progress=?, state=?, closed_at=?, reward=? WHERE id=?", [quest.progress, quest.state, quest.closedAt || null, JSON.stringify(quest.reward), quest.id])
        .catch((err) => {
            log("Ошибка записи задания " + quest.id);
            log(err);
        });
};


module.exports.deleteQuestRows = function (ids) {
    if (!ids.length) return Promise.resolve();

    return query("DELETE FROM quest WHERE id IN (?)", [ids])
        .catch((err) => {
            log("Ошибка удаления заданий " + ids.join(','));
            log(err);
        });
};


module.exports.deleteQuests = function (avatarId) {
    return query("DELETE FROM quest WHERE avatar_id=?", [avatarId])
        .catch((err) => {
            log("Ошибка удаления заданий героя " + avatarId);
            log(err);
        });
};


/**
 * Журнал героя: последние limit записей, новые первыми; t - время в мс
 * @returns {Promise<Array>}
 */
module.exports.getJournal = function (avatarId, limit) {
    return query("SELECT id, type, data, DATE_FORMAT(created_at, '%Y-%m-%d %H:%i:%s') AS created FROM journal WHERE avatar_id=? ORDER BY id DESC LIMIT ?", [avatarId, limit])
        .then((rows) => rows.map((row) => ({id: row.id, type: row.type, data: parseJson(row.data), t: moment(row.created).valueOf()})));
};


/**
 * @returns {Promise<number>} id записи
 */
/**
 * Открытые героем каменные круги (кроме стартового, он открыт всегда)
 * @returns {Promise<string[]>} ID комнат
 */
module.exports.getCircles = function (avatarId) {
    return query("SELECT room_id FROM avatar_circle WHERE avatar_id=?", [avatarId])
        .then((rows) => rows.map((row) => row.room_id));
};


/**
 * Сколько заданий сдано в каждом пределе, чей проход вперед ими открывается
 * @returns {Promise<Object>} {room_id: claimed}
 */
module.exports.getGates = function (avatarId) {
    return query("SELECT room_id, claimed FROM avatar_gate WHERE avatar_id=?", [avatarId])
        .then((rows) => rows.reduce((all, row) => Object.assign(all, {[row.room_id]: row.claimed}), {}));
};


module.exports.addGateClaim = function (avatarId, roomId) {
    return query("INSERT INTO avatar_gate (avatar_id, room_id, claimed) VALUES (?, ?, 1) ON DUPLICATE KEY UPDATE claimed = claimed + 1", [avatarId, roomId]);
};


/**
 * Печати пределов героя (этап 22): [{room_id, mask, guardian_at}]
 */
module.exports.getSeals = function (avatarId) {
    return query("SELECT room_id, mask, shards, guardian_at FROM avatar_seal WHERE avatar_id=?", [avatarId]);
};


module.exports.saveSeal = function (avatarId, roomId, mask, guardianAt, shards) {
    return query("INSERT INTO avatar_seal (avatar_id, room_id, mask, shards, guardian_at) VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE mask=VALUES(mask), shards=VALUES(shards), guardian_at=VALUES(guardian_at)",
        [avatarId, roomId, mask || 0, shards || 0, guardianAt || 0]);
};


/**
 * Открытые героем фрагменты предания (главы пределов): [{room_id, mask}]
 */
module.exports.getLore = function (avatarId) {
    return query("SELECT room_id, mask FROM avatar_lore WHERE avatar_id=?", [avatarId]);
};


module.exports.saveLore = function (avatarId, roomId, mask) {
    return query("INSERT INTO avatar_lore (avatar_id, room_id, mask) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE mask=VALUES(mask)",
        [avatarId, roomId, mask || 0]);
};


/**
 * Ценности героя из общего реестра: {treasure_id: count}
 */
module.exports.getTreasures = function (avatarId) {
    return query("SELECT treasure_id, count FROM avatar_treasure WHERE avatar_id=?", [avatarId])
        .then((rows) => rows.reduce((all, row) => Object.assign(all, {[row.treasure_id]: row.count || 0}), {}));
};


module.exports.saveTreasure = function (avatarId, treasureId, count) {
    return query("INSERT INTO avatar_treasure (avatar_id, treasure_id, count) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE count=VALUES(count)",
        [avatarId, treasureId, count || 0]);
};


/**
 * Сундук героя: размер и прогресс расширения за сданные задания
 */
module.exports.getChest = function (avatarId) {
    return query("SELECT cells, claimed FROM avatar_chest WHERE avatar_id=?", [avatarId])
        .then((rows) => rows[0] || null);
};


module.exports.saveChest = function (avatarId, cells, claimed) {
    return query("INSERT INTO avatar_chest (avatar_id, cells, claimed) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE cells=VALUES(cells), claimed=VALUES(claimed)",
        [avatarId, cells || 0, claimed || 0])
        .catch((err) => {
            log("Ошибка записи сундука героя " + avatarId);
            log(err);
        });
};


/**
 * Лимиты появления заданий у квестодателей героя (этап 21): {room_id: {claims, lastClaimAt}}
 */
module.exports.getQuestLimits = function (avatarId) {
    return query("SELECT room_id, claims, last_claim_at FROM avatar_quest_limit WHERE avatar_id=?", [avatarId])
        .then((rows) => rows.reduce((all, row) => Object.assign(all, {
            [row.room_id]: {claims: row.claims || 0, lastClaimAt: Number(row.last_claim_at) || 0}
        }), {}));
};


module.exports.saveQuestLimit = function (avatarId, roomId, limit) {
    return query("INSERT INTO avatar_quest_limit (avatar_id, room_id, claims, last_claim_at) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE claims=VALUES(claims), last_claim_at=VALUES(last_claim_at)",
        [avatarId, roomId, limit.claims || 0, limit.lastClaimAt || 0]);
};


module.exports.getZone = function (avatarId, zone) {
    return query("SELECT chest_day FROM avatar_zone WHERE avatar_id=? AND zone=?", [avatarId, zone])
        .then((rows) => rows[0] || null);
};


module.exports.openZone = function (avatarId, zone) {
    return query("INSERT IGNORE INTO avatar_zone SET ?", {avatar_id: avatarId, zone});
};


module.exports.saveZoneChest = function (avatarId, zone, day) {
    return query("UPDATE avatar_zone SET chest_day=? WHERE avatar_id=? AND zone=?", [day, avatarId, zone]);
};


module.exports.addCircle = function (avatarId, roomId) {
    return query("INSERT IGNORE INTO avatar_circle SET ?", {avatar_id: avatarId, room_id: roomId});
};


module.exports.addJournal = function (avatarId, type, data) {
    return query("INSERT INTO journal SET ?", {avatar_id: avatarId, type, data: JSON.stringify(data || {}), created_at: now()})
        .then((res) => res.insertId);
};


/**
 * Оставить герою последние keep записей
 */
module.exports.trimJournal = function (avatarId, keep) {
    return query("SELECT id FROM journal WHERE avatar_id=? ORDER BY id DESC LIMIT 1 OFFSET ?", [avatarId, keep])
        .then((rows) => rows.length && query("DELETE FROM journal WHERE avatar_id=? AND id<=?", [avatarId, rows[0].id]))
        .catch((err) => {
            log("Ошибка чистки журнала героя " + avatarId);
            log(err);
        });
};


/**
 * Статистика сервера
 * @param callback: function(info:object)
 */
module.exports.getStatistic = function(callback) {
    Promise.all([
        query("SELECT name AS ID, level, exp FROM avatar WHERE archived_at IS NULL ORDER BY exp DESC LIMIT 10"),
        query("SELECT name AS ID, level, score FROM avatar WHERE archived_at IS NULL ORDER BY score DESC LIMIT 10"),
    ])
        .then(([byExp, byScore])=>{
            callback({byExp, byScore});
        })
        .catch((err)=> {
            log("Ошибка чтения статистики ");
            log(err);
        });
};


const now = () => moment().format("YYYY-MM-DD HH:mm:ss");

const CHAT_FIELDS = "id, login, text, created_at, edited_at";


/**
 * Сообщения чата, новые - последними. beforeId - для подгрузки более старых
 * @returns {Promise<Array>}
 */
module.exports.chatHistory = function (beforeId, limit) {
    const where = beforeId ? "WHERE id < ?" : "",
        props = beforeId ? [beforeId, limit] : [limit];

    return query(`SELECT ${CHAT_FIELDS} FROM chat_message ${where} ORDER BY id DESC LIMIT ?`, props)
        .then((res) => res.reverse());
};


module.exports.chatAdd = function (login, text) {
    return query("INSERT INTO chat_message SET ?", {login, text, created_at: now()})
        .then((res) => module.exports.chatGet(res.insertId));
};


module.exports.chatGet = function (id) {
    return query(`SELECT ${CHAT_FIELDS} FROM chat_message WHERE id=?`, [id]).then((res) => res[0] || null);
};


/**
 * Правка своего сообщения. null - если сообщения нет или оно чужое
 */
module.exports.chatEdit = function (id, login, text) {
    return query("UPDATE chat_message SET text=?, edited_at=? WHERE id=? AND login=?", [text, now(), id, login])
        .then((res) => res.affectedRows ? module.exports.chatGet(id) : null);
};


/**
 * Удаление своего сообщения. false - если сообщения нет или оно чужое
 */
module.exports.chatDelete = function (id, login) {
    return query("DELETE FROM chat_message WHERE id=? AND login=?", [id, login])
        .then((res) => res.affectedRows > 0);
};


/**
 * Сохранить подписку на пуши. Тот же браузер мог раньше подписаться под другим логином - перепривязываем
 */
module.exports.pushSubscribe = function (login, subscription) {
    const data = {
        login,
        endpoint: subscription.endpoint,
        p256dh: subscription.keys.p256dh,
        auth: subscription.keys.auth,
        created_at: now(),
    };

    return query("INSERT INTO chat_push_subscription SET ? ON DUPLICATE KEY UPDATE login=VALUES(login), p256dh=VALUES(p256dh), auth=VALUES(auth)", data);
};


/**
 * Удалить подписку. С login - только свою (запрос из браузера), без - любую (push-сервис сказал, что ее больше нет)
 */
module.exports.pushUnsubscribe = function (endpoint, login) {
    return login ?
        query("DELETE FROM chat_push_subscription WHERE endpoint=? AND login=?", [endpoint, login]) :
        query("DELETE FROM chat_push_subscription WHERE endpoint=?", [endpoint]);
};


/**
 * Подписки пользователей с доступом к чату, кроме перечисленных логинов
 */
module.exports.pushSubscriptions = function (exceptLogins) {
    const except = exceptLogins.length ? "AND s.login NOT IN (?)" : "";

    return query(`SELECT s.login, s.endpoint, s.p256dh, s.auth FROM chat_push_subscription s
        JOIN user u ON u.login = s.login AND u.chat_allowed = 1
        WHERE 1 ${except}`, exceptLogins.length ? [exceptLogins] : []);
};


module.exports.pushSubscriptionsOf = function (userIds) {
    return query("SELECT s.login, s.endpoint, s.p256dh, s.auth FROM chat_push_subscription s JOIN user u ON u.login = s.login WHERE u.id IN (?)", [userIds]);
};

