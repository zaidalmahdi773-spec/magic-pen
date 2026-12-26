// Rule-based opponent controller. Reads only the simulation view.
class AiController extends PlayerController {
  constructor(side, { difficulty = CONFIG.ai.difficulty, seed = CONFIG.sim.seed, params = null } = {}) {
    super(side);
    const levels = CONFIG.ai.levels;
    const known = typeof difficulty === 'string' && Object.prototype.hasOwnProperty.call(levels, difficulty);
    this.difficulty = known ? difficulty : 'normal';
    this.params = Object.assign({}, levels[this.difficulty], params && typeof params === 'object' ? params : {});
    const seedBase = typeof seed === 'number' && Number.isFinite(seed) ? seed : CONFIG.sim.seed;
    this.rng = new Rng(seedBase * 2654435761 + (side === 'blue' ? 1 : 2));
    this.commands = [];
    this._resetState();
  }

  _resetState() {
    this.now = 0;
    this.lastTick = -1;
    this.lastCommandTime = -Infinity;
    this.lastMeleeDecision = -Infinity;
    this.chargeThreat = null;
    this.projectileThreats = new Map();
    this.openingDone = false;
    const windowRange = CONFIG.ai.openingWindow;
    this.openingAt = this.rng.range(windowRange[0], windowRange[1]);
  }

  _cooldownReady(cooldowns, type) {
    return !cooldowns || cooldowns[type] === undefined || cooldowns[type] <= 0;
  }

  _projectileSpeed(view) {
    const cfg = view.config;
    return cfg && Number.isFinite(cfg.projectileSpeed) && cfg.projectileSpeed > 0
      ? cfg.projectileSpeed
      : CONFIG.combat.projectileSpeed;
  }

  _projectileRadius(view) {
    const cfg = view.config;
    return cfg && Number.isFinite(cfg.projectileRadius) ? cfg.projectileRadius : CONFIG.combat.projectileRadius;
  }

  _barrierBetween(view, self, enemy) {
    const items = Array.isArray(view.items) ? view.items : [];
    const minX = Math.min(self.x, enemy.x);
    const maxX = Math.max(self.x, enemy.x);
    for (const item of items) {
      if (!item || item.kind !== 'barrier') continue;
      if (item.state !== 'falling' && item.state !== 'resting') continue;
      if (item.x >= minX && item.x <= maxX) return true;
    }
    return false;
  }

  _scheduleThreat() {
    const p = this.params;
    const jitter = p.jitter * this.rng.range(-1, 1);
    return {
      due: this.now + Math.max(0, p.reaction + jitter),
      cancelled: this.rng.chance(p.mistakeChance),
      done: false,
    };
  }

  _emit(item, x, y) {
    this.commands.push({ type: 'place', side: this.side, item, x, y });
    this.lastCommandTime = this.now;
  }

  _updateThreats(view, self, enemy) {
    // Charge threat: tracked from first sight until the charge ends.
    if (enemy.state === 'charge') {
      if (!this.chargeThreat) {
        this.chargeThreat = this._scheduleThreat();
        this.chargeThreat.startTime = this.now;
      }
    } else {
      this.chargeThreat = null;
    }

    // Projectile threats: keyed by projectile id.
    const active = new Set();
    const list = Array.isArray(view.projectiles) ? view.projectiles : [];
    const minEta = CONFIG.ai.minEta;
    const speed = this._projectileSpeed(view);
    for (const projectile of list) {
      if (!projectile || projectile.side === this.side || projectile.state !== 'flying') continue;
      if ((self.x - projectile.x) * projectile.dir <= 0) continue;
      const eta = Math.abs(self.x - projectile.x) / speed;
      if (eta < minEta) continue;
      const key = projectile.id;
      active.add(key);
      if (!this.projectileThreats.has(key)) {
        const threat = this._scheduleThreat();
        threat.projectile = { id: projectile.id, x: projectile.x, dir: projectile.dir };
        this.projectileThreats.set(key, threat);
      } else {
        const threat = this.projectileThreats.get(key);
        threat.projectile = { id: projectile.id, x: projectile.x, dir: projectile.dir };
        threat.eta = eta;
      }
    }
    for (const key of Array.from(this.projectileThreats.keys())) {
      if (!active.has(key)) this.projectileThreats.delete(key);
    }
  }

  _defenseCommand(view, self, enemy, threat) {
    const params = this.params;
    const ink = view.ink && Number.isFinite(view.ink.value) ? view.ink.value : 0;
    const cooldowns = view.cooldowns || {};
    const equipment = self.equipment || {};
    const offhand = equipment.offhand;
    const shieldActive = Boolean(offhand && offhand.durability >= 2);
    const between = this._barrierBetween(view, self, enemy);
    const emergency = threat.kind === 'charge'
      ? threat.chargeElapsed >= CONFIG.combat.chargeDuration - CONFIG.ai.emergencyChargeWindow
      : threat.eta < CONFIG.ai.emergencyEta;
    const reserve = emergency ? 0 : params.reserve;

    let wallOk = this._cooldownReady(cooldowns, 'wall') &&
      ink - ITEM_DEFS.wall.cost >= reserve && !between;
    const shieldOk = this._cooldownReady(cooldowns, 'shield') &&
      ink - ITEM_DEFS.shield.cost >= reserve && !shieldActive;

    const facing = enemy.x >= self.x ? 1 : -1;
    let wallX = 0;
    if (wallOk) {
      wallX = self.x + facing * this.rng.range(params.wallOffsetMin, params.wallOffsetMax);
      if (threat.kind === 'projectile' && threat.projectile) {
        const clearance = this._projectileRadius(view) + CONFIG.ai.wallClearance;
        if ((wallX - threat.projectile.x) * threat.projectile.dir < clearance) wallOk = false;
      }
    }
    if (!wallOk && !shieldOk) return null;

    let item;
    if (wallOk && shieldOk) item = this.rng.chance(params.shieldWeight) ? 'shield' : 'wall';
    else item = wallOk ? 'wall' : 'shield';
    const x = item === 'wall' ? wallX : self.x;
    return { item, x, y: CONFIG.groundY - CONFIG.ai.wallYOffset };
  }

  _actOnDefense(view, self, enemy) {
    const charge = this.chargeThreat;
    if (charge && !charge.done && !charge.cancelled && enemy.state === 'charge' && this.now >= charge.due) {
      charge.done = true;
      const cmd = this._defenseCommand(view, self, enemy, {
        kind: 'charge',
        chargeElapsed: this.now - charge.startTime,
      });
      if (cmd) {
        this._emit(cmd.item, cmd.x, cmd.y);
        return true;
      }
    }

    for (const [key, threat] of this.projectileThreats) {
      if (threat.done || threat.cancelled || this.now < threat.due) continue;
      threat.done = true;
      const live = (Array.isArray(view.projectiles) ? view.projectiles : [])
        .find((p) => p && p.id === key && p.state === 'flying' && p.side !== this.side);
      if (!live) continue;
      if ((self.x - live.x) * live.dir <= 0) continue;
      threat.eta = Math.abs(self.x - live.x) / this._projectileSpeed(view);
      threat.projectile = { id: live.id, x: live.x, dir: live.dir };
      const cmd = this._defenseCommand(view, self, enemy, {
        kind: 'projectile',
        eta: threat.eta,
        projectile: threat.projectile,
      });
      if (cmd) {
        this._emit(cmd.item, cmd.x, cmd.y);
        return true;
      }
    }
    return false;
  }

  _actOnMelee(view, self, enemy) {
    const params = this.params;
    if (self.state === 'dead' || enemy.state === 'dead') return false;
    if (Math.abs(enemy.x - self.x) >= params.meleeAlertDistance) return false;
    if (this._barrierBetween(view, self, enemy)) return false;
    if (this.now - this.lastMeleeDecision < CONFIG.ai.meleeDecisionCooldown) return false;
    this.lastMeleeDecision = this.now;

    const ink = view.ink && Number.isFinite(view.ink.value) ? view.ink.value : 0;
    const cooldowns = view.cooldowns || {};
    const equipment = self.equipment || {};
    const enemyEquipment = enemy.equipment || {};
    const hasSword = Boolean(equipment.weapon && equipment.weapon.durability > 0);
    const enemySword = Boolean(enemyEquipment.weapon && enemyEquipment.weapon.durability > 0);
    const offhand = equipment.offhand;
    const shieldActive = Boolean(offhand && offhand.durability >= 2);
    const y = CONFIG.groundY - CONFIG.ai.wallYOffset;

    if (!hasSword && this._cooldownReady(cooldowns, 'sword') &&
      ink - ITEM_DEFS.sword.cost >= params.reserve && this.rng.chance(params.swordChance)) {
      this._emit('sword', self.x, y);
      return true;
    }
    if (enemySword && !shieldActive && this._cooldownReady(cooldowns, 'shield') &&
      ink - ITEM_DEFS.shield.cost >= params.reserve) {
      this._emit('shield', self.x, y);
      return true;
    }
    return false;
  }

  _actOnOpening(view, self) {
    if (this.openingDone || this.now < this.openingAt) return false;
    this.openingDone = true;
    const ink = view.ink && Number.isFinite(view.ink.value) ? view.ink.value : 0;
    if (!this._cooldownReady(view.cooldowns, 'sword')) return false;
    if (ink - ITEM_DEFS.sword.cost < this.params.reserve) return false;
    if (!this.rng.chance(this.params.openingEquipChance)) return false;
    this._emit('sword', self.x, CONFIG.groundY - CONFIG.ai.wallYOffset);
    return true;
  }

  update(dt, view) {
    if (!view || typeof view !== 'object') return;
    if (typeof view.time !== 'number' || !Number.isFinite(view.time)) return;
    const tick = typeof view.tick === 'number' ? view.tick : 0;
    if (tick < this.lastTick || view.time < this.now) this._resetState();
    this.now = view.time;
    this.lastTick = tick;
    if (view.phase !== 'running') return;
    const self = view.self;
    const enemy = view.enemy;
    if (!self || !enemy) return;
    if (this.now - this.lastCommandTime < CONFIG.ai.globalCooldown) return;

    this._updateThreats(view, self, enemy);
    if (this._actOnDefense(view, self, enemy)) return;
    if (this._actOnMelee(view, self, enemy)) return;
    this._actOnOpening(view, self);
  }

  drainCommands() {
    const drained = this.commands;
    this.commands = [];
    return drained;
  }
}
