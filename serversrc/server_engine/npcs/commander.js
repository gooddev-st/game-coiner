/**
 * Командиры (этап 17): моб группы с явным признаком и одним навыком: щит, берсерк или удар с разгона.
 * make() превращает моба в командира, control() вызывается из Npc.update до выбора цели
 */
const players = require('../players.js');
const sound_event = require('../sound_event.js');
const Shield = require('../effects/shield.js');
require('../constants')();

const
    HEALTH_X = 2,
    DAMAGE_X = 1.3,
    EXP_X = 2,
    // Щит: ниже доли здоровья, держится секунд, откат секунд, сколько урона гасит за удар
    SHIELD_BELOW = 0.5, SHIELD_COOLDOWN = 20, SHIELD_PROTECT = 60,
    // Берсерк: ниже доли здоровья скорость и урон растут
    BERSERK_BELOW = 0.3, BERSERK_X = 1.5,
    // Удар с разгона: дальность запуска, замах, скорость и длительность рывка, урон, отдых после, откат (секунды)
    CHARGE_MIN = 150, CHARGE_MAX = 300, CHARGE_WINDUP = 0.5, CHARGE_SPEED = 330, CHARGE_TIME = 0.8,
    CHARGE_DAMAGE_X = 2, CHARGE_REST = 2, CHARGE_COOLDOWN = 8, CHARGE_REACH = 45;

const SKILLS = ['shield', 'berserk', 'charge'];

module.exports = {make, control, SKILLS, EXP_X};


/**
 * Сделать командиром: больше здоровья, урона и опыта
 */
function make(npc, skill) {
    if (!SKILLS.includes(skill) || npc.level == null) return false;

    npc.variant = skill;
    npc.maxHealth = Math.round(npc.maxHealth * HEALTH_X);
    npc.health = npc.maxHealth;
    npc.damageMultiplier = (npc.damageMultiplier || 1) * DAMAGE_X;
    npc.exp = Math.round(npc.exp * EXP_X);
    npc.skillState = {phase: null, readyAt: 0};

    return true;
}


/**
 * Навык на этом тике. true - моб занят навыком и обычную цель не выбирает и не ходит
 */
function control(npc) {
    if (!npc.variant) return false;

    switch (npc.variant) {
        case 'shield': shield(npc); return false;
        case 'berserk': berserk(npc); return false;
        case 'charge': return charge(npc);
    }
    return false;
}


function shield(npc) {
    const st = npc.skillState;

    if (npc.health >= npc.maxHealth * SHIELD_BELOW || npc.age < st.readyAt || 'shield' in npc.effects) return;

    const effect = new Shield(npc);
    effect.protect = SHIELD_PROTECT;
    npc.effects.shield = effect;
    st.readyAt = npc.age + SHIELD_COOLDOWN;
    sound_event.add('shield-effect', npc.room_id, npc.x, npc.y);
    npc.changed = true;
}


function berserk(npc) {
    const st = npc.skillState;

    if (st.enraged || npc.health >= npc.maxHealth * BERSERK_BELOW) return;

    st.enraged = true;
    npc.damageMultiplier *= BERSERK_X;
    npc.normalSpeed *= BERSERK_X;
    npc.attackSpeed *= BERSERK_X;
    npc.speed = npc.normalSpeed;
    npc.enraged = true;
    npc.changed = true;
}


function face(npc, dx, dy) {
    npc.direction = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'east' : 'west') : (dy > 0 ? 'south' : 'north');
}


function charge(npc) {
    const st = npc.skillState;

    if (!st.phase) {
        if (npc.age < st.readyAt) return false;

        const found = players.nearest(npc.room_id, npc.x, npc.y, npc.targetOfAttackPlayerCondition, npc);
        if (!found || found.distance < CHARGE_MIN || found.distance > CHARGE_MAX) return false;

        // Замах: стоит и смотрит на цель, клиент рисует «!»
        st.phase = 'windup';
        st.until = npc.age + CHARGE_WINDUP;
        st.dx = (found.pos.x - npc.x) / found.distance;
        st.dy = (found.pos.y - npc.y) / found.distance;
        st.last = null;
        npc.alert = true;
        npc.changed = true;
    }

    npc.target = null;
    npc.targetOfAttack = null;
    npc.resetPath();

    if (st.phase === 'windup') {
        face(npc, st.dx, st.dy);
        npc.state = 'default';
        if (npc.age >= st.until) {
            st.phase = 'dash';
            st.until = npc.age + CHARGE_TIME;
            npc.alert = false;
            sound_event.add('push-effect', npc.room_id, npc.x, npc.y);
        }
        return true;
    }

    if (st.phase === 'dash') {
        // В прошлом шаге уперлись в препятствие (позицию поправили назад) - рывок кончился
        const blocked = st.last && Math.hypot(npc.x - st.last.x, npc.y - st.last.y) < CHARGE_SPEED * STEP * 0.4;

        const victim = players.nearest(npc.room_id, npc.x, npc.y, npc.targetOfAttackPlayerCondition, npc);
        if (victim && victim.distance <= CHARGE_REACH) {
            const player = players.get(victim.id),
                weapon = npc.weapons.weapon1;

            if (player && weapon) {
                sound_event.add(weapon.getSound(), player.room_id, player.x, player.y);
                player.hit(weapon.hitPoints * (npc.damageMultiplier || 1) * CHARGE_DAMAGE_X, npc);
            }
            return endDash(npc);
        }

        if (blocked || npc.age >= st.until) return endDash(npc);

        st.last = {x: npc.x, y: npc.y};
        npc.x += st.dx * CHARGE_SPEED * STEP;
        npc.y += st.dy * CHARGE_SPEED * STEP;
        face(npc, st.dx, st.dy);
        npc.state = 'run';
        return true;
    }

    // Отдых после рывка
    if (npc.age >= st.until) {
        st.phase = null;
        st.readyAt = npc.age + CHARGE_COOLDOWN;
        return false;
    }
    npc.state = 'default';
    return true;
}


function endDash(npc) {
    const st = npc.skillState;

    st.phase = 'rest';
    st.until = npc.age + CHARGE_REST;
    npc.state = 'default';
    return true;
}
