/**
 * ImageManager
 */

// Сколько раз перезапрашиваем картинку, которая не загрузилась (на плохой сети), и пауза перед повтором
const RETRIES = 3;
const RETRY_DELAY = 1500;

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
        let image = new Image();

        image.onload = () => {
            this.images[gid] = image;
            this.done();
        };

        // Не загрузилась - пробуем ещё, а потом считаем готовой без неё, чтобы комната не висела пустой
        image.onerror = () => {
            if (retries > 0) {
                setTimeout(() => this.load(gid, src, retries - 1), RETRY_DELAY);
            }
            else {
                this.done();
            }
        };

        image.src = src;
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
