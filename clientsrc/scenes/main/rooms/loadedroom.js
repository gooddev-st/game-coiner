/**
 * Загружаемая комнаа
 */

import log from '../../../logs'
import linkQuality from '../../../linkquality'
import ImageManager, {preloadImage} from '../../../engine/image_manager'
import TileManager from '../../../engine/tile_manager'
import Tile from '../../../engine/tile'
import AnimatedTile from '../../../engine/animated_tile'
import EntityTiled from '../entity_tiled'

const MAPS_PATH = '/maps/';
const TILESETS_PATH = '/i/tilesets/';
// Атлас (~600 КБ) дольше этого - скорость ниже ~1 Мбит/с
const SLOW_IMAGE_MS = 6000;

// Файлы карт, полученные заранее (preload.js) или уже виденные: url -> разобранная карта
const mapCache = {};
const mapPending = {};


/**
 * Картинки, которые нужны карте
 */
export function mapImages(map) {
    const list = new Set();
    (map.tilesets || []).forEach((tileset) => {
        if (tileset.image) list.add(tileset.image);
        for (const j in (tileset.tiles || {})) {
            if (tileset.tiles[j].image) list.add(tileset.tiles[j].image);
        }
    });
    return [...list];
}


/**
 * Скачать карту и все ее картинки в кеш, не создавая комнаты
 * @returns {Promise}
 */
export function preloadRoomFiles(url, shouldStop) {
    return fetchMap(url).then(async (map) => {
        if (!map) return;

        // По одной картинке: на мобильной сети параллельные загрузки забивают канал сокета игры
        for (const image of mapImages(map)) {
            if (shouldStop && shouldStop()) return;

            const started = performance.now();
            await preloadImage(TILESETS_PATH + image);

            // Картинка грузилась слишком долго - канал плохой, дальше впрок не качаем
            if (performance.now() - started > SLOW_IMAGE_MS) {
                linkQuality.markBad();
                return;
            }
        }
    });
}


function fetchMap(url, retries = 3) {
    if (mapCache[url]) return Promise.resolve(mapCache[url]);
    if (mapPending[url]) return mapPending[url];

    mapPending[url] = new Promise((resolve) => {
        const attempt = (left) => {
            const req = new XMLHttpRequest();
            req.open("GET", MAPS_PATH + url, true);
            req.onreadystatechange = () => {
                if (req.readyState !== 4) return;

                let map = null;
                if (req.status === 200) {
                    try {
                        map = JSON.parse(req.responseText);
                    }
                    catch (e) {
                        log("Ошибка разбора карты");
                    }
                }

                if (map) {
                    mapCache[url] = map;
                    delete mapPending[url];
                    resolve(map);
                }
                else if (left > 0) {
                    setTimeout(() => attempt(left - 1), 1500);
                }
                else {
                    delete mapPending[url];
                    resolve(null);
                }
            };
            req.send();
        };
        attempt(retries);
    });

    return mapPending[url];
}


/**
 * @class LoadedRoom
 */
export default class {
    constructor(map){
        this.ID = map.ID;

        this.width = map.width;
        this.height = map.height;

        //Урл файла карты
        this.mapFile = map.map_file;

        this.imageManager = new ImageManager('/i/tilesets/');

        // Откуда убрать декоративные деревья, чтобы не закрывать лагерь, круг, врата и вход в пещеру
        this.clearRects = [];
        (map.teleports || []).forEach((t) => {
            const kind = t.type || '',
                w = t.width || 70,
                h = t.height || 50,
                cx = t.x + w / 2;
            if (kind === 'cave') {
                this.clearRects.push({left: cx - 150, top: t.y - 240, right: cx + 150, bottom: t.y + 80});
            }
            else if (kind === 'gate') {
                this.clearRects.push({left: cx - 110, top: t.y - 220, right: cx + 110, bottom: t.y + 70});
            }
            else if (kind === 'circle') {
                this.clearRects.push({left: t.x - 25, top: t.y - h - 55, right: t.x + w + 25, bottom: t.y + 55});
            }
            else {
                this.clearRects.push({left: cx - 100, top: t.y - h - 100, right: cx + 100, bottom: t.y + 80});
            }
        });
        (map.camps || []).forEach((c) => {
            this.clearRects.push({
                left: c.x - c.radius - 40, top: c.y - c.radius - 40,
                right: c.x + c.radius + 40, bottom: c.y + c.radius + 40,
            });
        });

        //Набор плиток для карты
        this.tiles = new TileManager();

        this.layer = {};
        this.decorLayer = {};
        this.lavaLayer = {};
        this.waterLayer = {};
        // Пещеры: маска пола для затемнения скалы и контактных теней
        this.floorMask = null;

        this.objects = [];

        this.cartoons = [];
        // Ворота пещеры (dungeon.js): закрытые рисуем решеткой, открытые не рисуем
        this.gates = (map.dungeon && map.dungeon.gates) || [];
        // Источники света (костры) для atmosphere.js
        this.lights = [];

        this.load();
    }

    load(){

        this.loadFile(this.mapFile, (map)=>{

            this.mapLoaded = true;

            this.loadMapProperties(map);

            this.loadTilesets(map);

            // Карта без картинок - сразу готова
            if (!this.imageManager.counter) this.imageManager.loaded = true;

            this.loadTiles(map);

            this.loadObjects(map);

            // Не рисуем декоративные деревья поверх входов, круга, врат и построек лагеря
            if (this.clearRects.length) {
                this.cartoons = this.cartoons.filter((tree) => !this.clearRects.some((r) =>
                    tree.x < r.right && tree.x + tree.width > r.left &&
                    tree.y - tree.height < r.bottom && tree.y > r.top));
            }
        });
    }


    loadFile(url, callback){
        fetchMap(url).then((map) => map && callback(map));
    }

    loadMapProperties(map){
        this.cols = map.width;
        this.rows = map.height;
        this.tileWidth = map.tilewidth;
        this.tileHeight = map.tileheight;
        this.width = this.cols*this.tileWidth;
        this.height = this.rows*this.tileHeight;
    }

    loadTilesets(map){

        // Плитки костров - для свечения (atmosphere.js)
        this.fireGids = new Set();

        for(let i in map.tilesets){
            let tileset = map.tilesets[i];

            const firstGid = parseInt(tileset.firstgid);
            if (/camp_fire/.test(tileset.image || '')) {
                for (let g = 0; g < tileset.tilecount; g++) this.fireGids.add(firstGid + g);
            }
            if (tileset.tiles) {
                for (let j in tileset.tiles) {
                    if (/camp_fire/.test(tileset.tiles[j].image || '')) this.fireGids.add(firstGid + parseInt(j));
                }
            }

            //Если пофайловый тип
            if(tileset.columns===0){

                for(let j in tileset.tiles){
                    let tile = tileset.tiles[j];
                    //Добавим картинку
                    let imageGid = this.imageManager.add(tile.image),
                        gid = parseInt(j) + parseInt(tileset.firstgid);
                    //Добавим плитку
                    this.tiles.add( gid,
                        new Tile({
                            gid: gid, imageGid: imageGid,
                            x: 0, y: 0,
                            width: tile.imagewidth, height: tile.imageheight
                        })
                    );
                }
            }
            //Если набор тайлов на одной картинке
            else if(tileset.columns!==0 && tileset.image){
                let imageGid = this.imageManager.add(tileset.image),
                    startGid = parseInt(tileset.firstgid),
                    tileGid = startGid;


                for (let row = 0; row < tileset.tilecount / tileset.columns; row++) {
                    for (let col = 0; col < tileset.columns; col++) {
                        //Добавим плитку

                        this.tiles.add(tileGid,
                            new Tile({
                                gid: tileGid, imageGid: imageGid,
                                x: col * tileset.tilewidth, y: row * tileset.tileheight,
                                width: tileset.tilewidth, height: tileset.tileheight
                            })
                        );

                        tileGid++;
                    }

                }


                //Добавим анимацию
                tileGid = startGid;
                for (let row = 0; row < tileset.tilecount / tileset.columns; row++) {
                    for (let col = 0; col < tileset.columns; col++) {
                        //Если есть - загрузим анимацию
                        if(
                            tileset.tiles &&
                            tileset.tiles[tileGid-startGid] &&
                            tileset.tiles[tileGid-startGid]['animation']
                        ){

                            let tile = this.tiles.get(tileGid);

                            let animation = tileset.tiles[tileGid-startGid]['animation'];

                            animation.forEach((frame)=>{
                                tile.addFrame(this.tiles.get(startGid+frame.tileid), frame.duration);
                            });

                        }

                        tileGid++;
                    }
                }

            }
        }
    }


    loadTiles(map){

        let tilelayer = map.layers.find((it)=>{
            return (it.name==="baseTiles" && it.type==="tilelayer" && it.data);
        });

        if(tilelayer){
            this.layer = {
                cols: tilelayer.width,
                rows: tilelayer.height,
                tileWidth: this.tileWidth,
                tileHeight: this.tileHeight,
                data: tilelayer.data,
            };
        }

        let decorlayer = map.layers.find((it)=>{
            return (it.name==="decor" && it.type==="tilelayer" && it.data);
        });

        if(decorlayer){
            this.decorLayer = {
                cols: decorlayer.width,
                rows: decorlayer.height,
                tileWidth: this.tileWidth,
                tileHeight: this.tileHeight,
                data: decorlayer.data,
            };
        }

        const lavalayer = map.layers.find((it) => it.name === 'lava' && it.type === 'tilelayer' && it.data);
        if (lavalayer) {
            this.lavaLayer = {
                cols: lavalayer.width,
                rows: lavalayer.height,
                tileWidth: this.tileWidth,
                tileHeight: this.tileHeight,
                data: lavalayer.data,
            };
            // Свет от лавы (как от костров)
            if (!this.lights) this.lights = [];
            for (let r = 0; r < lavalayer.height; r++) {
                for (let c = 0; c < lavalayer.width; c++) {
                    if (lavalayer.data[r * lavalayer.width + c] === 272) {
                        this.lights.push({x: (c + 1.5) * this.tileWidth, y: (r + 1.5) * this.tileHeight});
                    }
                }
            }
        }

        const waterlayer = map.layers.find((it) => it.name === 'water' && it.type === 'tilelayer' && it.data);
        if (waterlayer) {
            this.waterLayer = {
                cols: waterlayer.width,
                rows: waterlayer.height,
                tileWidth: this.tileWidth,
                tileHeight: this.tileHeight,
                data: waterlayer.data,
            };
        }

        // Маска пола по bariers (как в генераторе/валидаторе): нужна только картам пещер
        if (map.properties && map.properties.depth) this.loadFloorMask(map);
    }

    loadFloorMask(map) {
        const size = map.width,
            tw = this.tileWidth, th = this.tileHeight || this.tileHeight,
            floor = Array.from({length: size}, () => new Array(size).fill(true)),
            bariers = map.layers.find((it) => it.name === 'bariers');

        ((bariers && bariers.objects) || []).forEach((bar) => {
            const x0 = Math.floor(bar.x / tw), y0 = Math.floor(bar.y / th),
                x1 = Math.ceil((bar.x + bar.width) / tw), y1 = Math.ceil((bar.y + bar.height) / th);
            for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
                if (y >= 0 && x >= 0 && y < size && x < size) floor[y][x] = false;
            }
        });

        // Клетки лавы визуально остаются полом (лава рисуется поверх отдельным слоем)
        const lava = map.layers.find((it) => it.name === 'lava' && it.data);
        if (lava) {
            for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) {
                if (lava.data[r * size + c]) floor[r][c] = true;
            }
        }

        this.floorMask = floor;
    }

    // Тени под крупным декором пещер: id -> центр и полуоси в долях тайла
    drawDecorShadows(camera) {
        if (!this.decorLayer || !this.decorLayer.data || !this.floorMask) return;

        const shadows = {
            764: {ox: 1.0, oy: 1.82, rx: 0.78, ry: 0.22},
            860: {ox: 1.0, oy: 1.82, rx: 0.78, ry: 0.22},
            862: {ox: 0.5, oy: 1.84, rx: 0.40, ry: 0.16},
            827: {ox: 0.5, oy: 0.84, rx: 0.36, ry: 0.13},
            1019: {ox: 0.5, oy: 0.86, rx: 0.30, ry: 0.11},
            257: {ox: 0.5, oy: 0.88, rx: 0.34, ry: 0.10},
            258: {ox: 0.5, oy: 0.88, rx: 0.34, ry: 0.10},
            259: {ox: 0.5, oy: 0.88, rx: 0.34, ry: 0.10},
            398: {ox: 0.35, oy: 0.85, rx: 0.26, ry: 0.10},
            429: {ox: 0.65, oy: 0.75, rx: 0.28, ry: 0.10},
        };
        const layer = this.decorLayer,
            tw = layer.tileWidth, th = layer.tileHeight,
            size = this.floorMask.length,
            context = camera.context,
            centeredX = camera.width >= this.width,
            centeredY = camera.height >= this.height,
            offX = centeredX ? Math.floor((camera.width - this.width) / 2) : -camera.x,
            offY = centeredY ? Math.floor((camera.height - this.height) / 2) : -camera.y,
            c0 = centeredX ? 0 : Math.max(0, Math.floor(camera.x / tw) - 1),
            c1 = centeredX ? size : Math.min(size, Math.ceil((camera.x + camera.width) / tw) + 1),
            r0 = centeredY ? 0 : Math.max(0, Math.floor(camera.y / th) - 1),
            r1 = centeredY ? size : Math.min(size, Math.ceil((camera.y + camera.height) / th) + 1);

        context.save();
        context.fillStyle = 'rgba(0,0,0,0.32)';
        for (let r = r0; r < r1; r++) {
            for (let c = c0; c < c1; c++) {
                const s = shadows[layer.data[r * layer.cols + c]];
                if (!s) continue;
                context.beginPath();
                context.ellipse(offX + (c + s.ox) * tw, offY + (r + s.oy) * th, s.rx * tw, s.ry * th, 0, 0, Math.PI * 2);
                context.fill();
            }
        }
        context.restore();
    }

    // Пещера: затемнить скалу и положить контактную тень на пол у стен
    drawDungeonFx(camera) {
        if (!this.floorMask) return;

        const floor = this.floorMask,
            size = floor.length,
            tw = this.tileWidth, th = this.tileHeight,
            context = camera.context,
            centeredX = camera.width >= this.width,
            centeredY = camera.height >= this.height,
            offX = centeredX ? Math.floor((camera.width - this.width) / 2) : -camera.x,
            offY = centeredY ? Math.floor((camera.height - this.height) / 2) : -camera.y,
            c0 = centeredX ? 0 : Math.max(0, Math.floor(camera.x / tw) - 1),
            c1 = centeredX ? size : Math.min(size, Math.ceil((camera.x + camera.width) / tw) + 1),
            r0 = centeredY ? 0 : Math.max(0, Math.floor(camera.y / th) - 1),
            r1 = centeredY ? size : Math.min(size, Math.ceil((camera.y + camera.height) / th) + 1),
            edge = 12;

        context.save();

        // Затемнение толщи скалы
        context.fillStyle = 'rgba(0,0,0,0.25)';
        for (let r = r0; r < r1; r++) {
            for (let c = c0; c < c1; c++) {
                if (!floor[r][c]) context.fillRect(offX + c * tw, offY + r * th, tw, th);
            }
        }

        // Контактная тень на полу у стен
        context.fillStyle = 'rgba(0,0,0,0.38)';
        for (let r = r0; r < r1; r++) {
            for (let c = c0; c < c1; c++) {
                if (!floor[r][c]) continue;
                const x = offX + c * tw, y = offY + r * th;
                if (r === 0 || !floor[r - 1][c]) context.fillRect(x, y, tw, edge);
                if (r === size - 1 || !floor[r + 1][c]) context.fillRect(x, y + th - edge, tw, edge);
                if (c === 0 || !floor[r][c - 1]) context.fillRect(x, y, edge, th);
                if (c === size - 1 || !floor[r][c + 1]) context.fillRect(x + tw - edge, y, edge, th);
            }
        }

        context.restore();
    }

    /**
     * Грибочки всякие
     * @param ctx
     */
    loadObjects(map){

        map.layers.forEach((it)=>{
            let objectsgroup = it;
            if(it.type==="objectgroup" && it.objects){
                for(let i in objectsgroup.objects){
                    let obj = objectsgroup.objects[i];

                    let x = obj.x, y = obj.y;

                    // У объектов-плиток Tiled точка - левый нижний угол
                    if (this.fireGids && this.fireGids.has(obj.gid)) {
                        const tile = this.tiles.get(obj.gid);
                        if (tile) this.lights.push({x: x + tile.width / 2, y: y - tile.height * 0.35, kind: 'fire'});
                    }

                    if(it.name==='cartoons') {

                        this.cartoons.push(
                            new EntityTiled(this.imageManager, this.tiles.get(obj.gid), x, y)
                        );
                    }
                    //Кроме преград, популяций, меток пещер и меток декораций (lairs - для сервера)
                    else if(it.name!=='bariers' && it.name!=='populations' && it.name!=='markers' && it.name!=='lairs') {
                        this.objects.push({tileGid: obj.gid, x: x, y: y});
                    }
                }
            }
        });
    }

    draw(camera){

        //Сплошной цвет
        camera.context.save();
        camera.context.beginPath();
        camera.context.fillStyle = '#9f8e60';
        camera.context.fillRect(0, 0, camera.width, camera.height);
        camera.context.closePath();
        camera.context.restore();

        if(this.imageManager.loaded) {
            // Масштаб холста почти всегда дробный (масштаб экрана, отдаление камеры): без этого между плитками щели,
            // а сглаживание подмешивает соседние плитки из картинки набора (TODO.md, этап 10а)
            const context = camera.context;
            this.pixelScale = context.getTransform ? context.getTransform().a : 1;
            context.save();
            context.imageSmoothingEnabled = false;
            this.drawTiles(camera, this.layer);
            this.drawDungeonFx(camera);
            if (this.waterLayer && this.waterLayer.data) this.drawTiles(camera, this.waterLayer);
            if (this.lavaLayer && this.lavaLayer.data) this.drawTiles(camera, this.lavaLayer);
            this.drawDecorShadows(camera);
            this.drawTiles(camera, this.decorLayer);
            context.restore();

            this.drawGates(camera);

            this.drawObjects(camera);
        }

    }

    /**
     * Насколько загружена комната, 0..1: файл карты - первая десятая, дальше картинки
     */
    loadProgress(){
        if (!this.mapLoaded) return 0;
        if (this.imageManager.loaded) return 1;
        return 0.1 + 0.9 * this.imageManager.progress();
    }

    openGate(id){
        const gate = this.gates.find((it) => it.id === id);
        if (gate) gate.open = true;
    }

    // Закрытые ворота: темный проем с железными прутьями
    drawGates(camera){
        const context = camera.context;

        for (const gate of this.gates) {
            if (gate.open) continue;

            const x = gate.x - camera.x, y = gate.y - camera.y;
            if (x > camera.width || y > camera.height || x + gate.width < 0 || y + gate.height < 0) continue;

            context.save();
            context.fillStyle = '#2b2622';
            context.fillRect(x, y, gate.width, gate.height);
            context.strokeStyle = '#9a9a9a';
            context.lineWidth = 3;
            context.beginPath();

            const bars = gate.width > gate.height ? Math.round(gate.width / 16) : Math.round(gate.height / 16);
            for (let i = 0; i <= bars; i++) {
                if (gate.width > gate.height) {
                    context.moveTo(x + i * gate.width / bars, y);
                    context.lineTo(x + i * gate.width / bars, y + gate.height);
                } else {
                    context.moveTo(x, y + i * gate.height / bars);
                    context.lineTo(x + gate.width, y + i * gate.height / bars);
                }
            }

            context.stroke();
            context.restore();
        }
    }

    drawTiles(camera, layer){


        /**
         * Откуда куда рисуем
         */
        let
            //Определим откуда (координаты мира)
            sx = 0, sy = 0, sw = this.width, sh = this.height,
            //куда (координаты камеры) рисуем
            dx = 0, dy = 0, dw = camera.width, dh = camera.height;

        //Если ширина комнаты больше камеры
        if(camera.width < this.width) {
            //рисуем от позиции камеры на её ширину
            sx = camera.x;
            sw = camera.width;
        }
        //ширина комнаты меньше камеры
        else{
            // рисуем от 0 на ширину комнаты, центрируя комнату
            dx = Math.floor((camera.width - this.width)/2);
            dw = this.width;
        }

        if(camera.height < this.height) {
            sy = camera.y;
            sh = camera.height;
        }
        else{
            // dy = -camera.y;
            dy = Math.floor((camera.height - this.height)/2);
            dh = this.height;
        }

        /**
         * Определим участок комнаты для отрисовки (в плитках)
         */
        let
            l = Math.floor(sx/layer.tileWidth),
            t = Math.floor(sy/layer.tileHeight),
            w = Math.ceil(dw/layer.tileWidth)+2, //+2 - Чтоб наверняка
            h = Math.ceil(dh/layer.tileHeight)+2; //+2 - Чтоб наверняка

        /**
         * Отрисуем плитки, обрезая если надо
         */
        for(let i=l;i<l+w;i++){
            for(let j=t;j<t+h;j++){

                let wtx = i*layer.tileWidth,
                    wty = j*layer.tileHeight,
                    tdx = i*layer.tileWidth - camera.x,
                    tdy = j*layer.tileHeight - camera.y,
                    tw = layer.tileWidth,
                    th = layer.tileHeight,
                    tx, ty;

                if(wtx < sx){
                    let crop = sx - wtx;
                    tx = crop;
                    tdx = tdx + crop;
                    tw = tw - crop;
                }
                else{
                    tx = 0;
                }
                if(wty < sy){
                    let crop = sy - wty;
                    ty = crop;
                    tdy = tdy + crop,
                    th = th - crop;
                }
                else{
                    ty = 0;
                }

                if(wtx+layer.tileWidth > sx+sw){
                    let crop = wtx+layer.tileWidth - (sx+sw);
                    tw = tw - crop;
                }

                if(wty+layer.tileHeight > sy+sh){
                    let crop = wty+layer.tileHeight - (sy+sh);
                    th = th - crop;
                }

                if(tw>0 && th>0) {
                    this.drawTile(camera, layer, i, j, tx, ty, tw, th, tdx, tdy, tw, th);
                }

            }
        }
    }


    drawTile(camera, layer, col, row, sx, sy, sw, sh, dx, dy, dw, dh){

        let tileGid = layer.data[row*layer.cols+col],
            tile = this.tiles.get(tileGid);

        if(!tile) return;

        let image = this.imageManager.get(tile.imageGid),
            x = tile.x + sx,
            y = tile.y + sy;

        if(!image || sw <=0 || sh <=0 || dw <=0 || dh <=0) return;

        // Края - по пикселям экрана: у соседних плиток общая граница, без щелей и наложений
        const k = this.pixelScale || 1,
            left = Math.round(dx * k) / k,
            top = Math.round(dy * k) / k,
            right = Math.round((dx + dw) * k) / k,
            bottom = Math.round((dy + dh) * k) / k;

        if (right > left && bottom > top) {
            camera.context.drawImage(image, x, y, sw, sh, left, top, right - left, bottom - top);
        }
    }

    drawObjects(camera){

        if(!this.objects || this.objects instanceof Array===false) return;

        this.objects.forEach((it)=> {

            let tile = this.tiles.get(it.tileGid),
                image = this.imageManager.get(tile.imageGid),

                x = it.x,
                y = it.y - tile.height;//поправка, т.к. у объектов карты 0 снизу

            let w = tile.width, h = tile.height, sx = tile.x, sy = tile.y;


            //Только то, что в камере
            if (
                x < camera.x+camera.width &&
                x > camera.x-tile.width &&
                y < camera.y+camera.height &&
                y > camera.y-tile.height) {

                //Обрезка по границам комнаты
                if(x < 0){w += x;sx -= x;x = 0;}

                if(y < 0){h += y;sy -= y;y = 0;}

                if (x > this.width - tile.width) {w = this.width - x;}

                if (y > this.height - tile.height) {h = this.height - y;}


                x = x - camera.x;
                y = y - camera.y;

                //Обрезка по границам камеры
                if (x < 0) {w += x;sx -= x;x = 0;}

                if (y < 0) {h += y;sy -= y;y = 0;}

                if (x > camera.width - w) {w = camera.width - x;}

                if (y > camera.height - h) {h = camera.height - y;}

                /*camera.context.rect(x, y, w, h);
                camera.context.stroke();*/



                if(!image || w <=0 || h <=0) return;
                camera.context.drawImage(image, sx, sy, w, h, x, y, w, h);
            }
        });
    }
}