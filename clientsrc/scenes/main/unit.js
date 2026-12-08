/**
 * @class Unit
 *
 */
import {STEP} from "../../constants";
import characters from "../../characters";
import charactersLpc from "../../characters_lpc";
import entities from "./entities";
import Entity from "./entity";
import camera from "./camera";

const CHARACTER_DEFAULT = 'blond';

const MAX_HEALTH = 100;

export default class Unit{
    /**
     * Конструктор
     * @param data
     * @param isHero
     */
    constructor(data, isHero){
        this.ID = data.ID;

        if(isHero){
            this.isHero = true;
        }

        this.room_id = data.room_id;

        this.x = data.x;
        this.y = data.y;

        this.width = data.width;
        this.height = data.height;

        //Берем персонажа
        //  сначала смотрим в LPC
        this.character = charactersLpc.get(data.character_id) ||
            // затем в обычных
            characters.get(data.character_id) ||
            // если нет - дефолтный
            charactersLpc.get(CHARACTER_DEFAULT);

        this.state = data.state || 'default';
        this.direction = data.direction || 'south';

        this.name = data.name;

        this.level = data.level;
        this.coins_count = data.coins_count;
        this.levelupValue = data.levelupValue;
        this.levelupCounter = data.levelupCounter;

        this.maxHealth = data.maxHealth;
        this.health = data.health;

        this.effects = [];//TODO: Применять при создании

        this.animateSpeed = 14; //TODO: вынести в character
        this.faza = 0;
        this.currentSpriteNum = 0;
    }

    /**
     * Установка параметров юнита
     * @param data
     */
    set(data){

        this.room_id = data.room_id;
        this.x = data.x;
        this.y = data.y;

        //Берем персонажа
        //  сначала смотрим в LPC
        this.character = charactersLpc.get(data.character_id) ||
            // затем в обычных
            characters.get(data.character_id) ||
            // если нет - дефолтный
            charactersLpc.get(CHARACTER_DEFAULT);

        this.name = data.name;

        if(this.state !== data.state){
            this.faza = 0;
            this.currentSpriteNum = 0;
        }
        this.state = data.state || 'default';
        this.direction = data.direction || 'south';

        this.level = data.level;
        this.coins_count = data.coins_count;
        this.levelupValue = data.levelupValue;
        this.levelupCounter = data.levelupCounter;

        this.health = data.health;

        this.updateEffects(data.effects);

    }

    mouseBox(){
        return {
            left: this.x,
            top: this.y-this.height,
            right: this.x+this.width,
            bottom: this.y
        }
    }


    updateEffects(effects){
        let existsEffect = {};

        for(let i in effects){
            //Если новый эффект - создадим
            if(effects[i] in this.effects===false) {

                if (effects[i] === 'freeze') {
                    let entity = new Entity(null, this.x, this.y+1, characters.get('freeze'), 0.0, 0.0);
                    this.effects[effects[i]] = entity;
                    entities.addOne(entity);
                }

                if (effects[i] === 'holera') {
                    let entity = new Entity(null, this.x, this.y+1, characters.get('blackboom'), 0.0, 0.0);
                    this.effects[effects[i]] = entity;
                    entities.addOne(entity);
                }

                if (effects[i] === 'shield') {
                    let entity = new Entity(null, this.x, this.y+1, characters.get('shield'), 0.0, 0.0);
                    this.effects[effects[i]] = entity;
                    entities.addOne(entity);
                }

            }
            existsEffect[effects[i]] = true;
        }

        //По окончании эффекта - уберем
        for(let effectID in this.effects){
            if(effectID in existsEffect===false){
                this.effects[effectID].kill();
                delete this.effects[effectID];

            }
        }

    }

    animate(){
        //Анимация
        this.faza += this.animateSpeed * STEP;
        this.currentSpriteNum = Math.floor(this.faza);

        let framesLength = this.character.framesCount(this.state, this.direction);

        if (this.currentSpriteNum < 0 || this.currentSpriteNum >= this.character.framesCount(this.state, this.direction)) {
            this.faza = 0;
            this.currentSpriteNum = 0;
        }

        //Анимация эффектов
        for(let i in this.effects){
            this.effects[i].x = this.x;
            this.effects[i].y = this.y+1;
        }
    }

    draw(camera){
        if(!this.character) return false;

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

        let chx = x, chy = y - this.character.height

        this.drawShadow(camera.context, x, y);

        this.drawCharacter(camera.context, chx, chy);

        if(camera.isShowCollision) {
            // this.drawBox(camera, x, y);
            this.drawCollizoinBox(camera, x, y);
        }

        // Рисуем имя
        if(this.level!=undefined) {

            this.drawName(camera.context, chx, chy, this.name, this.level, this.isHero);
        }

        // Если есть - рисуем индикатор
        if(this.health!=undefined) {

            let volume,
            maxHealth = this.maxHealth || MAX_HEALTH;

            volume = Math.floor(this.health*100/maxHealth);

            this.drawVolume(camera.context, chx, chy, volume);
        }
    }


    drawCharacter(context, sx, sy){
        let x = sx + (this.width - this.character.width)/2,
            y = sy;

        this.character.draw(context, x, y, this.state, this.direction, this.currentSpriteNum, this.width, this.height);
    }


    /**
     * Рисуем индикатор
     * @param context
     * @param x
     * @param y
     * @param value
     */
    drawVolume(context, x, y, value){

        let volumeWidth = 50;
        let volumeHeight = 4;
        let volumeX = x + this.width/2 - volumeWidth/2;
        let volumeY = y;


        context.save();
        context.beginPath();
        context.fillStyle = "red";
        context.fillRect(volumeX, volumeY, Math.floor(volumeWidth*value/100), volumeHeight);
        context.rect(volumeX-1, volumeY-1, volumeWidth+2, volumeHeight+2);
        context.stroke();
        context.restore();
    }


    /**
     * Рисуем имя
     * @param context
     * @param sx
     * @param sy
     * @param name
     * @param level
     * @param isHero
     */
    drawName(context, sx, sy, name, level, isHero){

        let paddingColor = "rgba(0,0,0,0.3)";
        if(isHero){
            paddingColor = "rgba(0,200,40,0.4)";
        }

        context.save();

        //Имя
        context.font = "14px sans-serif";
        let textWidth = context.measureText(name).width;

        //Уровень
        context.font = "bold 12px Arial";
        let textLevelWidth = context.measureText(level).width;

        //Считаем размеры
        let padWidth = textWidth + textLevelWidth + 2;

        let lx = sx+(this.width - padWidth)/2,
            x = lx + textLevelWidth + 2,
            ly = sy - 5,
            y = sy - 5;


        context.beginPath();
        context.fillStyle = paddingColor;
        context.arc(lx-2, y-12+18/2, 18/2, Math.PI/2, -Math.PI/2);
        context.arc(lx-2+padWidth, y-12+18/2, 18/2, -Math.PI/2, Math.PI/2);
        context.rect(lx-2, y-12, padWidth, 18);
        context.fill();
        context.beginPath();

        context.font = "14px sans-serif";
        context.fillStyle = "yellow";
        context.fillText(name,x,y);

        context.font = "bold 12px Arial";
        context.fillStyle = "white";
        context.fillText(level,lx,ly);

        context.restore();
    }


    drawShadow(context, x, y){

        let
            shadowColor1 = "rgba(0,0,0,0.1)",
            shadowColor2 = "rgba(0,0,0,0.15)",
            shadowColor3 = "rgba(0,0,0,0.2)";

        context.save();

        context.beginPath();
        context.fillStyle = shadowColor1;
        context.ellipse(x + this.width/2, y-2, 20, 10, 0, 0, 2 * Math.PI);
        context.fill();
        context.beginPath();
        context.fillStyle = shadowColor2;
        context.ellipse(x + this.width/2, y-2, 17, 8, 0, 0, 2 * Math.PI);
        context.fill();
        context.beginPath();
        context.fillStyle = shadowColor2;
        context.ellipse(x + this.width/2, y-2, 15, 7, 0, 0, 2 * Math.PI);
        context.fill();

        context.restore();
    }



    drawCollizoinBox(camera, sx, sy){
        let x = sx - (this.character.width-this.width)/2,
            y = sy - this.character.height,
            context = camera.context;

        // Рисуем пятно коллизий
        context.save();
        context.beginPath();
        context.fillStyle = "rgba(255,255,67,0.4)";
        context.fillRect(sx, sy - this.height, this.width, this.height);
        context.rect(x, y, this.character.width, this.character.height);
        context.stroke();

        context.beginPath();
        context.fillStyle = "rgba(255,0,0,0.8)";
        context.arc(sx, sy, 2, 0, Math.PI*2);
        context.fill();

        context.restore();
    }

    drawBox(camera, x, y){
        let box = this.mouseBox(),
            context = camera.context;

        // Рисуем границы персонажа
        context.save();
        context.beginPath();
        context.fillStyle = "rgba(255,255,67,0.4)";
        context.fillRect(
            box.left - camera.x,
            box.top - camera.y,
            box.right-box.left,
            box.bottom-box.top
        );

        context.beginPath();
        context.fillStyle = "rgba(255,0,0,0.8)";
        context.arc(x, y, 2, 0, Math.PI*2);
        context.fill();

        context.restore();
    }


    destroy(){
        for(let effectID in this.effects){
            this.effects[effectID].kill();
            delete this.effects[effectID];
        }
    }

    //Координаты внутри юнита?
    inBox(camera, x, y){
        let box = this.mouseBox();
        return x>=box.left&&
            x<box.right&&
            y>=box.top&&
            y<this.y+box.bottom;
    }
}