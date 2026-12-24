/**
 * Экран выбора персонажей (этап 23): список активных, создание, переименование, архив и восстановление.
 * Показывается после входа, если у аккаунта нет активного персонажа, и по пункту меню «Персонажи».
 */

import events from "../events";
import account from "../account";
import {drawPreview} from "./main/ui/preview";
import {CLASS_NAMES} from "./main/names";
import {roomName} from "./main/ui/roomname";
import confirmDialog from "./main/ui/confirm";
import guide from "./main/guide";

export default {start, show, hide, isActive};

const NAME_RE = /^[a-zA-Zа-яА-ЯёЁ0-9 +.\-_:"()]+$/;

const panel = document.getElementById('characters-panel'),
    errorElement = document.getElementById('characters-error'),
    emptyElement = document.getElementById('characters-empty'),
    listElement = document.getElementById('characters-list'),
    archiveWrap = document.getElementById('characters-archive-wrap'),
    archiveElement = document.getElementById('characters-archive'),
    newButton = document.getElementById('characters_new'),
    createModal = document.getElementById('characters-modal'),
    createForm = document.getElementById('characters-create'),
    createError = document.getElementById('characters-create-error'),
    createLogout = document.getElementById('characters-create-logout'),
    nameInput = document.getElementById('character-name'),
    createCancel = document.getElementById('characters-create-cancel'),
    logoutButton = document.getElementById('characters_logout'),
    closeButton = document.getElementById('characters_close'),
    cancelButton = document.getElementById('characters_cancel'),
    createClose = document.getElementById('characters-create-close'),
    genderButtons = createForm ? createForm.querySelectorAll('.class-gender button') : [],
    classCards = createForm ? createForm.querySelectorAll('.class-card') : [];

let started = false,
    active = false,
    onSelected = null;

let activeList = [],
    archivedList = [],
    error = '',
    createOpen = false,
    chosenClass = null,
    gender = 'm',
    editingId = null,
    creating = false,
    namePrefilled = false;


function start(options) {
    if (started || !panel) return;
    started = true;

    onSelected = options && options.onSelected;

    events.on('characters', onCharacters);

    newButton && newButton.addEventListener('click', () => {
        createOpen = true;
        error = '';
        render();
        nameInput && nameInput.focus();
    }, false);

    [createCancel, createClose].forEach((item) => item && item.addEventListener('click', closeCreate, false));
    [closeButton, cancelButton].forEach((item) => item && item.addEventListener('click', back, false));

    document.addEventListener('keydown', (e) => {
        // Escape в поле переименования отменяет только переименование
        if (e.key !== 'Escape' || !active || e.target.className === 'character-rename-input') return;
        createOpen ? closeCreate() : back();
    }, false);

    genderButtons.forEach((button) => button.addEventListener('click', () => {
        gender = button.dataset.gender === 'f' ? 'f' : 'm';
        render();
    }, false));

    classCards.forEach((card) => {
        const choose = () => {
            chosenClass = card.dataset.class;
            render();
        };
        card.addEventListener('click', choose, false);
        card.addEventListener('keydown', (e) => {
            if (e.key !== 'Enter' && e.key !== ' ') return;
            e.preventDefault();
            choose();
        }, false);
    });

    createForm && createForm.addEventListener('submit', (e) => {
        e.preventDefault();
        submitCreate();
    }, false);

    [logoutButton, createLogout].forEach((button) => button && button.addEventListener('click', () => {
        confirmDialog.ask('Выйти из учётки и войти в другую?', 'Выйти').then((ok) => {
            if (!ok) return;
            hide();
            namePrefilled = false;
            if (nameInput) nameInput.value = '';
            events.logout().then(() => events.disconnect());
        });
    }, false));
}


function show() {
    if (!panel) return;
    active = true;
    resetForms();
    panel.style.display = 'flex';
    const title = panel.querySelector('.characters-head h2'),
        saved = account.get();
    if (title) title.textContent = saved ? 'Персонажи · ' + saved.login : 'Персонажи';
    render();
    events.add('characters-list');
}


function hide() {
    if (!panel) return;
    active = false;
    confirmDialog.close();
    resetForms();
    panel.style.display = 'none';
}


// Экран открывается всегда со списком: начатое создание и переименование не сохраняются
function resetForms() {
    chosenClass = null;
    createOpen = false;
    creating = false;
    editingId = null;
    error = '';
}


function closeCreate() {
    chosenClass = null;
    createOpen = false;
    error = '';
    render();
}


// Последний игравший из активных: в него возвращает закрытие экрана
function lastCharacter() {
    return activeList.reduce((last, item) =>
        !last || String(item.last_played_at || '') > String(last.last_played_at || '') ? item : last, null);
}


function back() {
    const character = lastCharacter();
    if (!character) return;

    error = '';
    events.add('character-select', {id: character.id});
}


function hasCharacters() {
    return activeList.length > 0 || archivedList.length > 0;
}


function isActive() {
    return active;
}


function onCharacters(eventName, type, data) {
    if (type === 'list') {
        activeList = data && Array.isArray(data.active) ? data.active : [];
        archivedList = data && Array.isArray(data.archived) ? data.archived : [];
        creating = false;

        if (editingId && !activeList.some((item) => Number(item.id) === Number(editingId))) {
            editingId = null;
        }
        if (!activeList.length && !archivedList.length) {
            createOpen = true;
            prefillName(data && data.suggestedName);
        }

        render();
        return;
    }

    if (type === 'error') {
        error = data && data.message ? data.message : 'Не удалось выполнить действие';
        creating = false;
        if (data && data.suggestedName && nameInput) nameInput.value = data.suggestedName;
        render();
        return;
    }

    if (type === 'selected') {
        creating = false;
        error = '';
        hide();
        onSelected && onSelected(data || {});
    }
}


// Имя первого персонажа - по логину; один раз, чтобы не возвращать стертое
function prefillName(suggested) {
    const saved = account.get();
    if (namePrefilled || !nameInput || nameInput.value || !saved) return;

    namePrefilled = true;
    nameInput.value = suggested || [...saved.login.trim()].slice(0, 20).join('');
}


function submitCreate() {
    if (creating) return;

    const name = nameInput ? nameInput.value.trim() : '';

    if (!name || [...name].length > 20 || !NAME_RE.test(name)) {
        error = 'Имя: до 20 символов, буквы, цифры, пробел и +.-_:"()';
        render();
        return;
    }

    if (!chosenClass) {
        error = 'Выберите класс';
        render();
        return;
    }

    creating = true;
    error = '';
    render();

    if (hasCharacters()) guide.noteSecondHero();

    events.add('character-create', {name, class: chosenClass, gender});
}


function render() {
    if (!panel) return;

    if (errorElement) errorElement.textContent = createOpen ? '' : error;
    if (createError) createError.textContent = createOpen ? error : '';

    if (emptyElement) {
        emptyElement.style.display = activeList.length || createOpen ? 'none' : '';
    }

    if (createModal) {
        createModal.style.display = createOpen ? '' : 'none';
    }

    // Самому первому персонажу отменять нечего, зато нужен выход к другой учётке
    if (createCancel) createCancel.style.display = hasCharacters() ? '' : 'none';
    if (createLogout) createLogout.style.display = hasCharacters() ? 'none' : '';

    // Закрывать экран есть куда, только если есть персонаж
    [closeButton, cancelButton].forEach((item) => {
        if (item) item.style.display = activeList.length ? '' : 'none';
    });

    const submit = createForm && createForm.querySelector('.characters-create-submit');
    if (submit) {
        submit.disabled = creating || !chosenClass;
        submit.textContent = chosenClass ? 'Создать' : 'Выберите класс';
    }

    genderButtons.forEach((button) => {
        button.classList.toggle('active', button.dataset.gender === gender);
    });

    classCards.forEach((card) => {
        const current = card.dataset.class === chosenClass;
        card.classList.toggle('current', current);
        card.setAttribute('aria-pressed', current);
        const canvas = card.querySelector('canvas');
        if (canvas) drawPreview(canvas, card.dataset.class + '_' + gender, render);
    });

    renderList(listElement, activeList, false);
    renderArchive();
}


function renderList(element, list, archived) {
    if (!element) return;
    element.innerHTML = '';

    list.forEach((character) => {
        element.appendChild(makeCard(character, archived));
    });
}


function renderArchive() {
    if (!archiveWrap || !archiveElement) return;

    archiveWrap.style.display = archivedList.length ? '' : 'none';
    archiveElement.innerHTML = '';

    archivedList.forEach((character) => {
        archiveElement.appendChild(makeCard(character, true));
    });
}


function makeCard(character, archived) {
    const card = document.createElement('div'),
        // Сюда вернет закрытие экрана
        last = !archived && character === lastCharacter();
    card.className = 'character-card' + (archived ? ' archived' : '') + (last ? ' last' : '');

    const canvas = document.createElement('canvas');
    canvas.className = 'character-avatar';
    canvas.width = canvas.height = 64;
    card.appendChild(canvas);
    drawPreview(canvas, character.character_id, render);

    const info = document.createElement('div');
    info.className = 'character-info';
    card.appendChild(info);

    const actions = document.createElement('div');
    actions.className = 'character-actions';
    card.appendChild(actions);

    const editing = !archived && Number(editingId) === Number(character.id);

    if (editing) {
        const input = document.createElement('input');
        input.className = 'character-rename-input';
        input.type = 'text';
        input.maxLength = 20;
        input.value = character.name || '';
        info.appendChild(input);

        const save = button('Сохранить', 'character-rename');
        const cancel = button('Отмена', 'character-rename');
        save.addEventListener('click', () => saveRename(character, input.value), false);
        cancel.addEventListener('click', () => {
            editingId = null;
            error = '';
            render();
        }, false);
        input.addEventListener('keyup', (e) => {
            if (e.key === 'Enter') saveRename(character, input.value);
            if (e.key === 'Escape') {
                editingId = null;
                render();
            }
        }, false);

        actions.appendChild(save);
        actions.appendChild(cancel);

        setTimeout(() => input.focus(), 0);
    }
    else {
        const name = document.createElement('span');
        name.className = 'character-name';
        name.textContent = character.name || 'Без имени';
        info.appendChild(name);

        const meta = document.createElement('span');
        meta.className = 'character-meta';
        meta.textContent = describe(character);
        info.appendChild(meta);

        if (last) {
            const mark = document.createElement('span');
            mark.className = 'character-last';
            mark.textContent = 'Играли последним';
            info.appendChild(mark);
        }
    }

    if (!editing) {
        if (!archived) {
            const play = button('Играть', 'character-play');
            play.addEventListener('click', () => {
                error = '';
                events.add('character-select', {id: character.id});
                render();
            }, false);
            actions.appendChild(play);

            const rename = button('Переименовать', 'character-rename');
            rename.addEventListener('click', () => {
                editingId = character.id;
                error = '';
                render();
            }, false);
            actions.appendChild(rename);

            const archive = button('В архив', 'character-archive');
            archive.addEventListener('click', () => {
                confirmDialog.ask('Отправить персонажа «' + (character.name || '') + '» в архив? Его можно будет восстановить.', 'В архив').then((ok) => {
                    if (!ok) return;
                    error = '';
                    events.add('character-archive', {id: character.id});
                });
            }, false);
            actions.appendChild(archive);
        }
        else {
            const restore = button('Восстановить', 'character-restore');
            restore.addEventListener('click', () => {
                error = '';
                events.add('character-restore', {id: character.id});
            }, false);
            actions.appendChild(restore);
        }
    }

    return card;
}


function button(text, className) {
    const element = document.createElement('button');
    element.type = 'button';
    element.className = className;
    element.textContent = text;
    return element;
}


function saveRename(character, value) {
    const name = (value || '').trim();

    if (!name || [...name].length > 20 || !NAME_RE.test(name)) {
        error = 'Имя: до 20 символов, буквы, цифры, пробел и +.-_:"()';
        render();
        return;
    }

    editingId = null;
    error = '';
    events.add('character-rename', {id: character.id, name});
}


function describe(character) {
    const parts = [];

    if (character.class && CLASS_NAMES[character.class]) parts.push(CLASS_NAMES[character.class]);
    if (character.character_id) parts.push(/_f$|girl/.test(character.character_id) ? 'жен.' : 'муж.');
    if (character.level) parts.push(character.level + ' ур.');
    if (character.room_id) parts.push(roomName(character.room_id));
    if (character.last_played_at) {
        const played = lastPlayed(character.last_played_at);
        if (played) parts.push(played);
    }

    return parts.join(' · ');
}


function lastPlayed(value) {
    const date = value instanceof Date ? value : new Date(String(value).replace(' ', 'T'));
    if (isNaN(date.getTime())) return '';

    const minutes = Math.floor((Date.now() - date.getTime()) / 60000);
    if (minutes < 1) return 'заходил(а) только что';
    if (minutes < 60) return 'заходил(а) ' + minutes + ' мин назад';

    const hours = Math.floor(minutes / 60);
    if (hours < 24) return 'заходил(а) ' + hours + ' ч назад';

    const days = Math.floor(hours / 24);
    if (days < 30) return 'заходил(а) ' + days + ' дн назад';

    return 'заходил(а) ' + date.toLocaleDateString();
}
