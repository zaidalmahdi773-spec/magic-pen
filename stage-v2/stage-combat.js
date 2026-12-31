'use strict';

// Hero attacks, hit shapes, damage, death and hero movement.
// Split from stage.js (task 10). Plain script: globals are shared.

// ---------- hero combat helpers ----------
function startAttack(p, index) {
  const def = ATTACKS[index];
  p.state = 'attack'; p.attackIndex = index; p.stateTime = 0;
  p.attackBuffer = false; p.comboTimer = 0;
  p.attackHitSet = new Set(); p.attackCrateSet = new Set(); p.attackProjSet = new Set();
  if (def.air) { p.airAttackUsed = true; p.vy = Math.max(p.vy, 75); }
  else if (p.onGround) p.vx = p.facing * def.lunge;
  else p.vx += p.facing * def.lunge * 0.45;
  p.flipTime = 0;
  triggerSquash(p, 1.12, 0.91);
  sfx('swing', index);
}

function startDash(p, dir) {
  p.state = 'dash'; p.stateTime = 0;
  p.dashDir = dir || p.facing;
  p.facing = p.dashDir;
  p.dashCooldown = HERO.dashCooldown;
  p.dashGhostTimer = 0;
  p.invuln = Math.max(p.invuln, HERO.dashIFrames);
  p.attackBuffer = false; p.flipTime = 0;
  p.vy = 0;
  triggerSquash(p, 1.24, 0.82);
  spawnDust(p.x, p.y - 4, 6, -p.dashDir);
  spawnRing(p.x, p.y - 38, '#38bdf8', 10, 56);
  sfx('dash');
}

function onHeroLand(p, fallSpeed) {
  p.airJumps = 1; p.airDashLeft = 1; p.airAttackUsed = false;
  p.flipTime = 0; p.dropTimer = 0;
  if (p.state === 'attack' && ATTACKS[p.attackIndex].air) {
    p.state = 'idle'; p.stateTime = 0; p.comboNext = 0; p.comboTimer = 0;
  } else if (p.state === 'air') {
    p.state = 'idle'; p.stateTime = 0;
  }
  const str = clamp01((fallSpeed - 220) / 680);
  p.landStrength = str;
  p.landTimer = p.landDur;
  triggerSquash(p, 1 + 0.18 * str, 1 - 0.16 * str);
  spawnDust(p.x, p.y - 3, fallSpeed > 520 ? 10 : 5, 0);
  if (fallSpeed > 680) addShake(2.6);
  sfx('land', str);
  // Reward drawing a bridge when the hero actually lands on it!
  if (p.groundOneWay && p.groundOneWay.maxLife !== undefined && !p.groundOneWay.crossed) {
    p.groundOneWay.crossed = true;
    S.powerHits += 1;
    addInkBonus(INK.bridgeCrossBonus, p.x, p.y - 96, `+${INK.bridgeCrossBonus} حبر`);
  }
}

function hurtHero(amount, dir, opts = {}) {
  const p = S.hero;
  if (S.status !== 'playing' || p.state === 'dead') return false;
  if (p.invuln > 0) return false;
  if (p.shieldHits > 0) {
    p.shieldHits -= 1; p.invuln = 0.75;
    spawnRing(p.x, p.y - 46, '#38bdf8', 20, 102);
    spawnBurst(p.x, p.y - 46, '#bae6fd', 12, 230);
    spawnDamageText(p.x, p.y - 96, 'صدّ الدرع!', '#bae6fd', 0.7, 13);
    addShake(3);
    sfx('parry');
    if (p.shieldHits <= 0) p.shieldT = 0;
    return false;
  }
  p.hp = Math.max(0, p.hp - amount);
  p.damageTaken += amount;
  p.invuln = HERO.invuln;
  p.vx = dir * (opts.knock !== undefined ? opts.knock : 290);
  p.vy = opts.up !== undefined ? opts.up : -280;
  p.onGround = false; p.groundMover = null; p.groundOneWay = null;
  p.attackBuffer = false; p.flipTime = 0;
  p.state = 'hurt'; p.stateTime = 0;
  triggerSquash(p, 0.84, 1.18);
  S.hurtFlash = 0.42; S.combo = 0; S.comboTimer = 0;
  addShake(opts.shake !== undefined ? opts.shake : 7);
  spawnBurst(p.x, p.y - 44, '#ef4444', 9, 200);
  spawnDamageText(p.x, p.y - 96, `-${amount}`, '#fca5a5');
  sfx('hurt');
  if (p.hp <= 0) killHero(dir);
  return true;
}

function killHero(dir) {
  const p = S.hero;
  if (typeof logDeath === 'function') logDeath('blow');
  if (p.state === 'dead') return;
  S.deaths += 1;
  // Death sends the black ink back to its value at the last checkpoint.
  if (S.inks) S.inks.self = S.selfAtCheckpoint;
  updateInkUi();
  p.state = 'dead'; p.stateTime = 0;
  p.vx = dir * 190; p.vy = -380;
  p.onGround = false; p.groundMover = null; p.groundOneWay = null;
  S.status = 'dead'; S.deadOverlayShown = false;
  resetRopes();
  addShake(11);
  spawnBurst(p.x, p.y - 44, '#3b82f6', 22, 310);
  spawnBurst(p.x, p.y - 44, '#1c1917', 12, 230);
  spawnRing(p.x, p.y - 44, '#60a5fa', 16, 95);
  spawnStain(p.x, WORLD.floorY, 'rgba(29,78,216,0.5)', 28);
}

function handlePitFall() {
  const p = S.hero;
  p.hp = Math.max(0, p.hp - 20);
  p.damageTaken += 20;
  S.hurtFlash = 0.45;
  addShake(7);
  sfx('hurt');
  if (p.hp <= 0) {
    placeHeroAtRespawn();
    p.hp = 0; p.invuln = 0; p.state = 'dead'; p.stateTime = 0;
    S.status = 'dead'; S.deadOverlayShown = true;
    S.deaths += 1;
    resetRopes();
    S.toast = { text: 'سقطت في الحبر!', t: 0 };
    showOverlay('dead');
    return;
  }
  placeHeroAtRespawn();
  S.toast = { text: 'سقطت في الحبر! −20', t: 0 };
  spawnBurst(p.x, p.y - 40, '#1c1917', 12, 220);
}

function updateDeadHero(dt) {
  const p = S.hero;
  if (p && p.state === 'dead') {
    p.stateTime += dt; p.vy += WORLD.gravity * dt;
    p.x += p.vx * dt; p.vx *= Math.pow(0.05, dt);
    p.y += p.vy * dt;
    if (p.y >= WORLD.floorY) { p.y = WORLD.floorY; p.vy = 0; }
    p.x = clamp(p.x, 14, WORLD.width - 14);
    updateHeroAnimation(p, dt);
  }
  updateParticles(dt);
  if (S.status === 'dead' && !S.deadOverlayShown && p && p.state === 'dead' && p.stateTime > 0.9) {
    S.deadOverlayShown = true;
    showOverlay('dead');
  }
}

// ---------- hit shapes & damage ----------
function enemyRect(e) {
  const h = ENEMY_TYPES[e.type].height;
  const halfW = e.type === 'brute' ? 28 : (e.type === 'flyer' ? 20 : 16);
  return { x: e.x - halfW, y: e.y - h, w: halfW * 2, h };
}

function shapeHitsRect(shape, r) {
  if (shape.circle) {
    const cx = clamp(shape.x, r.x, r.x + r.w);
    const cy = clamp(shape.y, r.y, r.y + r.h);
    const dx = shape.x - cx, dy = shape.y - cy;
    return dx * dx + dy * dy <= shape.r * shape.r;
  }
  return Math.abs(shape.x - (r.x + r.w / 2)) <= shape.rx + r.w / 2 &&
    Math.abs(shape.y - (r.y + r.h / 2)) <= shape.ry + r.h / 2;
}

function shapeHitsCircle(shape, x, y, r) {
  if (shape.circle) return Math.hypot(shape.x - x, shape.y - y) <= shape.r + r;
  const cx = clamp(x, shape.x - shape.rx, shape.x + shape.rx);
  const cy = clamp(y, shape.y - shape.ry, shape.y + shape.ry);
  const dx = x - cx, dy = y - cy;
  return dx * dx + dy * dy <= r * r;
}

function playerHitsRect(x, y, w, h) {
  const p = S.hero;
  if (p.state === 'dead') return false;
  const px = p.x - HERO.halfW + 2, py = p.y - 78;
  return px < x + w && px + HERO.halfW * 2 - 4 > x && py < y + h && py + 76 > y;
}

function attackShape() {
  const p = S.hero;
  const def = ATTACKS[p.attackIndex];
  if (def.spin) return { circle: true, x: p.x, y: p.y - 42, r: def.radius };
  return { circle: false, x: p.x + p.facing * def.box.x, y: p.y + def.box.y, rx: def.box.rx, ry: def.box.ry };
}

function applyAttackHits(hitSet, crateSet, projSet) {
  const p = S.hero;
  const def = ATTACKS[p.attackIndex];
  const weaponMul = S.weapon && S.weapon.life > 0 ? DICT.swordBase : 1;
  const damage = Math.round(def.damage * (S.buffs.power > 0 ? SELF.powerMul : 1) * weaponMul);
  const weapon = S.weapon && S.weapon.life > 0 ? S.weapon.kind : null;
  const charge = S.weapon && S.weapon.life > 0 ? S.weapon.charge : null;
  applyShapeHits(attackShape(), damage, hitSet, crateSet, projSet, { knockback: def.knockback, launch: def.launch, heavy: def.spin, weapon, charge });
}

function applySpinHits() {
  const p = S.hero;
  const shape = { circle: true, x: p.x, y: p.y - 42, r: HERO.specialRadius };
  applyShapeHits(shape, HERO.specialDamage, p.spinHitSet, p.spinCrateSet, p.spinProjSet, { knockback: 380, launch: 290, special: true, heavy: true });
}

function applyShapeHits(shape, damage, hitSet, crateSet, projSet, opts = {}) {
  const p = S.hero;
  let hits = 0;
  for (const e of S.enemies) {
    if (e.gone || e.state === 'dead' || hitSet.has(e.id)) continue;
    if (shapeHitsRect(shape, enemyRect(e))) {
      hitSet.add(e.id);
      damageEnemy(e, damage, p.facing, opts);
      hits++;
    }
  }
  for (const c of S.crates) {
    if (c.dead || crateSet.has(c.id)) continue;
    if (shapeHitsRect(shape, { x: c.x - CRATE_SIZE / 2, y: c.y - CRATE_SIZE, w: CRATE_SIZE, h: CRATE_SIZE })) {
      crateSet.add(c.id); damageCrate(c, p.facing); hits++;
    }
  }
  for (const pr of S.projectiles) {
    if (pr.dead || pr.fromHero || projSet.has(pr.id)) continue;
    if (shapeHitsCircle(shape, pr.x, pr.y, pr.r + 10)) {
      projSet.add(pr.id); destroyProjectile(pr, true); hits++;
    }
  }
  for (const w of S.waves) {
    if (w.dead || projSet.has(w.id)) continue;
    if (shapeHitsRect(shape, { x: w.x - 22, y: WORLD.floorY - 40, w: 44, h: 40 })) {
      projSet.add(w.id); w.dead = true;
      spawnBurst(w.x, WORLD.floorY - 20, '#f97316', 9, 230);
      spawnRing(w.x, WORLD.floorY - 12, '#fbbf24', 9, 44);
      addFocus(3); addInkBonus(INK.parryBonus, w.x, WORLD.floorY - 38, `+${INK.parryBonus} حبر`);
      sfx('parry');
      hits++;
    }
  }
  return hits;
}

function destroyProjectile(pr, byPlayer) {
  if (pr.dead) return;
  pr.dead = true;
  spawnBurst(pr.x, pr.y, pr.fromHero ? '#38bdf8' : '#e879f9', 8, 190);
  spawnRing(pr.x, pr.y, pr.fromHero ? '#0284c7' : '#c084fc', 6, 30);
  if (byPlayer) {
    addFocus(3);
    addInkBonus(INK.parryBonus, pr.x, pr.y - 16, 'صدّ!');
    addShake(1.8);
    sfx('parry');
  }
}

function damageCrate(c, dir) {
  c.hp -= 1; c.hitFlash = 0.15;
  addFocus(3);
  spawnBurst(c.x, c.y - 22, '#d6c9a8', 6, 180);
  spawnSlashSpark(c.x, c.y - 22, dir);
  addShake(2);
  S.hitStop = Math.max(S.hitStop, FEEL.hitStop.crate);
  sfx('crate');
  if (c.hp <= 0) {
    c.dead = true;
    spawnBurst(c.x, c.y - 20, '#e7dcc2', 14, 260);
    spawnBurst(c.x, c.y - 20, '#1c1917', 8, 200);
    spawnRing(c.x, c.y - 20, '#d6c9a8', 8, 44);
    spawnPickup(c.x, c.y - 26, c.drop, false, dir * 60);
  }
}

function damageEnemy(e, damage, dir, opts = {}) {
  if (e.state === 'dead' || e.gone) return;
  // Data-file enemies (task 14): hidden, immune, then the boss weak point.
  if (e.kind) {
    const kind = enemyKindOf(e);
    const source = opts.ink || 'physical';
    if (e.hidden) {
      spawnDamageText(e.x, e.y - kind.height - 12, 'مخفي', '#94a3b8', 0.6, 12);
      return;
    }
    if (kindHas(kind, 'immune:' + source)) {
      spawnDamageText(e.x, e.y - kind.height - 12, 'مناعة', '#cbd5e1', 0.65, 13);
      sfx('parry');
      return;
    }
    if (kind.boss && kind.weak) {
      const above = S.hero && S.hero.y < e.y - kind.height * 0.45;
      damage = Math.round(damage * (above ? kind.weak.above : kind.weak.elsewhere));
      if (above && !e.weakTold) {
        e.weakTold = true;
        spawnDamageText(e.x, e.y - kind.height - 26, BOSS.weakToast, '#fbbf24', 0.9, 14);
      }
    }
  }
  if (e.type === 'shieldBearer' && handleShieldBearerHit(e, damage, dir, opts)) return;
  const type = ENEMY_TYPES[e.type];
  damage = Math.round(damage * signatureEnemyDamageMul(e, opts));
  e.hp -= damage; e.hitFlash = 0.14; e.hpBarTimer = 3.2;
  registerCombo(1);
  spawnDamageText(e.x, e.y - type.height - 12, String(damage), opts.special ? '#fbbf24' : '#fde68a', 0.72, opts.special ? 19 : 16);
  const hx = e.x - dir * 12, hy = e.y - type.height * 0.55;
  spawnBurst(hx, hy, type.color, 7, opts.special ? 300 : 230);
  spawnSlashSpark(hx, hy, dir);
  addShake(opts.special ? FEEL.shake.heavy : FEEL.shake.light);
  S.hitStop = Math.max(S.hitStop, opts.special ? FEEL.hitStop.heavy : FEEL.hitStop.light);
  spawnInkSplatter(hx, hy, dir, opts.special ? FEEL.splatter.heavy : FEEL.splatter.light);
  sfx(opts.heavy || opts.special ? 'hitHeavy' : 'hit');
  if (e.type === 'brute') {
    e.vx += dir * (opts.special ? 120 : 42);
    // Boss Phase 2 Enrage trigger under 50% HP! Kind enemies use their own phases.
    if (!e.kind && !e.enraged && e.hp > 0 && e.hp <= e.maxHp * 0.5) {
      e.enraged = true;
      S.toast = { text: 'غضب الحارس! احذر الموجتين', t: 0 };
      S.impactFlash = 0.35;
      addShake(10);
      spawnRing(e.x, e.y - 70, '#ef4444', 24, 150);
      spawnBurst(e.x, e.y - 70, '#f97316', 22, 340);
      sfx('enrage');
    }
  } else {
    e.vx = dir * (opts.knockback !== undefined ? opts.knockback : 240);
    e.vy = -(opts.launch !== undefined ? opts.launch : 140) * 0.85;
    e.state = 'hurt'; e.stateTime = 0; e.hitDone = true;
    e.cooldown = Math.max(e.cooldown, 0.35);
  }
  if (opts.special && e.type !== 'brute') e.vy = Math.min(e.vy, -250);
  if (type.focusGain > 0) addFocus(type.focusGain);
  if (e.hp <= 0) killEnemy(e, dir);
}

function killEnemy(e, dir) {
  if (e.state === 'dead') return;
  const type = ENEMY_TYPES[e.type];
  e.state = 'dead'; e.stateTime = 0; e.deadTime = 0; e.hp = 0;
  e.vx = dir * (e.type === 'brute' ? 60 : 190);
  e.vy = e.type === 'flyer' ? 60 : -240;
  S.enemiesAlive = Math.max(0, S.enemiesAlive - 1);
  S.kills += 1;
  S.hitStop = Math.max(S.hitStop, e.type === 'brute' ? FEEL.hitStop.bossKill : FEEL.hitStop.kill);
  addShake(e.type === 'brute' ? FEEL.shake.bossKill : FEEL.shake.kill);
  const cx = e.x, cy = e.y - type.height * 0.5;
  spawnInkSplatter(cx, cy, dir, e.type === 'brute' ? FEEL.splatter.kill : FEEL.splatter.heavy);
  spawnBurst(cx, cy, type.color, e.type === 'brute' ? 28 : 14, e.type === 'brute' ? 400 : 280);
  spawnBurst(cx, cy, '#1c1917', e.type === 'brute' ? 18 : 8, 260);
  spawnRing(cx, cy, type.color, 16, e.type === 'brute' ? 150 : 72);
  // Persistent ground ink splatter!
  if (isOverGround(e.x)) spawnStain(e.x, WORLD.floorY, hexToRgba(type.color, 0.55), e.type === 'brute' ? 44 : 22);
  addInkBonus(e.type === 'brute' ? 25 : INK.killBonus, cx, cy - 26, e.type === 'brute' ? '+25 حبر!' : `+${INK.killBonus} حبر`);
  // Achievements listen to every kill (task 09).
  if (typeof progressEvent === 'function') announceAchievements(progressEvent('kill', { kills: S.kills }));
  // Every kill feeds the black ink (task 08).
  addInk('self', SELF_INK.killGain);
  spawnDamageText(cx + 20, cy - 26, `+${SELF_INK.killGain} أسود`, '#cbd5e1', 0.65, 11.5);
  sfx('kill');
  if (e.type === 'brute') {
    S.impactFlash = 0.42;
    spawnDamageText(cx, cy - 38, 'هُزم الحارس!', '#fbbf24', 1.6, 23);
    spawnStar(cx - 22, cy - 20, '#fbbf24', 12);
    spawnStar(cx + 20, cy - 32, '#fbbf24', 9);
  }
  addFocus(e.type === 'crawler' ? 4 : 6);
  if (stageGateMode() === 'clearAll' && S.enemiesAlive === 0 && !S.gateOpen) openGate();
}

// Optional level field gateMode (task 02): 'clearAll' (default) waits for every
// enemy, 'event' waits for the openGate event action, 'alwaysOpen' opens at once.
function gateModeFor(level) {
  const mode = level && level.gateMode;
  return mode === 'alwaysOpen' || mode === 'event' ? mode : 'clearAll';
}

function stageGateMode() {
  return gateModeFor(typeof LEVEL !== 'undefined' ? LEVEL : null);
}

function gateStartsOpen() {
  const mode = stageGateMode();
  if (mode === 'alwaysOpen') return true;
  if (mode === 'event') return false;
  return S.enemiesTotal === 0;
}

function openGate() {
  S.gateOpen = true; S.gateOpenTime = S.time;
  const gx = GATE.x, gy = 380;
  spawnBurst(gx, gy, '#a78bfa', 26, 360);
  spawnBurst(gx, gy, '#fbbf24', 14, 260);
  spawnRing(gx, gy, '#fbbf24', 20, 170);
  spawnRing(gx, gy, '#a78bfa', 10, 110);
  addShake(8); S.impactFlash = 0.3;
  S.toast = { text: 'فُتحت البوابة! الطريق إلى النهاية', t: 0 };
  sfx('gate');
}

// ---------- hero update ----------
function updateHero(dt) {
  const p = S.hero;
  p.animTime += dt;
  p.invuln = Math.max(0, p.invuln - dt);
  p.dashCooldown = Math.max(0, p.dashCooldown - dt);
  p.specialCooldown = Math.max(0, p.specialCooldown - dt);
  p.comboTimer = Math.max(0, p.comboTimer - dt);
  p.coyote = Math.max(0, p.coyote - dt);
  p.jumpBuffer = Math.max(0, p.jumpBuffer - dt);
  p.dropTimer = Math.max(0, p.dropTimer - dt);
  p.landTimer = Math.max(0, p.landTimer - dt);
  p.flipTime = Math.max(0, p.flipTime - dt);
  for (const g of p.ghosts) g.life -= dt;
  p.ghosts = p.ghosts.filter((g) => g.life > 0);

  const intent = heroBrain(dt);
  if (S.inputOverride) {
    const input = S.inputOverride;
    S.inputOverride = null;
    const dir = (input.right ? 1 : 0) + (input.left ? -1 : 0);
    intent.moveDir = dir;
    intent.jump = Boolean(input.jump);
    intent.attack = Boolean(input.attack);
    intent.dash = Boolean(input.dash);
    intent.drop = Boolean(input.drop);
    intent.spin = false;
  }
  const moveDir = intent.moveDir;
  if (S.stealthOn) { intent.attack = false; intent.spin = false; }
  if (intent.jump) p.jumpBuffer = HERO.jumpBuffer;
  if (intent.attack) p.attackBuffer = true;

  if (intent.drop && p.onGround && p.groundOneWay && !p.groundMover) {
    p.dropTimer = 0.28; p.onGround = false; p.groundOneWay = null; p.groundMover = null;
    p.y += 4; p.vy = 95;
  }

  if (intent.dash && p.state !== 'hurt' && p.state !== 'dash' && p.state !== 'spin' && p.dashCooldown <= 0) {
    startDash(p, intent.dashDir);
  }

  if (intent.spin && p.state !== 'hurt' && p.state !== 'dash' && p.state !== 'spin') {
    if (p.focus >= HERO.specialCost && p.specialCooldown <= 0) {
      p.focus -= HERO.specialCost; p.specialCooldown = HERO.specialCooldown;
      p.state = 'spin'; p.stateTime = 0;
      p.spinHitSet = new Set(); p.spinCrateSet = new Set(); p.spinProjSet = new Set();
      p.attackBuffer = false; p.comboTimer = 0; p.flipTime = 0;
      p.invuln = Math.max(p.invuln, HERO.specialTime + 0.06);
      p.vx *= 0.25;
      if (!p.onGround) p.vy = Math.min(p.vy, -40);
      spawnRing(p.x, p.y - 44, '#fbbf24', 20, 104);
      addShake(3.5); sfx('spin');
    }
  }

  if (p.state === 'hurt') {
    p.stateTime += dt; p.vx *= Math.pow(0.02, dt);
    if (p.stateTime >= HERO.hurtTime) { p.state = p.onGround ? 'idle' : 'air'; p.stateTime = 0; }
  } else if (p.state === 'dash') {
    p.stateTime += dt;
    p.vx = p.dashDir * HERO.dashSpeed; p.vy = 0;
    p.dashGhostTimer -= dt;
    if (p.dashGhostTimer <= 0) { p.dashGhostTimer = 0.022; pushGhost(p, '#38bdf8'); }
    if (p.stateTime >= HERO.dashTime) { p.state = p.onGround ? 'idle' : 'air'; p.stateTime = 0; p.vx = p.dashDir * HERO.speed; }
  } else if (p.state === 'spin') {
    p.stateTime += dt; p.vx *= Math.pow(0.002, dt);
    p.dashGhostTimer -= dt;
    if (p.dashGhostTimer <= 0) { p.dashGhostTimer = 0.04; pushGhost(p, '#fbbf24'); }
    applySpinHits();
    if (p.stateTime >= HERO.specialTime) { p.state = p.onGround ? 'idle' : 'air'; p.stateTime = 0; }
  } else if (p.state === 'attack') {
    const def = ATTACKS[p.attackIndex];
    p.stateTime += dt; p.vx *= Math.pow(0.0006, dt);
    const k = p.stateTime / def.dur;
    if (k >= def.windup * 0.78 && k <= def.strike + 0.12) applyAttackHits(p.attackHitSet, p.attackCrateSet, p.attackProjSet);
    if (p.attackBuffer && k >= 0.62 && p.onGround && p.attackIndex < 2) startAttack(p, p.attackIndex + 1);
    else if (p.stateTime >= def.dur) {
      const finished = p.attackIndex;
      p.comboNext = finished < 2 ? finished + 1 : 0;
      p.comboTimer = HERO.comboWindow;
      p.state = p.onGround ? 'idle' : 'air'; p.stateTime = 0;
      if (p.attackBuffer && p.onGround) startAttack(p, p.comboNext);
      else if (p.attackBuffer && !p.onGround && !p.airAttackUsed) startAttack(p, 3);
    }
  } else {
    const accel = p.onGround ? HERO.accel : HERO.airAccel;
    if (moveDir !== 0) {
      const speedCap = S.stealthOn ? HERO.speed * DICT.stealthSpeed : (heroWaterPool(p) ? SIG.swimSpeed : HERO.speed);
      p.vx += moveDir * accel * dt;
      p.vx = clamp(p.vx, -speedCap, speedCap);
      p.facing = moveDir;
    } else {
      const fr = (p.onGround ? HERO.friction : HERO.airAccel * 0.5) * dt;
      if (Math.abs(p.vx) <= fr) p.vx = 0; else p.vx -= Math.sign(p.vx) * fr;
    }
    if (p.jumpBuffer > 0 && heroWaterPool(p)) { p.vy = -SIG.swimUp; p.jumpBuffer = 0; p.onGround = false; }
    else if (p.jumpBuffer > 0) {
      if (p.onGround || p.coyote > 0) {
        p.vy = -HERO.jumpVel;
        p.onGround = false; p.groundMover = null; p.groundOneWay = null;
        p.coyote = 0; p.jumpBuffer = 0;
        triggerSquash(p, 0.86, 1.18);
        spawnDust(p.x, p.y - 3, 5, 0);
        spawnRing(p.x, p.y - 3, '#93c5fd', 6, 28);
        sfx('jump');
      } else if (p.airJumps > 0) {
        p.airJumps -= 1; p.vy = -HERO.doubleJumpVel;
        p.jumpBuffer = 0; p.flipTime = p.flipDur; p.airAttackUsed = false;
        triggerSquash(p, 0.88, 1.16);
        spawnRing(p.x, p.y - 8, '#38bdf8', 9, 48);
        spawnDust(p.x, p.y - 6, 4, 0);
        sfx('doubleJump');
      }
    }
    if (p.attackBuffer) {
      if (p.onGround) startAttack(p, p.comboTimer > 0 ? p.comboNext : 0);
      else if (!p.airAttackUsed) startAttack(p, 3);
      else p.attackBuffer = false;
    }
  }
  moveHero(dt);
  signatureWaterClamp(p);
  if (p.state === 'idle' || p.state === 'run' || p.state === 'air') {
    if (!p.onGround) {
      if (p.state !== 'air') { p.state = 'air'; p.stateTime = 0; }
    } else if (Math.abs(p.vx) > 24) {
      if (p.state !== 'run') { p.state = 'run'; p.stateTime = 0; }
      p.runPhase += dt * (7.2 + Math.abs(p.vx) * 0.042);
    } else if (p.state !== 'idle') {
      p.state = 'idle'; p.stateTime = 0;
    }
  }
  updateHeroAnimation(p, dt);
  if (p.y > WORLD.killY) { handlePitFall(); return; }
  if (p.state !== 'dead') {
    for (const sp of SPIKES) {
      if (p.x > sp.x1 - 6 && p.x < sp.x2 + 6 && p.y > WORLD.floorY - 12) {
        const mid = (sp.x1 + sp.x2) / 2;
        if (hurtHero(14, p.x < mid ? -1 : 1, { up: -430, knock: 240 })) break;
      }
    }
  }
}
function getSolids() {
  const out = [];
  if (!S.gateOpen) out.push({ x: GATE.x - GATE.w / 2 + 6, y: GATE.top, w: GATE.w - 12, h: WORLD.floorY - GATE.top });
  for (const c of S.crates) if (!c.dead) out.push({ x: c.x - CRATE_SIZE / 2, y: c.y - CRATE_SIZE, w: CRATE_SIZE, h: CRATE_SIZE });
  for (const d of getDoorSolids()) out.push(d);
  return out;
}
function moveHero(dt) {
  const p = S.hero;
  if (p.state === 'dead') return;
  const prevY = p.y;
  if (p.onGround && p.groundMover) p.x += p.groundMover.dx;
  applyHeroVertical(p, dt);

  p.x += p.vx * dt;
  for (const r of getSolids()) {
    if (p.y > r.y + 5 && p.y - HERO.bodyTop < r.y + r.h) {
      const half = HERO.halfW;
      if (p.vx > 0 && p.x + half > r.x && p.x - half < r.x) { p.x = r.x - half; p.vx = 0; }
      else if (p.vx < 0 && p.x - half < r.x + r.w && p.x + half > r.x + r.w) { p.x = r.x + r.w + half; p.vx = 0; }
    }
  }
  p.x = clamp(p.x, 14, WORLD.width - 14);

  // Walk on the drawn path itself: the feet follow the interpolated height.
  if (p.onGround && p.groundOneWay && p.groundOneWay.pts) {
    const sy = bridgeYAt(p.groundOneWay, p.x);
    if (Math.abs(p.y - sy) < 30) p.y = sy;
    else { p.onGround = false; p.groundOneWay = null; }
  }

  const wasGround = p.onGround, fallSpeed = p.vy;
  p.y += p.vy * dt;

  let landed = false, landMover = null, landOneWay = null, landY = Infinity;
  if (p.vy >= 0) {
    for (const seg of GROUND) {
      if (p.x >= seg.x1 - 8 && p.x <= seg.x2 + 8 && prevY <= WORLD.floorY + 2 && p.y >= WORLD.floorY) {
        if (WORLD.floorY < landY) { landY = WORLD.floorY; landed = true; landMover = null; landOneWay = null; }
      }
    }
    if (p.dropTimer <= 0) {
      for (const pl of PLATFORMS) {
        if (p.x >= pl.x - 6 && p.x <= pl.x + pl.w + 6 && prevY <= pl.y + 2 && p.y >= pl.y) {
          if (pl.y < landY) { landY = pl.y; landed = true; landMover = null; landOneWay = pl; }
        }
      }
      for (const mv of S.moversPos) {
        if (p.x >= mv.x1 - 6 && p.x <= mv.x2 + 6 && prevY <= mv.y + 2 && p.y >= mv.y) {
          if (mv.y < landY) { landY = mv.y; landed = true; landMover = mv; landOneWay = null; }
        }
      }
      for (const el of S.elements) {
        if (el.type !== 'bridge' || el.collapsed) continue;
        const by = el.y;
        if (p.x >= el.x - 6 && p.x <= el.x + el.w + 6 && prevY <= by + 2 && p.y >= by) {
          if (by < landY) { landY = by; landed = true; landMover = null; landOneWay = el; }
        }
      }
      for (const b of S.bridges) {
        const by = bridgeYAt(b, p.x);
        if (p.x >= b.x - 6 && p.x <= b.x + b.w + 6 && prevY <= by + 2 && p.y >= by) {
          if (by < landY) { landY = by; landed = true; landMover = null; landOneWay = b; }
        }
      }
    }
  }
  if (landed) {
    p.y = landY; p.vy = 0; p.onGround = true; p.groundMover = landMover; p.groundOneWay = landOneWay;
    if (!wasGround) onHeroLand(p, fallSpeed);
  } else if (p.onGround) {
    p.onGround = false; p.groundMover = null; p.groundOneWay = null;
    if (p.vy >= 0) p.coyote = HERO.coyote;
  }
}

