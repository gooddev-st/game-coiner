/******/ (() => { // webpackBootstrap
/******/ 	"use strict";
/******/ 	var __webpack_modules__ = ({

/***/ "./engine/animated_tile.js"
/*!*********************************!*\
  !*** ./engine/animated_tile.js ***!
  \*********************************/
(__unused_webpack_module, __webpack_exports__, __webpack_require__) {

__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   "default": () => (/* binding */ AnimatedTile)
/* harmony export */ });
/**
 * @class Tile - Плитка (TODO: приделать анимацию)
 */
class AnimatedTile {
  constructor(tile) {
    this.frames = [];
    this.gid = tile.gid;
    this.imageGid = tile.imageGid;
    this.width = tile.width;
    this.height = tile.height;
  }
  addFrame(tile, duration) {
    this.frames.push({
      tile: tile,
      duration: duration
    });
  }
  getFrame(id) {
    return this.frames[id];
  }
  getNextFrameID(current_id) {
    let next_id = current_id + 1;
    if (next_id >= this.frames.length || next_id < 0) {
      next_id = 0;
    }
    return next_id;
  }

  /**
   * Отрисовка
   * @param context
   * @param imageManager
   * @param x
   * @param y
   */
  draw(context, imageManager, x, y, frameID) {
    let tile = this.getFrame(frameID);
    let image = imageManager.get(tile.imageGid);

    //Обрезка отрисовки вне канвы TODO: резать по камере
    if (x + this.width > 0 && x < (context.viewWidth || context.canvas.width) && y + this.height > 0 && y < (context.viewHeight || context.canvas.height)) {
      // Рисуем кадр
      this.drawFrame(context, image, x, y, frameID);
    }
  }

  /**
   * Рисуем кадр
   * @param context
   * @param image
   * @param x
   * @param y
   * @param frameID
   */
  drawFrame(context, image, x, y, frameID) {
    if (image && this.width > 0 && this.height > 0) {
      let tile = this.getFrame(frameID);
      let sx = tile.x,
        sy = tile.y,
        sw = this.width,
        sh = this.height;
      let dx = x,
        dy = y,
        dw = this.width,
        dh = this.height;
      if (x < 0) {
        dx = 0;
        dw = this.width + x;
        sx -= Math.floor(x);
        sw = Math.floor(dw);
      }
      if (y < 0) {
        dy = 0;
        dh = this.height + y;
        sy -= Math.floor(y);
        sh = Math.floor(dh);
      }
      if (dw > (context.viewWidth || context.canvas.width) - dx) {
        dw = (context.viewWidth || context.canvas.width) - dx;
        sw = Math.floor(dw);
      }
      if (dh > (context.viewHeight || context.canvas.height) - dy) {
        dh = (context.viewHeight || context.canvas.height) - dy;
        sh = Math.floor(dh);
      }

      //Не рисуем с размером меньше или равным нулю
      if (sw > 0 && sh > 0 && dw > 0 && dh > 0) {
        context.drawImage(image, sx, sy, sw, sh, dx, dy, dw, dh);
      }
    }
  }
}

/***/ },

/***/ "./engine/image_manager.js"
/*!*********************************!*\
  !*** ./engine/image_manager.js ***!
  \*********************************/
(__unused_webpack_module, __webpack_exports__, __webpack_require__) {

__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   "default": () => (__WEBPACK_DEFAULT_EXPORT__)
/* harmony export */ });
/**
 * ImageManager
 */
/* harmony default export */ const __WEBPACK_DEFAULT_EXPORT__ = { default: (class {
  constructor(base_url) {
    this.base_url = base_url || '/i/';
    this.gidNext = 1;
    this.counter = 0;
    this.loadedCounter = 0;
    this.loaded = false;
    this.images = {};
  }
  add(url) {
    this.counter++;
    let gid = this.gidNext++;
    let image = new Image();
    let self = this;
    image.onload = function () {
      self.loadedCounter++;
      self.images[gid] = image;
      if (self.counter === self.loadedCounter) {
        self.loaded = true;
      }
    };
    image.src = this.base_url + url;
    return gid;
  }
  get(gid) {
    return this.images[gid];
  }
}) }.default;

/***/ },

/***/ "./engine/tile.js"
/*!************************!*\
  !*** ./engine/tile.js ***!
  \************************/
(__unused_webpack_module, __webpack_exports__, __webpack_require__) {

__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   "default": () => (/* binding */ Tile)
/* harmony export */ });
/**
 * @class Tile - Плитка (TODO: приделать анимацию)
 */
class Tile {
  constructor(tile) {
    this.gid = tile.gid;
    this.imageGid = tile.imageGid;
    this.x = tile.x;
    this.y = tile.y;
    this.width = tile.width;
    this.height = tile.height;
    this.frames = [];
  }

  /**
   * Добавить кадр анимации
   * @param tile
   * @param duration
   */
  addFrame(tile, duration) {
    this.frames.push({
      tile: tile,
      duration: duration
    });
  }

  /**
   * Возвращает кадр анимации
   * @param id
   * @returns {*}
   */
  getFrame(id) {
    return this.frames.length ? this.frames[id] : {
      tile: this,
      duration: 100
    };
  }

  /**
   * Возвращает номер следующего кадра анимации
   * @param current_id
   * @returns {*}
   */
  getNextFrameID(current_id) {
    let next_id = current_id + 1;
    if (next_id >= this.frames.length || next_id < 0) {
      next_id = 0;
    }
    return next_id;
  }

  /**
   * Отрисовка
   * @param context
   * @param imageManager
   * @param x
   * @param y
   * @param frameID
   */
  draw(context, imageManager, x, y, frameID) {
    let frame = this.getFrame(frameID),
      tile = frame.tile;
    let image = imageManager.get(tile.imageGid);

    //Обрезка отрисовки вне канвы TODO: резать по камере
    if (x + tile.width > 0 && x < (context.viewWidth || context.canvas.width) && y + tile.height > 0 && y < (context.viewHeight || context.canvas.height)) {
      // Рисуем кадр
      this.drawFrame(context, image, x, y, frameID);
    }
  }

  /**
   * Рисуем кадр
   * @param context
   * @param image
   * @param x
   * @param y
   * @param frameID
   */
  drawFrame(context, image, x, y, frameID) {
    let frame = this.getFrame(frameID),
      tile = frame.tile;
    if (image && this.width > 0 && this.height > 0) {
      let sx = tile.x,
        sy = tile.y,
        sw = tile.width,
        sh = tile.height;
      let dx = x,
        dy = y,
        dw = this.width,
        dh = this.height;
      if (x < 0) {
        dx = 0;
        dw = this.width + x;
        sx -= Math.floor(x);
        sw = Math.floor(dw);
      }
      if (y < 0) {
        dy = 0;
        dh = this.height + y;
        sy -= Math.floor(y);
        sh = Math.floor(dh);
      }
      if (dw > (context.viewWidth || context.canvas.width) - dx) {
        dw = (context.viewWidth || context.canvas.width) - dx;
        sw = Math.floor(dw);
      }
      if (dh > (context.viewHeight || context.canvas.height) - dy) {
        dh = (context.viewHeight || context.canvas.height) - dy;
        sh = Math.floor(dh);
      }

      //Не рисуем с размером меньше или равным нулю
      if (sw > 0 && sh > 0 && dw > 0 && dh > 0) {
        context.drawImage(image, sx, sy, sw, sh, dx, dy, dw, dh);
      }
    }
  }
}

/***/ },

/***/ "./engine/tile_manager.js"
/*!********************************!*\
  !*** ./engine/tile_manager.js ***!
  \********************************/
(__unused_webpack_module, __webpack_exports__, __webpack_require__) {

__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   "default": () => (__WEBPACK_DEFAULT_EXPORT__)
/* harmony export */ });
/**
 * TileManager
 */
/* harmony default export */ const __WEBPACK_DEFAULT_EXPORT__ = { default: (class {
  constructor() {
    this.tiles = {};
  }
  add(gid, tile) {
    this.tiles[gid] = tile;
    return gid;
  }
  get(gid) {
    return this.tiles[gid];
  }
}) }.default;

/***/ },

/***/ "./scenes/main/entity_tiled.js"
/*!*************************************!*\
  !*** ./scenes/main/entity_tiled.js ***!
  \*************************************/
(__unused_webpack_module, __webpack_exports__, __webpack_require__) {

__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   "default": () => (/* binding */ EntityTiled)
/* harmony export */ });
/* harmony import */ var _engine_animated_tile__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! ../../engine/animated_tile */ "./engine/animated_tile.js");


/**
 * @class EntityTiled
 *
 */

class EntityTiled {
  constructor(imageManager, tile, x, y) {
    this.x = x;
    this.y = y;
    this.imageManager = imageManager;
    this.tile = tile;
    this.width = this.tile.width;
    this.height = this.tile.height;
    this.lastUpdate = new Date().getTime();
    this.currentFrameID = 0;
    this.faza = 0;
  }
  animate() {
    let frame;

    //Если не анимированная - ничего не делаем
    if (!this.tile.frames.length) return;
    if (this.currentFrameID > 0) {}

    //Если начало анимации - берем нулевой кадр
    if (this.currentFrameID < 0 || this.currentFrameID >= this.tile.frames.length) {
      this.currentFrameID = 0;
      frame = this.tile.getFrame(0);
      this.faza += frame.duration;
      return;
    }

    //Получим прошедшее время
    let now = new Date().getTime(),
      step = now - this.lastUpdate;
    this.lastUpdate = now;

    //Проверим надо ли менять кадр
    this.faza -= step;
    while (this.faza < 0) {
      this.currentFrameID = this.tile.getNextFrameID(this.currentFrameID);
      frame = this.tile.getFrame(this.currentFrameID);
      if (!frame) return;
      this.faza += frame.duration;
    }
  }
  draw(camera) {
    if (!this.tile || !this.imageManager) return false;
    let x = this.x - camera.x,
      y = this.y - camera.y;

    // не рисуем вне камеры
    if (x < -this.tile.height || y < 0 || x > camera.width || y > camera.height + this.tile.height) {
      return true;
    }
    this.drawTile(camera.context, x, y);
    if (camera.isShowCollision) {
      this.drawBox(camera, x, y);
    }
  }
  drawTile(context, sx, sy) {
    let x = sx,
      y = sy - this.tile.height;
    this.tile.draw(context, this.imageManager, x, y, this.currentFrameID);
  }
  drawBox(camera, x, y) {
    //Рисуем пятно расположения
    camera.context.save();
    camera.context.beginPath();
    camera.context.fillStyle = "rgba(255,255,67,0.4)";
    camera.context.fillRect(x, y - this.height, this.width, this.height);
    camera.context.rect(x, y - this.tile.height, this.tile.width, this.tile.height);
    camera.context.stroke();
    camera.context.beginPath();
    camera.context.fillStyle = "rgba(255,0,0,0.8)";
    camera.context.arc(x, y, 2, 0, Math.PI * 2);
    camera.context.fill();
    camera.context.restore();
  }
}

/***/ },

/***/ "./scenes/main/rooms/loadedroom.js"
/*!*****************************************!*\
  !*** ./scenes/main/rooms/loadedroom.js ***!
  \*****************************************/
(__unused_webpack_module, __webpack_exports__, __webpack_require__) {

__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   "default": () => (__WEBPACK_DEFAULT_EXPORT__)
/* harmony export */ });
/* harmony import */ var _engine_image_manager__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! ../../../engine/image_manager */ "./engine/image_manager.js");
/* harmony import */ var _engine_tile_manager__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(/*! ../../../engine/tile_manager */ "./engine/tile_manager.js");
/* harmony import */ var _engine_tile__WEBPACK_IMPORTED_MODULE_2__ = __webpack_require__(/*! ../../../engine/tile */ "./engine/tile.js");
/* harmony import */ var _engine_animated_tile__WEBPACK_IMPORTED_MODULE_3__ = __webpack_require__(/*! ../../../engine/animated_tile */ "./engine/animated_tile.js");
/* harmony import */ var _entity_tiled__WEBPACK_IMPORTED_MODULE_4__ = __webpack_require__(/*! ../entity_tiled */ "./scenes/main/entity_tiled.js");
/**
 * Загружаемая комнаа
 */







/**
 * @class LoadedRoom
 */
/* harmony default export */ const __WEBPACK_DEFAULT_EXPORT__ = { default: (class {
  constructor(map) {
    this.ID = map.ID;
    this.width = map.width;
    this.height = map.height;

    //Урл файла карты
    this.mapFile = map.map_file;
    this.imageManager = new _engine_image_manager__WEBPACK_IMPORTED_MODULE_0__["default"]('/i/tilesets/');

    //Набор плиток для карты
    this.tiles = new _engine_tile_manager__WEBPACK_IMPORTED_MODULE_1__["default"]();
    this.layer = {};
    this.decorLayer = {};
    this.objects = [];
    this.cartoons = [];
    this.load();
  }
  load() {
    this.loadFile(this.mapFile, map => {
      this.loadMapProperties(map);
      this.loadTilesets(map);
      this.loadTiles(map);
      this.loadObjects(map);
    });
  }
  loadFile(url, callback) {
    let req = new XMLHttpRequest();
    const path = '/maps/';
    req.open("GET", path + url, true);
    req.onreadystatechange = function () {
      if (req.readyState === 4 && this.status === 200) {
        let map;
        try {
          map = JSON.parse(req.responseText);
        } catch (e) {
          log("Ошибка разбора карты");
          return false;
        }
        callback(map);
      }
    };
    req.send();
  }
  loadMapProperties(map) {
    this.cols = map.width;
    this.rows = map.height;
    this.tileWidth = map.tilewidth;
    this.tileHeight = map.tileheight;
    this.width = this.cols * this.tileWidth;
    this.height = this.rows * this.tileHeight;
  }
  loadTilesets(map) {
    for (let i in map.tilesets) {
      let tileset = map.tilesets[i];

      //Если пофайловый тип
      if (tileset.columns === 0) {
        for (let j in tileset.tiles) {
          let tile = tileset.tiles[j];
          //Добавим картинку
          let imageGid = this.imageManager.add(tile.image),
            gid = parseInt(j) + parseInt(tileset.firstgid);
          //Добавим плитку
          this.tiles.add(gid, new _engine_tile__WEBPACK_IMPORTED_MODULE_2__["default"]({
            gid: gid,
            imageGid: imageGid,
            x: 0,
            y: 0,
            width: tile.imagewidth,
            height: tile.imageheight
          }));
        }
      }
      //Если набор тайлов на одной картинке
      else if (tileset.columns !== 0 && tileset.image) {
        let imageGid = this.imageManager.add(tileset.image),
          startGid = parseInt(tileset.firstgid),
          tileGid = startGid;
        for (let row = 0; row < tileset.tilecount / tileset.columns; row++) {
          for (let col = 0; col < tileset.columns; col++) {
            //Добавим плитку

            this.tiles.add(tileGid, new _engine_tile__WEBPACK_IMPORTED_MODULE_2__["default"]({
              gid: tileGid,
              imageGid: imageGid,
              x: col * tileset.tilewidth,
              y: row * tileset.tileheight,
              width: tileset.tilewidth,
              height: tileset.tileheight
            }));
            tileGid++;
          }
        }

        //Добавим анимацию
        tileGid = startGid;
        for (let row = 0; row < tileset.tilecount / tileset.columns; row++) {
          for (let col = 0; col < tileset.columns; col++) {
            //Если есть - загрузим анимацию
            if (tileset.tiles && tileset.tiles[tileGid - startGid] && tileset.tiles[tileGid - startGid]['animation']) {
              let tile = this.tiles.get(tileGid);
              let animation = tileset.tiles[tileGid - startGid]['animation'];
              animation.forEach(frame => {
                tile.addFrame(this.tiles.get(startGid + frame.tileid), frame.duration);
              });
            }
            tileGid++;
          }
        }
      }
    }
  }
  loadTiles(map) {
    let tilelayer = map.layers.find(it => {
      return it.name === "baseTiles" && it.type === "tilelayer" && it.data;
    });
    if (tilelayer) {
      this.layer = {
        cols: tilelayer.width,
        rows: tilelayer.height,
        tileWidth: this.tileWidth,
        tileHeight: this.tileHeight,
        data: tilelayer.data
      };
    }
    let decorlayer = map.layers.find(it => {
      return it.name === "decor" && it.type === "tilelayer" && it.data;
    });
    if (decorlayer) {
      this.decorLayer = {
        cols: decorlayer.width,
        rows: decorlayer.height,
        tileWidth: this.tileWidth,
        tileHeight: this.tileHeight,
        data: decorlayer.data
      };
    }
  }

  /**
   * Грибочки всякие
   * @param ctx
   */
  loadObjects(map) {
    map.layers.forEach(it => {
      let objectsgroup = it;
      if (it.type === "objectgroup" && it.objects) {
        for (let i in objectsgroup.objects) {
          let obj = objectsgroup.objects[i];
          let x = obj.x,
            y = obj.y;
          if (it.name === 'cartoons') {
            this.cartoons.push(new _entity_tiled__WEBPACK_IMPORTED_MODULE_4__["default"](this.imageManager, this.tiles.get(obj.gid), x, y));
          }
          //Кроме преград и популяций
          else if (it.name !== 'bariers' && it.name !== 'populations') {
            this.objects.push({
              tileGid: obj.gid,
              x: x,
              y: y
            });
          }
        }
      }
    });
  }
  draw(camera) {
    //Сплошной цвет
    camera.context.save();
    camera.context.beginPath();
    camera.context.fillStyle = '#9f8e60';
    camera.context.fillRect(0, 0, camera.width, camera.height);
    camera.context.closePath();
    camera.context.restore();
    if (this.imageManager.loaded) {
      this.drawTiles(camera, this.layer);
      this.drawTiles(camera, this.decorLayer);
      this.drawObjects(camera);
    }
  }
  drawTiles(camera, layer) {
    /**
     * Откуда куда рисуем
     */
    let
      //Определим откуда (координаты мира)
      sx = 0,
      sy = 0,
      sw = this.width,
      sh = this.height,
      //куда (координаты камеры) рисуем
      dx = 0,
      dy = 0,
      dw = camera.width,
      dh = camera.height;

    //Если ширина комнаты больше камеры
    if (camera.width < this.width) {
      //рисуем от позиции камеры на её ширину
      sx = camera.x;
      sw = camera.width;
    }
    //ширина комнаты меньше камеры
    else {
      // рисуем от 0 на ширину комнаты, центрируя комнату
      dx = Math.floor((camera.width - this.width) / 2);
      dw = this.width;
    }
    if (camera.height < this.height) {
      sy = camera.y;
      sh = camera.height;
    } else {
      // dy = -camera.y;
      dy = Math.floor((camera.height - this.height) / 2);
      dh = this.height;
    }

    /**
     * Определим участок комнаты для отрисовки (в плитках)
     */
    let l = Math.floor(sx / layer.tileWidth),
      t = Math.floor(sy / layer.tileHeight),
      w = Math.ceil(dw / layer.tileWidth) + 2,
      //+2 - Чтоб наверняка
      h = Math.ceil(dh / layer.tileHeight) + 2; //+2 - Чтоб наверняка

    /**
     * Отрисуем плитки, обрезая если надо
     */
    for (let i = l; i < l + w; i++) {
      for (let j = t; j < t + h; j++) {
        let wtx = i * layer.tileWidth,
          wty = j * layer.tileHeight,
          tdx = i * layer.tileWidth - camera.x,
          tdy = j * layer.tileHeight - camera.y,
          tw = layer.tileWidth,
          th = layer.tileHeight,
          tx,
          ty;
        if (wtx < sx) {
          let crop = sx - wtx;
          tx = crop;
          tdx = tdx + crop;
          tw = tw - crop;
        } else {
          tx = 0;
        }
        if (wty < sy) {
          let crop = sy - wty;
          ty = crop;
          tdy = tdy + crop, th = th - crop;
        } else {
          ty = 0;
        }
        if (wtx + layer.tileWidth > sx + sw) {
          let crop = wtx + layer.tileWidth - (sx + sw);
          tw = tw - crop;
        }
        if (wty + layer.tileHeight > sy + sh) {
          let crop = wty + layer.tileHeight - (sy + sh);
          th = th - crop;
        }
        if (tw > 0 && th > 0) {
          this.drawTile(camera, layer, i, j, tx, ty, tw, th, tdx, tdy, tw, th);
        }
      }
    }
  }
  drawTile(camera, layer, col, row, sx, sy, sw, sh, dx, dy, dw, dh) {
    let tileGid = layer.data[row * layer.cols + col],
      tile = this.tiles.get(tileGid);
    if (!tile) return;
    let image = this.imageManager.get(tile.imageGid),
      x = tile.x + sx,
      y = tile.y + sy;
    if (!image || sw <= 0 || sh <= 0 || dw <= 0 || dh <= 0) return;
    camera.context.drawImage(image, x, y, sw, sh, dx, dy, dw, dh);
  }
  drawObjects(camera) {
    if (!this.objects || this.objects instanceof Array === false) return;
    this.objects.forEach(it => {
      let tile = this.tiles.get(it.tileGid),
        image = this.imageManager.get(tile.imageGid),
        x = it.x,
        y = it.y - tile.height; //поправка, т.к. у объектов карты 0 снизу

      let w = tile.width,
        h = tile.height,
        sx = tile.x,
        sy = tile.y;

      //Только то, что в камере
      if (x < camera.x + camera.width && x > camera.x - tile.width && y < camera.y + camera.height && y > camera.y - tile.height) {
        //Обрезка по границам комнаты
        if (x < 0) {
          w += x;
          sx -= x;
          x = 0;
        }
        if (y < 0) {
          h += y;
          sy -= y;
          y = 0;
        }
        if (x > this.width - tile.width) {
          w = this.width - x;
        }
        if (y > this.height - tile.height) {
          h = this.height - y;
        }
        x = x - camera.x;
        y = y - camera.y;

        //Обрезка по границам камеры
        if (x < 0) {
          w += x;
          sx -= x;
          x = 0;
        }
        if (y < 0) {
          h += y;
          sy -= y;
          y = 0;
        }
        if (x > camera.width - w) {
          w = camera.width - x;
        }
        if (y > camera.height - h) {
          h = camera.height - y;
        }

        /*camera.context.rect(x, y, w, h);
        camera.context.stroke();*/

        if (!image || w <= 0 || h <= 0) return;
        camera.context.drawImage(image, sx, sy, w, h, x, y, w, h);
      }
    });
  }
}) }.default;

/***/ }

/******/ 	});
/************************************************************************/
/******/ 	// The module cache
/******/ 	const __webpack_module_cache__ = {};
/******/ 	
/******/ 	// The require function
/******/ 	function __webpack_require__(moduleId) {
/******/ 		// Check if module is in cache
/******/ 		const cachedModule = __webpack_module_cache__[moduleId];
/******/ 		if (cachedModule !== undefined) {
/******/ 			return cachedModule.exports;
/******/ 		}
/******/ 		// Create a new module (and put it into the cache)
/******/ 		const module = __webpack_module_cache__[moduleId] = {
/******/ 			// no module.id needed
/******/ 			// no module.loaded needed
/******/ 			exports: {}
/******/ 		};
/******/ 	
/******/ 		// Execute the module function
/******/ 		if (!(moduleId in __webpack_modules__)) {
/******/ 			delete __webpack_module_cache__[moduleId];
/******/ 			const e = new Error("Cannot find module '" + moduleId + "'");
/******/ 			e.code = 'MODULE_NOT_FOUND';
/******/ 			throw e;
/******/ 		}
/******/ 		__webpack_modules__[moduleId](module, module.exports, __webpack_require__);
/******/ 	
/******/ 		// Return the exports of the module
/******/ 		return module.exports;
/******/ 	}
/******/ 	
/************************************************************************/
/******/ 	/* webpack/runtime/define property getters */
/******/ 	// define getter/value functions for harmony exports
/******/ 	__webpack_require__.d = (exports, definition) => {
/******/ 		for(var key in definition) {
/******/ 			if(__webpack_require__.o(definition, key) && !__webpack_require__.o(exports, key)) {
/******/ 				Object.defineProperty(exports, key, { enumerable: true, get: definition[key] });
/******/ 			}
/******/ 		}
/******/ 	};
/******/ 	
/******/ 	/* webpack/runtime/hasOwnProperty shorthand */
/******/ 	__webpack_require__.o = (obj, prop) => (Object.prototype.hasOwnProperty.call(obj, prop));
/******/ 	
/******/ 	/* webpack/runtime/make namespace object */
/******/ 	// define __esModule on exports
/******/ 	__webpack_require__.r = (exports) => {
/******/ 		Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });
/******/ 		Object.defineProperty(exports, '__esModule', { value: true });
/******/ 	};
/******/ 	
/************************************************************************/
let __webpack_exports__ = {};
// This entry needs to be wrapped in an IIFE because it needs to be isolated against other modules in the chunk.
(() => {
/*!***************************!*\
  !*** ./minimap-render.js ***!
  \***************************/
__webpack_require__.r(__webpack_exports__);
/* harmony import */ var _scenes_main_rooms_loadedroom__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! ./scenes/main/rooms/loadedroom */ "./scenes/main/rooms/loadedroom.js");
/**
 * Страница для tools/minimap: рисует загружаемую карту целиком в уменьшенный canvas той же отрисовкой, что в игре,
 * и кладет PNG в атрибут data-png тела страницы
 */

const SIZE = 600,
  // px по большей стороне
  WAIT = 20000;
const map = new URLSearchParams(location.search).get('map'),
  room = new _scenes_main_rooms_loadedroom__WEBPACK_IMPORTED_MODULE_0__["default"]({
    ID: map,
    map_file: map
  }),
  started = Date.now();
(function wait() {
  const ready = room.layer.data && room.imageManager.loaded;
  if (!ready && Date.now() - started < WAIT) {
    setTimeout(wait, 50);
    return;
  }
  const scale = SIZE / Math.max(room.width, room.height),
    canvas = document.createElement('canvas'),
    context = canvas.getContext('2d');
  canvas.width = Math.round(room.width * scale);
  canvas.height = Math.round(room.height * scale);
  context.imageSmoothingQuality = 'high';
  context.scale(scale, scale);
  room.draw({
    x: 0,
    y: 0,
    width: room.width,
    height: room.height,
    context
  });
  document.body.setAttribute('data-png', canvas.toDataURL('image/png'));
  document.title = ready ? 'done' : 'timeout';
})();
})();

/******/ })()
;
//# sourceMappingURL=data:application/json;charset=utf-8;base64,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TSxFQUFFLElBQUksQ0FBQyxVQUFVLENBQUM7TUFFdkMsSUFBSSxDQUFDLFdBQVcsQ0FBQyxNQUFNLENBQUM7SUFDNUI7RUFFSjtFQUVBLFNBQVMsQ0FBQyxNQUFNLEVBQUUsS0FBSyxFQUFDO0lBR3BCO0FBQ1I7QUFDQTtJQUNRO01BQ0k7TUFDQSxFQUFFLEdBQUcsQ0FBQztNQUFFLEVBQUUsR0FBRyxDQUFDO01BQUUsRUFBRSxHQUFHLElBQUksQ0FBQyxLQUFLO01BQUUsRUFBRSxHQUFHLElBQUksQ0FBQyxNQUFNO01BQ2pEO01BQ0EsRUFBRSxHQUFHLENBQUM7TUFBRSxFQUFFLEdBQUcsQ0FBQztNQUFFLEVBQUUsR0FBRyxNQUFNLENBQUMsS0FBSztNQUFFLEVBQUUsR0FBRyxNQUFNLENBQUMsTUFBTTs7SUFFekQ7SUFDQSxJQUFHLE1BQU0sQ0FBQyxLQUFLLEdBQUcsSUFBSSxDQUFDLEtBQUssRUFBRTtNQUMxQjtNQUNBLEVBQUUsR0FBRyxNQUFNLENBQUMsQ0FBQztNQUNiLEVBQUUsR0FBRyxNQUFNLENBQUMsS0FBSztJQUNyQjtJQUNBO0lBQUEsS0FDSTtNQUNBO01BQ0EsRUFBRSxHQUFHLElBQUksQ0FBQyxLQUFLLENBQUMsQ0FBQyxNQUFNLENBQUMsS0FBSyxHQUFHLElBQUksQ0FBQyxLQUFLLElBQUUsQ0FBQyxDQUFDO01BQzlDLEVBQUUsR0FBRyxJQUFJLENBQUMsS0FBSztJQUNuQjtJQUVBLElBQUcsTUFBTSxDQUFDLE1BQU0sR0FBRyxJQUFJLENBQUMsTUFBTSxFQUFFO01BQzVCLEVBQUUsR0FBRyxNQUFNLENBQUMsQ0FBQztNQUNiLEVBQUUsR0FBRyxNQUFNLENBQUMsTUFBTTtJQUN0QixDQUFDLE1BQ0c7TUFDQTtNQUNBLEVBQUUsR0FBRyxJQUFJLENBQUMsS0FBSyxDQUFDLENBQUMsTUFBTSxDQUFDLE1BQU0sR0FBRyxJQUFJLENBQUMsTUFBTSxJQUFFLENBQUMsQ0FBQztNQUNoRCxFQUFFLEdBQUcsSUFBSSxDQUFDLE1BQU07SUFDcEI7O0lBRUE7QUFDUjtBQUNBO0lBQ1EsSUFDSSxDQUFDLEdBQUcsSUFBSSxDQUFDLEtBQUssQ0FBQyxFQUFFLEdBQUMsS0FBSyxDQUFDLFNBQVMsQ0FBQztNQUNsQyxDQUFDLEdBQUcsSUFBSSxDQUFDLEtBQUssQ0FBQyxFQUFFLEdBQUMsS0FBSyxDQUFDLFVBQVUsQ0FBQztNQUNuQyxDQUFDLEdBQUcsSUFBSSxDQUFDLElBQUksQ0FBQyxFQUFFLEdBQUMsS0FBSyxDQUFDLFNBQVMsQ0FBQyxHQUFDLENBQUM7TUFBRTtNQUNyQyxDQUFDLEdBQUcsSUFBSSxDQUFDLElBQUksQ0FBQyxFQUFFLEdBQUMsS0FBSyxDQUFDLFVBQVUsQ0FBQyxHQUFDLENBQUMsQ0FBQyxDQUFDOztJQUUxQztBQUNSO0FBQ0E7SUFDUSxLQUFJLElBQUksQ0FBQyxHQUFDLENBQUMsRUFBQyxDQUFDLEdBQUMsQ0FBQyxHQUFDLENBQUMsRUFBQyxDQUFDLEVBQUUsRUFBQztNQUNsQixLQUFJLElBQUksQ0FBQyxHQUFDLENBQUMsRUFBQyxDQUFDLEdBQUMsQ0FBQyxHQUFDLENBQUMsRUFBQyxDQUFDLEVBQUUsRUFBQztRQUVsQixJQUFJLEdBQUcsR0FBRyxDQUFDLEdBQUMsS0FBSyxDQUFDLFNBQVM7VUFDdkIsR0FBRyxHQUFHLENBQUMsR0FBQyxLQUFLLENBQUMsVUFBVTtVQUN4QixHQUFHLEdBQUcsQ0FBQyxHQUFDLEtBQUssQ0FBQyxTQUFTLEdBQUcsTUFBTSxDQUFDLENBQUM7VUFDbEMsR0FBRyxHQUFHLENBQUMsR0FBQyxLQUFLLENBQUMsVUFBVSxHQUFHLE1BQU0sQ0FBQyxDQUFDO1VBQ25DLEVBQUUsR0FBRyxLQUFLLENBQUMsU0FBUztVQUNwQixFQUFFLEdBQUcsS0FBSyxDQUFDLFVBQVU7VUFDckIsRUFBRTtVQUFFLEVBQUU7UUFFVixJQUFHLEdBQUcsR0FBRyxFQUFFLEVBQUM7VUFDUixJQUFJLElBQUksR0FBRyxFQUFFLEdBQUcsR0FBRztVQUNuQixFQUFFLEdBQUcsSUFBSTtVQUNULEdBQUcsR0FBRyxHQUFHLEdBQUcsSUFBSTtVQUNoQixFQUFFLEdBQUcsRUFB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QUFDLEdBQUcsRUFBRSxDQUFDLENBQUMsR0FBRyxJQUFJLENBQUMsTUFBTSxDQUFDOztNQUUzQixJQUFJLENBQUMsR0FBRyxJQUFJLENBQUMsS0FBSztRQUFFLENBQUMsR0FBRyxJQUFJLENBQUMsTUFBTTtRQUFFLEVBQUUsR0FBRyxJQUFJLENBQUMsQ0FBQztRQUFFLEVBQUUsR0FBRyxJQUFJLENBQUMsQ0FBQzs7TUFHN0Q7TUFDQSxJQUNJLENBQUMsR0FBRyxNQUFNLENBQUMsQ0FBQyxHQUFDLE1BQU0sQ0FBQyxLQUFLLElBQ3pCLENBQUMsR0FBRyxNQUFNLENBQUMsQ0FBQyxHQUFDLElBQUksQ0FBQyxLQUFLLElBQ3ZCLENBQUMsR0FBRyxNQUFNLENBQUMsQ0FBQyxHQUFDLE1BQU0sQ0FBQyxNQUFNLElBQzFCLENBQUMsR0FBRyxNQUFNLENBQUMsQ0FBQyxHQUFDLElBQUksQ0FBQyxNQUFNLEVBQUU7UUFFMUI7UUFDQSxJQUFHLENBQUMsR0FBRyxDQUFDLEVBQUM7VUFBQyxDQUFDLElBQUksQ0FBQztVQUFDLEVBQUUsSUFBSSxDQUFDO1VBQUMsQ0FBQyxHQUFHLENBQUM7UUFBQztRQUUvQixJQUFHLENBQUMsR0FBRyxDQUFDLEVBQUM7VUFBQyxDQUFDLElBQUksQ0FBQztVQUFDLEVBQUUsSUFBSSxDQUFDO1VBQUMsQ0FBQyxHQUFHLENBQUM7UUFBQztRQUUvQixJQUFJLENBQUMsR0FBRyxJQUFJLENBQUMsS0FBSyxHQUFHLElBQUksQ0FBQyxLQUFLLEVBQUU7VUFBQyxDQUFDLEdBQUcsSUFBSSxDQUFDLEtBQUssR0FBRyxDQUFDO1FBQUM7UUFFckQsSUFBSSxDQUFDLEdBQUcsSUFBSSxDQUFDLE1BQU0sR0FBRyxJQUFJLENBQUMsTUFBTSxFQUFFO1VBQUMsQ0FBQyxHQUFHLElBQUksQ0FBQyxNQUFNLEdBQUcsQ0FBQztRQUFDO1FBR3hELENBQUMsR0FBRyxDQUFDLEdBQUcsTUFBTSxDQUFDLENBQUM7UUFDaEIsQ0FBQyxHQUFHLENBQUMsR0FBRyxNQUFNLENBQUMsQ0FBQzs7UUFFaEI7UUFDQSxJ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LEtBQUssQ0FBQztFQUMzQixJQUFJLENBQUMsSUFBSSxDQUFDO0lBQUMsQ0FBQyxFQUFFLENBQUM7SUFBRSxDQUFDLEVBQUUsQ0FBQztJQUFFLEtBQUssRUFBRSxJQUFJLENBQUMsS0FBSztJQUFFLE1BQU0sRUFBRSxJQUFJLENBQUMsTUFBTTtJQUFFO0VBQU8sQ0FBQyxDQUFDO0VBRXhFLFFBQVEsQ0FBQyxJQUFJLENBQUMsWUFBWSxDQUFDLFVBQVUsRUFBRSxNQUFNLENBQUMsU0FBUyxDQUFDLFdBQVcsQ0FBQyxDQUFDO0VBQ3JFLFFBQVEsQ0FBQyxLQUFLLEdBQUcsS0FBSyxHQUFHLE1BQU0sR0FBRyxTQUFTO0FBQy9DLENBQUMsRUFBRSxDQUFDLEMiLCJzb3VyY2VzIjpbIndlYnBhY2s6Ly8yLy4vZW5naW5lL2FuaW1hdGVkX3RpbGUuanMiLCJ3ZWJwYWNrOi8vMi8uL2VuZ2luZS9pbWFnZV9tYW5hZ2VyLmpzIiwid2VicGFjazovLzIvLi9lbmdpbmUvdGlsZS5qcyIsIndlYnBhY2s6Ly8yLy4vZW5naW5lL3RpbGVfbWFuYWdlci5qcyIsIndlYnBhY2s6Ly8yLy4vc2NlbmVzL21haW4vZW50aXR5X3RpbGVkLmpzIiwid2VicGFjazovLzIvLi9zY2VuZXMvbWFpbi9yb29tcy9sb2FkZWRyb29tLmpzIiwid2VicGFjazovLzIvd2VicGFjay9ib290c3RyYXAiLCJ3ZWJwYWNrOi8vMi93ZWJwYWNrL3J1bnRpbWUvZGVmaW5lIHByb3BlcnR5IGdldHRlcnMiLCJ3ZWJwYWNrOi8vMi93ZWJwYWNrL3J1bnRpbWUvaGFzT3duUHJvcGVydHkgc2hvcnRoYW5kIiwid2VicGFjazovLzIvd2VicGFjay9ydW50aW1lL21ha2UgbmFtZXNwYWNlIG9iamVjdCIsIndlYnBhY2s6Ly8yLy4vbWluaW1hcC1yZW5kZXIuanMiXSwic291cmNlc0NvbnRlbnQiOlsiLyoqXG4gKiBAY2xhc3MgVGlsZSAtINCf0LvQuNGC0LrQsCAoVE9ETzog0L/RgNC40LTQtdC70LDRgtGMINCw0L3QuNC80LDRhtC40Y4pXG4gKi9cbmV4cG9ydCBkZWZhdWx0IGNsYXNzIEFuaW1hdGVkVGlsZXtcblxuICAgIGNvbnN0cnVjdG9yKHRpbGUpe1xuXG4gICAgICAgIHRoaXMuZnJhbWVzID0gW107XG5cbiAgICAgICAgdGhpcy5naWQgPSB0aWxlLmdpZDtcbiAgICAgICAgdGhpcy5pbWFnZUdpZCA9IHRpbGUuaW1hZ2VHaWQ7XG5cbiAgICAgICAgdGhpcy53aWR0aCA9IHRpbGUud2lkdGg7XG4gICAgICAgIHRoaXMuaGVpZ2h0ID0gdGlsZS5oZWlnaHQ7XG4gICAgfVxuXG5cbiAgICBhZGRGcmFtZSh0aWxlLCBkdXJhdGlvbil7XG4gICAgICAgIHRoaXMuZnJhbWVzLnB1c2goe3RpbGU6IHRpbGUsIGR1cmF0aW9uOiBkdXJhdGlvbn0pO1xuICAgIH1cblxuXG4gICAgZ2V0RnJhbWUoaWQpe1xuICAgICAgICByZXR1cm4gdGhpcy5mcmFtZXNbaWRdO1xuICAgIH1cblxuXG4gICAgZ2V0TmV4dEZyYW1lSUQoY3VycmVudF9pZCl7XG4gICAgICAgIGxldCBuZXh0X2lkID0gY3VycmVudF9pZCArIDE7XG4gICAgICAgIGlmKG5leHRfaWQgPj0gdGhpcy5mcmFtZXMubGVuZ3RoIHx8IG5leHRfaWQgPCAwKXtcbiAgICAgICAgICAgIG5leHRfaWQgPSAwO1xuICAgICAgICB9XG4gICAgICAgIHJldHVybiBuZXh0X2lkO1xuICAgIH1cblxuXG4gICAgLyoqXG4gICAgICog0J7RgtGA0LjRgdC+0LLQutCwXG4gICAgICogQHBhcmFtIGNvbnRleHRcbiAgICAgKiBAcGFyYW0gaW1hZ2VNYW5hZ2VyXG4gICAgICogQHBhcmFtIHhcbiAgICAgKiBAcGFyYW0geVxuICAgICAqL1xuICAgIGRyYXcoY29udGV4dCwgaW1hZ2VNYW5hZ2VyLCB4LCB5LCBmcmFtZUlEKXtcblxuICAgICAgICBsZXQgdGlsZSA9IHRoaXMuZ2V0RnJhbWUoZnJhbWVJRCk7XG5cbiAgICAgICAgbGV0IGltYWdlID0gaW1hZ2VNYW5hZ2VyLmdldCh0aWxlLmltYWdlR2lkKTtcblxuICAgICAgICAvL9Ce0LHRgNC10LfQutCwINC+0YLRgNC40YHQvtCy0LrQuCDQstC90LUg0LrQsNC90LLRiyBUT0RPOiDRgNC10LfQsNGC0Ywg0L/QviDQutCw0LzQtdGA0LVcbiAgICAgICAgaWYoXG4gICAgICAgICAgICB4ICsgdGhpcy53aWR0aCA+IDAgJiZcbiAgICAgICAgICAgIHggPCAoY29udGV4dC52aWV3V2lkdGggfHwgY29udGV4dC5jYW52YXMud2lkdGgpICYmXG4gICAgICAgICAgICB5ICsgdGhpcy5oZWlnaHQgPiAwICYmXG4gICAgICAgICAgICB5IDwgKGNvbnRleHQudmlld0hlaWdodCB8fCBjb250ZXh0LmNhbnZhcy5oZWlnaHQpXG4gICAgICAgICkge1xuXG5cbiAgICAgICAgICAgIC8vINCg0LjRgdGD0LXQvCDQutCw0LTRgFxuICAgICAgICAgICAgdGhpcy5kcmF3RnJhbWUoXG4gICAgICAgICAgICAgICAgY29udGV4dCxcbiAgICAgICAgICAgICAgICBpbWFnZSxcbiAgICAgICAgICAgICAgICB4LFxuICAgICAgICAgICAgICAgIHksXG4gICAgICAgICAgICAgICAgZnJhbWVJRFxuICAgICAgICAgICAgKTtcbiAgICAgICAgfVxuICAgIH1cblxuXG4gICAgLyoqXG4gICAgICog0KDQuNGB0YPQtdC8INC60LDQtNGAXG4gICAgICogQHBhcmFtIGNvbnRleHRcbiAgICAgKiBAcGFyYW0gaW1hZ2VcbiAgICAgKiBAcGFyYW0geFxuICAgICAqIEBwYXJhbSB5XG4gICAgICogQHBhcmFtIGZyYW1lSURcbiAgICAgKi9cbiAgICBkcmF3RnJhbWUoY29udGV4dCwgaW1hZ2UsIHgsIHksIGZyYW1lSUQpe1xuXG4gICAgICAgIGlmKGltYWdlICYmIHRoaXMud2lkdGg+MCAmJiB0aGlzLmhlaWdodD4wKSB7XG5cbiAgICAgICAgICAgIGxldCB0aWxlID0gdGhpcy5nZXRGcmFtZShmcmFtZUlEKTtcblxuICAgICAgICAgICAgbGV0IHN4ID0gdGlsZS54LCBzeSA9IHRpbGUueSwgc3cgPSB0aGlzLndpZHRoLCBzaCA9IHRoaXMuaGVpZ2h0O1xuICAgICAgICAgICAgbGV0IGR4ID0geCwgZHkgPSB5LCBkdyA9IHRoaXMud2lkdGgsIGRoID0gdGhpcy5oZWlnaHQ7XG5cbiAgICAgICAgICAgIGlmICh4IDwgMCkge1xuICAgICAgICAgICAgICAgIGR4ID0gMDtcbiAgICAgICAgICAgICAgICBkdyA9IHRoaXMud2lkdGggKyB4O1xuICAgICAgICAgICAgICAgIHN4IC09IE1hdGguZmxvb3IoeCk7XG4gICAgICAgICAgICAgICAgc3cgPSBNYXRoLmZsb29yKGR3KTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgICAgIGlmICh5IDwgMCkge1xuICAgICAgICAgICAgICAgIGR5ID0gMDtcbiAgICAgICAgICAgICAgICBkaCA9IHRoaXMuaGVpZ2h0ICsgeTtcbiAgICAgICAgICAgICAgICBzeSAtPSBNYXRoLmZsb29yKHkpO1xuICAgICAgICAgICAgICAgIHNoID0gTWF0aC5mbG9vcihkaCk7XG4gICAgICAgICAgICB9XG5cbiAgICAgICAgICAgIGlmIChkdyA+IChjb250ZXh0LnZpZXdXaWR0aCB8fCBjb250ZXh0LmNhbnZhcy53aWR0aCkgLSBkeCkge1xuICAgICAgICAgICAgICAgIGR3ID0gKGNvbnRleHQudmlld1dpZHRoIHx8IGNvbnRleHQuY2FudmFzLndpZHRoKSAtIGR4O1xuICAgICAgICAgICAgICAgIHN3ID0gTWF0aC5mbG9vcihkdyk7XG4gICAgICAgICAgICB9XG5cbiAgICAgICAgICAgIGlmIChkaCA+IChjb250ZXh0LnZpZXdIZWlnaHQgfHwgY29udGV4dC5jYW52YXMuaGVpZ2h0KSAtIGR5KSB7XG4gICAgICAgICAgICAgICAgZGggPSAoY29udGV4dC52aWV3SGVpZ2h0IHx8IGNvbnRleHQuY2FudmFzLmhlaWdodCkgLSBkeTtcbiAgICAgICAgICAgICAgICBzaCA9IE1hdGguZmxvb3IoZGgpO1xuICAgICAgICAgICAgfVxuXG4gICAgICAgICAgICAvL9Cd0LUg0YDQuNGB0YPQtdC8INGBINGA0LDQt9C80LXRgNC+0Lwg0LzQtdC90YzRiNC1INC40LvQuCDRgNCw0LLQvdGL0Lwg0L3Rg9C70Y5cbiAgICAgICAgICAgIGlmKHN3PjAmJnNoPjAmJmR3PjAmJmRoPjApIHtcblxuICAgICAgICAgICAgICAgIGNvbnRleHQuZHJhd0ltYWdlKFxuICAgICAgICAgICAgICAgICAgICBpbWFnZSxcbiAgICAgICAgICAgICAgICAgICAgc3gsXG4gICAgICAgICAgICAgICAgICAgIHN5LFxuICAgICAgICAgICAgICAgICAgICBzdyxcbiAgICAgICAgICAgICAgICAgICAgc2gsXG4gICAgICAgICAgICAgICAgICAgIGR4LFxuICAgICAgICAgICAgICAgICAgICBkeSxcbiAgICAgICAgICAgICAgICAgICAgZHcsXG4gICAgICAgICAgICAgICAgICAgIGRoXG4gICAgICAgICAgICAgICAgKTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgIH1cblxufSIsIi8qKlxuICogSW1hZ2VNYW5hZ2VyXG4gKi9cbmV4cG9ydCBkZWZhdWx0IGNsYXNzIHtcbiAgICBjb25zdHJ1Y3RvcihiYXNlX3VybCl7XG5cbiAgICAgICAgdGhpcy5iYXNlX3VybCA9IGJhc2VfdXJsIHx8ICcvaS8nO1xuXG4gICAgICAgIHRoaXMuZ2lkTmV4dCA9IDE7XG5cbiAgICAgICAgdGhpcy5jb3VudGVyID0gMDtcbiAgICAgICAgdGhpcy5sb2FkZWRDb3VudGVyID0gMDtcblxuICAgICAgICB0aGlzLmxvYWRlZCA9IGZhbHNlO1xuXG4gICAgICAgIHRoaXMuaW1hZ2VzID0ge307XG4gICAgfVxuXG4gICAgYWRkKHVybCl7XG4gICAgICAgIHRoaXMuY291bnRlcisrO1xuXG4gICAgICAgIGxldCBnaWQgPSB0aGlzLmdpZE5leHQrKztcblxuICAgICAgICBsZXQgaW1hZ2UgPSBuZXcgSW1hZ2UoKTtcblxuICAgICAgICBsZXQgc2VsZiA9IHRoaXM7XG4gICAgICAgIGltYWdlLm9ubG9hZCA9IGZ1bmN0aW9uICgpIHtcbiAgICAgICAgICAgIHNlbGYubG9hZGVkQ291bnRlcisrO1xuICAgICAgICAgICAgc2VsZi5pbWFnZXNbZ2lkXSA9IGltYWdlO1xuXG4gICAgICAgICAgICBpZihzZWxmLmNvdW50ZXI9PT1zZWxmLmxvYWRlZENvdW50ZXIpe1xuICAgICAgICAgICAgICAgIHNlbGYubG9hZGVkID0gdHJ1ZTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgfTtcblxuICAgICAgICBpbWFnZS5zcmMgPSB0aGlzLmJhc2VfdXJsICsgdXJsO1xuXG4gICAgICAgIHJldHVybiBnaWQ7XG4gICAgfVxuXG4gICAgZ2V0KGdpZCl7XG4gICAgICAgIHJldHVybiB0aGlzLmltYWdlc1tnaWRdO1xuICAgIH1cbn0iLCIvKipcbiAqIEBjbGFzcyBUaWxlIC0g0J/Qu9C40YLQutCwIChUT0RPOiDQv9GA0LjQtNC10LvQsNGC0Ywg0LDQvdC40LzQsNGG0LjRjilcbiAqL1xuZXhwb3J0IGRlZmF1bHQgY2xhc3MgVGlsZXtcblxuICAgIGNvbnN0cnVjdG9yKHRpbGUpe1xuICAgICAgICB0aGlzLmdpZCA9IHRpbGUuZ2lkO1xuICAgICAgICB0aGlzLmltYWdlR2lkID0gdGlsZS5pbWFnZUdpZDtcblxuICAgICAgICB0aGlzLnggPSB0aWxlLng7XG4gICAgICAgIHRoaXMueSA9IHRpbGUueTtcblxuICAgICAgICB0aGlzLndpZHRoID0gdGlsZS53aWR0aDtcbiAgICAgICAgdGhpcy5oZWlnaHQgPSB0aWxlLmhlaWdodDtcblxuICAgICAgICB0aGlzLmZyYW1lcyA9IFtdO1xuICAgIH1cblxuICAgIC8qKlxuICAgICAqINCU0L7QsdCw0LLQuNGC0Ywg0LrQsNC00YAg0LDQvdC40LzQsNGG0LjQuFxuICAgICAqIEBwYXJhbSB0aWxlXG4gICAgICogQHBhcmFtIGR1cmF0aW9uXG4gICAgICovXG4gICAgYWRkRnJhbWUodGlsZSwgZHVyYXRpb24pe1xuICAgICAgICB0aGlzLmZyYW1lcy5wdXNoKHt0aWxlOiB0aWxlLCBkdXJhdGlvbjogZHVyYXRpb259KTtcbiAgICB9XG5cblxuICAgIC8qKlxuICAgICAqINCS0L7Qt9Cy0YDQsNGJ0LDQtdGCINC60LDQtNGAINCw0L3QuNC80LDRhtC40LhcbiAgICAgKiBAcGFyYW0gaWRcbiAgICAgKiBAcmV0dXJucyB7Kn1cbiAgICAgKi9cbiAgICBnZXRGcmFtZShpZCl7XG4gICAgICAgIHJldHVybiB0aGlzLmZyYW1lcy5sZW5ndGggPyB0aGlzLmZyYW1lc1tpZF0gOiB7dGlsZTogdGhpcywgZHVyYXRpb246IDEwMH07XG4gICAgfVxuXG5cbiAgICAvKipcbiAgICAgKiDQktC+0LfQstGA0LDRidCw0LXRgiDQvdC+0LzQtdGAINGB0LvQtdC00YPRjtGJ0LXQs9C+INC60LDQtNGA0LAg0LDQvdC40LzQsNGG0LjQuFxuICAgICAqIEBwYXJhbSBjdXJyZW50X2lkXG4gICAgICogQHJldHVybnMgeyp9XG4gICAgICovXG4gICAgZ2V0TmV4dEZyYW1lSUQoY3VycmVudF9pZCl7XG4gICAgICAgIGxldCBuZXh0X2lkID0gY3VycmVudF9pZCArIDE7XG4gICAgICAgIGlmKG5leHRfaWQgPj0gdGhpcy5mcmFtZXMubGVuZ3RoIHx8IG5leHRfaWQgPCAwKXtcbiAgICAgICAgICAgIG5leHRfaWQgPSAwO1xuICAgICAgICB9XG4gICAgICAgIHJldHVybiBuZXh0X2lkO1xuICAgIH1cblxuXG4gICAgLyoqXG4gICAgICog0J7RgtGA0LjRgdC+0LLQutCwXG4gICAgICogQHBhcmFtIGNvbnRleHRcbiAgICAgKiBAcGFyYW0gaW1hZ2VNYW5hZ2VyXG4gICAgICogQHBhcmFtIHhcbiAgICAgKiBAcGFyYW0geVxuICAgICAqIEBwYXJhbSBmcmFtZUlEXG4gICAgICovXG4gICAgZHJhdyhjb250ZXh0LCBpbWFnZU1hbmFnZXIsIHgsIHksIGZyYW1lSUQpe1xuXG4gICAgICAgIGxldCBmcmFtZSA9IHRoaXMuZ2V0RnJhbWUoZnJhbWVJRCksXG4gICAgICAgICAgICB0aWxlID0gZnJhbWUudGlsZTtcblxuICAgICAgICBsZXQgaW1hZ2UgPSBpbWFnZU1hbmFnZXIuZ2V0KHRpbGUuaW1hZ2VHaWQpO1xuXG4gICAgICAgIC8v0J7QsdGA0LXQt9C60LAg0L7RgtGA0LjRgdC+0LLQutC4INCy0L3QtSDQutCw0L3QstGLIFRPRE86INGA0LXQt9Cw0YLRjCDQv9C+INC60LDQvNC10YDQtVxuICAgICAgICBpZihcbiAgICAgICAgICAgIHggKyB0aWxlLndpZHRoID4gMCAmJlxuICAgICAgICAgICAgeCA8IChjb250ZXh0LnZpZXdXaWR0aCB8fCBjb250ZXh0LmNhbnZhcy53aWR0aCkgJiZcbiAgICAgICAgICAgIHkgKyB0aWxlLmhlaWdodCA+IDAgJiZcbiAgICAgICAgICAgIHkgPCAoY29udGV4dC52aWV3SGVpZ2h0IHx8IGNvbnRleHQuY2FudmFzLmhlaWdodClcbiAgICAgICAgKSB7XG5cblxuICAgICAgICAgICAgLy8g0KDQuNGB0YPQtdC8INC60LDQtNGAXG4gICAgICAgICAgICB0aGlzLmRyYXdGcmFtZShcbiAgICAgICAgICAgICAgICBjb250ZXh0LFxuICAgICAgICAgICAgICAgIGltYWdlLFxuICAgICAgICAgICAgICAgIHgsXG4gICAgICAgICAgICAgICAgeSxcbiAgICAgICAgICAgICAgICBmcmFtZUlEXG4gICAgICAgICAgICApO1xuICAgICAgICB9XG4gICAgfVxuXG5cbiAgICAvKipcbiAgICAgKiDQoNC40YHRg9C10Lwg0LrQsNC00YBcbiAgICAgKiBAcGFyYW0gY29udGV4dFxuICAgICAqIEBwYXJhbSBpbWFnZVxuICAgICAqIEBwYXJhbSB4XG4gICAgICogQHBhcmFtIHlcbiAgICAgKiBAcGFyYW0gZnJhbWVJRFxuICAgICAqL1xuICAgIGRyYXdGcmFtZShjb250ZXh0LCBpbWFnZSwgeCwgeSwgZnJhbWVJRCl7XG5cbiAgICAgICAgbGV0IGZyYW1lID0gdGhpcy5nZXRGcmFtZShmcmFtZUlEKSxcbiAgICAgICAgICAgIHRpbGUgPSBmcmFtZS50aWxlO1xuXG4gICAgICAgIGlmKGltYWdlICYmIHRoaXMud2lkdGg+MCAmJiB0aGlzLmhlaWdodD4wKSB7XG5cbiAgICAgICAgICAgIGxldCBzeCA9IHRpbGUueCwgc3kgPSB0aWxlLnksIHN3ID0gdGlsZS53aWR0aCwgc2ggPSB0aWxlLmhlaWdodDtcbiAgICAgICAgICAgIGxldCBkeCA9IHgsIGR5ID0geSwgZHcgPSB0aGlzLndpZHRoLCBkaCA9IHRoaXMuaGVpZ2h0O1xuXG4gICAgICAgICAgICBpZiAoeCA8IDApIHtcbiAgICAgICAgICAgICAgICBkeCA9IDA7XG4gICAgICAgICAgICAgICAgZHcgPSB0aGlzLndpZHRoICsgeDtcbiAgICAgICAgICAgICAgICBzeCAtPSBNYXRoLmZsb29yKHgpO1xuICAgICAgICAgICAgICAgIHN3ID0gTWF0aC5mbG9vcihkdyk7XG4gICAgICAgICAgICB9XG4gICAgICAgICAgICBpZiAoeSA8IDApIHtcbiAgICAgICAgICAgICAgICBkeSA9IDA7XG4gICAgICAgICAgICAgICAgZGggPSB0aGlzLmhlaWdodCArIHk7XG4gICAgICAgICAgICAgICAgc3kgLT0gTWF0aC5mbG9vcih5KTtcbiAgICAgICAgICAgICAgICBzaCA9IE1hdGguZmxvb3IoZGgpO1xuICAgICAgICAgICAgfVxuXG4gICAgICAgICAgICBpZiAoZHcgPiAoY29udGV4dC52aWV3V2lkdGggfHwgY29udGV4dC5jYW52YXMud2lkdGgpIC0gZHgpIHtcbiAgICAgICAgICAgICAgICBkdyA9IChjb250ZXh0LnZpZXdXaWR0aCB8fCBjb250ZXh0LmNhbnZhcy53aWR0aCkgLSBkeDtcbiAgICAgICAgICAgICAgICBzdyA9IE1hdGguZmxvb3IoZHcpO1xuICAgICAgICAgICAgfVxuXG4gICAgICAgICAgICBpZiAoZGggPiAoY29udGV4dC52aWV3SGVpZ2h0IHx8IGNvbnRleHQuY2FudmFzLmhlaWdodCkgLSBkeSkge1xuICAgICAgICAgICAgICAgIGRoID0gKGNvbnRleHQudmlld0hlaWdodCB8fCBjb250ZXh0LmNhbnZhcy5oZWlnaHQpIC0gZHk7XG4gICAgICAgICAgICAgICAgc2ggPSBNYXRoLmZsb29yKGRoKTtcbiAgICAgICAgICAgIH1cblxuICAgICAgICAgICAgLy/QndC1INGA0LjRgdGD0LXQvCDRgSDRgNCw0LfQvNC10YDQvtC8INC80LXQvdGM0YjQtSDQuNC70Lgg0YDQsNCy0L3Ri9C8INC90YPQu9GOXG4gICAgICAgICAgICBpZihzdz4wJiZzaD4wJiZkdz4wJiZkaD4wKSB7XG5cbiAgICAgICAgICAgICAgICBjb250ZXh0LmRyYXdJbWFnZShcbiAgICAgICAgICAgICAgICAgICAgaW1hZ2UsXG4gICAgICAgICAgICAgICAgICAgIHN4LFxuICAgICAgICAgICAgICAgICAgICBzeSxcbiAgICAgICAgICAgICAgICAgICAgc3csXG4gICAgICAgICAgICAgICAgICAgIHNoLFxuICAgICAgICAgICAgICAgICAgICBkeCxcbiAgICAgICAgICAgICAgICAgICAgZHksXG4gICAgICAgICAgICAgICAgICAgIGR3LFxuICAgICAgICAgICAgICAgICAgICBkaFxuICAgICAgICAgICAgICAgICk7XG4gICAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICB9XG5cbn0iLCIvKipcbiAqIFRpbGVNYW5hZ2VyXG4gKi9cbmV4cG9ydCBkZWZhdWx0IGNsYXNzIHtcbiAgICBjb25zdHJ1Y3Rvcigpe1xuXG4gICAgICAgIHRoaXMudGlsZXMgPSB7fTtcbiAgICB9XG5cbiAgICBhZGQoZ2lkLCB0aWxlKXtcblxuICAgICAgICB0aGlzLnRpbGVzW2dpZF0gPSB0aWxlO1xuXG4gICAgICAgIHJldHVybiBnaWQ7XG4gICAgfVxuXG4gICAgZ2V0KGdpZCl7XG4gICAgICAgIHJldHVybiB0aGlzLnRpbGVzW2dpZF07XG4gICAgfVxufSIsImltcG9ydCBBbmltYXRlZFRpbGUgZnJvbSBcIi4uLy4uL2VuZ2luZS9hbmltYXRlZF90aWxlXCI7XG5cbi8qKlxuICogQGNsYXNzIEVudGl0eVRpbGVkXG4gKlxuICovXG5cbmV4cG9ydCBkZWZhdWx0IGNsYXNzIEVudGl0eVRpbGVke1xuXG5cbiAgICBjb25zdHJ1Y3RvcihpbWFnZU1hbmFnZXIsIHRpbGUsIHgsIHkpe1xuXG4gICAgICAgIHRoaXMueCA9IHg7XG4gICAgICAgIHRoaXMueSA9IHk7XG5cbiAgICAgICAgdGhpcy5pbWFnZU1hbmFnZXIgPSBpbWFnZU1hbmFnZXI7XG4gICAgICAgIHRoaXMudGlsZSA9IHRpbGU7XG5cbiAgICAgICAgdGhpcy53aWR0aCA9IHRoaXMudGlsZS53aWR0aDtcbiAgICAgICAgdGhpcy5oZWlnaHQgPSB0aGlzLnRpbGUuaGVpZ2h0O1xuXG4gICAgICAgIHRoaXMubGFzdFVwZGF0ZSA9IChuZXcgRGF0ZSgpKS5nZXRUaW1lKCk7XG4gICAgICAgIHRoaXMuY3VycmVudEZyYW1lSUQgPSAwO1xuICAgICAgICB0aGlzLmZhemEgPSAwO1xuXG4gICAgfVxuXG5cbiAgICBhbmltYXRlKCl7XG5cbiAgICAgICAgbGV0IGZyYW1lO1xuXG4gICAgICAgIC8v0JXRgdC70Lgg0L3QtSDQsNC90LjQvNC40YDQvtCy0LDQvdC90LDRjyAtINC90LjRh9C10LPQviDQvdC1INC00LXQu9Cw0LXQvFxuICAgICAgICBpZighdGhpcy50aWxlLmZyYW1lcy5sZW5ndGgpIHJldHVybjtcblxuICAgICAgICBpZih0aGlzLmN1cnJlbnRGcmFtZUlEID4gMCl7fVxuXG4gICAgICAgIC8v0JXRgdC70Lgg0L3QsNGH0LDQu9C+INCw0L3QuNC80LDRhtC40LggLSDQsdC10YDQtdC8INC90YPQu9C10LLQvtC5INC60LDQtNGAXG4gICAgICAgIGlmKHRoaXMuY3VycmVudEZyYW1lSUQgPCAwIHx8IHRoaXMuY3VycmVudEZyYW1lSUQgPj0gdGhpcy50aWxlLmZyYW1lcy5sZW5ndGgpe1xuICAgICAgICAgICAgdGhpcy5jdXJyZW50RnJhbWVJRCA9IDA7XG4gICAgICAgICAgICBmcmFtZSA9IHRoaXMudGlsZS5nZXRGcmFtZSgwKTtcbiAgICAgICAgICAgIHRoaXMuZmF6YSArPSBmcmFtZS5kdXJhdGlvbjtcbiAgICAgICAgICAgIHJldHVybjtcbiAgICAgICAgfVxuXG4gICAgICAgIC8v0J/QvtC70YPRh9C40Lwg0L/RgNC+0YjQtdC00YjQtdC1INCy0YDQtdC80Y9cbiAgICAgICAgbGV0IG5vdyA9IChuZXcgRGF0ZSgpKS5nZXRUaW1lKCksXG4gICAgICAgICAgICBzdGVwID0gbm93IC0gdGhpcy5sYXN0VXBkYXRlO1xuICAgICAgICB0aGlzLmxhc3RVcGRhdGUgPSBub3c7XG5cbiAgICAgICAgLy/Qn9GA0L7QstC10YDQuNC8INC90LDQtNC+INC70Lgg0LzQtdC90Y/RgtGMINC60LDQtNGAXG4gICAgICAgIHRoaXMuZmF6YSAtPSBzdGVwO1xuICAgICAgICB3aGlsZSh0aGlzLmZhemEgPCAwKXtcbiAgICAgICAgICAgIHRoaXMuY3VycmVudEZyYW1lSUQgPSB0aGlzLnRpbGUuZ2V0TmV4dEZyYW1lSUQodGhpcy5jdXJyZW50RnJhbWVJRCk7XG4gICAgICAgICAgICBmcmFtZSA9IHRoaXMudGlsZS5nZXRGcmFtZSh0aGlzLmN1cnJlbnRGcmFtZUlEKTtcbiAgICAgICAgICAgIGlmKCFmcmFtZSkgcmV0dXJuO1xuICAgICAgICAgICAgdGhpcy5mYXphICs9IGZyYW1lLmR1cmF0aW9uO1xuICAgICAgICB9XG4gICAgfVxuXG5cbiAgICBkcmF3KGNhbWVyYSl7XG4gICAgICAgIGlmKCghdGhpcy50aWxlKSB8fCAhdGhpcy5pbWFnZU1hbmFnZXIpIHJldHVybiBmYWxzZTtcblxuICAgICAgICBsZXQgeCA9IHRoaXMueCAtIGNhbWVyYS54LFxuICAgICAgICAgICAgeSA9IHRoaXMueSAtIGNhbWVyYS55O1xuXG4gICAgICAgIC8vINC90LUg0YDQuNGB0YPQtdC8INCy0L3QtSDQutCw0LzQtdGA0YtcbiAgICAgICAgaWYoXG4gICAgICAgICAgICB4IDwgLSB0aGlzLnRpbGUuaGVpZ2h0IHx8XG4gICAgICAgICAgICB5IDwgMCB8fFxuICAgICAgICAgICAgeCA+IGNhbWVyYS53aWR0aCB8fFxuICAgICAgICAgICAgeSA+IGNhbWVyYS5oZWlnaHQrdGhpcy50aWxlLmhlaWdodFxuICAgICAgICApIHtcbiAgICAgICAgICAgIHJldHVybiB0cnVlO1xuICAgICAgICB9XG5cbiAgICAgICAgdGhpcy5kcmF3VGlsZShjYW1lcmEuY29udGV4dCwgeCwgeSk7XG5cbiAgICAgICAgaWYoY2FtZXJhLmlzU2hvd0NvbGxpc2lvbil7XG4gICAgICAgICAgICB0aGlzLmRyYXdCb3goY2FtZXJhLCB4LCB5KTtcbiAgICAgICAgfVxuICAgIH1cblxuXG4gICAgZHJhd1RpbGUoY29udGV4dCwgc3gsIHN5KXtcbiAgICAgICAgbGV0IHggPSBzeCwgeSA9IHN5IC0gdGhpcy50aWxlLmhlaWdodDtcbiAgICAgICAgdGhpcy50aWxlLmRyYXcoY29udGV4dCwgdGhpcy5pbWFnZU1hbmFnZXIsIHgsIHksIHRoaXMuY3VycmVudEZyYW1lSUQpO1xuICAgIH1cblxuICAgIGRyYXdCb3goY2FtZXJhLCB4LCB5KXtcbiAgICAgICAgLy/QoNC40YHRg9C10Lwg0L/Rj9GC0L3QviDRgNCw0YHQv9C+0LvQvtC20LXQvdC40Y9cbiAgICAgICAgY2FtZXJhLmNvbnRleHQuc2F2ZSgpO1xuICAgICAgICBjYW1lcmEuY29udGV4dC5iZWdpblBhdGgoKTtcbiAgICAgICAgY2FtZXJhLmNvbnRleHQuZmlsbFN0eWxlID0gXCJyZ2JhKDI1NSwyNTUsNjcsMC40KVwiO1xuICAgICAgICBjYW1lcmEuY29udGV4dC5maWxsUmVjdCh4LCB5LXRoaXMuaGVpZ2h0LCB0aGlzLndpZHRoLCB0aGlzLmhlaWdodCk7XG4gICAgICAgIGNhbWVyYS5jb250ZXh0LnJlY3QoeCwgeS10aGlzLnRpbGUuaGVpZ2h0LCB0aGlzLnRpbGUud2lkdGgsIHRoaXMudGlsZS5oZWlnaHQpO1xuICAgICAgICBjYW1lcmEuY29udGV4dC5zdHJva2UoKTtcblxuICAgICAgICBjYW1lcmEuY29udGV4dC5iZWdpblBhdGgoKTtcbiAgICAgICAgY2FtZXJhLmNvbnRleHQuZmlsbFN0eWxlID0gXCJyZ2JhKDI1NSwwLDAsMC44KVwiO1xuICAgICAgICBjYW1lcmEuY29udGV4dC5hcmMoeCwgeSwgMiwgMCwgTWF0aC5QSSoyKTtcbiAgICAgICAgY2FtZXJhLmNvbnRleHQuZmlsbCgpO1xuXG4gICAgICAgIGNhbWVyYS5jb250ZXh0LnJlc3RvcmUoKTtcbiAgICB9XG59IiwiLyoqXG4gKiDQl9Cw0LPRgNGD0LbQsNC10LzQsNGPINC60L7QvNC90LDQsFxuICovXG5cbmltcG9ydCBJbWFnZU1hbmFnZXIgZnJvbSAnLi4vLi4vLi4vZW5naW5lL2ltYWdlX21hbmFnZXInXG5pbXBvcnQgVGlsZU1hbmFnZXIgZnJvbSAnLi4vLi4vLi4vZW5naW5lL3RpbGVfbWFuYWdlcidcbmltcG9ydCBUaWxlIGZyb20gJy4uLy4uLy4uL2VuZ2luZS90aWxlJ1xuaW1wb3J0IEFuaW1hdGVkVGlsZSBmcm9tICcuLi8uLi8uLi9lbmdpbmUvYW5pbWF0ZWRfdGlsZSdcbmltcG9ydCBFbnRpdHlUaWxlZCBmcm9tICcuLi9lbnRpdHlfdGlsZWQnXG5cbi8qKlxuICogQGNsYXNzIExvYWRlZFJvb21cbiAqL1xuZXhwb3J0IGRlZmF1bHQgY2xhc3Mge1xuICAgIGNvbnN0cnVjdG9yKG1hcCl7XG4gICAgICAgIHRoaXMuSUQgPSBtYXAuSUQ7XG5cbiAgICAgICAgdGhpcy53aWR0aCA9IG1hcC53aWR0aDtcbiAgICAgICAgdGhpcy5oZWlnaHQgPSBtYXAuaGVpZ2h0O1xuXG4gICAgICAgIC8v0KPRgNC7INGE0LDQudC70LAg0LrQsNGA0YLRi1xuICAgICAgICB0aGlzLm1hcEZpbGUgPSBtYXAubWFwX2ZpbGU7XG5cbiAgICAgICAgdGhpcy5pbWFnZU1hbmFnZXIgPSBuZXcgSW1hZ2VNYW5hZ2VyKCcvaS90aWxlc2V0cy8nKTtcblxuICAgICAgICAvL9Cd0LDQsdC+0YAg0L/Qu9C40YLQvtC6INC00LvRjyDQutCw0YDRgtGLXG4gICAgICAgIHRoaXMudGlsZXMgPSBuZXcgVGlsZU1hbmFnZXIoKTtcblxuICAgICAgICB0aGlzLmxheWVyID0ge307XG4gICAgICAgIHRoaXMuZGVjb3JMYXllciA9IHt9O1xuXG4gICAgICAgIHRoaXMub2JqZWN0cyA9IFtdO1xuXG4gICAgICAgIHRoaXMuY2FydG9vbnMgPSBbXTtcblxuICAgICAgICB0aGlzLmxvYWQoKTtcbiAgICB9XG5cbiAgICBsb2FkKCl7XG5cbiAgICAgICAgdGhpcy5sb2FkRmlsZSh0aGlzLm1hcEZpbGUsIChtYXApPT57XG5cbiAgICAgICAgICAgIHRoaXMubG9hZE1hcFByb3BlcnRpZXMobWFwKTtcblxuICAgICAgICAgICAgdGhpcy5sb2FkVGlsZXNldHMobWFwKTtcblxuICAgICAgICAgICAgdGhpcy5sb2FkVGlsZXMobWFwKTtcblxuICAgICAgICAgICAgdGhpcy5sb2FkT2JqZWN0cyhtYXApO1xuICAgICAgICB9KTtcbiAgICB9XG5cblxuICAgIGxvYWRGaWxlKHVybCwgY2FsbGJhY2spe1xuICAgICAgICBsZXQgcmVxID0gbmV3IFhNTEh0dHBSZXF1ZXN0KCk7XG5cbiAgICAgICAgY29uc3QgcGF0aCA9ICcvbWFwcy8nO1xuXG4gICAgICAgIHJlcS5vcGVuKFwiR0VUXCIsIHBhdGgrdXJsLCB0cnVlKTtcbiAgICAgICAgcmVxLm9ucmVhZHlzdGF0ZWNoYW5nZSA9IGZ1bmN0aW9uICgpIHtcbiAgICAgICAgICAgIGlmKHJlcS5yZWFkeVN0YXRlPT09NCAmJiB0aGlzLnN0YXR1cz09PTIwMCl7XG4gICAgICAgICAgICAgICAgbGV0IG1hcDtcbiAgICAgICAgICAgICAgICB0cnkge1xuICAgICAgICAgICAgICAgICAgICBtYXAgPSBKU09OLnBhcnNlKHJlcS5yZXNwb25zZVRleHQpO1xuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgICBjYXRjaCAoZSl7XG4gICAgICAgICAgICAgICAgICAgIGxvZyhcItCe0YjQuNCx0LrQsCDRgNCw0LfQsdC+0YDQsCDQutCw0YDRgtGLXCIpO1xuICAgICAgICAgICAgICAgICAgICByZXR1cm4gZmFsc2U7XG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICAgIGNhbGxiYWNrKG1hcCk7XG4gICAgICAgICAgICB9XG4gICAgICAgIH07XG4gICAgICAgIHJlcS5zZW5kKCk7XG4gICAgfVxuXG4gICAgbG9hZE1hcFByb3BlcnRpZXMobWFwKXtcbiAgICAgICAgdGhpcy5jb2xzID0gbWFwLndpZHRoO1xuICAgICAgICB0aGlzLnJvd3MgPSBtYXAuaGVpZ2h0O1xuICAgICAgICB0aGlzLnRpbGVXaWR0aCA9IG1hcC50aWxld2lkdGg7XG4gICAgICAgIHRoaXMudGlsZUhlaWdodCA9IG1hcC50aWxlaGVpZ2h0O1xuICAgICAgICB0aGlzLndpZHRoID0gdGhpcy5jb2xzKnRoaXMudGlsZVdpZHRoO1xuICAgICAgICB0aGlzLmhlaWdodCA9IHRoaXMucm93cyp0aGlzLnRpbGVIZWlnaHQ7XG4gICAgfVxuXG4gICAgbG9hZFRpbGVzZXRzKG1hcCl7XG5cbiAgICAgICAgZm9yKGxldCBpIGluIG1hcC50aWxlc2V0cyl7XG4gICAgICAgICAgICBsZXQgdGlsZXNldCA9IG1hcC50aWxlc2V0c1tpXTtcblxuICAgICAgICAgICAgLy/QldGB0LvQuCDQv9C+0YTQsNC50LvQvtCy0YvQuSDRgtC40L9cbiAgICAgICAgICAgIGlmKHRpbGVzZXQuY29sdW1ucz09PTApe1xuXG4gICAgICAgICAgICAgICAgZm9yKGxldCBqIGluIHRpbGVzZXQudGlsZXMpe1xuICAgICAgICAgICAgICAgICAgICBsZXQgdGlsZSA9IHRpbGVzZXQudGlsZXNbal07XG4gICAgICAgICAgICAgICAgICAgIC8v0JTQvtCx0LDQstC40Lwg0LrQsNGA0YLQuNC90LrRg1xuICAgICAgICAgICAgICAgICAgICBsZXQgaW1hZ2VHaWQgPSB0aGlzLmltYWdlTWFuYWdlci5hZGQodGlsZS5pbWFnZSksXG4gICAgICAgICAgICAgICAgICAgICAgICBnaWQgPSBwYXJzZUludChqKSArIHBhcnNlSW50KHRpbGVzZXQuZmlyc3RnaWQpO1xuICAgICAgICAgICAgICAgICAgICAvL9CU0L7QsdCw0LLQuNC8INC/0LvQuNGC0LrRg1xuICAgICAgICAgICAgICAgICAgICB0aGlzLnRpbGVzLmFkZCggZ2lkLFxuICAgICAgICAgICAgICAgICAgICAgICAgbmV3IFRpbGUoe1xuICAgICAgICAgICAgICAgICAgICAgICAgICAgIGdpZDogZ2lkLCBpbWFnZUdpZDogaW1hZ2VHaWQsXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgeDogMCwgeTogMCxcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICB3aWR0aDogdGlsZS5pbWFnZXdpZHRoLCBoZWlnaHQ6IHRpbGUuaW1hZ2VoZWlnaHRcbiAgICAgICAgICAgICAgICAgICAgICAgIH0pXG4gICAgICAgICAgICAgICAgICAgICk7XG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgfVxuICAgICAgICAgICAgLy/QldGB0LvQuCDQvdCw0LHQvtGAINGC0LDQudC70L7QsiDQvdCwINC+0LTQvdC+0Lkg0LrQsNGA0YLQuNC90LrQtVxuICAgICAgICAgICAgZWxzZSBpZih0aWxlc2V0LmNvbHVtbnMhPT0wICYmIHRpbGVzZXQuaW1hZ2Upe1xuICAgICAgICAgICAgICAgIGxldCBpbWFnZUdpZCA9IHRoaXMuaW1hZ2VNYW5hZ2VyLmFkZCh0aWxlc2V0LmltYWdlKSxcbiAgICAgICAgICAgICAgICAgICAgc3RhcnRHaWQgPSBwYXJzZUludCh0aWxlc2V0LmZpcnN0Z2lkKSxcbiAgICAgICAgICAgICAgICAgICAgdGlsZUdpZCA9IHN0YXJ0R2lkO1xuXG5cbiAgICAgICAgICAgICAgICBmb3IgKGxldCByb3cgPSAwOyByb3cgPCB0aWxlc2V0LnRpbGVjb3VudCAvIHRpbGVzZXQuY29sdW1uczsgcm93KyspIHtcbiAgICAgICAgICAgICAgICAgICAgZm9yIChsZXQgY29sID0gMDsgY29sIDwgdGlsZXNldC5jb2x1bW5zOyBjb2wrKykge1xuICAgICAgICAgICAgICAgICAgICAgICAgLy/QlNC+0LHQsNCy0LjQvCDQv9C70LjRgtC60YNcblxuICAgICAgICAgICAgICAgICAgICAgICAgdGhpcy50aWxlcy5hZGQodGlsZUdpZCxcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICBuZXcgVGlsZSh7XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIGdpZDogdGlsZUdpZCwgaW1hZ2VHaWQ6IGltYWdlR2lkLFxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICB4OiBjb2wgKiB0aWxlc2V0LnRpbGV3aWR0aCwgeTogcm93ICogdGlsZXNldC50aWxlaGVpZ2h0LFxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICB3aWR0aDogdGlsZXNldC50aWxld2lkdGgsIGhlaWdodDogdGlsZXNldC50aWxlaGVpZ2h0XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgfSlcbiAgICAgICAgICAgICAgICAgICAgICAgICk7XG5cbiAgICAgICAgICAgICAgICAgICAgICAgIHRpbGVHaWQrKztcbiAgICAgICAgICAgICAgICAgICAgfVxuXG4gICAgICAgICAgICAgICAgfVxuXG5cbiAgICAgICAgICAgICAgICAvL9CU0L7QsdCw0LLQuNC8INCw0L3QuNC80LDRhtC40Y5cbiAgICAgICAgICAgICAgICB0aWxlR2lkID0gc3RhcnRHaWQ7XG4gICAgICAgICAgICAgICAgZm9yIChsZXQgcm93ID0gMDsgcm93IDwgdGlsZXNldC50aWxlY291bnQgLyB0aWxlc2V0LmNvbHVtbnM7IHJvdysrKSB7XG4gICAgICAgICAgICAgICAgICAgIGZvciAobGV0IGNvbCA9IDA7IGNvbCA8IHRpbGVzZXQuY29sdW1uczsgY29sKyspIHtcbiAgICAgICAgICAgICAgICAgICAgICAgIC8v0JXRgdC70Lgg0LXRgdGC0YwgLSDQt9Cw0LPRgNGD0LfQuNC8INCw0L3QuNC80LDRhtC40Y5cbiAgICAgICAgICAgICAgICAgICAgICAgIGlmKFxuICAgICAgICAgICAgICAgICAgICAgICAgICAgIHRpbGVzZXQudGlsZXMgJiZcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICB0aWxlc2V0LnRpbGVzW3RpbGVHaWQtc3RhcnRHaWRdICYmXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgdGlsZXNldC50aWxlc1t0aWxlR2lkLXN0YXJ0R2lkXVsnYW5pbWF0aW9uJ11cbiAgICAgICAgICAgICAgICAgICAgICAgICl7XG5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICBsZXQgdGlsZSA9IHRoaXMudGlsZXMuZ2V0KHRpbGVHaWQpO1xuXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgbGV0IGFuaW1hdGlvbiA9IHRpbGVzZXQudGlsZXNbdGlsZUdpZC1zdGFydEdpZF1bJ2FuaW1hdGlvbiddO1xuXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgYW5pbWF0aW9uLmZvckVhY2goKGZyYW1lKT0+e1xuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICB0aWxlLmFkZEZyYW1lKHRoaXMudGlsZXMuZ2V0KHN0YXJ0R2lkK2ZyYW1lLnRpbGVpZCksIGZyYW1lLmR1cmF0aW9uKTtcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICB9KTtcblxuICAgICAgICAgICAgICAgICAgICAgICAgfVxuXG4gICAgICAgICAgICAgICAgICAgICAgICB0aWxlR2lkKys7XG4gICAgICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgICB9XG5cbiAgICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgIH1cblxuXG4gICAgbG9hZFRpbGVzKG1hcCl7XG5cbiAgICAgICAgbGV0IHRpbGVsYXllciA9IG1hcC5sYXllcnMuZmluZCgoaXQpPT57XG4gICAgICAgICAgICByZXR1cm4gKGl0Lm5hbWU9PT1cImJhc2VUaWxlc1wiICYmIGl0LnR5cGU9PT1cInRpbGVsYXllclwiICYmIGl0LmRhdGEpO1xuICAgICAgICB9KTtcblxuICAgICAgICBpZih0aWxlbGF5ZXIpe1xuICAgICAgICAgICAgdGhpcy5sYXllciA9IHtcbiAgICAgICAgICAgICAgICBjb2xzOiB0aWxlbGF5ZXIud2lkdGgsXG4gICAgICAgICAgICAgICAgcm93czogdGlsZWxheWVyLmhlaWdodCxcbiAgICAgICAgICAgICAgICB0aWxlV2lkdGg6IHRoaXMudGlsZVdpZHRoLFxuICAgICAgICAgICAgICAgIHRpbGVIZWlnaHQ6IHRoaXMudGlsZUhlaWdodCxcbiAgICAgICAgICAgICAgICBkYXRhOiB0aWxlbGF5ZXIuZGF0YSxcbiAgICAgICAgICAgIH07XG4gICAgICAgIH1cblxuICAgICAgICBsZXQgZGVjb3JsYXllciA9IG1hcC5sYXllcnMuZmluZCgoaXQpPT57XG4gICAgICAgICAgICByZXR1cm4gKGl0Lm5hbWU9PT1cImRlY29yXCIgJiYgaXQudHlwZT09PVwidGlsZWxheWVyXCIgJiYgaXQuZGF0YSk7XG4gICAgICAgIH0pO1xuXG4gICAgICAgIGlmKGRlY29ybGF5ZXIpe1xuICAgICAgICAgICAgdGhpcy5kZWNvckxheWVyID0ge1xuICAgICAgICAgICAgICAgIGNvbHM6IGRlY29ybGF5ZXIud2lkdGgsXG4gICAgICAgICAgICAgICAgcm93czogZGVjb3JsYXllci5oZWlnaHQsXG4gICAgICAgICAgICAgICAgdGlsZVdpZHRoOiB0aGlzLnRpbGVXaWR0aCxcbiAgICAgICAgICAgICAgICB0aWxlSGVpZ2h0OiB0aGlzLnRpbGVIZWlnaHQsXG4gICAgICAgICAgICAgICAgZGF0YTogZGVjb3JsYXllci5kYXRhLFxuICAgICAgICAgICAgfTtcbiAgICAgICAgfVxuICAgIH1cblxuICAgIC8qKlxuICAgICAqINCT0YDQuNCx0L7Rh9C60Lgg0LLRgdGP0LrQuNC1XG4gICAgICogQHBhcmFtIGN0eFxuICAgICAqL1xuICAgIGxvYWRPYmplY3RzKG1hcCl7XG5cbiAgICAgICAgbWFwLmxheWVycy5mb3JFYWNoKChpdCk9PntcbiAgICAgICAgICAgIGxldCBvYmplY3RzZ3JvdXAgPSBpdDtcbiAgICAgICAgICAgIGlmKGl0LnR5cGU9PT1cIm9iamVjdGdyb3VwXCIgJiYgaXQub2JqZWN0cyl7XG4gICAgICAgICAgICAgICAgZm9yKGxldCBpIGluIG9iamVjdHNncm91cC5vYmplY3RzKXtcbiAgICAgICAgICAgICAgICAgICAgbGV0IG9iaiA9IG9iamVjdHNncm91cC5vYmplY3RzW2ldO1xuXG4gICAgICAgICAgICAgICAgICAgIGxldCB4ID0gb2JqLngsIHkgPSBvYmoueTtcblxuICAgICAgICAgICAgICAgICAgICBpZihpdC5uYW1lPT09J2NhcnRvb25zJykge1xuXG4gICAgICAgICAgICAgICAgICAgICAgICB0aGlzLmNhcnRvb25zLnB1c2goXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgbmV3IEVudGl0eVRpbGVkKHRoaXMuaW1hZ2VNYW5hZ2VyLCB0aGlzLnRpbGVzLmdldChvYmouZ2lkKSwgeCwgeSlcbiAgICAgICAgICAgICAgICAgICAgICAgICk7XG4gICAgICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgICAgICAgLy/QmtGA0L7QvNC1INC/0YDQtdCz0YDQsNC0INC4INC/0L7Qv9GD0LvRj9GG0LjQuVxuICAgICAgICAgICAgICAgICAgICBlbHNlIGlmKGl0Lm5hbWUhPT0nYmFyaWVycycgJiYgaXQubmFtZSE9PSdwb3B1bGF0aW9ucycpIHtcbiAgICAgICAgICAgICAgICAgICAgICAgIHRoaXMub2JqZWN0cy5wdXNoKHt0aWxlR2lkOiBvYmouZ2lkLCB4OiB4LCB5OiB5fSk7XG4gICAgICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICB9XG4gICAgICAgIH0pO1xuICAgIH1cblxuICAgIGRyYXcoY2FtZXJhKXtcblxuICAgICAgICAvL9Ch0L/Qu9C+0YjQvdC+0Lkg0YbQstC10YJcbiAgICAgICAgY2FtZXJhLmNvbnRleHQuc2F2ZSgpO1xuICAgICAgICBjYW1lcmEuY29udGV4dC5iZWdpblBhdGgoKTtcbiAgICAgICAgY2FtZXJhLmNvbnRleHQuZmlsbFN0eWxlID0gJyM5ZjhlNjAnO1xuICAgICAgICBjYW1lcmEuY29udGV4dC5maWxsUmVjdCgwLCAwLCBjYW1lcmEud2lkdGgsIGNhbWVyYS5oZWlnaHQpO1xuICAgICAgICBjYW1lcmEuY29udGV4dC5jbG9zZVBhdGgoKTtcbiAgICAgICAgY2FtZXJhLmNvbnRleHQucmVzdG9yZSgpO1xuXG4gICAgICAgIGlmKHRoaXMuaW1hZ2VNYW5hZ2VyLmxvYWRlZCkge1xuICAgICAgICAgICAgdGhpcy5kcmF3VGlsZXMoY2FtZXJhLCB0aGlzLmxheWVyKTtcbiAgICAgICAgICAgIHRoaXMuZHJhd1RpbGVzKGNhbWVyYSwgdGhpcy5kZWNvckxheWVyKTtcblxuICAgICAgICAgICAgdGhpcy5kcmF3T2JqZWN0cyhjYW1lcmEpO1xuICAgICAgICB9XG5cbiAgICB9XG5cbiAgICBkcmF3VGlsZXMoY2FtZXJhLCBsYXllcil7XG5cblxuICAgICAgICAvKipcbiAgICAgICAgICog0J7RgtC60YPQtNCwINC60YPQtNCwINGA0LjRgdGD0LXQvFxuICAgICAgICAgKi9cbiAgICAgICAgbGV0XG4gICAgICAgICAgICAvL9Ce0L/RgNC10LTQtdC70LjQvCDQvtGC0LrRg9C00LAgKNC60L7QvtGA0LTQuNC90LDRgtGLINC80LjRgNCwKVxuICAgICAgICAgICAgc3ggPSAwLCBzeSA9IDAsIHN3ID0gdGhpcy53aWR0aCwgc2ggPSB0aGlzLmhlaWdodCxcbiAgICAgICAgICAgIC8v0LrRg9C00LAgKNC60L7QvtGA0LTQuNC90LDRgtGLINC60LDQvNC10YDRiykg0YDQuNGB0YPQtdC8XG4gICAgICAgICAgICBkeCA9IDAsIGR5ID0gMCwgZHcgPSBjYW1lcmEud2lkdGgsIGRoID0gY2FtZXJhLmhlaWdodDtcblxuICAgICAgICAvL9CV0YHQu9C4INGI0LjRgNC40L3QsCDQutC+0LzQvdCw0YLRiyDQsdC+0LvRjNGI0LUg0LrQsNC80LXRgNGLXG4gICAgICAgIGlmKGNhbWVyYS53aWR0aCA8IHRoaXMud2lkdGgpIHtcbiAgICAgICAgICAgIC8v0YDQuNGB0YPQtdC8INC+0YIg0L/QvtC30LjRhtC40Lgg0LrQsNC80LXRgNGLINC90LAg0LXRkSDRiNC40YDQuNC90YNcbiAgICAgICAgICAgIHN4ID0gY2FtZXJhLng7XG4gICAgICAgICAgICBzdyA9IGNhbWVyYS53aWR0aDtcbiAgICAgICAgfVxuICAgICAgICAvL9GI0LjRgNC40L3QsCDQutC+0LzQvdCw0YLRiyDQvNC10L3RjNGI0LUg0LrQsNC80LXRgNGLXG4gICAgICAgIGVsc2V7XG4gICAgICAgICAgICAvLyDRgNC40YHRg9C10Lwg0L7RgiAwINC90LAg0YjQuNGA0LjQvdGDINC60L7QvNC90LDRgtGLLCDRhtC10L3RgtGA0LjRgNGD0Y8g0LrQvtC80L3QsNGC0YNcbiAgICAgICAgICAgIGR4ID0gTWF0aC5mbG9vcigoY2FtZXJhLndpZHRoIC0gdGhpcy53aWR0aCkvMik7XG4gICAgICAgICAgICBkdyA9IHRoaXMud2lkdGg7XG4gICAgICAgIH1cblxuICAgICAgICBpZihjYW1lcmEuaGVpZ2h0IDwgdGhpcy5oZWlnaHQpIHtcbiAgICAgICAgICAgIHN5ID0gY2FtZXJhLnk7XG4gICAgICAgICAgICBzaCA9IGNhbWVyYS5oZWlnaHQ7XG4gICAgICAgIH1cbiAgICAgICAgZWxzZXtcbiAgICAgICAgICAgIC8vIGR5ID0gLWNhbWVyYS55O1xuICAgICAgICAgICAgZHkgPSBNYXRoLmZsb29yKChjYW1lcmEuaGVpZ2h0IC0gdGhpcy5oZWlnaHQpLzIpO1xuICAgICAgICAgICAgZGggPSB0aGlzLmhlaWdodDtcbiAgICAgICAgfVxuXG4gICAgICAgIC8qKlxuICAgICAgICAgKiDQntC/0YDQtdC00LXQu9C40Lwg0YPRh9Cw0YHRgtC+0Log0LrQvtC80L3QsNGC0Ysg0LTQu9GPINC+0YLRgNC40YHQvtCy0LrQuCAo0LIg0L/Qu9C40YLQutCw0YUpXG4gICAgICAgICAqL1xuICAgICAgICBsZXRcbiAgICAgICAgICAgIGwgPSBNYXRoLmZsb29yKHN4L2xheWVyLnRpbGVXaWR0aCksXG4gICAgICAgICAgICB0ID0gTWF0aC5mbG9vcihzeS9sYXllci50aWxlSGVpZ2h0KSxcbiAgICAgICAgICAgIHcgPSBNYXRoLmNlaWwoZHcvbGF5ZXIudGlsZVdpZHRoKSsyLCAvLysyIC0g0KfRgtC+0LEg0L3QsNCy0LXRgNC90Y/QutCwXG4gICAgICAgICAgICBoID0gTWF0aC5jZWlsKGRoL2xheWVyLnRpbGVIZWlnaHQpKzI7IC8vKzIgLSDQp9GC0L7QsSDQvdCw0LLQtdGA0L3Rj9C60LBcblxuICAgICAgICAvKipcbiAgICAgICAgICog0J7RgtGA0LjRgdGD0LXQvCDQv9C70LjRgtC60LgsINC+0LHRgNC10LfQsNGPINC10YHQu9C4INC90LDQtNC+XG4gICAgICAgICAqL1xuICAgICAgICBmb3IobGV0IGk9bDtpPGwrdztpKyspe1xuICAgICAgICAgICAgZm9yKGxldCBqPXQ7ajx0K2g7aisrKXtcblxuICAgICAgICAgICAgICAgIGxldCB3dHggPSBpKmxheWVyLnRpbGVXaWR0aCxcbiAgICAgICAgICAgICAgICAgICAgd3R5ID0gaipsYXllci50aWxlSGVpZ2h0LFxuICAgICAgICAgICAgICAgICAgICB0ZHggPSBpKmxheWVyLnRpbGVXaWR0aCAtIGNhbWVyYS54LFxuICAgICAgICAgICAgICAgICAgICB0ZHkgPSBqKmxheWVyLnRpbGVIZWlnaHQgLSBjYW1lcmEueSxcbiAgICAgICAgICAgICAgICAgICAgdHcgPSBsYXllci50aWxlV2lkdGgsXG4gICAgICAgICAgICAgICAgICAgIHRoID0gbGF5ZXIudGlsZUhlaWdodCxcbiAgICAgICAgICAgICAgICAgICAgdHgsIHR5O1xuXG4gICAgICAgICAgICAgICAgaWYod3R4IDwgc3gpe1xuICAgICAgICAgICAgICAgICAgICBsZXQgY3JvcCA9IHN4IC0gd3R4O1xuICAgICAgICAgICAgICAgICAgICB0eCA9IGNyb3A7XG4gICAgICAgICAgICAgICAgICAgIHRkeCA9IHRkeCArIGNyb3A7XG4gICAgICAgICAgICAgICAgICAgIHR3ID0gdHcgLSBjcm9wO1xuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgICBlbHNle1xuICAgICAgICAgICAgICAgICAgICB0eCA9IDA7XG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICAgIGlmKHd0eSA8IHN5KXtcbiAgICAgICAgICAgICAgICAgICAgbGV0IGNyb3AgPSBzeSAtIHd0eTtcbiAgICAgICAgICAgICAgICAgICAgdHkgPSBjcm9wO1xuICAgICAgICAgICAgICAgICAgICB0ZHkgPSB0ZHkgKyBjcm9wLFxuICAgICAgICAgICAgICAgICAgICB0aCA9IHRoIC0gY3JvcDtcbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICAgZWxzZXtcbiAgICAgICAgICAgICAgICAgICAgdHkgPSAwO1xuICAgICAgICAgICAgICAgIH1cblxuICAgICAgICAgICAgICAgIGlmKHd0eCtsYXllci50aWxlV2lkdGggPiBzeCtzdyl7XG4gICAgICAgICAgICAgICAgICAgIGxldCBjcm9wID0gd3R4K2xheWVyLnRpbGVXaWR0aCAtIChzeCtzdyk7XG4gICAgICAgICAgICAgICAgICAgIHR3ID0gdHcgLSBjcm9wO1xuICAgICAgICAgICAgICAgIH1cblxuICAgICAgICAgICAgICAgIGlmKHd0eStsYXllci50aWxlSGVpZ2h0ID4gc3krc2gpe1xuICAgICAgICAgICAgICAgICAgICBsZXQgY3JvcCA9IHd0eStsYXllci50aWxlSGVpZ2h0IC0gKHN5K3NoKTtcbiAgICAgICAgICAgICAgICAgICAgdGggPSB0aCAtIGNyb3A7XG4gICAgICAgICAgICAgICAgfVxuXG4gICAgICAgICAgICAgICAgaWYodHc+MCAmJiB0aD4wKSB7XG4gICAgICAgICAgICAgICAgICAgIHRoaXMuZHJhd1RpbGUoY2FtZXJhLCBsYXllciwgaSwgaiwgdHgsIHR5LCB0dywgdGgsIHRkeCwgdGR5LCB0dywgdGgpO1xuICAgICAgICAgICAgICAgIH1cblxuICAgICAgICAgICAgfVxuICAgICAgICB9XG4gICAgfVxuXG5cbiAgICBkcmF3VGlsZShjYW1lcmEsIGxheWVyLCBjb2wsIHJvdywgc3gsIHN5LCBzdywgc2gsIGR4LCBkeSwgZHcsIGRoKXtcblxuICAgICAgICBsZXQgdGlsZUdpZCA9IGxheWVyLmRhdGFbcm93KmxheWVyLmNvbHMrY29sXSxcbiAgICAgICAgICAgIHRpbGUgPSB0aGlzLnRpbGVzLmdldCh0aWxlR2lkKTtcblxuICAgICAgICBpZighdGlsZSkgcmV0dXJuO1xuXG4gICAgICAgIGxldCBpbWFnZSA9IHRoaXMuaW1hZ2VNYW5hZ2VyLmdldCh0aWxlLmltYWdlR2lkKSxcbiAgICAgICAgICAgIHggPSB0aWxlLnggKyBzeCxcbiAgICAgICAgICAgIHkgPSB0aWxlLnkgKyBzeTtcblxuICAgICAgICBpZighaW1hZ2UgfHwgc3cgPD0wIHx8IHNoIDw9MCB8fCBkdyA8PTAgfHwgZGggPD0wKSByZXR1cm47XG5cbiAgICAgICAgY2FtZXJhLmNvbnRleHQuZHJhd0ltYWdlKGltYWdlLCB4LCB5LCBzdywgc2gsIGR4LCBkeSwgZHcsIGRoKTtcbiAgICB9XG5cbiAgICBkcmF3T2JqZWN0cyhjYW1lcmEpe1xuXG4gICAgICAgIGlmKCF0aGlzLm9iamVjdHMgfHwgdGhpcy5vYmplY3RzIGluc3RhbmNlb2YgQXJyYXk9PT1mYWxzZSkgcmV0dXJuO1xuXG4gICAgICAgIHRoaXMub2JqZWN0cy5mb3JFYWNoKChpdCk9PiB7XG5cbiAgICAgICAgICAgIGxldCB0aWxlID0gdGhpcy50aWxlcy5nZXQoaXQudGlsZUdpZCksXG4gICAgICAgICAgICAgICAgaW1hZ2UgPSB0aGlzLmltYWdlTWFuYWdlci5nZXQodGlsZS5pbWFnZUdpZCksXG5cbiAgICAgICAgICAgICAgICB4ID0gaXQueCxcbiAgICAgICAgICAgICAgICB5ID0gaXQueSAtIHRpbGUuaGVpZ2h0Oy8v0L/QvtC/0YDQsNCy0LrQsCwg0YIu0LouINGDINC+0LHRitC10LrRgtC+0LIg0LrQsNGA0YLRiyAwINGB0L3QuNC30YNcblxuICAgICAgICAgICAgbGV0IHcgPSB0aWxlLndpZHRoLCBoID0gdGlsZS5oZWlnaHQsIHN4ID0gdGlsZS54LCBzeSA9IHRpbGUueTtcblxuXG4gICAgICAgICAgICAvL9Ci0L7Qu9GM0LrQviDRgtC+LCDRh9GC0L4g0LIg0LrQsNC80LXRgNC1XG4gICAgICAgICAgICBpZiAoXG4gICAgICAgICAgICAgICAgeCA8IGNhbWVyYS54K2NhbWVyYS53aWR0aCAmJlxuICAgICAgICAgICAgICAgIHggPiBjYW1lcmEueC10aWxlLndpZHRoICYmXG4gICAgICAgICAgICAgICAgeSA8IGNhbWVyYS55K2NhbWVyYS5oZWlnaHQgJiZcbiAgICAgICAgICAgICAgICB5ID4gY2FtZXJhLnktdGlsZS5oZWlnaHQpIHtcblxuICAgICAgICAgICAgICAgIC8v0J7QsdGA0LXQt9C60LAg0L/QviDQs9GA0LDQvdC40YbQsNC8INC60L7QvNC90LDRgtGLXG4gICAgICAgICAgICAgICAgaWYoeCA8IDApe3cgKz0geDtzeCAtPSB4O3ggPSAwO31cblxuICAgICAgICAgICAgICAgIGlmKHkgPCAwKXtoICs9IHk7c3kgLT0geTt5ID0gMDt9XG5cbiAgICAgICAgICAgICAgICBpZiAoeCA+IHRoaXMud2lkdGggLSB0aWxlLndpZHRoKSB7dyA9IHRoaXMud2lkdGggLSB4O31cblxuICAgICAgICAgICAgICAgIGlmICh5ID4gdGhpcy5oZWlnaHQgLSB0aWxlLmhlaWdodCkge2ggPSB0aGlzLmhlaWdodCAtIHk7fVxuXG5cbiAgICAgICAgICAgICAgICB4ID0geCAtIGNhbWVyYS54O1xuICAgICAgICAgICAgICAgIHkgPSB5IC0gY2FtZXJhLnk7XG5cbiAgICAgICAgICAgICAgICAvL9Ce0LHRgNC10LfQutCwINC/0L4g0LPRgNCw0L3QuNGG0LDQvCDQutCw0LzQtdGA0YtcbiAgICAgICAgICAgICAgICBpZiAoeCA8IDApIHt3ICs9IHg7c3ggLT0geDt4ID0gMDt9XG5cbiAgICAgICAgICAgICAgICBpZiAoeSA8IDApIHtoICs9IHk7c3kgLT0geTt5ID0gMDt9XG5cbiAgICAgICAgICAgICAgICBpZiAoeCA+IGNhbWVyYS53aWR0aCAtIHcpIHt3ID0gY2FtZXJhLndpZHRoIC0geDt9XG5cbiAgICAgICAgICAgICAgICBpZiAoeSA+IGNhbWVyYS5oZWlnaHQgLSBoKSB7aCA9IGNhbWVyYS5oZWlnaHQgLSB5O31cblxuICAgICAgICAgICAgICAgIC8qY2FtZXJhLmNvbnRleHQucmVjdCh4LCB5LCB3LCBoKTtcbiAgICAgICAgICAgICAgICBjYW1lcmEuY29udGV4dC5zdHJva2UoKTsqL1xuXG5cblxuICAgICAgICAgICAgICAgIGlmKCFpbWFnZSB8fCB3IDw9MCB8fCBoIDw9MCkgcmV0dXJuO1xuICAgICAgICAgICAgICAgIGNhbWVyYS5jb250ZXh0LmRyYXdJbWFnZShpbWFnZSwgc3gsIHN5LCB3LCBoLCB4LCB5LCB3LCBoKTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgfSk7XG4gICAgfVxufSIsIi8vIFRoZSBtb2R1bGUgY2FjaGVcbmNvbnN0IF9fd2VicGFja19tb2R1bGVfY2FjaGVfXyA9IHt9O1xuXG4vLyBUaGUgcmVxdWlyZSBmdW5jdGlvblxuZnVuY3Rpb24gX193ZWJwYWNrX3JlcXVpcmVfXyhtb2R1bGVJZCkge1xuXHQvLyBDaGVjayBpZiBtb2R1bGUgaXMgaW4gY2FjaGVcblx0Y29uc3QgY2FjaGVkTW9kdWxlID0gX193ZWJwYWNrX21vZHVsZV9jYWNoZV9fW21vZHVsZUlkXTtcblx0aWYgKGNhY2hlZE1vZHVsZSAhPT0gdW5kZWZpbmVkKSB7XG5cdFx0cmV0dXJuIGNhY2hlZE1vZHVsZS5leHBvcnRzO1xuXHR9XG5cdC8vIENyZWF0ZSBhIG5ldyBtb2R1bGUgKGFuZCBwdXQgaXQgaW50byB0aGUgY2FjaGUpXG5cdGNvbnN0IG1vZHVsZSA9IF9fd2VicGFja19tb2R1bGVfY2FjaGVfX1ttb2R1bGVJZF0gPSB7XG5cdFx0Ly8gbm8gbW9kdWxlLmlkIG5lZWRlZFxuXHRcdC8vIG5vIG1vZHVsZS5sb2FkZWQgbmVlZGVkXG5cdFx0ZXhwb3J0czoge31cblx0fTtcblxuXHQvLyBFeGVjdXRlIHRoZSBtb2R1bGUgZnVuY3Rpb25cblx0aWYgKCEobW9kdWxlSWQgaW4gX193ZWJwYWNrX21vZHVsZXNfXykpIHtcblx0XHRkZWxldGUgX193ZWJwYWNrX21vZHVsZV9jYWNoZV9fW21vZHVsZUlkXTtcblx0XHRjb25zdCBlID0gbmV3IEVycm9yKFwiQ2Fubm90IGZpbmQgbW9kdWxlICdcIiArIG1vZHVsZUlkICsgXCInXCIpO1xuXHRcdGUuY29kZSA9ICdNT0RVTEVfTk9UX0ZPVU5EJztcblx0XHR0aHJvdyBlO1xuXHR9XG5cdF9fd2VicGFja19tb2R1bGVzX19bbW9kdWxlSWRdKG1vZHVsZSwgbW9kdWxlLmV4cG9ydHMsIF9fd2VicGFja19yZXF1aXJlX18pO1xuXG5cdC8vIFJldHVybiB0aGUgZXhwb3J0cyBvZiB0aGUgbW9kdWxlXG5cdHJldHVybiBtb2R1bGUuZXhwb3J0cztcbn1cblxuIiwiLy8gZGVmaW5lIGdldHRlci92YWx1ZSBmdW5jdGlvbnMgZm9yIGhhcm1vbnkgZXhwb3J0c1xuX193ZWJwYWNrX3JlcXVpcmVfXy5kID0gKGV4cG9ydHMsIGRlZmluaXRpb24pID0+IHtcblx0Zm9yKHZhciBrZXkgaW4gZGVmaW5pdGlvbikge1xuXHRcdGlmKF9fd2VicGFja19yZXF1aXJlX18ubyhkZWZpbml0aW9uLCBrZXkpICYmICFfX3dlYnBhY2tfcmVxdWlyZV9fLm8oZXhwb3J0cywga2V5KSkge1xuXHRcdFx0T2JqZWN0LmRlZmluZVByb3BlcnR5KGV4cG9ydHMsIGtleSwgeyBlbnVtZXJhYmxlOiB0cnVlLCBnZXQ6IGRlZmluaXRpb25ba2V5XSB9KTtcblx0XHR9XG5cdH1cbn07IiwiX193ZWJwYWNrX3JlcXVpcmVfXy5vID0gKG9iaiwgcHJvcCkgPT4gKE9iamVjdC5wcm90b3R5cGUuaGFzT3duUHJvcGVydHkuY2FsbChvYmosIHByb3ApKTsiLCIvLyBkZWZpbmUgX19lc01vZHVsZSBvbiBleHBvcnRzXG5fX3dlYnBhY2tfcmVxdWlyZV9fLnIgPSAoZXhwb3J0cykgPT4ge1xuXHRPYmplY3QuZGVmaW5lUHJvcGVydHkoZXhwb3J0cywgU3ltYm9sLnRvU3RyaW5nVGFnLCB7IHZhbHVlOiAnTW9kdWxlJyB9KTtcblx0T2JqZWN0LmRlZmluZVByb3BlcnR5KGV4cG9ydHMsICdfX2VzTW9kdWxlJywgeyB2YWx1ZTogdHJ1ZSB9KTtcbn07IiwiLyoqXG4gKiDQodGC0YDQsNC90LjRhtCwINC00LvRjyB0b29scy9taW5pbWFwOiDRgNC40YHRg9C10YIg0LfQsNCz0YDRg9C20LDQtdC80YPRjiDQutCw0YDRgtGDINGG0LXQu9C40LrQvtC8INCyINGD0LzQtdC90YzRiNC10L3QvdGL0LkgY2FudmFzINGC0L7QuSDQttC1INC+0YLRgNC40YHQvtCy0LrQvtC5LCDRh9GC0L4g0LIg0LjQs9GA0LUsXG4gKiDQuCDQutC70LDQtNC10YIgUE5HINCyINCw0YLRgNC40LHRg9GCIGRhdGEtcG5nINGC0LXQu9CwINGB0YLRgNCw0L3QuNGG0YtcbiAqL1xuaW1wb3J0IExvYWRlZFJvb20gZnJvbSAnLi9zY2VuZXMvbWFpbi9yb29tcy9sb2FkZWRyb29tJztcblxuY29uc3QgU0laRSA9IDYwMCwgLy8gcHgg0L/QviDQsdC+0LvRjNGI0LXQuSDRgdGC0L7RgNC+0L3QtVxuICAgIFdBSVQgPSAyMDAwMDtcblxuY29uc3QgbWFwID0gbmV3IFVSTFNlYXJjaFBhcmFtcyhsb2NhdGlvbi5zZWFyY2gpLmdldCgnbWFwJyksXG4gICAgcm9vbSA9IG5ldyBMb2FkZWRSb29tKHtJRDogbWFwLCBtYXBfZmlsZTogbWFwfSksXG4gICAgc3RhcnRlZCA9IERhdGUubm93KCk7XG5cbihmdW5jdGlvbiB3YWl0KCkge1xuICAgIGNvbnN0IHJlYWR5ID0gcm9vbS5sYXllci5kYXRhICYmIHJvb20uaW1hZ2VNYW5hZ2VyLmxvYWRlZDtcbiAgICBpZiAoIXJlYWR5ICYmIERhdGUubm93KCkgLSBzdGFydGVkIDwgV0FJVCkge1xuICAgICAgICBzZXRUaW1lb3V0KHdhaXQsIDUwKTtcbiAgICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGNvbnN0IHNjYWxlID0gU0laRSAvIE1hdGgubWF4KHJvb20ud2lkdGgsIHJvb20uaGVpZ2h0KSxcbiAgICAgICAgY2FudmFzID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgnY2FudmFzJyksXG4gICAgICAgIGNvbnRleHQgPSBjYW52YXMuZ2V0Q29udGV4dCgnMmQnKTtcblxuICAgIGNhbnZhcy53aWR0aCA9IE1hdGgucm91bmQocm9vbS53aWR0aCAqIHNjYWxlKTtcbiAgICBjYW52YXMuaGVpZ2h0ID0gTWF0aC5yb3VuZChyb29tLmhlaWdodCAqIHNjYWxlKTtcbiAgICBjb250ZXh0LmltYWdlU21vb3RoaW5nUXVhbGl0eSA9ICdoaWdoJztcbiAgICBjb250ZXh0LnNjYWxlKHNjYWxlLCBzY2FsZSk7XG4gICAgcm9vbS5kcmF3KHt4OiAwLCB5OiAwLCB3aWR0aDogcm9vbS53aWR0aCwgaGVpZ2h0OiByb29tLmhlaWdodCwgY29udGV4dH0pO1xuXG4gICAgZG9jdW1lbnQuYm9keS5zZXRBdHRyaWJ1dGUoJ2RhdGEtcG5nJywgY2FudmFzLnRvRGF0YVVSTCgnaW1hZ2UvcG5nJykpO1xuICAgIGRvY3VtZW50LnRpdGxlID0gcmVhZHkgPyAnZG9uZScgOiAndGltZW91dCc7XG59KSgpO1xuIl0sIm5hbWVzIjpbXSwic291cmNlUm9vdCI6IiJ9