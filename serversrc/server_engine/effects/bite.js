module.exports = Bite;

/**
 * Укус волка-спутника: цель на время вдвое медленнее.
 * Стойкости элите не дает, иначе мешал бы толчку и заморозке героя
 * @param duration - секунд
 */
function Bite(duration) {
    this.name = 'bite';
    this.duration = duration;
    this.faza = 0;
}

Bite.prototype.run = function (target) {
    if (this.faza < this.duration) {
        this.faza += STEP;
        target.slowed = true;
        return;
    }

    target.slowed = false;
    delete target.effects[this.name];
    target.changed = true;
};
