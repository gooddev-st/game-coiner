import events from "../../../events";
import {MOB_NAMES} from "../names";
import {roomName} from "./roomname";
import charactersLpc from "../../../characters_lpc";
import {register, opened, setBack} from "./modal";
import shop from './shop';
import merge from "./merge";
import quests from './quests';
import lore from './lore';

/**
 * Разговор с NPC: клик или тап по NPC (издалека герой сначала подходит) или клавиша E, пока рядом тот, с кем можно говорить (talk от сервера),
 * окно с портретом и вариантами - задания, лавка, возвращение после смерти. Что дает NPC, решает сервер (shop.js TALKERS)
 */
export default {start, stop, update, talkTo, cancelTalkTo, isWalking, show, openNpc, nearNpc, whenNear};

const OPTIONS = {
    shop: {
        icon: '🏪',
        label: 'Лавка',
        get hint() {
            return merge.ready() ? 'Можно объединить 3 вещи' : 'Зелья, заточка и объединение';
        },
        highlight: () => merge.ready(),
        open: () => shop.open(),
    },
};

const PHRASES = {
    prof: 'Чем помочь, путник?',
    doc: 'Что привело тебя в этот удел?',
    mentor: 'Смерть — не конец. Дорога назад лежит на восток.',
};

// Портрет: верх кадра "идет на юг" из LPC-листа
const PORTRAIT_ROW = 10, FRAME = 64, PORTRAIT = {x: 12, y: 6, size: 40};

const panel = document.getElementById('dialog-panel'),
    nameElement = document.getElementById('dialog-name'),
    roleElement = document.getElementById('dialog-role'),
    phraseElement = document.getElementById('dialog-phrase'),
    toolsElement = document.getElementById('dialog-tools'),
    closeButton = document.getElementById('dialog_close'),
    questsElement = document.getElementById('dialog-quests'),
    portrait = document.getElementById('dialog-portrait');

// К кому герой идет по клику: открыть разговор, когда подойдет; через PENDING_MS забываем
const PENDING_MS = 12000;

let started = false,
    talk = null,
    pending = null,
    awaited = null,
    coins = 0;

const images = {};

questsElement && quests.bindActions(questsElement);

closeButton && closeButton.addEventListener('click', () => hide(), false);

register('dialog', () => hide());
quests.subscribe(() => render());
setBack(() => talk && show());


function start() {
    if (started || !panel) return;
    started = true;
    document.addEventListener('keydown', onKeydown, false);
}


function stop() {
    if (!started) return;
    started = false;
    document.removeEventListener('keydown', onKeydown, false);
    awaited = null;
    setTalk(null);
}


/**
 * Данные героя: с кем рядом можно поговорить
 * @param info
 */
function update(info) {
    if (!info) return;

    let coinsChanged = false;
    if ('coins_count' in info) {
        const next = Number(info.coins_count) || 0;
        if (next !== coins) {
            coins = next;
            coinsChanged = true;
        }
    }

    if (panel && 'talk' in info) setTalk(info.talk);
    if (coinsChanged && isOpen()) render();
}


/**
 * Клик по NPC. Рядом - открывает разговор и возвращает true; далеко - запоминает, герой идет, разговор откроется по приходу
 */
function talkTo(id) {
    if (talk && talk.npc === id) {
        pending = null;
        isOpen() || show();
        return true;
    }

    pending = {id, until: Date.now() + PENDING_MS};
    return false;
}


// Герой еще идет к NPC, к которому его послал клик
function isWalking() {
    return !!pending && pending.until > Date.now();
}


function cancelTalkTo() {
    pending = null;
}


function setTalk(value) {
    if ((value && value.npc) === (talk && talk.npc)) {
        if (!value) return;
        // Тот же собеседник, но могли появиться/измениться условия (например, цена возвращения)
        const changed = JSON.stringify(value) !== JSON.stringify(talk);
        talk = value;
        if (changed && isOpen()) render();
        return;
    }

    talk = value || null;
    quests.resetDetail();
    checkAwaited();

    const arrived = !!(talk && pending && pending.id === talk.npc && pending.until > Date.now());
    if (arrived) pending = null;

    if (!talk) hide();
    else if (arrived) show();
    else render();
}


// С кем открыт разговор
function openNpc() {
    return isOpen() && talk ? talk.character_id : null;
}


// Кто рядом: лавка и объединение открыты у него
function nearNpc() {
    return talk ? talk.character_id : null;
}


/**
 * Вызвать callback, когда рядом окажется NPC этого вида (номера NPC после перезапуска сервера другие)
 */
function whenNear(character, wait, callback) {
    awaited = {character, until: Date.now() + wait, callback};
    checkAwaited();
}


function checkAwaited() {
    if (!awaited || !talk || talk.character_id !== awaited.character) return;

    const {until, callback} = awaited;
    awaited = null;
    // Позже разговора или сразу после него: сперва дорисуем свое
    if (Date.now() < until) setTimeout(callback, 0);
}


function onKeydown(e) {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (e.repeat) return;

    if (e.code === 'KeyE' && talk) {
        isOpen() ? hide() : show();
    }
    else if (e.code === 'Escape' && isOpen()) {
        hide();
    }
}


function isOpen() {
    return panel && panel.style.display !== 'none';
}


function show() {
    if (!panel || !talk) return;
    opened('dialog');
    panel.style.display = 'block';
    render();
}


function hide() {
    quests.resetDetail();
    panel && (panel.style.display = 'none');
}


function roleFor(options) {
    const parts = [];
    if (options.includes('quests')) parts.push('Квестодатель');
    if (options.includes('shop')) parts.push('Торговец');
    if (options.includes('return')) parts.push('Проводник');
    return parts.join(' · ');
}


function render() {
    if (!isOpen() || !talk) return;

    nameElement.textContent = talk.name;
    if (roleElement) {
        const role = roleFor(talk.options);
        roleElement.textContent = role;
        roleElement.style.display = role ? '' : 'none';
    }
    phraseElement.textContent = talk.back ? deathPhrase(talk.back) :
        talk.phrase || PHRASES[talk.character_id] || 'Слушаю тебя.';

    // Задания квестодателя - прямо в окне разговора
    const hasQuests = talk.options.includes('quests');
    if (questsElement) {
        questsElement.style.display = hasQuests ? '' : 'none';
        hasQuests && quests.fillGiver(questsElement);
    }

    // Лавка - крупная кнопка с подписями под фразой
    toolsElement.textContent = '';
    talk.options.forEach((id) => {
        const option = OPTIONS[id];
        if (!option || !option.icon) return;

        const tool = makeTool(option);
        option.highlight && option.highlight() && tool.classList.add('feature-hint');
        toolsElement.appendChild(tool);
    });
    // Былое - у квестодателя, когда уже открыт хоть один фрагмент предания
    if (hasQuests && lore.has()) {
        toolsElement.appendChild(makeTool({
            icon: '📖',
            label: 'Расскажи, что было раньше',
            hint: 'Открытые страницы былого',
            open: () => lore.open(),
        }));
    }
    if (talk.back) toolsElement.appendChild(makeTool(returnTool(talk.back)));

    drawPortrait();
}


function deathPhrase(back) {
    const killer = back.player ? 'Тебя убил игрок ' + back.player :
        back.mob ? 'Тебя убил ' + (MOB_NAMES[back.mob] || back.mob) + (back.level ? ' ' + back.level + ' ур.' : '') : 'Ты погиб';

    return killer + ' — ' + roomName(back.room) + '. Вернуть тебя туда?';
}


function returnTool(back) {
    const price = Number(back.price) || 0,
        enough = price <= coins,
        cost = price ? price + ' 🪙' : 'бесплатно';

    let hint;
    if (!back.open) hint = 'Круг там ещё спит — иди пешком';
    else if (!enough) hint = roomName(back.room) + ', к кругу камней · ' + cost + ' · не хватает ' + (price - coins) + ' 🪙';
    else hint = roomName(back.room) + ', к кругу камней · ' + cost;

    return {
        icon: '🧭',
        label: 'Вернуться',
        hint,
        disabled: !back.open || !enough,
        open: () => events.add('mentor-return'),
    };
}


function makeTool(option) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'dialog-tool';
    button.title = option.label + (option.hint ? ' — ' + option.hint : '');
    button.innerHTML = '<span class="dialog-tool-icon">' + option.icon + '</span>' +
        '<span class="dialog-tool-text"><b>' + option.label + '</b>' +
        (option.hint ? '<small>' + option.hint + '</small>' : '') + '</span>';
    button.disabled = !!option.disabled;
    button.addEventListener('click', option.open, false);
    return button;
}


function drawPortrait() {
    const context = portrait.getContext('2d'),
        id = talk.character_id;

    context.clearRect(0, 0, portrait.width, portrait.height);

    let image = images[id];
    if (!image) {
        const lpc = charactersLpc.get(id);
        if (!lpc) return;
        image = images[id] = new Image();
        image.onload = () => isOpen() && talk && talk.character_id === id && drawPortrait();
        image.src = lpc.filename;
        return;
    }
    if (!image.complete || !image.naturalWidth) return;

    context.imageSmoothingEnabled = false;
    context.drawImage(image, PORTRAIT.x, PORTRAIT_ROW * FRAME + PORTRAIT.y, PORTRAIT.size, PORTRAIT.size,
        0, 0, portrait.width, portrait.height);
}
