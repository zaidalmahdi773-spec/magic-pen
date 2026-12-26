// Pure simulation: fighters, items, projectiles, ink, commands, and events (no DOM/rendering).
class Simulation {
  constructor({ seed = CONFIG.sim.seed, firstStriker = 'blue' } = {}) {
    this.seed = seed;
    this.firstStriker = firstStriker === 'red' ? 'red' : 'blue';
    this.rng = new Rng(seed);
    this.world = new ItemWorld();
    this.projectiles = new ProjectileSystem();
    this.inks = { blue: new Ink(), red: new Ink() };
    this.fighters = { blue: null, red: null };
    this.phase = 'running';
    this.winner = null;
    this.roundNumber = 0;
    this.time = 0;
    this.tick = 0;
    this.lastEvents = [];
    this._pendingEvents = [];
    this.startRound(this.firstStriker);
  }

  _createFighter(side) {
    return new Fighter({
      x: CONFIG.fighter.startX[side],
      y: CONFIG.groundY,
      color: CONFIG.colors[side],
      facing: side === 'blue' ? 1 : -1,
      side,
    });
  }

  startRound(firstStriker = this.firstStriker) {
    this.firstStriker = firstStriker === 'red' ? 'red' : 'blue';
    this.fighters = {
      blue: this._createFighter('blue'),
      red: this._createFighter('red'),
    };
    this.world.clear();
    this.projectiles.clear();
    this.inks.blue.reset();
    this.inks.red.reset();
    this.phase = 'running';
    this.winner = null;
    this.time = 0;
    this.tick = 0;
    this.roundNumber += 1;
    this.lastEvents = [];
    this._pendingEvents = [{
      type: 'round_start',
      roundNumber: this.roundNumber,
      firstStriker: this.firstStriker,
    }];
  }

  _reject(events, reason, cmd) {
    events.push({
      type: 'command_rejected',
      reason,
      side: cmd && typeof cmd === 'object' && (cmd.side === 'blue' || cmd.side === 'red') ? cmd.side : null,
      commandType: cmd && typeof cmd === 'object' && typeof cmd.type === 'string' ? cmd.type : null,
    });
  }

  applyCommand(cmd, events) {
    if (!cmd || typeof cmd !== 'object' || Array.isArray(cmd)) {
      this._reject(events, 'invalid_command', cmd);
      return;
    }
    if (cmd.type !== 'place') {
      this._reject(events, 'unknown_command', cmd);
      return;
    }
    if (cmd.side !== 'blue' && cmd.side !== 'red') {
      this._reject(events, 'invalid_command', cmd);
      return;
    }
    if (
      typeof cmd.x !== 'number' || !Number.isFinite(cmd.x) ||
      typeof cmd.y !== 'number' || !Number.isFinite(cmd.y) ||
      typeof cmd.item !== 'string' || cmd.item.length === 0
    ) {
      this._reject(events, 'invalid_command', cmd);
      return;
    }

    const side = cmd.side;
    const placement = this.world.tryPlace({
      label: cmd.item,
      gesture: { bounds: { centerX: cmd.x, centerY: cmd.y } },
      owner: side,
      ink: this.inks[side],
      fighters: [this.fighters.blue, this.fighters.red],
    });
    events.push({
      type: 'place_result',
      side,
      label: cmd.item,
      ok: Boolean(placement && placement.ok),
      reason: placement ? placement.reason : 'invalid',
      itemId: placement && placement.item ? placement.item.id : null,
      equipped: Boolean(placement && placement.equipped),
      displayName: placement && placement.def ? placement.def.displayName : null,
      x: cmd.x,
      y: cmd.y,
      meta: cmd.meta === undefined ? null : cmd.meta,
    });
    if (placement && placement.ok && placement.equipped) {
      const fighter = this.fighters[side];
      for (const equipmentEvent of fighter.drainEquipmentEvents()) {
        events.push(this._equipmentEvent(side, equipmentEvent));
      }
    }
  }

  _equipmentEvent(side, event) {
    const base = { side, slot: event.slot, itemType: event.itemType };
    if (event.type === 'equip') {
      return { type: 'equipment_equip', ...base, durability: event.durability, refreshed: event.refreshed };
    }
    if (event.type === 'absorb') {
      return { type: 'equipment_absorb', ...base, durability: event.durability, broken: event.broken, source: event.source };
    }
    if (event.type === 'use') {
      return { type: 'equipment_use', ...base, durability: event.durability, broken: event.broken };
    }
    return { type: 'equipment_end', ...base, reason: event.reason };
  }

  step(dt, commands = []) {
    const stepDt = typeof dt === 'number' && Number.isFinite(dt) ? dt : 0;
    const commandList = Array.isArray(commands) ? commands : [];
    const events = [];
    if (this._pendingEvents.length > 0) {
      for (const event of this._pendingEvents) events.push(event);
      this._pendingEvents = [];
    }

    if (this.phase === 'running') {
      for (const cmd of commandList) this.applyCommand(cmd, events);
    } else {
      for (const cmd of commandList) this._reject(events, 'round_over', cmd);
    }

    const env = { barriers: this.world.getBarrierBounds() };
    const before = {
      blue: { hp: this.fighters.blue.hp, state: this.fighters.blue.state },
      red: { hp: this.fighters.red.hp, state: this.fighters.red.state },
    };

    // Phase 1 runs after the round too, so idle breathing and death fall continue.
    this.fighters.blue.update(stepDt, this.fighters.red, env);
    this.fighters.red.update(stepDt, this.fighters.blue, env);
    if (this.phase !== 'running') {
      this.lastEvents = events;
      return events;
    }

    this.inks.blue.update(stepDt);
    this.inks.red.update(stepDt);
    this.world.update(stepDt);

    for (const side of ['blue', 'red']) {
      const shot = this.fighters[side].consumeShot();
      if (shot) {
        const projectile = this.projectiles.spawn(shot);
        events.push({
          type: 'shot_fired',
          side,
          projectileId: projectile ? projectile.id : null,
          x: shot.x,
          y: shot.y,
          dir: shot.dir,
          damage: shot.damage,
        });
      }
    }

    const impacts = this.projectiles.update(stepDt, {
      fighters: [this.fighters.blue, this.fighters.red],
      world: this.world,
    });
    if (Array.isArray(impacts)) {
      for (const impact of impacts) {
        events.push({
          type: 'projectile_hit',
          projectileId: impact.projectileId,
          side: impact.side,
          target: impact.target,
          targetId: impact.targetId,
          x: impact.x,
          damage: impact.damage,
          broken: impact.broken,
          absorbed: Boolean(impact.absorbed),
        });
        if (impact.target === 'barrier') {
          events.push({
            type: 'item_hit',
            source: 'projectile',
            itemId: impact.targetId,
            side: impact.side,
            hit: true,
            broken: Boolean(impact.broken),
          });
        }
      }
    }

    // Phase 2 resolves attacks in alternating priority order.
    const first = this.firstStriker === 'blue' ? this.fighters.blue : this.fighters.red;
    const second = first === this.fighters.blue ? this.fighters.red : this.fighters.blue;
    first.tryAttack(second, env);
    second.tryAttack(first, env);

    for (const fighter of [first, second]) {
      const id = fighter.tryAttackBarrier();
      if (id !== null) {
        const result = this.world.hitItem(id);
        events.push({
          type: 'item_hit',
          source: 'melee',
          itemId: id,
          side: fighter.side,
          hit: Boolean(result && result.hit),
          broken: Boolean(result && result.broken),
        });
      }
    }

    for (const side of ['blue', 'red']) {
      const fighter = this.fighters[side];
      if (before[side].state !== 'charge' && fighter.state === 'charge') {
        events.push({ type: 'charge_start', side, x: fighter.x, y: fighter.y });
      }
    }
    for (const side of ['blue', 'red']) {
      const fighter = this.fighters[side];
      if (fighter.hp < before[side].hp) {
        events.push({
          type: 'fighter_hurt',
          side,
          hp: fighter.hp,
          amount: before[side].hp - fighter.hp,
          x: fighter.x,
          y: fighter.y,
        });
      }
    }
    for (const side of ['blue', 'red']) {
      const fighter = this.fighters[side];
      if (before[side].state !== 'dead' && fighter.state === 'dead') {
        events.push({ type: 'fighter_died', side, x: fighter.x, y: fighter.y });
      }
    }
    for (const side of ['blue', 'red']) {
      for (const equipmentEvent of this.fighters[side].drainEquipmentEvents()) {
        events.push(this._equipmentEvent(side, equipmentEvent));
      }
    }

    const blueDead = this.fighters.blue.state === 'dead';
    const redDead = this.fighters.red.state === 'dead';
    if (blueDead || redDead) {
      let winner = null;
      let reason = null;
      if (blueDead && redDead) {
        winner = this.firstStriker;
        reason = 'double_ko';
      } else if (redDead) {
        winner = 'blue';
        reason = 'ko';
      } else {
        winner = 'red';
        reason = 'ko';
      }
      this.phase = 'ended';
      this.winner = winner;
      events.push({ type: 'round_end', winner, reason });
    }

    this.time += stepDt;
    this.tick += 1;
    this.lastEvents = events;
    return events;
  }

  _fighterView(fighter) {
    return {
      x: fighter.x,
      hp: fighter.hp,
      state: fighter.state,
      facing: fighter.facing,
      rangedCooldown: fighter.rangedCooldown,
      attackCooldown: fighter.attackCooldown,
      equipment: fighter.getEquipmentInfo(),
    };
  }

  getView(side) {
    const mySide = side === 'red' ? 'red' : 'blue';
    const otherSide = mySide === 'blue' ? 'red' : 'blue';
    const cooldowns = {};
    for (const type of Object.keys(ITEM_DEFS)) {
      cooldowns[type] = this.world.cooldownRemaining(mySide, type);
    }
    const itemDefs = {};
    for (const type of Object.keys(ITEM_DEFS)) {
      const def = ITEM_DEFS[type];
      itemDefs[type] = {
        cost: def.cost,
        cooldown: def.cooldown,
        kind: def.kind,
        slot: def.slot === undefined ? null : def.slot,
        width: def.width,
        height: def.height,
        durability: def.durability,
      };
    }
    return {
      side: mySide,
      time: this.time,
      tick: this.tick,
      phase: this.phase,
      winner: this.winner,
      self: this._fighterView(this.fighters[mySide]),
      enemy: this._fighterView(this.fighters[otherSide]),
      items: this.world.items.map((item) => ({
        id: item.id,
        type: item.type,
        owner: item.owner,
        kind: item.kind,
        x: item.x,
        y: item.y,
        width: item.width,
        height: item.height,
        durability: item.durability,
        state: item.state,
      })),
      projectiles: this.projectiles.projectiles.map((projectile) => ({
        id: projectile.id,
        side: projectile.side,
        x: projectile.x,
        y: projectile.y,
        dir: projectile.dir,
        state: projectile.state,
      })),
      ink: { value: this.inks[mySide].value, max: this.inks[mySide].max },
      cooldowns,
      itemDefs,
      config: {
        projectileSpeed: CONFIG.combat.projectileSpeed,
        projectileRadius: CONFIG.combat.projectileRadius,
      },
    };
  }

  _fighterSnapshot(fighter) {
    return {
      side: fighter.side,
      x: fighter.x,
      y: fighter.y,
      vx: fighter.vx,
      hp: fighter.hp,
      state: fighter.state,
      facing: fighter.facing,
      attackCooldown: fighter.attackCooldown,
      rangedCooldown: fighter.rangedCooldown,
      stateTimer: fighter.stateTimer,
      animTime: fighter.animTime,
      walkPhase: fighter.walkPhase,
      deadTimer: fighter.deadTimer,
      equipment: fighter.getEquipmentInfo(),
    };
  }

  snapshot() {
    const cooldowns = {};
    for (const owner of Object.keys(this.world.cooldowns)) {
      cooldowns[owner] = {};
      for (const type of Object.keys(this.world.cooldowns[owner])) {
        cooldowns[owner][type] = this.world.cooldowns[owner][type];
      }
    }
    return {
      phase: this.phase,
      winner: this.winner,
      firstStriker: this.firstStriker,
      roundNumber: this.roundNumber,
      time: this.time,
      tick: this.tick,
      rngState: this.rng.getState(),
      fighters: {
        blue: this._fighterSnapshot(this.fighters.blue),
        red: this._fighterSnapshot(this.fighters.red),
      },
      items: this.world.items.map((item) => ({
        id: item.id,
        type: item.type,
        owner: item.owner,
        kind: item.kind,
        x: item.x,
        y: item.y,
        width: item.width,
        height: item.height,
        durability: item.durability,
        maxDurability: item.maxDurability,
        state: item.state,
        age: item.age,
        lifetime: item.lifetime,
        vy: item.vy,
        spawnProgress: item.spawnProgress,
        despawnTimer: item.despawnTimer,
      })),
      projectiles: this.projectiles.projectiles.map((projectile) => ({
        id: projectile.id,
        side: projectile.side,
        x: projectile.x,
        prevX: projectile.prevX,
        y: projectile.y,
        dir: projectile.dir,
        damage: projectile.damage,
        state: projectile.state,
        age: projectile.age,
        impactAge: projectile.impactAge,
        impactTarget: projectile.impactTarget,
        impactX: projectile.impactX,
      })),
      inks: {
        blue: { value: this.inks.blue.value, max: this.inks.blue.max, lowFlashTimer: this.inks.blue.lowFlashTimer },
        red: { value: this.inks.red.value, max: this.inks.red.max, lowFlashTimer: this.inks.red.lowFlashTimer },
      },
      cooldowns,
    };
  }

  static _fnv1a(text, basis = 0x811c9dc5) {
    let hash = basis >>> 0;
    for (let i = 0; i < text.length; i++) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193);
    }
    return (hash >>> 0).toString(16).padStart(8, '0');
  }

  digest() {
    const fmt = (value) => (typeof value === 'number' && Number.isFinite(value) ? value.toFixed(6) : String(value));
    const parts = [];
    parts.push(`phase=${this.phase}`);
    parts.push(`winner=${this.winner === null ? 'null' : this.winner}`);
    parts.push(`tick=${this.tick}`);
    for (const side of ['blue', 'red']) {
      const fighter = this.fighters[side];
      parts.push(`fighter:${side}:${fmt(fighter.x)},${fmt(fighter.y)},${fmt(fighter.hp)},${fighter.state}`);
      for (const slot of ['weapon', 'offhand']) {
        const entry = fighter.equipment[slot];
        if (!entry) continue;
        parts.push(`equipment:${side}:${slot}:${entry.type},${fmt(entry.durability)},${(entry.lifetime - entry.age).toFixed(3)}`);
      }
    }
    for (const item of this.world.items) {
      parts.push(`item:${item.id},${item.type},${item.owner},${fmt(item.x)},${fmt(item.y)},${fmt(item.durability)},${item.state}`);
    }
    for (const projectile of this.projectiles.projectiles) {
      parts.push(`projectile:${projectile.id},${projectile.side},${fmt(projectile.x)},${fmt(projectile.y)},${projectile.state}`);
    }
    parts.push(`ink:blue:${fmt(this.inks.blue.value)}`);
    parts.push(`ink:red:${fmt(this.inks.red.value)}`);
    const state = parts.join('|');
    return Simulation._fnv1a(state) + Simulation._fnv1a(`alt|${state}`);
  }
}

// Accumulates variable frame time and advances a Simulation with a fixed step.
class FixedStepper {
  constructor(sim, step, maxSteps = CONFIG.sim.maxStepsPerFrame) {
    this.sim = sim;
    this.step = typeof step === 'number' && Number.isFinite(step) && step > 0 ? step : 1 / 60;
    this.maxSteps = typeof maxSteps === 'number' && Number.isFinite(maxSteps) && maxSteps > 0
      ? Math.floor(maxSteps)
      : CONFIG.sim.maxStepsPerFrame;
    this.accumulator = 0; // Integer counter in 1/SCALE step units.
    this.pendingCommands = [];
  }

  advance(frameDt, commands = [], onStep = null) {
    const scale = FixedStepper.SCALE;
    let dt = typeof frameDt === 'number' && Number.isFinite(frameDt) ? frameDt : 0;
    if (dt < 0) dt = 0;
    dt = Math.min(dt, CONFIG.sim.maxFrameTime);
    this.accumulator += Math.round((dt / this.step) * scale);

    if (Array.isArray(commands) && commands.length > 0) {
      for (const command of commands) this.pendingCommands.push(command);
    }

    const events = [];
    let steps = 0;
    while (this.accumulator >= scale && steps < this.maxSteps) {
      this.accumulator -= scale;
      let stepCommands = [];
      if (this.pendingCommands.length > 0) {
        stepCommands = this.pendingCommands;
        this.pendingCommands = [];
      }
      if (typeof onStep === 'function') onStep(this.step, stepCommands);
      const stepEvents = this.sim.step(this.step, stepCommands);
      if (Array.isArray(stepEvents)) {
        for (const event of stepEvents) events.push(event);
      }
      steps += 1;
    }
    return { steps, events };
  }
}

FixedStepper.SCALE = 1000000000;
