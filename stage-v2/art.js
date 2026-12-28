'use strict';

// Pose/animation data, procedural paper texture, VFX, and all canvas drawing for "وادي الحبر".
// Pure rendering module: no gameplay state mutation.

// ---------- small math & color helpers ----------
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
function smooth(t) { t = clamp01(t); return t * t * (3 - 2 * t); }
function easeOutCubic(t) { t = clamp01(t); return 1 - (1 - t) * (1 - t) * (1 - t); }
function easeOutBack(t) {
  t = clamp01(t);
  const c1 = 1.70158, c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}
function easeInCubic(t) { t = clamp01(t); return t * t * t; }
function easeInOut(t) { t = clamp01(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
function hash01(n) { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function hexToRgba(hex, alpha) {
  if (!hex || hex[0] !== '#') return hex;
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${alpha})`;
}
function lerpHex(hexA, hexB, t) {
  t = clamp01(t);
  const a = hexToRgb(hexA), b = hexToRgb(hexB);
  const r = Math.round(lerp(a[0], b[0], t));
  const g = Math.round(lerp(a[1], b[1], t));
  const bl = Math.round(lerp(a[2], b[2], t));
  return `rgb(${r},${g},${bl})`;
}

// ---------- offscreen paper grain texture ----------
let paperPatternCache = null;
function getPaperPattern(ctx) {
  if (paperPatternCache !== null) return paperPatternCache;
  try {
    const c = document.createElement('canvas');
    c.width = 160; c.height = 160;
    const g = c.getContext('2d');
    const img = g.createImageData(160, 160);
    const d = img.data;
    for (let i = 0; i < 160 * 160; i++) {
      const n = hash01(i * 0.731 + 11.3);
      const v = n > 0.5 ? 255 : 195;
      const a = n > 0.86 ? 9 : n < 0.14 ? 7 : 0;
      const o = i * 4;
      d[o] = v; d[o + 1] = v - 6; d[o + 2] = v - 18; d[o + 3] = a;
    }
    g.putImageData(img, 0, 0);
    // Faint organic paper fibers
    g.strokeStyle = 'rgba(120,108,88,0.045)';
    g.lineWidth = 1;
    for (let i = 0; i < 24; i++) {
      const fx = hash01(i * 5.1) * 160;
      const fy = hash01(i * 9.7 + 3) * 160;
      const len = 10 + hash01(i * 2.3) * 18;
      const ang = hash01(i * 7.1) * Math.PI * 2;
      g.beginPath();
      g.moveTo(fx, fy);
      g.quadraticCurveTo(fx + Math.cos(ang) * len * 0.5 + 3, fy + Math.sin(ang) * len * 0.5 - 2, fx + Math.cos(ang) * len, fy + Math.sin(ang) * len);
      g.stroke();
    }
    paperPatternCache = ctx.createPattern(c, 'repeat') || false;
  } catch (e) {
    paperPatternCache = false;
  }
  return paperPatternCache;
}

// ---------- stick-figure dimensions ----------
const DIMS = Object.freeze({
  hero: { lw: 6.5, headR: 10.5, neck: 7, torso: 28, upper: 18, fore: 17, thigh: 20, shin: 20, shoulder: 4.5 },
  crawler: { lw: 5, headR: 8.5, neck: 6, torso: 21, upper: 13, fore: 13, thigh: 16, shin: 16, shoulder: 3 },
  thrower: { lw: 5, headR: 9, neck: 6, torso: 25, upper: 15, fore: 15, thigh: 18, shin: 18, shoulder: 3 },
  flyer: { lw: 5, headR: 8, neck: 5, torso: 20, upper: 13, fore: 12, thigh: 10, shin: 10, shoulder: 3 },
  brute: { lw: 9.5, headR: 13.5, neck: 8, torso: 39, upper: 24, fore: 23, thigh: 27, shin: 27, shoulder: 7.5 },
});

// ---------- poses ----------
const POSE_KEYS = ['hipX', 'hipY', 'torso', 'head', 'fUA', 'fFA', 'bUA', 'bFA', 'fTh', 'fSh', 'bTh', 'bSh', 'rot', 'sx', 'sy', 'bob'];

function P(o) {
  return Object.assign({
    hipX: 0, hipY: 40, torso: 0.08, head: 0,
    fUA: 0.28, fFA: 0.6, bUA: -0.2, bFA: 0.15,
    fTh: 0.16, fSh: 0.12, bTh: -0.14, bSh: -0.2,
    rot: 0, sx: 1, sy: 1, bob: 0, plant: true,
  }, o);
}

function clonePose(p) {
  const out = { plant: p.plant };
  for (const k of POSE_KEYS) out[k] = p[k];
  return out;
}

function mixPose(a, b, t) {
  const out = { plant: t < 0.5 ? a.plant : b.plant };
  for (const key of POSE_KEYS) out[key] = a[key] + (b[key] - a[key]) * t;
  return out;
}

function buildSkeleton(pose, d) {
  const down = (o, a, L) => ({ x: o.x + Math.sin(a) * L, y: o.y - Math.cos(a) * L });
  const up = (o, a, L) => ({ x: o.x + Math.sin(a) * L, y: o.y + Math.cos(a) * L });
  const sx = pose.sx, sy = pose.sy;
  const hip = { x: pose.hipX * sx, y: pose.hipY * sy };
  const neck = up(hip, pose.torso, d.torso * sy);
  const head = up(neck, pose.torso + pose.head, (d.neck + d.headR));
  const chest = up(hip, pose.torso, (d.torso - 3) * sy);
  const off = d.shoulder * sx;
  const shX = Math.cos(pose.torso) * off;
  const shY = -Math.sin(pose.torso) * off;
  const fShoulder = { x: chest.x + shX, y: chest.y + shY };
  const bShoulder = { x: chest.x - shX, y: chest.y - shY };
  const fElbow = down(fShoulder, pose.fUA, d.upper);
  const fHand = down(fElbow, pose.fFA, d.fore);
  const bElbow = down(bShoulder, pose.bUA, d.upper);
  const bHand = down(bElbow, pose.bFA, d.fore);
  const fKnee = down(hip, pose.fTh, d.thigh * sy);
  const fFoot = down(fKnee, pose.fSh, d.shin * sy);
  const bKnee = down(hip, pose.bTh, d.thigh * sy);
  const bFoot = down(bKnee, pose.bSh, d.shin * sy);
  const sk = { hip, neck, head, fShoulder, bShoulder, fElbow, fHand, bElbow, bHand, fKnee, fFoot, bKnee, bFoot };
  if (pose.rot) {
    const c = Math.cos(pose.rot), s = Math.sin(pose.rot);
    const px = hip.x, py = hip.y + d.torso * 0.45 * sy;
    for (const k in sk) {
      const x = sk[k].x - px, y = sk[k].y - py;
      sk[k] = { x: px + x * c - y * s, y: py + x * s + y * c };
    }
  }
  if (pose.plant) {
    const low = Math.min(sk.fFoot.y, sk.bFoot.y);
    if (isFinite(low)) {
      const dy = -low + (pose.bob || 0);
      for (const k in sk) sk[k].y += dy;
    }
  } else if (pose.bob) {
    for (const k in sk) sk[k].y += pose.bob;
  }
  return sk;
}

function toCanvasJoints(sk, x, y, facing) {
  const c = {};
  for (const k in sk) c[k] = { x: x + facing * sk[k].x, y: y - sk[k].y };
  return c;
}

// ---------- hero poses ----------
const LAND_POSE = P({ hipY: 30, torso: 0.42, head: -0.14, fUA: -0.75, fFA: -1.15, bUA: -0.95, bFA: -0.65, fTh: 0.68, fSh: 0.42, bTh: -0.62, bSh: -0.5, sx: 1.14, sy: 0.88 });
const SKID_POSE = P({ hipX: -4, hipY: 34, torso: -0.26, head: 0.16, fUA: -0.8, fFA: -1.2, bUA: 0.9, bFA: 1.35, fTh: 0.72, fSh: 0.56, bTh: -0.42, bSh: -0.22 });
const HURT_POSE = P({ torso: -0.44, head: 0.28, fUA: 1.95, fFA: 1.5, bUA: -1.65, bFA: -1.85, fTh: 0.55, fSh: 0.42, bTh: -0.5, bSh: -0.32 });
const DEAD_POSE = P({ hipY: 13, torso: 0.95, head: 0.45, fUA: 1.5, fFA: 1.2, bUA: 0.9, bFA: 1.3, fTh: 1.1, fSh: 0.3, bTh: 0.6, bSh: 1.3 });

function poseIdle(t, alert) {
  const rate = alert ? 4.2 : 2.3;
  const b = Math.sin(t * rate);
  if (alert) {
    // Combat-ready stance: sword raised diagonally forward.
    return P({
      hipY: 37.5 + b * 1.1, torso: 0.22 + b * 0.03, head: -0.08 + b * 0.015,
      fUA: 0.42 + b * 0.06, fFA: 1.48 + b * 0.08, bUA: -0.48 - b * 0.05, bFA: 0.18 + b * 0.06,
      fTh: 0.34, fSh: 0.24, bTh: -0.3, bSh: -0.38,
    });
  }
  return P({
    hipY: 39.5 + b * 0.85, torso: 0.07 + b * 0.025, head: -0.02 + b * 0.012,
    fUA: -0.18 + b * 0.05, fFA: 0.72 + b * 0.06, bUA: -0.26 - b * 0.04, bFA: 0.16 + b * 0.05,
    fTh: 0.18, fSh: 0.12, bTh: -0.16, bSh: -0.2,
  });
}

// Upgraded run pose: dynamic forward lean, high-knee stride, and blade carried safely angled back-up!
function poseRun(phase) {
  const s = Math.sin(phase), c = Math.cos(phase);
  const fTh = 0.14 + s * 1.02;
  const bTh = 0.14 - s * 1.02;
  return P({
    hipY: 37.8,
    torso: 0.36 + 0.045 * Math.sin(phase * 2),
    head: -0.14 - 0.02 * Math.sin(phase * 2),
    fTh, fSh: fTh - 0.3 - Math.max(0, c) * 1.12,
    bTh, bSh: bTh - 0.3 - Math.max(0, -c) * 1.12,
    // Sword arm held swept BACK and UP so the blade glides cleanly behind the shoulder!
    fUA: -0.78 - s * 0.2,
    fFA: -1.68 - s * 0.18,
    bUA: 0.22 + s * 0.92,
    bFA: 0.22 + s * 0.92 + 1.08,
    bob: Math.abs(Math.sin(phase)) * 3.1,
  });
}

function poseAir(vy) {
  const rise = P({
    hipY: 43, torso: 0.22, head: -0.09,
    fUA: -0.82, fFA: -1.55,
    bUA: -1.9, bFA: -2.25,
    fTh: 1.02, fSh: -0.05, bTh: -0.28, bSh: -0.95,
    sx: 0.94, sy: 1.08, plant: false,
  });
  const fall = P({
    hipY: 42, torso: 0.06, head: 0.06,
    fUA: 1.15, fFA: 2.0,
    bUA: -1.7, bFA: -1.2,
    fTh: 0.45, fSh: 0.3, bTh: -0.35, bSh: -0.68,
    sx: 0.97, sy: 1.04, plant: false,
  });
  const t = clamp01((vy + 180) / 500);
  const pose = mixPose(rise, fall, t);
  pose.plant = false;
  return pose;
}

function poseDash() {
  return P({
    hipY: 34, torso: 0.88, head: -0.5,
    fUA: -1.35, fFA: -1.65,
    bUA: -1.55, bFA: -1.15,
    fTh: 1.02, fSh: 0.56, bTh: -0.92, bSh: -1.42,
    sx: 1.14, sy: 0.9,
  });
}

function poseAttackAt(index, st) {
  const def = ATTACKS[index];
  const k = clamp01(st / def.dur);
  if (def.spin) {
    const w = def.windup, s = def.strike;
    const rise = smooth(k / (w * 0.9));
    const spinIn = smooth((k - w * 0.55) / (s - w * 0.55));
    const spinOut = smooth((k - s) / (1 - s));
    return P({
      hipX: 0, hipY: 49 - rise * 6 + spinOut * 2,
      torso: 0.14 + rise * 0.22 - spinIn * 0.25, head: 0,
      fUA: 1.56 - rise * 0.18, fFA: 1.62 - rise * 0.18,
      bUA: -1.25 - rise * 0.4, bFA: -0.9 - rise * 0.4,
      fTh: 0.5 + rise * 0.15 - spinOut * 0.5, fSh: 0.2 - rise * 0.1,
      bTh: -0.35 - rise * 0.1, bSh: -0.8 - rise * 0.1 + spinOut * 0.3,
      rot: -Math.PI * 2 * spinIn, plant: false,
    });
  }
  const w = def.windup, s = def.strike;
  const rise = smooth(k / w);
  const strikeIn = easeOutCubic((k - w) / (s - w));
  const strikeOut = smooth((k - s) / (1 - s));
  const wind = rise * (1 - strikeIn);
  const strike = strikeIn * (1 - strikeOut);
  let brace, windPose, strikePose;
  if (index === 0) {
    brace = P({ torso: 0.26, hipY: 37.5, fUA: -0.25, fFA: 0.22, bUA: -0.5, bFA: -0.2, fTh: 0.5, fSh: 0.4, bTh: -0.45, bSh: -0.7 });
    windPose = P({ hipX: -6, hipY: 37, torso: -0.28, head: 0.1, fUA: -2.45, fFA: -2.05, bUA: 0.55, bFA: 1.05, fTh: 0.42, fSh: 0.32, bTh: -0.48, bSh: -0.72, sx: 0.94, sy: 1.05 });
    strikePose = P({ hipX: 11, hipY: 35.5, torso: 0.5, head: -0.2, fUA: 1.25, fFA: 1.48, bUA: -1.15, bFA: -0.72, fTh: 0.9, fSh: 0.65, bTh: -0.62, bSh: -0.88, sx: 1.1, sy: 0.93 });
  } else if (index === 1) {
    brace = P({ torso: 0.22, hipY: 36, fUA: -0.15, fFA: 0.3, bUA: -0.4, bFA: -0.1, fTh: 0.46, fSh: 0.36, bTh: -0.42, bSh: -0.66 });
    windPose = P({ hipX: -5, hipY: 32.5, torso: 0.46, head: 0.08, fUA: -0.62, fFA: -0.28, bUA: -0.75, bFA: -0.4, fTh: 0.76, fSh: 0.48, bTh: -0.58, bSh: -0.88, sx: 1.1, sy: 0.9 });
    strikePose = P({ hipX: 9, hipY: 45, torso: -0.18, head: -0.12, fUA: 2.6, fFA: 2.82, bUA: -0.95, bFA: -0.52, fTh: 0.42, fSh: 0.28, bTh: -0.34, bSh: -0.52, bob: 3, sx: 0.92, sy: 1.1 });
  } else {
    brace = P({ hipY: 45, torso: 0.14, fUA: 0.55, fFA: 0.9, bUA: -0.6, bFA: -0.3, fTh: 0.56, fSh: 0.26, bTh: -0.36, bSh: -0.7, plant: false });
    windPose = P({ hipY: 46, torso: -0.14, head: 0.08, fUA: 2.82, fFA: 2.98, bUA: -2.2, bFA: -2.3, fTh: 0.85, fSh: 0.35, bTh: -0.45, bSh: -0.95, plant: false });
    strikePose = P({ hipY: 42, torso: 0.54, head: -0.22, fUA: 0.88, fFA: 1.05, bUA: -1.35, bFA: -1.0, fTh: 0.84, fSh: 0.35, bTh: -0.58, bSh: -0.95, plant: false });
  }
  let pose = mixPose(brace, windPose, wind);
  pose = mixPose(pose, strikePose, strike);
  pose.plant = index !== 3;
  return pose;
}

function poseSpinAt(st) {
  const k = clamp01(st / HERO.specialTime);
  const rot = -Math.PI * 4 * smooth(clamp01(st / (HERO.specialTime * 0.94)));
  const windup = 1 - smooth(st / 0.08);
  const settle = smooth((k - 0.86) / 0.14);
  return P({
    hipY: 49 - windup * 5, torso: 0.12 + windup * 0.18 - settle * 0.05, head: 0,
    fUA: 1.56, fFA: 1.6, bUA: -1.3, bFA: -0.95,
    fTh: 0.55 - settle * 0.35, fSh: 0.2 + settle * 0.1, bTh: -0.35, bSh: -0.85 + settle * 0.4,
    rot, plant: false,
  });
}

function computeTargetHeroPose(p, S) {
  if (p.state === 'dash') return poseDash();
  if (p.state === 'spin') return poseSpinAt(p.stateTime);
  if (p.state === 'attack') return poseAttackAt(p.attackIndex, p.stateTime);
  if (p.state === 'hurt') {
    const w = Math.sin(clamp01(p.stateTime / HERO.hurtTime) * Math.PI);
    return mixPose(poseIdle(p.animTime, true), HURT_POSE, 0.92 * w);
  }
  if (p.state === 'dead') {
    const k = easeOutCubic(clamp01(p.stateTime / 0.4));
    const pose = mixPose(HURT_POSE, DEAD_POSE, k);
    pose.plant = true;
    return pose;
  }
  if (p.state === 'air') {
    let pose = poseAir(p.vy);
    if (p.flipTime > 0) {
      const k = 1 - clamp01(p.flipTime / p.flipDur);
      pose.rot = -Math.PI * 2 * easeInOut(k);
      pose.hipY = 49;
      pose.plant = false;
    }
    return pose;
  }
  const nearEnemy = S && S.enemies ? S.enemies.some((e) => !e.gone && e.state !== 'dead' && Math.abs(e.x - p.x) < 280 && Math.abs(e.y - p.y) < 150) : false;
  let base = p.state === 'run' ? poseRun(p.runPhase) : poseIdle(p.animTime, nearEnemy);
  if (p.onGround && p.turnTimer > 0 && p.state === 'run') {
    base = mixPose(base, SKID_POSE, clamp01(p.turnTimer / 0.14) * 0.72);
  }
  if (p.onGround && p.landTimer > 0) {
    const k = clamp01(p.landTimer / p.landDur);
    const weight = Math.min(1, 0.55 + (p.landStrength || 0.5) * 0.65);
    base = mixPose(base, LAND_POSE, k * k * weight);
  }
  return base;
}

// Blended hero pose used by both drawHero and ghost capture.
function heroPose(p, S) {
  const target = computeTargetHeroPose(p, S);
  if (p.displayPose && p.state !== 'attack' && p.state !== 'spin' && p.state !== 'dead' && p.flipTime <= 0) {
    const out = clonePose(p.displayPose);
    out.plant = target.plant;
    // Apply dynamic squash & stretch impulse on top.
    out.sx *= p.squashX || 1;
    out.sy *= p.squashY || 1;
    return out;
  }
  target.sx *= p.squashX || 1;
  target.sy *= p.squashY || 1;
  return target;
}

// ---------- surface shadow projection ----------
function findSurfaceBelow(x, feetY, S) {
  let best = Infinity;
  for (const seg of GROUND) {
    if (x >= seg.x1 - 4 && x <= seg.x2 + 4 && WORLD.floorY >= feetY - 6 && WORLD.floorY < best) {
      best = WORLD.floorY;
    }
  }
  for (const pl of PLATFORMS) {
    if (x >= pl.x && x <= pl.x + pl.w && pl.y >= feetY - 6 && pl.y < best) best = pl.y;
  }
  if (S.moversPos) {
    for (const mv of S.moversPos) {
      if (x >= mv.x1 && x <= mv.x2 && mv.y >= feetY - 6 && mv.y < best) best = mv.y;
    }
  }
  if (S.bridges) {
    for (const b of S.bridges) {
      if (x >= b.x && x <= b.x + b.w) {
        const by = bridgeYAt(b, x);
        if (by >= feetY - 6 && by < best) best = by;
      }
    }
  }
  return isFinite(best) ? best : null;
}

// ---------- blade helpers ----------
const BLADE_LEN = 50;

function bladeFromJoints(c) {
  const dx = c.fHand.x - c.fElbow.x, dy = c.fHand.y - c.fElbow.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len, uy = dy / len;
  return {
    hand: c.fHand,
    hilt: { x: c.fHand.x - ux * 10, y: c.fHand.y - uy * 10 },
    mid: { x: c.fHand.x + ux * BLADE_LEN * 0.48, y: c.fHand.y + uy * BLADE_LEN * 0.48 },
    tip: { x: c.fHand.x + ux * BLADE_LEN, y: c.fHand.y + uy * BLADE_LEN },
    ux, uy,
  };
}

function heroBladeTrail(p) {
  if (p.state !== 'attack' && p.state !== 'spin') return null;
  const samples = [];
  if (p.state === 'spin') {
    if (p.stateTime < 0.04) return null;
    for (let k = 0; k < 14; k++) {
      const t = Math.max(0, p.stateTime - k * 0.018);
      const c = toCanvasJoints(buildSkeleton(poseSpinAt(t), DIMS.hero), p.x, p.y, p.facing);
      samples.push(bladeFromJoints(c));
    }
    return samples;
  }
  const def = ATTACKS[p.attackIndex];
  const k = p.stateTime / def.dur;
  if (k < def.windup * 0.78 || k > def.strike + 0.18) return null;
  for (let i = 0; i < 10; i++) {
    const t = Math.max(0, p.stateTime - i * 0.015);
    const c = toCanvasJoints(buildSkeleton(poseAttackAt(p.attackIndex, t), DIMS.hero), p.x, p.y, p.facing);
    samples.push(bladeFromJoints(c));
  }
  return samples;
}

function drawBladeTrail(ctx, samples, color, alphaScale) {
  if (!samples || samples.length < 2) return;
  const ribbon = (pickA, pickB, fill, alpha) => {
    ctx.beginPath();
    const a0 = pickA(samples[0]);
    ctx.moveTo(a0.x, a0.y);
    for (let i = 1; i < samples.length; i++) { const a = pickA(samples[i]); ctx.lineTo(a.x, a.y); }
    for (let i = samples.length - 1; i >= 0; i--) { const b = pickB(samples[i]); ctx.lineTo(b.x, b.y); }
    ctx.closePath();
    ctx.fillStyle = hexToRgba(fill, alpha * alphaScale);
    ctx.fill();
  };
  // Sumi-e outer dark ink edge for punchy contrast against bright paper.
  ribbon((s) => s.tip, (s) => s.hand, '#0f172a', 0.14);
  ribbon((s) => s.tip, (s) => s.mid, color, 0.34);
  ribbon((s) => s.mid, (s) => s.hand, color, 0.5);
  // Crisp tapered white leading specular edge.
  ctx.save();
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(samples[0].tip.x, samples[0].tip.y);
  for (let i = 1; i < samples.length; i++) ctx.lineTo(samples[i].tip.x, samples[i].tip.y);
  ctx.strokeStyle = `rgba(255,255,255,${0.82 * alphaScale})`;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();
}

// ---------- shared drawing helpers ----------
function roundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawGroundShadow(ctx, x, y, rx, ry, alpha) {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(4, rx), Math.max(2, ry), 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawStar(ctx, x, y, outer, inner, points, rot) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = rot + (i * Math.PI) / points - Math.PI / 2;
    const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function drawHeartShape(ctx, x, y, s, fill, stroke) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s / 12, s / 12);
  ctx.beginPath();
  ctx.moveTo(0, 9);
  ctx.bezierCurveTo(-14, -2, -9, -13, 0, -5);
  ctx.bezierCurveTo(9, -13, 14, -2, 0, 9);
  ctx.closePath();
  ctx.fillStyle = fill; ctx.fill();
  ctx.strokeStyle = stroke; ctx.lineWidth = 2.2; ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.beginPath(); ctx.arc(-4, -4, 2.2, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

// Upgraded stick body with subtle ink outline, articulated shoulder/joint feel, and expressive face!
function drawStickBody(ctx, c, opts) {
  const lw = opts.lw;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Faint outer dark ink rim so colored characters pop vividly off pastel sky.
  if (opts.rim !== false && opts.alpha > 0.25) {
    ctx.globalAlpha = opts.alpha * 0.28;
    ctx.strokeStyle = '#0c0a09';
    ctx.lineWidth = lw + 2.8;
    ctx.beginPath();
    ctx.moveTo(c.neck.x, c.neck.y); ctx.lineTo(c.hip.x, c.hip.y);
    ctx.moveTo(c.fShoulder.x, c.fShoulder.y); ctx.lineTo(c.fElbow.x, c.fElbow.y); ctx.lineTo(c.fHand.x, c.fHand.y);
    if (opts.legs !== false) {
      ctx.moveTo(c.hip.x, c.hip.y); ctx.lineTo(c.fKnee.x, c.fKnee.y); ctx.lineTo(c.fFoot.x, c.fFoot.y);
    }
    ctx.stroke();
    ctx.fillStyle = '#0c0a09';
    ctx.beginPath();
    ctx.arc(c.head.x, c.head.y, opts.headR + 1.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Back limbs (dimmer for depth).
  ctx.globalAlpha = opts.alpha * 0.58;
  ctx.strokeStyle = opts.backColor || opts.color;
  ctx.lineWidth = lw * 0.88;
  ctx.beginPath();
  ctx.moveTo(c.bShoulder.x, c.bShoulder.y); ctx.lineTo(c.bElbow.x, c.bElbow.y); ctx.lineTo(c.bHand.x, c.bHand.y);
  if (opts.legs !== false) {
    ctx.moveTo(c.hip.x, c.hip.y); ctx.lineTo(c.bKnee.x, c.bKnee.y); ctx.lineTo(c.bFoot.x, c.bFoot.y);
  }
  ctx.stroke();

  // Core body & front limbs.
  ctx.globalAlpha = opts.alpha;
  ctx.strokeStyle = opts.color;
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.moveTo(c.neck.x, c.neck.y); ctx.lineTo(c.hip.x, c.hip.y);
  ctx.moveTo(c.fShoulder.x, c.fShoulder.y); ctx.lineTo(c.fElbow.x, c.fElbow.y); ctx.lineTo(c.fHand.x, c.fHand.y);
  if (opts.legs !== false) {
    ctx.moveTo(c.hip.x, c.hip.y); ctx.lineTo(c.fKnee.x, c.fKnee.y); ctx.lineTo(c.fFoot.x, c.fFoot.y);
  }
  ctx.stroke();

  // Subtle head fill + specular ink highlight.
  ctx.fillStyle = opts.color;
  ctx.beginPath();
  ctx.arc(c.head.x, c.head.y, opts.headR, 0, Math.PI * 2);
  ctx.fill();
  if (opts.headHighlight) {
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath();
    ctx.arc(c.head.x - (opts.facing || 1) * opts.headR * 0.28, c.head.y - opts.headR * 0.34, opts.headR * 0.34, 0, Math.PI * 2);
    ctx.fill();
  }

  // Expressive eye(s) & optional brow/blink.
  if (opts.eyes) {
    const fx = opts.facing || 1;
    const gx = clamp(opts.lookX || 0, -1.6, 1.6);
    const gy = clamp(opts.lookY || 0, -1.4, 1.4);
    const ex = c.head.x + fx * (opts.eyeShift !== undefined ? opts.eyeShift : 3.4);
    const ey = c.head.y - 1 + gy * 0.6;
    const er = opts.eyeR || 3.0;
    if (opts.blink) {
      ctx.strokeStyle = opts.eyes.white;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ex - er, ey);
      ctx.lineTo(ex + er, ey);
      ctx.stroke();
    } else if (opts.hurtEye) {
      ctx.strokeStyle = opts.eyes.white;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ex - 2.6, ey - 2.4); ctx.lineTo(ex + 2.6, ey + 2.4);
      ctx.moveTo(ex + 2.6, ey - 2.4); ctx.lineTo(ex - 2.6, ey + 2.4);
      ctx.stroke();
    } else {
      ctx.fillStyle = opts.eyes.white;
      ctx.beginPath();
      if (opts.narrowEye) {
        ctx.ellipse(ex, ey, er * 1.15, er * 0.65, fx * -0.18, 0, Math.PI * 2);
      } else {
        ctx.arc(ex, ey, er, 0, Math.PI * 2);
      }
      ctx.fill();
      if (!opts.eyes.solid) {
        ctx.fillStyle = opts.eyes.pupil;
        ctx.beginPath();
        ctx.arc(ex + fx * 1.05 + gx * 0.55, ey + gy * 0.55, opts.narrowEye ? 1.25 : 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (opts.fierceBrow) {
      ctx.strokeStyle = opts.browColor || '#dbeafe';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ex - fx * 2.2, ey - er - 2.2);
      ctx.lineTo(ex + fx * 3.4, ey - er + 0.5);
      ctx.stroke();
    }
  }
  ctx.restore();
}

// ---------- ink-rig animation mapping ----------
// Scale chosen so each rig reads at its previous on-screen height.
const INK_SCALE = Object.freeze({ hero: 0.84, crawler: 0.68, thrower: 0.8, brute: 1.16 });

// Contact frames in the rig clips are aligned with the moment the gameplay
// code applies damage (the logic is the reference).
function heroRigAnim(p) {
  if (p.state === 'dead') return { clip: 'death', t: clamp(p.stateTime, 0, 0.6) };
  if (p.state === 'hurt') return { clip: 'hurt', t: clamp(p.stateTime, 0, 0.4) };
  if (p.state === 'air') return { clip: 'slam', t: 0.5 };
  if (p.state === 'attack' || p.state === 'spin') {
    const def = ATTACKS[p.attackIndex] || ATTACKS[0];
    const contact = Math.max(0.02, def.dur * def.windup * 0.78);
    return { clip: 'slash', t: Math.min(0.75, p.stateTime * (INK_RIG_CONTACT.slash / contact)) };
  }
  if (p.state === 'dash') return { clip: 'run', t: p.animTime * 4 };
  if (p.state === 'run') return { clip: 'run', t: p.runPhase * 0.06 };
  return { clip: 'idle', t: p.animTime };
}

function enemyRigAnim(e, type) {
  if (e.state === 'dead') return { clip: 'death', t: Math.min(0.6, e.deadTime) };
  if (e.state === 'hurt') return { clip: 'hurt', t: Math.min(0.4, e.stateTime) };
  if (e.type === 'brute') {
    if (e.state === 'windup' || e.state === 'attack' || e.state === 'recover') {
      const windup = e.enraged ? 0.54 : type.windup;
      const since = e.state === 'windup' ? e.stateTime : windup + e.stateTime;
      return { clip: 'slam', t: Math.min(1.15, since * (INK_RIG_CONTACT.slam / Math.max(0.05, windup))) };
    }
    if (e.state === 'walk') return { clip: 'run', t: e.walkPhase * 0.09 };
    return { clip: 'idle', t: e.phase };
  }
  if (e.state === 'windup' || e.state === 'attack' || e.state === 'recover') {
    const windup = type.windup || 0.3;
    const since = e.state === 'windup' ? e.stateTime : windup + e.stateTime;
    return { clip: 'slash', t: Math.min(0.75, since * (INK_RIG_CONTACT.slash / Math.max(0.05, windup))) };
  }
  if (e.state === 'walk') return { clip: 'run', t: e.walkPhase * 0.09 };
  return { clip: 'idle', t: e.phase };
}

// ---------- hero drawing ----------
function drawHeroGhost(ctx, g) {
  const a = clamp01(g.life / g.maxLife);
  const c = toCanvasJoints(buildSkeleton(g.pose, DIMS.hero), g.x, g.y, g.facing);
  const col = g.color || '#60a5fa';
  ctx.save();
  ctx.globalAlpha = 0.34 * a * a;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = DIMS.hero.lw;
  ctx.beginPath();
  ctx.moveTo(c.neck.x, c.neck.y); ctx.lineTo(c.hip.x, c.hip.y);
  ctx.moveTo(c.fShoulder.x, c.fShoulder.y); ctx.lineTo(c.fElbow.x, c.fElbow.y); ctx.lineTo(c.fHand.x, c.fHand.y);
  ctx.moveTo(c.bShoulder.x, c.bShoulder.y); ctx.lineTo(c.bElbow.x, c.bElbow.y); ctx.lineTo(c.bHand.x, c.bHand.y);
  ctx.moveTo(c.hip.x, c.hip.y); ctx.lineTo(c.fKnee.x, c.fKnee.y); ctx.lineTo(c.fFoot.x, c.fFoot.y);
  ctx.moveTo(c.hip.x, c.hip.y); ctx.lineTo(c.bKnee.x, c.bKnee.y); ctx.lineTo(c.bFoot.x, c.bFoot.y);
  ctx.stroke();
  ctx.beginPath(); ctx.arc(c.head.x, c.head.y, DIMS.hero.headR, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawScarfChain(ctx, nodes, baseWidth, color, alpha) {
  if (!nodes || nodes.length < 2) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 0; i < nodes.length - 1; i++) {
    const u = i / (nodes.length - 1);
    ctx.lineWidth = Math.max(1.2, baseWidth * (1 - u * 0.72));
    ctx.beginPath();
    ctx.moveTo(nodes[i].x, nodes[i].y);
    ctx.lineTo(nodes[i + 1].x, nodes[i + 1].y);
    ctx.stroke();
  }
  ctx.restore();
}

// Dual-tail flowing scarf powered by real Verlet rope nodes (with graceful fallback).
function drawHeroScarf(ctx, c, p, time, alpha) {
  if (p.scarfA && p.scarfA.length > 2) {
    drawScarfChain(ctx, p.scarfB, 4.4, '#2563eb', alpha * 0.85);
    drawScarfChain(ctx, p.scarfA, 6.0, '#60a5fa', alpha);
  } else {
    const speed = clamp01(Math.hypot(p.vx, p.vy) / 320);
    const pts = [];
    for (let i = 0; i <= 7; i++) {
      const u = i / 7;
      pts.push({
        x: c.neck.x - p.facing * u * (24 + speed * 32),
        y: c.neck.y + 2 + u * (8 + speed * 10) + Math.sin(time * (8 + speed * 6) - u * 4.4) * (1.4 + u * 3.6),
      });
    }
    drawScarfChain(ctx, pts, 5.8, '#60a5fa', alpha);
  }
  // Scarf knot & collar accent.
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#1e3a8a';
  ctx.beginPath(); ctx.arc(c.neck.x, c.neck.y + 1, 5.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#93c5fd';
  ctx.beginPath(); ctx.arc(c.neck.x - p.facing * 1.2, c.neck.y + 0.5, 2.8, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawHeroBlade(ctx, c, p, time, alpha) {
  const b = bladeFromJoints(c);
  const charged = p.focus >= HERO.specialCost && p.specialCooldown <= 0;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.globalAlpha = alpha;
  // Energy aura glow (intensifies gold-blue when spin special is ready!).
  const glowPulse = charged ? (0.48 + 0.22 * Math.sin(time * 9)) : 0.28;
  ctx.strokeStyle = charged ? `rgba(251,191,36,${glowPulse})` : `rgba(96,165,250,${glowPulse})`;
  ctx.lineWidth = charged ? 18 + Math.sin(time * 12) * 2 : 14;
  ctx.beginPath(); ctx.moveTo(b.hilt.x, b.hilt.y); ctx.lineTo(b.tip.x, b.tip.y); ctx.stroke();
  // Dark ink katana silhouette.
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 6.2;
  ctx.beginPath(); ctx.moveTo(b.hilt.x, b.hilt.y); ctx.lineTo(b.tip.x, b.tip.y); ctx.stroke();
  // Inner crisp blade highlight.
  ctx.strokeStyle = charged ? '#fef08a' : '#dbeafe';
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(b.hand.x, b.hand.y); ctx.lineTo(b.tip.x, b.tip.y); ctx.stroke();
  // Guard (tsuba) + pommel dot.
  const px = -b.uy, py = b.ux;
  ctx.strokeStyle = charged ? '#d97706' : '#1e3a8a';
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  ctx.moveTo(b.hand.x + px * 7.5, b.hand.y + py * 7.5);
  ctx.lineTo(b.hand.x - px * 7.5, b.hand.y - py * 7.5);
  ctx.stroke();
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath(); ctx.arc(b.hilt.x, b.hilt.y, 2.3, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

// Tiny expressive floating thought badge so the player immediately reads the AI's smart decisions.
function drawHeroIntentIcon(ctx, p, c, time) {
  if (!p.intentIcon || p.intentIconT <= 0 || p.state === 'dead') return;
  const k = clamp01(p.intentIconT / 0.25);
  const pop = p.intentIconT > 0.72 ? easeOutBack(clamp01((0.95 - p.intentIconT) / 0.23)) : 1;
  const ix = p.x;
  const iy = c.head.y - DIMS.hero.headR - 22 - Math.sin(time * 8) * 1.8;
  ctx.save();
  ctx.globalAlpha = Math.min(0.92, k * 1.2);
  ctx.translate(ix, iy);
  ctx.scale(pop, pop);
  const colors = {
    dodge: { bg: '#0e7490', edge: '#67e8f9', ch: '⚡' },
    climb: { bg: '#1d4ed8', edge: '#93c5fd', ch: '↑' },
    drop: { bg: '#4338ca', edge: '#a5b4fc', ch: '↓' },
    pickup: { bg: '#b45309', edge: '#fde68a', ch: '◆' },
    heal: { bg: '#be123c', edge: '#fda4af', ch: '♥' },
    attack: { bg: '#0f172a', edge: '#60a5fa', ch: '✦' },
  };
  const sty = colors[p.intentIcon] || colors.climb;
  ctx.fillStyle = sty.bg;
  ctx.strokeStyle = sty.edge;
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(0, 0, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px Tahoma, Arial, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.direction = 'ltr';
  ctx.fillText(sty.ch, 0, 0.5);
  ctx.restore();
}

function drawHero(ctx, p, S) {
  const time = S.time;
  for (const g of p.ghosts) drawHeroGhost(ctx, g);
  // Real projected shadow straight down to nearest ground/platform/bridge!
  if (p.state !== 'dead') {
    const sy = findSurfaceBelow(p.x, p.y, S);
    if (sy !== null) {
      const dist = Math.max(0, sy - p.y);
      const shrink = clamp(1 - dist / 240, 0.25, 1);
      drawGroundShadow(ctx, p.x, sy + 3, 24 * shrink, 5.8 * shrink, 0.2 * shrink);
    }
  }
  let alpha = 1;
  if (p.state === 'dead') alpha = 1 - clamp01((p.stateTime - 0.75) / 0.5);
  else if (p.invuln > 0 && p.state !== 'dash' && p.state !== 'spin') alpha = 0.55 + 0.45 * Math.abs(Math.sin(time * 34));
  if (alpha <= 0.02) return;

  // Black ink effects: a dark ink aura and droplets while a buff is active.
  const buffPower = S.buffs && S.buffs.power > 0;
  const buffFlow = S.buffs && S.buffs.flow > 0;
  if (p.state !== 'dead' && (buffPower || buffFlow)) {
    const cy = p.y - 44;
    const radius = 46 + Math.sin(time * 4) * 4;
    const aura = ctx.createRadialGradient(p.x, cy, 6, p.x, cy, radius);
    aura.addColorStop(0, buffPower ? 'rgba(127,29,29,0.34)' : 'rgba(30,58,138,0.34)');
    aura.addColorStop(1, 'rgba(15,23,42,0)');
    ctx.save();
    ctx.globalAlpha = alpha * 0.9;
    ctx.fillStyle = aura;
    ctx.beginPath(); ctx.arc(p.x, cy, radius, 0, Math.PI * 2); ctx.fill();
    for (let i = 0; i < 5; i++) {
      const a = time * 1.6 + i * (Math.PI * 2 / 5);
      ctx.fillStyle = 'rgba(15,23,42,0.7)';
      ctx.beginPath();
      ctx.arc(p.x + Math.cos(a) * radius * 0.82, cy + Math.sin(a) * radius * 0.82, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Golden charging ring at hero's feet when spin attack is ready and hero is grounded.
  if (p.state !== 'dead' && p.focus >= HERO.specialCost && p.specialCooldown <= 0 && p.onGround) {
    ctx.save();
    ctx.globalAlpha = 0.22 + 0.14 * Math.sin(time * 6);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 1, 24 + Math.sin(time * 6) * 3, 6, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  const anim = heroRigAnim(p);
  const c = drawInkRig(ctx, {
    x: p.x, y: p.y, scale: INK_SCALE.hero, facing: p.facing,
    clip: anim.clip, t: anim.t, dt: S.drawDt || 0, time, alpha,
    cloth: '#1d4ed8', back: '#1e3a8a', flash: false,
    blade: p.state !== 'dead', bladeColor: '#0f172a',
    state: p,
  });
  if (p.state !== 'dead') drawHeroIntentIcon(ctx, p, c, time);
}

// ---------- enemy poses ----------
function crawlerPose(e, time) {
  const sec = e.stateTime;
  const idle = P({ hipY: 29.5 + Math.sin(time * 2.6 + e.x * 0.01) * 0.8, torso: 0.44 + Math.sin(time * 2.6 + e.x * 0.01) * 0.02, head: -0.08, fUA: 0.75, fFA: 1.15, bUA: 0.35, bFA: 0.85, fTh: 0.34, fSh: 0.2, bTh: -0.36, bSh: -0.62 });
  const sw = Math.sin(e.walkPhase), cw = Math.cos(e.walkPhase);
  const fTh = 0.25 + sw * 0.85, bTh = 0.05 - sw * 0.85;
  const walk = P({
    hipY: 29.5 + Math.abs(sw) * 1.8, torso: 0.46 + 0.04 * Math.sin(e.walkPhase * 2), head: -0.08,
    fTh, fSh: fTh - 0.3 - Math.max(0, cw) * 0.9, bTh, bSh: bTh - 0.3 - Math.max(0, -cw) * 0.9,
    fUA: 0.8 + sw * 0.45, fFA: 1.2 + sw * 0.45, bUA: 0.4 - sw * 0.45, bFA: 0.9 - sw * 0.45,
  });
  const wind = P({ hipX: -5, hipY: 26, torso: 0.08, head: 0.1, fUA: -2.35, fFA: -1.9, bUA: -2.28, bFA: -1.85, fTh: 0.56, fSh: 0.36, bTh: -0.48, bSh: -0.8, sx: 1.08, sy: 0.9 });
  const atk = P({ hipX: 8, hipY: 26, torso: 0.68, head: -0.26, fUA: 1.18, fFA: 1.48, bUA: 0.95, bFA: 1.25, fTh: 0.84, fSh: 0.56, bTh: -0.58, bSh: -0.84, sx: 1.12, sy: 0.92 });
  const hurt = P({ hipY: 29, torso: -0.25, head: 0.24, fUA: 1.9, fFA: 1.45, bUA: -1.65, bFA: -1.5, fTh: 0.56, fSh: 0.36, bTh: -0.5, bSh: -0.34 });
  const dead = P({ hipY: 12, torso: 0.9, head: 0.4, fUA: 1.5, fFA: 1.2, bUA: 0.9, bFA: 1.3, fTh: 1.1, fSh: 0.3, bTh: 0.6, bSh: 1.3 });
  if (e.state === 'dead') return mixPose(hurt, dead, easeOutCubic(clamp01(e.deadTime / 0.34)));
  if (e.state === 'windup') return mixPose(idle, wind, smooth(clamp01(sec / 0.1)));
  if (e.state === 'attack') return mixPose(wind, atk, easeOutCubic(clamp01(sec / 0.07)));
  if (e.state === 'recover') return mixPose(atk, idle, smooth(clamp01(sec / 0.36)));
  if (e.state === 'hurt') return mixPose(idle, hurt, 0.92 * Math.sin(clamp01(sec / 0.24) * Math.PI));
  if (e.state === 'walk') return walk;
  return idle;
}

function throwerPose(e, time) {
  const sec = e.stateTime;
  const hover = Math.sin(time * 2.4 + e.x * 0.01);
  const idle = P({ hipY: 38 + hover * 1.6, torso: 0.05, head: 0.02, fUA: -0.35, fFA: 0.55, bUA: -0.4, bFA: 0.3, fTh: 0.12, fSh: 0.08, bTh: -0.12, bSh: -0.16 });
  const walk = P({ hipY: 38 + hover * 1.2, torso: 0.16, head: -0.02, fUA: 0.25, fFA: 0.9, bUA: -0.55, bFA: 0.2, fTh: 0.34, fSh: 0.08, bTh: -0.28, bSh: -0.4, bob: Math.abs(Math.sin(e.walkPhase)) * 1.8 });
  const wind = P({ hipX: -2, hipY: 40, torso: -0.16, head: 0.06, fUA: 2.52, fFA: 2.7, bUA: -0.95, bFA: -0.45, fTh: 0.2, fSh: 0.1, bTh: -0.2, bSh: -0.3, bob: Math.sin(time * 42) * 0.9 });
  const atk = P({ hipX: 5, hipY: 37.5, torso: 0.32, head: -0.12, fUA: 1.35, fFA: 1.5, bUA: -1.1, bFA: -0.7, fTh: 0.4, fSh: 0.22, bTh: -0.36, bSh: -0.52 });
  const hurt = P({ hipY: 37, torso: -0.34, head: 0.26, fUA: 1.8, fFA: 1.5, bUA: -1.7, bFA: -1.5, fTh: 0.3, fSh: 0.2, bTh: -0.34, bSh: -0.4 });
  const dead = P({ hipY: 14, torso: 0.85, head: 0.4, fUA: 1.4, fFA: 1.2, bUA: 0.8, bFA: 1.2, fTh: 0.9, fSh: 0.5, bTh: 0.3, bSh: 1.1 });
  if (e.state === 'dead') return mixPose(hurt, dead, easeOutCubic(clamp01(e.deadTime / 0.34)));
  if (e.state === 'walk') return walk;
  if (e.state === 'windup') return mixPose(idle, wind, smooth(clamp01(sec / 0.12)));
  if (e.state === 'attack') return mixPose(wind, atk, smooth(clamp01(sec / 0.07)));
  if (e.state === 'recover') return mixPose(atk, idle, smooth(clamp01(sec / 0.34)));
  if (e.state === 'hurt') return mixPose(idle, hurt, 0.92 * Math.sin(clamp01(sec / 0.22) * Math.PI));
  return idle;
}

function flyerPose(e, time) {
  const sec = e.stateTime;
  const hover = Math.sin(time * 3 + e.x * 0.02);
  const idle = P({ hipY: 30 + hover * 1.5, torso: 0.38, head: -0.12, fUA: 0.9, fFA: 1.3, bUA: -0.4, bFA: -0.9, fTh: 0.5, fSh: -0.5, bTh: -0.3, bSh: -1.0, plant: false });
  const wind = P({ hipY: 33, torso: -0.26, head: 0.14, fUA: -0.8, fFA: -1.3, bUA: -1.0, bFA: -1.5, fTh: 0.8, fSh: 0.1, bTh: 0.3, bSh: 0.9, plant: false });
  const swoop = P({ hipY: 32, torso: 1.0, head: -0.38, fUA: -1.65, fFA: -1.9, bUA: -1.7, bFA: -1.9, fTh: 0.2, fSh: -0.3, bTh: -0.4, bSh: -1.1, plant: false });
  const hurt = P({ hipY: 30, torso: -0.55, head: 0.35, fUA: 1.9, fFA: 1.5, bUA: -1.8, bFA: -1.5, fTh: 0.9, fSh: 0.5, bTh: -0.6, bSh: -1.2, plant: false });
  const dead = P({ hipY: 20, torso: 1.2, head: 0.5, fUA: 2.2, fFA: 2.4, bUA: -2.2, bFA: -2.4, fTh: 0.9, fSh: 0.2, bTh: 0.2, bSh: 1.2, plant: false, rot: e.deadTime * 7 });
  if (e.state === 'dead') return mixPose(hurt, dead, easeOutCubic(clamp01(e.deadTime / 0.4)));
  if (e.state === 'windup') return mixPose(idle, wind, smooth(clamp01(sec / 0.12)));
  if (e.state === 'attack') return mixPose(wind, swoop, smooth(clamp01(sec / 0.12)));
  if (e.state === 'recover') return mixPose(swoop, idle, smooth(clamp01(sec / 0.6)));
  if (e.state === 'hurt') return mixPose(idle, hurt, 0.92 * Math.sin(clamp01(sec / 0.24) * Math.PI));
  return idle;
}

function brutePose(e, time) {
  const sec = e.stateTime;
  const breath = Math.sin(time * (e.enraged ? 3.2 : 1.8) + e.x * 0.01);
  const idle = P({ hipY: 54.5 + breath * 1.3, torso: 0.16 + breath * 0.025, head: -0.04, fUA: 0.55, fFA: 0.8, bUA: -0.45, bFA: 0.2, fTh: 0.2, fSh: 0.15, bTh: -0.2, bSh: -0.3 });
  const ph = e.walkPhase, sw = Math.sin(ph), cw = Math.cos(ph);
  const fTh = 0.15 + sw * 0.58, bTh = 0.05 - sw * 0.58;
  const walk = P({
    hipY: 54 + Math.abs(sw) * 2.8, torso: 0.22 + 0.03 * Math.sin(ph * 2), head: -0.06,
    fUA: 0.5 + sw * 0.24, fFA: 0.75 + sw * 0.22, bUA: -0.4 - sw * 0.24, bFA: 0.15 - sw * 0.16,
    fTh, fSh: fTh - 0.3 - Math.max(0, cw) * 0.62, bTh, bSh: bTh - 0.3 - Math.max(0, -cw) * 0.62,
  });
  const wind = P({ hipX: Math.sin(time * 55) * 1.6, hipY: 59, torso: -0.28, head: 0.12, fUA: 2.6, fFA: 2.88, bUA: 2.4, bFA: 2.65, fTh: 0.38, fSh: 0.26, bTh: -0.42, bSh: -0.54, bob: Math.sin(time * 60) * 0.9, sx: 0.94, sy: 1.06 });
  const slam = P({ hipX: 11, hipY: 44, torso: 0.68, head: -0.28, fUA: 0.68, fFA: 0.78, bUA: 0.52, bFA: 0.66, fTh: 0.9, fSh: 0.6, bTh: -0.62, bSh: -0.88, sx: 1.12, sy: 0.9 });
  const dead = P({ hipY: 28, torso: 0.78, head: 0.38, fUA: 1.3, fFA: 0.9, bUA: 0.6, bFA: 1.1, fTh: 0.9, fSh: 0.4, bTh: -0.6, bSh: -1.0 });
  if (e.state === 'dead') return mixPose(slam, dead, easeOutCubic(clamp01(e.deadTime / 0.45)));
  if (e.state === 'windup') return mixPose(idle, wind, smooth(clamp01(sec / 0.2)));
  if (e.state === 'attack') return mixPose(wind, slam, easeOutCubic(clamp01(sec / 0.08)));
  if (e.state === 'recover') return mixPose(slam, idle, smooth(clamp01((sec - 0.4) / 0.5)));
  if (e.state === 'walk') return walk;
  return idle;
}

function enemyPose(e, time) {
  if (e.type === 'crawler') return crawlerPose(e, time);
  if (e.type === 'thrower') return throwerPose(e, time);
  if (e.type === 'flyer') return flyerPose(e, time);
  return brutePose(e, time);
}

// ---------- enemy drawing ----------
function drawEar(ctx, head, facing, angle, len, halfW, color, alpha) {
  const dirX = facing * Math.sin(angle), dirY = -Math.cos(angle);
  const r = 8;
  const bx = head.x + dirX * r, by = head.y + dirY * r;
  const tx = head.x + dirX * (r + len), ty = head.y + dirY * (r + len);
  const px = -dirY, py = dirX;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(bx + px * halfW, by + py * halfW);
  ctx.lineTo(tx, ty);
  ctx.lineTo(bx - px * halfW, by - py * halfW);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawClaws(ctx, hand, elbow, count, color, alpha, len, spread) {
  const dx = hand.x - elbow.x, dy = hand.y - elbow.y;
  const lenE = Math.hypot(dx, dy) || 1;
  const ux = dx / lenE, uy = dy / lenE;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineWidth = 2.4;
  for (let i = 0; i < count; i++) {
    const a = (i - (count - 1) / 2) * spread;
    const c = Math.cos(a), s = Math.sin(a);
    const vx = ux * c - uy * s, vy = ux * s + uy * c;
    ctx.beginPath();
    ctx.moveTo(hand.x, hand.y);
    ctx.lineTo(hand.x + vx * len, hand.y + vy * len);
    ctx.stroke();
  }
  ctx.restore();
}

function drawCrawler(ctx, e, c, d, flash, alpha) {
  const color = flash ? '#ffffff' : '#dc2626';
  const dark = flash ? '#ffffff' : '#7f1d1d';
  drawEar(ctx, c.head, e.facing, -0.55, 11.5, 6, dark, alpha);
  drawEar(ctx, c.head, e.facing, 0.15, 10.5, 5.5, dark, alpha);
  drawClaws(ctx, c.fa[2], c.fa[1], 3, flash ? '#ffffff' : '#fecaca', alpha, 9, 0.55);
  drawClaws(ctx, c.ba[2], c.ba[1], 3, flash ? '#ffffff' : '#fecaca', alpha * 0.65, 7, 0.5);
  // Crisp slash arc when lunging.
  if (e.state === 'attack') {
    ctx.save();
    ctx.globalAlpha = alpha * 0.65;
    ctx.strokeStyle = '#fca5a5';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(e.x + e.facing * 20, e.y - 34, 28, e.facing > 0 ? -0.9 : Math.PI - 0.5, e.facing > 0 ? 0.5 : Math.PI + 0.9);
    ctx.stroke();
    ctx.restore();
  }
}

function drawThrower(ctx, e, c, d, flash, alpha, time, S) {
  const color = flash ? '#ffffff' : '#7c3aed';
  const dark = flash ? '#ffffff' : '#4c1d95';
  const fac = e.facing;
  const sway = Math.sin(time * 2.6 + e.x * 0.02) * 2.8 - clamp(e.vx * 0.03, -6, 6) * fac;
  // Robe behind the body.
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.moveTo(c.hip.x - fac * 5, c.hip.y + 2);
  ctx.lineTo(c.hip.x + fac * 5, c.hip.y + 2);
  ctx.lineTo(e.x + fac * 15 + sway, e.y + 1);
  ctx.lineTo(e.x - fac * 13 + sway, e.y + 1);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#2e1065'; ctx.lineWidth = 2; ctx.stroke();
  ctx.strokeStyle = 'rgba(253,230,138,0.62)'; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(c.hip.x - fac * 4, c.hip.y + 10);
  ctx.lineTo(c.hip.x + fac * 4, c.hip.y + 10);
  ctx.stroke();
  ctx.restore();

  // Pointed wizard hat.
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = flash ? '#ffffff' : '#5b21b6';
  ctx.strokeStyle = '#2e1065'; ctx.lineWidth = 2.2;
  const hx = c.head.x, hy = c.head.y;
  const tipX = hx - fac * 6 + Math.sin(time * 3 + e.x) * 2;
  const tipY = hy - d.headR - 22;
  ctx.beginPath();
  ctx.moveTo(hx - d.headR - 3, hy - d.headR + 4);
  ctx.quadraticCurveTo(hx, hy - d.headR - 4, hx + d.headR + 3, hy - d.headR + 4);
  ctx.lineTo(tipX, tipY);
  ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath(); ctx.arc(tipX, tipY, 3.2, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  // Aim telegraph line + rotating rune + charging orb during windup!
  if (e.state === 'windup' || (e.state === 'attack' && e.stateTime < 0.1)) {
    const k = e.state === 'windup' ? clamp01(e.stateTime / 0.5) : 1;
    if (e.state === 'windup' && S && S.hero && S.hero.state !== 'dead') {
      ctx.save();
      ctx.globalAlpha = alpha * (0.18 + k * 0.25);
      ctx.strokeStyle = '#a855f7';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(c.fa[2].x, c.fa[2].y);
      ctx.lineTo(S.hero.x, S.hero.y - 42);
      ctx.stroke();
      ctx.restore();
    }
    const r = 3 + 8.5 * k + Math.sin(time * 34) * 0.9;
    ctx.save();
    ctx.globalAlpha = alpha;
    // Rotating magic circle behind the orb.
    ctx.translate(c.fa[2].x, c.fa[2].y);
    ctx.rotate(time * 4);
    ctx.strokeStyle = 'rgba(232,121,249,0.75)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(0, 0, r + 6, 0, Math.PI * 2); ctx.stroke();
    drawStar(ctx, 0, 0, r + 5, r + 1, 4, 0);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = alpha;
    const grd = ctx.createRadialGradient(c.fa[2].x, c.fa[2].y, 0, c.fa[2].x, c.fa[2].y, r * 2.4);
    grd.addColorStop(0, 'rgba(245,208,254,0.95)');
    grd.addColorStop(0.5, 'rgba(192,132,252,0.52)');
    grd.addColorStop(1, 'rgba(192,132,252,0)');
    ctx.fillStyle = grd;
    ctx.beginPath(); ctx.arc(c.fa[2].x, c.fa[2].y, r * 2.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f0abfc';
    ctx.beginPath(); ctx.arc(c.fa[2].x, c.fa[2].y, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(c.fa[2].x - 1, c.fa[2].y - 1, r * 0.42, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

function drawWing(ctx, attach, fac, flap, scale, color, alpha) {
  const ax = attach.x, ay = attach.y;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(ax - fac * 13 * scale, ay - 8 * scale - flap * 6);
  ctx.lineTo(ax - fac * 36 * scale, ay - 3 - flap * 17 - 6);
  ctx.lineTo(ax - fac * 22 * scale, ay + 8 * scale - flap * 4);
  ctx.lineTo(ax - fac * 8 * scale, ay + 7 * scale);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawFlyer(ctx, e, c, d, flash, alpha, time, S) {
  const color = flash ? '#ffffff' : '#0d9488';
  const dark = flash ? '#ffffff' : '#115e59';
  const fac = e.facing;
  // Swoop telegraph cone before diving!
  if (e.state === 'windup' && S && S.hero && S.hero.state !== 'dead') {
    const k = clamp01(e.stateTime / 0.32);
    ctx.save();
    ctx.globalAlpha = alpha * (0.14 + k * 0.22);
    ctx.strokeStyle = '#14b8a6';
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.moveTo(e.x, e.y - 26);
    ctx.lineTo(S.hero.x, S.hero.y - 42);
    ctx.stroke();
    ctx.restore();
  }
  let flap;
  if (e.state === 'windup') flap = Math.sin(time * 32) * 0.72;
  else if (e.state === 'attack') flap = -0.88;
  else if (e.state === 'hurt') flap = 0.92;
  else flap = Math.sin(time * 15 + e.x * 0.03) * 0.78;
  drawWing(ctx, { x: c.bShoulder.x + fac * 4, y: c.bShoulder.y - 3 }, fac, flap * 0.8, 0.86, dark, alpha * 0.8);
  drawWing(ctx, c.bShoulder, fac, flap, 1.05, flash ? '#ffffff' : '#134e4a', alpha * 0.95);
  // Tail.
  ctx.save();
  ctx.globalAlpha = alpha * 0.9;
  ctx.strokeStyle = color; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(c.hip.x, c.hip.y);
  ctx.quadraticCurveTo(c.hip.x - fac * 12, c.hip.y + 6, c.hip.x - fac * 23, c.hip.y + 5 + Math.sin(time * 9) * 3.2);
  ctx.stroke();
  ctx.restore();
  drawEar(ctx, c.head, fac, -0.5, 9.5, 4.5, color, alpha);
  drawEar(ctx, c.head, fac, 0.25, 9.5, 4.5, color, alpha);
  drawStickBody(ctx, c, {
    color, backColor: dark, lw: d.lw, headR: d.headR, alpha, facing: fac, legs: false,
    eyes: { white: '#ccfbf1', pupil: '#134e4a' }, eyeR: 2.6,
    hurtEye: e.state === 'hurt' || e.state === 'dead',
  });
}

function drawHorn(ctx, head, facing, side, headR, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#f5f5f4';
  ctx.strokeStyle = '#a8a29e';
  ctx.lineWidth = 1.6;
  const bx = head.x + facing * side * 5;
  const by = head.y - headR + 3;
  ctx.beginPath();
  ctx.moveTo(bx - 5, by + 4);
  ctx.quadraticCurveTo(bx + facing * side * 4, by - 9, bx + facing * side * 13, by - 19);
  ctx.quadraticCurveTo(bx + facing * side * 6, by - 6, bx + 5, by + 3);
  ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.restore();
}

function drawBrute(ctx, e, c, d, flash, alpha, time) {
  const enraged = Boolean(e.enraged);
  const color = flash ? '#ffffff' : (enraged ? '#b91c1c' : '#991b1b');
  const dark = flash ? '#ffffff' : '#450a0a';
  const fac = e.facing;

  // Phase 2 Enrage pulsing crimson-orange ink aura!
  if (enraged && e.state !== 'dead') {
    ctx.save();
    ctx.globalAlpha = alpha * (0.2 + 0.1 * Math.sin(time * 10));
    const grd = ctx.createRadialGradient(e.x, e.y - 68, 12, e.x, e.y - 68, 88 + Math.sin(time * 12) * 8);
    grd.addColorStop(0, 'rgba(249,115,22,0.55)');
    grd.addColorStop(0.6, 'rgba(185,28,28,0.28)');
    grd.addColorStop(1, 'rgba(185,28,28,0)');
    ctx.fillStyle = grd;
    ctx.beginPath(); ctx.arc(e.x, e.y - 68, 92, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // Crimson ground slam telegraph zone during windup!
  if (e.state === 'windup') {
    const k = clamp01(e.stateTime / (enraged ? 0.54 : ENEMY_TYPES.brute.windup));
    const impactX = e.x + fac * 78;
    ctx.save();
    ctx.globalAlpha = alpha * (0.18 + k * 0.42);
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.ellipse(impactX, WORLD.floorY + 1, 90 * (0.55 + k * 0.45), 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();
  }

  drawHorn(ctx, c.head, fac, -1, d.headR, alpha);
  drawHorn(ctx, c.head, fac, 1, d.headR, alpha);
  // Glowing eyes halo.
  ctx.save();
  ctx.globalAlpha = alpha * (enraged ? 0.65 : 0.4);
  ctx.fillStyle = enraged ? '#ef4444' : '#f97316';
  ctx.beginPath(); ctx.arc(c.head.x + fac * 3.4, c.head.y - 1, enraged ? 9 : 6.8, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  // Chest seal.
  ctx.save();
  ctx.globalAlpha = alpha * 0.9;
  ctx.fillStyle = enraged ? '#ef4444' : '#f59e0b';
  const mx = (c.neck.x + c.hip.x) / 2, my = (c.neck.y + c.hip.y) / 2;
  ctx.beginPath();
  ctx.moveTo(mx, my - 7); ctx.lineTo(mx + 6, my); ctx.lineTo(mx, my + 7); ctx.lineTo(mx - 6, my);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#fef3c7'; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.restore();
  // Heavy ink club.
  const dx = c.fa[2].x - c.fa[1].x, dy = c.fa[2].y - c.fa[1].y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len, uy = dy / len;
  const knobX = c.fa[2].x + ux * 64, knobY = c.fa[2].y + uy * 64;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.lineCap = 'round';
  if (e.state === 'windup' || e.state === 'attack' || enraged) {
    ctx.strokeStyle = enraged ? 'rgba(239,68,68,0.45)' : 'rgba(249,115,22,0.35)';
    ctx.lineWidth = enraged ? 30 : 26;
    ctx.beginPath(); ctx.moveTo(c.fa[2].x, c.fa[2].y); ctx.lineTo(knobX, knobY); ctx.stroke();
  }
  ctx.strokeStyle = flash ? '#ffffff' : '#1c1917';
  ctx.lineWidth = 10.5;
  ctx.beginPath(); ctx.moveTo(c.fa[2].x - ux * 10, c.fa[2].y - uy * 10); ctx.lineTo(knobX, knobY); ctx.stroke();
  ctx.fillStyle = flash ? '#ffffff' : '#292524';
  ctx.beginPath(); ctx.arc(knobX, knobY, 13.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#0c0a09'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(knobX, knobY, 13.5, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = enraged ? '#ef4444' : '#f97316';
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + (enraged ? time * 3 : 0.6);
    ctx.beginPath();
    ctx.arc(knobX + Math.cos(a) * 11, knobY + Math.sin(a) * 11, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawAlertMark(ctx, e, c, d, time) {
  const r = e.type === 'brute' ? 12 : 9;
  const y = c.head.y - d.headR - r - 15 - Math.sin(time * 24) * 2;
  ctx.save();
  ctx.fillStyle = '#dc2626';
  ctx.beginPath(); ctx.arc(e.x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(e.x, y, r, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold ${e.type === 'brute' ? 19 : 14}px Tahoma, Arial, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.direction = 'ltr';
  ctx.fillText('!', e.x, y + 1);
  ctx.restore();
}

function drawEnemyHealthBar(ctx, e, c, d) {
  if (e.state === 'dead') return;
  const show = e.type === 'brute' || e.hp < e.maxHp || e.hpBarTimer > 0 || e.state === 'windup' || e.state === 'attack' || e.state === 'hurt';
  if (!show) return;
  const w = e.type === 'brute' ? 104 : 44;
  const h = e.type === 'brute' ? 8 : 5;
  const x = e.x - w / 2;
  const y = c.head.y - d.headR - (e.type === 'brute' ? 36 : 16);
  ctx.save();
  ctx.fillStyle = 'rgba(12,10,9,0.85)';
  roundRectPath(ctx, x - 2, y - 2, w + 4, h + 4, 4);
  ctx.fill();
  const ratio = clamp01(e.hp / e.maxHp);
  ctx.fillStyle = e.type === 'brute' ? (e.enraged ? '#ef4444' : '#f97316') : '#ef4444';
  roundRectPath(ctx, x, y, Math.max(0, w * ratio), h, 2.5);
  ctx.fill();
  if (e.type === 'brute') {
    ctx.fillStyle = e.enraged ? '#fecaca' : '#fde68a';
    ctx.font = 'bold 11px Tahoma, Arial, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    ctx.direction = 'rtl';
    ctx.fillText(e.enraged ? 'الحارس الغاضب' : 'الحارس', e.x, y - 5);
  }
  ctx.restore();
}

const ENEMY_CLOTH = Object.freeze({ crawler: '#dc2626', thrower: '#7c3aed', brute: '#991b1b', flyer: '#0d9488' });
const ENEMY_BACK = Object.freeze({ crawler: '#7f1d1d', thrower: '#4c1d95', brute: '#450a0a', flyer: '#115e59' });

function drawEnemy(ctx, e, S) {
  if (e.gone) return;
  const time = S.time;
  const d = DIMS[e.type];
  let alpha = 1;
  if (e.state === 'dead') alpha = 1 - clamp01((e.deadTime - 0.3) / 0.55);
  if (alpha <= 0.01) return;
  if (e.state !== 'dead') {
    const sy = e.type === 'flyer' ? (findSurfaceBelow(e.x, e.y, S) || WORLD.floorY) : e.baseY;
    const dist = Math.max(0, sy - e.y);
    const shrink = e.type === 'flyer' ? clamp(1 - dist / 260, 0.3, 0.9) : 1;
    const sh = e.type === 'brute' ? 1.6 : 1;
    drawGroundShadow(ctx, e.x, sy + 3, 24 * sh * shrink, 5.5 * sh * shrink, 0.16 * shrink);
  }
  const flash = e.hitFlash > 0;
  if (e.type === 'flyer') {
    const pose = flyerPose(e, time);
    const c = toCanvasJoints(buildSkeleton(pose, d), e.x, e.y, e.facing);
    drawFlyer(ctx, e, c, d, flash, alpha, time, S);
    drawEnemyHealthBar(ctx, e, c, d);
    if (e.state === 'windup') drawAlertMark(ctx, e, c, d, time);
    return;
  }
  const anim = enemyRigAnim(e, ENEMY_TYPES[e.type]);
  const c = drawInkRig(ctx, {
    x: e.x, y: e.y, scale: INK_SCALE[e.type], facing: e.facing,
    clip: anim.clip, t: anim.t, dt: S.drawDt || 0, time, alpha,
    cloth: e.enraged && e.type === 'brute' ? '#b91c1c' : (ENEMY_CLOTH[e.type] || '#1d4ed8'),
    back: ENEMY_BACK[e.type] || '#1e3a8a', flash,
    blade: false, state: e,
  });
  if (e.type === 'crawler') drawCrawler(ctx, e, c, d, flash, alpha);
  else if (e.type === 'thrower') drawThrower(ctx, e, c, d, flash, alpha, time, S);
  else drawBrute(ctx, e, c, d, flash, alpha, time);
  drawEnemyHealthBar(ctx, e, c, d);
  if (e.state === 'windup') drawAlertMark(ctx, e, c, d, time);
}

// ---------- atmospheric background ----------
function drawInkSun(ctx, x, y, time, pal) {
  ctx.save();
  // Soft painterly outer aura
  const grd = ctx.createRadialGradient(x, y, 22, x, y, 92);
  grd.addColorStop(0, pal.sun);
  grd.addColorStop(0.55, 'rgba(255,235,215,0.22)');
  grd.addColorStop(1, 'rgba(255,235,215,0)');
  ctx.fillStyle = grd;
  ctx.beginPath(); ctx.arc(x, y, 92, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 0.92;
  ctx.fillStyle = pal.sun;
  ctx.beginPath(); ctx.arc(x, y, 46, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 0.55;
  ctx.strokeStyle = pal.sunRing;
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(x, y, 48 + Math.sin(time * 1.4) * 2.5, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}

function drawCloud(ctx, x, y, s, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = 'rgba(148,163,184,0.34)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(x, y, 20 * s, 0, Math.PI * 2);
  ctx.arc(x + 24 * s, y - 8 * s, 26 * s, 0, Math.PI * 2);
  ctx.arc(x + 52 * s, y, 19 * s, 0, Math.PI * 2);
  ctx.rect(x, y, 52 * s, 18 * s);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x, y, 20 * s, Math.PI * 0.05, Math.PI * 1.05); ctx.stroke();
  ctx.beginPath();
  ctx.arc(x + 24 * s, y - 8 * s, 26 * s, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
  ctx.beginPath();
  ctx.arc(x + 52 * s, y, 19 * s, Math.PI * 1.8, Math.PI * 0.55); ctx.stroke();
  ctx.restore();
}

function drawMountainRange(ctx, offset, baseY, height, fill, ridge, seed) {
  const step = 190;
  const W = VIEW.width;
  const start = Math.floor(offset / step) - 1;
  ctx.save();
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(-120, baseY + 60);
  for (let i = start; i < start + 9; i++) {
    const x0 = i * step - offset;
    const peak = height * (0.55 + hash01(i * 3.7 + seed * 17) * 0.45);
    ctx.lineTo(x0, baseY);
    ctx.lineTo(x0 + step * 0.5, baseY - peak);
    ctx.lineTo(x0 + step, baseY);
  }
  ctx.lineTo(W + 140, baseY + 60);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = ridge;
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  for (let i = start; i < start + 9; i++) {
    const x0 = i * step - offset;
    const peak = height * (0.55 + hash01(i * 3.7 + seed * 17) * 0.45);
    ctx.beginPath();
    ctx.moveTo(x0 + step * 0.5, baseY - peak);
    ctx.lineTo(x0 + step * 0.78, baseY - peak * 0.42);
    ctx.stroke();
  }
  ctx.restore();
}

// Subtle sumi-e ink bamboo & brush-arch silhouettes in parallax for artistic richness.
function drawParallaxProps(ctx, camX, time) {
  const offset = camX * 0.42;
  ctx.save();
  const spacing = 420;
  const first = Math.floor(offset / spacing) - 1;
  for (let i = first; i < first + 5; i++) {
    const bx = i * spacing - offset + 120;
    const sway = Math.sin(time * 0.9 + i * 1.7) * 4;
    if (hash01(i * 4.3 + 1) > 0.45) {
      // Distant ink bamboo grove.
      ctx.strokeStyle = 'rgba(30,41,59,0.09)';
      ctx.lineCap = 'round';
      for (let s = 0; s < 3; s++) {
        const sx = bx + s * 16;
        const sh = 140 + hash01(i * 11 + s) * 70;
        ctx.lineWidth = 4 - s * 0.7;
        ctx.beginPath();
        ctx.moveTo(sx, WORLD.floorY + 20);
        ctx.quadraticCurveTo(sx + sway * 0.5, WORLD.floorY - sh * 0.5, sx + sway + (s - 1) * 6, WORLD.floorY - sh);
        ctx.stroke();
        // Delicate ink leaves.
        ctx.fillStyle = 'rgba(30,41,59,0.075)';
        for (let l = 0; l < 2; l++) {
          const lx = sx + sway * 0.8 + (l ? 8 : -8);
          const ly = WORLD.floorY - sh * (0.68 + l * 0.22);
          ctx.beginPath();
          ctx.ellipse(lx, ly, 10, 2.8, l ? -0.45 : 0.45, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else {
      // Distant brush-arch lantern gate.
      ctx.strokeStyle = 'rgba(28,25,23,0.08)';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(bx, WORLD.floorY + 20); ctx.lineTo(bx + 4, WORLD.floorY - 92);
      ctx.moveTo(bx + 54, WORLD.floorY + 20); ctx.lineTo(bx + 50, WORLD.floorY - 92);
      ctx.moveTo(bx - 12, WORLD.floorY - 90); ctx.quadraticCurveTo(bx + 27, WORLD.floorY - 102, bx + 66, WORLD.floorY - 90);
      ctx.moveTo(bx - 4, WORLD.floorY - 72); ctx.lineTo(bx + 58, WORLD.floorY - 72);
      ctx.stroke();
      // Gently swinging faint lantern.
      const lx = bx + 27 + Math.sin(time * 1.6 + i) * 3;
      ctx.fillStyle = 'rgba(245,158,11,0.16)';
      ctx.beginPath(); ctx.ellipse(lx, WORLD.floorY - 58, 5.5, 7, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

function drawBirds(ctx, offset, time) {
  ctx.save();
  ctx.strokeStyle = 'rgba(30,41,59,0.5)';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const bx = ((i * 260 + time * 15 - offset) % (VIEW.width + 160) + VIEW.width + 160) % (VIEW.width + 160) - 80;
    const by = 118 + i * 26 + Math.sin(time * 1.2 + i * 2) * 6;
    const flap = Math.sin(time * 7 + i * 1.7) * 4.2;
    ctx.beginPath();
    ctx.moveTo(bx - 9, by - flap);
    ctx.quadraticCurveTo(bx - 4, by - 4, bx, by);
    ctx.quadraticCurveTo(bx + 4, by - 4, bx + 9, by - flap);
    ctx.stroke();
  }
  ctx.restore();
}

function drawAmbientMotes(ctx, camX, time) {
  ctx.save();
  for (let i = 0; i < 18; i++) {
    const speed = 10 + (i % 5) * 4;
    const wx = ((i * 113 + time * speed - camX * (0.25 + (i % 3) * 0.14)) % (VIEW.width + 80) + VIEW.width + 80) % (VIEW.width + 80) - 40;
    const wy = 90 + ((i * 67 + Math.sin(time * 0.8 + i) * 32) % 340);
    const r = 1.4 + (i % 3) * 0.85;
    ctx.globalAlpha = 0.18 + 0.12 * Math.sin(time * 2 + i * 1.3);
    ctx.fillStyle = i % 4 === 0 ? '#6366f1' : '#334155';
    ctx.beginPath();
    ctx.ellipse(wx, wy, r * 1.3, r, time * 0.6 + i, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function getBlendedPalette(S) {
  const from = ZONE_PALETTES[clamp(S.prevZoneIndex, 0, ZONE_PALETTES.length - 1)] || ZONE_PALETTES[0];
  const to = ZONE_PALETTES[clamp(S.zoneIndex, 0, ZONE_PALETTES.length - 1)] || ZONE_PALETTES[0];
  const t = clamp01(S.zoneBlend !== undefined ? S.zoneBlend : 1);
  if (t >= 0.999) return to;
  return {
    wash: lerpHex(from.wash, to.wash, t),
    far: lerpHex(from.far, to.far, t),
    near: lerpHex(from.near, to.near, t),
    sun: lerpHex(from.sun, to.sun, t),
    sunRing: lerpHex(from.sunRing, to.sunRing, t),
  };
}

function drawBackground(ctx, camX, time, S) {
  const W = VIEW.width, H = VIEW.height;
  const pal = getBlendedPalette(S);
  ctx.fillStyle = '#fbf9f2';
  ctx.fillRect(0, 0, W, H);
  // Blended zone wash sky.
  const grad = ctx.createLinearGradient(0, 0, 0, H * 0.86);
  grad.addColorStop(0, pal.wash);
  grad.addColorStop(1, 'rgba(251,249,242,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  // Subtle real paper grain texture!
  const grain = getPaperPattern(ctx);
  if (grain) {
    ctx.fillStyle = grain;
    ctx.fillRect(0, 0, W, H);
  }
  // Notebook ruled lines & red margin.
  ctx.strokeStyle = 'rgba(148,163,184,0.16)';
  ctx.lineWidth = 1;
  for (let y = 62; y < H - 30; y += 46) {
    ctx.beginPath(); ctx.moveTo(0, y + 0.5); ctx.lineTo(W, y + 0.5); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(239,68,68,0.14)';
  ctx.beginPath(); ctx.moveTo(60.5, 0); ctx.lineTo(60.5, H); ctx.stroke();

  drawInkSun(ctx, 820 - camX * 0.035, 108, time, pal);
  for (let i = 0; i < 6; i++) {
    const span = W + 360;
    const cx = (((i * 290 + 80 - camX * 0.2 - time * 9 + i * 53) % span) + span) % span - 180;
    const cy = 78 + hash01(i + 3) * 116;
    drawCloud(ctx, cx, cy, 0.7 + hash01(i * 2.3) * 0.55, 0.76);
  }
  drawMountainRange(ctx, camX * 0.16, 430, 190, pal.far, 'rgba(148,163,184,0.42)', 1);
  drawMountainRange(ctx, camX * 0.32, 440, 130, pal.near, 'rgba(100,116,139,0.4)', 2);
  drawParallaxProps(ctx, camX, time);
  drawBirds(ctx, camX * 0.28, time);
  drawAmbientMotes(ctx, camX, time);
}

// ---------- world terrain ----------
function groundWobble(x) {
  return Math.sin(x * 0.045 + 0.6) * 2.2 + Math.sin(x * 0.11) * 1.1;
}

function drawPits(ctx, camX, time) {
  for (let i = 0; i < GROUND.length - 1; i++) {
    const x1 = GROUND[i].x2, x2 = GROUND[i + 1].x1;
    if (x2 < camX - 40 || x1 > camX + VIEW.width + 40) continue;
    const top = WORLD.floorY - 26;
    const grad = ctx.createLinearGradient(0, top, 0, VIEW.height + 20);
    grad.addColorStop(0, 'rgba(23,23,23,0)');
    grad.addColorStop(0.28, 'rgba(24,20,36,0.74)');
    grad.addColorStop(1, '#050508');
    ctx.fillStyle = grad;
    ctx.fillRect(x1, top, x2 - x1, VIEW.height + 20 - top);

    // Rising ink bubbles & abyss sheen!
    ctx.save();
    for (let k = 0; k < 4; k++) {
      const cycle = (time * 0.65 + hash01(i * 13 + k * 7)) % 1;
      const bx = x1 + 24 + ((x2 - x1 - 48) * hash01(i * 5 + k * 3.1));
      const by = VIEW.height - cycle * 66;
      ctx.globalAlpha = Math.sin(cycle * Math.PI) * 0.42;
      ctx.fillStyle = k % 2 === 0 ? '#4c1d95' : '#334155';
      ctx.beginPath(); ctx.arc(bx, by, 2.5 + cycle * 4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    // Animated ink drips hanging from both edges.
    ctx.fillStyle = '#141414';
    for (let k = 0; k < 3; k++) {
      const dx = x1 + 6 + k * 9;
      const len = 16 + hash01(i * 7 + k) * 30 + Math.sin(time * 1.8 + k) * 3.5;
      ctx.beginPath(); ctx.moveTo(dx - 4, WORLD.floorY + 4); ctx.quadraticCurveTo(dx, WORLD.floorY + len, dx + 4, WORLD.floorY + 4); ctx.closePath(); ctx.fill();
      const dx2 = x2 - 6 - k * 9;
      const len2 = 16 + hash01(i * 9 + k + 4) * 30 + Math.cos(time * 1.5 + k) * 3.5;
      ctx.beginPath(); ctx.moveTo(dx2 - 4, WORLD.floorY + 4); ctx.quadraticCurveTo(dx2, WORLD.floorY + len2, dx2 + 4, WORLD.floorY + 4); ctx.closePath(); ctx.fill();
    }
  }
}

function drawGroundSegment(ctx, x1, x2, time) {
  const top = WORLD.floorY;
  const bottom = VIEW.height + 70;
  ctx.save();
  ctx.fillStyle = '#141414';
  ctx.beginPath();
  ctx.moveTo(x1, bottom);
  ctx.lineTo(x1, top + 5);
  for (let x = x1; x <= x2; x += 24) ctx.lineTo(x, top + groundWobble(x));
  ctx.lineTo(x2, top + 5);
  ctx.lineTo(x2, bottom);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.11)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  let first = true;
  for (let x = x1 + 10; x <= x2 - 10; x += 24) {
    const y = top + groundWobble(x) + 5;
    if (first) { ctx.moveTo(x, y); first = false; } else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.055)';
  ctx.lineWidth = 2;
  for (let x = x1 + 20; x < x2; x += 40) {
    const len = 12 + ((x * 7) % 11);
    ctx.beginPath(); ctx.moveTo(x, top + 22); ctx.lineTo(x - 12, top + 32 + len); ctx.stroke();
  }
  // Ink reeds gently swaying in the valley wind!
  ctx.strokeStyle = '#141414';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  for (let x = x1 + 46; x < x2 - 40; x += 118) {
    if (hash01(x * 0.37) < 0.35) continue;
    const h = 9 + hash01(x) * 11;
    const sway = Math.sin(time * 1.9 + x * 0.025) * 3.8;
    ctx.beginPath(); ctx.moveTo(x, top + 1); ctx.quadraticCurveTo(x + sway * 0.5, top - h * 0.6, x + sway + 2.5, top - h); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + 5, top + 1); ctx.quadraticCurveTo(x + 5 + sway * 0.3, top - h * 0.5, x + 5 + sway * 0.8 - 2, top - h * 0.8); ctx.stroke();
  }
  ctx.restore();
}

// Persistent fading calligraphy splatters on the ground.
function drawStains(ctx, stains, camX) {
  if (!stains || !stains.length) return;
  for (const st of stains) {
    if (st.x < camX - 80 || st.x > camX + VIEW.width + 80) continue;
    const a = clamp01(st.life / st.maxLife) * 0.65;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = st.color;
    ctx.beginPath();
    ctx.ellipse(st.x, st.y + 3, st.r, st.r * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < st.dots.length; i++) {
      const d = st.dots[i];
      ctx.beginPath();
      ctx.ellipse(st.x + d.dx, st.y + 3 + d.dy, d.r, d.r * 0.35, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawPlatform(ctx, x, y, w, opts = {}) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#141414';
  ctx.lineWidth = 12;
  ctx.beginPath(); ctx.moveTo(x + 6, y + 7); ctx.lineTo(x + w - 6, y + 7); ctx.stroke();
  ctx.strokeStyle = opts.moving ? '#785a2c' : '#333338';
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(x + 6, y + 7); ctx.lineTo(x + w - 6, y + 7); ctx.stroke();
  ctx.strokeStyle = 'rgba(20,20,20,0.52)';
  ctx.lineWidth = 2;
  for (let i = 1; i <= 3; i++) {
    const px = x + (w * i) / 4;
    ctx.beginPath(); ctx.moveTo(px, y + 13); ctx.lineTo(px - 4, y + 20); ctx.stroke();
  }
  if (opts.moving) {
    for (const fx of [0.22, 0.78]) {
      const cx = x + w * fx, cy = y + 21;
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(cx, cy, 5, opts.spin || 0, (opts.spin || 0) + Math.PI * 1.45); ctx.stroke();
    }
  }
  ctx.restore();
}

function drawSpikes(ctx, sp) {
  const top = WORLD.floorY + 1;
  const step = 13;
  ctx.save();
  for (let x = sp.x1; x < sp.x2 - 2; x += step) {
    const w = Math.min(step, sp.x2 - x);
    const h = 15 + hash01(x * 0.31) * 4;
    ctx.fillStyle = '#7f1d1d';
    ctx.beginPath();
    ctx.moveTo(x, top); ctx.lineTo(x + w * 0.5, top - h); ctx.lineTo(x + w, top);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#1c1917'; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.strokeStyle = 'rgba(252,165,165,0.7)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(x + w * 0.5, top - h + 2); ctx.lineTo(x + w * 0.5, top - h * 0.45); ctx.stroke();
  }
  ctx.restore();
}

function drawCrate(ctx, c, time) {
  const s = CRATE_SIZE;
  const x = c.x - s / 2, y = c.y - s;
  const shake = c.hitFlash > 0 ? Math.sin(time * 90) * 2.5 * clamp01(c.hitFlash / 0.15) : 0;
  ctx.save();
  ctx.translate(shake, 0);
  ctx.fillStyle = '#efe6cf';
  roundRectPath(ctx, x, y, s, s, 6);
  ctx.fill();
  ctx.strokeStyle = '#1c1917'; ctx.lineWidth = 3; ctx.stroke();
  ctx.strokeStyle = 'rgba(28,25,23,0.45)'; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x + s * 0.2, y + 3); ctx.lineTo(x + s * 0.2, y + s - 3);
  ctx.moveTo(x + s * 0.8, y + 3); ctx.lineTo(x + s * 0.8, y + s - 3);
  ctx.stroke();
  ctx.fillStyle = c.drop === 'heart' ? '#b91c1c' : '#d97706';
  ctx.beginPath(); ctx.arc(x + s / 2, y + s / 2, 5.5, 0, Math.PI * 2); ctx.fill();
  if (c.hp <= 1) {
    ctx.strokeStyle = '#1c1917'; ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(x + 8, y + 6); ctx.lineTo(x + 18, y + 17); ctx.lineTo(x + 10, y + 24); ctx.lineTo(x + 22, y + 34);
    ctx.stroke();
  }
  ctx.restore();
}

function drawCheckpoint(ctx, cp, time) {
  const baseY = WORLD.floorY;
  ctx.save();
  ctx.strokeStyle = '#1c1917'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(cp.x, baseY); ctx.lineTo(cp.x, baseY - 74); ctx.stroke();
  const w = 34, h = 22;
  const t = time * (cp.active ? 7 : 2.5);
  ctx.beginPath();
  ctx.moveTo(cp.x, baseY - 72);
  for (let i = 0; i <= 6; i++) { const u = i / 6; ctx.lineTo(cp.x + u * w, baseY - 72 + Math.sin(t - u * 4) * 3 * u); }
  for (let i = 6; i >= 0; i--) { const u = i / 6; ctx.lineTo(cp.x + u * w, baseY - 72 + h + Math.sin(t - u * 4 - 0.5) * 3 * u - u * 3); }
  ctx.closePath();
  ctx.fillStyle = cp.active ? '#2563eb' : 'rgba(120,113,108,0.32)'; ctx.fill();
  ctx.strokeStyle = cp.active ? '#1e3a8a' : 'rgba(68,64,60,0.6)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = cp.active ? '#fbbf24' : '#78716c';
  ctx.beginPath(); ctx.arc(cp.x, baseY - 76, 4.5, 0, Math.PI * 2); ctx.fill();
  if (cp.flash > 0) {
    const k = 1 - clamp01(cp.flash / 0.6);
    ctx.globalAlpha = 0.72 * (1 - k);
    ctx.strokeStyle = '#3b82f6'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cp.x, baseY - 40, 20 + k * 56, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}

function drawGateAndGoal(ctx, S, time) {
  const top = GATE.top, bottom = WORLD.floorY;
  const left = GATE.x - GATE.w / 2 + 6;
  ctx.save();
  ctx.fillStyle = '#1c1917';
  roundRectPath(ctx, left - 15, top - 18, 12, bottom - top + 20, 4); ctx.fill();
  roundRectPath(ctx, left + GATE.w - 4, top - 18, 12, bottom - top + 20, 4); ctx.fill();
  if (!S.gateOpen) {
    const grad = ctx.createLinearGradient(0, top, 0, bottom);
    grad.addColorStop(0, 'rgba(124,58,237,0.55)');
    grad.addColorStop(1, 'rgba(30,27,75,0.94)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(left, top);
    for (let y = top; y <= bottom; y += 10) ctx.lineTo(left + Math.sin(y * 0.08 + time * 4) * 3.5, y);
    ctx.lineTo(left + GATE.w, bottom);
    for (let y = bottom; y >= top; y -= 10) ctx.lineTo(left + GATE.w + Math.sin(y * 0.09 - time * 4) * 3.5, y);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(196,181,253,0.65)'; ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      const y = top + 24 + i * 36 + Math.sin(time * 3 + i) * 4;
      ctx.beginPath(); ctx.moveTo(left + 5, y); ctx.lineTo(left + GATE.w - 5, y); ctx.stroke();
    }
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath(); ctx.arc(GATE.x, (top + bottom) / 2, 13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1c1917';
    ctx.font = 'bold 14px Tahoma, Arial, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.direction = 'rtl';
    ctx.fillText('ق', GATE.x, (top + bottom) / 2 + 1);
    if (S.hero.x > GATE.x - 320) {
      ctx.font = 'bold 13px Tahoma, Arial, sans-serif';
      ctx.fillStyle = '#b45309';
      ctx.textAlign = 'center';
      ctx.fillText(`اهزم كل الأعداء لفتح البوابة (${S.enemiesAlive})`, GATE.x - 20, top - 34);
    }
  } else {
    const k = clamp01((time - S.gateOpenTime) / 0.6);
    if (k < 1) {
      ctx.globalAlpha = 1 - k;
      ctx.fillStyle = 'rgba(167,139,250,0.6)';
      ctx.fillRect(left, top - k * 120, GATE.w, 120);
      ctx.globalAlpha = 1;
    }
    const glow = ctx.createLinearGradient(0, bottom, 0, top - 20);
    glow.addColorStop(0, 'rgba(251,191,36,0.32)');
    glow.addColorStop(1, 'rgba(251,191,36,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(left, top - 20, GATE.w, bottom - top + 20);
  }
  const gy = bottom - 84;
  const pulse = 1 + Math.sin(time * 3.2) * 0.08;
  ctx.save();
  ctx.translate(GOAL_X, gy);
  if (S.gateOpen) {
    ctx.globalAlpha = 0.9; ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, 44 * pulse, 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = 0.4;
    ctx.beginPath(); ctx.arc(0, 0, 56 * pulse, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = S.gateOpen ? '#fbbf24' : '#a8a29e';
  ctx.strokeStyle = '#1c1917'; ctx.lineWidth = 3;
  drawStar(ctx, 0, 0, 24 * pulse, 10 * pulse, 5, time * (S.gateOpen ? 1.6 : 0.3));
  ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.fillStyle = S.gateOpen ? '#b45309' : 'rgba(87,83,78,0.75)';
  ctx.font = 'bold 13px Tahoma, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.direction = 'rtl';
  ctx.fillText('النهاية', GOAL_X, gy - 36);
  ctx.restore();
}

function drawStartSign(ctx, camX) {
  const fade = clamp(1 - (camX - 20) / 220, 0, 1);
  if (fade <= 0.02) return;
  ctx.save();
  ctx.globalAlpha = fade;
  ctx.fillStyle = 'rgba(28,25,23,0.68)';
  ctx.font = 'bold 13px Tahoma, Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.direction = 'rtl';
  ctx.fillText('خط أفقي: سطح صلب  •  عمودي: جدار  •  دائرة: درع أو صخرة', 110, 326);
  ctx.fillText('خط سريع على عدو: قطع  •  خربشة: صعقة متسلسلة', 110, 348);
  ctx.restore();
}

// The drawn surface keeps the drawn path: a bridge or a ramp.
function drawBridges(ctx, S) {
  for (const b of S.bridges) {
    const fade = b.life < 1.5 ? clamp(b.life / 1.5, 0, 1) : 1;
    const reveal = easeOutCubic(clamp01((b.age || 1) / 0.2));
    const pts = b.pts && b.pts.length > 1 ? b.pts : [{ x: b.x, y: b.y }, { x: b.x + b.w, y: b.y }];
    const upto = Math.max(1, Math.ceil((pts.length - 1) * reveal));
    ctx.save();
    ctx.globalAlpha = 0.45 + 0.55 * fade;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i <= upto; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.strokeStyle = b.gold ? 'rgba(248,250,252,0.55)' : 'rgba(103,232,249,0.3)';
    ctx.lineWidth = 18; ctx.stroke();
    ctx.strokeStyle = b.crossed ? '#0e7490' : '#111827';
    ctx.lineWidth = 10; ctx.stroke();
    ctx.strokeStyle = b.gold ? '#f8fafc' : (b.crossed ? '#67e8f9' : '#0e7490');
    ctx.lineWidth = 2.4; ctx.stroke();
    // Thin life-bar accent under the path.
    const ratio = clamp01(b.life / b.maxLife);
    ctx.fillStyle = b.gold ? '#f8fafc' : (b.crossed ? '#67e8f9' : '#0e7490');
    ctx.fillRect(b.x + 4, b.y + 12.5, Math.max(0, (b.w - 8) * ratio), 2);
    ctx.restore();
  }
}

function drawWalls(ctx, S) {
  if (!S.walls) return;
  for (const wl of S.walls) {
    const fade = wl.life < 1.3 ? clamp(wl.life / 1.3, 0, 1) : 1;
    const reveal = easeOutCubic(clamp01((wl.age || 1) / 0.18));
    const pts = wl.pts && wl.pts.length > 1 ? wl.pts : [{ x: wl.x, y: wl.y1 }, { x: wl.x, y: wl.y2 }];
    const x = wl.x - wl.w / 2;
    const y = wl.y2 - wl.h * reveal;
    const shake = wl.hitFlash > 0 ? Math.sin(S.time * 95) * 3 * clamp01(wl.hitFlash / 0.16) : 0;
    ctx.save();
    ctx.translate(shake, 0);
    ctx.globalAlpha = 0.5 + 0.5 * fade;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const py = wl.y2 + (pts[i].y - wl.y2) * reveal;
      if (i === 0) ctx.moveTo(pts[i].x, py); else ctx.lineTo(pts[i].x, py);
    }
    ctx.strokeStyle = wl.hitFlash > 0 ? '#ffffff' : (wl.gold ? '#f8fafc' : '#0e7490');
    ctx.lineWidth = 20; ctx.stroke();
    ctx.strokeStyle = '#67e8f9';
    ctx.lineWidth = 2.2; ctx.stroke();
    // Inner brush rune.
    ctx.strokeStyle = 'rgba(147,197,253,0.45)';
    ctx.lineWidth = 2;
    for (let ry = y + 18; ry < wl.y2 - 14; ry += 24) {
      ctx.beginPath(); ctx.moveTo(x + 4, ry); ctx.lineTo(x + wl.w - 4, ry - 6); ctx.stroke();
    }
    // Cracks when damaged.
    if (wl.hits < INK.wallHits) {
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(wl.x - 4, y + drawH * 0.25); ctx.lineTo(wl.x + 5, y + drawH * 0.45); ctx.lineTo(wl.x - 3, y + drawH * 0.68);
      ctx.stroke();
    }
    // Durability pips above wall.
    for (let i = 0; i < INK.wallHits; i++) {
      const px = wl.x + (i - (INK.wallHits - 1) / 2) * 10;
      ctx.fillStyle = i < wl.hits ? '#60a5fa' : 'rgba(148,163,184,0.35)';
      ctx.beginPath(); ctx.arc(px, y - 9, 3.3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
}

function drawSlashes(ctx, S) {
  if (!S.slashes) return;
  for (const sl of S.slashes) {
    const k = clamp01(sl.life / sl.maxLife);
    const dx = sl.x2 - sl.x1, dy = sl.y2 - sl.y1;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    const bulge = (1 - k) * 18;
    ctx.save();
    ctx.globalAlpha = Math.min(1, k * 1.45);
    ctx.lineCap = 'round';
    // Wide outer ink slash glow.
    ctx.strokeStyle = 'rgba(14,165,233,0.45)';
    ctx.lineWidth = 22 * k + 4;
    ctx.beginPath(); ctx.moveTo(sl.x1, sl.y1);
    ctx.quadraticCurveTo((sl.x1 + sl.x2) / 2 + nx * bulge, (sl.y1 + sl.y2) / 2 + ny * bulge, sl.x2, sl.y2);
    ctx.stroke();
    // Dark sumi-e blade ribbon.
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 10 * k + 2;
    ctx.stroke();
    // Razor white core line.
    ctx.strokeStyle = '#f0f9ff';
    ctx.lineWidth = 3.6 * k + 1;
    ctx.stroke();
    ctx.restore();
  }
}

function drawBoltSegment(ctx, x1, y1, x2, y2, seed, jitter) {
  const steps = 7;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  for (let i = 1; i < steps; i++) {
    const u = i / steps;
    const nx = lerp(x1, x2, u) + Math.sin(seed + i * 2.13) * jitter * (1 - Math.abs(u - 0.5) * 1.4);
    const ny = lerp(y1, y2, u) + Math.cos(seed + i * 1.71) * jitter * 0.35;
    ctx.lineTo(nx, ny);
  }
  ctx.lineTo(x2, y2);
}

function drawBolts(ctx, S) {
  for (const bolt of S.bolts) {
    const k = clamp01(bolt.life / bolt.maxLife);
    ctx.save();
    ctx.globalAlpha = clamp(k * 1.5, 0, 1);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // Main vertical bolt.
    ctx.strokeStyle = '#a78bfa'; ctx.lineWidth = 7 * k + 2;
    ctx.shadowColor = '#7c3aed'; ctx.shadowBlur = 18;
    drawBoltSegment(ctx, bolt.x + (bolt.seed % 1 - 0.5) * 34, -10, bolt.x, bolt.y, bolt.seed, 28);
    ctx.stroke();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.2; ctx.shadowBlur = 0;
    ctx.stroke();
    // Secondary chain lightning arcs jumping between enemies!
    if (bolt.chains && bolt.chains.length) {
      for (const ch of bolt.chains) {
        ctx.strokeStyle = '#c4b5fd'; ctx.lineWidth = 4.5 * k + 1;
        drawBoltSegment(ctx, ch.x1, ch.y1, ch.x2, ch.y2, ch.seed, 16);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.6;
        ctx.stroke();
      }
    }
    ctx.fillStyle = 'rgba(196,181,253,0.4)';
    ctx.beginPath(); ctx.arc(bolt.x, bolt.y, 32 * k + 8, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

function drawShieldBubble(ctx, S) {
  const p = S.hero;
  if (!p || p.shieldHits <= 0) return;
  const t = S.time;
  const cy = p.y - 46;
  const r = 56 + Math.sin(t * 6) * 2.5;
  ctx.save();
  ctx.globalAlpha = 0.78;
  const grd = ctx.createRadialGradient(p.x, cy, 8, p.x, cy, r + 4);
  grd.addColorStop(0, 'rgba(191,219,254,0.10)');
  grd.addColorStop(0.7, 'rgba(56,189,248,0.22)');
  grd.addColorStop(1, 'rgba(37,99,235,0.45)');
  ctx.fillStyle = grd;
  // Shield keeps the perimeter of the drawn shape around the hero.
  if (p.shieldShape && p.shieldShape.length > 2) {
    ctx.beginPath();
    for (let i = 0; i < p.shieldShape.length; i++) {
      const pt = p.shieldShape[i];
      const x = p.x + pt.dx, y = cy + pt.dy;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = p.shieldGold ? '#f8fafc' : 'rgba(196,181,253,0.9)';
    ctx.lineWidth = 3;
    ctx.stroke();
  } else {
    ctx.beginPath(); ctx.arc(p.x, cy, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(186,230,253,0.9)'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.arc(p.x, cy, r, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.globalAlpha = 0.4; ctx.strokeStyle = '#e0f2fe'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(p.x, cy, r - 9, t * 1.4, t * 1.4 + 1.9); ctx.stroke();
  // Orbiting glowing pips representing remaining shield hits (with reflect ability!).
  ctx.globalAlpha = 1;
  for (let i = 0; i < p.shieldHits; i++) {
    const a = t * 2.6 + (i * Math.PI * 2) / Math.max(1, p.shieldHits);
    const ox = p.x + Math.cos(a) * (r + 1);
    const oy = cy + Math.sin(a) * (r + 1);
    ctx.fillStyle = '#a78bfa';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(ox, oy, 5.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

// Ink still running along the line, before the shape becomes real.
function drawCasts(ctx, S) {
  if (!S.casts) return;
  for (const cast of S.casts) {
    const pts = cast.info.points || [];
    if (pts.length < 2) continue;
    const k = clamp01(cast.age / cast.settle);
    const reveal = easeOutCubic(k);
    const upto = Math.max(1, Math.ceil((pts.length - 1) * reveal));
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i <= upto; i++) ctx.lineTo(pts[i].x, pts[i].y);
    const inkLook = INKS[cast.info.ink || INK_BY_KIND[cast.kind] || 'magic'] || INKS.magic;
    ctx.strokeStyle = cast.gold ? 'rgba(248,250,252,0.75)' : hexToRgba(inkLook.glow, 0.55);
    ctx.lineWidth = 12 - k * 4;
    ctx.stroke();
    ctx.strokeStyle = cast.gold ? '#e2e8f0' : inkLook.color;
    ctx.lineWidth = 5 - k * 2;
    ctx.stroke();
    // The filled shape appears only at the end of the settle.
    if (k > 0.65) {
      ctx.globalAlpha = (k - 0.65) / 0.35;
      ctx.fillStyle = cast.gold ? 'rgba(248,250,252,0.24)' : 'rgba(124,58,237,0.18)';
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawRocks(ctx, S) {
  if (!S.rocks) return;
  for (const r of S.rocks) {
    ctx.save();
    ctx.translate(r.x, r.y);
    ctx.rotate(r.spin * 0.35);
    ctx.fillStyle = r.gold ? '#312e81' : '#3b0764';
    ctx.strokeStyle = r.gold ? '#f8fafc' : '#a78bfa';
    ctx.lineWidth = 3;
    ctx.beginPath();
    const sides = 8;
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      const rr = r.r * (0.82 + 0.18 * Math.sin(i * 2.3 + r.x));
      const px = Math.cos(a) * rr, py = Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.restore();
  }
}

function drawWorld(ctx, S, camX) {
  const minX = camX - 80, maxX = camX + VIEW.width + 80;
  drawPits(ctx, camX, S.time);
  for (const seg of GROUND) {
    if (seg.x2 < minX || seg.x1 > maxX) continue;
    drawGroundSegment(ctx, seg.x1, seg.x2, S.time);
  }
  drawStains(ctx, S.stains, camX);
  for (const sp of SPIKES) {
    if (sp.x2 < minX || sp.x1 > maxX) continue;
    drawSpikes(ctx, sp);
  }
  for (const pl of PLATFORMS) {
    if (pl.x + pl.w < minX || pl.x > maxX) continue;
    drawPlatform(ctx, pl.x, pl.y, pl.w, {});
  }
  for (const mv of S.moversPos) {
    if (mv.x2 < minX || mv.x1 > maxX) continue;
    drawPlatform(ctx, mv.x1, mv.y, mv.x2 - mv.x1, { moving: true, spin: S.time * 2.6 });
  }
  for (const cp of S.checkpoints) {
    if (cp.x < minX || cp.x > maxX) continue;
    drawCheckpoint(ctx, cp, S.time);
  }
  if (GOAL_X > minX - 100) drawGateAndGoal(ctx, S, S.time);
  for (const c of S.crates) {
    if (c.dead || c.x < minX || c.x > maxX) continue;
    drawCrate(ctx, c, S.time);
  }
  if (camX < 260) drawStartSign(ctx, camX);
  drawBridges(ctx, S);
  drawWalls(ctx, S);
  drawSlashes(ctx, S);
  drawBolts(ctx, S);
  drawCasts(ctx, S);
  drawRocks(ctx, S);
}

// ---------- live pressure-sensitive stroke & ghost preview ----------
const POWER_META = Object.freeze({
  bridge: { label: 'سطح صلب', color: '#334155', glow: '#94a3b8', cost: (info) => strokeInkCost('bridge', info) },
  wall: { label: 'جدار حبر', color: '#1d4ed8', glow: '#60a5fa', cost: (info) => strokeInkCost('wall', info) },
  shield: { label: 'درع بمحيطك', color: '#0284c7', glow: '#38bdf8', cost: (info) => strokeInkCost('shield', info) },
  slash: { label: 'قطع', color: '#0f172a', glow: '#38bdf8', cost: (info) => strokeInkCost('slash', info) },
  rock: { label: 'صخرة حبر', color: '#292524', glow: '#a8a29e', cost: (info) => strokeInkCost('rock', info) },
  strike: { label: 'صعقة متسلسلة', color: '#6d28d9', glow: '#a78bfa', cost: (info) => strokeInkCost('strike', info) },
});

function drawStroke(ctx, S) {
  let pts = null;
  let preview = null;
  if (S.stroke && S.stroke.points.length >= 2) {
    pts = S.stroke.points;
    preview = S.strokePreview;
  } else if (S.pending && S.pending.points.length >= 2) {
    pts = S.pending.points;
    preview = S.pending.power;
  }
  if (!pts) return;
  const inkId = preview && preview.ink ? preview.ink : S.inkSelected;
  const ink = INKS[inkId] || INKS.magic;
  const meta = preview && !preview.noTarget ? POWER_META[preview.kind] : null;
  const cost = preview ? (preview.cost === undefined ? (meta ? meta.cost(preview) : 0) : preview.cost) : 0;
  const affordable = cost === 0 || inkAmount(inkId) >= cost;
  const ghost = !preview || preview.noTarget;
  const baseColor = ghost ? '#f1f5f9' : (affordable ? ink.color : '#b91c1c');
  const glowColor = ghost ? '#94a3b8' : (affordable ? ink.glow : '#ef4444');

  ctx.save();
  // Ghost world preview before the player lifts their finger/mouse!
  if (preview && preview.kind) {
    ctx.save();
    ctx.globalAlpha = affordable ? 0.52 : 0.35;
    if (preview.kind === 'bridge') {
      ctx.strokeStyle = glowColor;
      ctx.lineWidth = 12;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.moveTo(preview.points[0].x, preview.points[0].y);
      for (let i = 1; i < preview.points.length; i++) ctx.lineTo(preview.points[i].x, preview.points[i].y);
      ctx.stroke();
    } else if (preview.kind === 'rock') {
      const r = clamp(preview.perimeter / (Math.PI * 2), 16, 70);
      ctx.fillStyle = hexToRgba(glowColor, 0.25);
      ctx.strokeStyle = baseColor; ctx.lineWidth = 2.4; ctx.setLineDash([7, 5]);
      ctx.beginPath(); ctx.arc(preview.x, preview.y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (preview.kind === 'wall') {
      const h = clamp(preview.h, 86, 175);
      ctx.fillStyle = glowColor;
      ctx.strokeStyle = baseColor;
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 5]);
      roundRectPath(ctx, preview.x - 10, preview.y2 - h, 20, h, 6);
      ctx.fill(); ctx.stroke();
    } else if (preview.kind === 'shield') {
      const hx = S.hero.x - S.camX, hy = S.hero.y - 46;
      ctx.strokeStyle = baseColor; ctx.lineWidth = 2.4; ctx.setLineDash([6, 6]);
      ctx.beginPath(); ctx.arc(hx, hy, 56, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 0.25;
      ctx.beginPath(); ctx.moveTo(preview.x, preview.y); ctx.lineTo(hx, hy); ctx.stroke();
    } else if (preview.kind === 'slash') {
      ctx.strokeStyle = glowColor; ctx.lineWidth = 10; ctx.setLineDash([8, 6]);
      ctx.beginPath(); ctx.moveTo(preview.x1, preview.y1); ctx.lineTo(preview.x2, preview.y2); ctx.stroke();
    } else if (preview.kind === 'strike') {
      ctx.strokeStyle = baseColor; ctx.fillStyle = hexToRgba(glowColor, 0.2); ctx.lineWidth = 2; ctx.setLineDash([8, 6]);
      ctx.beginPath(); ctx.arc(preview.x, preview.y, 138, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      // Highlight enemies inside lightning radius!
      ctx.setLineDash([]);
      const wx = preview.x + S.camX;
      for (const e of S.enemies) {
        if (e.state === 'dead' || e.gone) continue;
        const ey = e.y - ENEMY_TYPES[e.type].height * 0.55;
        if (Math.hypot(e.x - wx, ey - preview.y) <= 138) {
          ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 2.4;
          ctx.beginPath(); ctx.arc(e.x - S.camX, ey, 26, 0, Math.PI * 2); ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  // Variable-width calligraphy brush trail!
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (let i = 1; i < pts.length; i++) {
    const p0 = pts[i - 1], p1 = pts[i];
    const dist = Math.hypot(p1.x - p0.x, p1.y - p0.y);
    const w = clamp(8.5 - dist * 0.14, 2.8, 8.2);
    ctx.strokeStyle = hexToRgba(glowColor, 0.28);
    ctx.lineWidth = w + 7;
    ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
    if (ghost) {
      ctx.strokeStyle = 'rgba(15,23,42,0.9)';
      ctx.lineWidth = w + 3.4;
      ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
    }
    ctx.strokeStyle = baseColor;
    ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
  }

  // A quality drawing shimmers with white light instead of turning gold.
  if (preview && preview.gold && !ghost) {
    ctx.strokeStyle = '#f8fafc';
    ctx.globalAlpha = 0.3 + 0.5 * ((Math.sin(S.time * 8) + 1) / 2);
    ctx.lineWidth = 2.6;
    ctx.setLineDash([14, 22]);
    ctx.lineDashOffset = -S.time * 90;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }

  // Start ink bead.
  ctx.fillStyle = glowColor;
  ctx.beginPath(); ctx.arc(pts[0].x, pts[0].y, 4.5, 0, Math.PI * 2); ctx.fill();

  // Element name and cost, next to the brush tip.
  const tip = pts[pts.length - 1];
  const name = preview
    ? (preview.noTarget ? 'لا هدف' : (preview.label || (meta && meta.label) || 'غير مفهوم'))
    : 'غير مفهوم';
  const txt = ghost ? name : `${name} (${cost})`;
  ctx.font = 'bold 12px Tahoma, Arial, sans-serif';
  const tw = ctx.measureText(txt).width + 20;
  const tx = clamp(tip.x - tw / 2, 10, VIEW.width - tw - 10);
  const ty = clamp(tip.y - 40, 12, VIEW.height - 34);
  ctx.fillStyle = ghost ? 'rgba(87,83,78,0.92)' : (affordable ? 'rgba(15,23,42,0.9)' : 'rgba(127,29,29,0.92)');
  ctx.strokeStyle = glowColor; ctx.lineWidth = 1.6;
  roundRectPath(ctx, tx, ty, tw, 24, 12); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.direction = 'rtl';
  ctx.fillText(txt, tx + tw / 2, ty + 12.5);

  if (S.pending) {
    const box = PENDING_UI;
    ctx.fillStyle = 'rgba(15,23,42,0.9)';
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 2;
    roundRectPath(ctx, box.x, box.y, box.w, box.h, 9);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 18px Tahoma, Arial, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('✕', box.x + box.w / 2, box.y + box.h / 2 + 1);

    const hint = 'انقر على اللوحة للتأكيد • Esc أو ✕ للإلغاء';
    ctx.font = 'bold 12px Tahoma, Arial, sans-serif';
    const hw = ctx.measureText(hint).width + 24;
    const hx = clamp(VIEW.width / 2 - hw / 2, 10, VIEW.width - hw - 10);
    ctx.fillStyle = 'rgba(15,23,42,0.9)';
    ctx.strokeStyle = ink.glow;
    ctx.lineWidth = 1.4;
    roundRectPath(ctx, hx, 158, hw, 26, 13);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(hint, hx + hw / 2, 171);
  }
  ctx.restore();
}

// ---------- pickups, projectiles, particles ----------
function drawPickup(ctx, pk, time) {
  const bob = pk.fixed ? Math.sin(time * 3 + pk.x * 0.05) * 5 : Math.sin(time * 6 + pk.x) * 1.5;
  const y = pk.y + bob;
  ctx.save();
  if (pk.type === 'heart') {
    ctx.shadowColor = 'rgba(239,68,68,0.55)'; ctx.shadowBlur = 10;
    drawHeartShape(ctx, pk.x, y, 11.5, '#ef4444', '#7f1d1d');
  } else if (pk.type === 'black') {
    // A black droplet: the only picked-up food for the black ink.
    ctx.translate(pk.x, y);
    ctx.rotate(Math.sin(time * 2.2 + pk.x * 0.02) * 0.14);
    ctx.shadowColor = 'rgba(15,23,42,0.65)'; ctx.shadowBlur = 12;
    ctx.fillStyle = '#0f172a'; ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -15);
    ctx.bezierCurveTo(9, -4, 9, 9, 0, 9);
    ctx.bezierCurveTo(-9, 9, -9, -4, 0, -15);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(226,232,240,0.85)';
    ctx.beginPath(); ctx.ellipse(-2.6, -1.5, 2, 3.4, -0.4, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.translate(pk.x, y);
    ctx.rotate(Math.sin(time * 2.2 + pk.x * 0.02) * 0.18);
    ctx.shadowColor = 'rgba(139,92,246,0.65)'; ctx.shadowBlur = 12;
    ctx.fillStyle = '#8b5cf6'; ctx.strokeStyle = '#3b0764'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(0, -13); ctx.lineTo(9.5, 0); ctx.lineTo(0, 13); ctx.lineTo(-9.5, 0);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.shadowBlur = 0; ctx.fillStyle = '#fde68a';
    ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(4.5, -1); ctx.lineTo(0, 2); ctx.lineTo(-4.5, -1);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

function drawOrb(ctx, pr) {
  const r = pr.r;
  const reflected = Boolean(pr.fromHero);
  ctx.save();
  const grd = ctx.createRadialGradient(pr.x, pr.y, 0, pr.x, pr.y, r * 2.6);
  if (reflected) {
    grd.addColorStop(0, 'rgba(224,242,254,0.95)');
    grd.addColorStop(0.5, 'rgba(56,189,248,0.55)');
    grd.addColorStop(1, 'rgba(56,189,248,0)');
  } else {
    grd.addColorStop(0, 'rgba(240,171,252,0.92)');
    grd.addColorStop(0.5, 'rgba(192,132,252,0.48)');
    grd.addColorStop(1, 'rgba(192,132,252,0)');
  }
  ctx.fillStyle = grd;
  ctx.beginPath(); ctx.arc(pr.x, pr.y, r * 2.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = reflected ? '#0284c7' : '#7c3aed';
  ctx.beginPath(); ctx.arc(pr.x, pr.y, r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(pr.x, pr.y, r * 0.45, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawShockwave(ctx, w, time) {
  ctx.save();
  ctx.translate(w.x, WORLD.floorY + 2);
  ctx.scale(w.dir, 1);
  const h = 36 + Math.sin(time * 30 + w.x * 0.05) * 3.5;
  const grad = ctx.createLinearGradient(0, 0, 0, -h);
  grad.addColorStop(0, 'rgba(153,27,27,0.96)');
  grad.addColorStop(1, 'rgba(249,115,22,0.38)');
  ctx.globalAlpha = w.life < 0.15 ? clamp01(w.life / 0.15) : 1;
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(-18, 0);
  ctx.quadraticCurveTo(-6, -h * 1.05, 22, -h * 0.9);
  ctx.quadraticCurveTo(4, -h * 0.42, 12, 0);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#1c1917'; ctx.lineWidth = 3; ctx.stroke();
  ctx.strokeStyle = 'rgba(254,215,170,0.8)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-4, -h * 0.6); ctx.quadraticCurveTo(4, -h * 0.9, 16, -h * 0.78); ctx.stroke();
  ctx.restore();
}

function drawParticles(ctx, particles) {
  for (const pt of particles) {
    const ratio = clamp01(pt.life / pt.maxLife);
    if (pt.type === 'dot') {
      ctx.save();
      ctx.globalAlpha = ratio; ctx.fillStyle = pt.color;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, Math.max(0.5, pt.size * (0.4 + 0.6 * ratio)), 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    } else if (pt.type === 'spark') {
      ctx.save();
      ctx.globalAlpha = ratio; ctx.strokeStyle = pt.color; ctx.lineWidth = pt.size || 2.5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(pt.x, pt.y); ctx.lineTo(pt.x - pt.vx * 0.03, pt.y - pt.vy * 0.03); ctx.stroke();
      ctx.restore();
    } else if (pt.type === 'dust') {
      ctx.save();
      ctx.globalAlpha = ratio * 0.42; ctx.fillStyle = pt.color || '#b8b2a6';
      ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size * (1.6 - ratio * 0.7), 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    } else if (pt.type === 'ring') {
      ctx.save();
      ctx.globalAlpha = ratio * 0.85; ctx.strokeStyle = pt.color; ctx.lineWidth = 1.5 + 3 * ratio;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size + (1 - ratio) * (pt.grow || 40), 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    } else if (pt.type === 'star') {
      ctx.save();
      ctx.globalAlpha = ratio; ctx.fillStyle = pt.color;
      drawStar(ctx, pt.x, pt.y, pt.size * (0.6 + 0.4 * ratio), pt.size * 0.42, 4, pt.rot || 0);
      ctx.fill();
      ctx.restore();
    } else if (pt.type === 'text') {
      ctx.save();
      ctx.globalAlpha = Math.min(1, ratio * 1.6);
      ctx.font = `bold ${pt.size || 16}px Tahoma, Arial, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.direction = /^[+-]?\d/.test(String(pt.text)) ? 'ltr' : 'rtl';
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(12,10,9,0.86)';
      ctx.strokeText(pt.text, pt.x, pt.y);
      ctx.fillStyle = pt.color;
      ctx.fillText(pt.text, pt.x, pt.y);
      ctx.restore();
    }
  }
}

// ---------- dramatic screen-space polish ----------
function drawSpeedLines(ctx, S) {
  const p = S.hero;
  const active = p && (p.state === 'dash' || p.state === 'spin' || S.combo >= 8);
  if (!active) return;
  const intensity = p.state === 'dash' ? 0.24 : p.state === 'spin' ? 0.22 : clamp01((S.combo - 6) / 14) * 0.14;
  ctx.save();
  ctx.strokeStyle = `rgba(30,41,59,${intensity})`;
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  for (let i = 0; i < 10; i++) {
    const y = 70 + hash01(i * 7.3 + Math.floor(S.time * 24)) * 380;
    const len = 70 + hash01(i * 3.9 + Math.floor(S.time * 24)) * 120;
    const x = i % 2 === 0 ? 0 : VIEW.width - len;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + len, y); ctx.stroke();
  }
  ctx.restore();
}

function drawOffscreenIndicators(ctx, S) {
  let leftDist = Infinity, rightDist = Infinity;
  for (const e of S.enemies) {
    if (e.gone || e.state === 'dead') continue;
    if (e.x < S.camX + 10) leftDist = Math.min(leftDist, S.camX - e.x);
    if (e.x > S.camX + VIEW.width - 10) rightDist = Math.min(rightDist, e.x - (S.camX + VIEW.width));
  }
  const drawChip = (x, label) => {
    ctx.save();
    ctx.globalAlpha = 0.72 + 0.2 * Math.sin(S.time * 6);
    ctx.fillStyle = 'rgba(127,29,29,0.9)';
    ctx.strokeStyle = '#fca5a5'; ctx.lineWidth = 1.6;
    roundRectPath(ctx, x - 16, 265, 32, 32, 16); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.font = 'bold 16px Tahoma, Arial, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.direction = 'ltr';
    ctx.fillText(label, x, 281);
    ctx.restore();
  };
  if (isFinite(leftDist)) drawChip(24, '◀');
  if (isFinite(rightDist) && S.enemiesAlive <= 5) drawChip(VIEW.width - 24, '▶');
}

// ---------- direction-safe HUD ----------
function drawBar(ctx, x, y, w, h, ratio, colorA, colorB, glow) {
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  roundRectPath(ctx, x, y, w, h, h / 2); ctx.fill();
  const fillW = Math.max(0, w * clamp01(ratio));
  if (fillW > 0.5) {
    const grad = ctx.createLinearGradient(x, y, x + w, y);
    grad.addColorStop(0, colorA); grad.addColorStop(1, colorB);
    ctx.fillStyle = grad;
    if (glow) { ctx.shadowColor = colorB; ctx.shadowBlur = 10; }
    roundRectPath(ctx, x, y, Math.max(h, fillW), h, h / 2); ctx.fill();
    ctx.shadowBlur = 0;
  }
  ctx.restore();
}

const AI_MODE_CHIPS = Object.freeze({
  forward: { text: 'يتقدّم', fill: 'rgba(21,128,61,0.92)', edge: '#4ade80' },
  attack: { text: 'يقاتل', fill: 'rgba(185,28,28,0.92)', edge: '#fca5a5' },
  dodge: { text: 'يتفادى', fill: 'rgba(14,116,144,0.94)', edge: '#67e8f9' },
  dash: { text: 'ينـدفع', fill: 'rgba(3,105,161,0.94)', edge: '#7dd3fc' },
  climb: { text: 'يتسلّق', fill: 'rgba(30,64,175,0.92)', edge: '#93c5fd' },
  drop: { text: 'يهبط', fill: 'rgba(67,56,202,0.92)', edge: '#a5b4fc' },
  pickup: { text: 'يلتقط', fill: 'rgba(161,98,7,0.92)', edge: '#fde047' },
  back: { text: 'يتراجع', fill: 'rgba(30,64,175,0.92)', edge: '#60a5fa' },
  stop: { text: 'متوقّف', fill: 'rgba(180,83,9,0.92)', edge: '#fbbf24' },
});

function drawComboBadge(ctx, S) {
  if (!S.combo || S.combo < 2) return;
  const pop = S.comboPop > 0 ? 1 + 0.25 * clamp01(S.comboPop / 0.2) : 1;
  const tierColor = S.combo >= 12 ? '#f43f5e' : S.combo >= 7 ? '#fbbf24' : S.combo >= 4 ? '#38bdf8' : '#e2e8f0';
  ctx.save();
  ctx.translate(VIEW.width / 2, 122);
  ctx.scale(pop, pop);
  ctx.fillStyle = 'rgba(15,23,42,0.88)';
  ctx.strokeStyle = tierColor; ctx.lineWidth = 2;
  roundRectPath(ctx, -64, -15, 128, 30, 12); ctx.fill(); ctx.stroke();
  ctx.direction = 'ltr';
  ctx.font = 'bold 14px Tahoma, Arial, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = tierColor;
  ctx.fillText(`${S.combo}x COMBO`, 0, 1);
  ctx.restore();
}

// A sketchbook page: a small parchment with a golden seal.
function drawPage(ctx, pg, time) {
  const y = pg.y + Math.sin(time * 3 + pg.x * 0.05) * 4;
  ctx.save();
  ctx.translate(pg.x, y);
  ctx.rotate(Math.sin(time * 2 + pg.x * 0.01) * 0.06);
  ctx.shadowColor = 'rgba(251,191,36,0.55)'; ctx.shadowBlur = 14;
  ctx.fillStyle = '#fbf9f2'; ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-13, -17, 26, 34, 4) : ctx.rect(-13, -17, 26, 34);
  ctx.fill(); ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(120,113,108,0.75)'; ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-8, -9); ctx.lineTo(8, -9);
  ctx.moveTo(-8, -3); ctx.lineTo(8, -3);
  ctx.moveTo(-8, 3); ctx.lineTo(8, 3);
  ctx.moveTo(-8, 9); ctx.lineTo(4, 9);
  ctx.stroke();
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath(); ctx.arc(9, 11, 3.4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawHud(ctx, S) {
  const W = VIEW.width;
  const p = S.hero;
  const time = S.time;

  drawComboBadge(ctx, S);

  // Player panel, top centre: health, energy and the live hero intent.
  const hudX = (W - 380) / 2;
  ctx.save();
  ctx.fillStyle = 'rgba(17,17,19,0.88)';
  ctx.strokeStyle = 'rgba(120,113,108,0.55)'; ctx.lineWidth = 1.5;
  roundRectPath(ctx, hudX, 4, 380, 56, 12); ctx.fill(); ctx.stroke();
  const hpRatio = p.hp / HERO.maxHp;
  const low = hpRatio <= 0.3;
  drawBar(ctx, hudX + 12, 12, 272, 14, hpRatio, low ? '#b91c1c' : '#1d4ed8', low ? '#ef4444' : '#60a5fa', low && Math.sin(time * 10) > 0);
  ctx.direction = 'rtl';
  ctx.font = 'bold 11px Tahoma, Arial, sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff'; ctx.strokeStyle = 'rgba(0,0,0,0.75)'; ctx.lineWidth = 3;
  const hpText = `الصحة ${Math.ceil(p.hp)}`;
  ctx.strokeText(hpText, hudX + 22, 19.5); ctx.fillText(hpText, hudX + 22, 19.5);
  if (p.shieldHits > 0) {
    for (let i = 0; i < p.shieldHits; i++) {
      ctx.fillStyle = '#38bdf8';
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(hudX + 268 - i * 14, 19, 4.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
  }
  const focusReady = p.focus >= HERO.specialCost;
  drawBar(ctx, hudX + 12, 34, 272, 11, p.focus / HERO.maxFocus, '#b45309', '#fbbf24', focusReady && p.specialCooldown <= 0);
  ctx.fillStyle = focusReady ? '#fef3c7' : '#d6d3d1';
  const focusText = `الطاقة ${Math.floor(p.focus)}`;
  ctx.font = 'bold 10px Tahoma, Arial, sans-serif';
  ctx.strokeText(focusText, hudX + 22, 40); ctx.fillText(focusText, hudX + 22, 40);
  // Live Hero AI state badge.
  const modeKey = S.command === 'stop' ? 'stop' : (p.aiMode || S.command);
  const chip = AI_MODE_CHIPS[modeKey] || AI_MODE_CHIPS.forward;
  ctx.fillStyle = chip.fill; ctx.strokeStyle = chip.edge;
  roundRectPath(ctx, hudX + 292, 12, 76, 32, 10); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center';
  ctx.font = 'bold 11px Tahoma, Arial, sans-serif';
  ctx.fillText(chip.text, hudX + 330, 28.5);
  ctx.restore();

  // Active black ink effects: one badge with a live timer next to the health.
  if (S.buffs) {
    const BUFF_UI = [
      { id: 'power', label: 'قوة', color: '#ef4444' },
      { id: 'flow', label: 'انسياب', color: '#3b82f6' },
    ];
    let bx = hudX + 380 + 8;
    for (const buff of BUFF_UI) {
      const left = S.buffs[buff.id] || 0;
      if (left <= 0) continue;
      ctx.save();
      ctx.fillStyle = 'rgba(17,17,19,0.9)';
      ctx.strokeStyle = buff.color; ctx.lineWidth = 1.5;
      roundRectPath(ctx, bx, 10, 72, 44, 10); ctx.fill(); ctx.stroke();
      ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = buff.color; ctx.font = 'bold 12px Tahoma, Arial, sans-serif';
      ctx.fillText(buff.label, bx + 36, 24);
      ctx.fillStyle = '#e7e5e4'; ctx.font = 'bold 12px Consolas, Tahoma, sans-serif';
      ctx.fillText(`${Math.ceil(left)}ث`, bx + 36, 42);
      ctx.restore();
      bx += 80;
    }
  }

  // Enemies + time panel: same centre row as the mini map.
  ctx.save();
  ctx.fillStyle = 'rgba(17,17,19,0.88)';
  ctx.strokeStyle = 'rgba(120,113,108,0.55)'; ctx.lineWidth = 1.5;
  roundRectPath(ctx, 522, 66, 196, 40, 10); ctx.fill(); ctx.stroke();
  ctx.direction = 'rtl';
  ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
  ctx.font = 'bold 12px Tahoma, Arial, sans-serif';
  ctx.fillStyle = '#fecaca';
  ctx.fillText(`الأعداء: ${S.enemiesAlive} / ${S.enemiesTotal}`, 706, 78);
  ctx.fillStyle = '#e7e5e4';
  ctx.fillText(`الزمن: ${formatTime(S.elapsed)}`, 706, 96);
  ctx.restore();

  // Mini map (centre) — now shows drawn bridges & walls too!
  const mx = 243, my = 66, mw = 270, mh = 40;
  ctx.save();
  ctx.fillStyle = 'rgba(17,17,19,0.88)';
  ctx.strokeStyle = 'rgba(120,113,108,0.55)'; ctx.lineWidth = 1.5;
  roundRectPath(ctx, mx, my, mw, mh, 12); ctx.fill(); ctx.stroke();
  ctx.direction = 'rtl';
  ctx.fillStyle = '#a1a1aa';
  ctx.font = 'bold 10px Tahoma, Arial, sans-serif';
  ctx.textAlign = 'right'; ctx.textBaseline = 'top';
  ctx.fillText('خريطة المرحلة', mx + mw - 12, my + 6);
  const sx = mx + 12, sw = mw - 24, sy = my + 27;
  const mapX = (wx) => sx + (wx / WORLD.width) * sw;
  ctx.strokeStyle = 'rgba(255,255,255,0.14)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + sw, sy); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.52)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  for (const seg of GROUND) {
    ctx.beginPath(); ctx.moveTo(mapX(seg.x1), sy); ctx.lineTo(mapX(seg.x2), sy); ctx.stroke();
  }
  // Drawn bridges & walls on minimap.
  ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2.5;
  for (const b of S.bridges) {
    ctx.beginPath(); ctx.moveTo(mapX(b.x), sy - 5); ctx.lineTo(mapX(b.x + b.w), sy - 5); ctx.stroke();
  }
  if (S.walls) {
    ctx.strokeStyle = '#60a5fa';
    for (const wl of S.walls) {
      ctx.beginPath(); ctx.moveTo(mapX(wl.x), sy - 10); ctx.lineTo(mapX(wl.x), sy); ctx.stroke();
    }
  }
  for (const cp of S.checkpoints) {
    ctx.fillStyle = cp.active ? '#3b82f6' : 'rgba(161,161,170,0.8)';
    ctx.beginPath();
    ctx.moveTo(mapX(cp.x), sy - 9); ctx.lineTo(mapX(cp.x) + 4, sy - 5); ctx.lineTo(mapX(cp.x), sy - 1);
    ctx.closePath(); ctx.fill();
  }
  for (const e of S.enemies) {
    if (e.state === 'dead' || e.gone) continue;
    ctx.fillStyle = e.type === 'brute' ? '#f97316' : (e.type === 'thrower' ? '#a855f7' : (e.type === 'flyer' ? '#14b8a6' : '#ef4444'));
    ctx.beginPath(); ctx.arc(mapX(e.x), sy - 8, e.type === 'brute' ? 4 : 2.5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = S.gateOpen ? '#fbbf24' : '#a78bfa';
  drawStar(ctx, mapX(GOAL_X), sy - 8, 5, 2.2, 5, 0); ctx.fill();
  const px = mapX(p.x);
  ctx.fillStyle = 'rgba(96,165,250,0.35)';
  ctx.beginPath(); ctx.arc(px, sy, 7 + Math.sin(time * 6) * 1.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#60a5fa'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(px, sy, 4.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.restore();

  // Zone banner.
  if (S.banner) {
    const t = S.banner.t;
    const a = t < 0.35 ? t / 0.35 : t > 1.95 ? clamp01((2.45 - t) / 0.5) : 1;
    if (a > 0.01) {
      ctx.save();
      ctx.globalAlpha = a; ctx.direction = 'rtl';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = 'bold 27px Tahoma, Arial, sans-serif';
      ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(251,249,242,0.92)';
      ctx.strokeText(S.banner.text, W / 2, 178);
      ctx.fillStyle = '#1c1917';
      ctx.fillText(S.banner.text, W / 2, 178);
      ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(W / 2 - 120, 200);
      ctx.quadraticCurveTo(W / 2, 206, W / 2 + 120, 199);
      ctx.stroke();
      ctx.restore();
    }
  }

  // A page tracing: hold the world and show the guide shape and the count.
  if (S.trace) {
    const data = typeof DRAWINGS !== 'undefined' && DRAWINGS[S.trace.id] ? DRAWINGS[S.trace.id] : null;
    const boxW = 380, boxH = 210;
    const bx = (W - boxW) / 2, by = 176;
    ctx.save();
    ctx.fillStyle = 'rgba(17,17,19,0.94)';
    ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 2;
    roundRectPath(ctx, bx, by, boxW, boxH, 16); ctx.fill(); ctx.stroke();
    ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fde68a'; ctx.font = 'bold 16px Tahoma, Arial, sans-serif';
    ctx.fillText(`تتبع: ${data ? data.label : S.trace.gesture}`, W / 2, by + 24);
    ctx.fillStyle = '#e7e5e4'; ctx.font = 'bold 12px Tahoma, Arial, sans-serif';
    ctx.fillText(`${S.trace.reps} من ${S.trace.need} — ارسم الشكل بخط واحد`, W / 2, by + 46);
    const gx = bx + 40, gy = by + 62, gw = boxW - 80, gh = boxH - 84;
    ctx.strokeStyle = 'rgba(251,191,36,0.55)'; ctx.lineWidth = 2; ctx.setLineDash([6, 6]);
    ctx.beginPath();
    const path = data && data.path ? data.path : [[0.2, 0.7], [0.8, 0.3]];
    path.forEach(([px, py], i) => {
      const x = gx + px * gw, y = gy + py * gh;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke(); ctx.setLineDash([]);
    ctx.restore();
  }

  // Toast chip.
  if (S.toast) {
    const t = S.toast.t;
    const a = t < 0.14 ? t / 0.14 : t > 1.4 ? clamp01((1.8 - t) / 0.4) : 1;
    if (a > 0.01) {
      ctx.save();
      ctx.globalAlpha = a; ctx.direction = 'rtl';
      ctx.font = 'bold 14.5px Tahoma, Arial, sans-serif';
      const tw = ctx.measureText(S.toast.text).width + 34;
      const tx = W / 2 - tw / 2, ty = 116;
      ctx.fillStyle = 'rgba(17,17,19,0.9)';
      ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 1.5;
      roundRectPath(ctx, tx, ty, tw, 30, 15); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fde68a';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(S.toast.text, W / 2, ty + 16);
      ctx.restore();
    }
  }
}

function drawVignettes(ctx, S) {
  const W = VIEW.width, H = VIEW.height;
  const p = S.hero;
  // Subtle artistic framing vignette.
  const frameGrad = ctx.createRadialGradient(W / 2, H / 2, H * 0.44, W / 2, H / 2, H * 0.92);
  frameGrad.addColorStop(0, 'rgba(15,23,42,0)');
  frameGrad.addColorStop(1, 'rgba(28,25,23,0.12)');
  ctx.fillStyle = frameGrad;
  ctx.fillRect(0, 0, W, H);
  // Dramatic brief impact flash on massive hits (boss slam / lightning / spin kill).
  if (S.impactFlash > 0) {
    ctx.fillStyle = `rgba(255,251,235,${Math.min(0.32, S.impactFlash * 0.9)})`;
    ctx.fillRect(0, 0, W, H);
  }
  if (p.hp > 0 && p.hp <= 34) {
    const a = 0.14 + 0.08 * Math.sin(S.time * 6.5);
    const grad = ctx.createRadialGradient(W / 2, H / 2, H * 0.34, W / 2, H / 2, H * 0.78);
    grad.addColorStop(0, 'rgba(220,38,38,0)');
    grad.addColorStop(1, `rgba(220,38,38,${a})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
  }
  if (S.hurtFlash > 0) {
    ctx.fillStyle = `rgba(220,38,38,${Math.min(0.3, S.hurtFlash * 0.85)})`;
    ctx.fillRect(0, 0, W, H);
  }
}

function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}
