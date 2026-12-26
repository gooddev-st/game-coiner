/**
 * Lpc - Стандартный анимированый юнит
 */

import spriteMap from './spritemap'


export default class {
    constructor(imageFileName){
        this.filename = imageFileName;
        this.loading = false;
        this.image = null;
        this.width = 100;
        this.height = 100;
    }

    load(){
        if(this.loading || this.image || this.failed) return;

        let image = new Image();

        const done = () => {
            this.loading = false;
            const list = this.readyCallbacks || [];
            this.readyCallbacks = [];
            list.forEach((fn) => fn());
        };

        image.onload = _ => {
            this.image = image;
            done();
        };

        image.onerror = _ => {
            // Картинки нет: больше не пробуем её грузить, иначе ожидающие перерисовки зациклятся
            this.failed = true;
            done();
        };

        image.src = this.filename;
        this.loading = true;
    }

    /**
     * Позвать, когда лист загрузится (для портретов без постоянной перерисовки)
     */
    whenReady(fn){
        if(this.image){
            fn();
            return;
        }
        if(this.failed) return;
        (this.readyCallbacks = this.readyCallbacks || []).push(fn);
        this.load();
    }

    /**
     * Копия листа, подкрашенная цветом (командиры мобов): строится один раз, когда загружен исходный лист.
     * Через source-atop, без ctx.filter - он есть не везде
     * @param color - css-цвет подкраски (с прозрачностью)
     */
    tinted(color){
        const base = this;
        this._tints = this._tints || {};

        if(!this._tints[color]){
            const copy = Object.create(this);
            let canvas = null;

            copy.load = () => base.load();
            Object.defineProperty(copy, 'image', {
                get(){
                    if(!canvas && base.image){
                        canvas = document.createElement('canvas');
                        canvas.width = base.image.width;
                        canvas.height = base.image.height;
                        const context = canvas.getContext('2d');
                        context.drawImage(base.image, 0, 0);
                        context.globalCompositeOperation = 'source-atop';
                        context.fillStyle = color;
                        context.fillRect(0, 0, canvas.width, canvas.height);
                    }
                    return canvas;
                }
            });

            this._tints[color] = copy;
        }

        return this._tints[color];
    }


    /**
     * Копия листа, поверх которого положен другой (шапка). Пока тот грузится - рисуется исходный
     * @param overlay - Lpc с такой же раскладкой кадров
     */
    withOverlay(overlay){
        const base = this;

        if(!this._dressed || this._dressed.overlay !== overlay){
            const copy = Object.create(this);
            let canvas = null;

            copy.overlay = overlay;
            copy.load = () => base.load();
            Object.defineProperty(copy, 'image', {
                get(){
                    if(canvas || !base.image) return canvas;
                    if(!overlay.image){
                        overlay.load();
                        return base.image;
                    }
                    canvas = document.createElement('canvas');
                    canvas.width = base.image.width;
                    canvas.height = base.image.height;
                    const context = canvas.getContext('2d');
                    context.drawImage(base.image, 0, 0);
                    context.drawImage(overlay.image, 0, 0);
                    return canvas;
                }
            });

            this._dressed = copy;
        }

        return this._dressed;
    }


    /**
     * Количество фреймов анимации
     * @param state
     * @param direction
     * @returns {number}
     */
    framesCount(state, direction){
        if(
            !state ||
            !direction ||
            !spriteMap.states[state] ||
            !spriteMap.states[state][direction]
        ) return 0;

        return spriteMap.states[state][direction].length;
    }


    /**
     * Рисуем LPC
     * @param context
     * @param x
     * @param y
     * @param state
     * @param direction
     * @param frameNum
     * @param width
     * @param height
     */
    draw(context, x, y, state, direction, frameNum, width, height){

        if(!this.image){
            this.load();
            return;
        }

        if(!state || !spriteMap.states[state]){
            state = 'default';
        }

        if(!direction || !spriteMap.states[state][direction]){
            direction = 'south';
        }

        if(!frameNum) frameNum = 0;

        if(
            !spriteMap.states[state] ||
            !spriteMap.states[state][direction] ||
            !spriteMap.states[state][direction][frameNum]
        ) return;

        //Обрезка отрисовки вне канвы TODO: резать по камере
        if(x + this.width > 0 && x < (context.viewWidth || context.canvas.width) && y + this.height > 0 && y < (context.viewHeight || context.canvas.height)) {


            // Рисуем кадр
            this.drawFrame(
                context,
                this.image,
                spriteMap.states[state][direction][frameNum],
                x,
                y,
                this.width,
                this.height
            );
        }
    }


    /**
     * Рисуем кадр анимации
     * @param context
     * @param image
     * @param sprite
     * @param x
     * @param y
     * @param width
     * @param height
     */
    drawFrame(context, image, sprite, x, y, width, height){

        if(width>0 && height>0) {

            let scaleX = sprite.width / width,
                scaleY = sprite.height / height;

            let sx = sprite.x, sy = sprite.y, sw = sprite.width, sh = sprite.height;
            let dx = x, dy = y, dw = width, dh = height;

            if (x < 0) {
                dx = 0;
                dw = width + x;
                sx -= Math.floor(x * scaleX);
                sw = Math.floor(dw * scaleX);
            }
            if (y < 0) {
                dy = 0;
                dh = height + y;
                sy -= Math.floor(y * scaleY);
                sh = Math.floor(dh * scaleY);
            }

            if (dw > (context.viewWidth || context.canvas.width) - dx) {
                dw = (context.viewWidth || context.canvas.width) - dx;
                sw = Math.floor(dw * scaleX);
            }

            if (dh > (context.viewHeight || context.canvas.height) - dy) {
                dh = (context.viewHeight || context.canvas.height) - dy;
                sh = Math.floor(dh * scaleY);
            }

            //Не рисуем с размером меньше или равным нулю
            if(sw>0&&sh>0&&dw>0&&dh>0) {

                context.drawImage(
                    image,
                    sx,
                    sy,
                    sw,
                    sh,
                    dx,
                    dy,
                    dw,
                    dh
                );
            }
        }
    }
}