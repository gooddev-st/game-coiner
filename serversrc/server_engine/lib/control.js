/**
 * Стойкость к умениям, мешающим двигаться: элиту и хранителей заморозка замедляет, а толчок отодвигает вполовину,
 * и сразу после этого они какое-то время не действуют
 */
const IMMUNE_TIME = 5; // секунд

module.exports = {isTough, isImmune, protect};


function isTough(target) {
    return !!(target.elite || target.guardian);
}


function isImmune(target) {
    return isTough(target) && target.age < (target.controlImmuneUntil || 0);
}


function protect(target) {
    if (isTough(target)) target.controlImmuneUntil = target.age + IMMUNE_TIME;
}
