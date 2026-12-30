const rooms = require("../rooms");
const control = require("../lib/control");
const {damageMultiplier} = require("../weapons");

module.exports = Push;

const PUSH_STEP_MAX = 8; // px за один шаг толчка, меньше самой тонкой стены

/**
 * Эффект толчка
 * @param from
 * @param author
 * @constructor
 */
function Push(from, author, options) {
    options = options || {};

    this.from = from;
    this.speed = 2300;
    this.duration = 0.1;
    this.distance = options.distance || 150;
    this.damage = options.damage || 50;
    this.playersOnly = !!options.playersOnly;
    this.entity = 'push-effect';
    this.sound = 'push-effect';
    this.author = author;

    this.started = false;

    this.faza = 0.0;
}

Push.prototype.attach = function(targets){

    for(let id in targets){

        //Если разные комнаты, то не воздействует
        if(this.from.room_id !== targets[id].room_id) continue;

        //На себя и своего спутника не применяем вообще
        if(control.isOwn(targets[id], this.author)) continue;

        // Толчок командира отбрасывает только игроков
        if(this.playersOnly && targets[id].type !== 'player') continue;

        //TODO: Проверка условий эффекта (например расстояние до источника)

        //Если этот эффект ещё не применен
        if ('push' in targets[id].effects===false && !control.isImmune(targets[id])) {

            //Проверим условия
            //Расстояние до источника
            let
                dx = targets[id].x - this.from.x,
                dy = targets[id].y - this.from.y,
                distance = Math.sqrt(dx*dx + dy*dy);

            if(distance <= this.distance) {

                //Применим
                targets[id].effects.push = new Push(this.from, this.author, {
                    distance: this.distance,
                    damage: this.damage,
                    playersOnly: this.playersOnly,
                });
            }
        }
    }
};


Push.prototype.run = function (target) {
    //На автора не действует
    if(this.author.ID===target.ID){
        delete target.effects.push;
        return null;
    }


    if(!this.started){
        this.started = true;

        //И её начальную позицию
        this.oldX = target.x;
        this.oldY = target.y;

        require('../npcs/skills').interrupt(target);
    }

    if (this.faza < this.duration) {

        this.faza += STEP;

        //Если источник под целью сдвинем цель в случайном направлении
        if(this.from.x === target.x && this.from.y === target.y){
            target.x += Math.random()*10 - 5;
            target.y += Math.random()*10 - 5;
        }

        //Вектор перемещения
        let increment = this.speed * (control.isTough(target) ? 0.5 : 1) * STEP,
            x = target.x - this.from.x,
            y = target.y - this.from.y,
            l = Math.sqrt(x * x + y * y),
            x_increment = increment * x / l,
            y_increment = increment * y / l;

        // Мелкими шагами с проверкой препятствий: иначе на скорости толчка тонкая стена пропускается
        const steps = Math.ceil(increment / PUSH_STEP_MAX);

        for (let i = 0; i < steps; i++) {
            target.x += x_increment / steps;
            target.y += y_increment / steps;
            target.correctPosition && target.correctPosition();
        }
        target.changed = true;
        return null;
    }

    control.protect(target);

    //Сбросим цель движения
    target.target = false;

    //И выроним монету в начальной позиции
    if(target.coins_count) {
        target.coins_count--;
        let room = rooms.get(target.room_id);
        room.addCoin(this.oldX, this.oldY, 1);
    }

    //Отнимем здоровья
    //TODO: Отнимать в зависимости от защиты
    target.hit(this.damage * damageMultiplier(this.author), this.author, 'push');

    //Удалим эффект
    delete target.effects.push;
    target.changed = true;

    return null;
};