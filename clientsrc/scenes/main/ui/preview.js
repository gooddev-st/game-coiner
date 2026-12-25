import charactersLpc from "../../../characters_lpc";
import gear from "../gear";

/**
 * Портрет LPC-персонажа на canvas: первый кадр ходьбы лицом к нам (выбор класса, задания).
 * Для героев рисует видимую экипировку (броня, шлем, оружие, амулет)
 */

const PREVIEW_ROW = 10, FRAME = 64;

// Зверя узнают сбоку, а не спереди
const ROWS = {comp_wolf: 11};

const images = {};


/**
 * @param canvas
 * @param characterId
 * @param onLoad - картинка еще грузится: позовем, когда загрузится, чтобы перерисовать
 * @param appearance - вид надетого героя (для героев)
 */
export function drawPreview(canvas, characterId, onLoad, appearance) {
    const context = canvas.getContext('2d');
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.imageSmoothingEnabled = false;

    if (gear.isHeroCharacter(characterId)) {
        const base = charactersLpc.get(characterId);
        if (!base) return;

        gear.draw(context, {
            characterId,
            appearance: appearance || {},
            base,
            x: 0,
            y: 0,
            width: canvas.width,
            height: canvas.height,
            state: 'default',
            direction: 'south',
            frame: 0,
            onReady: onLoad,
        });
        return;
    }

    let image = images[characterId];
    if (!image) {
        const lpc = charactersLpc.get(characterId);
        if (!lpc) return;
        image = images[characterId] = new Image();
        image.src = lpc.filename;
    }
    if (!image.complete || !image.naturalWidth) {
        onLoad && image.addEventListener('load', onLoad, {once: true});
        return;
    }

    context.drawImage(image, 0, (ROWS[characterId] || PREVIEW_ROW) * FRAME, FRAME, FRAME, 0, 0, canvas.width, canvas.height);
}
