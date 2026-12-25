const rooms = require("../rooms");
const control = require("../lib/control");

module.exports = Freeze;
/**
 * Эффект Заморозки
 * @param from
 * @param author
 * @constructor
 */
function Freeze(from, author, options) {
    options = options || {};

    this.name = 'freeze';

    this.from = from;
    this.speed = 0;
    this.duration = options.duration || 2.5;
    this.distance = options.distance || 200;
    this.playersOnly = !!options.playersOnly;
    this.entity = 'freeze-effect';
    this.sound = 'freeze-effect';
    this.author = author;

    this.started = false;

    this.faza = 0.0;
}

Freeze.prototype.attach = function(targets){

    for(let id in targets){

        //Если разные комнаты, то не воздействует
        if(this.from.room_id !== targets[id].room_id) continue;

        //На себя и своего спутника не применяем вообще
        if(control.isOwn(targets[id], this.author)) continue;
        if(control.isImmune(targets[id])) continue;

        //Ледяное дыхание моба замораживает только игроков
        if(this.playersOnly && targets[id].type !== 'player') continue;

        //Если этот эффект ещё не применен
        if (this.name in targets[id].effects===false) {

            //Проверим условия
            //Расстояние до источника
            let
                dx = targets[id].x - this.from.x,
                dy = targets[id].y - this.from.y,
                distance = Math.sqrt(dx*dx + dy*dy);

            if(distance <= this.distance) {

                //Применим
                targets[id].effects[this.name] = new Freeze(this.from, this.author, this);
                targets[id].changed = true;
            }
        }
    }
};


Freeze.prototype.run = function (target) {

    if(!this.started){
        this.started = true;
        target.changed = true;
        require('../npcs/skills').interrupt(target);
    }

    if (this.faza < this.duration) {

        this.faza += STEP;

        if(control.isTough(target)) target.slowed = true;
        else target.freeze = true;
        return;
    }

    target.freeze = false;
    target.slowed = false;

    control.protect(target);

    //Сбросим цель движения
    target.target = false;

    //Удалим эффект
    delete target.effects[this.name];
    target.changed = true;

    return null;
};