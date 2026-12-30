/**
 * Название текущей комнаты: заставка при входе, строка в панели героя (ПК) и во вкладке «Герой»
 */
import unitInfo from './unitinfo';

export default {show, stop};

export const ROOM_NAMES = {
    start: 'Срединье', forest: 'Ванолесье', glade: 'Свартгорье', paradise: 'Альвозерье', pandora: 'Иотунград', labirint: 'Ниддавелье',
    maze: 'Нифелье', desert: 'Гиннунга', tartar: 'Хельград', hell: 'Муспель', sea: 'Асград', finish: 'Гьялларброд',
};

const BANNER_TIME = 2500; // мс до начала угасания
// Совпадает с transition у .room-banner.fading
const FADE_TIME = 1000;

const banner = document.getElementById('room-banner'),
    bannerName = document.getElementById('room-banner-name'),
    bannerMobs = document.getElementById('room-banner-mobs'),
    panelRoom = document.getElementById('hero_room'),
    tabRoom = document.getElementById('hero-tab-room');

let timer = null;


export function roomName(id) {
    // Пещеры-экземпляры называются dungeon:<номер>; 'cave' и 'cave-exit' - вход и выход на карте
    if (String(id).startsWith('dungeon:')) return 'Пещера';
    if (String(id).startsWith('arena:')) return 'Арена хранителя';
    if (id === 'cave') return 'Пещера';
    if (id === 'cave-exit') return 'Выход';
    if (id === 'cave-back') return 'Наружу';
    if (id === 'circle') return 'Круг';
    return ROOM_NAMES[id] || id || '';
}


/**
 * @param id - комната
 * @param mobs - {min, max}: уровни мобов в ней, если есть
 */
function show(id, mobs) {
    const name = roomName(id),
        levels = mobs && mobs.min != null ? 'мобы ' + (mobs.min === mobs.max ? mobs.min : mobs.min + '–' + mobs.max) + ' ур.' : '';

    panelRoom && (panelRoom.textContent = name);
    unitInfo.setRoom(name);
    tabRoom && (tabRoom.textContent = '📍 ' + name + (levels ? ' · ' + levels : ''));

    if (!banner) return;
    bannerName.textContent = name;
    bannerMobs.textContent = levels;

    // Перезапуск анимации, если заставка еще не погасла
    banner.classList.remove('shown', 'fading');
    void banner.offsetWidth;
    banner.classList.add('shown');

    clearTimeout(timer);
    timer = setTimeout(() => {
        banner.classList.add('fading');
        timer = setTimeout(() => banner.classList.remove('shown', 'fading'), FADE_TIME);
    }, BANNER_TIME);
}


function stop() {
    clearTimeout(timer);
    banner && banner.classList.remove('shown', 'fading');
}
