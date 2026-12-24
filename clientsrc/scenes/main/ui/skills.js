import events from "../../../events";


/**
 * Умения / эффекты
 */
export default {start, stop, update}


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
const allSkills = document.querySelectorAll(".skill");

// На телефоне вне боя кнопки бледнеют (.calm)
const ENEMY_NEAR = 250,
    BRIGHT_MS = 3000,
    LOW_HEALTH = 0.35;

let brightUntil = 0,
    lastHealth = null,
    // Какое умение нажали: keyup шлем именно его, даже если кнопки успели переставиться
    pressedSkill = null;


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


// Место кнопки на телефоне: 0 - выбранное умение, дальше остальные по порядку
function placeSkills() {
    let slot = 1;

    allSkills.forEach((skill) => {
        if (skill.style.display === 'none') return;
        skill.dataset.slot = skill.classList.contains('active') ? 0 : slot++;
    });
}



function start() {
    //Покажем
    skillsPanel.style.display = 'block';

    skillsPanel.addEventListener('mouseup', onMouseUp, false);
    skillsPanel.addEventListener('mousedown', onMouseDown, false);
    skillsPanel.addEventListener('touchend', onMouseUp, false);
    skillsPanel.addEventListener('touchstart', onMouseDown, false);

    //Если смена умения - сменим
    events.on('skill-change', (eventName,ID)=>selectSkill(ID));


    //Обновление иконок и готовности умений
    events.on('skills', (eventName, type, data)=>{
        if(type==='update'){
            // У класса может быть меньше умений, чем кнопок: лишние прячем
            for (const skill_id in skillsElements) {
                skillsElements[skill_id] && (skillsElements[skill_id].style.display = data[skill_id] ? '' : 'none');
            }
            const active = skillsPanel.querySelector('.skill.active');
            if (!active || !data[active.id]) selectSkill('skill1');

            placeSkills();

            for(const skill_id in data) {
                if (skillsElements[skill_id]) {

                    let skill = skillsElements[skill_id];

                    //Иконка соответствующая умению
                    let iconElement = skill.querySelector('.skill-icon');
                    //"Веко" умения
                    let vekoElement = skill.querySelector('.veko');
                    iconElement.className="";
                    iconElement.classList.add('skill-icon');
                    iconElement.classList.add(data[skill_id].icon);


                    const classList = vekoElement.classList;

                    while (classList.length > 0) {
                        classList.remove(classList.item(0));
                    }

                    classList.add("veko");
                    classList.add("value" + Math.floor(data[skill_id].value / 10) * 10);
                }
            }
        }
    });
}

function stop() {
    events.off('skill-change');
    events.off('skills');

    skillsPanel.removeEventListener('mousedown', onMouseDown, false);
    skillsPanel.removeEventListener('mouseup', onMouseUp, false);
    skillsPanel.removeEventListener('touchstart', onMouseDown, false);
    skillsPanel.removeEventListener('touchend', onMouseUp, false);
    skillsPanel.style.display = 'none';
    lastHealth = null;
    brightUntil = 0;
}


function selectSkill(ID) {
    if(skillsElements[ID]){
        allSkills.forEach(skill => skill.classList.remove("active"));
        skillsElements[ID].classList.add("active");
        placeSkills();
    }

}


function onMouseDown(e){
    brightUntil = Date.now() + BRIGHT_MS;
    skillsPanel.classList.remove('calm');

    let target = e.target || e.srcElement;

    if(
        target.classList.contains("skill-icon") ||
        target.classList.contains("veko")){
        target = target.parentElement;
    }

    if(
        target.classList.contains("skill")
    ){
        // Всегда сообщаем серверу выбранное умение: после переподключения или смены класса
        // active на клиенте мог разойтись с currentSkill на сервере
        pressedSkill = target.id;
        events.add('skill-change', target.id);
        events.add("keydown", "fire");
    }

    e.stopPropagation();
    e.preventDefault();
    return false;
}

//По mouseup
function onMouseUp(e){

    if (pressedSkill) {
        events.add("keyup", pressedSkill);
        pressedSkill = null;
    }

    e.stopPropagation();
    e.preventDefault();
    return false;
}

