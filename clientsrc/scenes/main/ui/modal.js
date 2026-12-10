/**
 * Окна в центре экрана (класс, вещи, лавка) лежат на одном месте: открыто только одно
 */

const closers = {};


/**
 * @param name - окно
 * @param hide - закрыть его
 */
export function register(name, hide) {
    closers[name] = hide;
}


/**
 * Окно открылось - остальные закрываем
 * @param name
 */
export function opened(name) {
    for (const other in closers) {
        if (other !== name) closers[other]();
    }
}


let backHandler = null;

/**
 * Куда ведет "‹ Назад" из лавки и окна класса (в разговор с NPC)
 */
export function setBack(fn) {
    backHandler = fn;
}


export function back() {
    backHandler && backHandler();
}
