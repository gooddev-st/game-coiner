import events from "../../../events";
import unitInfo from "./unitinfo";

/**
 * Окно информации о герое
 */
export default {start, stop, update}


// html-елементы в которые покажем информацию о герое/игре

const hero_infoElement = document.getElementById("hero-panel");
const hero_nameElement = document.getElementById("hero-name");
const scoreElement = document.getElementById("coins_count");
const levelElement = document.getElementById("hero_level");
const levelupcounterElement = document.getElementById("hero_levelupcounter");
const levelLeftElement = document.getElementById("hero_level_left");
const levelBarElement = document.getElementById("hero_level_bar");
const speedElement = document.getElementById("hero_speed");
const healthElement = document.getElementById("hero_health");



function start() {
    hero_infoElement.style.display = 'block';
    window.addEventListener('mouseup', onClick, false);
}
function stop(){
    window.removeEventListener('mouseup', onClick, false);
}


function onClick(e){

    let target = e.target || e.srcElement;

    if(target.id && (target.id==="signout_button" || target.id==="menu_signout")){
        e.stopPropagation();
        e.preventDefault();

        //if(confirm("Точно выйти?")){
            events.add('signout', null);
        //}
        return false;
    }
}


/**
 * Показ информации о герое
 * @param info
 * @param login
 */
function update(info){
    hero_nameElement && (hero_nameElement.innerText = info.name);
    scoreElement && (scoreElement.innerText = info.coins_count);
    levelElement && (levelElement.innerText = info.level);
    speedElement && (speedElement.innerText = info.speed);
    levelupcounterElement && (levelupcounterElement.innerText = info.levelupValue - info.levelupCounter);
    updateLevelProgress(info);
    healthElement && (healthElement.innerText = info.health)

    // ПК: рамка героя
    unitInfo.updateHero(info);
}


/**
 * Остаток опыта до уровня и полоска (видны на телефоне); на последнем уровне полоска полная, без числа
 */
function updateLevelProgress(info) {
    const maxLevel = !info.levelupValue;

    levelLeftElement && (levelLeftElement.innerText = maxLevel ? '' : '(' + (info.levelupValue - info.levelupCounter) + ')');
    levelBarElement && (levelBarElement.style.width = (maxLevel ? 100 : 100 * info.levelupCounter / info.levelupValue) + '%');
}
