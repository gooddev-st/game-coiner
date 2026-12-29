/**
 * Модуль камеры
 */

const MAX_DEADZONE_X = 500;
const MAX_DEADZONE_Y = 500;

// Плотность пикселей выше 2 почти не видна, а рисовать в разы дороже
const MAX_PIXEL_RATIO = 2;
// Если меньшая сторона окна (CSS px) меньше этого, отдаляем камеру, чтобы видеть больше карты, но не мельче MIN_ZOOM
const ZOOM_SIZE = 560;
const MIN_ZOOM = 0.6;

/**
 * @class Camera
 */
export default class {
    constructor(x, y, canvas, follower){

        //Включим отображение зон коллизий
        // this.isShowCollision = true;

        this.x = x;
        this.y = y;
        this.width = canvas.width;
        this.height = canvas.height;

        this.deadZone = {
            x: MAX_DEADZONE_X,
            y: MAX_DEADZONE_Y
        };

        this.canvas = canvas;
        this.context = canvas.getContext("2d");

        this.speed = 200;

        this.follower = follower;
    }

    /**
     * Холст под окно: в физических пикселях экрана, рисуем в логических пикселях мира с учетом отдаления
     */
    resize(){

        const screenWidth = window.innerWidth,
            screenHeight = window.innerHeight,
            pixelRatio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);

        this.zoom = Math.max(MIN_ZOOM, Math.min(1, Math.min(screenWidth, screenHeight) / ZOOM_SIZE));

        let width = Math.round(screenWidth / this.zoom);
        let height = Math.round(screenHeight / this.zoom);

        this.canvas.style.width = screenWidth + 'px';
        this.canvas.style.height = screenHeight + 'px';
        this.canvas.width = Math.round(screenWidth * pixelRatio);
        this.canvas.height = Math.round(screenHeight * pixelRatio);

        // Смена размера холста сбрасывает масштаб контекста
        const scale = this.canvas.width / width;
        this.scale = scale;
        this.context.setTransform(scale, 0, 0, scale, 0, 0);

        // Видимая область в пикселях мира - по ней отсекаем невидимое при отрисовке
        this.context.viewWidth = width;
        this.context.viewHeight = height;

        let x = this.x - Math.floor((width - this.width)/2);
        let y = this.y - Math.floor((height - this.height)/2);
        if(x < 0) x = 0;
        if(y<0) y = 0;
        this.x = x;
        this.y = y;
        this.width = width;
        this.height = height;

        // Позиция камеры - по физическим пикселям экрана
        this.x = Math.floor(this.x * this.scale) / this.scale;
        this.y = Math.floor(this.y * this.scale) / this.scale;

    }

    /**
     * Точка экрана (CSS px) в координатах мира
     */
    toWorld(clientX, clientY){
        const zoom = this.zoom || 1;
        return {x: clientX / zoom + this.x, y: clientY / zoom + this.y};
    }

    update(room){

        // Комната приходит с сервера позже героя: до нее следить не за чем
        if(this.follower && room){
            return this.runFollow(room, this.follower);
        }
    }

    setFollower(follower){
        this.follower = follower;
    }

    runFollow(room, player){

        /**
         * Пересчитаем "мертвые зоны"
         */

        // Берем половину камеры
        this.deadZone.x = Math.floor(this.width/2);
        this.deadZone.y = Math.floor(this.height/2);


        // Учтем, что комната может быть меньше камеры
        if(room.width < this.width){
            this.deadZone.x = Math.floor((room.width - this.width)/2);
        }
        if(room.height < this.height){
            this.deadZone.y = Math.floor((room.height - this.height)/2);
        }

        // Не делаем очень большие "мертвые зоны"
        if(this.deadZone.x > MAX_DEADZONE_X){
            this.deadZone.x = MAX_DEADZONE_X;
        }
        if(this.deadZone.y > MAX_DEADZONE_Y){
            this.deadZone.y = MAX_DEADZONE_Y;
        }


        /**
         * Следуем за плеером
         */
        if(player.x - this.x > this.width - this.deadZone.x) {
            this.x = player.x - this.width + this.deadZone.x;
        }
        else if(player.x < this.x + this.deadZone.x) {
            this.x = player.x - this.deadZone.x;
        }

        if(player.y - this.y > this.height - this.deadZone.y) {
            this.y = player.y - this.height + this.deadZone.y;
        }
        else if(player.y < this.y + this.deadZone.y) {
            this.y = player.y - this.deadZone.y;
        }

        /**
         * Не выходим за границы карты
         */
        if(this.x < 0)
            this.x = 0;
        if(this.y < 0)
            this.y = 0;
        if(this.x + this.width > room.width)
            this.x = room.width - this.width;
        if(this.y + this.height > room.height)
            this.y = room.height - this.height;


        /**
         * Если камера больше карты - добавим смещение
         */
        if(this.width > room.width)
            this.x += (this.width - room.width)/2;
        if(this.height > room.height)
            this.y += (this.height - room.height)/2;

        // Округлим до физического пикселя экрана: на экранах с высокой плотностью камера двигается плавнее,
        // а плитки рисуются с привязкой к тем же физическим пикселям (чтоб избежать щелей между плитками)
        const scale = this.scale || 1;
        this.x = Math.floor(this.x * scale) / scale;
        this.y = Math.floor(this.y * scale) / scale;
    }
}