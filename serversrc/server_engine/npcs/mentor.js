/**
 * Наставник: в finish, возвращает погибшего туда, где тот погиб. Героев не лечит - после смерти они здоровы
 */
module.exports = Mentor;


const Heal = require("./heal");

function Mentor(ID, x, y, room_id, population_id) {

    Heal.call(this, ID, x, y, room_id, 'mentor', population_id);

    this.fraction = 'human';
}

Mentor.prototype = Object.create(Heal.prototype);

const hostile = (target, self) => target.fraction !== self.fraction;

Mentor.prototype.targetPlayerCondition = hostile;
Mentor.prototype.targetOfAttackPlayerCondition = hostile;
