import events from "../../../events";
import {register, opened} from "./modal";
import {SKILL_NAMES, SKILL_DESCRIPTIONS} from "../names";


/**
 * Умения / эффекты. Кнопки имеют постоянные места; описание умений и раскладку по кнопкам
 * показывает окно «Умения» (кнопка ⚙ рядом с умениями, меню и вкладка «Герой»).
 */
export default {start, stop, update, ready}


// html-елементы

const skillsPanel = document.getElementById("skills-panel");

const skillsElements = {
    skill1: document.getElementById("skill1"),
    skill2: document.getElementById("skill2"),
    skill3: document.getElementById("skill3"),
    skill4: document.getElementById("skill4"),
    skill5: document.getElementById("skill5"),
    skill6: document.getElementById("skill6"),
    skill7: document.getElementById("skill7"),
    skill8: document.getElementById("skill8"),
    skill9: document.getElementById("skill9"),
    skill10: document.getElementById("skill10"),
};
const allSkills = [...document.querySelectorAll(".skill")];

const setupButton = document.getElementById('skills-setup'),
    layoutPanel = document.getElementById('skills-layout-panel'),
    layoutRows = document.getElementById('skills-layout-rows');
const layoutCloseX = document.getElementById('skills_layout_close_x'),
    layoutClose = document.getElementById('skills_layout_close'),
    menuSkills = document.getElementById('menu_skills'),
    heroSkills = document.getElementById('hero-skills'),
    heroMenu = document.getElementById('hero-menu');

// На телефоне вне боя кнопки бледнеют (.calm)
const ENEMY_NEAR = 250,
    BRIGHT_MS = 3000,
    LOW_HEALTH = 0.35;

let brightUntil = 0,
    lastHealth = null,
    // Какое умение нажали (серверный ключ skillN): keyup шлем именно его
    pressedSkill = null,
    // Только что открытые умения: кнопка светится до первого нажатия
    freshSkills = new Set(),
    // Данные умений с сервера: {skill1: {id, icon, value, increment, locked}, ...}; locked - уровень, на котором откроется
    serverSkills = {},
    serverKeys = [],
    // Раскладка: индекс кнопки -> серверный ключ умения
    layout = [];

register('skillsLayout', () => hideLayout());


/**
 * Каждый кадр: бой это враг рядом или полученный урон
 */
function update({hero, units, roomId}) {
    if (!hero) return;

    const {health, maxHealth} = hero.data,
        hurt = lastHealth !== null && health < lastHealth,
        enemy = units.some((unit) => unit.room_id === roomId && !unit.isHero && unit.data.talk !== 1 && unit.data.family &&
            unit.data.health > 0 && Math.hypot(unit.x - hero.x, unit.y - hero.y) < ENEMY_NEAR);

    lastHealth = health;
    if (hurt || enemy) brightUntil = Date.now() + BRIGHT_MS;

    skillsPanel.classList.toggle('calm', Date.now() > brightUntil);
    skillsPanel.classList.toggle('low-health', health < maxHealth * LOW_HEALTH);
}


function start() {
    //Покажем
    skillsPanel.style.display = 'block';

    skillsPanel.addEventListener('mouseup', onMouseUp, false);
    skillsPanel.addEventListener('mousedown', onMouseDown, false);
    skillsPanel.addEventListener('touchend', onMouseUp, false);
    skillsPanel.addEventListener('touchstart', onMouseDown, false);

    setupButton && setupButton.addEventListener('click', onSetupClick, false);
    menuSkills && menuSkills.addEventListener('click', onMenuSkillsClick, false);
    heroSkills && heroSkills.addEventListener('click', onHeroSkillsClick, false);
    layoutCloseX && layoutCloseX.addEventListener('click', hideLayout, false);
    layoutClose && layoutClose.addEventListener('click', hideLayout, false);

    if (layoutPanel) {
        for (const type of ['mousedown', 'mouseup', 'touchstart', 'touchend', 'click']) {
            layoutPanel.addEventListener(type, (e) => e.stopPropagation(), false);
        }
    }

    document.addEventListener('keydown', onKeydown, false);

    //Обновление иконок и готовности умений
    events.on('skills', (eventName, type, data)=>{
        if(type!=='update' || !data) return;

        Object.keys(data).forEach((key) => {
            if (serverSkills[key] && serverSkills[key].locked && !data[key].locked) freshSkills.add(key);
            else if (data[key].value < 100) freshSkills.delete(key);
        });

        serverSkills = data;
        serverKeys = Object.keys(data).filter((id) => skillsElements[id]).sort((a, b) => skillNumber(a) - skillNumber(b));
        readLayout();
        applyLayout();
        if (isLayoutOpen()) renderLayout();
    });
}

function stop() {
    events.off('skills');

    skillsPanel.removeEventListener('mousedown', onMouseDown, false);
    skillsPanel.removeEventListener('mouseup', onMouseUp, false);
    skillsPanel.removeEventListener('touchstart', onMouseDown, false);
    skillsPanel.removeEventListener('touchend', onMouseUp, false);
    setupButton && setupButton.removeEventListener('click', onSetupClick, false);
    menuSkills && menuSkills.removeEventListener('click', onMenuSkillsClick, false);
    heroSkills && heroSkills.removeEventListener('click', onHeroSkillsClick, false);
    document.removeEventListener('keydown', onKeydown, false);
    hideLayout();
    skillsPanel.style.display = 'none';
    serverSkills = {};
    serverKeys = [];
    layout = [];
    lastHealth = null;
    brightUntil = 0;
    pressedSkill = null;
    freshSkills.clear();
}


/**
 * Умение героя открыто и готово
 * @param id - 'push', 'freeze'...
 */
function ready(id) {
    return Object.values(serverSkills).some((skill) => skill.id === id && !skill.locked && skill.value >= 100);
}


function skillNumber(key) {
    return Number(String(key).replace('skill', '')) || 0;
}

function skillId(key) {
    return serverSkills[key] && serverSkills[key].id;
}

function skillTitle(key) {
    return SKILL_NAMES[skillId(key)] || skillId(key);
}

function layoutKey() {
    return 'coiner_skills_layout_' + serverKeys.map(skillId).sort().join('_');
}

// Постоянная раскладка по умолчанию - порядок умений класса
function defaultLayout() {
    return serverKeys.slice();
}

// Прочитать сохраненную раскладку (по id умений), если она подходит к текущему набору
function readLayout() {
    let saved = null;

    try {
        saved = JSON.parse(localStorage.getItem(layoutKey()));
    }
    catch (e) {
    }

    const ids = serverKeys.map(skillId);

    if (Array.isArray(saved) && saved.length === ids.length && saved.every((id) => ids.includes(id)) &&
        new Set(saved).size === ids.length) {
        layout = saved.map((id) => serverKeys.find((key) => skillId(key) === id));
    }
    else {
        layout = defaultLayout();
    }
}

function saveLayout() {
    try {
        localStorage.setItem(layoutKey(), JSON.stringify(layout.map(skillId)));
    }
    catch (e) {
    }
}


// Разложить умения по постоянным кнопкам: кнопка i показывает назначенное ей умение
function applyLayout() {
    for (let i = 0; i < allSkills.length; i++) {
        const skill = allSkills[i],
            key = layout[i],
            data = key && serverSkills[key];

        skill.dataset.slot = String(i);
        skill.classList.toggle('active', i === 0 && !!data && !data.locked);
        skill.classList.toggle('fresh', !!data && !data.locked && freshSkills.has(key));

        // Заблокированные умения не показываем совсем: кнопка появляется, когда умение откроется
        if (!data || data.locked) {
            skill.style.display = 'none';
            skill.dataset.serverSkill = '';
            continue;
        }

        skill.style.display = '';
        skill.dataset.serverSkill = key;
        skill.title = skillTitle(key);

        const iconElement = skill.querySelector('.skill-icon'),
            vekoElement = skill.querySelector('.veko');

        iconElement.className = 'skill-icon ' + data.icon;

        const classList = vekoElement.classList;
        while (classList.length > 0) classList.remove(classList.item(0));
        classList.add('veko');
        classList.add('value' + Math.floor(data.value / 10) * 10);
    }
}


function onSetupClick(e) {
    e.stopPropagation();
    e.preventDefault();
    isLayoutOpen() ? hideLayout() : openLayout();
}

function onMenuSkillsClick(e) {
    e.stopPropagation();
    heroMenu && heroMenu.classList.remove('open');
    openLayout();
}

function onHeroSkillsClick(e) {
    e.stopPropagation();
    openLayout();
}

function onKeydown(e) {
    if (e.key === 'Escape' && isLayoutOpen()) hideLayout();
}

function isLayoutOpen() {
    return !!layoutPanel && layoutPanel.style.display !== 'none';
}

function openLayout() {
    if (!layoutPanel || !layoutRows || !serverKeys.length) return;
    opened('skillsLayout');
    renderLayout();
    layoutPanel.style.display = 'block';
}

function hideLayout() {
    if (layoutPanel) layoutPanel.style.display = 'none';
}

function skillMeta(data) {
    const parts = [],
        cooldown = data.increment ? Math.round(100 / data.increment) : null;

    if (cooldown) parts.push('Перезарядка ' + cooldown + ' с');
    parts.push(data.locked ? 'Откроется на ' + data.locked + ' уровне' : 'Открыто');

    return parts.join(' · ');
}

function renderLayout() {
    if (!layoutRows) return;

    layoutRows.innerHTML = '';

    // На кнопки можно назначить только открытые умения
    const slots = layout
        .map((key, i) => ({key, i}))
        .filter(({key}) => serverSkills[key] && !serverSkills[key].locked);

    serverKeys.forEach((key) => {
        const data = serverSkills[key];
        if (!data) return;

        const row = document.createElement('div');
        row.className = 'skill-info-row' + (data.locked ? ' locked' : '');

        const head = document.createElement('div');
        head.className = 'skill-info-head';

        const preview = document.createElement('div');
        preview.className = 'skill skills-layout-preview';
        preview.innerHTML = '<div class="skill-icon"></div><div class="veko value0"></div>';
        preview.querySelector('.skill-icon').className = 'skill-icon ' + data.icon;

        const titleBox = document.createElement('div');
        titleBox.className = 'skill-info-title';
        const title = document.createElement('b');
        title.textContent = skillTitle(key);
        const meta = document.createElement('small');
        meta.textContent = skillMeta(data);
        titleBox.appendChild(title);
        titleBox.appendChild(meta);

        head.appendChild(preview);
        head.appendChild(titleBox);

        if (!data.locked) {
            const current = layout.indexOf(key),
                select = document.createElement('select');

            select.setAttribute('aria-label', 'Кнопка для умения ' + skillTitle(key));
            slots.forEach(({i}) => {
                const option = document.createElement('option');
                option.value = String(i);
                option.textContent = 'Кнопка ' + (i + 1);
                option.selected = i === current;
                select.appendChild(option);
            });
            select.addEventListener('change', () => {
                const from = layout.indexOf(key),
                    to = Number(select.value),
                    other = layout[to];

                if (from < 0 || to < 0 || from === to || !other || serverSkills[other].locked) {
                    renderLayout();
                    return;
                }

                layout[to] = key;
                layout[from] = other;
                saveLayout();
                applyLayout();
                renderLayout();
            }, false);
            head.appendChild(select);
        }

        const desc = document.createElement('p');
        desc.className = 'skill-info-desc';
        desc.textContent = SKILL_DESCRIPTIONS[data.id] || '';

        row.appendChild(head);
        row.appendChild(desc);
        layoutRows.appendChild(row);
    });
}


function onMouseDown(e){
    brightUntil = Date.now() + BRIGHT_MS;
    skillsPanel.classList.remove('calm');

    let target = e.target || e.srcElement;

    if (target.closest && target.closest('#skills-setup')) return;

    if(
        target.classList.contains("skill-icon") ||
        target.classList.contains("veko")){
        target = target.parentElement;
    }

    if(
        target.classList.contains("skill")
    ){
        // Всегда сообщаем серверу выбранное умение: после переподключения currentSkill мог разойтись
        pressedSkill = target.dataset.serverSkill || target.id;
        freshSkills.delete(pressedSkill);
        events.add('skill-change', pressedSkill);
        events.add("keydown", "fire");
    }

    e.stopPropagation();
    e.preventDefault();
    return false;
}

//По mouseup
function onMouseUp(e){

    if (e.target && e.target.closest && e.target.closest('#skills-setup')) return;

    if (pressedSkill) {
        events.add("keyup", pressedSkill);
        pressedSkill = null;
    }

    e.stopPropagation();
    e.preventDefault();
    return false;
}
