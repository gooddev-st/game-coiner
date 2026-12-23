/**
 * Окно подтверждения в стиле игры вместо браузерного confirm
 */

export default {ask, close};

let element = null,
    resolve = null;


/**
 * @param text - вопрос
 * @param action - подпись кнопки действия
 * @returns {Promise<boolean>}
 */
function ask(text, action) {
    close();

    element = document.createElement('div');
    element.className = 'confirm-modal';
    element.innerHTML = '<div class="confirm-box" role="dialog" aria-modal="true">' +
        '<button type="button" class="confirm-close" title="Закрыть (Esc)">✕</button>' +
        '<p class="confirm-text"></p>' +
        '<div class="confirm-buttons">' +
        '<button type="button" class="confirm-ok"></button>' +
        '<button type="button" class="confirm-cancel">Отмена</button>' +
        '</div></div>';
    element.querySelector('.confirm-text').textContent = text;
    element.querySelector('.confirm-ok').textContent = action;

    element.querySelector('.confirm-ok').addEventListener('click', () => close(true), false);
    element.querySelector('.confirm-cancel').addEventListener('click', () => close(), false);
    element.querySelector('.confirm-close').addEventListener('click', () => close(), false);

    document.addEventListener('keydown', onKey, true);
    document.body.appendChild(element);
    element.querySelector('.confirm-cancel').focus();

    return new Promise((done) => resolve = done);
}


function close(result) {
    if (!element) return;

    document.removeEventListener('keydown', onKey, true);
    element.remove();
    element = null;
    resolve(result === true);
}


// Escape закрывает только это окно, не то, что под ним
function onKey(e) {
    if (e.key !== 'Escape') return;
    e.stopPropagation();
    close();
}
