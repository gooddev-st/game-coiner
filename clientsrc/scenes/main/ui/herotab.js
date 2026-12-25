import {addTab, isOpen} from "./side";
import inventory from "./inventory";
import {CLASS_NAMES} from '../names';

/**
 * Вкладка «Герой» панели героя: портрет, класс, уровень, характеристики с вкладом вещей.
 * Надетое и сумку на этой же вкладке рисует inventory.js
 */
export default {update};


const RENDER_EVERY = 250; // мс: данные героя приходят каждый кадр

const portrait = document.getElementById('hero-tab-portrait'),
    nameElement = document.getElementById('hero-tab-name'),
    classElement = document.getElementById('hero-tab-class'),
    levelElement = document.getElementById('hero-tab-level'),
    expBar = document.getElementById('hero-tab-exp-bar'),
    expElement = document.getElementById('hero-tab-exp'),
    statsElement = document.getElementById('hero-tab-stats');

let info = null,
    unit = null,
    totals = {},
    renderedAt = 0,
    renderTimer = null;

addTab('hero', () => render());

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
        ['❤', 'Здоровье', info.health + ' / ' + info.maxHealth, gear('health', true)],
        ['⚔️', 'Урон', info.damageBonus != null ? '+' + info.damageBonus + '%' : '—', gear('damage', true)],
        ['🛡', 'Броня', info.armor != null ? info.armor : '—', gear('armor')],
        ['👟', 'Скорость', info.speed, gear('speed')],
    ];
    if (info.trophyBonus) rows.push(['🏆', 'Трофеи, урон здесь', '+' + info.trophyBonus + '%', '']);
    if (totals.recharge) rows.push(['⏱', 'Перезарядка', '', gear('recharge', true)]);
    if (totals.exp) rows.push(['✨', 'Опыт за бой', '', gear('exp', true)]);
    rows.push(['<img class="item-icon-inline" src="i/items/potion-heal.png" alt="">', 'Зелья', info.potions || 0, ''], ['🪙', 'Монеты', info.coins_count, '']);

    statsElement.innerHTML = rows.map((row) =>
        '<div class="hero-tab-stat"><span>' + row[0] + '</span><span>' + row[1] + '</span><b>' + row[2] +
        (row[3] ? '<small>' + (row[2] !== '' ? 'вещи ' : '') + row[3] + '</small>' : '') + '</b></div>').join('');

    drawPortrait();
}


function drawPortrait() {
    if (!portrait || !unit || !unit.drawCharacter) return;
    const context = portrait.getContext('2d');
    context.clearRect(0, 0, portrait.width, portrait.height);
    unit.drawCharacter(context, 20, 0);
}
