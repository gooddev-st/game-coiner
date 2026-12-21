/**
 * Контроллер - клавиши и мышь. Касания - в touch.js
 */


// подключим события
import events from '../../events.js'
import {isUiTarget} from './touch.js'
import followTarget from './follow_target.js'
import talkClick from './talk_click.js'
import pickUnit from './pick_unit.js'
import {setHoverUnit} from './unit.js'
import {anyOpen} from './ui/modal.js'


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
    leftMouseDown = false,
    suppressNextMove = false;


export default {start, stop, setClickPad, stopClickMove}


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
    window.addEventListener("mouseout", onMouseOut, false);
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
    window.removeEventListener("mouseout", onMouseOut, false);
    clearHover();
    talkClick.stopWalk();
}


function setClickPad(_clickPad) {
    clickPad = _clickPad;
}

/**
 * При нажатии клавиши
 * @param e
 */
function onKeydown(e) {
    // Автоповтор зажатой клавиши: серверу хватает первого нажатия; при открытом окне герой стоит
    if (isTyping(e) || e.repeat || anyOpen()) return;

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
    // Клик по панелям и кнопкам - не по карте; при открытом окне в мир не идем.
    // Shift+клик только выбирает юнит: без разговора с NPC и без движения
    if (isUiTarget(e.target) || anyOpen() || e.shiftKey) return;


    // Если есть по чем кликать отправим событие
    if(clickPad) {
        let x = worldX(e.clientX),
            y = worldY(e.clientY);

        // Клик по квестодателю или его облачку: разговор (издалека - сначала подойти)
        if (talkClick.tapAt(x, y)) return;

        events.add('target', {x: x, y: y});
        events.add('click', {x: x, y: y});

    }
}

//Мышь нажали
function onMouseDown(e) {
    // Клик по панелям и кнопкам - не по карте; при открытом окне в мир не идем
    if (isUiTarget(e.target) || anyOpen()) {
        clearHover();
        return;
    }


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
            // Обычный клик по мобу сразу выбирает его и ведет героя; Shift+клик только выбирает
            const selectOnly = e.shiftKey;
            suppressNextMove = false;

            events.add('mouse-down-left', {x: x, y: y, selectOnly: selectOnly});
            leftMouseDown = !selectOnly;

            // Клик по вратам/пещере сам задал цель ко входу: не перебиваем ее удержанием мыши
            if (!selectOnly && !suppressNextMove) startMoveOnMouse();
            suppressNextMove = false;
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
        updateHover(e);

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


// Юнит под курсором: тонкое кольцо и курсор-рука
function updateHover(e) {
    const free = !isUiTarget(e.target) && !anyOpen(),
        unit = free ? pickUnit.pickUnit(worldX(e.clientX), worldY(e.clientY), false) : null,
        hovered = unit && !unit.isHero ? unit : null;

    setHoverUnit(hovered ? hovered.ID : null);
    document.body.classList.toggle('hover-unit', !!hovered);
}


function clearHover() {
    setHoverUnit(null);
    document.body.classList.remove('hover-unit');
}


// Курсор ушел за пределы окна
function onMouseOut(e) {
    if (!e.relatedTarget) clearHover();
}


/**
 * Если окно потеряло фокус
 */
function onWindowBlur() {
    stopMoveOnMouse();
    clearHover();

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
            if (anyOpen()) return;
            followTarget.send({x: worldX(lastMousePos.x), y: worldY(lastMousePos.y)});
        }, 100);
    }
}

function stopMoveOnMouse() {
    clearInterval(interval);
    interval = null;
}

function stopClickMove() {
    stopMoveOnMouse();
    suppressNextMove = true;
}