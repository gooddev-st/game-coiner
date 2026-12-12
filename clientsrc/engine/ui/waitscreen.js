/**
 * Экран загрузки
 *
 * В game.html он виден сразу, пока качается client.js (прогресс рисует скрипт в самой странице).
 * show(title) - ждём чего-то: монета крутится; show(title, false) - просто сообщение, ждать нечего
 */


const waitScreenElement = document.getElementById("loading");


export default {show, hide}


function show(title, busy) {
    if(title){
        let titleElement = waitScreenElement.querySelector('.title');
        if(titleElement){
            titleElement.textContent = title;
        }
    }

    // Загрузка страницы закончилась: полоска прогресса скачивания больше не нужна
    waitScreenElement.classList.remove('boot');
    waitScreenElement.classList.toggle('busy', busy !== false);

    waitScreenElement.style.display = 'block';
}

function hide() {
    waitScreenElement.classList.remove('boot');
    waitScreenElement.style.display = 'none'
}
