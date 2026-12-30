'use strict';

// Task 22 signature mechanics: stealth vision cones and alert, shadow, glider
// and wind currents, diving breath and shield, water reactions, lightning
// sword in water, door markers and direction arrows. Every value lives in
// data.js (SIG, WINDS, REACTIONS); triggers come from the reaction table.
// Plain script: globals are shared with the rest of stage-v2.

function spawnWindCurrents() {
  return WINDS.map((w, i) => ({
    id: w.id || `wind-${i + 1}`, x: w.x, y: w.y, r: w.r || DICT.windRadius,
    vx: w.vx || 0, vy: w.vy || 0,
  }));
}

function waterTopOf(pool) {
  return Number.isFinite(pool.top) ? pool.top : WORLD.floorY;
}

function waterDepthOf(pool) {
  return Number.isFinite(pool.depth) ? pool.depth : 70;
}

// The pool that holds the hero's feet, or null when he is dry.
function heroWaterPool(p) {
  if (!p || p.state === 'dead') return null;
  const pool = poolAt(p.x);
  if (!pool) return null;
  const top = waterTopOf(pool);
  const bottom = top + waterDepthOf(pool);
  if (p.y < top - 2 || p.y > bottom + 24) return null;
  return pool;
}

// Vertical physics hook used by moveHero: lighter gravity and drag in water,
// glider slow fall in air.
function applyHeroVertical(p, dt) {
  if (p.state === 'dash') { p.vy = 0; return; }
  const gScale = p.state === 'spin' ? (p.onGround ? 0 : 0.35) : 1;
  const pool = heroWaterPool(p);
  if (pool && p.y >= waterTopOf(pool) - 4) {
    if (p.diveT > 0) p.diveT = Math.max(0, p.diveT - dt);
    p.vy += WORLD.gravity * dt * gScale * SIG.waterGravity;
    if (p.vy > SIG.sinkSpeed && !(p.diveT > 0)) p.vy = SIG.sinkSpeed;
    p.vx *= Math.pow(SIG.waterDrag, dt);
    return;
  }
  p.vy += WORLD.gravity * dt * gScale;
  if (S.glider && S.glider.life > 0 && p.vy > 0) p.vy -= WORLD.gravity * dt * gScale * (1 - DICT.gliderFall);
  if (p.vy > WORLD.maxFall) p.vy = WORLD.maxFall;
  if (p.state === 'air' && !(p.jumpHoldT > 0) && p.vy < -330) p.vy = -330;
}

// The pool bottom acts as a floor below the water surface.
function signatureWaterClamp(p) {
  const pool = heroWaterPool(p);
  if (!pool) return;
  const bottom = waterTopOf(pool) + waterDepthOf(pool);
  if (p.y > bottom) {
    p.y = bottom;
    if (p.vy > 0) p.vy = 0;
    p.onGround = true; p.groundMover = null; p.groundOneWay = null;
  }
}

// Enemy vision: in stealth only a cone in the enemy facing direction sees the
// hero, and the shadow hides him completely.
function signatureEnemySees(e, p) {
  if (!p || p.state === 'dead' || (S.shadowT || 0) > 0) return false;
  const type = ENEMY_TYPES[e.type] || { height: 70 };
  const ex = e.x, ey = e.y - type.height * 0.55;
  const px = p.x, py = p.y - 44;
  const dx = px - ex, dy = py - ey;
  const d = Math.hypot(dx, dy);
  if (d > SIG.visionRange) return false;
  if (d < SIG.visionNear) return true;
  const fx = (e.facing || 1) >= 0 ? 1 : -1;
  const cosHalf = Math.cos(SIG.visionHalf);
  return (dx * fx) / d >= cosHalf && Math.abs(dy) < SIG.visionRange * SIG.visionHeight;
}

// Stealth alert: only enemies with a clear sight cone raise the alarm.
function signatureUpdateAlert(dt, p) {
  S.heroSpotted = false;
  const stealth = Boolean(S.stealthOn && !((S.shadowT || 0) > 0));
  let anyAlert = false;
  for (const e of S.enemies) {
    if (e.gone || e.state === 'dead') { e.alertT = 0; e.seesHero = false; continue; }
    const sees = stealth && signatureEnemySees(e, p);
    e.seesHero = sees;
    if (sees) {
      if (!((e.alertT || 0) > 0)) addShake(2.2);
      e.alertT = SIG.alertTime;
    } else if (e.alertT > 0) {
      e.alertT = Math.max(0, e.alertT - dt);
    }
    if (e.alertT > 0) { S.heroSpotted = true; anyAlert = true; }
  }
  S.alert = stealth && anyAlert;
}

// Wind pushes enemy projectiles, lifts the glider and spreads fire.
function signatureWindZone(w, dt, p) {
  for (const pr of S.projectiles) {
    if (pr.dead || pr.fromHero) continue;
    if (Math.hypot(pr.x - w.x, pr.y - w.y) <= w.r) {
      pr.vx += w.vx * dt; pr.vy += w.vy * dt;
    }
  }
  if (p && p.state !== 'dead' && Math.hypot(p.x - w.x, (p.y - 40) - w.y) <= w.r) {
    if (S.glider && S.glider.life > 0) {
      const lift = w.vy < 0 ? w.vy * SIG.liftShare : -SIG.liftShare * 120;
      p.vy = Math.min(p.vy, lift);
      p.onGround = false; p.groundMover = null; p.groundOneWay = null;
    } else if (w.vx) {
      p.vx += w.vx * dt * SIG.liftShare;
    }
  }
  if (typeof reactionThen === 'function' && reactionThen({ spell: 'wind', tag: 'burning' }) === 'spread') {
    for (const el of S.elements) {
      if (el.type !== 'flammable' || !el.burning) continue;
      if (Math.hypot(el.x - w.x, el.y - 20 - w.y) <= w.r + 30) igniteElements(el.x, el.y, w.r);
    }
  }
}

// Water puts fire out when the reaction table says so.
function signatureWaterReactions() {
  const extinguish = typeof reactionThen === 'function'
    && reactionThen({ tag: 'burning', on: 'wet' }) === 'extinguish';
  if (!extinguish) return;
  for (const fire of S.fires) {
    const pool = poolAt(fire.x);
    if (pool && fire.y >= waterTopOf(pool) - 12) fire.life = 0;
  }
  for (const el of S.elements) {
    if (el.type !== 'flammable' || !el.burning) continue;
    const pool = poolAt(el.x);
    if (pool && el.y >= waterTopOf(pool) - 12) { el.burning = false; el.burnT = 0; el.burnTick = undefined; }
  }
}

// Breath meter: drains under water unless a self shield holds it, and refills
// in air. At zero the hero takes drowning damage on each tick.
function signatureUpdateBreath(dt, p) {
  const pool = heroWaterPool(p);
  S.diving = Boolean(pool && p.y > waterTopOf(pool) + 8);
  if (p.state === 'dead') return;
  if (pool) {
    applyTag(p, 'wet');
    if (p.shieldT > 0 || p.shieldHits > 0) return;
    S.swimAir = Math.max(0, S.swimAir - SIG.breathDrain * dt);
    if (S.swimAir <= 0) {
      S.drownTick -= dt;
      if (S.drownTick <= 0) {
        S.drownTick = SIG.drownTick;
        hurtHero(SIG.drownDamage, p.facing >= 0 ? -1 : 1, { shake: 5 });
      }
    } else S.drownTick = SIG.drownTick;
  } else {
    S.swimAir = Math.min(SIG.breathMax, S.swimAir + SIG.breathRefill * dt);
    S.drownTick = SIG.drownTick;
    if (p.tags) delete p.tags.wet;
  }
}

// Lightning sword in water doubles its hit through the reaction table.
function signatureEnemyDamageMul(e, opts) {
  if (!opts || opts.weapon !== 'sword' || opts.charge !== 'electrified') return 1;
  if (!isEnemyInWater(e)) return 1;
  const shock = typeof reactionThen === 'function'
    && reactionThen({ tag: 'electrified', on: 'wet' }) === 'shock'
    && reactionThen({ material: 'conductive', tag: 'electrified' }) === 'shock';
  if (!shock) return 1;
  applyTag(e, 'wet'); applyTag(e, 'electrified');
  return SIG.swordWaterMul;
}

function updateSignature(dt) {
  const p = S.hero;
  if (!p) return;
  for (const e of S.enemies) {
    if (e.gone || e.state === 'dead') continue;
    if (isEnemyInWater(e)) applyTag(e, 'wet');
  }
  signatureUpdateBreath(dt, p);
  signatureUpdateAlert(dt, p);
  for (const c of S.windCurrents || []) signatureWindZone(c, dt, p);
  for (const w of S.winds || []) signatureWindZone({ x: w.x, y: w.y, r: w.r, vx: 0, vy: -DICT.windLift }, dt, p);
  signatureWaterReactions();
}

// Vision cones, alert marks, wind currents and the breath meter. Visual only.
function drawSignatureOverlay(ctx, state) {
  for (const c of state.windCurrents || []) {
    ctx.save();
    ctx.strokeStyle = 'rgba(125,211,252,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
    ctx.stroke();
    const dir = c.vy < 0 ? -1 : 1;
    for (let i = -1; i <= 1; i++) {
      const ox = c.x + i * c.r * 0.35 + Math.sin(state.time * 2 + i) * 8;
      const oy = c.y + dir * (10 + ((state.time * 60) % 40));
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(ox, oy + dir * 26);
      ctx.stroke();
    }
    ctx.restore();
  }
  for (const w of state.winds || []) {
    ctx.save();
    ctx.strokeStyle = 'rgba(196,181,253,0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(w.x, w.y, w.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  if (state.stealthOn) {
    for (const e of state.enemies || []) {
      if (e.gone || e.state === 'dead') continue;
      const type = ENEMY_TYPES[e.type] || { height: 70 };
      const ex = e.x, ey = e.y - type.height * 0.55;
      const fx = (e.facing || 1) >= 0 ? 1 : -1;
      const alert = (e.alertT || 0) > 0;
      ctx.save();
      ctx.fillStyle = alert ? 'rgba(248,113,113,0.22)' : 'rgba(251,191,36,0.14)';
      ctx.beginPath();
      ctx.moveTo(ex, ey);
      const half = SIG.visionHalf;
      const top = -half, bot = half;
      ctx.arc(ex, ey, SIG.visionRange, fx > 0 ? top : Math.PI - half, fx > 0 ? bot : Math.PI + half);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      if (alert) {
        ctx.save();
        ctx.fillStyle = '#fca5a5';
        ctx.font = 'bold 22px sans-serif';
        ctx.fillText('!', ex - 4, ey - type.height * 0.6 - 10);
        ctx.restore();
      }
    }
  }
  const hero = state.hero;
  if (hero && state.inWater) {
    ctx.save();
    ctx.fillStyle = 'rgba(15,23,42,0.55)';
    ctx.fillRect(hero.x - 26, hero.y - 118, 52, 8);
    ctx.fillStyle = state.shield > 0 ? '#38bdf8' : '#a5f3fc';
    const k = Math.max(0, Math.min(1, state.swimAir / SIG.breathMax));
    ctx.fillRect(hero.x - 24, hero.y - 116, 48 * k, 4);
    ctx.restore();
  }
}
