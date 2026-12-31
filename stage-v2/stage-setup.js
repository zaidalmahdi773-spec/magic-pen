'use strict';

// Level setup, particles, scarf, movers, crates, pickups and checkpoints.
// Split from stage.js (task 10). Plain script: globals are shared.

// ---------- level setup ----------
function addShake(amount) {
  S.shake = Math.min(AMBIENT.shakeMax, Math.max(S.shake, amount));
}

function makeScarfChain(x, y, count = 8) {
  const nodes = [];
  for (let i = 0; i < count; i++) nodes.push({ x: x - i * 6, y: y + i * 1.5, ox: x - i * 6, oy: y + i * 1.5 });
  return nodes;
}

function createHero() {
  return {
    x: START.x, y: START.y, vx: 0, vy: 0, facing: 1, prevFacing: 1,
    hp: HERO.maxHp, focus: HERO.maxFocus, damageTaken: 0,
    state: 'idle', stateTime: 0, animTime: 0, runPhase: 0,
    onGround: true, groundMover: null, groundOneWay: null, dropTimer: 0,
    coyote: 0, jumpBuffer: 0, airJumps: 1, flipTime: 0, flipDur: 0.42,
    attackIndex: 0, attackBuffer: false, attackTime: 0,
    attackHitSet: null, attackCrateSet: null, attackProjSet: null,
    comboTimer: 0, comboNext: 0, airAttackUsed: false,
    dashCooldown: 0, dashDir: 1, dashGhostTimer: 0, airDashLeft: 1,
    specialCooldown: 0, spinHitSet: null, spinCrateSet: null, spinProjSet: null,
    invuln: 0, landTimer: 0, landDur: 0.14, landStrength: 0.5, ghosts: [],
    shieldT: 0, shieldHits: 0, jumpHoldT: 0, aiT: 0, stuckT: 0, waitHintT: 0,
    // Creative animation & AI fields:
    aiMode: 'forward', intentIcon: null, intentIconT: 0,
    displayPose: poseIdle(0, false),
    squashX: 1, squashY: 1, turnTimer: 0,
    blinkTimer: 2.5, lookX: 0.6, lookY: 0,
    scarfA: makeScarfChain(START.x, START.y - 68, 8),
    scarfB: makeScarfChain(START.x, START.y - 68, 7),
  };
}

function makeEnemy(sp, index, id) {
  // An enemy from a data file (task 14/19) may stand in enemySpawns directly.
  if (typeof ENEMY_KIND_BY_ID !== 'undefined' && ENEMY_KIND_BY_ID[sp.type] && typeof spawnKindEnemy === 'function') {
    const kindEnemy = spawnKindEnemy(sp.type, sp.x, sp.y, sp.tag);
    if (kindEnemy) {
      kindEnemy.id = id;
      if (Number.isFinite(sp.min)) kindEnemy.min = sp.min;
      if (Number.isFinite(sp.max)) kindEnemy.max = sp.max;
      return kindEnemy;
    }
  }
  const type = ENEMY_TYPES[sp.type];
  return {
    id, type: sp.type, label: type.name,
    x: sp.x, y: sp.y, baseY: sp.y, anchorX: sp.x, anchorY: sp.y,
    min: sp.min, max: sp.max, tag: sp.tag || null,
    vx: 0, vy: 0, facing: -1, hp: type.hp, maxHp: type.hp,
    state: 'idle', stateTime: 0, walkPhase: index * 1.3,
    cooldown: 0.35 + (index % 4) * 0.14, shootCooldown: 1.1 + (index % 3) * 0.45,
    hitFlash: 0, hpBarTimer: 0, deadTime: 0, gone: false,
    hitDone: false, aggro: false, phase: index * 1.7, patrolDir: index % 2 === 0 ? -1 : 1,
    enraged: false, shieldHits: type.shieldHits || 0,
  };
}

function spawnEnemies() {
  return ENEMY_SPAWNS.map((sp, i) => makeEnemy(sp, i, i + 1));
}

// ---------- combo & ground ink stains ----------
function registerCombo(amount = 1) {
  S.combo += amount;
  S.comboTimer = 3.2;
  S.comboPop = 0.2;
  if (S.combo > S.maxCombo) S.maxCombo = S.combo;
}

function addInkBonus(amount, x, y, text) {
  addInk('magic', amount);
  if (text) spawnDamageText(x, y, text, '#c4b5fd', 0.65, 12.5);
}

function spawnStain(x, y, color, r = 22) {
  const dots = [];
  const count = 4 + Math.floor(fxRand() * 4);
  for (let i = 0; i < count; i++) {
    dots.push({
      dx: (fxRand() - 0.5) * r * 2.2,
      dy: (fxRand() - 0.5) * 6,
      r: 3 + fxRand() * 5,
    });
  }
  S.stains.push({ x, y, color, r, dots, life: 16, maxLife: 16 });
  if (S.stains.length > 28) S.stains.shift();
}

// ---------- data-driven events (task 11) ----------
// The rules live in events.js; this section reads the level data and applies
// the actions to the live state.
function resetStageEvents() {
  S.stageEvents = (EVENTS || []).map((def) => ({ def, fired: 0 }));
  S.eventKeys = [];
  S.visibility = {};
  S.secretsFound = [];
}

function groupAliveCount(tag) {
  if (!tag) return S.enemies.filter((e) => !e.gone && e.state !== 'dead').length;
  return S.enemies.filter((e) => e.tag === tag && !e.gone && e.state !== 'dead').length;
}

function spawnEnemyGroup(name) {
  const list = ENEMY_GROUPS[name];
  if (!Array.isArray(list) || list.length === 0) return 0;
  let added = 0;
  let addedPlain = 0;
  let maxEnemyId = 0;
  for (const e of S.enemies) if (Number.isFinite(e.id) && e.id > maxEnemyId) maxEnemyId = e.id;
  if (S.nextId <= maxEnemyId) S.nextId = maxEnemyId + 1;
  for (const sp of list) {
    const kind = typeof ENEMY_KIND_BY_ID !== 'undefined' ? ENEMY_KIND_BY_ID[sp.type] : null;
    if (kind) {
      if (typeof spawnKindEnemy !== 'function') continue;
      const ke = spawnKindEnemy(sp.type, sp.x, sp.y, sp.tag);
      if (!ke) continue;
      if (Number.isFinite(sp.min)) ke.min = sp.min;
      if (Number.isFinite(sp.max)) ke.max = sp.max;
      added += 1;
      continue;
    }
    if (!ENEMY_TYPES[sp.type]) continue;
    const e = makeEnemy(sp, S.enemies.length, S.nextId++);
    S.enemies.push(e);
    S.enemiesTotal += 1;
    S.enemiesAlive += 1;
    spawnRing(e.x, e.y - 40, '#a78bfa', 12, 90);
    added += 1;
    addedPlain += 1;
  }
  if (addedPlain) sfx('summon');
  return added;
}

function runStageActions(actions) {
  for (const action of actions || []) {
    if (action.type === 'message') S.toast = { text: action.text, t: 0 };
    else if (action.type === 'openDoor' || action.type === 'closeDoor') {
      const door = S.doors.find((d) => d.id === action.door);
      if (door) door.open = action.type === 'openDoor';
    } else if (action.type === 'show' || action.type === 'hide') {
      S.visibility[action.target] = action.type === 'show';
    } else if (action.type === 'spawn') spawnEnemyGroup(action.group);
    else if (action.type === 'grantPage') {
      if (typeof progressLearnPage === 'function' && progressLearnPage(action.gesture)) {
        const drawing = typeof DRAWINGS !== 'undefined' ? DRAWINGS[action.gesture] : null;
        S.toast = { text: `تعلمت رسمة ${drawing ? drawing.label : action.gesture}`, t: 0 };
        if (S.trace && S.trace.gesture === action.gesture) S.trace = null;
      }
    } else if (action.type === 'element') setElement(action.id, action.on !== false);
    else if (action.type === 'openGate') { if (!S.gateOpen && typeof openGate === 'function') openGate(); }
    else if (action.type === 'goto') goToLevel(action.level);
  }
}

function updateStageEvents() {
  if (!S.hero) return;
  if (S.stageEvents.length) {
    const ctx = {
      heroX: S.hero.x, kills: S.kills, time: S.elapsed, keys: S.eventKeys,
      groupAlive: groupAliveCount,
      ink: (id) => inkAmount(id),
    };
    for (const item of S.stageEvents) {
      const ev = item.def;
      if (item.fired && ev.repeat !== true) continue;
      if (!eventTriggerHolds(ev.on, ctx)) continue;
      if (!eventIfHolds(ev.if, ctx)) continue;
      item.fired += 1;
      runStageActions(ev.do);
    }
  }
  S.eventKeys = [];
  // Hidden areas are session records: a toast names the secret once.
  for (const secret of SECRETS) {
    if (S.secretsFound.includes(secret.id)) continue;
    if (S.hero.x < secret.x1 || S.hero.x > secret.x2) continue;
    S.secretsFound.push(secret.id);
    S.toast = { text: `سر: ${secret.name}`, t: 0 };
  }
}

function spawnPickup(x, y, type, fixed, vx = 0) {
  S.pickups.push({
    id: S.nextId++, x, y, vx, vy: fixed ? 0 : -330,
    type, fixed, taken: false, landed: false, t: 0,
  });
}

function applyLevelInk() {
  const inkUp = typeof progressUpgrade === 'function' ? progressUpgrade('ink') : 0;
  S.inkCap = (LEVEL_INK.max || INK.max) + inkUp * 10;
  S.inkRegen = (LEVEL_INK.regen || INK.regen) + (typeof progressUpgrade === 'function' ? progressUpgrade('regen') * 0.8 : 0);
  if (LEVEL_INK.start !== undefined) {
    for (const id of INK_ORDER) if (INKS[id].refill !== false && inkIsUnlocked(id)) addInk(id, LEVEL_INK.start - inkAmount(id));
  }
  for (const grant of INK_GRANTS) addInk(grant.ink, grant.amount || 0);
  const selfUp = typeof progressUpgrade === 'function' ? progressUpgrade('selfStart') : 0;
  if (selfUp > 0) addInk('self', selfUp * 5);
}

function resetLevel() {
  resetInks();
  applyLevelInk();
  S.time = 0;
  S.tick = 0;
  S.deaths = 0;
  S.checkpoint = 0;
  S.nextId = 1;
  S.hero = createHero();
  S.enemies = spawnEnemies();
  S.enemiesTotal = S.enemies.length;
  S.enemiesAlive = S.enemies.length;
  S.kills = 0;
  S.crates = CRATES.map((c, i) => ({ id: i + 1, x: c.x, y: WORLD.floorY, drop: c.drop, hp: 2, hitFlash: 0, dead: false }));
  S.checkpoints = CHECKPOINTS.map(checkpointState);
  S.pickups = [];
  for (const pk of PICKUP_SPAWNS) spawnPickup(pk.x, pk.y, pk.type, true);
  // A page is only in the world while its drawing is still unknown.
  S.pages = PAGES
    .filter((pg) => typeof progressHasPage !== 'function' || !progressHasPage(pg.gesture))
    .map((pg) => ({ id: pg.id, gesture: pg.gesture, x: pg.x, y: pg.y, taken: false, t: 0 }));
  S.trace = null;
  resetStageEvents();
  S.projectiles = [];
  S.waves = [];
  S.particles = [];
  S.stains = [];
  S.respawn = { x: START.x, y: START.y };
  S.elapsed = 0;
  S.gateOpen = gateStartsOpen();
  S.gateOpenTime = -10;
  S.hurtFlash = 0;
  S.impactFlash = 0;
  S.hitStop = 0;
  S.shake = 0;
  S.deadOverlayShown = false;
  S.status = 'playing';
  S.camX = 0;
  S.zoneIndex = 0;
  S.prevZoneIndex = 0;
  S.zoneBlend = 1;
  S.banner = null;
  S.toast = null;
  S.selfAtCheckpoint = inkAmount('self');
  updateInkUi();
  S.command = 'forward';
  S.buffs.power = 0;
  S.weapon = null;
  S.glider = null;
  S.winds = [];
  S.windCurrents = typeof spawnWindCurrents === 'function' ? spawnWindCurrents() : [];
  S.shadowT = 0;
  S.stealthOn = false;
  S.heroSpotted = false;
  S.alert = false;
  S.swimAir = SIG.breathMax;
  S.diving = false;
  S.drownTick = SIG.drownTick;
  S.direction = null;
  S.bridges = [];
  S.walls = [];
  S.slashes = [];
  S.bolts = [];
  S.casts = [];
  S.rocks = [];
  // Tool ink state (task 12).
  S.arrows = [];
  S.bows = [];
  S.springs = [];
  S.fires = [];
  S.pendingBow = null;
  S.hookLine = null;
  S.mines = [];
  S.inkLock = null;
  S.order = null;
  S.plates = spawnPlates();
  S.doors = spawnDoors();
  S.ropes = spawnRopes();
  S.elements = setupElements();
  S.hints = {};
  S.inkSpent = 0;
  S.stroke = null;
  S.strokePreview = null;
  S.pending = null;
  S.pointerStart = null;
  S.breath = SLOW.breath;
  S.combo = 0;
  S.maxCombo = 0;
  S.comboTimer = 0;
  S.comboPop = 0;
  S.powerHits = 0;
  updateCommandUi();
  updateMovers();
  updateZone(0, true);
}

function placeHeroAtRespawn() {
  const p = S.hero;
  p.x = S.respawn.x; p.y = S.respawn.y;
  p.vx = 0; p.vy = 0;
  p.state = 'idle'; p.stateTime = 0;
  p.onGround = true; p.groundMover = null; p.groundOneWay = null;
  p.dropTimer = 0; p.coyote = 0; p.jumpBuffer = 0; p.flipTime = 0;
  p.attackBuffer = false; p.comboTimer = 0; p.ghosts = [];
  p.scarfA = makeScarfChain(p.x, p.y - 68, 8);
  p.scarfB = makeScarfChain(p.x, p.y - 68, 7);
  p.invuln = 1.3;
  S.camX = clamp(p.x - VIEW.width * 0.38, 0, WORLD.width - VIEW.width);
}

function respawnHero() {
  resetRopes();
  S.hero = createHero();
  placeHeroAtRespawn();
  // Death sends the black ink back to its value at the last checkpoint.
  if (S.inks) S.inks.self = S.selfAtCheckpoint;
  updateInkUi();
  S.status = 'playing';
  S.hurtFlash = 0; S.impactFlash = 0; S.hitStop = 0;
  S.deadOverlayShown = false;
  S.projectiles = []; S.waves = [];
}

// ---------- particles & juice ----------
function spawnParticle(pt) {
  if (S.particles.length > 760) return;
  S.particles.push(pt);
}

function spawnBurst(x, y, color, count, speed) {
  for (let i = 0; i < count; i++) {
    const a = fxRand() * Math.PI * 2;
    const v = speed * (0.35 + fxRand() * 0.75);
    spawnParticle({ type: 'dot', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, life: 0.3 + fxRand() * 0.35, maxLife: 0.65, size: 2 + fxRand() * 3.2, color, grav: 950 });
  }
}

function spawnSparks(x, y, color, count, dir) {
  for (let i = 0; i < count; i++) {
    const spread = (fxRand() - 0.5) * 2.4;
    const v = 180 + fxRand() * 260;
    spawnParticle({ type: 'spark', x, y, vx: Math.cos(spread) * v * dir, vy: Math.sin(spread) * v - 30, life: 0.14 + fxRand() * 0.12, maxLife: 0.26, size: 2.5, color, grav: 500 });
  }
}

function spawnDust(x, y, count, dir) {
  for (let i = 0; i < count; i++) {
    const a = (fxRand() - 0.5) * Math.PI * 0.9 - Math.PI / 2;
    const v = 40 + fxRand() * 80;
    spawnParticle({ type: 'dust', x: x + (fxRand() - 0.5) * 14, y: y - fxRand() * 4, vx: Math.cos(a) * v + dir * 50, vy: Math.sin(a) * v * 0.5 - 10, life: 0.3 + fxRand() * 0.2, maxLife: 0.5, size: 3 + fxRand() * 3, color: '#c9c3b6', grav: -20 });
  }
}

function spawnRing(x, y, color, size, grow) {
  spawnParticle({ type: 'ring', x, y, vx: 0, vy: 0, life: 0.32, maxLife: 0.32, size, grow: grow || 40, color, grav: 0 });
}

function spawnStar(x, y, color, size) {
  spawnParticle({ type: 'star', x, y, vx: (fxRand() - 0.5) * 120, vy: -60 - fxRand() * 90, life: 0.5, maxLife: 0.5, size, color, grav: 250, rot: fxRand() * 3 });
}

function spawnDamageText(x, y, text, color, life = 0.75, size = 16) {
  spawnParticle({ type: 'text', x, y, vx: 0, vy: -58, life, maxLife: life, text, color, size, grav: 0 });
}

// Ink splatter droplets for hits. Visual only, driven by fxRng.
function spawnInkSplatter(x, y, dir, count) {
  for (let i = 0; i < count; i++) {
    const v = 90 + fxRand() * 260;
    spawnParticle({
      type: 'dot', x, y, vx: dir * v * (0.35 + fxRand()) * (i % 2 ? 1 : -0.35),
      vy: -70 - fxRand() * 250, life: 0.45 + fxRand() * 0.5, maxLife: 0.95,
      size: 1.6 + fxRand() * 3.4, color: '#1c1917', grav: 1150,
    });
  }
  if (isOverGround(x)) spawnStain(x, WORLD.floorY, 'rgba(28,25,23,0.42)', 10 + count);
}

function spawnSlashSpark(x, y, dir) {
  spawnSparks(x, y, '#fde68a', 5, dir);
  spawnSparks(x, y, '#ffffff', 3, dir);
}

function updateParticles(dt) {
  for (const pt of S.particles) {
    pt.life -= dt;
    if (pt.type === 'ring' || pt.type === 'text') {
      pt.x += (pt.vx || 0) * dt; pt.y += (pt.vy || 0) * dt;
      continue;
    }
    pt.vy += (pt.grav || 0) * dt;
    pt.x += pt.vx * dt; pt.y += pt.vy * dt;
    if (pt.type === 'dust') {
      pt.vx *= Math.pow(0.1, dt); pt.vy *= Math.pow(0.1, dt);
    }
  }
  S.particles = S.particles.filter((pt) => pt.life > 0);
  for (const st of S.stains) st.life -= dt;
  S.stains = S.stains.filter((st) => st.life > 0);
}

function addFocus(n) {
  if (S.hero) S.hero.focus = Math.min(HERO.maxFocus, S.hero.focus + n);
}

function pushGhost(p, color) {
  if (p.ghosts.length > 14) p.ghosts.shift();
  p.ghosts.push({ x: p.x, y: p.y, facing: p.facing, pose: clonePose(heroPose(p, S)), color: color || '#60a5fa', life: 0.24, maxLife: 0.24 });
}

function triggerSquash(p, sx, sy) {
  p.squashX = sx;
  p.squashY = sy;
}

// ---------- Verlet physics scarf update ----------
function updateScarfChain(nodes, ax, ay, segLen, drag, windX, windY, grav, dt) {
  if (!nodes || !nodes.length) return;
  nodes[0].x = ax; nodes[0].y = ay;
  for (let i = 1; i < nodes.length; i++) {
    const n = nodes[i];
    const vx = (n.x - n.ox) * drag;
    const vy = (n.y - n.oy) * drag;
    n.ox = n.x; n.oy = n.y;
    n.x += vx + windX * dt;
    n.y += vy + (grav + windY * Math.sin(S.time * 9 + i * 0.9)) * dt;
  }
  for (let iter = 0; iter < 4; iter++) {
    nodes[0].x = ax; nodes[0].y = ay;
    for (let i = 0; i < nodes.length - 1; i++) {
      const a = nodes[i], b = nodes[i + 1];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 0.001;
      const diff = (d - segLen) / d;
      if (i === 0) {
        b.x -= dx * diff; b.y -= dy * diff;
      } else {
        a.x += dx * diff * 0.5; a.y += dy * diff * 0.5;
        b.x -= dx * diff * 0.5; b.y -= dy * diff * 0.5;
      }
    }
  }
}

function updateHeroAnimation(p, dt) {
  // Smooth pose blending.
  const target = computeTargetHeroPose(p, S);
  const blendRate = (p.state === 'dash' || p.state === 'hurt') ? 26 : (p.state === 'air' ? 14 : 16);
  const t = 1 - Math.exp(-blendRate * dt);
  if (!p.displayPose) p.displayPose = clonePose(target);
  else p.displayPose = mixPose(p.displayPose, target, t);

  // Spring squash & stretch back to (1, 1).
  const sqK = 1 - Math.exp(-14 * dt);
  p.squashX = lerp(p.squashX || 1, 1, sqK);
  p.squashY = lerp(p.squashY || 1, 1, sqK);

  // Blink cycle.
  p.blinkTimer -= dt;
  if (p.blinkTimer <= 0) p.blinkTimer = 2.6 + fxRand() * 2.8;

  // Turn skid detection when flipping run direction on ground!
  if (p.prevFacing !== p.facing) {
    if (p.onGround && Math.abs(p.vx) > 95) {
      p.turnTimer = 0.14;
      spawnDust(p.x, p.y - 2, 4, -p.facing);
    }
    p.prevFacing = p.facing;
  }
  if (p.turnTimer > 0) p.turnTimer = Math.max(0, p.turnTimer - dt);

  // Update Verlet dual-tail scarf attached to hero's neck joint!
  const sk = toCanvasJoints(buildSkeleton(heroPose(p, S), DIMS.hero), p.x, p.y, p.facing);
  const wind = -p.facing * 26 - p.vx * 0.28 + Math.sin(S.time * 2.8) * 14;
  updateScarfChain(p.scarfA, sk.neck.x, sk.neck.y + 1, 7.2, 0.88, wind, 24, 18, dt);
  updateScarfChain(p.scarfB, sk.neck.x - p.facing * 2, sk.neck.y + 3, 6.4, 0.86, wind * 0.82, 30, 26, dt);
}

// ---------- movers, crates, pickups, checkpoints ----------
function updateMovers() {
  if (S.moversPos.length !== MOVERS.length) {
    S.moversPos = MOVERS.map(() => ({ cx: 0, x1: 0, x2: 0, y: 0, dx: 0, prevCx: undefined }));
  }
  for (let i = 0; i < MOVERS.length; i++) {
    const m = MOVERS[i], pos = S.moversPos[i];
    const want = m.x + Math.sin(S.time * m.speed + m.phase) * m.amp;
    const cx = pos.stopped && pos.prevCx !== undefined ? pos.prevCx : want;
    pos.cx = cx; pos.x1 = cx - m.w / 2; pos.x2 = cx + m.w / 2; pos.y = m.y;
    pos.dx = pos.prevCx === undefined ? 0 : cx - pos.prevCx;
    pos.prevCx = cx;
  }
}

function updateCrates(dt) {
  for (const c of S.crates) {
    if (c.hitFlash > 0) c.hitFlash = Math.max(0, c.hitFlash - dt);
  }
}

function isOverGround(x) {
  for (const seg of GROUND) if (x >= seg.x1 && x <= seg.x2) return true;
  return false;
}

function updatePickups(dt) {
  const p = S.hero;
  for (const pk of S.pickups) {
    if (pk.taken) continue;
    pk.t += dt;
    if (!pk.fixed && !pk.landed) {
      pk.vy += 1500 * dt; pk.x += pk.vx * dt; pk.y += pk.vy * dt;
      if (pk.vy > 0 && pk.y >= WORLD.floorY - 14 && isOverGround(pk.x)) {
        pk.y = WORLD.floorY - 14; pk.vy = 0; pk.vx = 0; pk.landed = true;
        spawnDust(pk.x, pk.y + 8, 3, 0);
      } else if (pk.y > 650) pk.taken = true;
    }
    if (p.state === 'dead') continue;
    const dx = p.x - pk.x, dy = (p.y - 42) - pk.y;
    if (dx * dx + dy * dy < HERO.pickupRadius * HERO.pickupRadius) {
      if (pk.type === 'heart' && p.hp < HERO.maxHp) {
        p.hp = Math.min(HERO.maxHp, p.hp + 26);
        pk.taken = true;
        spawnDamageText(p.x, p.y - 98, '+26', '#86efac');
        spawnRing(pk.x, pk.y, '#22c55e', 8, 52);
        spawnBurst(pk.x, pk.y, '#ef4444', 9, 165);
        sfx('pickup');
      } else if (pk.type === 'black') {
        addInk('self', SELF_INK.dropGain);
        pk.taken = true;
        spawnDamageText(p.x, p.y - 98, `+${SELF_INK.dropGain} أسود`, '#cbd5e1');
        spawnRing(pk.x, pk.y, '#94a3b8', 10, 56);
        spawnBurst(pk.x, pk.y, '#0f172a', 12, 170);
        sfx('pickup');
      } else if (pk.type === 'ink' && (p.focus < HERO.maxFocus || S.ink < INK.max)) {
        p.focus = Math.min(HERO.maxFocus, p.focus + 28);
        for (const id of INK_ORDER) if (inkIsUnlocked(id) && INKS[id].refill !== false) addInk(id, INK.pickupInk);
        pk.taken = true;
        spawnDamageText(p.x, p.y - 98, `+${INK.pickupInk} حبر`, '#d8b4fe');
        spawnRing(pk.x, pk.y, '#a78bfa', 10, 56);
        spawnBurst(pk.x, pk.y, '#8b5cf6', 10, 170);
        sfx('pickup');
      }
    }
  }
  S.pickups = S.pickups.filter((pk) => !pk.taken);

  // Sketchbook pages: touching one stops the game and starts the tracing.
  if (S.status === 'playing' && !S.trace) {
    for (const pg of S.pages) {
      if (pg.taken) continue;
      const dx = p.x - pg.x, dy = (p.y - 42) - pg.y;
      if (dx * dx + dy * dy < HERO.pickupRadius * HERO.pickupRadius) {
        pg.taken = true;
        startTrace(pg);
        break;
      }
    }
  }
}

// A checkpoint is an x number on the floor, or { x, y? } on a platform.
function checkpointState(def, index) {
  const plain = typeof def === 'number' && Number.isFinite(def);
  const x = plain ? def : (def && Number.isFinite(def.x) ? def.x : 0);
  const y = !plain && def && Number.isFinite(def.y) ? def.y : WORLD.floorY;
  return { id: index + 1, x, y, active: false, flash: 0 };
}

function updateCheckpoints(dt) {
  const p = S.hero;
  for (const cp of S.checkpoints) {
    if (cp.flash > 0) cp.flash = Math.max(0, cp.flash - dt);
    const cpY = Number.isFinite(cp.y) ? cp.y : WORLD.floorY;
    if (!cp.active && p.state !== 'dead' && Math.abs(p.x - cp.x) < 38 && Math.abs(p.y - cpY) < 32) {
      cp.active = true; cp.flash = 0.6;
      S.respawn = { x: cp.x, y: cpY };
      S.checkpoint = cp.id;
      S.selfAtCheckpoint = inkAmount('self');
      S.toast = { text: 'نقطة حفظ! +15 حبر', t: 0 };
      for (const id of INK_ORDER) {
        if (id !== 'self' && inkIsUnlocked(id) && INKS[id].refill !== false) addInk(id, 15);
      }
      spawnRing(cp.x, cpY - 62, '#3b82f6', 14, 96);
      spawnStar(cp.x, cpY - 82, '#fbbf24', 10);
      spawnStar(cp.x - 16, cpY - 70, '#60a5fa', 7);
      sfx('checkpoint');
    }
  }
}

