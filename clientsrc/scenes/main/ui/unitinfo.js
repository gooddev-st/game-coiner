import hero from "../hero";
import {levelColor} from "../unit";
import {MOB_NAMES, CLASS_NAMES, NPC_NAMES} from "../names";

/**
 * Рамки героя и цели на ПК: сверху имя и уровень, под ними фигура целиком, ниже полоски здоровья и опыта.
 * Цель - выбранный кликом юнит; рамка цели видна, пока выбран не сам герой.
 * На телефоне вместо них верхняя полоса панели героя (heroinfo)
 */
export default {start, stop, update, updateHero, setRoom}


const MODES = ['single', 'double', 'compact'],
    MODE_KEY = 'hero-frames-mode';

const frames = document.getElementById('unit-frames'),
    deskMenu = document.getElementById('desk-menu'),
    playerFrame = document.getElementById('player-frame'),
    playerPortrait = document.getElementById('player-portrait'),
    playerLevel = document.getElementById('player-level'),
    playerName = document.getElementById('player-name'),
    playerClass = document.getElementById('player-class'),
    playerHpBar = document.getElementById('player-hp-bar'),
    playerHpText = document.getElementById('player-hp-text'),
    playerXp = document.getElementById('player-xp'),
    playerXpBar = document.getElementById('player-xp-bar'),
    playerXpText = document.getElementById('player-xp-text'),
    playerCoins = document.getElementById('player-coins'),
    playerRoom = document.getElementById('player-room'),

    targetFrame = document.getElementById('target-frame'),
    targetPortrait = document.getElementById('target-portrait'),
    targetLevel = document.getElementById('target-level'),
    targetName = document.getElementById('target-name'),
    targetKind = document.getElementById('target-kind'),
    targetHpBar = document.getElementById('target-hp-bar'),
    targetHpText = document.getElementById('target-hp-text');

// Кадр юнита рисуем сначала сюда, потом вырезаем голову в портрет
const buffer = document.createElement('canvas');

let lastHealth = null,
    hitTimer = null,
    shownTarget = null;


// Вид панели героя: single - одна рамка (цель, если выбрана, иначе герой), double - обе рядом, compact - маленькие
let mode = 'double';
try {
    const saved = localStorage.getItem(MODE_KEY);
    if (MODES.indexOf(saved) >= 0) mode = saved;
} catch (e) {}
setMode(mode);

frames.querySelectorAll('.frames-switch button').forEach((button) => {
    button.addEventListener('click', () => {
        setMode(button.dataset.mode);
        try { localStorage.setItem(MODE_KEY, mode); } catch (e) {}
    }, false);
});

function setMode(value) {
    mode = value;
    MODES.forEach((m) => frames.classList.toggle('mode-' + m, m === mode));
    frames.querySelectorAll('.frames-switch button').forEach((button) => {
        button.classList.toggle('active', button.dataset.mode === mode);
    });
}


function start() {
    frames.style.display = '';
    deskMenu.classList.add('shown');
}

function stop() {
    frames.style.display = 'none';
    deskMenu.classList.remove('shown');
    frames.classList.remove('has-target');
    lastHealth = null;
    shownTarget = null;
}


/**
 * Каждый шаг игры: живые портреты и рамка выбранного юнита
 */
function update(unit) {
    if (hero.unit) drawPortrait(playerPortrait, hero.unit);

    const target = unit && unit !== hero.unit && !unit.isGone() ? unit : null;

    if (target !== shownTarget) {
        shownTarget = target;
        frames.classList.toggle('has-target', !!target);
    }
    if (!target) return;

    const id = target.data.character_id,
        isNpc = target.talk === 1,
        isMob = !target.name && !isNpc,
        level = isNpc ? null : target.level;

    targetName.textContent = target.name || (isNpc ? NPC_NAMES[id] : MOB_NAMES[id]) || (isNpc ? 'Житель' : 'Моб');
    targetKind.textContent = isNpc ? 'поговорить' : isMob ? 'моб' : 'игрок';
    targetHpBar.parentNode.style.display = isNpc ? 'none' : '';

    targetLevel.style.display = level != null ? '' : 'none';
    targetLevel.textContent = level != null ? level : '';
    targetLevel.style.color = isMob ? levelColor(level) : '';
    targetLevel.style.borderColor = isMob ? levelColor(level) : '';

    setBar(targetHpBar, targetHpText, target.health, target.maxHealth);
    setTitle(targetFrame, targetName.textContent + (level != null ? ', ' + level + ' ур.' : '') +
        (isNpc || target.health == null ? '' : ' · здоровье ' + targetHpText.textContent));

    drawPortrait(targetPortrait, target);
}


/**
 * Данные героя с сервера: имя, уровень, здоровье, опыт, монеты
 */
function updateHero(info) {
    playerName.textContent = info.name || '';
    playerClass.textContent = info.class ? CLASS_NAMES[info.class] || '' : 'класс не выбран';
    playerLevel.textContent = info.level;

    setBar(playerHpBar, playerHpText, info.health, info.maxHealth);

    // Удар по герою - рамка мигает красным
    if (lastHealth !== null && info.health < lastHealth) {
        playerFrame.classList.remove('hit');
        void playerFrame.offsetWidth;
        playerFrame.classList.add('hit');
        clearTimeout(hitTimer);
        hitTimer = setTimeout(() => playerFrame.classList.remove('hit'), 500);
    }
    lastHealth = info.health;

    // На последнем уровне опыта до следующего нет: полоска полная
    const maxLevel = !info.levelupValue;
    playerXpBar.style.width = (maxLevel ? 100 : Math.min(100, 100 * info.levelupCounter / info.levelupValue)) + '%';
    playerXpText.textContent = maxLevel ? 'макс. уровень' : info.levelupCounter + ' / ' + info.levelupValue;
    playerXp.title = maxLevel
        ? 'Опыт: максимальный уровень'
        : 'Опыт до ' + (info.level + 1) + ' уровня: ещё ' + (info.levelupValue - info.levelupCounter) + '. Скорость героя: ' + info.speed;

    playerCoins.textContent = info.coins_count;

    // В компактном виде подписей нет: всё в подсказке
    setTitle(playerFrame, (info.name || '') + ', ' + info.level + ' ур. · здоровье ' + playerHpText.textContent +
        ' · опыт ' + playerXpText.textContent + ' · монет ' + info.coins_count);
}


function setTitle(element, text) {
    if (element.title !== text) element.title = text;
}


function setRoom(name) {
    playerRoom.textContent = name;
}


function setBar(bar, text, value, max) {
    if (value == null) {
        bar.style.width = '0';
        text.textContent = '';
        return;
    }
    max = max || 100;
    bar.style.width = Math.max(0, Math.min(100, 100 * value / max)) + '%';
    text.textContent = Math.max(0, value) + ' / ' + max;
}


/**
 * Текущий кадр юнита целиком, с сохранением пропорций
 */
function drawPortrait(canvas, unit) {
    const character = unit.character;
    if (!character || !character.width || !character.height) return;

    const width = Math.max(unit.width || 0, character.width),
        height = character.height;

    if (buffer.width !== width) buffer.width = width;
    if (buffer.height !== height) buffer.height = height;

    const bufferContext = buffer.getContext('2d');
    bufferContext.clearRect(0, 0, width, height);
    unit.drawCharacter(bufferContext, (width - (unit.width || 0)) / 2, 0);

    // По высоте во весь canvas; пустые прозрачные поля кадра по бокам обрезаются
    const scale = canvas.height / height,
        sourceWidth = Math.min(width, canvas.width / scale),
        sx = (width - sourceWidth) / 2,
        w = sourceWidth * scale;

    const context = canvas.getContext('2d');
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.imageSmoothingEnabled = false;
    context.drawImage(buffer, sx, 0, sourceWidth, height, (canvas.width - w) / 2, 0, w, canvas.height);
}
