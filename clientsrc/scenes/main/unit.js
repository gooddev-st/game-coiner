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
import floaters from "./floaters";
import netclock from "./netclock";
import {MOB_NAMES} from "./names";

const CHARACTER_DEFAULT = 'blond';

const MAX_HEALTH = 100;

// Анимации без повтора: доиграли - замираем на последнем кадре (лечение - рука к цели)
const HOLD_STATES = ["heal"];

// Смерть: падение (ряд hurt), потом исчезает
const DEATH_FALL_TIME = 0.6;
const DEATH_FADE_TIME = 0.6;

// Сдвиг больше этого между соседними снимками - телепорт: переносим сразу, без плавного движения
const JUMP_DISTANCE = 100;

// Пока вкладка в фоне, кадров нет, а снимки идут: старые выбрасываем
const MAX_SNAPSHOTS = 60;

// Уровень героя: от него цвет уровня мобов
let heroLevel = 1;

// Командиры мобов: подкраска листа, цвет кольца и значок по навыку (этап 17)
const VARIANTS = {
    shield: {tint: 'rgba(60, 130, 255, 0.40)', ring: '#4a90ff', icon: '🛡️'},
    berserk: {tint: 'rgba(230, 40, 40, 0.40)', ring: '#ff4040', icon: '👑'},
    charge: {tint: 'rgba(255, 150, 20, 0.40)', ring: '#ff9a1f', icon: '🐗'},
};


// Выбранная цель (ID юнита): ей рисуется метка в мире
let selectedId = null;

// Метка выбранного: кольцо и стрелка по типу цели
const SELECT_COLORS = {
    mob: '#ff4d4d',
    npc: '#ffd23f',
    player: '#4aa8ff',
};

export function setSelectedUnit(id) {
    selectedId = id == null ? null : id;
}

export function getSelectedUnit() {
    return selectedId;
}

// Юнит под курсором мыши (только ПК): тонкое кольцо - сюда попадет клик
let hoverId = null;

export function setHoverUnit(id) {
    hoverId = id == null ? null : id;
}


export function setHeroLevel(level) {
    heroLevel = level;
}

export function getHeroLevel() {
    return heroLevel;
}

// Цвет уровня моба относительно героя: красный - опасен, серый - слабее
export function levelColor(level) {
    const diff = level - heroLevel;
    if (diff >= 3) return "#ff4a3d";
    if (diff >= 1) return "#ff9a2e";
    if (diff <= -3) return "#9a9a9a";
    return "#ffd23f";
}

// Есть выполненные задания: над квестодателями «!» вместо «…»
let questsReady = false;

export function setQuestsReady(value) {
    questsReady = value;
}

// Активные задания «Пройди пещеру»: комната входа -> глубина. Вход открыт только с ним (teleport.js, minimap.js)
let caveQuests = {};

export function setCaveQuests(list) {
    caveQuests = {};
    (list || []).forEach((quest) => {
        if (quest.kind === 'dungeon' && quest.state === 'active' && quest.room) caveQuests[quest.room] = quest.depth || 1;
    });
}

// 0 - входа в пещеру этой комнаты нет, иначе глубина по заданию
export function caveQuestDepth(room) {
    return caveQuests[room] || 0;
}

export function getQuestsReady() {
    return questsReady;
}

export default class Unit{
    /**
     * Конструктор
     * @param data
     * @param isHero
     */
    constructor(data, isHero){
        // Последние полные данные: сервер присылает только изменившиеся поля
        this.data = Object.assign({}, data);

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
        this.variant = data.variant || null;
        this.alert = !!data.alert;
        this.enraged = !!data.enraged;
        this.talk = data.talk;
        this.coins_count = data.coins_count;
        this.levelupValue = data.levelupValue;
        this.levelupCounter = data.levelupCounter;

        this.maxHealth = data.maxHealth;
        this.health = data.health;

        this.effects = [];//TODO: Применять при создании

        this.animateSpeed = 14; //TODO: вынести в character
        this.faza = 0;
        this.currentSpriteNum = 0;

        // Снимки с временем сервера, по которым рисуем юнита с задержкой
        this.snapshots = [{t: -Infinity, data: this.data}];
        this.applied = this.data;
    }

    /**
     * Данные с сервера: только изменившиеся поля.
     * С временем сервера t - в очередь снимков, применятся с задержкой отрисовки; без него - сразу
     */
    set(data, t){
        const prev = this.data;
        data = this.data = Object.assign({}, prev, data);

        if (
            t === undefined ||
            data.room_id !== prev.room_id ||
            Math.abs(data.x - prev.x) > JUMP_DISTANCE || Math.abs(data.y - prev.y) > JUMP_DISTANCE
        ) {
            this.snapshots = [{t: t === undefined ? -Infinity : t, data: data}];
            this.apply(data);
            return;
        }

        const last = this.snapshots[this.snapshots.length - 1];

        // Сервер шлет только изменения: юнит стоял до предыдущей рассылки, а не двигался медленно с прошлого снимка
        if (t - last.t > 1.5 * netclock.SEND_INTERVAL) {
            this.snapshots.push({t: t - netclock.SEND_INTERVAL, data: last.data});
        }

        this.snapshots.push({t: t, data: data});

        if (this.snapshots.length > MAX_SNAPSHOTS) this.snapshots.shift();
    }

    /**
     * Раз в кадр: положение между снимками на момент renderTime, остальное - по прошедшему снимку
     */
    interpolate(renderTime){
        if(this.dying) return;

        const s = this.snapshots;

        while (s.length >= 2 && s[1].t <= renderTime) s.shift();

        const a = s[0];
        if (a.t > renderTime) return;

        if (this.applied !== a.data) this.apply(a.data);

        const b = s[1];
        if (b && a.t !== -Infinity) {
            const k = (renderTime - a.t) / (b.t - a.t);
            this.x = a.data.x + (b.data.x - a.data.x) * k;
            this.y = a.data.y + (b.data.y - a.data.y) * k;
        }

        this.syncEffects();
    }

    /**
     * Установка параметров юнита
     * @param data - полные данные
     */
    apply(data){
        this.applied = data;

        if(this.dying) return;

        // Урон и лечение - всплывающим числом; смену комнаты (смерть героя, телепорт) не считаем
        if(
            this.health > 0 && typeof data.health === 'number' &&
            data.health !== this.health && data.room_id === this.room_id
        ) {
            floaters.add(this, data.health - this.health, 'health');
        }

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
        this.variant = data.variant || null;
        this.alert = !!data.alert;
        this.enraged = !!data.enraged;
        this.talk = data.talk;
        this.coins_count = data.coins_count;
        this.levelupValue = data.levelupValue;
        this.levelupCounter = data.levelupCounter;

        // Максимум меняется со сменой класса и уровня - иначе полоска считается от старого
        this.maxHealth = data.maxHealth;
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
        if(this.dying){
            this.dyingTime += STEP;
            this.faza += this.animateSpeed * STEP;
            // Падение без повтора: остаемся на последнем кадре
            this.currentSpriteNum = Math.min(Math.floor(this.faza), this.character.framesCount('hurt', 'south') - 1);
            return;
        }

        //Анимация
        this.faza += this.animateSpeed * STEP;
        this.currentSpriteNum = Math.floor(this.faza);

        let framesLength = this.character.framesCount(this.state, this.direction);

        // Состояния без повтора: доиграли - стоим на последнем кадре
        if (HOLD_STATES.includes(this.state) && this.currentSpriteNum >= framesLength) {
            this.currentSpriteNum = Math.max(0, framesLength - 1);
            this.faza = this.currentSpriteNum;
        }
        else if (this.currentSpriteNum < 0 || this.currentSpriteNum >= framesLength) {
            this.faza = 0;
            this.currentSpriteNum = 0;
        }

        this.syncEffects();
    }

    // Эффекты (щит, заморозка) - вместе с юнитом
    syncEffects(){
        for(let i in this.effects){
            this.effects[i].x = this.x;
            this.effects[i].y = this.y+1;
        }
    }

    draw(camera){
        if(!this.character) return false;

        if(this.dying){
            const context = camera.context,
                x = this.x - camera.x,
                y = this.y - camera.y;

            context.save();
            context.globalAlpha = Math.max(0, Math.min(1, 1 - (this.dyingTime - DEATH_FALL_TIME) / DEATH_FADE_TIME));
            this.drawShadow(context, x, y);
            this.drawCharacter(context, x, y - this.character.height);
            context.restore();
            return true;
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

        let chx = x, chy = y - this.character.height

        this.drawShadow(camera.context, x, y);

        if(this.variant) this.drawAura(camera.context, x, y);

        const selected = selectedId !== null && this.ID === selectedId && !this.isHero;
        if(selected) this.drawSelection(camera.context, x, y);
        else if(hoverId !== null && this.ID === hoverId && !this.isHero) this.drawHover(camera.context, x, y);

        this.drawCharacter(camera.context, chx, chy);

        if(this.variant) this.drawVariantBadge(camera.context, chx, chy);

        if(camera.isShowCollision) {
            // this.drawBox(camera, x, y);
            this.drawCollizoinBox(camera, x, y);
        }

        // Имя игрока с уровнем или уровень моба
        if(this.level != undefined) {
            if (this.name) this.drawName(camera.context, chx, chy, this.name, this.level, this.isHero);
            else this.drawMobLevel(camera.context, chx, chy, this.level);
        }
        if(this.talk === 1) this.drawTalkBubble(camera.context, chx, chy);

        if(selected) this.drawSelectionMarker(camera.context, chx, chy);

        // Если есть - рисуем индикатор
        if(this.health!=undefined) {

            let volume,
            maxHealth = this.maxHealth || MAX_HEALTH;

            volume = Math.max(0, Math.min(100, Math.floor(this.health*100/maxHealth)));

            this.drawVolume(camera.context, chx, chy, volume);
        }
    }


    drawCharacter(context, sx, sy){
        let x = sx + (this.width - this.character.width)/2,
            y = sy;

        const variant = this.variant && VARIANTS[this.variant],
            character = variant && this.character.tinted ? this.character.tinted(variant.tint) : this.character;

        character.draw(context, x, y, this.state, this.direction, this.currentSpriteNum, this.width, this.height);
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
     * Имя игрока с уровнем: плашка над полосой здоровья
     * @param context
     * @param sx
     * @param sy
     * @param name
     * @param level
     * @param isHero
     */
    drawName(context, sx, sy, name, level, isHero){
        const nameFont = "bold 13px sans-serif",
            levelFont = "bold 11px sans-serif",
            height = 17,
            gap = 5;

        context.save();

        context.font = nameFont;
        const nameWidth = context.measureText(name).width;
        context.font = levelFont;
        const hasLevel = level != null,
            levelWidth = hasLevel ? context.measureText(level).width : 0,
            levelGap = hasLevel ? gap : 0;

        const width = levelWidth + levelGap + nameWidth,
            left = sx + (this.width - width) / 2,
            top = sy - height - 4,
            baseline = top + height - 4.5;

        // Плашка со скругленными краями
        context.beginPath();
        context.fillStyle = isHero ? "rgba(0,110,30,0.75)" : "rgba(0,0,0,0.6)";
        context.arc(left, top + height / 2, height / 2, Math.PI / 2, -Math.PI / 2);
        context.arc(left + width, top + height / 2, height / 2, -Math.PI / 2, Math.PI / 2);
        context.fill();

        context.lineJoin = "round";
        context.lineWidth = 3;
        context.strokeStyle = "rgba(0,0,0,0.8)";

        if(hasLevel) {
            context.font = levelFont;
            context.fillStyle = "#7fd4ff";
            context.strokeText(level, left, baseline);
            context.fillText(level, left, baseline);
        }

        context.font = nameFont;
        context.fillStyle = "#fff";
        context.strokeText(name, left + levelWidth + levelGap, baseline);
        context.fillText(name, left + levelWidth + levelGap, baseline);

        context.restore();
    }


    /**
     * Уровень моба: кружок слева от полосы здоровья, цвет - насколько он сильнее героя
     * @param context
     * @param sx
     * @param sy
     * @param level
     */
    /**
     * Командир: кольцо цвета навыка под ногами, пульсирует
     */
    drawAura(context, x, y){
        const variant = VARIANTS[this.variant];
        if(!variant) return;

        const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 250);

        context.save();
        context.beginPath();
        context.ellipse(x + this.width / 2, y - 4, this.width * 0.7, this.width * 0.28, 0, 0, 2 * Math.PI);
        context.lineWidth = 2.5;
        context.strokeStyle = variant.ring;
        context.globalAlpha = 0.55 + 0.35 * pulse;
        context.stroke();
        context.globalAlpha = 0.12 + 0.1 * pulse;
        context.fillStyle = variant.ring;
        context.fill();
        context.restore();
    }


    /**
     * Выбранный юнит: вращающийся пунктир на цветном кольце под ногами, шире ауры командира
     */
    selectionColor(){
        if(this.talk === 1) return SELECT_COLORS.npc;
        return this.name ? SELECT_COLORS.player : SELECT_COLORS.mob;
    }


    drawHover(context, x, y){
        context.save();
        context.beginPath();
        context.ellipse(x + this.width / 2, y - 4, this.width * 0.7 + 3, this.width * 0.28 + 2, 0, 0, 2 * Math.PI);
        context.lineWidth = 2;
        context.strokeStyle = "#fff";
        context.globalAlpha = 0.55;
        context.stroke();
        context.restore();
    }


    drawSelection(context, x, y){
        const color = this.selectionColor(),
            cx = x + this.width / 2,
            rx = this.width * 0.7 + 7,
            ry = this.width * 0.28 + 4;

        context.save();
        context.beginPath();
        context.ellipse(cx, y - 4, rx, ry, 0, 0, 2 * Math.PI);
        context.lineWidth = 3;
        context.strokeStyle = color;
        context.globalAlpha = 0.7;
        context.stroke();

        context.globalAlpha = 1;
        context.lineWidth = 2;
        context.strokeStyle = "#fff";
        context.setLineDash([7, 6]);
        context.lineDashOffset = -performance.now() / 40;
        context.stroke();
        context.restore();
    }


    /**
     * Выбранный юнит: стрелка над головой, у моба еще и имя
     */
    drawSelectionMarker(context, sx, sy){
        // У командира над полосой значок навыка: плашку и стрелку поднимаем
        const top = sy - (this.variant ? 20 : 0),
            isMob = this.level != undefined && !this.name && this.talk !== 1;

        if(isMob) {
            const name = MOB_NAMES[this.data.character_id];
            if(name) this.drawName(context, sx, top, name, null, false);
        }

        // Над плашкой имени (21 px) или над облачком разговора (30 px) стрелка; без плашки - над полосой здоровья
        const gap = this.talk === 1 ? 40 : (this.name || isMob ? 25 : 8),
            bob = Math.sin(performance.now() / 180) * 2,
            tip = top - gap + bob,
            cx = sx + this.width / 2;

        context.save();
        context.beginPath();
        context.moveTo(cx - 7, tip - 10);
        context.lineTo(cx + 7, tip - 10);
        context.lineTo(cx, tip);
        context.closePath();
        context.lineJoin = "round";
        context.lineWidth = 3;
        context.strokeStyle = "rgba(0,0,0,0.8)";
        context.stroke();
        context.fillStyle = this.selectionColor();
        context.fill();
        context.restore();
    }


    /**
     * Командир: значок над головой (навык), «!» перед рывком
     */
    drawVariantBadge(context, sx, sy){
        const variant = VARIANTS[this.variant];
        if(!variant) return;

        const x = sx + this.width / 2,
            y = sy - 12;

        context.save();
        context.font = "bold 15px sans-serif";
        context.textAlign = "center";
        context.textBaseline = "middle";
        context.lineWidth = 3;
        context.strokeStyle = "rgba(0,0,0,0.75)";
        const text = this.alert ? '❗' : (this.enraged ? '💢' : variant.icon);
        context.strokeText(text, x, y);
        context.fillText(text, x, y);
        context.restore();
    }


    drawMobLevel(context, sx, sy, level){
        const radius = 8,
            x = sx + this.width / 2 - 25 - radius - 3,
            y = sy + 2,
            color = levelColor(level);

        context.save();

        context.beginPath();
        context.fillStyle = "rgba(0,0,0,0.7)";
        context.strokeStyle = color;
        context.lineWidth = 1.5;
        context.arc(x, y, radius, 0, 2 * Math.PI);
        context.fill();
        context.stroke();

        context.font = "bold 11px sans-serif";
        context.textAlign = "center";
        context.textBaseline = "middle";
        context.fillStyle = color;
        context.fillText(level, x, y + 0.5);

        context.restore();
    }


    /**
     * Пузырь над головой NPC, с которым можно поговорить
     */
    drawTalkBubble(context, sx, sy){
        const x = sx + this.width / 2,
            y = sy - 22 + Math.sin(Date.now() / 300) * 2,
            w = 26, h = 16;

        context.save();

        context.fillStyle = questsReady ? "#ffb800" : "#fff";
        context.strokeStyle = "rgba(0,0,0,0.6)";
        context.lineWidth = 1.5;

        context.beginPath();
        context.moveTo(x - w / 2 + 5, y - h / 2);
        context.arcTo(x + w / 2, y - h / 2, x + w / 2, y + h / 2, 5);
        context.arcTo(x + w / 2, y + h / 2, x - w / 2, y + h / 2, 5);
        context.lineTo(x + 3, y + h / 2);
        context.lineTo(x - 2, y + h / 2 + 6);
        context.lineTo(x - 3, y + h / 2);
        context.arcTo(x - w / 2, y + h / 2, x - w / 2, y - h / 2, 5);
        context.arcTo(x - w / 2, y - h / 2, x + w / 2, y - h / 2, 5);
        context.closePath();
        context.fill();
        context.stroke();

        context.fillStyle = "#333";
        if (questsReady) {
            context.font = "bold 13px sans-serif";
            context.textAlign = "center";
            context.textBaseline = "middle";
            context.fillText("!", x, y + 1);
        }
        else {
            for (let i = -1; i <= 1; i++) {
                context.beginPath();
                context.arc(x + i * 6, y, 2, 0, 2 * Math.PI);
                context.fill();
            }
        }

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


    /**
     * Умирание: падает и гаснет, потом isGone() - можно убирать
     */
    die(){
        this.destroy();
        this.dying = true;
        this.dyingTime = 0;

        // Персонажу без кадров падения сразу исчезаем
        if(!this.character || !this.character.framesCount('hurt', 'south')){
            this.dyingTime = DEATH_FALL_TIME + DEATH_FADE_TIME;
            return;
        }

        this.state = 'hurt';
        this.direction = 'south';
        this.faza = 0;
        this.currentSpriteNum = 0;
    }


    isGone(){
        return !!this.dying && this.dyingTime >= DEATH_FALL_TIME + DEATH_FADE_TIME;
    }


    destroy(){
        for(let effectID in this.effects){
            this.effects[effectID].kill();
            delete this.effects[effectID];
        }
    }

    //Координаты внутри юнита?
    inBox(camera, x, y){
        if(this.dying) return false;
        let box = this.mouseBox();
        return x>=box.left&&
            x<box.right&&
            y>=box.top&&
            y<this.y+box.bottom;
    }
}