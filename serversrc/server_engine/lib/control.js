/**
 * Стойкость к умениям, мешающим двигаться: элиту, боссов и хранителей заморозка замедляет, а толчок отодвигает вполовину,
 * и сразу после этого они какое-то время не действуют
 */
const IMMUNE_TIME = 5; // секунд

module.exports = {isTough, isImmune, protect, isOwn};


/**
 * Сам автор умения или его спутник: на них оно не действует
 */
function isOwn(target, author) {
    return target.ID === author.ID || !!(target.owner && target.owner.ID === author.ID) ||
        !!(author.owner && author.owner.ID === target.ID) ||
        !!(target.owner && author.owner && target.owner.ID === author.owner.ID);
}


function isTough(target) {
    return !!(target.elite || target.boss || target.guardian);
}


function isImmune(target) {
    return isTough(target) && target.age < (target.controlImmuneUntil || 0);
}


function protect(target) {
    if (isTough(target)) target.controlImmuneUntil = target.age + IMMUNE_TIME;
}
