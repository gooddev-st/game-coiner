/**
 * Кто-то вошёл после долгого затишья. Короткие обрывы связи затишьем не считаем
 */
const IDLE_TIME = 10 * 60 * 1000;

/**
 * @returns {function(number, number): boolean} (сейчас, игроков онлайн) => true один раз на такой вход
 */
module.exports = function () {
    let idle = true,
        emptySince = null;

    return (now, online) => {
        if (!online) {
            if (emptySince === null) emptySince = now;
            if (now - emptySince >= IDLE_TIME) idle = true;
            return false;
        }

        const came = idle;
        idle = false;
        emptySince = null;
        return came;
    };
};
