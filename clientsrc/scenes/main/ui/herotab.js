import {addTab, isOpen} from "./side";
import inventory from "./inventory";

/**
 * Вкладка «Герой» панели героя: портрет, класс, уровень, характеристики, что дают вещи
 */
export default {update};

const CLASS_NAMES = {warrior: 'Воин', mage: 'Маг', shooter: 'Стрелок'};

const GEAR_STATS = [
    {id: 'damage', name: 'урон', pct: true},
    {id: 'health', name: 'здоровье', pct: true},
    {id: 'armor', name: 'броня'},
    {id: 'speed', name: 'скорость'},
    {id: 'recharge', name: 'перезарядка', pct: true},
    {id: 'exp', name: 'опыт за бой', pct: true},
];

const RENDER_EVERY = 250; // мс: данные героя приходят каждый кадр

const portrait = document.getElementById('hero-tab-portrait'),
    nameElement = document.getElementById('hero-tab-name'),
    classElement = document.getElementById('hero-tab-class'),
    levelElement = document.getElementById('hero-tab-level'),
    expBar = document.getElementById('hero-tab-exp-bar'),
    expElement = document.getElementById('hero-tab-exp'),
    statsElement = document.getElementById('hero-tab-stats'),
    gearElement = document.getElementById('hero-tab-gear');

let info = null,
    unit = null,
    totals = {},
    renderedAt = 0;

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

    const now = Date.now();
    if (now - renderedAt < RENDER_EVERY) return;
    render();
}


function render() {
    if (!info) return;
    renderedAt = Date.now();

    nameElement.textContent = info.name || '';
    classElement.textContent = CLASS_NAMES[info.class] || 'Класс не выбран';
    levelElement.textContent = 'Уровень ' + info.level;

    const maxLevel = !info.levelupValue;
    expBar.style.width = (maxLevel ? 100 : 100 * info.levelupCounter / info.levelupValue) + '%';
    expElement.textContent = maxLevel ? 'максимум' : info.levelupCounter + ' / ' + info.levelupValue + ' опыта';

    const rows = [
        ['❤', 'Здоровье', info.health + ' / ' + info.maxHealth],
        ['⚔️', 'Урон', info.damageBonus != null ? '+' + info.damageBonus + '%' : '—'],
        ['🛡', 'Броня', info.armor != null ? info.armor : '—'],
        ['👟', 'Скорость', info.speed],
        ['🧪', 'Зелья', info.potions || 0],
        ['🪙', 'Монеты', info.coins_count],
    ];
    statsElement.innerHTML = rows.map((row) =>
        '<div class="hero-tab-stat"><span>' + row[0] + '</span><span>' + row[1] + '</span><b>' + row[2] + '</b></div>').join('');

    const gear = GEAR_STATS
        .filter((stat) => totals[stat.id])
        .map((stat) => '+' + totals[stat.id] + (stat.pct ? '%' : '') + ' ' + stat.name);
    gearElement.textContent = gear.length ? 'Вещи дают: ' + gear.join(', ') : 'Надетые вещи пока ничего не дают';

    drawPortrait();
}


function drawPortrait() {
    if (!portrait || !unit || !unit.drawCharacter) return;
    const context = portrait.getContext('2d');
    context.clearRect(0, 0, portrait.width, portrait.height);
    unit.drawCharacter(context, 20, 0);
}
