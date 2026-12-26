// World items: placement, falling, lifetime, despawning, and world rendering.
const PICKUP_SPAWN_MIN_Y = 40; // Pickups spawn at or below this height.

function hasOwn(object, key) {
  return Object.prototype.hasOwnProperty.call(object, key);
}

function clampValue(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

class WorldItem {
  constructor(id, def, owner, x, y, state) {
    this.id = id;
    this.type = def.type;
    this.owner = owner;
    this.kind = def.kind;
    this.x = x;
    this.y = y;
    this.vy = 0;
    this.width = def.width;
    this.height = def.height;
    this.durability = def.durability;
    this.maxDurability = def.durability;
    this.hitFlash = 0;
    this.age = 0;
    this.lifetime = def.lifetime;
    this.state = state;
    this.spawnProgress = 0;
    this.despawnTimer = 0;
  }

  getBounds() {
    const left = this.x - this.width / 2;
    const bottom = this.y;
    return {
      left,
      right: this.x + this.width / 2,
      top: bottom - this.height,
      bottom,
      centerX: this.x,
      centerY: bottom - this.height / 2,
    };
  }

  isActive() {
    return this.state === 'falling' || this.state === 'resting';
  }

  remainingLife() {
    return Math.max(0, this.lifetime - this.age);
  }

  despawn() {
    if (!this.isActive()) return;
    this.state = 'despawning';
    this.despawnTimer = 0;
  }

  hit() {
    if (!this.isActive()) return false;
    this.durability = Math.max(0, this.durability - 1);
    this.hitFlash = CONFIG.world.hitFlashDuration;
    if (this.durability === 0) this.despawn();
    return true;
  }

  update(dt) {
    const worldConfig = CONFIG.world;
    this.age += dt;
    this.hitFlash = Math.max(0, this.hitFlash - dt);
    if (worldConfig.spawnDuration > 0) {
      this.spawnProgress = Math.min(1, this.spawnProgress + dt / worldConfig.spawnDuration);
    } else {
      this.spawnProgress = 1;
    }

    if (this.state === 'falling') {
      this.vy += worldConfig.gravity * dt;
      this.y += this.vy * dt;
      if (this.y >= CONFIG.groundY) {
        this.y = CONFIG.groundY;
        this.vy = 0;
        this.state = 'resting';
      }
    }

    if (this.isActive() && this.age >= this.lifetime) {
      this.despawn();
    }

    if (this.state === 'despawning') {
      this.despawnTimer += dt;
      if (this.despawnTimer >= worldConfig.despawnFadeDuration) {
        this.state = 'dead';
      }
    }
  }

  getAlpha() {
    const worldConfig = CONFIG.world;
    if (this.state === 'dead') return 0;
    if (this.state === 'despawning') {
      return clampValue(1 - this.despawnTimer / worldConfig.despawnFadeDuration, 0, 1);
    }
    if (this.isActive() && this.remainingLife() < worldConfig.fadeWarnTime) {
      return 0.5 + 0.5 * Math.abs(Math.sin(this.age * 12));
    }
    return 1;
  }

  getScale() {
    const p = clampValue(this.spawnProgress, 0, 1);
    return 1 - (1 - p) * (1 - p);
  }
}

class ItemWorld {
  constructor() {
    this.items = [];
    this.cooldowns = {};
    this.nextId = 1;
  }

  update(dt) {
    for (const item of this.items) item.update(dt);

    for (const owner of Object.keys(this.cooldowns)) {
      const ownerCooldowns = this.cooldowns[owner];
      for (const type of Object.keys(ownerCooldowns)) {
        ownerCooldowns[type] = Math.max(0, ownerCooldowns[type] - dt);
      }
    }

    for (let i = this.items.length - 1; i >= 0; i--) {
      if (this.items[i].state === 'dead') this.items.splice(i, 1);
    }
  }

  render(ctx) {
    for (const item of this.items) {
      const alpha = item.getAlpha();
      drawItemArt(ctx, item, item.getScale(), alpha);
      drawItemDurability(ctx, item, alpha);
    }
  }

  renderChips(ctx, ink, owner) {
    const chips = CONFIG.world.chips;
    const types = Object.keys(ITEM_DEFS);
    for (let i = 0; i < types.length; i++) {
      const type = types[i];
      const def = ITEM_DEFS[type];
      const chipX = chips.x + i * (chips.width + chips.gap);
      const remaining = this.cooldownRemaining(owner, type);
      const affordable = ink && typeof ink.canSpend === 'function' ? ink.canSpend(def.cost) : false;
      const dim = !affordable || remaining > 0;
      const chipAlpha = dim ? chips.dimAlpha : 1;

      ctx.save();
      ctx.globalAlpha = chipAlpha;
      ctx.fillStyle = chips.background;
      ctx.fillRect(chipX, chips.y, chips.width, chips.height);
      ctx.strokeStyle = chips.border;
      ctx.lineWidth = 1;
      ctx.strokeRect(chipX + 0.5, chips.y + 0.5, chips.width - 1, chips.height - 1);
      drawItemIcon(ctx, type, chipX + 6, chips.y + (chips.height - 24) / 2, 24);
      ctx.fillStyle = chips.textColor;
      ctx.font = chips.font;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(def.displayName, chipX + 36, chips.y + 13);
      ctx.font = chips.costFont;
      ctx.textAlign = 'right';
      ctx.fillText(`${def.cost}`, chipX + chips.width - 6, chips.y + 26);
      ctx.restore();

      if (remaining > 0) {
        const ratio = clampValue(remaining / def.cooldown, 0, 1);
        ctx.save();
        ctx.globalAlpha = 1;
        ctx.fillStyle = chips.cooldownColor;
        ctx.fillRect(chipX, chips.y, chips.width, chips.height * ratio);
        ctx.restore();
      }
    }
  }

  getActive(type = null, owner = null) {
    return this.items.filter((item) => (
      item.isActive() &&
      (type === null || item.type === type) &&
      (owner === null || item.owner === owner)
    ));
  }

  hitItem(itemOrId) {
    let item = null;
    if (itemOrId && typeof itemOrId === 'object') {
      item = this.items.indexOf(itemOrId) !== -1 ? itemOrId : null;
    } else if (typeof itemOrId === 'number') {
      item = this.items.find((candidate) => candidate.id === itemOrId) || null;
    }
    if (!item) return { hit: false, broken: false };
    const hit = item.hit();
    return { hit, broken: hit && item.durability === 0 };
  }

  getBarrierBounds() {
    const bounds = [];
    for (const item of this.items) {
      if (item.kind === 'barrier' && item.isActive()) {
        bounds.push({
          ...item.getBounds(),
          id: item.id,
          owner: item.owner,
          durability: item.durability,
        });
      }
    }
    return bounds;
  }

  cooldownRemaining(owner, type) {
    const ownerCooldowns = this.cooldowns[owner];
    if (!ownerCooldowns || !hasOwn(ownerCooldowns, type)) return 0;
    const value = ownerCooldowns[type];
    return Number.isFinite(value) ? Math.max(0, value) : 0;
  }

  clear() {
    this.items.length = 0;
    this.cooldowns = {};
  }

  tryPlace(request) {
    const fail = (reason, def = null) => ({ ok: false, reason, item: null, def, equipped: false });
    try {
      if (!request || typeof request !== 'object') return fail('invalid');
      const { label, gesture, owner, ink, fighters } = request;
      const bounds = gesture && typeof gesture === 'object' ? gesture.bounds : null;
      const validBounds = bounds && typeof bounds === 'object' &&
        typeof bounds.centerX === 'number' && Number.isFinite(bounds.centerX) &&
        typeof bounds.centerY === 'number' && Number.isFinite(bounds.centerY);
      const validInk = ink && typeof ink === 'object' &&
        typeof ink.canSpend === 'function' && typeof ink.spend === 'function';
      const validOwner = typeof owner === 'string' && owner.length > 0;
      if (!validBounds || !validInk || !validOwner) return fail('invalid');

      const def = typeof label === 'string' && hasOwn(ITEM_DEFS, label) ? ITEM_DEFS[label] : null;
      if (!def) return fail('unknown_item');

      if (this.cooldownRemaining(owner, def.type) > 0) return fail('cooldown', def);

      if (!ink.canSpend(def.cost)) return fail('no_ink', def);

      if (def.kind === 'equipment') {
        const fighterList = Array.isArray(fighters) ? fighters : [];
        const fighter = fighterList.find((candidate) => (
          candidate && candidate.side === owner && candidate.state !== 'dead'
        ));
        if (!fighter) return fail('no_target', def);
        fighter.equip(def);
        ink.spend(def.cost);
        if (!this.cooldowns[owner]) this.cooldowns[owner] = {};
        this.cooldowns[owner][def.type] = def.cooldown;
        return { ok: true, reason: null, item: null, def, equipped: true };
      }

      const maxX = CONFIG.canvas.width - CONFIG.world.spawnMarginX;
      const x = clampValue(bounds.centerX, CONFIG.world.spawnMarginX, maxX);
      let y;
      if (def.kind === 'barrier') {
        y = CONFIG.groundY;
      } else {
        y = clampValue(bounds.centerY, PICKUP_SPAWN_MIN_Y, CONFIG.groundY);
      }

      if (def.kind === 'barrier') {
        const fighterList = Array.isArray(fighters) ? fighters : [];
        const blockDistance = def.width / 2 + CONFIG.world.fighterHalfWidth + CONFIG.world.blockedPadding;
        for (const fighter of fighterList) {
          if (!fighter || fighter.state === 'dead') continue;
          if (Math.abs(fighter.x - x) < blockDistance) return fail('blocked', def);
        }
      }

      const sameTypeActive = this.getActive(def.type, owner);
      if (sameTypeActive.length >= def.maxActive) {
        let oldest = sameTypeActive[0];
        for (const item of sameTypeActive) {
          if (item.id < oldest.id) oldest = item;
        }
        if (oldest) oldest.despawn();
      }

      if (this.items.length >= CONFIG.world.maxItemsTotal) {
        const activeItems = this.getActive();
        let oldestActive = null;
        for (const item of activeItems) {
          if (!oldestActive || item.id < oldestActive.id) oldestActive = item;
        }
        if (oldestActive) oldestActive.despawn();
      }

      ink.spend(def.cost);
      if (!this.cooldowns[owner]) this.cooldowns[owner] = {};
      this.cooldowns[owner][def.type] = def.cooldown;

      const state = def.kind === 'barrier' ? 'resting' : 'falling';
      const item = new WorldItem(this.nextId++, def, owner, x, y, state);
      this.items.push(item);
      return { ok: true, reason: null, item, def, equipped: false };
    } catch (error) {
      return fail('invalid');
    }
  }
}
