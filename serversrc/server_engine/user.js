/**
 * Пользователь
 */
module.exports = User;

require('./constants.js')();

const Player = require("./player");
const players = require("./players");

const events = require("./events.js");

/**
 * User - Пользователь
 * @param account
 * @param socket
 * @param data
 * @constructor
 */
function User(account, socket, data) {

    this.id = data && data.id ? data.id : null;
    this.login = account.login;
    this.password = account.password;
    this.socket = socket;

    this.avatarID = data ? data.current_avatar : null;

    this.avatar = null;
    this.loading = false;
}


User.prototype.makeAvatar = function (avatarData) {

    //Не пересоздаем
    if(this.avatar){
        return;
    }

    const id = avatarData.id || this.avatarID;
    this.avatarID = id;
    this.avatar = new Player( id, avatarData.name || this.login, this.socket, avatarData );

};



/**
 * Сброс при подключении другого пользователя
 * @param socket
 */
User.prototype.reset = function (socket) {
    this.socket = socket;

    this.avatar && this.avatar.reset();
};
