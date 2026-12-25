/**
 * Навыки NPC (этап 17-18): общий реестр для командиров и рангов мобов.
 * init() привязывает навык к мобу, control() вызывается из Npc.update до выбора цели.
 */
const players = require('../players.js');
const sound_event = require('../sound_event.js');
const events = require('../events.js');
const Shield = require('../effects/shield.js');
const effects = require('../effects.js');
require('../constants')();

const
    // Щит: ниже доли здоровья, держится секунд, откат секунд, сколько урона гасит за удар
    SHIELD_BELOW = 0.5, SHIELD_COOLDOWN = 20, SHIELD_PROTECT = 60, SHIELD_TIME = 5,
    // Берсерк: ниже доли здоровья скорость и урон растут
    BERSERK_BELOW = 0.3, BERSERK_X = 1.5,
    // Удар с разгона: дальность запуска, замах, скорость и длительность рывка, урон, отдых после, откат (секунды)
    CHARGE_MIN = 150, CHARGE_MAX = 300, CHARGE_WINDUP = 0.8, CHARGE_SPEED = 330, CHARGE_TIME = 0.8,
    CHARGE_DAMAGE_X = 2, CHARGE_REST = 2, CHARGE_COOLDOWN = 8, CHARGE_REACH = 45,
    // Ярость вожака: ниже доли здоровья, радиус по семье, длительность, откат, множители
    RAGE_BELOW = 0.6, RAGE_RADIUS = 250, RAGE_TIME = 6, RAGE_COOLDOWN = 25, RAGE_X = 1.25,
    // Широкий замах: дальность запуска, замах, радиус, половина угла (градусы), урон, отдых, откат
    SWEEP_TRIGGER = 110, SWEEP_WINDUP = 0.8, SWEEP_RADIUS = 120, SWEEP_HALF_ANGLE = 70,
    SWEEP_DAMAGE_X = 1.6, SWEEP_REST = 0.45, SWEEP_COOLDOWN = 6,
    SWEEP_COS = Math.cos(SWEEP_HALF_ANGLE * Math.PI / 180),
    // Боевой клич орков: ниже доли здоровья, радиус по семье, длительность, откат
    WARCRY_BELOW = 0.5, WARCRY_RADIUS = 250, WARCRY_TIME = 6, WARCRY_COOLDOWN = 25,
    // Залп: длительность ускоренной стрельбы и откат (секунды)
    VOLLEY_TIME = 4, VOLLEY_COOLDOWN = 15, VOLLEY_RATE_X = 2,
    // Ледяное дыхание: радиус, длительность заморозки, откат (секунды)
    FROST_RADIUS = 140, FROST_TIME = 1.5, FROST_COOLDOWN = 18,
    // Залп и дыхание - не в первые секунды боя: герой успевает ответить
    FIRST_DELAY = 3,
    // Сбитый замах или рывок: сколько моб приходит в себя
    INTERRUPT_REST = 1.5;

const SKILLS = {
    shield: {control: shield},
    berserk: {control: berserk},
    charge: {control: charge},
    leader_rage: {control: leaderRage},
    sweep: {control: sweep},
    warcry: {control: warcry},
    volley: {control: volley},
    frostbreath: {control: frostbreath},
};

module.exports = {init, control, interrupt, has, SKILLS};


function has(skill) {
    return !!skill && skill in SKILLS;
}


/**
 * Привязать навык к мобу (у командира и ранга он один)
 */
function init(npc, skill) {
    if (!has(skill) || npc.level == null) return false;

    npc.skill = skill;
    npc.skillState = {phase: null, readyAt: 0};

    return true;
}


/**
 * Навык на этом тике. true - моб занят навыком и обычную цель не выбирает и не ходит.
 * Здесь же снимаем истекшую ярость вожака с любого моба, даже без своего навыка
 */
function control(npc) {
    expireRage(npc);

    const skill = npc.skill && SKILLS[npc.skill];

    return skill ? !!skill.control(npc) : false;
}


/**
 * Толчок и заморозка сбивают замах и рывок: удара не будет, моб стоит INTERRUPT_REST секунд
 * @returns {boolean} было что сбивать
 */
function interrupt(npc) {
    const st = npc.skillState;

    if (!st || (st.phase !== 'windup' && st.phase !== 'dash')) return false;

    st.phase = 'rest';
    st.until = npc.age + INTERRUPT_REST;
    npc.alert = false;
    npc.state = 'default';
    npc.changed = true;

    events.room(npc.room_id, 'entity', 'interrupt', {room_id: npc.room_id, id: npc.ID});

    return true;
}


function shield(npc) {
    const st = npc.skillState;

    if (npc.health >= npc.maxHealth * SHIELD_BELOW || npc.age < st.readyAt || 'shield' in npc.effects) return;

    const effect = new Shield(npc);
    effect.protect = SHIELD_PROTECT;
    effect.part = 0;
    effect.duration = SHIELD_TIME;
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


/**
 * Вожак: при здоровье ниже 60% на 6 с усиливает себя и гоблинов рядом (урон и скорость ×1.25)
 */
function leaderRage(npc) {
    return familyRage(npc, 'gob', RAGE_BELOW, RAGE_COOLDOWN);
}


/**
 * Воевода: при здоровье ниже 50% на 6 с усиливает себя и орков рядом
 */
function warcry(npc) {
    return familyRage(npc, 'ork', WARCRY_BELOW, WARCRY_COOLDOWN);
}


function familyRage(npc, family, below, cooldown) {
    const st = npc.skillState;

    if (npc.age < st.readyAt || npc.health >= npc.maxHealth * below) return false;

    st.readyAt = npc.age + cooldown;

    const rooms = require('../rooms.js'),
        room = rooms.get(npc.room_id);

    if (room && room.npcs) {
        room.npcs.each((id, other) => {
            if (other === npc) return;
            if (other.die || other.room_id !== npc.room_id || other.family !== family) return;
            if (Math.hypot(other.x - npc.x, other.y - npc.y) > RAGE_RADIUS) return;
            applyRage(other, npc.age + RAGE_TIME);
        });
    }
    applyRage(npc, npc.age + RAGE_TIME);

    sound_event.add('shield-effect', npc.room_id, npc.x, npc.y);
    npc.changed = true;

    return false;
}


/**
 * Первые секунды боя: отсчет от первой цели, после долгого перерыва - заново
 */
function warmingUp(npc) {
    const st = npc.skillState;

    if (st.foughtAt === undefined || npc.age - st.foughtAt > FIRST_DELAY) st.fightFrom = npc.age;
    st.foughtAt = npc.age;

    return npc.age - st.fightFrom < FIRST_DELAY;
}


/**
 * Залп: пока цель атаки в зоне удара, заряд оружия идет вдвое быстрее
 */
function volley(npc) {
    const st = npc.skillState;

    if (!st.volleyUntil) {
        if (!npc.targetOfAttack || warmingUp(npc) || npc.age < st.readyAt) return false;

        st.volleyUntil = npc.age + VOLLEY_TIME;
        st.readyAt = npc.age + VOLLEY_COOLDOWN;
        npc.changed = true;
    }

    if (npc.age >= st.volleyUntil) {
        st.volleyUntil = 0;
        return false;
    }

    const weapon = npc.weapons[npc.currentWeapon] || npc.weapons.weapon1;
    if (weapon && npc.targetOfAttack && weapon.value < 100) {
        weapon.value = Math.min(100, weapon.value + weapon.increment * STEP * (VOLLEY_RATE_X - 1));
    }

    return false;
}


/**
 * Ледяное дыхание: замораживает подошедших игроков на FROST_TIME секунд
 */
function frostbreath(npc) {
    const st = npc.skillState;

    if (!npc.targetOfAttack || warmingUp(npc) || npc.age < st.readyAt) return false;

    const found = players.nearest(npc.room_id, npc.x, npc.y, npc.targetOfAttackPlayerCondition, npc);
    if (!found || found.distance > FROST_RADIUS) return false;

    st.readyAt = npc.age + FROST_COOLDOWN;

    effects.push('freeze', {
        from: {room_id: npc.room_id, x: npc.x, y: npc.y},
        author: npc,
        duration: FROST_TIME,
        distance: FROST_RADIUS,
        playersOnly: true,
    });
    sound_event.add('freeze-effect', npc.room_id, npc.x, npc.y);
    npc.changed = true;

    return false;
}


function applyRage(npc, until) {
    if (!npc.rageBuff) {
        npc.rageBuff = true;
        npc.damageMultiplier = (npc.damageMultiplier || 1) * RAGE_X;
        npc.normalSpeed *= RAGE_X;
        npc.attackSpeed *= RAGE_X;
        npc.speed = npc.normalSpeed;
    }

    npc.rageUntil = until;
    npc.changed = true;
}


function expireRage(npc) {
    if (!npc.rageBuff || npc.age < npc.rageUntil) return;

    npc.rageBuff = false;
    npc.rageUntil = 0;
    npc.damageMultiplier = (npc.damageMultiplier || 1) / RAGE_X;
    npc.normalSpeed /= RAGE_X;
    npc.attackSpeed /= RAGE_X;
    npc.speed = npc.normalSpeed;
    npc.changed = true;
}


function face(npc, dx, dy) {
    npc.direction = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'east' : 'west') : (dy > 0 ? 'south' : 'north');
}


function charge(npc) {
    const st = npc.skillState;

    if (!st.phase) {
        if (npc.age < st.readyAt || npc.freeze) return false;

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


/**
 * Косарь: замах и удар по всем игрокам в секторе перед собой
 */
function sweep(npc) {
    const st = npc.skillState;

    if (!st.phase) {
        if (npc.age < st.readyAt || npc.freeze) return false;

        const found = players.nearest(npc.room_id, npc.x, npc.y, npc.targetOfAttackPlayerCondition, npc);
        if (!found || found.distance > SWEEP_TRIGGER) return false;

        st.phase = 'windup';
        st.until = npc.age + SWEEP_WINDUP;
        st.dx = found.distance ? (found.pos.x - npc.x) / found.distance : 1;
        st.dy = found.distance ? (found.pos.y - npc.y) / found.distance : 0;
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
            sweepHit(npc, st);
            st.phase = 'rest';
            st.until = npc.age + SWEEP_REST;
            npc.alert = false;
            npc.changed = true;
        }
        return true;
    }

    // Отдых после замаха
    if (npc.age >= st.until) {
        st.phase = null;
        st.readyAt = npc.age + SWEEP_COOLDOWN;
        return false;
    }
    npc.state = 'default';
    return true;
}


function sweepHit(npc, st) {
    const weapon = npc.weapons.weapon1 || npc.weapons[npc.currentWeapon];

    if (weapon) sound_event.add(weapon.getSound(), npc.room_id, npc.x, npc.y);

    players.each((id, player) => {
        if (player.room_id !== npc.room_id || player.die) return;
        if (!npc.targetOfAttackPlayerCondition(player, npc)) return;

        const dx = player.x - npc.x,
            dy = player.y - npc.y,
            distance = Math.hypot(dx, dy);

        if (distance > SWEEP_RADIUS) return;
        if (distance > 1 && (dx * st.dx + dy * st.dy) / distance < SWEEP_COS) return;
        if (!weapon) return;

        player.hit(weapon.hitPoints * (npc.damageMultiplier || 1) * SWEEP_DAMAGE_X, npc);
    });
}
