/**
 * Спутник героя (этап 12а): идёт рядом с хозяином, бьёт врагов, лекарь лечит хозяина и себя.
 * В комнате лежит в room.npcs как обычный Npc фракции human, level = null.
 */
module.exports = Companion;

const Npc = require('./npc');
const companions = require('../companions.js');
const rooms = require('../rooms.js');
const sound_event = require('../sound_event.js');
const {Claws, Pistol, Curezzler} = require('../weapons.js');
require('../constants.js')();

const
    FOLLOW_NEAR = 90, // ближе этого к хозяину не подходим
    FOLLOW_FAST = 300, // дальше этого - ускоряемся
    TELEPORT_FAR = 700, // дальше этого - телепортируемся к хозяину
    ENEMY_RADIUS = 200,
    LEASH = 250,
    HEAL_BELOW = 0.7,
    HEAL_SHARE = 0.06;


function Companion(ID, x, y, room_id, owner, kind) {
    const cfg = companions.get(kind);

    Npc.call(this, ID, x, y, room_id, cfg.character_id, undefined);

    this.fraction = 'human';
    this.kind = 'companion';
    this.companionKind = kind;
    this.companionName = cfg.name + ' ' + owner.name;
    this.owner = owner;
    this.level = null;
    this.exp = 0;
    this.neededLoot = {};
    this.viewDistance = 320;
    this.attackDistance = cfg.distance;

    this.weapons = {};
    this.weapons.weapon1 = makeWeapon(cfg.weapon);
    this.currentWeapon = 'weapon1';

    this.maxHealth = 1;
    this.health = 1;
    this.recalc(owner);
    this.health = this.maxHealth;
    this.changed = true;
}

Companion.prototype = Object.create(Npc.prototype);


function makeWeapon(kind) {
    if (kind === 'pistol') return new Pistol(1, 200);
    if (kind === 'curezzler') {
        const weapon = new Curezzler(1, 200);
        // Атака лекаря - слабый магический удар, а не звук лечения
        weapon.sound = ['weapon-bolt1', 'weapon-bolt2', 'weapon-bolt3'];
        return weapon;
    }
    return new Claws(1, 200);
}


/**
 * Пересчитать характеристики спутника от текущих характеристик хозяина (с вещами)
 */
Companion.prototype.recalc = function (owner) {
    this.owner = owner || this.owner;
    const cfg = companions.get(this.companionKind);
    if (!cfg || !this.owner) return;

    const oldMax = this.maxHealth,
        ratio = oldMax > 0 ? this.health / oldMax : 1;

    this.maxHealth = Math.max(1, Math.round((this.owner.maxHealth || 100) * cfg.health));
    this.health = Math.min(this.maxHealth, Math.max(1, Math.round(this.maxHealth * ratio)));
    this.armor = Math.max(0, Math.round(this.owner.armor || 0));

    this.normalSpeed = Math.max(90, this.owner.normalSpeed || 190);
    this.attackSpeed = this.normalSpeed;
    this.speed = this.normalSpeed;
    this.attackDistance = cfg.distance;
    this.viewDistance = 320;

    // Урон: доля от текущего ДПС оружия героя
    const heroWeapon = this.owner.weapons && (this.owner.weapons[this.owner.currentWeapon] || this.owner.weapons.weapon1),
        weapon = this.weapons.weapon1;
    let heroDps = 10;

    if (heroWeapon && heroWeapon.hitPoints > 0 && heroWeapon.increment > 0) {
        heroDps = heroWeapon.hitPoints * (this.owner.damageMultiplier || 1) * heroWeapon.increment / 100;
    }

    weapon.hitPoints = Math.max(1, Math.round(heroDps * cfg.damage * 100 / weapon.increment));
    this.damageMultiplier = 1;
    this.changed = true;
};


function distance(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
}


function isEnemy(npc, self) {
    return !!npc && npc !== self && npc.room_id === self.room_id && !npc.die && npc.health > 0 &&
        npc.fraction !== 'human' && npc.kind !== 'companion' &&
        !(npc.isTalker && npc.isTalker());
}


Companion.prototype.enemyTarget = function () {
    const owner = this.owner,
        room = rooms.get(this.room_id);
    if (!owner || owner.die || owner.room_id !== this.room_id || !room) return null;

    const heroTarget = owner.targetOfAttack;
    if (isEnemy(heroTarget, this) && distance(heroTarget, owner) <= LEASH) return heroTarget;

    let best = null,
        bestDistance = ENEMY_RADIUS;

    room.npcs.each((id, npc) => {
        if (!isEnemy(npc, this)) return;
        const d = distance(npc, owner);
        if (d < bestDistance) {
            best = npc;
            bestDistance = d;
        }
    });

    return best;
};


Companion.prototype.healTarget = function () {
    const owner = this.owner;

    if (owner && !owner.die && owner.room_id === this.room_id && owner.health < owner.maxHealth * HEAL_BELOW) return owner;
    if (this.health < this.maxHealth * HEAL_BELOW) return this;
    return null;
};


Companion.prototype.update = function () {
    const owner = this.owner;

    if (!owner || owner.die || owner.room_id !== this.room_id) {
        this.die = true;
        return;
    }

    if (distance(this, owner) > TELEPORT_FAR) {
        this.teleportNearOwner(owner);
        return;
    }

    Npc.prototype.update.call(this);
};


Companion.prototype.teleportNearOwner = function (owner) {
    const room = rooms.get(this.room_id);
    if (!room) return;

    const pos = companions.spawnPos(room, owner);
    this.x = pos.x;
    this.y = pos.y;
    this.target = null;
    this.path = [];
    this.resetPath();
    this.changed = true;
};


Companion.prototype.calculateTarget = function () {
    this.targetLootId = null;
    this.targetEntityId = null;

    const owner = this.owner;
    if (!owner || owner.die || owner.room_id !== this.room_id) {
        this.freeze = true;
        return null;
    }

    if (this.companionKind === 'healer') {
        const heal = this.healTarget();

        if (heal === owner) {
            if (distance(this, owner) > this.attackDistance - 10) {
                this.speed = this.normalSpeed;
                return {x: owner.x, y: owner.y};
            }
            this.freeze = true;
            return null;
        }

        if (heal === this) {
            const d = distance(this, owner);
            if (d > FOLLOW_NEAR) {
                this.speed = d > FOLLOW_FAST ? this.normalSpeed * 1.5 : this.normalSpeed;
                return {x: owner.x, y: owner.y};
            }
            this.freeze = true;
            return null;
        }
    }

    const enemy = this.enemyTarget();
    if (enemy) {
        if (distance(this, enemy) > this.attackDistance) {
            this.speed = this.normalSpeed;
            return {x: enemy.x, y: enemy.y};
        }
        this.freeze = true;
        return null;
    }

    const d = distance(this, owner);
    if (d > FOLLOW_NEAR) {
        this.speed = d > FOLLOW_FAST ? this.normalSpeed * 1.5 : this.normalSpeed;
        return {x: owner.x, y: owner.y};
    }

    this.speed = this.normalSpeed;
    this.freeze = true;
    return null;
};


Companion.prototype.calculateTargetOfAttack = function () {
    const owner = this.owner;
    if (!owner || owner.die || owner.room_id !== this.room_id) return null;

    if (this.companionKind === 'healer') {
        const heal = this.healTarget();

        if (heal === owner && distance(this, owner) <= this.attackDistance) {
            this.bah(owner);
            return owner;
        }
        if (heal === this) {
            this.bah(this);
            return null;
        }
    }

    const enemy = this.enemyTarget();
    if (enemy && distance(this, enemy) <= this.attackDistance) {
        this.bah(enemy);
        return enemy;
    }

    return null;
};


Companion.prototype.bah = function (target) {
    if (!target) return;

    const weapon = this.weapons[this.currentWeapon];
    if (!weapon) return;

    const heal = this.companionKind === 'healer' && (target === this.owner || target === this);

    if (!heal) {
        Npc.prototype.bah.call(this, target);
        return;
    }

    if (weapon.value < 100) {
        weapon.value += weapon.increment * STEP;
        return;
    }
    weapon.value = 0;

    const amount = Math.max(1, Math.round(target.maxHealth * HEAL_SHARE));
    sound_event.add('heal-up', target.room_id, target.x, target.y);
    target.hit(-amount, this, 'companion-heal');
};


Companion.prototype.onDie = function () {
    const owner = this.owner;
    if (!owner) return;

    if (owner.companionEntity === this) owner.companionEntity = null;
    owner.companionDownUntil = Date.now() + companions.DOWN_TIME;
    owner.notice('Спутник без сознания');
};
