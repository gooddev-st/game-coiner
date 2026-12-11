import charactersLpc from "../../../characters_lpc";

/**
 * Портрет LPC-персонажа на canvas: первый кадр ходьбы лицом к нам (выбор класса, задания)
 */

const PREVIEW_ROW = 10, FRAME = 64;

const images = {};


/**
 * @param canvas
 * @param characterId
 * @param onLoad - картинка еще грузится: позовем, когда загрузится, чтобы перерисовать
 */
export function drawPreview(canvas, characterId, onLoad) {
    const context = canvas.getContext('2d');
    context.clearRect(0, 0, canvas.width, canvas.height);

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

    context.imageSmoothingEnabled = false;
    context.drawImage(image, 0, PREVIEW_ROW * FRAME, FRAME, FRAME, 0, 0, canvas.width, canvas.height);
}
