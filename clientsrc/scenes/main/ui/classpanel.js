import events from "../../../events";
import {drawPreview} from "./preview";
import {register, opened, back} from "./modal";

/**
 * Окно выбора класса: само открывается, пока класс не выбран; потом - из разговора с Профессором или Наставником.
 * Сменить класс можно, только пока он рядом (флаг canChangeClass от сервера)
 */
export default {update, reset, open: show};


const panel = document.getElementById('class-panel'),
    hint = document.getElementById('class-hint'),
    closeButton = document.getElementById('class_close'),
    backButton = document.getElementById('class_back'),
    cards = panel ? panel.querySelectorAll('.class-card') : [],
    genderButtons = panel ? panel.querySelectorAll('.class-gender button') : [];

let heroClass = null,
    canChange = false,
    gender = 'm',
    known = false;


register('class', () => hide());


closeButton && closeButton.addEventListener('click', hide, false);

backButton && backButton.addEventListener('click', () => {
    hide();
    back();
}, false);

genderButtons.forEach((button) => button.addEventListener('click', () => selectGender(button.dataset.gender), false));

cards.forEach((card) => {
    card.querySelector('.class-select').addEventListener('click', () => {
        events.add('select-class', {class: card.dataset.class, gender});
        heroClass = card.dataset.class;
        hide();
    }, false);
});


/**
 * Данные героя: класс и можно ли его сейчас сменить
 * @param info
 */
function update(info) {
    if (!panel) return;

    if ('class' in info) heroClass = info.class;
    if ('canChangeClass' in info) canChange = info.canChangeClass;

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
    canChange = false;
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

    const allowed = !heroClass || canChange;

    genderButtons.forEach((button) => button.classList.toggle('active', button.dataset.gender === gender));

    cards.forEach((card) => {
        const current = card.dataset.class === heroClass;
        card.classList.toggle('current', current);
        card.querySelector('.class-select').disabled = !allowed;
        drawPreview(card.querySelector('canvas'), card.dataset.class + '_' + gender, render);
    });

    hint.style.display = allowed ? 'none' : '';
    closeButton.style.display = heroClass ? '' : 'none';
    backButton && (backButton.style.display = heroClass && canChange ? '' : 'none');
}
