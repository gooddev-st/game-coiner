import game from './game'

// Стартуем, когда загрузились картинки спрайтов из страницы. Событие load не ждём: его держат и звуки
// (их предзагрузка - несколько мегабайт), а на медленной сети это лишние секунды перед игрой
function whenSpritesReady(callback) {
    const images = Array.prototype.slice.call(document.querySelectorAll('.sprite-images img'))
        .filter(image => !image.complete);

    let left = images.length;
    if (!left) return callback();

    const done = () => {
        if (--left === 0) callback();
    };

    images.forEach(image => {
        image.addEventListener('load', done, {once: true});
        image.addEventListener('error', done, {once: true});
    });
}

// client.js подгружает сама страница (с прогрессом), поэтому разметка уже разобрана, но на всякий случай ждём её
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => whenSpritesReady(() => game.run()));
}
else {
    whenSpritesReady(() => game.run());
}
