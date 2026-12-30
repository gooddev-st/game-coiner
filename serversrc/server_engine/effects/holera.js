const rooms = require("../rooms");
const {damageMultiplier} = require("../weapons");

const control = require("../lib/control");

module.exports = Holera;
/**
 * Эффект Холера (вытягивает жизнь)
 * @param from
 * @param author
 * @constructor
 */
function Holera(from, author, options) {
    options = options || {};

    this.name = 'holera';

    this.from = from;
    this.duration = options.duration || 3.0;
    this.distance = options.distance || 200;
    this.playersOnly = !!options.playersOnly;
    this.heal = options.heal || 0;
    this.entity = 'holera-effect';
    this.sound = 'holera-effect';
    this.author = author;

    this.started = false;

    this.faza = 0.0;
}

Holera.prototype.attach = function(targets){

    for(let id in targets){

        //Если разные комнаты, то не воздействует
        if(this.from.room_id !== targets[id].room_id) continue;

        //На себя и своего спутника не применяем вообще
        if(control.isOwn(targets[id], this.author)) continue;

        // Вампиризм командира заражает только игроков, не союзных мобов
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
                targets[id].effects[this.name] = new Holera(this.from, this.author, this);
                targets[id].changed = true;
            }
        }
    }
};


Holera.prototype.run = function (target) {
    //На автора не действует
    if(this.author.ID===target.ID){
        delete target.effects[this.name];
        return null;
    }


    if(!this.started){
        this.started = true;
    }

    if (this.faza < this.duration) {

        this.faza += STEP;

        //Отнимем здоровья
        const damage = 1 * damageMultiplier(this.author);
        target.hit(damage, this.author, 'holera');

        // Вампиризм: автор лечится долей урона, пока жив
        if (this.heal > 0 && this.author && !this.author.die && this.author.health > 0 && this.author.health < this.author.maxHealth) {
            this.author.health = Math.min(this.author.maxHealth, this.author.health + damage * this.heal);
            this.author.changed = true;
        }

        return null;
        /*return {
            x: target.x,
            y: target.y
        };*/
    }

    //Сбросим цель движения
    target.target = false;

    //Удалим эффект
    delete target.effects[this.name];
    target.changed = true;

    return null;
};