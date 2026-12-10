import events from "../../../events";
import charactersLpc from "../../../characters_lpc";
import {register, opened} from "./modal";

/**
 * Окно выбора класса: само открывается, пока класс не выбран; потом - по кнопке "Класс".
 * Сменить класс можно только в безопасной зоне (флаг canChangeClass от сервера)
 */
export default {update, reset};

// Кадр для превью: ряд "идет на юг" в LPC-листе
const PREVIEW_ROW = 10, FRAME = 64;

const panel = document.getElementById('class-panel'),
    hint = document.getElementById('class-hint'),
    closeButton = document.getElementById('class_close'),
    heroMenu = document.getElementById('hero-menu'),
    cards = panel ? panel.querySelectorAll('.class-card') : [],
    genderButtons = panel ? panel.querySelectorAll('.class-gender button') : [];

let heroClass = null,
    canChange = false,
    gender = 'm',
    known = false;

const previews = {};

register('class', () => hide());


['class_button', 'menu_class'].forEach((id) => {
    const button = document.getElementById(id);
    if (button) button.addEventListener('click', onOpenClick, false);
});

closeButton && closeButton.addEventListener('click', hide, false);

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


function onOpenClick(e) {
    // Иначе этот же клик закроет меню
    e.stopPropagation();
    heroMenu && heroMenu.classList.remove('open');
    show();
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
        drawPreview(card.querySelector('canvas'), card.dataset.class + '_' + gender);
    });

    hint.style.display = allowed ? 'none' : '';
    closeButton.style.display = heroClass ? '' : 'none';
}


function drawPreview(canvas, characterId) {
    const context = canvas.getContext('2d');
    context.clearRect(0, 0, canvas.width, canvas.height);

    let image = previews[characterId];
    if (!image) {
        const lpc = charactersLpc.get(characterId);
        if (!lpc) return;
        image = previews[characterId] = new Image();
        image.onload = () => render();
        image.src = lpc.filename;
        return;
    }
    if (!image.complete || !image.naturalWidth) return;

    context.imageSmoothingEnabled = false;
    context.drawImage(image, 0, PREVIEW_ROW * FRAME, FRAME, FRAME, 0, 0, canvas.width, canvas.height);
}
