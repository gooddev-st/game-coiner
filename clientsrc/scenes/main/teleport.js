import characters from "../../characters";
import {getHeroLevel, caveQuestDepth} from "./unit";
import {isOpened, sealCount, sealIcons, sealsComplete, sealMask} from "./circles";
import gateArt from "./gate_art.js";
import {roomName} from "./ui/roomname";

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
    // Каменный круг у костра (этап 13)
    'circle': '120, 200, 255',
};

// Вход в пещеру, победный выход из нее и выход обратно наружу (за зельями)
export const CAVE_KINDS = ['cave', 'cave-exit', 'cave-back'];

// Кристальные врата (этап 22): 5 вариантов 128x184, анимация и запор - процедурные (gate_art.js)
const GATE_W = 128,
    GATE_H = 184;

// Спрайты пещер (этап 11д): вход 168x124 (полуширина 84, как стены rooms/room.js caveRockWalls),
// проёмы внутри пещеры 144x116
const CAVE_W = 168,
    CAVE_H = 124,
    HOLE_W = 144,
    HOLE_H = 116;

// Герой (для подсказки у входа в пещеру); задает index.js каждый кадр
let heroUnit = null;

export function setHeroPoint(unit) {
    heroUnit = unit || null;
}

// Ближе этого к входу в пещеру - вместо короткой подписи подробная подсказка
const HINT_DISTANCE = 140;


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
        // Глубина пещеры у входа (kind 'cave'), от сервера
        this.depth = null;
        // Имя босса особого подземелья (Лабиринт, Путаница), от сервера
        this.bossName = null;

        this.animateSpeed = 14;
        this.faza = 0;
        this.currentSpriteNum = 0;

        this.target = {
            room_id: target.room_id,
            x: target.x,
            y: target.y,
            min_level: target.min_level || 1,
            seals: target.seals || 0,
        }
    }

    // Границы нарисованного объекта в координатах мира (с запасом на свечение, камни и подписи)
    drawBounds(){
        const cx = this.x + this.width / 2;

        if (this.kind === 'gate') {
            return {
                left: cx - GATE_W / 2 - 55,
                right: cx + GATE_W / 2 + 55,
                top: this.y - GATE_H - 40,
                bottom: this.y + 60,
            };
        }

        if (this.kind === 'cave') {
            return {
                left: cx - CAVE_W / 2 - 55,
                right: cx + CAVE_W / 2 + 55,
                top: this.y + 4 - CAVE_H - 60,
                bottom: this.y + 70,
            };
        }

        if (this.kind === 'cave-back' || this.kind === 'cave-exit') {
            const base = this.y + 4;
            return {
                left: cx - HOLE_W / 2 - 30,
                right: cx + HOLE_W / 2 + 30,
                top: base - HOLE_H - 70,
                bottom: base + 30,
            };
        }

        if (this.kind === 'circle') {
            return {
                left: cx - this.width / 2 - 20,
                right: cx + this.width / 2 + 20,
                top: this.y - this.height - 40,
                bottom: this.y + 20,
            };
        }

        const characterWidth = this.character ? this.character.width : 40,
            characterHeight = this.character ? this.character.height : 80;

        return {
            left: cx - characterWidth / 2 - 60,
            right: cx + characterWidth / 2 + 60,
            top: this.y - characterHeight - 20,
            bottom: this.y + 20,
        };
    }

    set(info){
        if (info.type) this.kind = info.type;
        if (info.depth) this.depth = info.depth;
        if (info.bossName !== undefined) this.bossName = info.bossName || null;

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
            seals: info.target.seals || 0,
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

        // Не рисуем вне камеры, но проверяем именно границы нарисованного объекта:
        // врата и вход в пещеру выше/шире своего спрайта, иначе они пропадают до края экрана
        const bounds = this.drawBounds();
        if (
            bounds.right < camera.x ||
            bounds.left > camera.x + camera.width ||
            bounds.bottom < camera.y ||
            bounds.top > camera.y + camera.height
        ) {
            return true;
        }

        // Каменный круг: свой вид вместо телепорта
        if (this.kind === 'circle') {
            this.drawCircle(camera, x, y);
            return true;
        }

        // Вход в пещеру: своя картинка вместо телепорта
        if (this.kind === 'cave') {
            this.drawCave(camera, x, y);
            return true;
        }

        // Выходы из пещеры: проёмы в стене вместо светящихся телепортов
        if (this.kind === 'cave-back' || this.kind === 'cave-exit') {
            this.drawCaveHole(camera, x, y);
            if (camera.isShowCollision) this.drawBox(camera, x, y);
            return true;
        }

        // Мерцающие врата: отдельный лист, огоньки печатей и замок при блокировке
        if (this.kind === 'gate') {
            this.drawGate(camera, x, y);
            this.drawSpot(camera, x, y);
            return true;
        }

        this.drawCharacter(camera, x, y);

        this.drawSpot(camera, x, y);


        if(camera.isShowCollision) {
            // Рисуем пятно коллизий
            this.drawBox(camera, x, y);
        }
    }

    // Табличка на столбе над выходом: «Наружу: …» или «Выход: …»
    drawExitSign(camera, x, y){
        const ctx = camera.context,
            cx = x + this.width / 2,
            text = (this.kind === 'cave-back' ? 'Наружу: ' : 'Выход: ') + roomName(this.target.room_id),
            boardH = 20,
            top = y + 4 - HOLE_H - 22;

        ctx.save();
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        const boardW = Math.max(54, ctx.measureText(text).width + 18),
            left = cx - boardW / 2;

        // Столб
        ctx.fillStyle = '#4a3016';
        ctx.strokeStyle = '#241509';
        ctx.lineWidth = 1.5;
        ctx.fillRect(cx - 3, top + boardH, 6, 34);
        ctx.strokeRect(cx - 3, top + boardH, 6, 34);

        // Доска
        ctx.fillStyle = '#6b4520';
        ctx.strokeStyle = '#241509';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.rect(left, top, boardW, boardH);
        ctx.fill();
        ctx.stroke();

        // Текст на доске
        ctx.fillStyle = '#ffe9b5';
        ctx.fillText(text, cx, top + boardH / 2 + 1);
        ctx.restore();
    }

    // Кристальные врата: 5 вариантов с процедурной анимацией/запором, цвет цели, три печати над аркой
    drawGate(camera, x, y){
        const ctx = camera.context,
            open = sealsComplete(this.room_id) && getHeroLevel() >= this.target.min_level,
            left = x + this.width / 2 - GATE_W / 2,
            top = y - GATE_H,
            cx = left + GATE_W / 2,
            color = ROOM_COLORS[this.target.room_id] || '210, 235, 255',
            pulse = 0.5 + 0.5 * Math.sin(performance.now() / 330);

        ctx.save();

        const glow = ctx.createRadialGradient(cx, y - 70, 8, cx, y - 70, open ? 115 : 80);
        glow.addColorStop(0, 'rgba(' + color + ',' + (open ? 0.28 + 0.12 * pulse : 0.10) + ')');
        glow.addColorStop(1, 'rgba(' + color + ',0)');
        ctx.fillStyle = glow;
        ctx.fillRect(left - 50, top - 30, GATE_W + 100, GATE_H + 50);

        gateArt.drawGate(ctx, this.room_id, open, left, top, performance.now() / 1000, sealMask(this.room_id));

        ctx.restore();
    }

    // Каменный круг: плита с рунами и стоячие камни по эллипсу, руны пульсируют
    drawCircle(camera, x, y){
        const context = camera.context,
            cx = x + this.width / 2,
            cy = y - this.height / 2,
            rx = this.width / 2 - 6,
            ry = this.height / 2 - 6,
            // Не открытый героем круг: руны тусклые и не пульсируют
            opened = isOpened(this.room_id),
            pulse = opened ? 0.5 + 0.5 * Math.sin(Date.now() / 600) : 0;

        context.save();

        // Плита
        context.beginPath();
        context.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        context.fillStyle = '#4a4a54';
        context.fill();
        context.lineWidth = 2;
        context.strokeStyle = '#2c2c34';
        context.stroke();

        // Руны: внутренний пульсирующий круг и лучи
        context.beginPath();
        context.ellipse(cx, cy, rx * 0.6, ry * 0.6, 0, 0, Math.PI * 2);
        context.strokeStyle = opened ? 'rgba(120, 200, 255, ' + (0.45 + 0.4 * pulse) + ')' : 'rgba(150, 150, 160, 0.3)';
        context.lineWidth = 2;
        context.stroke();
        for (let i = 0; i < 6; i++) {
            const a = i * Math.PI / 3 + 0.3;
            context.beginPath();
            context.moveTo(cx + Math.cos(a) * rx * 0.25, cy + Math.sin(a) * ry * 0.25);
            context.lineTo(cx + Math.cos(a) * rx * 0.55, cy + Math.sin(a) * ry * 0.55);
            context.stroke();
        }

        // Камни: дальние выше и темнее, ближние ниже и светлее (рисуем сверху вниз)
        const stones = [];
        for (let i = 0; i < 9; i++) {
            const a = i * Math.PI * 2 / 9 - Math.PI / 2;
            stones.push({x: cx + Math.cos(a) * (rx + 2), y: cy + Math.sin(a) * (ry + 2)});
        }
        stones.sort((a, b) => a.y - b.y).forEach((stone) => {
            context.fillStyle = stone.y > cy ? '#9a9aa6' : '#7a7a86';
            context.fillRect(stone.x - 4, stone.y - 13, 8, 15);
            context.fillStyle = '#b8b8c4';
            context.fillRect(stone.x - 4, stone.y - 13, 8, 3);
        });

        context.font = 'bold 11px sans-serif';
        context.textAlign = 'center';
        context.textBaseline = 'bottom';
        context.lineWidth = 3;
        context.strokeStyle = 'rgba(0, 0, 0, 0.7)';
        const title = opened ? 'Каменный круг' : 'Круг спит — встань на него';
        context.strokeText(title, cx, cy - ry - 16);
        context.fillStyle = opened ? 'rgb(160, 215, 255)' : 'rgb(190, 190, 200)';
        context.fillText(title, cx, cy - ry - 16);

        context.restore();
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
        if (this.kind === 'circle') return {x: this.x + this.width / 2, y: this.y - this.height / 2};
        if (this.kind === 'cave') return {x: this.x + this.width / 2, y: this.y - 20};
        if (this.kind === 'cave-back' || this.kind === 'cave-exit') return {x: this.x + this.width / 2, y: this.y + 4 - HOLE_H / 2};
        if (this.kind === 'gate') return {x: this.x + this.width / 2, y: this.y - 72};

        return {
            x: this.x - (this.character.width - this.width) / 2 + this.width / 2 + 10,
            y: this.y - 31,
        };
    }

    // Ключ цвета и названия: вход и выход пещеры - свои, остальные по комнате цели
    get roomKey(){
        return CAVE_KINDS.includes(this.kind) || this.kind === 'circle' ? this.kind : this.target.room_id;
    }

    // Вход в пещеру открыт: у героя есть активное задание «Пройди пещеру» этой комнаты
    caveOpen(){
        return caveQuestDepth(this.room_id) > 0;
    }

    glowColor(){
        // Закрытый вход не светится
        if (this.kind === 'cave' && !this.caveOpen()) return null;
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

        // У врат плашка замка рисуется отдельно, поверх деревьев и юнитов (drawOverlay)
        if (this.kind !== 'gate') this.drawLockHint(camera, x, y);
    }

    // Врата и вход в пещеру стоят на земле: рисуются по глубине вместе с юнитами
    // Сам рисунок без свечения и запаса - для просвечивания (seethrough.js)
    bounds(){
        if (!this.standing()) return null;

        const cx = this.x + this.width / 2,
            half = this.kind === 'gate' ? GATE_W / 2 : this.width / 2 + 30,
            height = this.kind === 'gate' ? GATE_H : this.height + 45;

        return {left: cx - half, right: cx + half, top: this.y - height, bottom: this.y};
    }

    standing(){
        return this.kind === 'gate' || this.kind === 'cave';
    }

    // Нижний край арки: кто ниже него, тот перед ней
    baseY(){
        return this.y - this.height;
    }

    drawOverlay(camera){
        if (this.kind !== 'gate' || !this.character) return;

        this.drawLockHint(camera, this.x - camera.x - (this.character.width - this.width) / 2, this.y - camera.y);
    }

    drawLockHint(camera, x, y){
        const cx = x + this.width/2 + 10;

        if (getHeroLevel() < this.target.min_level) {
            this.drawLock(camera, cx, y - 31, '🔒' + this.target.min_level, '#ff6a6a',
                ['Проход закрыт', 'Нужен ' + this.target.min_level + ' уровень']);
        }
        // Уровня хватает, но не собраны все три печати предела
        else if (this.target.seals > 0 && !sealsComplete(this.room_id)) {
            this.drawLock(camera, cx, y - 31, '🔒' + sealCount(this.room_id) + '/3', '#ffc83a',
                ['Проход закрыт', 'Печати: ' + sealIcons(this.room_id), 'Нужны все три печати предела']);
        }
    }

    // Замок с уровнем входа над пятном: герою туда рано
    // Издалека - маленький значок, вблизи (и пока герой рядом) - плашка с причиной в две строки
    drawLock(camera, x, y, text, color, lines){
        const context = camera.context,
            near = heroUnit && Math.hypot(
                heroUnit.x + heroUnit.width / 2 - camera.x - (x - 10),
                heroUnit.y + heroUnit.height / 2 - camera.y - y
            ) < HINT_DISTANCE;

        if (near) {
            const big = document.documentElement.classList.contains('touch'),
                size = big ? 14 : 12,
                line = size + 4;

            context.save();
            context.font = 'bold ' + size + 'px sans-serif';
            context.textAlign = 'center';
            context.textBaseline = 'middle';

            const width = Math.max(...lines.map((it) => context.measureText(it).width)) + 18,
                height = lines.length * line + 8,
                top = y - 22 - height;

            context.fillStyle = 'rgba(12,8,20,0.88)';
            context.strokeStyle = color;
            context.lineWidth = 2;
            context.beginPath();
            context.rect(x - width / 2, top, width, height);
            context.fill();
            context.stroke();

            lines.forEach((it, i) => {
                context.fillStyle = i === 0 ? color : '#fff';
                context.fillText(it, x, top + 4 + line * (i + 0.5));
            });
            context.restore();
            return;
        }

        context.save();
        context.font = "bold 12px sans-serif";
        context.textAlign = "center";
        context.textBaseline = "bottom";
        context.lineWidth = 3;
        context.strokeStyle = "rgba(0, 0, 0, 0.7)";
        context.strokeText(text, x, y - 6);
        context.fillStyle = color;
        context.fillText(text, x, y - 6);
        context.restore();
    }

    // Спрайт входа в пещеру: кадры closed/open/pulse (clientsrc/sprites.js), туман и затемнение - кодом поверх
    drawCave(camera, x, y){
        const ctx = camera.context,
            open = this.caveOpen(),
            time = performance.now() / 1000,
            cx = x + this.width / 2,
            base = y + 4,
            state = open ? 'pulse' : 'closed',
            art = characters.get('cave_arch'),
            frames = art.sprite.states[state].length,
            frame = Math.floor(time * 6) % frames;

        ctx.save();

        // Затемнение земли вокруг
        const aura = ctx.createRadialGradient(cx, base - 20, 6, cx, base - 20, 130);
        aura.addColorStop(0, open ? 'rgba(20,8,36,0.6)' : 'rgba(8,6,10,0.55)');
        aura.addColorStop(1, 'rgba(8,6,10,0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.ellipse(cx, base - 20, 130, 85, 0, 0, Math.PI * 2);
        ctx.fill();

        // Тень у основания
        ctx.fillStyle = 'rgba(0,0,0,0.4)';
        ctx.beginPath();
        ctx.ellipse(cx, base + 1, CAVE_W / 2 + 8, 8, 0, 0, Math.PI * 2);
        ctx.fill();

        // Груда камней, арка, решётка или мерцание - спрайт
        art.draw(ctx, cx - CAVE_W / 2, base - CAVE_H, state, null, frame, CAVE_W, CAVE_H);

        // Холодный туман поднимается из провала
        const wisps = open ? 5 : 3;
        for (let i = 0; i < wisps; i++) {
            const phase = (time * 0.3 + i / wisps) % 1,
                wx = cx + Math.sin(time * 0.9 + i * 2.1) * 16,
                wy = base - 4 - phase * 46,
                r = 9 + phase * 12;
            ctx.fillStyle = 'rgba(185,195,220,' + ((1 - phase) * (open ? 0.3 : 0.18)) + ')';
            ctx.beginPath();
            ctx.ellipse(wx, wy, r * 1.3, r * 0.8, 0, 0, Math.PI * 2);
            ctx.fill();
        }

        ctx.restore();

        this.drawCaveLabel(camera, cx, base - 128, open);
    }

    // Проём в стене пещеры: выход наружу и победный выход (спрайт cave_hole), подпись сверху
    drawCaveHole(camera, x, y){
        const ctx = camera.context,
            back = this.kind === 'cave-back',
            state = back ? 'back' : 'exit',
            art = characters.get('cave_hole'),
            frames = art.sprite.states[state].length,
            frame = Math.floor(performance.now() / 160) % frames,
            cx = x + this.width / 2,
            base = y + 4;

        ctx.save();

        // Лёгкое затемнение вокруг проёма, как у входа снаружи
        const aura = ctx.createRadialGradient(cx, base - 30, 6, cx, base - 30, 100);
        aura.addColorStop(0, 'rgba(8,6,10,0.45)');
        aura.addColorStop(1, 'rgba(8,6,10,0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.ellipse(cx, base - 30, 100, 70, 0, 0, Math.PI * 2);
        ctx.fill();

        art.draw(ctx, cx - HOLE_W / 2, base - HOLE_H, state, null, frame, HOLE_W, HOLE_H);
        ctx.restore();

        this.drawExitSign(camera, x, y);
    }

    // Подпись над входом, а вблизи - подробная подсказка
    drawCaveLabel(camera, cx, topY, open){
        const ctx = camera.context,
            near = heroUnit && Math.hypot(
                heroUnit.x + heroUnit.width / 2 - camera.x - cx,
                heroUnit.y + heroUnit.height / 2 - camera.y - (topY + 98)
            ) < HINT_DISTANCE,
            depth = open ? caveQuestDepth(this.room_id) : (this.depth || 1);

        const boss = this.bossName;
        let lines;
        if (near) {
            if (open) lines = boss ?
                ['Подземелье · глубина ' + depth, 'Босс: ' + boss, 'Награда за задание ×' + (1 + depth) + '. Встань на вход'] :
                ['Вход в пещеру · глубина ' + depth, 'Награда за задание ×' + (1 + depth) + '. Встань на вход'];
            else lines = boss ?
                ['Вход в подземелье закрыт', 'Нужно задание «Пройди пещеру» —', 'у Профессора или Доктора'] :
                ['Вход закрыт', 'Нужно задание «Пройди пещеру» —', 'у Профессора или Доктора'];
        }
        else {
            lines = boss ?
                [open ? '👹 Подземелье · глубина ' + depth : '👹 Подземелье · закрыто'] :
                [open ? '🕳️ Пещера · глубина ' + depth : '🕳️ Пещера · закрыта'];
        }

        ctx.save();
        ctx.font = (near ? 'bold 12px' : '11px') + ' sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';

        const width = Math.max(...lines.map((line) => ctx.measureText(line).width)) + 14,
            height = lines.length * 15 + 6,
            boxY = topY - height;

        if (near) {
            ctx.fillStyle = 'rgba(12,8,20,0.82)';
            ctx.strokeStyle = open ? '#ffb800' : '#777';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.rect(cx - width / 2, boxY, width, height);
            ctx.fill();
            ctx.stroke();
        }

        lines.forEach((line, i) => {
            const ty = boxY + 4 + (i + 1) * 15 - 2;
            if (!near) {
                ctx.lineWidth = 3;
                ctx.strokeStyle = 'rgba(0,0,0,0.75)';
                ctx.strokeText(line, cx, ty);
            }
            ctx.fillStyle = i === 0 ? (open ? '#ffd54a' : '#bbb') : '#e8dfc8';
            ctx.fillText(line, cx, ty);
        });
        ctx.restore();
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

// Контур арки: опоры от основания base до центра дуг arcY и полукруг сверху
function archPath(ctx, left, right, base, arcY, radius) {
    const cx = (left + right) / 2;

    ctx.beginPath();
    ctx.moveTo(left, base);
    ctx.lineTo(left, arcY);
    ctx.arc(cx, arcY, radius, Math.PI, 0);
    ctx.lineTo(right, base);
    ctx.closePath();
}
