import events from "../../../events";
import {register, opened} from "./modal";

let active = false;
let tab = 'byExp';
let statistic = null;


/**
 * Окно ТОП-10: клавиша T, кнопка в панели героя (ПК) или пункт меню (телефон)
 */
export default {start, stop, isActive, show, hide, getState, setState}


// html-елементы в которые покажем информацию

const top10Element = document.getElementById("top10-panel");
const top10ContentElement = document.getElementById("top10-panel-content");
const tabElements = top10Element.querySelectorAll('.top10-tab');

register('top10', () => hide());

const deskButton = document.getElementById('top10_desk_button');
deskButton && deskButton.addEventListener('click', (e) => {
    e.stopPropagation();
    toggle();
}, false);



function start() {

    top10Element.addEventListener('mouseup', onClick, false);
    top10Element.addEventListener('touchend', onClick, false);
    top10Element.addEventListener('mousedown', cancelEvent, false);
    top10Element.addEventListener('touchstart', cancelEvent, false);
    top10Element.addEventListener('click', cancelEvent, false);

    events.on("keyup", onKeyUp);

    events.on("server", update);

}
function stop(){
    top10Element.removeEventListener('mouseup', onClick, false);
    top10Element.removeEventListener('touchend', onClick, false);
    top10Element.removeEventListener('mousedown', cancelEvent, false);
    top10Element.removeEventListener('touchstart', cancelEvent, false);
    top10Element.removeEventListener('click', cancelEvent, false);
    events.off("keyup", onKeyUp);
    events.off("server", update);
}

function show() {
    opened('top10');
    top10Element.style.display = 'block';
    active = true;
}

function hide() {
    active = false;
    top10Element.style.display = 'none';
}

function getState() {
    return active ? {tab} : null;
}

function setState(state) {
    show();
    selectTab(state.tab);
}

function toggle() {
    if (isActive()) {
        hide();
    }
    else {
        show();
    }
}

function isActive() {
    return active;
}


function onKeyUp(eventName, keyCode) {
    if(keyCode==="statistic"){
        toggle();
    }
}


function onClick(e){

    const tabElement = e.target.closest && e.target.closest('.top10-tab');
    if (tabElement) {
        selectTab(tabElement.dataset.tab);
    }
    else if (e.target.id === 'top10_close') {
        hide();
    }

    e.stopPropagation();
    e.preventDefault();
    return false;
}

function cancelEvent(e) {
    e.stopPropagation();
    e.preventDefault();
    return false;
}


function selectTab(name) {
    tab = name;
    tabElements.forEach((element) => element.classList.toggle('active', element.dataset.tab === tab));
    render();
}


/**
 * Показ информации
 */
function update(eventName, type, data) {
    if(type==="statistic" && data && Array.isArray(data.byExp) && Array.isArray(data.byScore)){
        statistic = data;
        render();
    }
}


function render() {
    if (!statistic) return;

    top10ContentElement.innerHTML = statistic[tab].map((player) => {
        const value = tab === 'byExp' ? player.level + ' ур.' : player.score;
        return '<div class="row"><div class="label">' + escapeHtml(player.ID) + ':</div><div class="value">' + value + '</div></div>';
    }).join('');
}


function escapeHtml(text) {
    return String(text).replace(/[&<>"']/g, (char) => '&#' + char.charCodeAt(0) + ';');
}
