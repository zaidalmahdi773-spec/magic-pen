'use strict';

// Composable enemy behaviors (task 14). An enemy is a data record from
// enemies-data.js: { hp, speed, behaviors, anim }. This file turns each
// behavior name into a part of the update.

function enemyKindOf(e) {
  return e && e.kind ? ENEMY_KIND_BY_ID[e.kind] : null;
}

function kindHas(kind, behavior) {
  return Boolean(kind) && kind.behaviors.indexOf(behavior) !== -1;
}

function spawnKindEnemy(kindId, x, y, tag) {
  const kind = ENEMY_KIND_BY_ID[kindId];
  if (!kind) return null;
  const type = ENEMY_TYPES[kind.anim] || ENEMY_TYPES.crawler;
  const baseY = y !== undefined && y !== null ? y : WORLD.floorY;
  const e = {
    id: S.nextId++, type: kind.anim, kind: kindId, name: kind.name,
    x, y: baseY, baseY, vx: 0, vy: 0, facing: 1, hp: kind.hp, maxHp: kind.hp,
    state: 'idle', stateTime: 0, cooldown: 0, shootCooldown: 0, deadTime: 0,
    hitFlash: 0, hpBarTimer: 0, walkPhase: 0, patrolDir: 1, aggro: false,
    min: Math.max(20, x - 260), max: Math.min(WORLD.width - 20, x + 260),
    height: kind.height, color: kind.color, tag: tag || null,
    gold: false, gone: false, hidden: false,
    plantCooldown: kind.plant ? kind.plant.cooldown * 0.5 : 0,
    summonCooldown: kind.summon ? kind.summon.cooldown : 0,
    phase: 0, weakOpen: false, shieldHits: 0,
  };
  // Task 04: Ink Mage state (hover, telegraphed cycle, fragile barrier).
  if (kind.inkMage) {
    e.homeX = x;
    e.inkStep = 0;
    e.inkAction = null;
    e.inkCooldown = kind.inkMage.startCooldown || 0;
    e.inkVolleyLeft = 0;
    e.inkVolleyTimer = 0;
    e.barrierHits = 0;
    e.barrierT = 0;
    e.barrierFxT = 0;
    e.channeling = false;
  }
  // Task 04: Keeper of the Margin state (3-phase attack cycle and crown).
  if (kind.keeper) {
    e.keeperStep = 0;
    e.keeperAction = null;
    e.keeperShotLeft = 0;
    e.keeperShotIndex = 0;
    e.keeperShotT = 0;
    e.keeperRecover = 0;
    e.recoverDur = 0.4;
    e.crownOpen = false;
    e.crownFxT = 0;
  }
  void type;
  S.enemies.push(e);
  S.enemiesTotal += 1;
  S.enemiesAlive += 1;
  spawnRing(e.x, e.y - kind.height * 0.4, kind.color, 12, 90);
  sfx('summon');
  return e;
}

// Counts living enemies of one kind for capped summons (task 04).
function kindAliveCount(kindId) {
  let count = 0;
  for (const o of S.enemies) {
    if (!o.gone && o.state !== 'dead' && o.kind === kindId) count += 1;
  }
  return count;
}

// Light sources reveal hidden enemies: lamps, fires and the open gate.
function enemyInLight(e) {
  if (typeof lightAt === 'function' && lightAt(e.x, e.y)) return true;
  for (const fire of S.fires) {
    if (Math.hypot(fire.x - e.x, fire.y - e.y) < fire.r + 60) return true;
  }
  if (S.gateOpen && Math.abs(GATE.x - e.x) < 180) return true;
  return false;
}

function kindMove(e, kind, dt, p) {
  const dir = p.x >= e.x ? 1 : -1;
  const dist = Math.abs(p.x - e.x);
  const aggro = p.state !== 'dead' && !heroHidden() && dist < 560;
  e.aggro = aggro;
  e.facing = dir;
  if (kindHas(kind, 'fly')) {
    const speed = (kind.speed && kind.speed.fly) || 120;
    const tx = p.x - dir * 110;
    const ty = Math.min(WORLD.floorY - 90, (p.y || WORLD.floorY) - 120);
    const k = Math.min(1, dt * 2.2);
    e.x += (tx - e.x) * k * (speed / 120);
    e.y += (ty - e.y) * k;
    e.x = clamp(e.x, 20, WORLD.width - 20);
    e.y = clamp(e.y, 40, WORLD.floorY - 30);
    e.walkPhase += dt * 5;
    e.state = 'walk';
    return;
  }
  if (aggro) {
    const speed = (kind.speed && kind.speed.chase) || 90;
    const reach = kind.attack ? kind.attack.range * 0.85 : 56;
    if (dist > reach) {
      e.x = clamp(e.x + dir * speed * dt, e.min - 40, e.max + 40);
      e.state = 'walk';
      e.walkPhase += dt * (4 + speed * 0.03);
    } else {
      e.state = 'idle';
    }
    return;
  }
  const speed = (kind.speed && kind.speed.patrol) || (kind.speed && kind.speed.chase) || 60;
  if (e.x <= e.min) e.patrolDir = 1;
  else if (e.x >= e.max) e.patrolDir = -1;
  e.x = clamp(e.x + e.patrolDir * speed * dt, e.min, e.max);
  e.facing = e.patrolDir;
  e.state = 'walk';
  e.walkPhase += dt * 4;
}

function kindMelee(e, kind, dt, p) {
  if (!kind.attack) return;
  const dist = Math.abs(p.x - e.x);
  if (e.state === 'windup') {
    if (e.stateTime >= kind.attack.windup) {
      if (dist < kind.attack.range + 12 && Math.abs(p.y - e.y) < 120) {
        hurtHero(kind.attack.damage, e.facing, { shake: 6 });
      }
      e.state = 'recover';
      e.stateTime = 0;
      e.cooldown = kind.attack.cooldown;
    }
    return;
  }
  if (e.state === 'recover') {
    if (e.stateTime >= 0.3) e.state = 'idle';
    return;
  }
  if (e.aggro && dist < kind.attack.range && e.cooldown <= 0) {
    e.state = 'windup';
    e.stateTime = 0;
  }
}

function kindPlant(e, kind, dt) {
  e.plantCooldown -= dt;
  if (e.plantCooldown > 0) return;
  e.plantCooldown = kind.plant.cooldown;
  S.mines.push({
    x: e.x, y: e.y - 8, fuse: kind.plant.fuse, damage: kind.plant.damage,
    radius: kind.plant.radius, owner: e.id, dead: false,
  });
  S.toast = { text: `${kind.name} زرع فخًا`, t: 0 };
  spawnRing(e.x, e.y - 8, '#f59e0b', 10, 50);
  sfx('checkpoint');
}

function kindInkDrain(e, kind, dt, p) {
  if (Math.abs(p.x - e.x) > kind.inkDrain.touch || Math.abs(p.y - e.y) > 90) return;
  const id = S.inkSelected && S.inks[S.inkSelected] > 0 ? S.inkSelected : 'magic';
  addInk(id, -kind.inkDrain.rate * dt);
  e.drainT = (e.drainT || 0) + dt;
  if (e.drainT >= 0.5) {
    e.drainT = 0;
    spawnDamageText(p.x, p.y - 100, 'يسحب حبرك!', '#c4b5fd', 0.6, 12);
  }
}

function kindSummon(e, kind, dt) {
  e.summonCooldown -= dt;
  if (e.summonCooldown > 0) return;
  e.summonCooldown = kind.summon.cooldown;
  if (S.enemies.length > 26) return;
  const cfg = kind.summon;
  const want = cfg.count || 1;
  // Task 04: optional cap keeps Ink Mage / Keeper summons from piling up.
  const alive = cfg.cap === undefined ? 0 : kindAliveCount(cfg.kind);
  const room = cfg.cap === undefined ? want : Math.max(0, Math.min(want, cfg.cap - alive));
  for (let i = 0; i < room; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const sx = clamp(e.x + side * 70, 24, WORLD.width - 24);
    spawnKindEnemy(cfg.kind, sx, WORLD.floorY, e.tag);
  }
  if (room > 0) spawnRing(e.x, e.y - kind.height * 0.5, '#a78bfa', 16, 110);
}

// Ink Spark (task 04): a small summoned flyer that brushes the hero.
function kindSpark(e, kind, dt, p) {
  if (!kind.attack || heroHidden() || p.state === 'dead' || e.cooldown > 0) return;
  if (Math.hypot(p.x - e.x, (p.y - 40) - e.y) > kind.attack.range) return;
  if (hurtHero(kind.attack.damage, p.x >= e.x ? 1 : -1, { shake: 4 })) {
    e.cooldown = kind.attack.cooldown;
    spawnRing(e.x, e.y, kind.color, 12, 60);
  }
}

// ---------- Ink Mage (task 04) ----------
// Cycles a telegraphed orb volley, a fragile ink barrier and one capped spark.
// It hovers above e.baseY; e.y is the hover position used by the drawing.
function inkMageCancel(e, im) {
  e.state = 'recover';
  e.stateTime = 0;
  e.channeling = false;
  e.inkAction = null;
  e.inkVolleyLeft = 0;
  e.inkCooldown = Math.max(e.inkCooldown || 0, im.recover || 0.35);
}

function inkMageCanUse(e, im, action) {
  if (action === 'barrier') return !(e.barrierHits > 0);
  if (action === 'summon') return kindAliveCount(im.summon.kind) < im.summon.cap;
  return true;
}

function inkMagePickAction(e, im) {
  const cycle = im.cycle || ['volley', 'barrier', 'summon'];
  for (let k = 0; k < cycle.length; k++) {
    const index = ((e.inkStep || 0) + k) % cycle.length;
    const action = cycle[index];
    if (inkMageCanUse(e, im, action)) {
      e.inkStep = (index + 1) % cycle.length;
      return action;
    }
  }
  e.inkStep = ((e.inkStep || 0) + 1) % cycle.length;
  return cycle[0] || 'volley';
}

function inkMageFireOrb(e, kind, cfg, index) {
  const p = S.hero;
  if (!p) return;
  const ox = e.x + e.facing * 18;
  const oy = e.y - kind.height * 0.62;
  const tx = p.x, ty = p.y - 42;
  const base = Math.atan2(ty - oy, tx - ox);
  const count = cfg.count || 1;
  const spread = cfg.spread || 0;
  const offset = count > 1 ? ((index - (count - 1) / 2) / (count - 1)) * spread : 0;
  const a = base + offset;
  S.projectiles.push({
    id: S.nextId++, x: ox, y: oy,
    vx: Math.cos(a) * cfg.speed, vy: Math.sin(a) * cfg.speed,
    r: cfg.r || 9, damage: cfg.damage, life: cfg.life || 3.2,
    dead: false, trail: 0, fromHero: false, source: 'inkmage',
  });
  spawnRing(ox, oy, '#c084fc', 10, 26);
  spawnBurst(ox, oy, '#e879f9', 5, 120);
}

function inkMageRelease(e, kind, im, action) {
  const cfg = im[action];
  if (!cfg) { inkMageCancel(e, im); return; }
  e.channeling = false;
  if (action === 'volley') {
    e.state = 'attack';
    e.stateTime = 0;
    e.inkAction = 'volley';
    inkMageFireOrb(e, kind, cfg, 0);
    sfx('strike');
    e.inkVolleyLeft = Math.max(0, (cfg.count || 1) - 1);
    e.inkVolleyTimer = cfg.interval || 0.14;
    if (e.inkVolleyLeft <= 0) {
      e.state = 'recover';
      e.stateTime = 0;
      e.inkAction = null;
      e.inkCooldown = cfg.cooldown;
    }
    return;
  }
  if (action === 'barrier') {
    e.barrierHits = cfg.hits || 3;
    e.barrierT = cfg.duration || 8;
    e.barrierFxT = 0.22;
    spawnRing(e.x, e.y - kind.height * 0.55, '#818cf8', 26, 84);
    spawnBurst(e.x, e.y - kind.height * 0.55, '#a5b4fc', 14, 190);
    sfx('shield');
    e.state = 'recover';
    e.stateTime = 0;
    e.inkAction = null;
    e.inkCooldown = cfg.cooldown || 3.2;
    return;
  }
  if (action === 'summon') {
    const scfg = im.summon;
    const room = Math.max(0, Math.min(scfg.count || 1, (scfg.cap || 1) - kindAliveCount(scfg.kind)));
    for (let i = 0; i < room; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const sx = clamp(e.x + side * 64, 24, WORLD.width - 24);
      spawnKindEnemy(scfg.kind, sx, WORLD.floorY - 80, e.tag);
    }
    spawnRing(e.x, e.y - kind.height * 0.55, '#c084fc', 20, 90);
    spawnBurst(e.x, e.y - kind.height * 0.55, '#e879f9', 12, 180);
    sfx('summon');
    e.state = 'recover';
    e.stateTime = 0;
    e.inkAction = null;
    e.inkCooldown = scfg.cooldown || 5.5;
  }
}

function kindInkMage(e, kind, dt, p) {
  const im = kind.inkMage;
  if (!im) return;
  const cy = e.y - kind.height * 0.55;
  // Levitation: hover with a gentle deterministic bob.
  const bob = Math.abs(Math.sin(S.time * (im.bobSpeed || 2.6) + e.id * 0.7)) * (im.bob || 4);
  e.y = e.baseY - (im.hover || 18) - bob;

  // Fragile barrier lifetime and readable pulsing shell.
  if (e.barrierT > 0) {
    e.barrierT -= dt;
    if (e.barrierT <= 0) {
      e.barrierT = 0;
      if (e.barrierHits > 0) {
        e.barrierHits = 0;
        spawnRing(e.x, cy, '#818cf8', 18, 70);
        spawnBurst(e.x, cy, '#a5b4fc', 10, 180);
      }
    }
  }
  if (e.barrierHits > 0) {
    e.barrierFxT -= dt;
    if (e.barrierFxT <= 0) {
      e.barrierFxT = 0.5;
      spawnRing(e.x, cy, '#818cf8', 24, 22);
    }
  }

  const target = p && p.state !== 'dead' && !heroHidden();
  const dx = p.x - e.x, adx = Math.abs(dx), dir = dx >= 0 ? 1 : -1;
  const inAggro = Boolean(target) && adx < (im.aggroRange || 620) && Math.abs((p.y - 42) - cy) < 300;

  if (e.state === 'windup') {
    // Readable channel: hold still, face the hero, and cancel if he vanishes.
    e.channeling = true;
    if (!target || !e.inkAction) {
      e.channeling = false;
      inkMageCancel(e, im);
      return;
    }
    e.facing = dir;
    e.inkFxT = (e.inkFxT || 0) - dt;
    if (e.inkFxT <= 0) {
      e.inkFxT = 0.2;
      spawnRing(e.x + e.facing * 18, e.y - kind.height * 0.62, '#c084fc', 9, 48);
    }
    const cfg = im[e.inkAction];
    if (!cfg) { e.channeling = false; inkMageCancel(e, im); return; }
    if (e.stateTime >= (cfg.telegraph || 0.5)) inkMageRelease(e, kind, im, e.inkAction);
    return;
  }
  e.channeling = false;

  if (e.state === 'attack') {
    e.facing = dir;
    if (e.inkVolleyLeft > 0) {
      if (!target) e.inkVolleyLeft = 0;
      else {
        e.inkVolleyTimer -= dt;
        while (e.inkVolleyLeft > 0 && e.inkVolleyTimer <= 0) {
          const index = (im.volley.count || 1) - e.inkVolleyLeft;
          inkMageFireOrb(e, kind, im.volley, index);
          e.inkVolleyLeft -= 1;
          e.inkVolleyTimer += im.volley.interval || 0.14;
        }
      }
    }
    if (e.inkVolleyLeft <= 0) {
      e.state = 'recover';
      e.stateTime = 0;
      e.inkAction = null;
      e.inkCooldown = im.volley.cooldown;
    }
    return;
  }
  if (e.state === 'recover') {
    if (e.stateTime >= (im.recover || 0.35)) { e.state = 'idle'; e.stateTime = 0; }
    return;
  }

  // Idle / drift: keep spacing from the hero or return home.
  e.aggro = inAggro;
  if (!target) {
    e.state = 'idle';
    if (Math.abs(e.x - e.homeX) > 6) {
      const homeDir = e.homeX > e.x ? 1 : -1;
      e.x = clamp(e.x + homeDir * ((kind.speed && kind.speed.patrol) || 26) * dt, 20, WORLD.width - 20);
      e.facing = homeDir;
      e.state = 'walk';
    }
    return;
  }
  if (!e.aggro) {
    e.state = 'idle';
    return;
  }
  e.facing = dir;
  const keepAway = im.keepAway || 150;
  const keepRange = im.keepRange || 250;
  if (adx < keepAway) {
    e.x = clamp(e.x - dir * ((kind.speed && kind.speed.flee) || 64) * dt, Math.max(20, e.min - 40), Math.min(WORLD.width - 20, e.max + 40));
    e.state = 'walk';
    e.walkPhase += dt * 4;
  } else if (adx > keepRange) {
    e.x = clamp(e.x + dir * ((kind.speed && kind.speed.chase) || 62) * dt, Math.max(20, e.min - 40), Math.min(WORLD.width - 20, e.max + 40));
    e.state = 'walk';
    e.walkPhase += dt * 4;
  } else {
    e.state = 'idle';
  }
  if (e.inkCooldown > 0) e.inkCooldown -= dt;
  if (e.inkCooldown <= 0) {
    const action = inkMagePickAction(e, im);
    e.inkAction = action;
    e.state = 'windup';
    e.stateTime = 0;
    e.channeling = true;
    e.inkFxT = 0.2;
    spawnRing(e.x + e.facing * 18, e.y - kind.height * 0.62, action === 'barrier' ? '#818cf8' : '#c084fc', 14, 50);
  }
}

// Called by the damageEnemy wrapper in stage-enemies.js (task 04).
// The fragile barrier absorbs magic in one hit or tool/env in three hits;
// a channeling mage takes extra damage and magic cuts the channel short.
function inkMageAbsorbHit(e, kind, damage, dir, opts) {
  const im = kind.inkMage || {};
  const cy = e.y - kind.height * 0.55;
  const source = (opts && opts.ink) || 'physical';
  if ((e.barrierHits || 0) > 0) {
    const loss = source === 'magic' ? e.barrierHits : 1;
    e.barrierHits = Math.max(0, e.barrierHits - loss);
    e.hitFlash = 0.08;
    spawnRing(e.x, cy, '#818cf8', 16, 72);
    spawnBurst(e.x, cy, '#a5b4fc', 10, 190);
    if (e.barrierHits > 0) {
      spawnDamageText(e.x, e.y - kind.height - 14, 'الحاجز يتصدّع!', '#a5b4fc', 0.65, 13);
    } else {
      e.barrierT = 0;
      spawnDamageText(e.x, e.y - kind.height - 14, 'تحطّم الحاجز!', '#c7d2fe', 0.75, 14);
      addShake(3);
    }
    sfx('parry');
    return { absorbed: true, damage: 0, interrupted: false };
  }
  const channeling = e.state === 'windup';
  const finalDamage = channeling ? Math.max(1, Math.round(damage * (im.channelDamageMul || 1.5))) : damage;
  const interrupted = Boolean(channeling && source === 'magic');
  if (channeling) {
    e.inkCooldown = Math.max(e.inkCooldown || 0, (im.recover || 0.35) + (im.cooldown || 0.9));
  }
  return { absorbed: false, damage: finalDamage, interrupted };
}

// ---------- Keeper of the Margin (task 04) ----------
function keeperSpawnWave(e, x, dir, speed, damage, life) {
  S.waves.push({
    id: S.nextId++, x, dir, life, dead: false,
    speed, damage, boss: true,
  });
}

function keeperFireProjectile(e, kind, name, cfg, index) {
  const p = S.hero;
  const ox = e.x + e.facing * 24;
  const oy = e.y - kind.height * 0.72;
  const tx = p.x, ty = p.y - 42;
  const base = Math.atan2(ty - oy, tx - ox);
  const count = cfg.count || 1;
  const spread = cfg.spread || 0;
  const offset = count > 1 ? ((index - (count - 1) / 2) / (count - 1)) * spread : 0;
  const a = base + offset;
  const speed = cfg.speed || 260;
  S.projectiles.push({
    id: S.nextId++, x: ox, y: oy,
    vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
    r: cfg.r || 9, damage: cfg.damage, life: cfg.life || 3.2,
    dead: false, trail: 0, fromHero: false, source: name,
  });
  const color = name === 'stoneBarrage' ? '#94a3b8' : (cfg.color || '#c084fc');
  spawnRing(ox, oy, color, 10, 28);
  spawnBurst(ox, oy, color, 5, 130);
  sfx(name === 'stoneBarrage' ? 'rock' : 'strike');
}

function keeperFireShot(e, kind, name, cfg, index) {
  const p = S.hero;
  if (!p) return;
  if (name === 'stoneBarrage' || name === 'orbVolley') {
    keeperFireProjectile(e, kind, name, cfg, index);
    return;
  }
  const dir = e.facing;
  if (name === 'slam') {
    const impactX = e.x + dir * 78;
    if (p.onGround && Math.abs(p.x - impactX) < (cfg.range || 150) && Math.abs(p.y - e.baseY) < 40) {
      hurtHero(cfg.damage, dir, { up: -340, knock: 340, shake: 10 });
    }
    keeperSpawnWave(e, impactX, dir, cfg.waveSpeed || 340, cfg.waveDamage || 14, cfg.waveLife || 1.35);
    addShake(10);
    S.impactFlash = Math.max(S.impactFlash || 0, 0.22);
    spawnRing(impactX, WORLD.floorY - 6, cfg.color || '#f97316', 16, 92);
    spawnDust(impactX, WORLD.floorY - 4, 16, dir);
    spawnSparks(impactX, WORLD.floorY - 12, '#fbbf24', 12, dir);
    spawnBurst(impactX, WORLD.floorY - 10, '#7f1d1d', 10, 260);
    spawnStain(impactX, WORLD.floorY, 'rgba(28,25,23,0.45)', 30);
    S.hitStop = Math.max(S.hitStop, FEEL.hitStop.slam);
    sfx('slam');
    return;
  }
  if (name === 'sweep') {
    const sx = e.x + dir * 46;
    keeperSpawnWave(e, sx, dir, cfg.speed || 365, cfg.damage || 15, cfg.life || 1.4);
    spawnRing(sx, WORLD.floorY - 10, cfg.color || '#fb923c', 18, 96);
    spawnDust(sx, WORLD.floorY - 4, 12, dir);
    addShake(7);
    sfx('dash');
    return;
  }
  if (name === 'twinWave') {
    const speed = cfg.speed || 360;
    const damage = cfg.damage || 17;
    const life = cfg.life || 1.45;
    keeperSpawnWave(e, e.x + dir * 34, dir, speed, damage, life);
    keeperSpawnWave(e, e.x - dir * 34, -dir, speed * 0.95, damage, life * 0.95);
    addShake(9);
    S.impactFlash = Math.max(S.impactFlash || 0, 0.2);
    spawnRing(e.x, WORLD.floorY - 8, cfg.color || '#a78bfa', 22, 110);
    spawnBurst(e.x, e.y - kind.height * 0.5, cfg.color || '#a78bfa', 14, 260);
    spawnDust(e.x, WORLD.floorY - 4, 14, 0);
    sfx('slam');
  }
}

function keeperCancelAction(e, cfg) {
  e.state = 'idle';
  e.stateTime = 0;
  e.keeperAction = null;
  e.keeperShotLeft = 0;
  e.cooldown = Math.max(e.cooldown || 0, 0.35);
}

function keeperAttackBegin(e, kind, name, cfg, p) {
  keeperFireShot(e, kind, name, cfg, 0);
  if (cfg.count && cfg.count > 1) {
    e.state = 'attack';
    e.stateTime = 0;
    e.keeperShotLeft = cfg.count - 1;
    e.keeperShotIndex = 1;
    e.keeperShotT = cfg.interval || 0.15;
    return;
  }
  e.state = 'recover';
  e.stateTime = 0;
  e.keeperRecover = cfg.recover !== undefined ? cfg.recover : 0.45;
  e.recoverDur = e.keeperRecover;
  e.cooldown = cfg.cooldown !== undefined ? cfg.cooldown : 0.9;
  e.keeperAction = null;
}

function kindKeeper(e, kind, dt, p) {
  const cfg = kind.keeper;
  if (!cfg) return;
  const target = p && p.state !== 'dead' && !heroHidden();
  const dx = p.x - e.x, adx = Math.abs(dx), dir = dx >= 0 ? 1 : -1;
  const crownCfg = cfg.crown || { glow: '#fbbf24', color: '#c4b5fd' };
  // Crown weak point visual pulse once phase 3 opens it.
  if (e.crownOpen) {
    e.crownFxT -= dt;
    if (e.crownFxT <= 0) {
      e.crownFxT = 0.55;
      spawnRing(e.x, e.y - kind.height - 8, crownCfg.glow, 16, 40);
    }
  }
  if (e.state === 'windup') {
    e.vx *= Math.pow(0.02, dt);
    if (!target) { keeperCancelAction(e, cfg); return; }
    e.facing = dir;
    const actionCfg = e.keeperAction ? cfg[e.keeperAction] : null;
    if (!actionCfg) { keeperCancelAction(e, cfg); return; }
    if (e.stateTime >= (actionCfg.telegraph || 0.5)) {
      keeperAttackBegin(e, kind, e.keeperAction, actionCfg, p);
    }
    return;
  }
  if (e.state === 'attack') {
    e.vx *= Math.pow(0.02, dt);
    const actionCfg = e.keeperAction ? cfg[e.keeperAction] : null;
    if (!actionCfg) {
      e.state = 'recover'; e.stateTime = 0;
      e.keeperRecover = cfg.recover || 0.45; e.recoverDur = e.keeperRecover;
      return;
    }
    if (e.keeperShotLeft > 0) {
      if (!target) {
        e.keeperShotLeft = 0;
      } else {
        e.facing = dir;
        e.keeperShotT -= dt;
        while (e.keeperShotLeft > 0 && e.keeperShotT <= 0) {
          keeperFireShot(e, kind, e.keeperAction, actionCfg, e.keeperShotIndex);
          e.keeperShotIndex += 1;
          e.keeperShotLeft -= 1;
          e.keeperShotT += actionCfg.interval || 0.15;
        }
      }
    }
    if (e.keeperShotLeft <= 0) {
      e.state = 'recover';
      e.stateTime = 0;
      e.keeperRecover = actionCfg.recover !== undefined ? actionCfg.recover : 0.45;
      e.recoverDur = e.keeperRecover;
      e.cooldown = actionCfg.cooldown !== undefined ? actionCfg.cooldown : 0.9;
      e.keeperAction = null;
    }
    return;
  }
  if (e.state === 'recover') {
    e.vx *= Math.pow(0.02, dt);
    if (e.stateTime >= (e.recoverDur || 0.45)) { e.state = 'idle'; e.stateTime = 0; }
    return;
  }
  // Idle / walk: pick the next telegraphed action of this phase's cycle.
  if (target && adx < (cfg.aggroRange || 1000)) e.aggro = true;
  else if (!target) e.aggro = false;
  if (!target || !e.aggro) return;
  e.facing = dir;
  if (e.cooldown > 0) return;
  const cycles = cfg.cycles || [];
  const cycle = cycles[Math.min(e.phase, cycles.length - 1)] || cycles[0] || [];
  if (!cycle.length) return;
  const index = (e.keeperStep || 0) % cycle.length;
  const name = cycle[index];
  e.keeperStep = (index + 1) % cycle.length;
  const actionCfg = cfg[name];
  if (!actionCfg) return;
  e.keeperAction = name;
  e.state = 'windup';
  e.stateTime = 0;
  e.vx *= 0.2;
  spawnRing(e.x, e.y - kind.height * 0.5, actionCfg.color || kind.color, 14, 62);
}

// Boss phases: {at, do:[...]} in the data file. Actions: message,
// eraseDrawings, inkLock:<ink>[:seconds], summon, crown.
function runBossAction(e, kind, action, phase) {
  if (action === 'message') {
    const text = phase && typeof phase.text === 'string' && phase.text ? phase.text : 'حارس الوادي يغضب!';
    S.toast = { text, t: 0 };
    addShake(8);
  } else if (action === 'eraseDrawings') {
    eraseStageDrawings();
    S.toast = { text: BOSS.eraseToast, t: 0 };
  } else if (action === 'summon') {
    e.summonCooldown = 0;
  } else if (action === 'crown') {
    e.weakOpen = true;
    e.crownOpen = true;
    e.weakTold = false;
    const cfg = (kind && kind.keeper && kind.keeper.crown) || { glow: '#fbbf24', color: '#c4b5fd' };
    spawnRing(e.x, e.y - kind.height - 10, cfg.glow, 24, 140);
    spawnBurst(e.x, e.y - kind.height, cfg.color, 18, 260);
    addShake(6);
  } else if (action.indexOf('inkLock:') === 0) {
    const [, ink, seconds] = action.split(':');
    // Task 04: the magic lock length comes from DEMO_TUNING when not authored.
    const tuning = typeof DEMO_TUNING !== 'undefined' && DEMO_TUNING && DEMO_TUNING.bossMagicLockSec > 0
      ? DEMO_TUNING.bossMagicLockSec
      : BOSS.inkLockTime;
    S.inkLock = { ink, t: Number(seconds) || tuning };
    S.toast = { text: BOSS.lockToast, t: 0 };
  }
}

function updateBossPhases(e) {
  const kind = enemyKindOf(e);
  if (!kind || !kind.boss) return;
  const share = e.hp / e.maxHp;
  for (let i = e.phase; i < kind.phases.length; i++) {
    const phase = kind.phases[i];
    if (share > phase.at) break;
    e.phase = i + 1;
    e.weakOpen = i === kind.phases.length - 1;
    // Start the new phase cleanly: cancel any old telegraph.
    e.state = 'idle';
    e.stateTime = 0;
    e.keeperAction = null;
    e.keeperShotLeft = 0;
    e.cooldown = Math.max(e.cooldown || 0, 0.35);
    for (const action of phase.do) runBossAction(e, kind, action, phase);
    spawnBurst(e.x, e.y - kind.height * 0.5, kind.color, 20, 320);
    addShake(9);
  }
}

// Drawings made in this round; the boss erases them (task 14).
function eraseStageDrawings() {
  S.bridges = [];
  S.walls = [];
  S.rocks = [];
  S.slashes = [];
  S.bolts = [];
  S.mines = [];
  S.springs = [];
  S.fires = [];
  S.bows = [];
  S.arrows = [];
  S.pendingBow = null;
  S.hookLine = null;
  S.order = null;
  if (S.hero) S.hero.shieldHits = 0;
  spawnRing(S.hero ? S.hero.x : 400, WORLD.floorY - 140, '#f87171', 26, 260);
}

function updateKindEnemy(e, kind, dt, p) {
  if (kindHas(kind, 'hideInLight')) e.hidden = !enemyInLight(e);
  // Timed behaviors keep their clocks even while the enemy is hurt.
  if (kindHas(kind, 'plant')) kindPlant(e, kind, dt);
  if (kindHas(kind, 'summon') && (e.aggro || e.summonCooldown < kind.summon.cooldown * 0.5)) {
    // Keeper wisps belong to the later phases; summon actions wake them.
    if (!kindHas(kind, 'keeper') || e.phase >= 1) kindSummon(e, kind, dt);
  }
  if (kindHas(kind, 'inkDrain')) kindInkDrain(e, kind, dt, p);
  if (e.state === 'hurt') {
    applyEnemyKnock(e, dt);
    if (e.stateTime >= 0.24) { e.state = 'idle'; e.stateTime = 0; }
    return;
  }
  if (kindHas(kind, 'inkMage')) {
    kindInkMage(e, kind, dt, p);
    updateBossPhases(e);
    blockEnemyByWall(e, dt);
    return;
  }
  const keeper = kindHas(kind, 'keeper');
  const keeperBusy = keeper && (e.state === 'windup' || e.state === 'attack' || e.state === 'recover');
  if (!keeperBusy) kindMove(e, kind, dt, p);
  if (keeper) kindKeeper(e, kind, dt, p);
  if (kindHas(kind, 'spark')) kindSpark(e, kind, dt, p);
  if (kindHas(kind, 'melee') && !keeper) kindMelee(e, kind, dt, p);
  updateBossPhases(e);
  blockEnemyByWall(e, dt);
}

// Mines from the sapper: a short fuse, then a burst that hurts the hero.
function updateMines(dt) {
  if (!S.mines || !S.mines.length) return;
  const p = S.hero;
  for (const mine of S.mines) {
    if (mine.dead) continue;
    mine.fuse -= dt;
    if (mine.fuse > 0) continue;
    mine.dead = true;
    spawnRing(mine.x, mine.y, '#f59e0b', 18, 120);
    spawnBurst(mine.x, mine.y, '#fbbf24', 18, 300);
    addShake(7);
    sfx('slam');
    if (p && p.state !== 'dead' && Math.hypot(p.x - mine.x, p.y - 40 - mine.y) < mine.radius) {
      hurtHero(mine.damage, p.x >= mine.x ? 1 : -1, { shake: 6, up: -300 });
    }
  }
  S.mines = S.mines.filter((m) => !m.dead);
}
