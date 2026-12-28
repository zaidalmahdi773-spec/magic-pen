'use strict';

// Math, colour helpers, paper grain, stick-figure dimensions and hero poses.
// Split from art.js (task 10). Plain script: globals are shared.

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

