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
import newYear from "./newyear";
import gear from "./gear";
import {MOB_NAMES, COMMANDERS, eliteName, bossName} from "./names";

const TITLE_HEIGHT = 14;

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
    shield: {tint: 'rgba(60, 130, 255, 0.40)', icon: COMMANDERS.shield.icon},
    berserk: {tint: 'rgba(230, 40, 40, 0.40)', icon: COMMANDERS.berserk.icon},
    charge: {tint: 'rgba(255, 150, 20, 0.40)', icon: COMMANDERS.charge.icon},
    volley: {tint: 'rgba(80, 200, 120, 0.40)', icon: COMMANDERS.volley.icon},
    push: {tint: 'rgba(120, 200, 255, 0.35)', icon: COMMANDERS.push.icon},
    vampire: {tint: 'rgba(170, 20, 60, 0.40)', icon: COMMANDERS.vampire.icon},
    holera: {tint: 'rgba(170, 20, 60, 0.40)', icon: COMMANDERS.holera.icon},
    freeze: {tint: 'rgba(90, 200, 255, 0.40)', icon: COMMANDERS.freeze.icon},
    blink: {tint: 'rgba(170, 110, 255, 0.40)', icon: COMMANDERS.blink.icon},
    summon: {tint: 'rgba(120, 90, 160, 0.40)', icon: COMMANDERS.summon.icon},
    buff: {tint: 'rgba(255, 210, 60, 0.35)', icon: COMMANDERS.buff.icon},
    explode: {tint: 'rgba(255, 80, 20, 0.40)', icon: COMMANDERS.explode.icon},
    mines: {tint: 'rgba(120, 120, 120, 0.40)', icon: COMMANDERS.mines.icon},
    leader_rage: {tint: 'rgba(255, 190, 30, 0.40)', icon: COMMANDERS.leader_rage.icon},
    warcry: {tint: 'rgba(255, 190, 30, 0.40)', icon: COMMANDERS.warcry.icon},
    sweep: {tint: 'rgba(255, 100, 20, 0.40)', icon: COMMANDERS.sweep.icon},
    frostbreath: {tint: 'rgba(90, 200, 255, 0.40)', icon: COMMANDERS.frostbreath.icon},
};

// Отдельные листы командиров: у этих мобов вместо подкраски свой персонаж со шлемом, повязкой или оружием
const COMMANDER_SHEETS = {
    skeleton: 'skeleton_commander',
    juk: 'juk_commander',
    gunner: 'gunner_commander',
    pirat: 'pirat_commander',
    ork: 'ork_commander',
    kroko: 'kroko_commander',
};

function unitCharacter(data) {
    const commander = data.variant && COMMANDER_SHEETS[data.character_id];
    return charactersLpc.get(commander || data.character_id) ||
        // затем в обычных
        characters.get(data.character_id) ||
        // если нет - дефолтный
        charactersLpc.get(CHARACTER_DEFAULT);
}


// Элита: крупнее, золотистая
const ELITE_SCALE = 1.3,
    ELITE_TINT = 'rgba(255, 190, 30, 0.30)',
    ELITE_COLOR = '#ffd23f',
    BOSS_SCALE = 1.6,
    BOSS_TINT = 'rgba(255, 80, 30, 0.35)',
    BOSS_COLOR = '#ffb347';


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

// Активные задания через врата: комната -> предел назначения (подсветка врат на карте и подсказка)
let gateQuests = {};

export function setCaveQuests(list) {
    caveQuests = {};
    gateQuests = {};
    (list || []).forEach((quest) => {
        if (quest.kind === 'dungeon' && quest.state === 'active' && quest.room) caveQuests[quest.room] = quest.depth || 1;
        if (quest.kind === 'gate' && quest.state === 'active' && quest.room) gateQuests[quest.room] = true;
    });
}

// 0 - входа в пещеру этой комнаты нет, иначе глубина по заданию
export function caveQuestDepth(room) {
    return caveQuests[room] || 0;
}

// Есть активное задание через врата этого предела
export function gateQuestActive(room) {
    return !!gateQuests[room];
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

        //Берем персонажа (командирам - отдельный лист)
        this.character = unitCharacter(data);

        this.state = data.state || 'default';
        this.direction = data.direction || 'south';

        this.name = data.name;
        this.title = data.title || '';

        this.level = data.level;
        this.variant = data.variant || null;
        this.skill = data.skill || data.variant || null;
        this.alert = !!data.alert;
        this.enraged = !!data.enraged;
        this.elite = !!data.elite;
        this.boss = !!data.boss;
        this.bossName = data.bossName || '';
        this.talk = data.talk;
        this.coins_count = data.coins_count;
        this.levelupValue = data.levelupValue;
        this.levelupCounter = data.levelupCounter;
        this.appearance = data.appearance || null;
        this.companion = data.companion || null;
        this.say = data.say || null;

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

        // Вид героя (надетые вещи) не зависит от плавности движения - применяем сразу, без задержки снимка,
        // иначе портрет в панели героя отстает от надетого в инвентаре
        this.appearance = data.appearance || null;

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
            data.health !== this.health && data.room_id === this.room_id &&
            // Стал элитой - здоровья прибавилось, но это не лечение
            !(data.elite && !this.elite) && !(data.boss && !this.boss)
        ) {
            floaters.add(this, data.health - this.health, 'health');
        }

        this.room_id = data.room_id;
        this.x = data.x;
        this.y = data.y;

        //Берем персонажа (командирам - отдельный лист)
        this.character = unitCharacter(data);

        this.name = data.name;
        this.title = data.title || '';

        if(this.state !== data.state){
            this.faza = 0;
            this.currentSpriteNum = 0;
        }
        this.state = data.state || 'default';
        this.direction = data.direction || 'south';

        this.level = data.level;
        this.variant = data.variant || null;
        this.skill = data.skill || data.variant || null;
        this.alert = !!data.alert;
        this.enraged = !!data.enraged;
        this.elite = !!data.elite;
        this.boss = !!data.boss;
        this.bossName = data.bossName || '';
        this.talk = data.talk;
        this.coins_count = data.coins_count;
        this.levelupValue = data.levelupValue;
        this.levelupCounter = data.levelupCounter;
        this.appearance = (this.data && this.data.appearance) || null;
        this.companion = data.companion || null;
        this.say = data.say || null;

        // Максимум меняется с выбором класса и с уровнем - иначе полоска считается от старого
        this.maxHealth = data.maxHealth;
        this.health = data.health;

        this.updateEffects(data.effects);

    }

    mouseBox(){
        const scale = this.boss ? BOSS_SCALE : this.elite ? ELITE_SCALE : 1,
            extra = scale - 1;

        return {
            left: this.x - this.width * extra / 2,
            top: this.y - this.height * (1 + extra),
            right: this.x + this.width * (1 + extra / 2),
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
            this.drawBody(context, x, y);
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

        const scale = this.boss ? BOSS_SCALE : this.elite ? ELITE_SCALE : 1;
        let chx = x, chy = y - this.character.height * scale;

        this.drawShadow(camera.context, x, y);
        if(this.elite || this.boss) this.drawEliteGlow(camera.context, x, y);

        const selected = selectedId !== null && this.ID === selectedId && !this.isHero;
        if(selected) this.drawSelection(camera.context, x, y);
        else if(hoverId !== null && this.ID === hoverId && !this.isHero) this.drawHover(camera.context, x, y);

        this.drawBody(camera.context, x, y);

        if(this.skill) this.drawVariantBadge(camera.context, chx, chy);

        if(camera.isShowCollision) {
            // this.drawBox(camera, x, y);
            this.drawCollizoinBox(camera, x, y);
        }

        // Имя игрока с уровнем или уровень моба. Титул стоит между именем и полосой здоровья
        const nameY = this.name && this.title ? chy - TITLE_HEIGHT : chy;
        if(this.level != undefined || this.companion) {
            if (this.name) {
                if (this.title) this.drawTitle(camera.context, chx, chy);
                this.drawName(camera.context, chx, nameY, this.name, this.level, this.isHero);
            }
            else if (this.level != undefined) this.drawMobLevel(camera.context, chx, chy, this.level);
        }
        if(this.talk === 1) this.drawTalkBubble(camera.context, chx, chy);
        if(this.say) this.drawSpeechBubble(camera.context, chx, chy);

        if(this.boss) this.drawName(camera.context, chx, chy - 20, this.bossName ? '☠ ' + this.bossName : bossName(this.data.character_id, this.skill), null, false, BOSS_COLOR);
        else if(this.elite) this.drawName(camera.context, chx, chy - 20, eliteName(this.data.character_id, this.skill), null, false, ELITE_COLOR);
        else if(selected) this.drawSelectionMarker(camera.context, chx, nameY);

        // Если есть - рисуем индикатор
        if(this.health!=undefined) {

            let volume,
            maxHealth = this.maxHealth || MAX_HEALTH;

            volume = Math.max(0, Math.min(100, Math.floor(this.health*100/maxHealth)));

            this.drawVolume(camera.context, chx, chy, volume);
        }
    }


    // Фигура, стоящая в точке (x, y); элита и босс крупнее, место на земле то же
    drawBody(context, x, y){
        const scale = this.boss ? BOSS_SCALE : this.elite ? ELITE_SCALE : 1;

        if(scale === 1) {
            this.drawCharacter(context, x, y - this.character.height);
            return;
        }

        context.save();
        // Начало - в левом верхнем углу фигуры: кадры выше нуля движок отбрасывает
        context.translate(x - this.width * (scale - 1) / 2, y - this.character.height * scale);
        context.scale(scale, scale);
        this.drawCharacter(context, 0, 0);
        context.restore();
    }


    drawEliteGlow(context, x, y){
        const radius = this.width * 1.25 + Math.sin(performance.now() / 350) * 4,
            cx = x + this.width / 2,
            cy = y - 4;

        context.save();
        context.translate(cx, cy);
        context.scale(1, 0.5);
        const glow = context.createRadialGradient(0, 0, radius * 0.2, 0, 0, radius);
        glow.addColorStop(0, this.boss ? 'rgba(255, 90, 30, 0.9)' : 'rgba(255, 170, 0, 0.85)');
        glow.addColorStop(1, 'rgba(255, 150, 0, 0)');
        context.fillStyle = glow;
        context.beginPath();
        context.arc(0, 0, radius, 0, 2 * Math.PI);
        context.fill();
        context.restore();
    }


    drawCharacter(context, sx, sy, view){
        let x = sx + (this.width - this.character.width)/2,
            y = sy;

        const state = view && view.state || this.state,
            direction = view && view.direction || this.direction,
            frame = view && view.frame != null ? view.frame : this.currentSpriteNum;

        // Герой в экипировке: базовый лист класса и отдельные слои видимых вещей
        if (this.appearance && gear.isHeroCharacter(this.data && this.data.character_id)) {
            gear.draw(context, {
                characterId: this.data.character_id,
                appearance: this.appearance,
                base: this.character,
                x, y,
                width: this.character.width,
                height: this.character.height,
                state,
                direction,
                frame,
            });
            return;
        }

        const variant = this.variant && VARIANTS[this.variant],
            ownSheet = this.variant && COMMANDER_SHEETS[this.data && this.data.character_id],
            tint = this.boss ? BOSS_TINT : this.elite ? ELITE_TINT : (variant && !ownSheet ? variant.tint : null),
            character = tint && this.character.tinted ? this.character.tinted(tint) : newYear.dressed(this.data && this.data.character_id, this.character);

        character.draw(context, x, y, state, direction, frame, this.width, this.height);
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
     * @param color - цвет имени, обычно белый
     */
    drawName(context, sx, sy, name, level, isHero, color){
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
        context.fillStyle = color || "#fff";
        context.strokeText(name, left + levelWidth + levelGap, baseline);
        context.fillText(name, left + levelWidth + levelGap, baseline);

        context.restore();
    }


    drawTitle(context, sx, sy){
        context.save();
        context.font = "bold 11px sans-serif";
        context.textAlign = "center";
        context.lineJoin = "round";
        context.lineWidth = 3;
        context.strokeStyle = "rgba(0,0,0,0.85)";
        context.fillStyle = "#ffd76a";
        context.strokeText(this.title, sx + this.width / 2, sy - 5);
        context.fillText(this.title, sx + this.width / 2, sy - 5);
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
     * Выбранный юнит: вращающийся пунктир на цветном кольце под ногами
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
            cy = y - 4,
            pulse = Math.sin(performance.now() / 220),
            rx = this.width * 0.75 + 9 + pulse * 1.5,
            ry = rx * 0.45,
            turn = performance.now() / 900;
        const ring = (from, to) => {
            context.beginPath();
            context.ellipse(cx, cy, rx, ry, 0, from, to);
            context.stroke();
        };

        context.save();

        // Заливка под ногами
        context.beginPath();
        context.ellipse(cx, cy, rx, ry, 0, 0, 2 * Math.PI);
        context.globalAlpha = 0.22 + pulse * 0.06;
        context.fillStyle = color;
        context.fill();

        // Темная кайма - кольцо видно и на светлом песке
        context.globalAlpha = 1;
        context.lineWidth = 7;
        context.strokeStyle = "rgba(0,0,0,0.55)";
        ring(0, 2 * Math.PI);

        context.lineWidth = 4;
        context.strokeStyle = color;
        context.shadowColor = color;
        context.shadowBlur = 12;
        ring(0, 2 * Math.PI);

        // Четыре белые дуги бегут по кругу
        context.shadowBlur = 0;
        context.lineWidth = 2;
        context.lineCap = "round";
        context.strokeStyle = "#fff";
        for (let i = 0; i < 4; i++) {
            const start = turn + i * Math.PI / 2;
            ring(start, start + 0.55);
        }
        context.restore();
    }


    /**
     * Выбранный моб: имя над головой
     */
    drawSelectionMarker(context, sx, sy){
        // У моба с навыком над полосой значок: плашку поднимаем
        const top = sy - (this.skill ? 20 : 0),
            isMob = this.level != undefined && !this.name && this.talk !== 1;

        const mobName = isMob ? MOB_NAMES[this.data.character_id] : null;
        if(mobName) this.drawName(context, sx, top, mobName, null, false);
    }


    /**
     * Моб с навыком (командир или ранг): значок над головой, «!» перед замахом/рывком
     */
    drawVariantBadge(context, sx, sy){
        const skill = COMMANDERS[this.skill];
        if(!skill) return;

        const x = sx + this.width / 2,
            y = sy - 12;

        context.save();
        context.font = "bold 15px sans-serif";
        context.textAlign = "center";
        context.textBaseline = "middle";
        context.lineWidth = 3;
        context.strokeStyle = "rgba(0,0,0,0.75)";
        const text = this.alert ? '❗' : (this.enraged ? '💢' : skill.icon);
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


    /**
     * Реплика спутника в облачке над головой
     */
    drawSpeechBubble(context, sx, sy){
        const text = this.say;
        if (!text) return;

        const maxWidth = 190,
            padX = 9,
            padY = 5,
            lineHeight = 15,
            font = 'bold 12px sans-serif',
            words = String(text).split(/\s+/),
            lines = [];

        context.save();
        context.font = font;

        let line = '';
        words.forEach((word) => {
            const next = line ? line + ' ' + word : word;
            if (line && context.measureText(next).width > maxWidth) {
                lines.push(line);
                line = word;
            }
            else line = next;
        });
        if (line) lines.push(line);
        if (!lines.length) {
            context.restore();
            return;
        }

        const width = Math.min(maxWidth, Math.max(...lines.map((it) => context.measureText(it).width))) + padX * 2,
            height = lines.length * lineHeight + padY * 2,
            x = sx + this.width / 2,
            bottom = sy - 26,
            left = x - width / 2,
            top = bottom - height;

        context.fillStyle = 'rgba(255,255,255,0.95)';
        context.strokeStyle = 'rgba(0,0,0,0.65)';
        context.lineWidth = 1.5;
        context.lineJoin = 'round';

        context.beginPath();
        if (context.roundRect) context.roundRect(left, top, width, height, 7);
        else {
            const r = 7;
            context.moveTo(left + r, top);
            context.arcTo(left + width, top, left + width, top + height, r);
            context.arcTo(left + width, top + height, left, top + height, r);
            context.arcTo(left, top + height, left, top, r);
            context.arcTo(left, top, left + width, top, r);
            context.closePath();
        }
        context.fill();
        context.stroke();

        // Хвостик облачка к голове
        context.beginPath();
        context.moveTo(x - 5, bottom - 0.5);
        context.lineTo(x, bottom + 6);
        context.lineTo(x + 5, bottom - 0.5);
        context.closePath();
        context.fill();
        context.stroke();
        context.fillStyle = 'rgba(255,255,255,0.95)';
        context.fillRect(x - 4, bottom - 2, 8, 2);

        context.fillStyle = '#222';
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        lines.forEach((it, i) => {
            context.fillText(it, x, top + padY + lineHeight * i + lineHeight / 2);
        });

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


    // Ушел, а не погиб: стоит и тает, без падения
    vanish(){
        this.destroy();
        this.dying = true;
        this.dyingTime = DEATH_FALL_TIME;
        this.state = 'default';
        this.faza = 0;
        this.currentSpriteNum = 0;
        this.animateSpeed = 0;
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