/**
 * Логирование: технические сообщения - в консоль браузера; important - еще и в журнал героя (ui/journal.js)
 */
export default log

let sink = null;

function log(msg) {
    console.log(msg);
}


export function important(msg) {
    console.log(msg);
    sink && sink(msg);
}


export function setSink(fn) {
    sink = fn;
}
