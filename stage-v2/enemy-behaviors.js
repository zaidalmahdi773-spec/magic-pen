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
  void type;
  S.enemies.push(e);
  S.enemiesTotal += 1;
  S.enemiesAlive += 1;
  spawnRing(e.x, e.y - kind.height * 0.4, kind.color, 12, 90);
  sfx('summon');
  return e;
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
  for (let i = 0; i < (kind.summon.count || 1); i++) {
    const side = i % 2 === 0 ? -1 : 1;
    spawnKindEnemy(kind.summon.kind, e.x + side * 70, WORLD.floorY, e.tag);
  }
  spawnRing(e.x, e.y - kind.height * 0.5, '#a78bfa', 16, 110);
}

// Boss phases: {at, do:[...]} in the data file. Actions: message,
// eraseDrawings, inkLock:<ink>:<seconds>, summon.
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
  } else if (action.indexOf('inkLock:') === 0) {
    const [, ink, seconds] = action.split(':');
    S.inkLock = { ink, t: Number(seconds) || BOSS.inkLockTime };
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
  if (kindHas(kind, 'summon') && (e.aggro || e.summonCooldown < kind.summon.cooldown * 0.5)) kindSummon(e, kind, dt);
  if (kindHas(kind, 'inkDrain')) kindInkDrain(e, kind, dt, p);
  if (e.state === 'hurt') {
    applyEnemyKnock(e, dt);
    if (e.stateTime >= 0.24) { e.state = 'idle'; e.stateTime = 0; }
    return;
  }
  kindMove(e, kind, dt, p);
  if (kindHas(kind, 'melee')) kindMelee(e, kind, dt, p);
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
