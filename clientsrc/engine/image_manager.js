/**
 * ImageManager
 */

// Сколько раз перезапрашиваем картинку, которая не загрузилась (на плохой сети), и пауза перед повтором
const RETRIES = 3;
const RETRY_DELAY = 1500;

// Загруженные картинки на всю игру: комнаты делят атласы, а предзагрузка (preload.js) кладет сюда заранее
const cache = {};
// Что грузится прямо сейчас: src -> список функций, которым сообщить итог
const pending = {};


/**
 * Загрузить картинку заранее (или дождаться уже идущей загрузки)
 * @param src
 * @returns {Promise<boolean>} - получилась ли
 */
export function preloadImage(src, retries = RETRIES) {
    return new Promise((resolve) => fetchImage(src, retries, (image) => resolve(!!image), true));
}


function fetchImage(src, retries, callback, background = false) {
    if (cache[src]) return callback(cache[src]);

    if (pending[src]) return pending[src].push(callback);
    pending[src] = [callback];

    const finish = (image) => {
        const list = pending[src];
        delete pending[src];
        list.forEach((fn) => fn(image));
    };

    const attempt = (left) => {
        const image = new Image();
        image.onload = () => {
            cache[src] = image;
            finish(image);
        };
        // Не загрузилась - пробуем ещё, а потом отдаем пусто, чтобы комната не висела
        image.onerror = () => left > 0 ? setTimeout(() => attempt(left - 1), RETRY_DELAY) : finish(null);
        // Фоновая загрузка не должна отбирать канал у игры
        if (background) image.fetchPriority = 'low';
        image.src = src;
    };

    attempt(retries);
}


export default class {
    constructor(base_url){

        this.base_url = base_url || '/i/';

        this.gidNext = 1;

        this.counter = 0;
        this.loadedCounter = 0;

        this.loaded = false;

        this.images = {};
    }

    add(url){
        this.counter++;
        this.loaded = false;

        let gid = this.gidNext++;

        this.load(gid, this.base_url + url, RETRIES);

        return gid;
    }

    load(gid, src, retries){
        fetchImage(src, retries, (image) => {
            if (image) this.images[gid] = image;
            this.done();
        });
    }

    done(){
        this.loadedCounter++;

        if(this.counter===this.loadedCounter){
            this.loaded = true;
        }
    }

    /**
     * Доля загруженных картинок, 0..1
     */
    progress(){
        return this.counter ? this.loadedCounter / this.counter : 0;
    }

    get(gid){
        return this.images[gid];
    }
}
