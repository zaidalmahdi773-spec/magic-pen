'use strict';

// Camera, zone, goal, the frame loop, digest, debug API and boot.
// Split from stage.js (task 10). Plain script: globals are shared.

// ---------- camera, smooth zone transitions, goal ----------
function updateZone(dt, force) {
  const p = S.hero;
  if (!p) return;
  let idx = 0;
  for (let i = 0; i < ZONES.length; i++) if (p.x >= ZONES[i].x1) idx = i;
  if (idx !== S.zoneIndex || force) {
    S.prevZoneIndex = force ? idx : S.zoneIndex;
    S.zoneIndex = idx;
    S.zoneBlend = force ? 1 : 0;
    S.banner = { text: ZONES[idx].name, t: 0 };
    if (ZONES[idx].hint) S.toast = { text: ZONES[idx].hint, t: 0 };
  }
  if (S.zoneBlend < 1) S.zoneBlend = Math.min(1, S.zoneBlend + dt * CAMERA.zoneBlend);
}

function updateCamera(dt) {
  const p = S.hero;
  const target = clamp(p.x + p.facing * CAMERA.lead - VIEW.width * CAMERA.anchor, 0, WORLD.width - VIEW.width);
  const k = 1 - Math.exp(-dt * CAMERA.follow);
  S.camX += (target - S.camX) * k;
  S.camX = clamp(S.camX, 0, WORLD.width - VIEW.width);
}

function updateAmbient(dt) {
  S.shake = Math.max(0, S.shake - dt * AMBIENT.shakeDecay);
  S.shakeX = S.shake > 0.05 ? Math.sin(S.time * AMBIENT.shakeFreqX) * S.shake : 0;
  S.shakeY = S.shake > 0.05 ? Math.cos(S.time * AMBIENT.shakeFreqY) * S.shake * AMBIENT.shakeY : 0;
  S.hurtFlash = Math.max(0, S.hurtFlash - dt * AMBIENT.hurtFlash);
  S.impactFlash = Math.max(0, S.impactFlash - dt * AMBIENT.impactFlash);
  if (S.comboTimer > 0) {
    S.comboTimer -= dt;
    if (S.comboTimer <= 0) S.combo = 0;
  }
  if (S.comboPop > 0) S.comboPop = Math.max(0, S.comboPop - dt);
  if (S.toast) { S.toast.t += dt; if (S.toast.t > AMBIENT.toastTime) S.toast = null; }
  if (S.banner) { S.banner.t += dt; if (S.banner.t > AMBIENT.bannerTime) S.banner = null; }
}

function checkGoal() {
  const p = S.hero;
  if (S.gateOpen && p.x >= GOAL_X - 10) {
    S.status = 'won';
    // The black ink left at the end of the stage goes into the saved bank.
    S.bank += Math.floor(inkAmount('self'));
    saveBank();
    if (typeof shellRecordWin === 'function') shellRecordWin({ stars: computeStars() });
    if (typeof progressEvent === 'function') announceAchievements(progressEvent('win', { stars: computeStars() }));
    spawnRing(p.x, p.y - 44, '#fbbf24', 22, 170);
    spawnBurst(p.x, p.y - 44, '#fbbf24', 32, 390);
    spawnStar(p.x, p.y - 80, '#fbbf24', 13);
    spawnStar(p.x - 24, p.y - 60, '#60a5fa', 10);
    addShake(7); S.impactFlash = 0.4;
    S.stroke = null; S.strokePreview = null;
    sfx('win');
    showOverlay('won');
  }
}

function updateBuffs(dt) {
  if (S.buffs.power > 0) S.buffs.power = Math.max(0, S.buffs.power - dt);
  if (S.weapon) {
    S.weapon.life -= dt;
    if (S.weapon.chargeT > 0) S.weapon.chargeT = Math.max(0, S.weapon.chargeT - dt);
    if (S.weapon.life <= 0) S.weapon = null;
  }
  if (S.glider) { S.glider.life -= dt; if (S.glider.life <= 0) S.glider = null; }
  if (S.shadowT > 0) S.shadowT = Math.max(0, S.shadowT - dt);
}

function updatePlaying(dt) {
  S.elapsed += dt;
  updateBuffs(dt);
  updateMovers();
  updateMechanics(dt);
  updateHero(dt);
  updateSignature(dt);
  if (S.hero.state !== 'dead') {
    updateEnemies(dt);
    updateProjectiles(dt);
    updateWaves(dt);
    updateCrates(dt);
    updatePickups(dt);
    updateCheckpoints(dt);
    updateCamera(dt);
    updateZone(dt, false);
    if (S.status === 'playing') checkGoal();
  } else {
    updateCamera(dt);
  }
  updateStageEvents();
  updateParticles(dt);
}

function slowScale(breath) {
  const used = SLOW.breath - breath;
  if (used < SLOW.hold) return SLOW.min;
  const t = Math.min(1, (used - SLOW.hold) / SLOW.ramp);
  return SLOW.min + (1 - SLOW.min) * t;
}

function update(dt) {
  // Any shell screen pauses the simulation, including a menu-first start.
  if (typeof shellIsOpen === 'function' && shellIsOpen()) return;
  // While a drawing is live or held, the world starts at 0.15x and climbs back
  // to normal at the end of the four-second breath. Nothing else changes.
  const holding = S.status === 'playing' && Boolean(S.stroke || S.pending);
  let scale = 1;
  if (holding && S.breath > 0) {
    scale = slowScale(S.breath);
    S.breath = Math.max(0, S.breath - dt);
  } else if (!holding) {
    S.breath = Math.min(SLOW.breath, S.breath + (SLOW.breath / SLOW.refill) * dt);
  }
  const simDt = dt * scale;
  S.drawDt = dt;
  S.time += simDt;
  S.tick += 1;
  updateAmbient(dt);
  if (S.status === 'paused') return;
  // A page tracing holds the world still until the shape is traced 3 times.
  if (S.status === 'tracing') return;
  updateDraws(simDt);
  if (S.status === 'dead') { updateDeadHero(simDt); updateCamera(simDt); return; }
  if (S.status === 'won') { updateParticles(simDt); return; }
  if (S.hitStop > 0) { S.hitStop = Math.max(0, S.hitStop - dt); updateParticles(dt); return; }
  updatePlaying(simDt);
}

// ---------- rendering ----------
function render() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.clearRect(0, 0, VIEW.width, VIEW.height);
  drawBackground(ctx, S.camX, S.time, S);
  drawArtLayers(ctx, 'back', S);
  drawArtLayers(ctx, 'mid', S);
  drawNotebookLines(ctx, S);
  // A light dim while the player draws, so the ink stands out.
  if (S.stroke) {
    ctx.save();
    ctx.fillStyle = `rgba(15,23,42,${DRAW.dim})`;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.restore();
  }
  ctx.save();
  ctx.translate(-S.camX + S.shakeX, S.shakeY);
  drawWorld(ctx, S, S.camX);
  drawDarkZones(ctx, S);
  for (const pool of WATER) {
    if (pool.x2 < S.camX - 60 || pool.x1 > S.camX + VIEW.width + 60) continue;
    drawWater(ctx, pool, S.time);
  }
  for (const plate of S.plates) {
    if (S.visibility[plate.id] === false) continue;
    if (plate.x < S.camX - 80 || plate.x > S.camX + VIEW.width + 80) continue;
    drawPlate(ctx, plate, S.time);
  }
  for (const door of S.doors) {
    if (S.visibility[door.id] === false) continue;
    if (door.x < S.camX - 80 || door.x > S.camX + VIEW.width + 80) continue;
    drawDoor(ctx, door, S.time);
  }
  for (const rope of S.ropes) {
    if (S.visibility[rope.id] === false) continue;
    if (rope.x < S.camX - 80 || rope.x > S.camX + VIEW.width + 80) continue;
    drawRopeWeight(ctx, rope, S.time);
  }
  for (const pk of S.pickups) {
    if (pk.x < S.camX - 40 || pk.x > S.camX + VIEW.width + 40) continue;
    drawPickup(ctx, pk, S.time);
  }
  for (const pg of S.pages) {
    if (pg.taken) continue;
    if (pg.x < S.camX - 40 || pg.x > S.camX + VIEW.width + 40) continue;
    drawPage(ctx, pg, S.time);
  }
  for (const e of S.enemies) {
    if (e.x < S.camX - 140 || e.x > S.camX + VIEW.width + 140) continue;
    if (e.hidden) continue;
    if (e.type === 'shieldBearer') drawShieldBearerEnemy(ctx, e, S);
    else drawEnemy(ctx, e, S);
  }
  drawSignatureOverlay(ctx, S);
  drawHero(ctx, S.hero, S);
  drawShieldBubble(ctx, S);
  for (const pr of S.projectiles) drawOrb(ctx, pr);
  for (const w of S.waves) drawShockwave(ctx, w, S.time);
  drawToolDrawings(ctx, S);
  drawElements(ctx, S);
  drawArtLayers(ctx, 'front', S);
  drawParticles(ctx, S.particles);
  ctx.restore();
  drawSpeedLines(ctx, S);
  drawStroke(ctx, S);
  drawOffscreenIndicators(ctx, S);
  drawVignettes(ctx, S);
  drawHud(ctx, S);
}

// The world takes fixed steps of SIM_STEP (1/60 s). A frame adds its real time
// to an accumulator and runs as many whole steps as fit, then draws once. Slow
// frames drop extra time instead of piling up steps (SIM_MAX_STEPS).
function frame(timestamp) {
  requestAnimationFrame(frame);
  const dt = lastTimestamp ? Math.min(0.25, Math.max(0, (timestamp - lastTimestamp) / 1000)) : SIM_STEP;
  lastTimestamp = timestamp;
  simAccumulator += dt;
  let steps = 0;
  while (simAccumulator >= SIM_STEP && steps < SIM_MAX_STEPS) {
    update(SIM_STEP);
    simAccumulator -= SIM_STEP;
    steps += 1;
  }
  if (steps === SIM_MAX_STEPS) simAccumulator = 0;
  render();
  updateInkUi();
}

let lastTimestamp = 0;
let simAccumulator = 0;

// FNV-1a over the rounded state string, twice, for a 16-hex digest.
function fnv1a(text, seed) {
  let hash = seed >>> 0;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

function hex8(value) {
  return (value >>> 0).toString(16).padStart(8, '0');
}

function rounded(value) {
  return Number.isFinite(value) ? value.toFixed(6) : '0.000000';
}

function stageStateString() {
  const p = S.hero;
  const parts = [
    `seed:${S.seed}`, `t:${rounded(S.time)}`, `tick:${S.tick}`, S.status,
    `hero:${rounded(p.x)},${rounded(p.y)},${rounded(p.vx)},${rounded(p.vy)},${rounded(p.hp)},${rounded(S.ink)},${p.state},${p.facing},${p.focus}`,
    `ink:${INK_ORDER.map((id) => `${id}=${rounded(inkAmount(id))}`).join(',')}:${S.inkSelected}`,
    `e:${S.enemiesAlive}/${S.enemiesTotal}`, `k:${S.kills}`, `d:${S.deaths}`, `z:${S.zoneIndex}`, `g:${S.gateOpen ? 1 : 0}`,
  ];
  for (const e of S.enemies) {
    if (e.gone) continue;
    parts.push(`en:${e.id}:${e.type}:${rounded(e.x)}:${rounded(e.y)}:${rounded(e.hp)}:${e.state}`);
  }
  for (const b of S.bridges) {
    parts.push(`br:${rounded(b.x)}:${rounded(b.y)}:${rounded(b.w)}:${rounded(b.life)}:${(b.pts || []).map((pt) => `${rounded(pt.x)}/${rounded(pt.y)}`).join(',')}`);
  }
  for (const wl of S.walls) {
    parts.push(`wa:${rounded(wl.x)}:${rounded(wl.y2)}:${rounded(wl.h)}:${wl.hits}:${rounded(wl.life)}:${(wl.pts || []).length}`);
  }
  for (const r of S.rocks) parts.push(`rk:${rounded(r.x)}:${rounded(r.y)}:${rounded(r.r)}:${r.damage}`);
  for (const c of S.casts) parts.push(`cs:${c.kind}:${rounded(c.age)}`);
  for (const sl of S.slashes) parts.push(`sl:${rounded(sl.x1)}:${rounded(sl.y1)}:${rounded(sl.life)}`);
  for (const pr of S.projectiles) parts.push(`pr:${pr.id}:${rounded(pr.x)}:${rounded(pr.y)}:${pr.fromHero ? 1 : 0}`);
  for (const w of S.waves) parts.push(`wv:${w.id}:${rounded(w.x)}:${w.dir}`);
  if (LEVEL_ID !== 1) {
    for (const pl of S.plates) parts.push(`pl:${pl.id}:${pl.pressed ? 1 : 0}`);
    for (const d of S.doors) parts.push(`dr:${d.id}:${d.open ? 1 : 0}`);
    for (const rope of S.ropes) parts.push(`rp:${rope.id}:${rounded(rope.y)}:${rope.falling ? 1 : 0}:${rope.landed ? 1 : 0}`);
  }
  parts.push(`rng:${S.rng ? S.rng.getState() : 0}:${S.fxRng ? S.fxRng.getState() : 0}`);
  return parts.join('|');
}

function stageDigest() {
  const base = stageStateString();
  const a = fnv1a(base, 0x811c9dc5);
  const b = fnv1a(base, (0x811c9dc5 ^ 0x9e3779b9) >>> 0);
  return hex8(a) + hex8(b);
}

// Debug & testing API (JSON-safe, full precision).
window.__stage = {
  getState() {
    const p = S.hero;
    const bossEntity = S.enemies.find((e) => e.type === 'brute');
    return {
      status: S.status, seed: S.seed, time: S.time, elapsed: S.elapsed, tick: S.tick,
      zone: S.zoneIndex, camX: S.camX, gateOpen: S.gateOpen,
      enemiesAlive: S.enemiesAlive, enemiesTotal: S.enemiesTotal, kills: S.kills, deaths: S.deaths,
      checkpoint: S.checkpoint,
      finished: S.status === 'won',
      hero: {
        x: p.x, y: p.y, vx: p.vx, vy: p.vy, hp: p.hp, focus: p.focus, ink: S.ink,
        state: p.state, aiMode: p.aiMode, onGround: p.onGround, facing: p.facing,
        shieldHits: p.shieldHits, shield: p.shieldT, combo: S.combo,
      },
      enemies: S.enemies.filter((e) => e.state !== 'dead' && !e.gone).map((e) => ({
        id: e.id, type: e.type, x: e.x, y: e.y, hp: e.hp, state: e.state, enraged: e.enraged,
        alert: (e.alertT || 0) > 0, seesHero: Boolean(e.seesHero), facing: e.facing || 1,
      })),
      boss: bossEntity && bossEntity.state !== 'dead' && !bossEntity.gone
        ? { hp: bossEntity.hp, phase: bossEntity.enraged ? 2 : 1, enraged: bossEntity.enraged }
        : null,
      powers: {
        bridges: S.bridges.map((b) => ({ x: b.x, y: b.y, w: b.w, life: b.life, maxLife: b.maxLife, crossed: b.crossed, gold: b.gold })),
        walls: S.walls.map((w) => ({ id: w.id, x: w.x, y2: w.y2, h: w.h, hits: w.hits, life: w.life })),
        rocks: S.rocks.map((r) => ({ x: r.x, y: r.y, r: r.r, damage: r.damage })),
        casts: S.casts.map((c) => ({ kind: c.kind, age: c.age, gold: c.gold })),
        shields: p.shieldT > 0 ? [{ hits: p.shieldHits, life: p.shieldT }] : [],
        slashes: S.slashes.map((s) => ({ x1: s.x1, y1: s.y1, x2: s.x2, y2: s.y2, life: s.life })),
        bolts: S.bolts.map((b) => ({ x: b.x, y: b.y, chains: b.chains.length, life: b.life })),
      },
      stars: computeStars(),
      stats: {
        damageTaken: p.damageTaken, maxCombo: S.maxCombo, powerHits: S.powerHits,
        inkSpent: S.inkSpent || 0, time: S.elapsed, rank: computeRank(),
      },
      pending: S.pending ? {
        kind: S.pending.kind,
        label: S.pending.power ? S.pending.power.label : 'غير مفهوم',
        missing: S.pending.power ? (S.pending.power.missing || null) : null,
        rejected: Boolean(S.pending.power && S.pending.power.rejected === true),
        strokes: S.pending.strokes ? S.pending.strokes.length : 1,
        noNeed: Boolean(S.pending.power && S.pending.power.noNeed),
        ink: S.pending.power ? S.pending.power.ink : S.inkSelected,
        cost: S.pending.cost,
        noTarget: Boolean(S.pending.power && S.pending.power.noTarget),
      } : null,
      pickups: S.pickups.length, crates: S.crates.filter((c) => !c.dead).length,
      ink: S.ink, inks: { ...S.inks }, inkSelected: S.inkSelected, command: S.command,
      buffs: { power: S.buffs.power }, bank: S.bank, selfAtCheckpoint: S.selfAtCheckpoint,
      progress: typeof progressSnapshot === 'function' ? progressSnapshot() : null,
      trace: S.trace ? { id: S.trace.id, gesture: S.trace.gesture, reps: S.trace.reps, need: S.trace.need, misses: S.trace.misses } : null,
      pages: S.pages.filter((pg) => !pg.taken).length,
      secrets: S.secretsFound.slice(),
      eventsFired: S.stageEvents.filter((item) => item.fired > 0).map((item) => item.def.id),
      bridges: S.bridges.length, walls: S.walls.length, slashes: S.slashes.length,
      combo: S.combo, maxCombo: S.maxCombo, powerHits: S.powerHits,
      shield: p.shieldT, rng: S.rng ? S.rng.getState() : 0, fxRng: S.fxRng ? S.fxRng.getState() : 0,
      weapon: S.weapon ? { kind: S.weapon.kind, life: S.weapon.life, charge: S.weapon.charge, chargeT: S.weapon.chargeT } : null,
      glider: S.glider ? { life: S.glider.life } : null,
      winds: (S.winds || []).map((w) => ({ x: w.x, y: w.y, r: w.r, life: w.life })),
      shadow: S.shadowT, stealth: Boolean(S.stealthOn),
      spotted: Boolean(S.heroSpotted), alert: Boolean(S.alert), swimAir: S.swimAir,
      breathMax: SIG.breathMax, diving: Boolean(S.diving), inWater: Boolean(heroWaterPool(p)),
      direction: S.direction || null,
      windCurrents: (S.windCurrents || []).map((w) => ({ x: w.x, y: w.y, r: w.r, vx: w.vx, vy: w.vy })),
      doors: S.doors.map((d) => ({ id: d.id, x: d.x, open: d.open, drawable: d.drawable === true })),
    };
  },
  step(dt, input = null) {
    S.inputOverride = input || null;
    update(Number.isFinite(Number(dt)) ? Number(dt) : 0);
    return this.getState();
  },
  render() {
    render();
  },
  digest() {
    return stageDigest();
  },
  trace(points) {
    if (!Array.isArray(points)) return false;
    const clean = points
      .filter((pt) => pt && Number.isFinite(Number(pt.x)) && Number.isFinite(Number(pt.y)))
      .map((pt) => ({ x: Number(pt.x), y: Number(pt.y) }));
    return traceStroke(clean);
  },
  stroke(points, options = {}) {
    if (!Array.isArray(points) || points.length === 0) return { power: null, accepted: false, reason: 'empty' };
    const clean = [];
    for (const pt of points) {
      if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) continue;
      clean.push({ x: pt.x, y: pt.y });
    }
    if (clean.length < 3) return { power: null, accepted: false, reason: 'too_short' };
    const ink = options.ink || S.inkSelected;
    S.stroke = { points: [] };
    for (const pt of clean) addStrokePoint(pt);
    const stroke = S.stroke;
    S.stroke = null;
    S.strokePreview = null;
    const power = gateUnlearned(classifyStroke(stroke.points, buildStrokeContext(stroke.points), ink));
    updateInkUi();
    if (!power) return { power: null, ink, accepted: false, reason: 'unrecognized' };
    if (power.noTarget) return { power: power.kind, ink: power.ink, cost: 0, accepted: false, reason: 'no_target' };
    if (power.noNeed) return { power: power.kind, ink: power.ink, cost: 0, accepted: false, reason: 'no_need' };
    if (power.unlearned) return { power: power.kind, ink: power.ink, cost: 0, accepted: false, reason: 'unlearned' };
    const affordable = inkAmount(power.ink) >= power.cost;
    let accepted = false;
    if (options.commit !== false) accepted = castPower(power.kind, power) === true;
    return {
      power: power.kind, ink: power.ink, cost: power.cost, accepted,
      reason: accepted || options.commit === false ? null : (affordable ? 'no_target' : 'no_ink'),
    };
  },
  reset(seed) {
    createRngs(seed === undefined ? S.seed : seed);
    S.inputOverride = null;
    resetLevel();
    return S.seed;
  },
  teleport(x, y) {
    const p = S.hero;
    p.x = clamp(x, 20, WORLD.width - 20);
    p.y = y !== undefined ? y : WORLD.floorY;
    p.vx = 0; p.vy = 0; p.onGround = true; p.state = 'idle'; p.stateTime = 0;
    p.scarfA = makeScarfChain(p.x, p.y - 68, 8);
    p.scarfB = makeScarfChain(p.x, p.y - 68, 7);
    S.camX = clamp(p.x - VIEW.width * 0.42, 0, WORLD.width - VIEW.width);
  },
  command(name) {
    if (name === 'advance') name = 'forward';
    if (name === 'dir') return S.command;
    setCommand(name);
    return S.command;
  },
  drawPower(kind, x, y) {
    const p = S.hero;
    if (kind === 'shield') return castPower('shield', { x: p.x - S.camX, y: p.y - 46 });
    const worldX = x === undefined ? p.x + 80 : x;
    const sy = y === undefined ? WORLD.floorY - 20 : y;
    if (kind === 'wall') return castPower('wall', { x: worldX - S.camX, y1: sy - 110, y2: WORLD.floorY, h: 120 });
    if (kind === 'slash') return castPower('slash', { x: worldX - S.camX, y: sy, x1: worldX - S.camX - 75, y1: sy + 55, x2: worldX - S.camX + 75, y2: sy - 55 });
    return castPower(kind, { x: worldX - S.camX, y: sy, w: 150 });
  },
  // Debug helper: fill every ink to the same value.
  setInk(value) {
    const amount = clamp(Number(value) || 0, 0, INK.max);
    for (const id of INK_ORDER) S.inks[id] = amount;
    return S.ink;
  },
  selectInk(id) { return selectInk(id); },
  inks() { return { ...S.inks }; },
  killAll() { for (const e of S.enemies) if (e.state !== 'dead' && !e.gone) killEnemy(e, 1); },
  openGate() { if (!S.gateOpen) openGate(); },
};

// The level file and the registry are checked once at boot (task 11). A wrong
// file is refused with its errors instead of a half-built stage.
const LEVEL_ERRORS = typeof validateLevel === 'function'
  ? [...validateLevelRegistry(LEVELS, { levelIds: LEVEL_IDS }), ...validateLevel(LEVEL, {
    enemyTypes: Object.keys(ENEMY_TYPES),
    gestures: typeof DRAWING_ORDER !== 'undefined' ? DRAWING_ORDER : [],
    inks: INK_ORDER,
    levelIds: LEVEL_IDS,
  })]
  : [];

createRngs(getSeed(typeof location !== 'undefined' ? location.search : ''));
resetLevel();
readBank();
if (LEVEL_ERRORS.length) {
  if (typeof console !== 'undefined' && console.error) {
    console.error(`ملف المرحلة ${LEVEL_ID} غير صالح:\n${LEVEL_ERRORS.join('\n')}`);
  }
  if (typeof showLevelError === 'function') showLevelError(LEVEL_ERRORS);
} else {
  requestAnimationFrame(frame);
}
