import characters from "../../characters";
import {getHeroLevel} from "./unit";

// Пятно в центре телепорта - цвет комнаты, куда он ведет; тем же цветом свечение вокруг (atmosphere.js)
export const ROOM_COLORS = {
    'start': '255, 255, 0',
    'forest': '150, 220, 20',
    'hell': '255, 0, 57',
    'paradise': '0, 150, 255',
    'pandora': '0, 150, 0',
    'tartar': '55, 55, 0',
    'sea': '170, 45, 210',
    'glade': '234, 116, 31',
    'labirint': '3, 0, 181',
    'desert': '155, 155, 0',
    // Вход в пещеру и выход из нее (dungeon.js): свой цвет вместо цвета комнаты
    'cave': '150, 90, 220',
    'cave-exit': '90, 220, 160',
    'cave-back': '150, 90, 220',
};

// Вход в пещеру, победный выход из нее и выход обратно наружу (за зельями)
export const CAVE_KINDS = ['cave', 'cave-exit', 'cave-back'];

/**
 * @class Teleport
 */
export default class {
    constructor(room_id, x, y, character_id, ID, target, state, width, height){
        this.ID = ID;
        this.room_id = room_id;
        this.x = x;
        this.y = y;

        this.width = width;
        this.height = height;

        this.character = characters.get(character_id) || characters.get('teleport');

        this.state = state;
        // 'cave' - вход в пещеру, 'cave-exit' - выход из нее; у остальных цвет по комнате цели
        this.kind = null;

        this.animateSpeed = 14;
        this.faza = 0;
        this.currentSpriteNum = 0;

        this.target = {
            room_id: target.room_id,
            x: target.x,
            y: target.y,
            min_level: target.min_level || 1,
        }
    }

    set(info){
        if (info.type) this.kind = info.type;

        if(this.state !== info.state){
            this.faza = 0;
            this.currentSpriteNum = 0;
            this.state = info.state;
        }

        this.target = {
            room_id: info.target.room_id,
            x: info.target.x,
            y: info.target.y,
            min_level: info.target.min_level || 1,
        };
    }

    draw(camera){
        if(!this.character) return false;

        if(!this.character.sprite.states[this.state]){
            this.state = 'default'
        }
        if(!this.character.sprite.states[this.state]){
            return false;
        }

        let x = this.x - camera.x,
            y = this.y - camera.y;

        // не рисуем вне камеры
        let xdiff = (this.width - this.character.width)/2;//выступ чарактера за объект
        if(
            x < - this.character.width  - xdiff||
            y < 0 ||
            x > camera.width + xdiff ||
            y > camera.height + this.character.height
        ) {
            return true;
        }

        this.drawCharacter(camera, x, y);

        this.drawSpot(camera, x, y);

        if(camera.isShowCollision) {
            // Рисуем пятно коллизий
            this.drawBox(camera, x, y);
        }
    }

    drawBox(camera, x, y){

        let chx = x - (this.character.width-this.width)/2,
            chy = y;

        camera.context.save();
        camera.context.beginPath();
        camera.context.fillStyle = "rgba(255,255,67,0.4)";
        camera.context.fillRect(x, y - this.height, this.width, this.height);
        camera.context.rect(chx, chy - this.character.height, this.character.width, this.character.height);
        camera.context.stroke();

        camera.context.beginPath();
        camera.context.fillStyle = "rgba(255,0,0,0.8)";
        camera.context.arc(x, y, 2, 0, Math.PI*2);
        camera.context.fill();

        camera.context.restore();
    }

    drawCharacter(camera, x, y){
        x = x - (this.character.width-this.width)/2;
        y = y - this.character.height;

        this.character.draw(camera.context, x, y, this.state, null, this.currentSpriteNum, this.width, this.height);
    }

    // Центр пятна в координатах мира - там же свечение
    glowPoint(){
        return {
            x: this.x - (this.character.width - this.width) / 2 + this.width / 2 + 10,
            y: this.y - 31,
        };
    }

    // Ключ цвета и названия: вход и выход пещеры - свои, остальные по комнате цели
    get roomKey(){
        return CAVE_KINDS.includes(this.kind) ? this.kind : this.target.room_id;
    }

    glowColor(){
        return ROOM_COLORS[this.roomKey] || null;
    }

    drawSpot(camera, x, y){
        x = x - (this.character.width-this.width)/2;
        y = y;

        let color = ROOM_COLORS[this.roomKey];
        color = color ? 'rgba(' + color + ', 0.8)' : 'rgba(0, 0, 0, 0.0)';

        camera.context.save();
        camera.context.beginPath();
        camera.context.fillStyle = color;
        camera.context.ellipse(x + this.width/2+10, y-31, 10, 4, 0, 0, 2 * Math.PI);
        camera.context.fill();
        camera.context.restore();

        if (getHeroLevel() < this.target.min_level) {
            this.drawLock(camera, x + this.width/2 + 10, y - 31);
        }
    }

    // Замок с уровнем входа над пятном: герою туда рано
    drawLock(camera, x, y){
        const context = camera.context,
            text = '🔒' + this.target.min_level;

        context.save();
        context.font = "bold 12px sans-serif";
        context.textAlign = "center";
        context.textBaseline = "bottom";
        context.lineWidth = 3;
        context.strokeStyle = "rgba(0, 0, 0, 0.7)";
        context.strokeText(text, x, y - 6);
        context.fillStyle = "#fff";
        context.fillText(text, x, y - 6);
        context.restore();
    }

    animate(step){
        this.faza += this.animateSpeed * step;
        this.currentSpriteNum = Math.floor(this.faza);

        if(this.currentSpriteNum < 0 || this.currentSpriteNum >= this.character.sprite.states[this.state].length){
            this.faza = 0;
            this.currentSpriteNum = 0;
        }
    }
}