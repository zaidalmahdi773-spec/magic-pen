// A single automatic fighter. All tuning values come from CONFIG in config.js.
class Fighter {
  constructor({ x, y, color, facing, side = null }) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.hp = CONFIG.fighter.maxHp;
    this.facing = facing;
    this.color = color;
    this.side = side; // 'blue' | 'red' | null
    this.state = 'idle'; // idle | walk | attack | hurt | dead | charge
    this.attackCooldown = 0;
    this.rangedCooldown = CONFIG.combat.rangedInitialDelay;
    this.shotRequest = null;
    this.blockedBarrier = null;
    this.stateTimer = 0;
    this.animTime = 0;
    this.walkPhase = 0;
    this.deadTimer = 0;
    this.pose = {};
    this.equipment = { weapon: null, offhand: null };
    this.equipmentEvents = [];
  }

  get attackProgress() {
    if (this.state !== 'attack') return 0;
    return Math.max(0, Math.min(1, 1 - this.stateTimer / CONFIG.fighter.attackDuration));
  }

  get hurtProgress() {
    if (this.state !== 'hurt') return 0;
    return Math.max(0, Math.min(1, 1 - this.stateTimer / CONFIG.fighter.hurtDuration));
  }

  get chargeProgress() {
    if (this.state !== 'charge') return 0;
    return Math.max(0, Math.min(1, 1 - this.stateTimer / CONFIG.combat.chargeDuration));
  }

  static barrierBetween(xA, xB, env, ignoreOwner = null) {
    if (!env || !Array.isArray(env.barriers)) return false;
    const minX = Math.min(xA, xB);
    const maxX = Math.max(xA, xB);
    return env.barriers.some((barrier) => (
      barrier &&
      (ignoreOwner === null || barrier.owner !== ignoreOwner) &&
      barrier.centerX >= minX && barrier.centerX <= maxX
    ));
  }

  findContactBarrier(opponent, env) {
    if (!opponent || !env || !Array.isArray(env.barriers)) return null;
    const maxGap = CONFIG.world.fighterHalfWidth + CONFIG.combat.barrierContactTolerance;
    let best = null;
    for (const barrier of env.barriers) {
      if (!barrier) continue;
      let gap;
      if (this.facing === 1) {
        if (!(barrier.centerX >= this.x && barrier.centerX <= opponent.x)) continue;
        gap = barrier.left - this.x;
      } else if (this.facing === -1) {
        if (!(barrier.centerX <= this.x && barrier.centerX >= opponent.x)) continue;
        gap = this.x - barrier.right;
      } else {
        continue;
      }
      if (gap <= maxGap && (!best || gap < best.gap)) {
        best = { gap, id: barrier.id, owner: barrier.owner };
      }
    }
    return best ? { id: best.id, owner: best.owner } : null;
  }

  startCharge() {
    this.state = 'charge';
    this.stateTimer = CONFIG.combat.chargeDuration;
    this.vx = 0;
    this.rangedCooldown = CONFIG.combat.rangedCooldown;
  }

  consumeShot() {
    const shot = this.shotRequest;
    this.shotRequest = null;
    return shot;
  }

  update(dt, opponent, env = null) {
    this.updateEquipment(dt);
    this.updateCore(dt, opponent, env);
    const canAttack = this.state === 'idle' || this.state === 'walk';
    this.blockedBarrier = opponent && opponent.state !== 'dead' && canAttack
      ? this.findContactBarrier(opponent, env)
      : null;
  }

  updateCore(dt, opponent, env = null) {
    this.animTime += dt;
    this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    this.rangedCooldown = Math.max(0, this.rangedCooldown - dt);

    if (this.state === 'dead') {
      this.vx = 0;
      this.deadTimer += dt;
      return;
    }

    // Attack, hurt, and charge briefly lock the fighter in place.
    if (this.state === 'attack' || this.state === 'hurt' || this.state === 'charge') {
      this.vx = 0;
      if (this.state === 'charge' && opponent && opponent.state !== 'dead') {
        this.facing = opponent.x - this.x >= 0 ? 1 : -1;
      }
      this.stateTimer = Math.max(0, this.stateTimer - dt);
      if (this.stateTimer === 0) {
        if (this.state === 'charge') {
          this.shotRequest = {
            side: this.side,
            x: this.x + this.facing * CONFIG.combat.fireOffsetX,
            prevX: this.x,
            y: this.y - CONFIG.combat.projectileHeight,
            dir: this.facing,
            damage: CONFIG.combat.rangedDamage,
          };
        }
        this.state = 'idle';
      }
      return;
    }

    const dx = opponent.x - this.x;
    const distance = Math.abs(dx);
    this.facing = dx >= 0 ? 1 : -1;

    if (opponent.state === 'dead') {
      this.vx = 0;
      this.state = 'idle';
      return;
    }

    const combat = CONFIG.combat;
    if (
      combat.rangedEnabled &&
      this.rangedCooldown <= 0 &&
      (this.state === 'idle' || this.state === 'walk') &&
      distance >= combat.rangedMinDistance &&
      distance <= combat.rangedMaxDistance &&
      !Fighter.barrierBetween(this.x, opponent.x, env, CONFIG.combat.ownProjectilesPassOwnBarriers ? this.side : null)
    ) {
      this.startCharge();
      return;
    }

    // A barrier between the fighters lets them walk up to it even inside attack range.
    const barrierBlocks = Fighter.barrierBetween(this.x, opponent.x, env);
    if (distance < this.getAttackRange() && !barrierBlocks) {
      this.vx = 0;
      this.state = 'idle';
      return;
    }

    // Walk toward the opponent without stepping past the stop distance.
    const distanceLeft = barrierBlocks ? Infinity : Math.max(0, distance - CONFIG.fighter.stopDistance);
    const step = Math.min(CONFIG.fighter.speed * dt, distanceLeft);
    let newX = this.x + this.facing * step;

    if (env && Array.isArray(env.barriers)) {
      const halfWidth = CONFIG.world.fighterHalfWidth;
      for (const barrier of env.barriers) {
        if (!barrier) continue;
        if (this.facing === 1 && barrier.centerX > this.x) {
          const limit = barrier.left - halfWidth;
          const stop = this.x <= limit ? limit : this.x;
          newX = Math.min(newX, stop);
        } else if (this.facing === -1 && barrier.centerX < this.x) {
          const limit = barrier.right + halfWidth;
          const stop = this.x >= limit ? limit : this.x;
          newX = Math.max(newX, stop);
        }
      }
    }

    const actualStep = Math.abs(newX - this.x);
    this.x = newX;
    this.vx = actualStep > 0 ? this.facing * CONFIG.fighter.speed : 0;
    this.state = actualStep > 0 ? 'walk' : 'idle';
    if (actualStep > 0) {
      this.walkPhase += (actualStep / CONFIG.stick.strideLength) * 2 * Math.PI;
    }
  }

  tryAttack(opponent, env = null) {
    // A fighter that just walked into range is still in the walk state.
    if (this.state !== 'idle' && this.state !== 'walk') return;
    if (opponent.state === 'dead' || this.attackCooldown > 0) return;
    if (Fighter.barrierBetween(this.x, opponent.x, env)) return;
    if (Math.abs(opponent.x - this.x) >= this.getAttackRange()) return;

    this.facing = opponent.x >= this.x ? 1 : -1;
    this.attack(opponent);
  }

  startSwing() {
    this.vx = 0;
    this.state = 'attack';
    this.stateTimer = CONFIG.fighter.attackDuration;
    this.attackCooldown = CONFIG.fighter.attackCooldown;
  }

  attack(opponent) {
    this.startSwing();
    opponent.takeDamage(this.getAttackDamage(), { source: 'melee' });
    this.useWeapon();
  }

  tryAttackBarrier() {
    if (!CONFIG.combat.attackBarriers) return null;
    if (this.state !== 'idle' && this.state !== 'walk') return null;
    if (this.attackCooldown > 0) return null;
    if (!this.blockedBarrier) return null;
    if (this.blockedBarrier.owner === this.side) return null;
    this.startSwing();
    return this.blockedBarrier.id;
  }

  takeDamage(amount, meta = {}) {
    if (this.state === 'dead') return { absorbed: false, dealt: 0 };

    const shield = this.equipment.offhand;
    if (shield && shield.durability > 0 && shield.effects && shield.effects.absorbHits) {
      shield.durability = Math.max(0, shield.durability - 1);
      shield.hitFlash = CONFIG.world.hitFlashDuration;
      this.equipmentEvents.push({
        type: 'absorb',
        slot: 'offhand',
        itemType: shield.type,
        durability: shield.durability,
        broken: shield.durability === 0,
        source: meta && meta.source ? meta.source : null,
      });
      if (shield.durability === 0) this._endEquipment('offhand', 'broken');
      return { absorbed: true, dealt: 0 };
    }

    const hpBefore = this.hp;
    this.vx = 0;
    this.hp = Math.max(0, this.hp - amount);

    if (this.hp === 0) {
      this.state = 'dead';
      this.stateTimer = 0;
      this.equipment.weapon = null;
      this.equipment.offhand = null;
    } else {
      this.state = 'hurt';
      this.stateTimer = CONFIG.fighter.hurtDuration;
    }
    return { absorbed: false, dealt: hpBefore - this.hp };
  }

  equip(def) {
    if (!def || typeof def !== 'object') return false;
    if (this.state === 'dead') return false;
    const slot = def.slot;
    if (slot !== 'weapon' && slot !== 'offhand') return false;
    const refreshed = Boolean(this.equipment[slot]);
    const durability = Number.isFinite(def.durability) ? def.durability : 0;
    this.equipment[slot] = {
      type: def.type,
      durability,
      maxDurability: durability,
      age: 0,
      lifetime: Number.isFinite(def.lifetime) ? def.lifetime : 0,
      hitFlash: 0,
      effects: def.effects || Object.freeze({}),
    };
    this.equipmentEvents.push({
      type: 'equip',
      slot,
      itemType: def.type,
      durability,
      refreshed,
    });
    return true;
  }

  getAttackRange() {
    const weapon = this.equipment.weapon;
    const bonus = weapon && weapon.durability > 0 && weapon.effects && Number.isFinite(weapon.effects.meleeRangeBonus)
      ? weapon.effects.meleeRangeBonus
      : 0;
    return CONFIG.fighter.attackRange + bonus;
  }

  getAttackDamage() {
    const weapon = this.equipment.weapon;
    const bonus = weapon && weapon.durability > 0 && weapon.effects && Number.isFinite(weapon.effects.meleeDamageBonus)
      ? weapon.effects.meleeDamageBonus
      : 0;
    return CONFIG.fighter.attackDamage + bonus;
  }

  updateEquipment(dt) {
    for (const slot of ['weapon', 'offhand']) {
      const entry = this.equipment[slot];
      if (!entry) continue;
      entry.age += dt;
      entry.hitFlash = Math.max(0, entry.hitFlash - dt);
      if (entry.age >= entry.lifetime) {
        this._endEquipment(slot, 'expired');
      } else if (entry.durability <= 0) {
        this._endEquipment(slot, 'broken');
      }
    }
  }

  _endEquipment(slot, reason) {
    const entry = this.equipment[slot];
    if (!entry) return;
    this.equipment[slot] = null;
    this.equipmentEvents.push({
      type: 'end',
      slot,
      itemType: entry.type,
      reason,
    });
  }

  useWeapon() {
    const weapon = this.equipment.weapon;
    if (!weapon || weapon.durability <= 0) return;
    weapon.durability = Math.max(0, weapon.durability - 1);
    weapon.hitFlash = CONFIG.world.hitFlashDuration;
    this.equipmentEvents.push({
      type: 'use',
      slot: 'weapon',
      itemType: weapon.type,
      durability: weapon.durability,
      broken: weapon.durability === 0,
    });
    if (weapon.durability === 0) this._endEquipment('weapon', 'broken');
  }

  drainEquipmentEvents() {
    const events = this.equipmentEvents;
    this.equipmentEvents = [];
    return events;
  }

  getEquipmentInfo() {
    const info = (entry) => {
      if (!entry) return null;
      return {
        type: entry.type,
        durability: entry.durability,
        maxDurability: entry.maxDurability,
        remaining: Math.max(0, entry.lifetime - entry.age),
      };
    };
    return { weapon: info(this.equipment.weapon), offhand: info(this.equipment.offhand) };
  }
}
