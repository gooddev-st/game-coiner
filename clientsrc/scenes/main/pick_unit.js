/**
 * Юнит под точкой мира: прямоугольник спрайта с запасом (палец толще мыши), при нескольких - ближайший к точке.
 * Сам герой выбирается, только если рядом нет другого юнита
 */
import units from './units.js'

export default {pickUnit};

const PAD = 14, TOUCH_PAD = 26;


function pickUnit(x, y, touch) {
    const pad = touch ? TOUCH_PAD : PAD;
    let best = null, bestScore = Infinity, hero = null;

    for (const unit of units.toArray()) {
        if (unit.dying || !unit.character) continue;

        const cx = unit.x + unit.width / 2,
            half = Math.max(unit.width, unit.character.width) / 2 + pad,
            top = unit.y - Math.max(unit.height, unit.character.height) - pad,
            bottom = unit.y + pad;

        if (Math.abs(x - cx) > half || y < top || y > bottom) continue;

        if (unit.isHero) {
            hero = unit;
            continue;
        }

        const dx = x - cx,
            dy = y - (unit.y - unit.height / 2),
            score = dx * dx + dy * dy;

        if (score < bestScore) {
            bestScore = score;
            best = unit;
        }
    }

    return best || hero;
}
