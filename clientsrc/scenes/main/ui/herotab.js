import {addTab, isOpen, onClose} from "./side";
import {register, opened} from "./modal";
import inventory from "./inventory";
import {CLASS_NAMES} from '../names';

/**
 * Вкладка «Герой» панели героя: портрет, класс, уровень, компактные характеристики.
 * Подробные характеристики, умения и титул - в отдельной панели «Подробнее о герое».
 * Надетое и сумку на этой же вкладке рисует inventory.js
 */
export default {update};


const RENDER_EVERY = 250; // мс: данные героя приходят каждый кадр

const DIRECTIONS = ['south', 'east', 'north', 'west'],
    DRAG_STEP = 22; // px на один поворот портрета

const portrait = document.getElementById('hero-tab-portrait'),
    nameElement = document.getElementById('hero-tab-name'),
    classElement = document.getElementById('hero-tab-class'),
    levelElement = document.getElementById('hero-tab-level'),
    expBar = document.getElementById('hero-tab-exp-bar'),
    expElement = document.getElementById('hero-tab-exp'),
    statsElement = document.getElementById('hero-tab-stats'),
    detailsButton = document.getElementById('hero-details-open'),
    detailsPanel = document.getElementById('hero-details-panel'),
    detailsBackdrop = document.getElementById('hero-details-backdrop'),
    detailsClose = document.getElementById('hero-details-close'),
    detailsStatsElement = document.getElementById('hero-details-stats');

let info = null,
    unit = null,
    totals = {},
    lookDirection = 'south',
    drag = null,
    detailsShown = false,
    renderedAt = 0,
    renderTimer = null;

addTab('hero', () => render());

register('heroDetails', () => hideDetails());
onClose(() => hideDetails());

detailsButton && detailsButton.addEventListener('click', showDetails, false);
detailsClose && detailsClose.addEventListener('click', hideDetails, false);
detailsBackdrop && detailsBackdrop.addEventListener('click', hideDetails, false);

if (portrait) {
    portrait.addEventListener('pointerdown', onPortraitDown, false);
    portrait.addEventListener('pointermove', onPortraitMove, false);
    portrait.addEventListener('pointerup', onPortraitUp, false);
    portrait.addEventListener('pointercancel', onPortraitUp, false);
}

inventory.subscribe((type, data) => {
    if (type !== 'update') return;
    totals = data.totals || {};
    if (isOpen('hero')) render();
});


function update(heroInfo, heroUnit) {
    info = heroInfo;
    unit = heroUnit;
    if (!isOpen('hero')) return;

    const wait = RENDER_EVERY - (Date.now() - renderedAt);
    if (wait > 0) {
        // Не теряем последнее изменение: после «Надеть»/«Снять» важный кадр может прийти в троттлинг
        if (!renderTimer) {
            renderTimer = setTimeout(() => {
                renderTimer = null;
                if (isOpen('hero')) render();
            }, wait);
        }
        return;
    }
    render();
}


function render() {
    if (!info) return;
    renderedAt = Date.now();

    nameElement.textContent = info.name || '';
    classElement.textContent = '· ' + (CLASS_NAMES[info.class] || 'класс не выбран');
    levelElement.textContent = 'Уровень ' + info.level;

    const maxLevel = !info.levelupValue;
    expBar.style.width = (maxLevel ? 100 : 100 * info.levelupCounter / info.levelupValue) + '%';
    expElement.textContent = maxLevel ? 'максимум' : info.levelupCounter + ' / ' + info.levelupValue + ' опыта';

    // Вклад надетых вещей - серым под числом
    const gear = (id, pct) => totals[id] ? '+' + totals[id] + (pct ? '%' : '') : '';

    const rows = [
        {icon: '❤', name: 'Здоровье', value: info.health + ' / ' + info.maxHealth, gear: gear('health', true)},
        {icon: '⚔️', name: 'Урон', value: info.damageBonus != null ? '+' + info.damageBonus + '%' : '—', gear: gear('damage', true)},
        {icon: '🛡', name: 'Броня', value: info.armor != null ? info.armor : '—', gear: gear('armor')},
        {icon: '👟', name: 'Скорость', value: info.speed, gear: gear('speed')},
    ];
    if (info.trophyBonus) rows.push({icon: '🏆', name: 'Трофеи', value: '+' + info.trophyBonus + '%', gear: ''});
    if (totals.recharge) rows.push({icon: '⏱', name: 'Перезарядка', value: '', gear: gear('recharge', true)});
    if (totals.exp) rows.push({icon: '✨', name: 'Опыт за бой', value: '', gear: gear('exp', true)});
    rows.push(
        {icon: '<img class="item-icon-inline" src="i/items/potion-heal.png" alt="">', name: 'Зелья', value: info.potions || 0, gear: ''},
        {icon: '🪙', name: 'Монеты', value: info.coins_count, gear: ''}
    );

    // Главная вкладка: все характеристики в две компактные строки
    const groups = [rows.slice(0, 4), rows.slice(4)];
    statsElement.innerHTML = groups.filter((group) => group.length).map((group) =>
        '<div class="hero-tab-stat-row">' + group.map((row) =>
            '<span class="hero-tab-chip"><span>' + row.icon + '</span><span>' + row.name + '</span><b>' + row.value + '</b></span>'
        ).join('') + '</div>').join('');

    // Панель «Подробнее»: те же характеристики с вкладом вещей
    if (detailsStatsElement) {
        detailsStatsElement.innerHTML = rows.map((row) =>
            '<div class="hero-tab-stat"><span>' + row.icon + '</span><span>' + row.name + '</span><b>' + row.value +
            (row.gear ? '<small>' + (row.value !== '' ? 'вещи ' : '') + row.gear + '</small>' : '') + '</b></div>').join('');
    }

    drawPortrait();
}


function showDetails() {
    if (!info || !detailsPanel) return;
    if (!detailsShown) {
        opened('heroDetails');
        detailsShown = true;
        detailsPanel.style.display = 'block';
        detailsBackdrop && (detailsBackdrop.style.display = 'block');
        document.addEventListener('keydown', onKeydown, true);
    }
    render();
}


function hideDetails() {
    if (!detailsShown) return;
    detailsShown = false;
    detailsPanel && (detailsPanel.style.display = 'none');
    detailsBackdrop && (detailsBackdrop.style.display = 'none');
    document.removeEventListener('keydown', onKeydown, true);
}


function onKeydown(e) {
    if (e.code !== 'Escape' || !detailsShown) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    hideDetails();
}


function onPortraitDown(e) {
    if (!unit) return;
    drag = {x: e.clientX, direction: lookDirection, id: e.pointerId};
    portrait.classList.add('dragging');
    if (portrait.setPointerCapture) {
        try {
            portrait.setPointerCapture(e.pointerId);
        }
        catch (err) {}
    }
    e.preventDefault();
    e.stopPropagation();
}


function onPortraitMove(e) {
    if (!drag || e.pointerId !== drag.id) return;
    e.preventDefault();
    e.stopPropagation();

    const steps = Math.trunc((e.clientX - drag.x) / DRAG_STEP);
    if (!steps) return;

    const current = DIRECTIONS.indexOf(drag.direction);
    lookDirection = DIRECTIONS[((current + steps) % 4 + 4) % 4];
    drag.x += steps * DRAG_STEP;
    drag.direction = lookDirection;
    drawPortrait();
}


function onPortraitUp(e) {
    if (!drag || e.pointerId !== drag.id) return;
    drag = null;
    portrait.classList.remove('dragging');
}


function drawPortrait() {
    if (!portrait || !unit || !unit.drawCharacter) return;
    const context = portrait.getContext('2d');
    context.clearRect(0, 0, portrait.width, portrait.height);
    unit.drawCharacter(context, 20, 0, {direction: lookDirection, state: 'default', frame: 0});
}
