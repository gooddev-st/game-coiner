/**
 * Контроллер - клавиши и мышь. Касания - в touch.js
 */


// подключим события
import events from '../../events.js'
import ui from './ui/ui'
import {isUiTarget} from './touch.js'
import followTarget from './follow_target.js'
import units from './units.js'


const keys = {
    LEFT: 37, //Left
    UP: 38, //Up
    RIGHT: 39, //Right
    DOWN: 40, //Down

    A: 65, //A
    W: 87, //W
    D: 68, //D
    S: 83, // S

    N1: 49,
    N2: 50,
    N3: 51,
    N4: 52,
    N5: 53,
    N6: 54,
    N7: 55,
    N8: 56,
    N9: 57,
    N0: 48,

    CTRL: 17,

    SPACE: 32, //Огонь!

    STATISTIC: 84 // "T": на "I" - вещи

};

let clickPad = null;

// Точка экрана в координатах мира с учетом отдаления камеры
const worldX = (x) => x / (clickPad.zoom || 1) + clickPad.x;
const worldY = (y) => y / (clickPad.zoom || 1) + clickPad.y;

// Клавиши в полях ввода (чат) героем не управляют
const isTyping = (e) => e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA');

//Для генерации событий движения в направлении от hero к позиции мыши  (при нажатой левой клавише)
let interval = null,
    lastMousePos = {},
    leftMouseDown = false;


export default {start, stop, setClickPad}


/**
 * Запустим контроллер
 */
function start() {

    // Если окно потеряло фокус
    window.addEventListener("blur", onWindowBlur, false);

    // Нажата клавиша
    document.addEventListener("keydown", onKeydown, false);

    // Отжата клавиша
    document.addEventListener("keyup", onKeyup, false);

    window.addEventListener("click", onClick, false);
    window.addEventListener("mousedown", onMouseDown, false);
    window.addEventListener("mouseup", onMouseUp, false);
    window.addEventListener("mousemove", onMouseMove, false);
    window.addEventListener("contextmenu", e=>e.preventDefault(), false);

}


/**
 * Остановим контроллер
 */
function stop() {

    window.removeEventListener("blur", onWindowBlur, false);
    document.removeEventListener("keydown", onKeydown, false);
    document.removeEventListener("keyup", onKeyup, false);

    window.removeEventListener("click", onClick, false);
    window.removeEventListener("mousedown", onMouseDown, false);
    window.removeEventListener("mouseup", onMouseUp, false);
    window.removeEventListener("mousemove", onMouseMove, false);
}


function setClickPad(_clickPad) {
    clickPad = _clickPad;
}

/**
 * При нажатии клавиши
 * @param e
 */
function onKeydown(e) {
    // Автоповтор зажатой клавиши: серверу хватает первого нажатия
    if (isTyping(e) || e.repeat) return;

    switch (e.keyCode) {

        case keys.LEFT:
        case keys.A:
            events.add('keydown', 'left');
            break;
        case keys.UP:
        case keys.W:
            events.add('keydown', 'up');
            break;
        case keys.RIGHT:
        case keys.D:
            events.add('keydown', 'right');
            break;
        case keys.DOWN:
        case keys.S:
            events.add('keydown', 'down');
            break;
        case keys.SPACE:
            events.add('keydown', 'fire');
            break;
        case keys.CTRL:
            events.add('keydown', 'ctrl');
            break;
        /*case keys.N1:
            events.add('skill-change', 'skill1');
            break;
        case keys.N2:
            events.add('skill-change', 'skill2');
            break;
        case keys.N3:
            events.add('skill-change', 'skill3');
            break;
        case keys.N4:
            events.add('skill-change', 'skill4');
            break;
        case keys.N5:
            events.add('skill-change', 'skill5');
            break;
        case keys.N6:
            events.add('skill-change', 'skill6');
            break;
        case keys.N7:
            events.add('skill-change', 'skill7');
            break;
        case keys.N8:
            events.add('skill-change', 'skill8');
            break;
        case keys.N9:
            events.add('skill-change', 'skill9');
            break;
        case keys.N0:
            events.add('skill-change', 'skill10');
            break;*/
    }
}


/**
 * При отжатии клавиши
 * @param e
 */
function onKeyup(e) {
    if (isTyping(e)) return;

    switch (e.keyCode) {
        case keys.LEFT:
        case keys.A:
            events.add('keyup', 'left');
            break;
        case keys.UP:
        case keys.W:
            events.add('keyup', 'up');
            break;
        case keys.RIGHT:
        case keys.D:
            events.add('keyup', 'right');
            break;
        case keys.DOWN:
        case keys.S:
            events.add('keyup', 'down');
            break;
        case keys.SPACE:
            events.add('keyup', 'fire');
            break;
        case keys.CTRL:
            events.add('keyup', 'ctrl');
            break;
        case keys.STATISTIC:
            events.add('keyup', 'statistic');
            break;
        case keys.N1:
            events.add('keyup', 'skill1');
            break;
        case keys.N2:
            events.add('keyup', 'skill2');
            break;
        case keys.N3:
            events.add('keyup', 'skill3');
            break;
        case keys.N4:
            events.add('keyup', 'skill4');
            break;
        case keys.N5:
            events.add('keyup', 'skill5');
            break;
        case keys.N6:
            events.add('keyup', 'skill6');
            break;
        case keys.N7:
            events.add('keyup', 'skill7');
            break;
        case keys.N8:
            events.add('keyup', 'skill8');
            break;
        case keys.N9:
            events.add('keyup', 'skill9');
            break;
        case keys.N0:
            events.add('keyup', 'skill10');
            break;
    }
}


/**
 * При клике
 * @param e
 */
function onClick(e) {
    // Клик по панелям и кнопкам - не по карте
    if (isUiTarget(e.target)) return;


    // Если есть по чем кликать отправим событие
    if(clickPad) {
        let x = worldX(e.clientX),
            y = worldY(e.clientY);

        // Клик по квестодателю или его облачку: разговор (издалека - сначала подойти)
        const talker = findTalker(x, y);
        if (talker) {
            if (!ui.dialog.talkTo(talker.ID)) walkToTalker(talker);
            return;
        }
        ui.dialog.cancelTalkTo();

        events.add('target', {x: x, y: y});
        events.add('click', {x: x, y: y});

    }
}

let walkTimer = null;

// Идем к NPC, как при зажатой мыши, пока не откроется разговор (ui.dialog.isWalking) или не выйдет время
function walkToTalker(unit) {
    stopWalkToTalker();
    events.add('mouse-down-left', {x: unit.x, y: unit.y});

    const step = () => {
        if (!ui.dialog.isWalking() || !clickPad) return stopWalkToTalker();
        followTarget.send({x: unit.x + unit.width / 2, y: unit.y + unit.height / 2});
    };

    step();
    walkTimer = setInterval(step, 250);
}


function stopWalkToTalker() {
    if (walkTimer === null) return;
    clearInterval(walkTimer);
    walkTimer = null;
    events.add('mouse-up-left', {x: 0, y: 0});
}


// NPC, с которым можно говорить, под точкой: спрайт целиком, облачко над ним и запас по краям
function findTalker(x, y) {
    const pad = 14;
    return units.toArray().find((unit) => {
        if (unit.talk !== 1 || unit.isHero || !unit.character) return false;

        const half = Math.max(unit.width, unit.character.width) / 2 + pad,
            cx = unit.x + unit.width / 2;

        return Math.abs(x - cx) <= half && y >= unit.y - unit.character.height - 40 && y <= unit.y + unit.height + pad;
    });
}


//Мышь нажали
function onMouseDown(e) {
    // Клик по панелям и кнопкам - не по карте
    if (isUiTarget(e.target)) return;


    // Если есть по чем кликать отправим событие
    if(clickPad) {
        //targetTouches
        let x = worldX(e.clientX),
            y = worldY(e.clientY);

        lastMousePos.x = e.clientX;
        lastMousePos.y = e.clientY;

        //Если касание и оно одно
        if(e.changedTouches && e.changedTouches.length>=1){
            x = worldX(e.changedTouches[0].pageX);
            y = worldY(e.changedTouches[0].pageY);

            lastMousePos.x = e.changedTouches[0].pageX;
            lastMousePos.y = e.changedTouches[0].pageY;

            startMoveOnMouse();

            events.add('mouse-down-left', {x: x, y: y});
        }

        else if(e.button === 0 || e.button===1) {
            events.add('mouse-down-left', {x: x, y: y});
            leftMouseDown = true;

            startMoveOnMouse();
        }
        else if(e.button === 2){
            events.add('mouse-down-right', {x: x, y: y});
            e.preventDefault();
        }
    }
}

//Мышь отпустили
function onMouseUp(e) {

    stopMoveOnMouse();

    // Если есть по чем кликать отправим событие
    if(clickPad) {
        let x = worldX(e.clientX),
            y = worldY(e.clientY);

        //Если касание и оно одно
        if(e.changedTouches && e.changedTouches.length>=1){
            x = worldX(e.changedTouches[0].pageX);
            y = worldY(e.changedTouches[0].pageY);
            events.add('mouse-up-left', {x: x, y: y});
        }
        else if(e.button === 0 || e.button===1) {
            events.add('mouse-up-left', {x: x, y: y});
        }
        else if(e.button === 2){
            events.add('mouse-up-right', {x: x, y: y});
            e.preventDefault();
        }

    }
}

//Мышь движется
function onMouseMove(e) {

    // Если есть по чем кликать сохраним позицию мыши во вьюпорте
    if(clickPad) {
        //Если левая кнопка зажата
        if(leftMouseDown) {
            lastMousePos.x = e.clientX;
            lastMousePos.y = e.clientY;

            //Если касание и оно одно
            if(e.changedTouches && e.changedTouches.length>=1){
                lastMousePos.x = e.changedTouches[0].pageX;
                lastMousePos.y = e.changedTouches[0].pageY;
                e.preventDefault();
            }

        }
        else{
            stopMoveOnMouse();
        }
    }
}


/**
 * Если окно потеряло фокус
 */
function onWindowBlur() {
    stopMoveOnMouse();

    // отожмем все клавиши
    events.add('controllerReset', true);
}

/**
 * Каждые 0.1 секунды движем героя за мышью
 */
function startMoveOnMouse() {
    if(!interval) {
        followTarget.reset();

        interval = setInterval(_ => {
            followTarget.send({x: worldX(lastMousePos.x), y: worldY(lastMousePos.y)});
        }, 100);
    }
}

function stopMoveOnMouse() {
    clearInterval(interval);
    interval = null;
}