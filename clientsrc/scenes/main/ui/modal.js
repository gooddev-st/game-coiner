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


/**
 * Открыто ли сейчас модальное окно (лавка, разговор, класс, вещи/топ-10/настройки).
 * Пока оно открыто, герой не должен уходить по кликам и клавишам движения
 */
export function anyOpen() {
    return !!document.querySelector(
        '.dialog-panel[style*="display: block"], .class-panel[style*="display: block"], ' +
        '.inventory-panel[style*="display: block"], #top10-panel[style*="display: block"], ' +
        '#settings-panel[style*="display: block"], #tracker-panel[style*="display: block"], ' +
        '#chest-panel[style*="display: block"], #today-panel[style*="display: block"], ' +
        '#achievements-panel[style*="display: block"], #news-panel[style*="display: block"], ' +
        '#lore-panel[style*="display: block"], #hero-details-panel[style*="display: block"], ' +
        '.newyear-gift-modal'
    );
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
