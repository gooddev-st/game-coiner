/**
 * Спутник героя (этап 12а–12б): идёт рядом с хозяином, бьёт врагов, лекарь лечит хозяина и себя.
 * Приказы: Рядом, Охраняй (стоит на посту и бьёт в радиусе 250), Не трогай (идёт следом, не атакует).
 * В комнате лежит в room.npcs как обычный Npc фракции human, level = null.
 */
module.exports = Companion;

const Npc = require('./npc');
const companions = require('../companions.js');
const rooms = require('../rooms.js');
const events = require('../events.js');
const effects = require('../effects.js');
const control = require('../lib/control.js');
const Bite = require('../effects/bite.js');
const sound_event = require('../sound_event.js');
const items = require('../items.js');
const balance = require('../balance.js');
const {Claws, Pistol, Curezzler, Chewing} = require('../weapons.js');
require('../constants.js')();

const
    FOLLOW_NEAR = 90, // ближе этого к хозяину не подходим
    FOLLOW_FAST = 300, // дальше этого - ускоряемся
    TELEPORT_FAR = 700, // дальше этого - телепортируемся к хозяину (кроме «Охраняй»)
    ENEMY_RADIUS = 200,
    LEASH = 250,
    HEAL_BELOW = 0.7,
    HEAL_SHARE = 0.06,
    GUARD_RADIUS = 250, // «Охраняй»: бьёт врагов в этом радиусе от поста
    GUARD_RETURN = 12, // px: ближе этого к посту можно стоять
    PUSH_RADIUS = 150, // радиус толчка стража, как у эффекта push
    PUSH_COOLDOWN = 12,
    PUSH_DAMAGE = 50,
    VOLLEY_COOLDOWN = 15,
    VOLLEY_SHOTS = 3,
    VOLLEY_GAP = 0.14, // секунд между выстрелами залпа
    URGENT_BELOW = 0.35,
    URGENT_COOLDOWN = 20,
    URGENT_SHARE = 0.2,
    URGENT_RADIUS = 250,
    BITE_SLOW = 2, // секунд
    BITE_COOLDOWN = 5,
    HOWL_COOLDOWN = 20,
    HOWL_RADIUS = 300, // px: дальше герой воя не слышит
    HOWL_POSE = 1, // секунд волк стоит и воет
    DUNGEON_BOSS_HEALTH = 1.5, // +50% здоровья спутнику в бою с боссом пещеры
    DUNGEON_BOSS_RADIUS = 350, // px: на таком расстоянии финальная группа уже считается боем
    SAY_MIN_GAP = 20, // секунд между репликами
    SAY_PERIOD = 60, // секунд: редкая реплика сама по себе
    SAY_TIME = 3.5; // секунд висит облачко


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

    this.orderMode = companions.normalizeMode(owner.companionMode);
    this.guardPoint = this.orderMode === 'guard' ? {x, y} : null;

    this.weapons = {};
    this.weapons.weapon1 = makeWeapon(cfg.weapon);
    this.currentWeapon = 'weapon1';

    this.skillReadyAt = 0;
    this.skillRecharge = 1;
    this.dungeonBoss = false;
    this.volleyLeft = 0;
    this.volleyNextAt = 0;
    this.biteReadyAt = 0;
    this.howlingUntil = 0;

    this.say = null;
    this.sayAt = -Infinity;
    this.sayUntil = 0;
    this.nextIdleSayAt = SAY_PERIOD;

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
    if (kind === 'bite') return new Chewing(1, 200);
    return new Claws(1, 200);
}


function recharge(companion) {
    return companion && companion.skillRecharge || 1;
}


/**
 * Бонусы вещи, отданной спутнику (амулет или шлем)
 */
Companion.prototype.gear = function () {
    const item = (this.owner && this.owner.items || []).find((it) => it.companionEquipped);
    return item ? items.stats(item) : {};
};


/**
 * Пересчитать характеристики спутника от текущих характеристик хозяина (с вещами) и верности
 */
Companion.prototype.recalc = function (owner) {
    this.owner = owner || this.owner;
    const cfg = companions.get(this.companionKind);
    if (!cfg || !this.owner) return;

    const oldMax = this.maxHealth,
        ratio = oldMax > 0 ? this.health / oldMax : 1,
        bond = companions.bondMultiplier(this.owner.companionBond),
        group = companions.groupMultiplier(this.owner),
        boss = this.dungeonBoss ? DUNGEON_BOSS_HEALTH : 1,
        gear = this.gear(),
        gearHealth = 1 + (gear.health || 0) / 100,
        gearDamage = 1 + (gear.damage || 0) / 100,
        gearRecharge = 1 + (gear.recharge || 0) / 100,
        scale = bond * group;

    this.maxHealth = Math.max(1, Math.round((this.owner.maxHealth || 100) * cfg.health * scale * gearHealth * boss));
    this.health = Math.min(this.maxHealth, Math.max(1, Math.round(this.maxHealth * ratio)));
    this.armor = Math.max(0, Math.round(((this.owner.armor || 0) * bond + (gear.armor || 0)) * group));

    this.normalSpeed = Math.max(90, ((this.owner.normalSpeed || 190) + (gear.speed || 0)) * (cfg.speed || 1));
    this.attackSpeed = this.normalSpeed;
    this.speed = this.normalSpeed;
    this.attackDistance = cfg.distance;
    this.viewDistance = 320;
    this.skillRecharge = (this.owner.skillRecharge || 1) * gearRecharge;

    // Урон: доля от текущего ДПС оружия героя, с поправкой на верность
    const heroWeapon = this.owner.weapons && (this.owner.weapons[this.owner.currentWeapon] || this.owner.weapons.weapon1),
        weapon = this.weapons.weapon1;
    let heroDps = 10;

    if (heroWeapon && heroWeapon.hitPoints > 0 && heroWeapon.increment > 0) {
        heroDps = heroWeapon.hitPoints * (this.owner.damageMultiplier || 1) * heroWeapon.increment / 100;
    }

    weapon.hitPoints = Math.max(1, Math.round(heroDps * cfg.damage * scale * gearDamage * 100 / weapon.increment));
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


/**
 * Сменить приказ: «Охраняй» запоминает точку, где спутник стоит сейчас
 */
Companion.prototype.setMode = function (mode) {
    const next = companions.normalizeMode(mode);
    if (next === this.orderMode) return;

    this.orderMode = next;
    this.guardPoint = next === 'guard' ? {x: this.x, y: this.y} : null;
    this.volleyLeft = 0;
    this.target = null;
    this.path = [];
    if (this.resetPath) this.resetPath();
    this.changed = true;
};


Companion.prototype.enemyTarget = function () {
    const owner = this.owner,
        room = rooms.get(this.room_id);
    if (!owner || owner.die || owner.room_id !== this.room_id || !room) return null;
    if (this.orderMode === 'passive') return null;

    const guarding = this.orderMode === 'guard' && this.guardPoint;

    // Выбранная героем цель в приоритете, если она в пределах поста или поводка
    const selected = owner.selectedTargetNpc ? owner.selectedTargetNpc() : null;
    if (isEnemy(selected, this)) {
        if (guarding) {
            if (distance(selected, this.guardPoint) <= GUARD_RADIUS) return selected;
        }
        else if (distance(selected, owner) <= LEASH) return selected;
    }

    // «Охраняй»: враги в радиусе 250 от поста, не от героя
    if (guarding) {
        let best = null,
            bestDistance = GUARD_RADIUS;

        room.npcs.each((id, npc) => {
            if (!isEnemy(npc, this)) return;
            const d = distance(npc, this.guardPoint);
            if (d < bestDistance) {
                best = npc;
                bestDistance = d;
            }
        });

        return best;
    }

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

    if (owner && !owner.die && owner.room_id === this.room_id &&
        (this.orderMode !== 'guard' || distance(this, this.guardPoint) <= GUARD_RADIUS) &&
        distance(this, owner) <= (this.orderMode === 'guard' ? GUARD_RADIUS : Infinity) &&
        owner.health < owner.maxHealth * HEAL_BELOW) return owner;
    if (this.health < this.maxHealth * HEAL_BELOW &&
        (this.orderMode !== 'guard' || distance(this, this.guardPoint) <= GUARD_RADIUS)) return this;
    return null;
};


/**
 * Идёт ли бой с финальной группой пещеры (боссом)
 */
Companion.prototype.inDungeonBossFight = function () {
    const owner = this.owner,
        room = rooms.get(this.room_id);
    if (!owner || !room || !room.instance || !Array.isArray(room.populations)) return false;

    const finalIds = new Set();
    room.populations.forEach((population, index) => {
        if (population && population.kind === 'final') finalIds.add(index);
    });
    if (!finalIds.size) return false;

    let fighting = false;
    room.npcs.each((id, npc) => {
        if (fighting || npc.die || npc.health <= 0 || !finalIds.has(npc.population_id)) return;
        const engaged = !!(npc.damageByPlayer && npc.damageByPlayer.size) ||
            npc.targetOfAttack === owner || npc.targetOfAttack === this,
            near = Math.hypot(npc.x - owner.x, npc.y - owner.y) <= DUNGEON_BOSS_RADIUS ||
                Math.hypot(npc.x - this.x, npc.y - this.y) <= DUNGEON_BOSS_RADIUS;
        if (engaged || near) fighting = true;
    });
    return fighting;
};


Companion.prototype.update = function () {
    const owner = this.owner;

    if (!owner || owner.die || owner.room_id !== this.room_id) {
        this.die = true;
        return;
    }

    if (this.orderMode !== companions.normalizeMode(owner.companionMode)) this.setMode(owner.companionMode);

    const boss = this.inDungeonBossFight();
    if (boss !== this.dungeonBoss) {
        this.dungeonBoss = boss;
        this.recalc(owner);
    }

    if (this.orderMode !== 'guard' && distance(this, owner) > TELEPORT_FAR) {
        this.teleportNearOwner(owner);
        return;
    }

    // Облачко реплики погасло
    if (this.say && this.sayUntil && this.age >= this.sayUntil) {
        this.say = null;
        this.sayUntil = 0;
        this.changed = true;
    }

    // Раз в минуту спутник может сказать что-то сам
    if (this.age >= this.nextIdleSayAt) {
        this.nextIdleSayAt = this.age + SAY_PERIOD;
        this.maybeSay('idle', 1);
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

    if (this.isHowling()) {
        this.freeze = true;
        return null;
    }

    const guarding = this.orderMode === 'guard' && this.guardPoint;

    if (this.companionKind === 'healer') {
        const heal = this.healTarget();

        if (heal === owner) {
            // На посту лекарь не бегает за героем, лечит только в пределах дистанции
            if (guarding) {
                this.freeze = true;
                return null;
            }
            if (distance(this, owner) > this.attackDistance - 10) {
                this.speed = this.normalSpeed;
                return {x: owner.x, y: owner.y};
            }
            this.freeze = true;
            return null;
        }

        if (heal === this) {
            if (guarding) {
                const gd = distance(this, this.guardPoint);
                if (gd > GUARD_RETURN) {
                    this.speed = gd > FOLLOW_FAST ? this.normalSpeed * 1.5 : this.normalSpeed;
                    return {x: this.guardPoint.x, y: this.guardPoint.y};
                }
                this.freeze = true;
                return null;
            }

            const d = distance(this, owner);
            if (d > FOLLOW_NEAR) {
                this.speed = d > FOLLOW_FAST ? this.normalSpeed * 1.5 : this.normalSpeed;
                return {x: owner.x, y: owner.y};
            }
            this.freeze = true;
            return null;
        }
    }

    if (this.orderMode !== 'passive') {
        const enemy = this.enemyTarget();
        if (enemy) {
            if (distance(this, enemy) > this.attackDistance) {
                this.speed = this.normalSpeed;
                return {x: enemy.x, y: enemy.y};
            }
            this.freeze = true;
            return null;
        }

        if (guarding) {
            const gd = distance(this, this.guardPoint);
            if (gd > GUARD_RETURN) {
                this.speed = gd > FOLLOW_FAST ? this.normalSpeed * 1.5 : this.normalSpeed;
                return {x: this.guardPoint.x, y: this.guardPoint.y};
            }
            this.speed = this.normalSpeed;
            this.freeze = true;
            return null;
        }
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


/**
 * Страж: толчок по ближайшим врагам раз в 12 с
 */
Companion.prototype.guardPush = function () {
    if (this.age < this.skillReadyAt) return;

    const room = rooms.get(this.room_id);
    if (!room) return;

    let found = false;
    room.npcs.each((id, npc) => {
        if (!found && isEnemy(npc, this) && distance(npc, this) <= PUSH_RADIUS) found = true;
    });
    if (!found) return;

    this.skillReadyAt = this.age + PUSH_COOLDOWN / recharge(this);
    const damage = Math.round(PUSH_DAMAGE * ((this.owner && this.owner.damageMultiplier) || 1));

    effects.push('push', {
        from: {room_id: this.room_id, x: this.x, y: this.y},
        author: this,
        damage,
    });
    events.room(this.room_id, 'entity', 'push-effect', {
        room_id: this.room_id,
        x: this.x,
        y: this.y - 1,
    });
    sound_event.add('push-effect', this.room_id, this.x, this.y);
    this.maybeSay('skill', 0.4);
};


/**
 * Волк: вой поднимает урон героя, раз в 20 с в бою
 */
Companion.prototype.howl = function () {
    const owner = this.owner;
    if (this.age < this.skillReadyAt || distance(this, owner) > HOWL_RADIUS) return false;

    this.skillReadyAt = this.age + HOWL_COOLDOWN / recharge(this);
    this.howlingUntil = this.age + HOWL_POSE;
    owner.howlUntil = Date.now() + companions.HOWL_TIME;
    owner.recalcStats();

    sound_event.add('wolf-howl', this.room_id, this.x, this.y);
    return true;
};


Companion.prototype.isHowling = function () {
    return this.age < this.howlingUntil;
};


/**
 * Волк: укус замедляет цель
 */
Companion.prototype.biteSlow = function (target) {
    if (this.age < this.biteReadyAt || !target.effects || 'bite' in target.effects || control.isImmune(target)) return;

    this.biteReadyAt = this.age + BITE_COOLDOWN;
    target.effects.bite = new Bite(BITE_SLOW);
    target.changed = true;
};


Companion.prototype.setState = function () {
    if (this.isHowling()) this.state = 'spellcast';
    else Npc.prototype.setState.call(this);
};


/**
 * Лекарь: срочное лечение героя при здоровье ниже 35%, раз в 20 с
 */
Companion.prototype.tryUrgentHeal = function () {
    const owner = this.owner;

    if (!owner || owner.die || owner.room_id !== this.room_id) return false;
    if (this.companionKind !== 'healer' || this.age < this.skillReadyAt) return false;
    if (owner.health >= owner.maxHealth * URGENT_BELOW) return false;
    if (distance(this, owner) > URGENT_RADIUS) return false;

    this.skillReadyAt = this.age + URGENT_COOLDOWN / recharge(this);
    const amount = Math.max(1, Math.round(owner.maxHealth * URGENT_SHARE));

    sound_event.add('heal-up', owner.room_id, owner.x, owner.y);
    owner.hit(-amount, this, 'companion-heal');
    this.maybeSay('heal', 0.8);
    return true;
};


Companion.prototype.calculateTargetOfAttack = function () {
    const owner = this.owner;
    if (!owner || owner.die || owner.room_id !== this.room_id) return null;

    if (this.companionKind === 'healer') {
        if (this.tryUrgentHeal()) return owner;

        const heal = this.healTarget();

        if (heal === owner && distance(this, owner) <= this.attackDistance) {
            this.bah(owner);
            return owner;
        }
        if (heal === this) {
            if (distance(this, this) <= this.attackDistance) this.bah(this);
            return null;
        }
    }

    if (this.orderMode === 'passive') {
        this.volleyLeft = 0;
        return null;
    }

    if (this.companionKind === 'guard') this.guardPush();

    if (this.companionKind === 'shooter' && this.volleyLeft > 0) {
        const enemy = this.enemyTarget();
        if (!enemy) {
            this.volleyLeft = 0;
            return null;
        }
        if (distance(this, enemy) > this.attackDistance) {
            this.volleyLeft = 0;
            return null;
        }
        if (this.age >= this.volleyNextAt) {
            this.volleyLeft--;
            this.volleyNextAt = this.age + VOLLEY_GAP;
            this.fireShot(enemy);
        }
        return enemy;
    }

    if (this.isHowling()) return null;

    const enemy = this.enemyTarget();
    if (enemy && distance(this, enemy) <= this.attackDistance) {
        if (this.companionKind === 'wolf' && this.howl()) return null;
        this.bah(enemy);
        return enemy;
    }

    return null;
};


Companion.prototype.fireShot = function (target) {
    const weapon = this.weapons[this.currentWeapon];
    if (!weapon || !target) return;

    // Выстрел сразу, не дожидаясь зарядки оружия
    weapon.value = 100;
    weapon.bah(target, this);
};


Companion.prototype.bah = function (target) {
    if (!target) return;

    const weapon = this.weapons[this.currentWeapon];
    if (!weapon) return;

    const heal = this.companionKind === 'healer' && (target === this.owner || target === this);

    if (!heal) {
        if (this.companionKind === 'shooter' && this.age >= this.skillReadyAt && isEnemy(target, this)) {
            this.skillReadyAt = this.age + VOLLEY_COOLDOWN / recharge(this);
            this.volleyLeft = VOLLEY_SHOTS - 1;
            this.volleyNextAt = this.age + VOLLEY_GAP;
            this.fireShot(target);
            this.maybeSay('attack', 0.2);
            return;
        }
        const hits = weapon.value >= 100;
        Npc.prototype.bah.call(this, target);
        if (hits && this.companionKind === 'wolf' && isEnemy(target, this)) this.biteSlow(target);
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


Companion.prototype.inBossFight = function () {
    if (this.inDungeonBossFight()) return true;

    const room = rooms.get(this.room_id);
    if (!room) return false;

    let boss = false;
    room.npcs.each((id, npc) => {
        if (npc.boss && !npc.die && npc.health > 0) boss = true;
    });
    return boss;
};


/**
 * Реплика в облачке: не чаще раза в 20 с и не в бою с боссом
 */
Companion.prototype.maybeSay = function (event, chance) {
    const owner = this.owner;
    if (!owner || owner.die || owner.room_id !== this.room_id || this.die) return false;
    if (event !== 'order' && Math.random() > (chance == null ? 1 : chance)) return false;
    if (this.inBossFight()) return false;
    if (this.age - this.sayAt < SAY_MIN_GAP) return false;

    const lines = companions.speechFor(this.companionKind);
    if (!lines.length) return false;

    this.say = lines[Math.floor(Math.random() * lines.length)];
    this.sayUntil = this.age + SAY_TIME;
    this.sayAt = this.age;
    this.changed = true;
    return true;
};


Companion.prototype.info = function () {
    const info = Npc.prototype.info.call(this);
    info.say = this.say || null;
    return info;
};


Companion.prototype.onDie = function () {
    const owner = this.owner;
    if (!owner) return;

    if (this.kind === 'companion') balance.addCompanionFall(this.companionKind);
    if (owner.companionEntity === this) owner.companionEntity = null;
    owner.companionDownUntil = Date.now() + companions.DOWN_TIME;
    owner.notice('Спутник без сознания');
};
