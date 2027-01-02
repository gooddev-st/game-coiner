/**
 * Подсказки новичку: строка «что делать» и стрелка к цели. Шаг вычисляется из состояния героя.
 * На Гьялларброде помогают выбраться: до 6-го уровня к выходу, дальше - к Доброславу
 */
import ui from "./ui/ui";
import inventory from "./ui/inventory";
import merge from "./ui/merge";
import {anyOpen} from "./ui/modal";
import {sealsComplete, guardianWon, isOpened as isCircleOpened} from "./circles";
import gatePlan from "./gate_plan";
import newYear from "./newyear";
import rushUi from "./ui/rush";
import eliteUi from "./ui/elite";
import bossUi from "./ui/boss";
import {roomName} from "./ui/roomname";
import {questGiverName} from "./names";

export default {draw, stop, enabled, setEnabled, setFocus, clearFocus};

const KEY = 'coiner_guide',
    NOTED_KEY = 'coiner_guide_noted',
    SHOW_TIME = 6000,
    IDLE_HIDE_TIME = 10000,
    NOTE_TIME = 6000,
    NEWBIE_BELOW = 3,
    PAID_RETURN_FROM = 6,
    LOW_HEALTH = 0.35,
    // Ближе этого стрелка у героя не нужна
    NEAR = 150,
    AROUND = 70,
    EDGE = 56;

const element = document.getElementById('guide'),
    textElement = element && element.querySelector('.guide-text'),
    noteElement = element && element.querySelector('.guide-note'),
    roomBanner = document.getElementById('room-banner');

let items = [],
    heroClass = null,
    stepKey = '',
    collapsed = false,
    idleHidden = false,
    idleTimer = null,
    expandedAt = 0,
    noteTimer = null,
    // Цель, выбранная в карточке «Сегодня»: ведет стрелку раньше автоподсказок
    focus = null;

inventory.subscribe((type, data) => {
    if (type !== 'update') return;
    items = data.items || [];
    heroClass = data.heroClass;
});


function read(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
}


function write(key, value) {
    try {
        value === null ? localStorage.removeItem(key) : localStorage.setItem(key, value);
    } catch (e) {}
}


function enabled() {
    return read(KEY) !== 'off';
}


function setEnabled(value) {
    write(KEY, value ? null : 'off');
}


function hide() {
    if (element) element.style.display = 'none';
    expandedAt = 0;
    clearTimeout(idleTimer);
    idleTimer = null;
}


function stop() {
    hide();
    stepKey = '';
    focus = null;
    idleHidden = false;
    clearTimeout(noteTimer);
    if (noteElement) noteElement.textContent = '';
}


/**
 * @param next - {type, room?, id?} из карточки «Сегодня» или null
 */
function setFocus(next) {
    focus = next || null;
    if (focus) {
        stepKey = '';
        collapsed = false;
        expandedAt = 0;
    }
}


function clearFocus() {
    focus = null;
}


function setCollapsed(value) {
    collapsed = value;
    expandedAt = 0;
    clearTimeout(idleTimer);
    idleTimer = null;
    idleHidden = false;
    if (value && element) {
        idleTimer = setTimeout(() => {
            idleHidden = true;
            element.style.display = 'none';
        }, IDLE_HIDE_TIME);
    }

    if (value && !read(NOTED_KEY)) {
        write(NOTED_KEY, '1');
        noteElement.textContent = 'Текст подсказки - здесь. Выключить совсем - в настройках ⚙';
        noteTimer = setTimeout(() => { noteElement.textContent = ''; }, NOTE_TIME);
    }
}


/**
 * Плашка с текстом шага. Новый шаг разворачивает её, дальше она сворачивается в «?» сама или по нажатию
 */
function show(current, level, roomId) {
    if (!element) return;

    if (current.urgent) {
        idleHidden = false;
        clearTimeout(idleTimer);
        idleTimer = null;
    }
    else {
        // Счётчик внутри текста («2/5») - тот же шаг
        const key = roomId + '|' + current.text.replace(/\d+\s*\/\s*\d+/g, '');
        if (key !== stepKey) {
            stepKey = key;
            collapsed = false;
            idleHidden = false;
            expandedAt = 0;
            clearTimeout(idleTimer);
            idleTimer = null;
        }

        if (!collapsed) {
            const now = Date.now();
            if (!expandedAt) expandedAt = now;
            // Новичку даём дочитать: у него сворачивается только по нажатию
            if (level >= NEWBIE_BELOW && now - expandedAt > SHOW_TIME) setCollapsed(true);
        }
    }

    element.style.display = collapsed && idleHidden && !current.urgent ? 'none' : '';
    element.classList.toggle('urgent', !!current.urgent);
    element.classList.toggle('collapsed', collapsed && !current.urgent);
    if (textElement.textContent !== current.text) textElement.textContent = current.text;
}


// Касание обрабатываем сами: click не приходит, пока другой палец на джойстике
function onPress(target, handler) {
    target.addEventListener('touchend', (e) => {
        e.preventDefault();
        handler();
    }, {passive: false});
    target.addEventListener('click', () => {
        target.blur();
        handler();
    }, false);
}


if (element) {
    onPress(element.querySelector('.guide-card'), () => setCollapsed(true));
    onPress(element.querySelector('.guide-more'), () => setCollapsed(false));
}


function center(object) {
    return {x: object.x + (object.width || 0) / 2, y: object.y - (object.height || 0) / 2};
}


function nearest(from, list) {
    let best = null,
        distance = Infinity;

    for (const point of list) {
        const d = Math.hypot(point.x - from.x, point.y - from.y);
        if (d < distance) {
            best = point;
            distance = d;
        }
    }

    return best;
}


/**
 * Что сейчас делать: {text, target} или null
 */
function step({hero, units, teleports, lairs, roomId}) {
    const level = hero.data.level,
        from = center(hero),
        live = (character) => units
            .filter((unit) => unit.room_id === roomId && unit.data.character_id === character && unit.data.health > 0)
            .map(center),
        mobUnits = units.filter((unit) => unit.room_id === roomId && !unit.isHero && unit.data.talk !== 1 &&
            unit.data.health > 0 && unit.data.family),
        mobPoints = (filter) => mobUnits.filter(filter || (() => true)).map(center),
        giver = () => nearest(from, live(roomId === 'start' ? 'prof' : 'doc')),
        lairPoints = () => (lairs || []).map((lair) => ({x: lair.x, y: lair.y})),
        caveTp = Object.values(teleports || {}).find((teleport) => teleport.kind === 'cave' && teleport.room_id === roomId);

    if (enabled() && roomId === 'finish') {
        if (level >= PAID_RETURN_FROM) {
            return {text: 'Доброслав за монеты вернёт тебя туда, где ты погиб', target: nearest(from, live('mentor'))};
        }
        const exits = Object.values(teleports).filter((teleport) => !['cave', 'gate', 'circle'].includes(teleport.kind)).map(center);

        return {text: 'Ты на Гьялларброде. Иди по стрелке к выходу', target: nearest(from, exits)};
    }

    if (enabled() && hero.data.health < hero.data.maxHealth * LOW_HEALTH) {
        return {text: hero.data.potions ? 'Мало здоровья: выпей зелье (Q)' : 'Мало здоровья: отойди от врагов и отдышись', urgent: true};
    }

    // Выбранная строка карточки «Сегодня» ведет стрелку, пока цель существует
    if (focus) {
        const focused = focusStep({hero, roomId, from, teleports, mobUnits, mobPoints, lairPoints, caveTp, giver}, focus);
        if (focused) return focused;
        focus = null;
    }

    if (!enabled()) return null;

    // Арена хранителя: объясняем, что проход охраняется, и ведем к хранителю
    if (String(roomId).startsWith('arena:')) {
        const origin = String(roomId).split(':')[1],
            next = gatePlan.forwardRoom(origin),
            exit = Object.values(teleports || {}).find((teleport) => teleport.kind === 'cave-exit'),
            guardian = mobUnits.filter((unit) => unit.data.name).map(center);

        if (guardian.length) {
            return {
                text: 'Ой! Проход охраняется! Победи хранителя' + (next ? ' и пройди ' + gatePlan.targetPhrase(next) : ''),
                target: nearest(from, guardian),
            };
        }
        if (exit) {
            return {
                text: next ? 'Хранитель повержен! Пройди ' + gatePlan.targetPhrase(next) : 'Хранитель повержен! Возвращайся назад',
                target: center(exit),
            };
        }
        return null;
    }

    // Недельные задания стрелкой не ведем, только готовые к сдаче
    const list = ui.quests.list().filter((quest) => !quest.week || quest.state === 'done'),
        gateQuest = list.find((quest) => quest.state === 'active' && quest.kind === 'gate' && quest.room === roomId),
        gate = Object.values(teleports || {}).find((teleport) => teleport.kind === 'gate' && teleport.room_id === roomId),
        // Врата уже открыты (три печати и уровень): это главная цель, даже если есть другие задания
        gateReady = gate && sealsComplete(roomId) && level >= ((gate.target && gate.target.min_level) || 1);

    if (gateReady) {
        return {
            text: gateQuest ? gateQuest.text : (guardianWon(roomId) ? 'Пройди через врата ' + gatePlan.targetPhrase(roomId) : 'Войди во врата и победи хранителя'),
            target: center(gate),
        };
    }

    const done = list.find((quest) => quest.state === 'done' && (quest.giver === roomId || quest.kind === 'merge' || quest.week));

    if (done) return {text: 'Задание выполнено: вернись за наградой', target: giver()};

    // Подсказки новичку до 3-го уровня: надеть новую вещь
    if (level < NEWBIE_BELOW) {
        const spare = items.find((item) => !item.equipped && (!item.class || item.class === heroClass) && !items.some((it) => it.equipped && it.slot === item.slot));
        if (spare) return {text: 'Новая вещь: открой ☰ → «Вещи» и надень'};
    }

    // Первое объединение вещей: ведем к торговцу этой комнаты
    if (merge.ready()) {
        const trader = giver(),
            who = questGiverName(roomId, 3);

        if (trader) return {text: 'Три вещи можно объединить в лучшую: поговори с ' + who, target: trader};
    }

    const plan = gateQuest ? gatePlan.build(roomId, list) : [],
        selectedKey = gateQuest ? gatePlan.chosenKey(roomId) : null,
        selectedItem = selectedKey ? plan.find((item) => item.key === selectedKey && !item.done) : null;

    // Выбранный в плане печатей пункт ведет стрелку раньше обычных приоритетов
    if (gateQuest && gate && selectedItem) return planStep(selectedItem, {from, roomId, giver, mobPoints, lairPoints, caveTp});

    // Активная пещера важнее боя: задание просит пройти пещеру этого предела
    const dungeon = list.find((quest) => quest.state === 'active' && quest.kind === 'dungeon' && quest.room === roomId);
    if (dungeon) return {text: dungeon.text + ' — войди в пещеру', target: caveTp ? center(caveTp) : null};

    // Активный бой: ведем к подходящим мобам этой комнаты
    const combat = list.find((quest) => quest.state === 'active' && (
        (quest.room === roomId && ['kill', 'commander', 'rank'].includes(quest.kind)) || quest.kind === 'killAny'));

    if (combat) {
        const targets = mobPoints(combatFilter(combat)),
            newbieGob = level < NEWBIE_BELOW && combat.kind === 'kill' && combat.mob === 'gob';

        return {
            text: newbieGob ? 'Бей гоблинов: тапни или кликни по гоблину' : combat.text,
            target: nearest(from, targets.length ? targets : lairPoints()),
        };
    }

    // Монеты: показываем задание без стрелки, монеты разбросаны по комнате
    const coins = list.find((quest) => quest.state === 'active' && quest.kind === 'coins' && quest.room === roomId);
    if (coins) return {text: coins.text};

    // Задание через врата (врата ещё не открыты): ведем по недостающей печати
    if (gateQuest && gate) {
        const planItem = gatePlan.pick(roomId, list);
        if (planItem) return planStep(planItem, {from, roomId, giver, mobPoints, lairPoints, caveTp});
    }

    // Первый шаг новичка: нет ни одного задания - к сказителю
    if (roomId === 'start' && !list.some((quest) => quest.state === 'claimed' || quest.state === 'active' || quest.state === 'done')) {
        return {text: 'Поговори с ' + questGiverName(roomId, 3) + ': тапни по нему и возьми задание', target: live('prof').length ? giver() : null};
    }

    return null;
}


// Цель выбранной строки карточки «Сегодня»; null - цель пропала (подарок взят, элита ушла, задание закрыто)
function focusStep(ctx, current) {
    const {hero, roomId, from, teleports, mobUnits, mobPoints, lairPoints, caveTp, giver} = ctx,
        circle = Object.values(teleports || {}).find((teleport) => teleport.kind === 'circle'),
        toCircle = circle && isCircleOpened(roomId) ? center(circle) : null;

    if (current.type === 'gift') {
        if (!newYear.inSeason() || !newYear.giftReady()) return null;
        return {text: 'Подарок под ёлкой в лагере', target: nearest(from, newYear.giftPoints())};
    }

    if (current.type === 'giver') {
        if (ui.quests.list().some((quest) => quest.state === 'active' || quest.state === 'done')) return null;
        return {text: 'Возьми задание у ' + questGiverName(roomId, 2), target: giver() || toCircle};
    }

    if (current.type === 'rush') {
        const state = rushUi.get();
        if (!state || state.room !== current.room) return null;
        if (state.room === roomId) return {text: rushUi.title(state.kind) + ' здесь: ' + rushUi.effect(state.kind), target: null};
        return {text: rushUi.title(state.kind) + ' ' + state.where + ' — иди к каменному кругу', target: toCircle};
    }

    if (current.type === 'elite') {
        const elite = eliteUi.list().find((it) => it.room === current.room);
        if (!elite) return null;
        if (elite.room === roomId) {
            const targets = mobUnits.filter((unit) => unit.data.elite).map(center);
            return {text: 'Элита: ' + elite.name, target: nearest(from, targets)};
        }
        return {text: elite.name + ' — ' + roomName(elite.room) + ', иди к каменному кругу', target: toCircle};
    }

    if (current.type === 'boss') {
        const boss = bossUi.get();
        if (!boss || boss.room !== current.room) return null;
        if (boss.room === roomId) {
            return {text: 'Босс: ' + boss.name, target: nearest(from, mobUnits.filter((unit) => unit.data.boss).map(center))};
        }
        return {text: boss.name + ' — ' + roomName(boss.room) + ', иди к каменному кругу', target: toCircle};
    }

    if (current.type === 'quest') {
        const list = ui.quests.list(),
            quest = list.find((it) => it.id === current.id),
            here = !!quest && (quest.room === roomId || quest.kind === 'killAny');

        if (!quest || (quest.state !== 'active' && quest.state !== 'done')) return null;

        if (quest.state === 'done') {
            return {text: 'Задание выполнено: сдай у ' + questGiverName(roomId, 2), target: giver() || toCircle};
        }

        if (quest.kind === 'gate') {
            const gate = Object.values(teleports || {}).find((teleport) => teleport.kind === 'gate' && teleport.room_id === roomId);
            if (quest.room !== roomId) return {text: quest.text, target: toCircle};
            if (gate && sealsComplete(roomId) && hero.data.level >= ((gate.target && gate.target.min_level) || 1)) {
                return {text: quest.text, target: center(gate)};
            }
            const item = gatePlan.pick(roomId, list),
                planned = item ? planStep(item, ctx) : null;
            return planned || {text: quest.text, target: gate ? center(gate) : toCircle};
        }

        if (quest.kind === 'dungeon') {
            if (quest.room === roomId && caveTp) return {text: quest.text + ' — войди в пещеру', target: center(caveTp)};
            return {text: quest.text, target: toCircle};
        }

        if (['kill', 'commander', 'rank', 'killAny'].includes(quest.kind)) {
            if (!here) return {text: quest.text, target: toCircle};
            const targets = mobPoints(combatFilter(quest));
            return {text: quest.text, target: nearest(from, targets.length ? targets : lairPoints())};
        }

        if (quest.kind === 'merge') return {text: quest.text, target: giver() || toCircle};

        return {text: quest.text, target: here ? null : toCircle};
    }

    return null;
}


// Цель стрелки для пункта «плана печатей»
function planStep(item, {from, roomId, giver, mobPoints, lairPoints, caveTp}) {
    if (item.key === 'hunt') {
        if (item.action === 'combat' && item.quest) {
            const targets = mobPoints(combatFilter(item.quest));
            return {text: 'Руна охоты: ' + item.text, target: nearest(from, targets.length ? targets : lairPoints())};
        }
        return {text: 'Руна охоты: ' + item.text, target: giver()};
    }

    if (item.key === 'secret') {
        if (item.action === 'cave' && caveTp) {
            return {text: 'Руна тайны: ' + item.text, target: center(caveTp)};
        }
        return {text: 'Руна тайны: ' + item.text, target: item.action === 'cave' ? null : giver()};
    }

    if (item.key === 'shards') {
        const targets = mobPoints();
        return {
            text: 'Собери осколки: ' + item.count + '/' + item.max,
            target: nearest(from, targets.length ? targets : lairPoints()),
        };
    }

    return null;
}


function combatFilter(quest) {
    if (quest.kind === 'kill') return (unit) => unit.data.family === quest.mob;
    if (quest.kind === 'commander') return (unit) => !!unit.data.variant && (!quest.mob || unit.data.family === quest.mob);
    if (quest.kind === 'rank') return (unit) => unit.data.rank === quest.mob;
    return () => true;
}


function chevron(context, offset, size) {
    context.beginPath();
    context.moveTo(offset + size * 0.55, 0);
    context.lineTo(offset - size * 0.25, -size * 0.8);
    context.lineTo(offset - size * 0.65, -size * 0.8);
    context.lineTo(offset + size * 0.15, 0);
    context.lineTo(offset - size * 0.65, size * 0.8);
    context.lineTo(offset - size * 0.25, size * 0.8);
    context.closePath();

    context.lineWidth = 3;
    context.strokeStyle = '#4a2600';
    context.stroke();
    context.fill();
}


// Двойной золотой шеврон со свечением
function arrow(context, x, y, angle, size) {
    const gradient = context.createLinearGradient(-size, -size, size, size);
    gradient.addColorStop(0, '#fff6b0');
    gradient.addColorStop(0.5, '#ffc21a');
    gradient.addColorStop(1, '#ff7a00');

    context.save();
    context.translate(x, y);
    context.rotate(angle);
    context.lineJoin = 'round';
    context.fillStyle = gradient;
    context.shadowColor = '#ffb300';
    context.shadowBlur = 14;
    chevron(context, -size * 0.45, size);
    chevron(context, size * 0.45, size);
    context.restore();
}


// Метка над целью: медальон с шевронами и расходящееся кольцо
function marker(context, x, y) {
    const wave = (Date.now() % 1200) / 1200;

    context.save();
    context.beginPath();
    context.arc(x, y, 18 + wave * 14, 0, 2 * Math.PI);
    context.globalAlpha = 1 - wave;
    context.lineWidth = 3;
    context.strokeStyle = '#ffd23f';
    context.stroke();

    context.globalAlpha = 1;
    context.beginPath();
    context.arc(x, y, 18, 0, 2 * Math.PI);
    context.fillStyle = 'rgba(30,18,0,0.85)';
    context.shadowColor = '#ffb300';
    context.shadowBlur = 16;
    context.fill();
    context.shadowBlur = 0;
    context.lineWidth = 2.5;
    context.stroke();
    context.restore();

    arrow(context, x, y, Math.PI / 2, 10);
}


/**
 * Каждый кадр, поверх мира
 */
function draw(scene) {
    const {camera, hero} = scene;
    if (!camera || !hero) return;

    // Цель, выбранную в карточке «Сегодня», показываем и при выключенных подсказках
    const current = (enabled() || focus) && !anyOpen() ? step(scene) : null;

    // Название комнаты появляется на том же месте
    if (current && !(roomBanner && roomBanner.classList.contains('shown'))) show(current, hero.data.level, scene.roomId);
    else hide();

    if (!current || !current.target) return;

    const context = camera.context,
        from = center(hero),
        target = current.target,
        angle = Math.atan2(target.y - from.y, target.x - from.x),
        bounce = Math.sin(Date.now() / 200) * 4;

    // Стрелка вокруг героя
    if (Math.hypot(target.x - from.x, target.y - from.y) > NEAR) {
        arrow(context, from.x - camera.x + Math.cos(angle) * (AROUND + bounce), from.y - camera.y + Math.sin(angle) * (AROUND + bounce), angle, 13);
    }

    // Над целью, а пока она за экраном - у края
    const x = target.x - camera.x,
        y = target.y - camera.y;

    if (x >= 0 && x <= camera.width && y >= 0 && y <= camera.height) {
        marker(context, x, y - 112 + bounce);
    }
    else {
        const clamp = (value, max) => Math.max(EDGE, Math.min(max - EDGE, value));
        arrow(context, clamp(x, camera.width), clamp(y, camera.height), angle, 17);
    }
}
