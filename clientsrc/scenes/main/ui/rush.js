/**
 * Золотая лихорадка: плашка с таймером и комната, где она идет
 */

export default {set, room, get};

const banner = document.getElementById('rush-banner');

let current = null,
    timer = null;


// state: {room, where, left - секунд} или null
function set(state) {
    current = state ? {room: state.room, where: state.where, until: Date.now() + state.left * 1000} : null;
    clearInterval(timer);
    timer = current ? setInterval(render, 1000) : null;
    render();
}


function get() {
    return current && current.until > Date.now() ?
        {room: current.room, where: current.where, until: current.until} : null;
}


function room() {
    const state = get();
    return state ? state.room : null;
}


function render() {
    if (!banner) return;

    const left = current ? Math.ceil((current.until - Date.now()) / 1000) : 0;
    banner.classList.toggle('show', left > 0);
    if (left > 0) {
        banner.textContent = '⚡ ×2 ' + current.where + ' · ' +
            Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0');
    }
}
