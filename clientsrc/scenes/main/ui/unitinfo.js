import hero from "../hero";
import {levelColor, getHeroLevel} from "../unit";
import {MOB_NAMES, COMMANDERS, CLASS_NAMES, npcName, eliteName, bossName} from "../names";
import skills from "./skills";

/**
 * Рамки героя и цели на ПК: сверху имя и уровень, под ними фигура целиком, ниже полоски здоровья и опыта.
 * Цель - выбранный кликом юнит; рамка цели видна, пока выбран не сам герой.
 * На телефоне вместо рамок верхняя полоса панели героя (heroinfo) и плашка выбранной цели под ней
 */
export default {start, stop, update, updateHero, setRoom, setClearHandler, setTargetInfo}


const MODES = ['single', 'double', 'compact'],
    MODE_KEY = 'hero-frames-mode';

const frames = document.getElementById('unit-frames'),
    deskMenu = document.getElementById('desk-menu'),
    heroPanel = document.getElementById('hero-panel'),
    playerFrame = document.getElementById('player-frame'),
    playerPortrait = document.getElementById('player-portrait'),
    playerLevel = document.getElementById('player-level'),
    playerName = document.getElementById('player-name'),
    playerClass = document.getElementById('player-class'),
    playerHpBar = document.getElementById('player-hp-bar'),
    playerHpText = document.getElementById('player-hp-text'),
    playerXpBar = document.getElementById('player-xp-bar'),
    playerXpText = document.getElementById('player-xp-text'),
    playerCoins = document.getElementById('player-coins'),
    playerRoom = document.getElementById('player-room'),

    targetFrame = document.getElementById('target-frame'),
    targetPortrait = document.getElementById('target-portrait'),
    targetLevel = document.getElementById('target-level'),
    targetName = document.getElementById('target-name'),
    targetKind = document.getElementById('target-kind'),
    targetStates = document.getElementById('target-states'),
    targetNote = document.getElementById('target-note'),
    targetHint = document.getElementById('target-hint'),
    targetTip = document.getElementById('target-tip'),
    targetXp = document.getElementById('target-xp'),
    targetQuest = document.getElementById('target-quest'),
    targetHpBar = document.getElementById('target-hp-bar'),
    targetHpText = document.getElementById('target-hp-text'),

    plaque = document.getElementById('target-plaque'),
    plaquePortrait = document.getElementById('target-plaque-portrait'),
    plaqueLevel = document.getElementById('target-plaque-level'),
    plaqueName = document.getElementById('target-plaque-name'),
    plaqueInfo = document.getElementById('target-plaque-info'),
    plaqueStates = document.getElementById('target-plaque-states'),
    plaqueHp = document.getElementById('target-plaque-hp'),
    plaqueHpBar = document.getElementById('target-plaque-hp-bar'),
    plaqueHpText = document.getElementById('target-plaque-hp-text'),
    plaqueClose = document.getElementById('target-plaque-close');

// Кадр юнита рисуем сначала сюда, потом вырезаем голову в портрет
const buffer = document.createElement('canvas');

let lastHealth = null,
    hitTimer = null,
    shownTarget = null,
    clearHandler = null,
    targetInfo = null;

if (plaqueClose) {
    plaqueClose.addEventListener('click', (e) => {
        e.stopPropagation();
        if (clearHandler) clearHandler();
    }, false);
}

// В альбомной ориентации плашка стоит слева от верхней панели героя
function syncPlaqueOffset() {
    if (!plaque || !heroPanel) return;
    plaque.style.setProperty('--hero-panel-width', heroPanel.offsetWidth + 'px');
}

window.addEventListener('resize', syncPlaqueOffset, false);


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
    plaque && plaque.classList.remove('show');
    document.documentElement.classList.remove('has-target-unit');
    lastHealth = null;
    shownTarget = null;
    targetInfo = null;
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
    plaque && plaque.classList.toggle('show', !!target);
    document.documentElement.classList.toggle('has-target-unit', !!target);
    if (target) syncPlaqueOffset();

    if (!target) return;

    const id = target.data.character_id,
        isNpc = target.talk === 1,
        isMob = !target.name && !isNpc,
        level = isNpc ? null : target.level,
        color = isMob ? levelColor(level) : '',
        boss = isMob && target.boss,
        elite = isMob && target.elite && !boss,
        name = target.name || (boss && (target.bossName ? '☠ ' + target.bossName : bossName(id, target.skill))) || (elite && eliteName(id, target.skill)) || (isNpc ? npcName(target.room_id, id) : MOB_NAMES[id]) || (isNpc ? 'Житель' : 'Моб'),
        kind = isNpc ? 'поговорить' : isMob ? (boss ? 'босс · ' : elite ? 'элита · ' : 'моб · ') + dangerName(level) : 'игрок',
        skill = isMob ? COMMANDERS[target.skill || target.variant] : null,
        commander = isMob && target.variant ? COMMANDERS[target.variant] : null,
        statuses = statusItems(target),
        now = isMob ? actNow(target) : '',
        extra = targetInfo && targetInfo.id === target.ID ? targetInfo : null,
        exp = extra && extra.exp != null ? extra.exp : null,
        questList = extra && extra.quests ? extra.quests : [];

    targetName.textContent = name;
    targetName.classList.toggle('elite-name', !!(elite || boss));
    targetKind.textContent = kind;
    targetHpBar.parentNode.style.display = isNpc ? 'none' : '';
    targetFrame.style.borderColor = color;

    targetLevel.style.display = level != null ? '' : 'none';
    targetLevel.textContent = level != null ? level : '';
    targetLevel.style.color = color;
    targetLevel.style.borderColor = color;

    targetStates.textContent = statuses.map((s) => s.label).join(' · ');
    targetNote.textContent = commander ? commander.icon + ' командир · ' + commander.title :
        (skill ? skill.icon + ' ' + skill.title : '');
    targetHint.textContent = (commander || skill) ? (commander || skill).hint : '';
    targetTip.textContent = now || (skill && !isNpc ? '💡 ' + skill.tip : '');
    targetTip.classList.toggle('now', !!now);
    targetXp.textContent = exp != null ? '+' + exp + ' XP' : '';
    targetQuest.textContent = questList.map((q) => '📜 ' + q.progress + ' / ' + q.need + ' · ' + q.text).join('\n');

    setBar(targetHpBar, targetHpText, target.health, target.maxHealth);
    drawPortrait(targetPortrait, target);

    // Телефон: однострочная плашка цели под полосой героя
    if (plaque) {
        plaqueLevel.style.display = level != null ? '' : 'none';
        plaqueLevel.textContent = level != null ? level : '';
        plaqueLevel.style.color = color;
        plaqueLevel.style.borderColor = color;
        plaqueName.textContent = name;
        plaqueName.classList.toggle('elite-name', !!(elite || boss));
        const plaqueParts = [kind];
        if (commander) plaqueParts.push(commander.icon + ' ' + commander.title);
        else if (skill) plaqueParts.push(skill.icon + ' ' + skill.title);
        if (exp != null) plaqueParts.push('+' + exp + ' XP');
        if (questList.length) plaqueParts.push('📜 ' + questList[0].progress + '/' + questList[0].need);
        plaqueInfo.textContent = now || plaqueParts.join(' · ');
        plaqueInfo.classList.toggle('now', !!now);
        plaqueInfo.title = plaqueInfo.textContent;
        plaqueStates.textContent = statuses.map((s) => s.icon).join(' ');
        plaqueStates.title = statuses.map((s) => s.label).join(' · ');
        plaqueHp.style.display = isNpc ? 'none' : '';
        plaque.style.borderColor = color || '';
        setBar(plaqueHpBar, plaqueHpText, target.health, target.maxHealth);
        drawPortrait(plaquePortrait, target);
    }
}


/**
 * Данные выбранной цели с сервера: опыт за убийство и активные задания
 */
function setTargetInfo(data) {
    targetInfo = data || null;
}


/**
 * Снять выбранную цель по крестику на плашке телефона
 */
function setClearHandler(handler) {
    clearHandler = handler;
}


// Опасность моба словом по разнице уровней с героем
function dangerName(level) {
    const diff = level - getHeroLevel();
    if (diff >= 3) return 'смертельный';
    if (diff >= 1) return 'сильный';
    if (diff <= -1) return 'слабый';
    return 'равный';
}


// Состояния цели: замах, ярость, заморозка, щит
function statusItems(unit) {
    const effects = unit.effects || [],
        list = [];

    if (unit.alert) list.push({icon: '❗', label: 'замах'});
    if (unit.enraged) list.push({icon: '💢', label: 'ярость'});
    if ('freeze' in effects) list.push({icon: '❄️', label: unit.data && unit.data.slowed ? 'замедлен' : 'заморожен'});
    if ('shield' in effects) list.push({icon: '🛡️', label: 'щит'});
    if (unit.data && unit.data.immune) list.push({icon: '💪', label: 'стойкий'});

    return list;
}


// Что делать прямо сейчас: по состоянию цели и готовым умениям героя
function actNow(unit) {
    const effects = unit.effects || [];

    if (unit.alert) {
        if (unit.data && unit.data.immune) return '❗ Отойди вбок!';
        if (skills.ready('push')) return '❗ Сбей толчком!';
        if (skills.ready('freeze')) return '❗ Сбей заморозкой!';
        return '❗ Отойди вбок!';
    }
    if ('shield' in effects) return '🛡️ Щит: пережди';
    if (unit.enraged) return '💢 Ярость: отойди!';

    return '';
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

    playerCoins.textContent = info.coins_count;
    syncPlaqueOffset();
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
