/**
 * Клик или тап по квестодателю: открыть разговор, а если герой далеко - сначала подойти
 */

import events from '../../events.js'
import ui from './ui/ui'
import followTarget from './follow_target.js'
import units from './units.js'
import teleportClick from './teleport_click.js'
import chestClick from './chest_click.js'


export default {tapAt, stopWalk};

const STEP_TIME = 250; // мс между повторами цели при подходе

let walkTimer = null;


/**
 * @param x, y точка мира
 * @returns {boolean} true - в точке квестодатель, сундук или круг, клик обработан
 */
function tapAt(x, y) {
    // Сундук уже обработан по нажатию
    if (chestClick.hitAt(x, y)) {
        ui.dialog.cancelTalkTo();
        return true;
    }

    // Клик по каменному кругу не должен открывать диалог с квестодателем поверх него
    if (teleportClick.circleAt(x, y, true)) {
        ui.dialog.cancelTalkTo();
        return true;
    }

    const talker = findTalker(x, y);

    if (!talker) {
        ui.dialog.cancelTalkTo();
        return false;
    }

    if (!ui.dialog.talkTo(talker.ID)) walkTo(talker);
    return true;
}


// Идем к NPC, как при зажатой мыши, пока не откроется разговор (ui.dialog.isWalking) или не выйдет время
function walkTo(unit) {
    stopWalk();
    events.add('mouse-down-left', {x: unit.x, y: unit.y});

    const step = () => {
        if (!ui.dialog.isWalking()) return stopWalk();
        followTarget.send({x: unit.x + unit.width / 2, y: unit.y + unit.height / 2});
    };

    // Цель шлем сразу: короткий тап не успевает отправить ее сам
    followTarget.reset();
    step();
    walkTimer = setInterval(step, STEP_TIME);
}


function stopWalk() {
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
