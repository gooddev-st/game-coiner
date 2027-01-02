import * as constants from "../../constants";
import log from "../../logs"
import Camera from "./camera";
import units from "./units";
import events from "../../events";
import hero from './hero';
import Unit, {setHeroLevel, setSelectedUnit, getHeroLevel} from "./unit";
import pickUnit from "./pick_unit";
import Teleport, {setHeroPoint} from "./teleport";
import teleportClick from "./teleport_click";
import chestClick from "./chest_click";
import campChest from "./campchest";
import roomFeatures from "./roomfeatures";
import followTarget from "./follow_target";
import LightRoom from "./rooms/lightroom";
import LoadedRoom from "./rooms/loadedroom";
import Loot from "./loot";
import ui from "./ui/ui";
import controller from "./controller";
import touch from "./touch";
import talkClick from "./talk_click";
import uistate from "./uistate";
import {setOpened as setCirclesOpened, setSeals, sealsComplete, rematchReady, isOpened as isCircleOpened} from "./circles";
import atmosphere from "./atmosphere";
import campZones from "./camps";
import lairZones from "./lairs";
import newYear from "./newyear";
import cemetery from "./cemetery";
import { themeDefs, savedTheme, THEME_KEY, CUSTOM_THEME, CUSTOM_KEY, roomAmbience, AMBIENCE_KEY } from "../../sounds";
import SoundEngine from "../../engine/sound";
import AmbienceEngine from "../../engine/ambience";
import entities from "./entities";
import floaters from "./floaters";
import projectiles from "./projectiles";
import skillfx from "./skillfx";
import seeThrough from "./seethrough";
import minimap from "./minimap";
import roomLoading from "./roomloading";
import preload from "./preload";
import help from "./ui/help";
import guide from "./guide";
import {eliteName, bossName} from "./names";
import {roomName} from "./ui/roomname";
import netclock from "./netclock";
import predict from './predict.js'
import rushUi from './ui/rush.js'
import eliteUi from './ui/elite.js'
import bossUi from './ui/boss.js'
import newYearGift from './ui/newyeargift.js'

/**
 * Основная сцена - собственно игра
 */
export default {start, stop}

// Запустим по окончании игры
let finalCallback = null;

// Монет у героя по последним данным: рост показываем над ним как "+N"
let heroCoins = null;
let heroExp = null;

// Кадр экрана: requestAnimationFrame
let frameRequest = null,
    lastFrameTime = null,
    stepTime = 0;

// После фоновой вкладки не догоняем пропущенное: анимации не проматываются
const MAX_FRAME_GAP = 100;

let started = false;

let rooms = {},
    room_id = null,
    // Сообщили серверу, что комната текущего входа загружена
    roomReadySent = false,
    // Костры комнаты - источники света
    fireLights = [],
    // Лагеря комнаты (круги безопасности) для миникарты
    camps = [],
    // Стойбища мобов (миникарта)
    lairs = [],
    room = null,

    // Камера. Совмещена со въюпортом
    camera = null,
    loots = {},
    teleports = {};
// Разовые события комнаты из all-info: применяем, когда отрисовка дойдет до их t
let timedEvents = [];
let soundCtx = null,
    soundMaster = null,
    soundSfx = null,
    soundAmbience = null,
    soundMusic = null,
    soundEngine = null,
    ambienceEngine = null;

let currentUnit = null;
// Настройки текущей комнаты: пересобираем окружение при правке в sound-test.html
let ambienceRoomSettings = null;

// Сбои создания героя подряд: первый раз переподключаемся, второй - просим обновить страницу
let heroCreateFailures = 0;


function start(callback) {
    // Сцена уже идёт: второй запуск продублировал бы обработчики и цикл отрисовки
    if (started) return;

    finalCallback = callback;

    rooms = {};

    netclock.reset();
    timedEvents = [];

    // Текущая комната. id и сама
    room_id = null;
    room = null;

    // Весь лут
    loots = {};

    // Телепорты
    teleports = {};


    const canvas = document.getElementById("canvas");
    // Создадим камеру по "канве"
    camera = new Camera(0, 0, canvas);

    // изменяем камеру под окно
    camera.resize();

    initSound();

    //При ресайзе окна браузера - изменяем камеру под окно
    window.addEventListener('resize', onResize);

    started = true;

    //Запросим аватара
    events.add('need-avatar');

    // Сервер не будит комнату ради фоновой вкладки без управления
    sendVisibility();
    document.addEventListener('visibilitychange', sendVisibility, false);

    events.on("signout",()=>{
        uistate.clear();
        events.logout().then(() => {
            events.disconnect();
            stop();
        });
    });

    events.on("disconnect", ()=>{
        stop();
    });

    events.on("reconnect", onReconnect);
    events.on("room", onRoom);
    events.on("hero", onHero);
    events.on("sound", onSound);
    events.on("target-info", onTargetInfo);

    //На клик мышью
    //TODO: в метод, в котором выделение юнита или отправка клика на сервер
    events.on("mouse-down-left", (eventName, pos)=>{
        if(!pos) return;

        // Shift+клик на ПК или долгое нажатие на телефоне: только выбрать, герой не идет
        const selectOnly = !!pos.selectOnly;

        if(!selectOnly) {
            entities.add(null, pos.x, pos.y+1, 'pointer', .35);
        }

        const isTouchClick = document.documentElement.classList.contains('touch');

        // Сундук в лагере и сундуки Лабиринта
        const chest = chestClick.hitAt(pos.x, pos.y);
        if (chest) {
            if (selectOnly) return;
            ui.dialog.cancelTalkTo();
            if (!chestClick.open(chest)) controller.stopClickMove();
            return;
        }
        if (!selectOnly) chestClick.cancel();

        // Каменный круг: приоритет над квестодателем, даже если тот стоит рядом/на нем
        const circle = teleportClick.circleAt(pos.x, pos.y, isTouchClick);
        if (circle && handleTeleportClick(circle)) return;

        let unit = pickUnit.pickUnit(pos.x, pos.y, isTouchClick);

        // Клик по вратам или входу в пещеру: ведем героя ко входу или показываем объяснение
        if (!unit) {
            const teleport = teleportClick.pickAt(pos.x, pos.y, isTouchClick);
            if (teleport && handleTeleportClick(teleport)) return;
        }

        //Если кликнули по юниту
        if(unit){

            // Сам герой: снимаем выбор с другого юнита; обычный клик по себе тоже ведет в точку клика
            if(unit.isHero) {
                if(currentUnit !== hero.unit) selectUnit(hero.unit);
                if(selectOnly) return;
                events.add('hero-target', pos);
                return;
            }

            // Если юнит еще не выбран
            if(!currentUnit || currentUnit.ID !== unit.ID){
                selectUnit(unit);
                //событие выбора игрока
                events.add('selectUnit', unit.ID);
            }

            // Спутник: только выделяем, герой к нему не идет
            if(unit.companion) return;

            if(selectOnly) return;

            //событие "цельмышью" для сервера
            events.add('hero-target', pos);
        }
        else{
            // Клик в мир снимает выбор: сохранить цель можно, двигаясь клавишами или джойстиком
            if(currentUnit !== hero.unit) selectUnit(hero.unit);

            if(selectOnly) return;

            events.add('hero-target', pos);
        }
    });

    //Взрывы, визуальные эффекты и другое...
    events.on("entity", onEntity);

    ui.skills.start();

    // Подобрали вещь - имя над героем цветом редкости
    ui.inventory.start((item) => {
        const label = ui.inventory.pickText(item);
        hero && hero.unit && floaters.addText(hero.unit, label.text, label.color);
    });
    ui.chest.start();
    teleportClick.setProvider(() => teleports);
    ui.shop.start();
    ui.circle.start();
    ui.gateinfo.start();
    ui.lore.start();
    ui.dialog.start();
    ui.quests.start();
    ui.journal.start();
    ui.side.start();
    ui.potion.start();
    ui.companion.start();
    ui.settings.start();
    ui.today.start();

    ui.top10.start();

    ui.chat.start();


    lastFrameTime = null;
    stepTime = 0;
    frameRequest = requestAnimationFrame(frame);
}


/**
 * Основной цикл: логика и анимация - с постоянным шагом STEP, движение и отрисовка - каждый кадр экрана
 */
function frame(now) {
    frameRequest = requestAnimationFrame(frame);

    const frameGap = lastFrameTime === null ? 0 : Math.min(now - lastFrameTime, MAX_FRAME_GAP);
    if (lastFrameTime !== null) {
        stepTime += frameGap;
    }
    lastFrameTime = now;

    while (stepTime >= constants.INTERVAL) {
        stepTime -= constants.INTERVAL;

        update();
        animate();
    }

    move();
    const own = hero.unit;
    ambienceEngine && ambienceEngine.update(frameGap / 1000, own ? own.x : null, own ? own.y : null);
    draw(camera);
}

/**
 * Героя создать не удалось - иначе так и висел бы экран «Вход в игру».
 * Сервер на повторный need-avatar не отвечает, пока герой в мире, поэтому повторяем переподключением:
 * сервер уберёт героя и после входа пришлёт его заново. Не вышло и со второго раза - просим обновить страницу
 */
function onHeroCreateFailed() {
    heroCreateFailures++;

    if (heroCreateFailures === 1) {
        // Отключение сразу останавливает сцену и пишет «Подключение к серверу» - наше сообщение после него
        events.disconnect();
        ui.waitScreen.show('Не удалось войти в игру, пробуем ещё раз');
        return;
    }

    ui.waitScreen.show('Не удалось войти в игру. Обновите страницу (Ctrl+F5)', false);
}


/**
 * Звук - один раз за жизнь страницы: контекст, шины master → sfx, загрузка звуков и разблокировка первым жестом
 */
function initSound() {
    if (soundEngine) return;

    soundCtx = new (window.AudioContext || window.webkitAudioContext)();
    soundMaster = soundCtx.createGain();
    soundSfx = soundCtx.createGain();
    soundAmbience = soundCtx.createGain();
    soundMusic = soundCtx.createGain();
    soundMaster.gain.value = 0.7;
    soundSfx.gain.value = 1.0;
    soundAmbience.gain.value = 0.7;
    soundMusic.gain.value = 0.5;
    soundSfx.connect(soundMaster);
    soundAmbience.connect(soundMaster);
    soundMusic.connect(soundMaster);
    soundMaster.connect(soundCtx.destination);

    const onLoaded = (id, ok, err) => {
        if (!ok) log(`звук не загружен: ${id} — ${err && err.message}`);
    };
    soundEngine = new SoundEngine(soundCtx, soundSfx);
    soundEngine.load(themeDefs(savedTheme()), onLoaded);
    ambienceEngine = new AmbienceEngine(soundCtx, soundAmbience);
    ambienceEngine.onError = (id, err) => log(`звук окружения не загружен: ${id} — ${err && err.message}`);
    ui.settings.setSoundHandler(applySoundSettings);

    // Звуковую тему выбирают и правят на странице sound-test.html: открытая игра переключается сразу
    window.addEventListener("storage", (e) => {
        if (e.key === THEME_KEY || (e.key === CUSTOM_KEY && savedTheme() === CUSTOM_THEME)) {
            soundEngine.replace(themeDefs(savedTheme()), onLoaded);
        }
        if (e.key === AMBIENCE_KEY && ambienceRoomSettings) {
            ambienceEngine && ambienceEngine.stop();
            setRoomAmbience(ambienceRoomSettings);
        }
    });

    const unlockAudio = () => {
        if (soundCtx.state !== "suspended") return;
        soundCtx.resume();
    };
    window.addEventListener("pointerdown", unlockAudio);
    window.addEventListener("keydown", unlockAudio);
}


function applySoundSettings(s) {
    if (!soundCtx || !soundMaster) return;
    const t = soundCtx.currentTime;
    soundMaster.gain.setTargetAtTime(s.mute ? 0 : 0.7, t, 0.02);
    soundSfx.gain.setTargetAtTime(s.sfx, t, 0.02);
    soundAmbience.gain.setTargetAtTime(s.ambience, t, 0.02);
    soundMusic.gain.setTargetAtTime(s.music, t, 0.02);
}


function stop() {
    // При выходе stop вызывается дважды: из signout и из disconnect
    if (!started) return;
    started = false;
    // До того, как окна закроются
    uistate.suspend();
    preload.stop();

    cancelAnimationFrame(frameRequest);

    chestClick.cancel();
    touch.stop();
    help.stop();
    guide.stop();
    ui.inventory.stop();
    ui.chest.stop();
    ui.shop.stop();
    ui.circle.stop();
    ui.gateinfo.stop();
    ui.lore.stop();
    ui.dialog.stop();
    ui.quests.stop();
    ui.journal.stop();
    ui.side.stop();
    ui.roomName.stop();
    ui.world.stop();
    ui.treasures.stop();
    ui.today.stop();
    ui.news.hide(true);
    newYearGift.close();
    ui.achievements.stop();
    minimap.reset();
    ui.potion.stop();
    ui.companion.stop();

    floaters.reset();
    projectiles.reset();
    skillfx.reset();
    heroCoins = null;
    heroExp = null;

    window.removeEventListener('resize', onResize);
    document.removeEventListener('visibilitychange', sendVisibility, false);

    events.off("signout");
    events.off("disconnect");
    events.off("mouse-down-left");

    events.off("reconnect", onReconnect);
    events.off("room", onRoom);
    events.off("hero", onHero);
    events.off("sound", onSound);
    events.off("target-info", onTargetInfo);

    events.off("click");
    events.off("entity");
    events.off("coin");

    units.reset();
    loots = {};
    timedEvents = [];
    hero.unit = null;
    entities.reset();

    ui.skills.stop();
    ui.heroInfo.stop();
    ui.unitInfo.stop();

    ui.top10.stop();

    ui.chat.stop();
    ui.classPanel.reset();

    // Звук не закрываем: после переподключения новый контекст снова ждал бы жеста игрока и грузил звуки заново
    soundEngine && soundEngine.stopAll();
    ambienceEngine && ambienceEngine.stop();
    finalCallback();
}

function onResize() {
    camera.resize();
}

function sendVisibility() {
    events.add('visibility', !document.hidden);
}


function onReconnect(event, type, data) {
    log('от сервера поступил reconnect');
    units.reset();
    loots = {};
    timedEvents = [];
    hero.unit = null;
}

/**
 * События "room"
 * @param event
 * @param type
 * @param data
 */
function onRoom(event, type, data) {

    if (data && data.t !== undefined) netclock.sample(data.t);

    // Получение комнаты
    if(type==="change") {
        try {
            if(!data.room) throw "Ошибка получения с сервера";

            const room = data.room;

            if (
                room.ID==undefined ||
                room.type==undefined ||
                !room.width ||
                !room.height
            ) throw "Ошибка получения с сервера";

            roomInit(room, data.players, data.hero, data.walls);
            rushUi.set(data.rush || null, room_id);
            eliteUi.set(data.elites);
            bossUi.set(data.boss || null);
            ui.roomName.show(room.ID, data.mobs);
            rooms[room.ID] && minimap.setRoom(room, rooms[room.ID], data.mobs);
            ui.world.setRooms(data.world, room.ID);
            if (Array.isArray(data.world)) preload.start(data.world.map((it) => it.map_file).filter(Boolean), () => roomReady(rooms[room_id]) && events.isConnected());
        }
        catch (e){
            log("Ошибка получения Комнаты. "+e);
            log(data);
        }
    }


    // Создание нового игрока
    if(type==="player-create") {
        try {
            if(!data.info) throw "Ошибка получения с сервера";

            var info = data.info;

            if (
                info.ID == undefined ||
                info.x == undefined ||
                info.y == undefined ||
                info.character_id == undefined ||
                info.room_id == undefined ||
                info.state == undefined ||
                info.level == undefined
            ) throw "Ошибка получения с сервера";

            const unit = new Unit(info);
            units.add(info.ID, unit);
        }
        catch (e){
            log("Ошибка получения игрока. "+e);
            log(data);
        }
    }


    // Информация об игроке: только изменившиеся поля
    if(type==="player-info") {
        try {
            if(!data.info) throw "Ошибка получения с сервера";

            var info = data.info;

            if (info.ID == undefined) throw "Ошибка получения с сервера";

            let unit = units.item(info.ID);
            if(unit) {

                unit.set(info, data.t);
            }
        }
        catch (e){
            log("Ошибка обновления игрока. "+e);
            log(data);
        }
    }


    // Игрок ушел
    if(type==="player-leave") {
        try {
            if(!data.ID) throw "Ошибка получения с сервера";

            let unit = units.item(data.ID);
            if(unit) {
                unit.destroy();
                units.remove(data.ID);
            }

        }
        catch (e){
            log("Ошибка удаления игрока. "+e);
            log(data);
        }
    }


    // Ворота пещеры открылись
    if (type === "gate-open") {
        const room = rooms[room_id];
        if (room && room.openGate) room.openGate(data.id);
        predict.openGate(data.id);
    }

    // Создание лута
    if(type==="loot-create") {
        try {
            if(!data.info) throw "Ошибка получения с сервера";

            var info = data.info;

            if (
                info.ID == undefined ||
                info.x == undefined ||
                info.y == undefined ||
                info.character_id == undefined ||
                info.room_id == undefined
            ) throw "Ошибка получения с сервера";

            if(info.room_id==room_id) {

                if (info.ID in loots===false){
                    loots[info.ID] = new Loot(info.room_id, info.x, info.y, info.character_id, info.ID, info.width, info.height);
                }
                else {
                    loots[info.ID].set(info.room_id, info.x, info.y, info.character_id, info.ID);
                }
            }
        }
        catch (e){
            log("Ошибка получения лута. "+e);
            log(data);
        }
    }


    // Создание декорации
    if(type==="cartoon-create") {
        try {
            if(!data.info) throw "Ошибка получения с сервера";

            var info = data.info;

            if (
                info.ID == undefined ||
                info.x == undefined ||
                info.y == undefined ||
                info.spriteset_id == undefined ||
                info.sprite_id == undefined ||
                info.room_id == undefined
            ) throw "Ошибка получения с сервера";

            if(info.room_id==room_id) {

                entities.addFromSet(info.ID, info.x, info.y, info.spriteset_id, info.sprite_id, 0, 0);
            }
        }
        catch (e){
            log("Ошибка получения декорации. "+e);
            log(data);
        }
    }


    // Информация о комнате
    if(type==="all-info") {
        try {
            if(!data.info) throw "Ошибка получения с сервера";

            var info = data.info;

            if('room_id' in info && info.room_id===room_id) {

                if ('npcs' in info) {
                    for (let id in info.npcs) {
                        let unit = units.item(id);
                        if (unit) {
                            unit.set(info.npcs[id], data.t);
                        }
                    }
                }

                if ('loot' in info) {
                    for (let id in info.loot) {

                        if (id in loots) {
                            loots[id].set(info.loot[id].room_id, info.loot[id].x, info.loot[id].y, info.loot[id].character_id, id);
                        }
                    }
                }

                if ('teleports' in info) {
                    for (let id in info.teleports) {

                        if (id in teleports) {
                            teleports[id].set(info.teleports[id]);
                        }
                        // Новый телепорт появился в комнате (выход из пещеры после победы)
                        else if (info.teleports[id].x !== undefined) {
                            const item = info.teleports[id];
                            teleports[id] = new Teleport(room_id, item.x, item.y, item.character_id, id, item.target, item.state, item.width, item.height);
                            teleports[id].kind = item.type || null;
                            teleports[id].depth = item.depth || null;
                            teleports[id].bossName = item.bossName || null;
                        }
                    }
                }

                if (Array.isArray(info.events)) {
                    const t = data.t === undefined ? -Infinity : data.t;
                    for (const event of info.events) timedEvents.push({t: t, event: event});
                }
            }
        }
        catch (e){
            log("Ошибка обновления комнаты. "+e);
            log(data);
        }
    }


    // Удаление лута
    if(type==="loot-remove") {
        try {
            if(!data.info) throw "Ошибка получения с сервера";

            var info = data.info;

            if (
                info.ID == undefined ||
                info.room_id == undefined
            ) throw "Ошибка получения с сервера";

            if(info.room_id===room_id) {

                if (info.ID in loots) {
                    delete loots[info.ID];
                }
            }
        }
        catch (e){
            log("Ошибка удаления лута. "+e);
            log(data);
        }
    }


    // Удаление картонок
    if(type==="cartoon-remove") {
        try {
            if(!data.info) throw "Ошибка получения с сервера";

            var info = data.info;

            if (
                info.ID == undefined ||
                info.room_id == undefined
            ) throw "Ошибка получения с сервера";

            if(info.room_id===room_id) {

                entities.removeByID(info.ID);
            }
        }
        catch (e){
            log("Ошибка удаления картонки. "+e);
            log(data);
        }
    }


    // Создание нового моба
    if(type==="npc-create") {
        try {
            if(!data.info) throw "Ошибка получения с сервера";

            var info = data.info;

            if (
                info.ID == undefined ||
                info.x == undefined ||
                info.y == undefined ||
                info.character_id == undefined ||
                info.room_id == undefined ||
                info.state == undefined
            ) throw "Ошибка получения с сервера";


            const unit = new Unit(info);
            units.add(info.ID, unit);
        }
        catch (e){
            log("Ошибка получения моба. "+e);
            log(data);
        }
    }

    // Удаление моба
    if(type==="npc-remove") {
        try {
            if(!data.info) throw "Ошибка получения с сервера";

            var info = data.info;

            if (
                info.ID == undefined ||
                info.room_id == undefined
            ) throw "Ошибка получения с сервера";

            // Умирает, когда отрисовка дойдет до последних снимков (событие применяется по t в move)
            let unit = units.item(info.ID);
            if (unit) data.gone ? unit.vanish() : unit.die();

        }
        catch (e){
            log("Ошибка удаления моба. "+e);
            log(data);
        }
    }
}


// Взрывы, визуальные эффекты и другое из рассылки комнаты
function onEntity(eventName, type, data){
    if(type==="remove-coin" && data.room_id===room_id){

        entities.add(null, data.x, data.y, 'boom1', .65);

    }

    if(type==="teleport-target" && data.room_id===room_id){

        entities.add(null, data.x, data.y, 'barier', 0.65);
    }

    if(type==="push-effect" && data.room_id===room_id){

        entities.add(null, data.x, data.y, 'push1', 0.15);
    }

    if(type==="explode" && data.room_id===room_id){

        entities.add(null, data.x, data.y, 'boom1', 0.65);
    }

    if(type==="mine" && data.room_id===room_id && data.id){

        entities.add(data.id, data.x, data.y, 'blackboom', data.life || 8);
    }

    if(type==="mine-remove" && data.room_id===room_id && data.id){

        entities.removeByID(data.id);
    }

    if((type==="charge" || type==="whirl" || type==="blink") && data.room_id===room_id){
        skillfx.add(findUnit(data.id), type, data);
    }

    if(type==="interrupt" && data.room_id===room_id){
        floaters.addText(findUnit(data.id), 'Сбит!', '#ffd23f');
    }
}


// Применить разовое событие комнаты, когда отрисовка дошла до его t
function applyTimedEvents(renderTime){
    if (!timedEvents.length) return;

    const due = [];
    timedEvents = timedEvents.filter((item) => {
        if (item.t > renderTime) return true;
        due.push(item.event);
        return false;
    });

    for (const entry of due) {
        if (entry.event === 'entity') onEntity('entity', entry.type, entry.data || {});
        else onRoom('room', entry.type, entry.data || {});
    }
}

// Клик по вратам/пещере: закрыто - окно с объяснением, открыто - идем ко входу спереди
function handleTeleportClick(teleport) {
    if (teleport.kind === 'circle') {
        controller.stopClickMove();
        followTarget.reset();
        followTarget.send(teleportClick.entrancePoint(teleport));
        return true;
    }

    if (teleport.kind === 'gate') {
        if (getHeroLevel() < teleport.target.min_level || !sealsComplete(teleport.room_id)) {
            controller.stopClickMove();
            ui.gateinfo.openGate({
                room: teleport.room_id,
                target: teleport.target.room_id,
                level: getHeroLevel(),
                minLevel: teleport.target.min_level,
            });
            return true;
        }
        controller.stopClickMove();

        const walk = () => {
            followTarget.reset();
            followTarget.send(teleportClick.entrancePoint(teleport));
        };

        // Побежденного хранителя можно вызвать снова: спросим, пройти или сразиться
        if (rematchReady(teleport.room_id)) {
            ui.gateinfo.openRematch({
                target: teleport.target.room_id,
                pass: () => {
                    events.add('guardian-pass', {});
                    walk();
                },
                fight: () => {
                    events.add('guardian-rematch', {});
                    walk();
                },
            });
            return true;
        }

        walk();
        return true;
    }

    if (teleport.kind === 'cave') {
        if (!teleport.caveOpen()) {
            controller.stopClickMove();
            ui.gateinfo.openCave({room: teleport.room_id, bossName: teleport.bossName});
            return true;
        }
        controller.stopClickMove();
        followTarget.reset();
        followTarget.send(teleportClick.entrancePoint(teleport));
        return true;
    }

    return false;
}


function onHero(event, type, data) {

    if (data && data.t !== undefined) netclock.sample(data.t);

    if(type=="rush") {
        rushUi.set(data.rush, room_id);
        return;
    }

    if(type=="notice") {
        hero && hero.unit && floaters.addText(hero.unit, data.text, '#ffd54a', data.life);
        return;
    }

    if(type=="boss") {
        const BOSS_NOTICE = 4;
        bossUi.set(data.boss || null);
        ui.world.refresh();
        if (!data.what || !hero || !hero.unit) return;

        const here = data.room === hero.unit.room_id,
            name = data.character_id ? bossName(data.character_id, data.skill) : 'Босс';

        if (data.what === 'left') here && floaters.addText(hero.unit, name + ' скрылся', '#c8c8c8', BOSS_NOTICE);
        else if (data.what === 'killed') here && floaters.addText(hero.unit, name + ' повержен!', '#ffd23f', BOSS_NOTICE);
        else if (here) floaters.addText(hero.unit, name + ' где-то рядом!', '#ff8a2a', BOSS_NOTICE);
        else if (ui.world.isUnlocked(data.room)) floaters.addText(hero.unit, name + ' — ' + roomName(data.room), '#ff8a2a', BOSS_NOTICE);
        return;
    }

    if(type=="elite") {
        const ELITE_NOTICE = 4;
        eliteUi.set(data.elites);
        ui.world.refresh();
        if (!data.what || !hero || !hero.unit) return;

        const here = data.room === hero.unit.room_id,
            name = eliteName(data.character_id, data.skill);

        if (data.what === 'left') here && floaters.addText(hero.unit, name + ' скрылся', '#c8c8c8', ELITE_NOTICE);
        else if (here) floaters.addText(hero.unit, name + ' где-то рядом!', '#ffd23f', ELITE_NOTICE);
        else if (ui.world.isUnlocked(data.room)) floaters.addText(hero.unit, name + ' — ' + roomName(data.room), '#ffd23f', ELITE_NOTICE);
        return;
    }

    if(type=="newyear") {
        newYear.setGiftDay(data.day);
        return;
    }

    if(type=="newyear-gift") {
        newYearGift.show(data);
        return;
    }

    if(type=="cemetery") {
        cemetery.set(data);
        return;
    }

    // Невидимые стены для предсказания движения (закрытый вход в пещеру, запертые ворота)
    if(type=="walls") {
        predict.setWalls(data.walls || []);
        return;
    }

    // Печати пределов: проходы вперед показывают замок и прогресс
    if(type=="seals") {
        setSeals(data);
        return;
    }

    // Открытые фрагменты предания
    if(type=="lore") {
        ui.lore.update(data);
        return;
    }

    // Ключи, осколки и другие ценности героя
    if(type=="treasures") {
        ui.treasures.update(data);
        return;
    }

    if(type=="achievements") {
        ui.achievements.update(data);
        return;
    }

    // Какие круги открыты
    if(type=="circles") {
        setCirclesOpened(data.list);
        ui.circle.refresh();
        return;
    }

    // Встали на каменный круг: окно выбора комнаты
    if(type=="circle-open") {
        if (Array.isArray(data.world)) ui.world.setRooms(data.world, data.room);
        // Только что пробужденный круг показываем всегда
        if (uistate.allowCircle() || data.discovered) ui.circle.open(data);
        return;
    }

    // Где сейчас другие герои (при входе, выходе и смене комнаты)
    if(type=="world") {
        if (Array.isArray(data.world)) {
            ui.world.setRooms(data.world);
            ui.circle.refresh();
        }
        return;
    }

    // Создание героя при входе
    if(type=="hero-create") {

        try {

            if (!data.info) throw "Ошибка получения с сервера";

            var info = data.info;

            if (
                info.ID == undefined ||
                info.x == undefined ||
                info.y == undefined ||
                info.character_id == undefined ||
                info.room_id == undefined ||
                info.state == undefined ||
                info.coins_count == undefined ||
                info.level == undefined ||
                info.levelupCounter == undefined ||
                info.speed == undefined
            ) throw "Ошибка получения с сервера";

            if(!hero.unit) {
                hero.unit = new Unit(info, true);
            }
            else{
                hero.unit.set(info);
            }

            units.add('['+info.ID+']', hero.unit);

            hero.speed = info.speed;
            heroCoins = info.coins_count;
            heroExp = info.exp;

            ui.heroInfo.start();
            ui.heroInfo.update(info);
            ui.classPanel.update(info);
            ui.shop.update(info, hero.unit);
            ui.circle.update(info);
            ui.world.update(info);
            ui.dialog.update(info);
            ui.quests.update(info);
            ui.potion.update(info);
            ui.companion.update(info);
            ui.side.update(info);
            ui.heroTab.update(info, hero.unit);
            setHeroLevel(info.level);

            selectUnit(hero.unit);
            ui.unitInfo.start();
            ui.unitInfo.setClearHandler(() => {
                selectUnit(hero.unit);
                ui.unitInfo.update(null);
            });
            ui.unitInfo.update(currentUnit);

            ui.waitScreen.hide();

            controller.start();
            controller.setClickPad(camera);
            touch.start();
            touch.setClickPad(camera);
            touch.setTapHandler((x, y) => talkClick.tapAt(x, y));
            help.start();
            uistate.resume(hero.unit.name);

            //Если ткущая комната отсутствует или не та - шлем на сервер запрос
            if(!room_id || room_id != info.room_id) {
                room_id = null;
                events.add('need-room', info.room_id);
            }
            camera && camera.setFollower(hero.unit);

            heroCreateFailures = 0;
        }
        catch (e){
            log("Ошибка создания Героя. "+e);
            log(data);
            onHeroCreateFailed();
        }
    }


    // Информация о герое: только изменившиеся поля
    if(type=="hero-info") {
        try {
            if(!data.info) throw "Ошибка получения с сервера";
            if(!hero.unit) throw "Нет героя";

            hero.unit.set(data.info, data.t);

            var info = hero.unit.data;

            if (
                info.ID == undefined ||
                info.x == undefined ||
                info.y == undefined ||
                info.character_id == undefined ||
                info.room_id == undefined ||
                info.state == undefined ||
                info.coins_count == undefined ||
                info.level == undefined ||
                info.levelupCounter == undefined ||
                info.speed == undefined
            ) throw "Ошибка получения с сервера";

            hero.speed = info.speed;

            if (heroCoins !== null && info.coins_count > heroCoins) {
                floaters.add(hero.unit, info.coins_count - heroCoins);
            }
            heroCoins = info.coins_count;

            if (heroExp !== null && info.exp > heroExp) {
                floaters.add(hero.unit, info.exp - heroExp, 'exp');
            }
            heroExp = info.exp;

            ui.heroInfo.update(info, info.ID);
            ui.classPanel.update(info);
            ui.shop.update(info, hero.unit);
            ui.circle.update(info);
            ui.world.update(info);
            ui.dialog.update(info);
            ui.quests.update(info);
            ui.potion.update(info);
            ui.companion.update(info);
            ui.side.update(info);
            ui.heroTab.update(info, hero.unit);
            setHeroLevel(info.level);
        }
        catch (e){
            log("Ошибка обновления Героя. "+e);
            log(data);
        }
    }
}

function onSound(event, type, data) {
    // звуковые уведомления: все звуки комнаты за тик
    if(type=="notice") {
        try {
            if(!data.list || data.room_id == undefined) throw "Ошибка получения с сервера";

            if(!hero || !hero.unit || hero.unit.room_id != data.room_id) return; //TODO: не юнит, а камера

            const heroX = hero.unit ? hero.unit.x : 0;
            const heroY = hero.unit ? hero.unit.y : 0;

            for(const info of data.list) {
                const dx = (info.x != null ? info.x : heroX) - heroX;
                const dy = (info.y != null ? info.y : heroY) - heroY;
                soundEngine && soundEngine.play(info.ID, {
                    x: dx,
                    y: dy,
                    // volume — если хотите переопределить базовую громкость из SOUND_DEFS
                });
                if (info.a) addShot(info);
            }
        }
        catch (e){
            log("Ошибка звука. "+e);
            log(data);
        }
    }
}

// ID с сервера может прийти без скобок
function findUnit(ID) {
    return units.item(ID) || units.item('[' + ID + ']');
}

/**
 * Снаряд дальнего удара: юниты на экране отстают от сервера на задержку отрисовки - запускаем, когда они дойдут
 * @param info - {a: атакующий, t: цель, k: вид}
 */
function addShot(info) {
    setTimeout(() => projectiles.add(findUnit(info.a), findUnit(info.t), info.k), netclock.delay());
}


/**
 * Каждый кадр: юниты между снимками с сервера и камера за героем
 */
function move(){
    netclock.update();
    const renderTime = netclock.renderTime(),
        heroRenderTime = netclock.heroRenderTime();

    applyTimedEvents(renderTime);

    const own = hero.unit,
        pose = own && {state: own.state, faza: own.faza, sprite: own.currentSpriteNum};

    for (const unit of units.toArray()) {
        unit.interpolate(unit === hero.unit ? heroRenderTime : renderTime);
    }

    if (own) {
        predict.frame(own);
        // Снимок сервера с другой позой не должен начинать анимацию заново
        if (own.state === pose.state) {
            own.faza = pose.faza;
            own.currentSpriteNum = pose.sprite;
        }
        own.syncEffects();
    }

    camera && camera.update(room);
}


/**
 * Логика на клиенте с шагом STEP
 */
function update(){

    // Выбранный юнит остался в комнате, из которой ушли: рамка цели не должна висеть
    if(currentUnit && currentUnit !== hero.unit && units.item(currentUnit.ID) !== currentUnit) {
        selectUnit(hero.unit || null);
        ui.unitInfo && ui.unitInfo.update(null);
    }

    if(currentUnit) {
        //Показать выбранного юнита в окне юнита
        ui.unitInfo && ui.unitInfo.update(currentUnit);
    }

    //Сущности
    entities.each((entity, index)=>{

        entity.update();

        //Удалим отработавшие сущности
        if(entity.isDie()){
            entities.remove(index);
        }
    });

}


/**
 * Анимация
 */
function animate(){

    //Юниты (включая самого героя)
    for (const unit of units.toArray()) {
        if(unit.room_id==room_id) {
            unit.animate();
        }
        if(unit.isGone()) {
            units.remove(unit.ID);
            if(currentUnit === unit) selectUnit(hero.unit);
        }
    }

    //Лут
    for (let i in loots) {
        loots[i].animate(constants.STEP);
    }

    floaters.update(constants.STEP);
    campZones.update(hero.unit, constants.STEP);
    chestClick.update();
    projectiles.update(constants.STEP);
    skillfx.update(constants.STEP);

    //Телепорты
    for (let i in teleports) {
        teleports[i].animate(constants.STEP);
    }

    //Сущности
    entities.each( (entity) => {
        entity.animate();
    });

    //Комнатные сущности
    if(room && room.cartoons) {
        room.cartoons.forEach((cartoon) => {
            cartoon.animate && cartoon.animate();
        });
    };

}


/**
 * Отрисовка на камеру
 * @param camera
 */
function draw(camera){

    // Комната
    room && room.draw(camera);

    // Телепорты
    setHeroPoint(hero.unit);
    // Врата и входы в пещеры - ниже, по глубине
    for (let i in teleports) {
        if (!teleports[i].standing()) teleports[i].draw(camera);
    }

    // Круги лагерей и вытоптанная земля стойбищ - на земле, под юнитами
    campZones.drawGround(camera);
    lairZones.drawGround(camera);
    roomFeatures.drawGround(camera);

    // Свечение лечения - на земле, под юнитами
    projectiles.drawGround(camera);


    let renderArray = [];

    // Врата и входы в пещеры
    for (let i in teleports) {
        if (teleports[i].standing()) renderArray.push({y: teleports[i].baseY(), item: teleports[i]});
    }

    // Лут
    for (let i in loots) {
        let item = loots[i];
        renderArray.push({y: item.y, item: item});
    }

    // Сундук героя в лагере
    if (campChest.active()) renderArray.push({y: campChest.y(), item: campChest});

    // Сундуки в тупиках Лабиринта
    for (const chest of roomFeatures.chests()) {
        renderArray.push({y: chest.y, item: {draw: (cam) => roomFeatures.drawChest(cam, chest)}});
    }

    //Юниты
    for (let unit of units.toArray()) {
        if(unit.room_id==room_id) {
            renderArray.push({y: unit.y, item: unit});
        }
    }

    //Сущности
    entities.each( (item) => {
        renderArray.push({y: item.y, item: item});
    });

    //Комнатные сущности
    if(room && room.cartoons) {
        room.cartoons.forEach((item) => {
            renderArray.push({y: item.y, item: item});
        });
    };

    // Камни по границе лагерей и декорации стойбищ
    renderArray.push(...campZones.stones(), ...lairZones.items(), ...newYear.items());
    if (room_id === cemetery.ROOM) renderArray.push(...cemetery.items());

    renderArray.sort((a, b)=>{
        return a.y - b.y;
    });

    seeThrough.update(renderArray, units.toArray().filter((unit) => unit.room_id == room_id), camera);
    for(let i in renderArray){
        seeThrough.draw(renderArray[i].item, camera);
    }

    for (let i in teleports) {
        teleports[i].drawOverlay(camera);
    }

    projectiles.draw(camera);
    skillfx.draw(camera);

    // Свет и частицы комнаты - поверх мира, под надписями
    atmosphere.draw(camera, {
        hero: hero.unit,
        teleports,
        lights: (room && room.lights ? fireLights.concat(room.lights) : fireLights).concat(roomFeatures.lights()),
    });

    // Надписи поверх всего
    floaters.draw(camera);

    guide.draw({camera, hero: hero.unit, units: units.toArray(), teleports, lairs, roomId: room_id});
    ui.skills.update({hero: hero.unit, units: units.toArray(), roomId: room_id});

    minimap.draw({camera, units: units.toArray(), teleports, loots, camps, lairs,
        gate: room_id === cemetery.ROOM ? cemetery.gate() : null});

    const circle = Object.values(teleports).find((teleport) => teleport.kind === 'circle');
    ui.quests.setSleepingCircle(circle && getHeroLevel() >= 3 && !isCircleOpened(circle.room_id) ? circle.room_id : null);

    roomLoading.draw(camera, room);
    reportRoomReady(room);
}


// Комната загружена (у обычной комнаты loadProgress нет - она готова сразу)
function roomReady(current) {
    return !!current && (!current.loadProgress || current.loadProgress() >= 1);
}


// Сервер держит героя неподвижным и неуязвимым, пока не сообщим, что комната готова
function reportRoomReady(current) {
    if (roomReadySent || !roomReady(current)) return;

    roomReadySent = true;
    events.add('room-ready', room_id);
    ui.news.showOnEntry(hero.unit ? hero.unit.level : 1, () => ui.today.showOnEntry());
}


/**
 * Установка отображаемой комнаты
 * @param settings
 * @param players
 * @param hero
 */
function roomInit(settings, players, heroUnit, walls){

    //Зачистим если не впервой
    for(let i in loots){ delete loots[i];}
    for(let i in teleports){ delete teleports[i];}
    loots = {};
    teleports = {};
    room = null;
    chestClick.cancel();
    campChest.set(null);
    roomFeatures.reset();
    entities.reset();
    units.reset(true);
    projectiles.reset();
    skillfx.reset();
    seeThrough.reset();
    timedEvents = [];


    room_id = settings.ID;
    roomReadySent = false;
    predict.start();
    chestClick.start();
    predict.setRoom(settings, walls);
    // Пещеры: своя атмосфера по теме (crypt/lair/dark)
    atmosphere.setRoom(settings.dungeon && settings.dungeon.theme ? 'dungeon-' + settings.dungeon.theme : room_id);

    // Сделаем комнату или возмем из кеша
    if(settings.ID in rooms){
        room = rooms[settings.ID];
    }
    else{
        if(settings.type==='loaded'){
            room = new LoadedRoom(settings);
        }
        else{
            room = new LightRoom(settings.width, settings.height, settings.environment_id, settings.entities_num);
        }

        rooms[settings.ID] = room;
    }

    camps = settings.camps || [];
    campZones.set(camps);
    campChest.set(settings.chest || null);
    roomFeatures.set(settings.features || null);
    lairs = settings.lairs || [];
    lairZones.set(lairs);
    newYear.setRoom(settings);
    fireLights = [];
    if('cartoons' in settings){
        for(const item of settings.cartoons){
            entities.addFromSet(item.ID, item.x, item.y, item.spriteset_id, item.sprite_id, 0, Math.random());
            // Костры светятся (atmosphere.js): спрайт 64×64 рисуется вверх от точки
            if (item.spriteset_id === 'campfire') fireLights.push({x: item.x + 32, y: item.y - 22});
        }
    }

    if('loot' in settings){
        for(const item of settings.loot){

            loots[item.ID] = new Loot(room_id, item.x, item.y, item.character_id, item.ID, item.width, item.height);
        }
    }

    if('teleports' in settings){
        for(const item of settings.teleports){

            teleports[item.ID] = new Teleport(room_id, item.x, item.y, item.character_id, item.ID, item.target, item.state, item.width, item.height);
            teleports[item.ID].kind = item.type || null;
            teleports[item.ID].depth = item.depth || null;
            teleports[item.ID].bossName = item.bossName || null;
        }
    }

    if('npcs' in settings){
        for(const item_id in settings.npcs){
            let item = settings.npcs[item_id];
            units.add(item.ID, new Unit(item));
        }
    }

    if(players){
        for(const item_id in players){
            let item = players[item_id];
            units.add(item.ID, new Unit(item));
        }
    }

    setRoomAmbience(settings);
}


/** Окружение комнаты: фон, случайные звуки и звуки объектов (костер лагеря, кузница Профессора) */
function setRoomAmbience(settings) {
    ambienceRoomSettings = settings;
    if (!ambienceEngine) return;
    const key = settings.dungeon ? 'dungeon' : settings.ID,
        plan = roomAmbience(key),
        objects = [];
    for (const obj of plan.objects || []) {
        if (obj.type === 'campfire') {
            for (const camp of camps) objects.push({ ...obj, x: camp.x, y: camp.y });
        }
        else if (obj.type === 'smith') {
            let prof = null;
            const npcs = settings.npcs || {};
            for (const id in npcs) {
                if (npcs[id] && npcs[id].character_id === 'prof') { prof = npcs[id]; break; }
            }
            if (prof) objects.push({ ...obj, x: prof.x, y: prof.y });
            else if (camps.length) objects.push({ ...obj, x: camps[0].x + 40, y: camps[0].y + 20 });
        }
    }
    ambienceEngine.setRoom(key, { background: plan.background, random: plan.random, objects });
}

/**
 * Выбранный юнит: рамка цели и метка в мире; сам герой или пусто - выбора нет
 */
function selectUnit(unit) {
    currentUnit = unit;
    const id = unit && unit !== hero.unit ? unit.ID : null;
    setSelectedUnit(id);
    ui.unitInfo && ui.unitInfo.setTargetInfo(null);
    events.add('target-unit', id);
}


// Ответ сервера по выбранной цели: опыт за убийство и активные задания на этого моба
function onTargetInfo(eventName, type, data) {
    if (!data || !currentUnit || data.id !== currentUnit.ID) return;
    ui.unitInfo && ui.unitInfo.setTargetInfo(data);
    ui.unitInfo && ui.unitInfo.update(currentUnit);
}


