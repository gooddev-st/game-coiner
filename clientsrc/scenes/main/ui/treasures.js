import {addTab, isOpen} from "./side";
import {ROOM_NAMES} from "./roomname";

/**
 * Вкладка «Ключи»: ключи, осколки и другие особые предметы героя из серверного реестра ценностей.
 * Список и названия категорий приходят готовыми событием hero / treasures
 */
export default {update, stop};

const content = document.getElementById('treasures-content');

let data = {list: [], categories: [], trophies: []};

addTab('treasures', () => render());


function update(value) {
    if (!value) return;
    data = {list: value.list || [], categories: value.categories || [], trophies: value.trophies || []};
    if (isOpen('treasures')) render();
}


function stop() {
    data = {list: [], categories: [], trophies: []};
    if (content) content.innerHTML = '';
}


function escape(text) {
    return String(text == null ? '' : text).replace(/[&<>"]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
}


// Картинки ценностей по id/категории; серверный icon (эмодзи) остается запасным вариантом для будущих предметов
const TREASURE_IMAGES = {
    cemetery_key: 'i/items/key-cemetery.png',
    key: 'i/items/key-cemetery.png',
    shard: 'i/items/shard.png',
};

function iconHtml(item) {
    const src = item.id === 'cemetery_key' ? TREASURE_IMAGES.cemetery_key :
        (item.category === 'shard' || String(item.id || '').indexOf('shard:') === 0 ? TREASURE_IMAGES.shard :
            (item.category === 'key' ? TREASURE_IMAGES.key : null));

    return src ? '<img src="' + src + '" alt="">' : escape(item.icon || '🔖');
}


function card(item) {
    const count = item.count || 0,
        max = item.max || 0,
        amount = max ? count + ' / ' + max : String(count);

    return '<div class="treasure-card" title="' + escape(item.description || '') + '">' +
        '<span class="treasure-icon">' + iconHtml(item) + '</span>' +
        '<div class="treasure-body">' +
            '<div class="treasure-head"><b>' + escape(item.name || item.id) + '</b>' +
                '<span class="treasure-count">' + amount + '</span></div>' +
            (item.subtitle ? '<small class="treasure-place">' + escape(item.subtitle) + '</small>' : '') +
            (item.description ? '<p>' + escape(item.description) + '</p>' : '') +
        '</div>' +
    '</div>';
}


// Набор предела: собранные трофеи цветные, остальные - тенью
function trophyCard(set) {
    const have = set.list.filter((it) => it.count).length;

    return '<div class="trophy-card' + (set.full ? ' full' : '') + '">' +
        '<div class="treasure-head"><b>' + escape(ROOM_NAMES[set.room] || set.room) + '</b>' +
            '<span class="treasure-count">' + Math.min(have, set.need) + ' / ' + set.need + '</span></div>' +
        '<div class="trophy-list">' + set.list.map((it) =>
            '<span class="trophy' + (it.count ? '' : ' missing') + '" title="' + escape(it.name) + '">' +
                '<img src="i/items/trophy-' + escape(it.mob) + '.png" alt="">' +
                (it.count > 1 ? '<i>×' + it.count + '</i>' : '') +
                '<small>' + escape(it.name) + '</small></span>').join('') + '</div>' +
        '<p>' + (set.full ? '✔ +' + set.bonus + '% к урону в этом пределе' : 'Собери ' + (set.list.length > set.need ? 'любые ' + set.need : 'все') + ': +' + set.bonus + '% к урону в этом пределе') + '</p>' +
    '</div>';
}


function trophiesHtml() {
    if (!data.trophies.length) return '';

    return '<h4 class="treasures-group-title">Трофеи</h4>' +
        '<p class="inventory-hint">Падают с элитных мобов ★ и боссов ☠, с босса — недостающий. Элита бродит по пределам, кроме первого: где она сейчас, видно во вкладке «Мир».</p>' +
        '<div class="treasures-grid">' + data.trophies.map(trophyCard).join('') + '</div>';
}


function render() {
    if (!content) return;

    if (!data.list.length && !data.trophies.length) {
        content.innerHTML = '<p class="inventory-hint">Ключей и осколков пока нет. Ключ от Старого кладбища выпадает со скелетов Леса, осколки — с мобов пределов.</p>';
        return;
    }

    const order = (data.categories || []).map((category) => category.id),
        names = {};

    (data.categories || []).forEach((category) => names[category.id] = category.name);

    const groups = {};
    data.list.forEach((item) => {
        const id = item.category || 'other';
        (groups[id] = groups[id] || []).push(item);
    });

    const ids = Object.keys(groups).sort((a, b) => {
        const ia = order.indexOf(a),
            ib = order.indexOf(b);
        return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
    });

    content.innerHTML = ids.map((id) =>
        '<h4 class="treasures-group-title">' + escape(names[id] || 'Прочее') + '</h4>' +
        '<div class="treasures-grid">' + groups[id].map(card).join('') + '</div>').join('') + trophiesHtml();
}
