/**
 * Наставник: в finish, у него меняют класс. Лечит, как Доктор
 */
module.exports = Mentor;


const Heal = require("./heal");

function Mentor(ID, x, y, room_id, population_id) {

    Heal.call(this, ID, x, y, room_id, 'mentor', population_id);

    this.fraction = 'human';
}

Mentor.prototype = Object.create(Heal.prototype);
