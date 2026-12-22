import events from "../../../events";
import {drawPreview} from "./preview";
import {register, opened} from "./modal";

/**
 * Окно выбора класса: само открывается герою без класса, выбор окончательный
 */
export default {update, reset};


const panel = document.getElementById('class-panel'),
    cards = panel ? panel.querySelectorAll('.class-card') : [],
    genderButtons = panel ? panel.querySelectorAll('.class-gender button') : [];

let heroClass = null,
    gender = 'm',
    known = false;


register('class', () => hide());


genderButtons.forEach((button) => button.addEventListener('click', () => selectGender(button.dataset.gender), false));

cards.forEach((card) => {
    card.querySelector('.class-select').addEventListener('click', () => {
        events.add('select-class', {class: card.dataset.class, gender});
        heroClass = card.dataset.class;
        hide();
    }, false);
});


/**
 * Данные героя: класс
 * @param info
 */
function update(info) {
    if (!panel) return;

    if ('class' in info) heroClass = info.class;

    if (!known) {
        known = true;
        gender = /_f$|girl/.test(info.character_id || '') ? 'f' : 'm';
        if (!heroClass) show();
    }

    render();
}


/**
 * Выход из игры: следующий герой может быть без класса
 */
function reset() {
    known = false;
    heroClass = null;
    panel && (panel.style.display = 'none');
}


function show() {
    opened('class');
    panel.style.display = 'block';
    render();
}


function hide() {
    // Пока класс не выбран, закрыть нельзя
    if (!heroClass && known) return;
    panel && (panel.style.display = 'none');
}


function selectGender(value) {
    gender = value;
    render();
}


function render() {
    if (panel.style.display === 'none') return;

    genderButtons.forEach((button) => button.classList.toggle('active', button.dataset.gender === gender));

    cards.forEach((card) => drawPreview(card.querySelector('canvas'), card.dataset.class + '_' + gender, render));
}
