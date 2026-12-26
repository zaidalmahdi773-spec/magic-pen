'use strict';

// INK RIG: keyframe skeleton + brush rendering, moved from the ink-demo sample.
// Visual only: it reads the actor object for persistent scarf/trail state and
// never touches gameplay state. No global canvas or ground constant; the caller
// passes ctx, foot position, scale and facing.

const INK_RIG_RAD = Math.PI / 180;

// pose per frame: lean, head, frontArm(upper, fore), backArm(upper, fore),
// frontLeg(thigh, shin), backLeg(thigh, shin), dx, dy, sword (degrees).
// Limbs are measured from straight down; positive = forward.
function inkRigParse(text) {
  return text.split(',').map(Number);
}

const INK_RIG_CLIPS = (() => {
  const raw = {
    idle: [
      [0, '8,0,35,100,-20,60,18,-5,-18,-30,0,0,120'],
      [0.6, '11,3,30,95,-24,55,23,-12,-21,-36,0,0,114'],
      [1.2, '8,0,35,100,-20,60,18,-5,-18,-30,0,0,120'],
    ],
    run: [
      [0, '22,0,-40,30,50,110,55,25,-40,-100,0,-2,-60'],
      [0.11, '22,0,0,60,10,80,10,5,0,-110,0,-9,-40'],
      [0.22, '22,0,50,110,-40,30,-40,-100,55,25,0,-2,-60'],
      [0.33, '22,0,10,80,0,60,0,-110,10,5,0,-9,-40'],
      [0.44, '22,0,-40,30,50,110,55,25,-40,-100,0,-2,-60'],
    ],
    slash: [
      [0, '8,0,35,100,-20,60,18,-5,-18,-30,0,0,120'],
      [0.24, '-16,-6,-150,-170,40,90,28,-12,-30,-36,-8,0,-160'],
      [0.31, '30,8,85,75,-50,-20,58,5,-42,-52,34,0,70'],
      [0.42, '36,10,25,12,-62,-30,62,0,-46,-56,42,0,-25'],
      [0.75, '8,0,35,100,-20,60,18,-5,-18,-30,0,0,120'],
    ],
    slam: [
      [0, '8,0,35,100,-20,60,18,-5,-18,-30,0,0,120'],
      [0.22, '38,10,-40,20,-55,0,75,-30,20,-95,-6,0,-100'],
      [0.5, '-22,-10,170,195,150,180,80,-30,10,-115,40,-120,205'],
      [0.64, '48,16,45,30,20,40,82,-20,-32,-100,95,0,35'],
      [1.15, '8,0,35,100,-20,60,18,-5,-18,-30,0,0,120'],
    ],
    hurt: [
      [0, '-32,-22,-60,0,-100,-60,32,-10,-10,-22,-24,0,-30'],
      [0.4, '8,0,35,100,-20,60,18,-5,-18,-30,0,0,120'],
    ],
    death: [
      [0, '-32,-22,-60,0,-100,-60,32,-10,-10,-22,-24,0,-30'],
      [0.25, '-60,-30,-130,-110,-150,-140,65,45,32,12,-45,-30,-100'],
      [0.6, '-90,-5,-100,-92,-80,-90,85,90,95,88,-70,0,-92'],
    ],
  };
  const out = {};
  for (const key in raw) out[key] = raw[key].map(([t, s]) => [t, inkRigParse(s)]);
  return Object.freeze(out);
})();

// Contact frame per clip: when the brush actually lands. The stage aligns this
// frame with the frame where the gameplay code applies damage.
const INK_RIG_CONTACT = Object.freeze({ slash: 0.3, slam: 0.62 });

function inkRigSample(name, t) {
  const frames = INK_RIG_CLIPS[name] || INK_RIG_CLIPS.idle;
  const end = frames[frames.length - 1][0];
  let time = t;
  if (name === 'idle' || name === 'run') time %= end;
  time = Math.max(0, Math.min(end, time));
  let i = 1;
  while (i < frames.length - 1 && time > frames[i][0]) i++;
  let k = Math.min(1, Math.max(0, (time - frames[i - 1][0]) / (frames[i][0] - frames[i - 1][0])));
  k = 1 - Math.pow(1 - k, 3); // snappy ease-out
  return frames[i - 1][1].map((v, j) => v + (frames[i][1][j] - v) * k);
}

// Local joints: x is forward, y is up, ground is y = 0. The caller mirrors the
// whole rig with ctx.scale(facing, -1), so facing is applied exactly once.
function inkRigLocalJoints(clip, t, facing, bladeLen) {
  const p = inkRigSample(clip, t);
  const at = (o, deg, len) => ({
    x: o.x + Math.sin(deg * INK_RIG_RAD) * len,
    y: o.y - Math.cos(deg * INK_RIG_RAD) * len,
  });
  const leg = (th, sh) => Math.cos(th * INK_RIG_RAD) * 27 + Math.cos(sh * INK_RIG_RAD) * 27;
  const hip = { x: p[10], y: Math.max(5, leg(p[6], p[7]), leg(p[8], p[9])) - p[11] };
  // The torso and the head point up from their parent; limbs hang down.
  const up = (o, deg, len) => ({
    x: o.x + Math.sin(deg * INK_RIG_RAD) * len,
    y: o.y + Math.cos(deg * INK_RIG_RAD) * len,
  });
  const neck = up(hip, p[0], 36);
  const head = up(neck, p[0] + p[1], 14);
  const limb = (start, upper, lower, len) => {
    const mid = at(start, upper, len);
    return [start, mid, at(mid, lower, len)];
  };
  const fa = limb(neck, p[2], p[3], 22);
  return {
    hip,
    neck,
    head,
    fa,
    ba: limb(neck, p[4], p[5], 22),
    fl: limb(hip, p[6], p[7], 27),
    bl: limb(hip, p[8], p[9], 27),
    tip: at(fa[2], p[12], bladeLen || 58),
  };
}

function inkRigToCanvas(joints, x, y, scale, facing) {
  const f = facing >= 0 ? 1 : -1;
  const out = {};
  for (const key in joints) {
    if (Array.isArray(joints[key])) {
      out[key] = joints[key].map((j) => ({ x: x + f * j.x * scale, y: y - j.y * scale }));
    } else {
      out[key] = { x: x + f * joints[key].x * scale, y: y - joints[key].y * scale };
    }
  }
  return out;
}

function inkRigStateFor(actor) {
  if (!actor || typeof actor !== 'object') return null;
  if (!actor.inkRig) actor.inkRig = { scarf: [], trail: [], ready: false };
  return actor.inkRig;
}

// One brush segment as a tapered quad with rounded caps.
function inkRigTaper(ctx, a, b, w1, w2) {
  const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const nx = -(b.y - a.y) / d, ny = (b.x - a.x) / d;
  ctx.beginPath();
  ctx.moveTo(a.x + nx * w1, a.y + ny * w1);
  ctx.lineTo(b.x + nx * w2, b.y + ny * w2);
  ctx.lineTo(b.x - nx * w2, b.y - ny * w2);
  ctx.lineTo(a.x - nx * w1, a.y - ny * w1);
  ctx.fill();
  for (const pair of [[a, w1], [b, w2]]) {
    ctx.beginPath();
    ctx.arc(pair[0].x, pair[0].y, pair[1], 0, Math.PI * 2);
    ctx.fill();
  }
}

function inkRigBone(ctx, limb, w) {
  inkRigTaper(ctx, limb[0], limb[1], w, w * 0.72);
  inkRigTaper(ctx, limb[1], limb[2], w * 0.72, w * 0.3);
}

// options: { x, y, scale, facing, clip, t, dt, time, alpha, flash, cloth,
//            back, blade, bladeColor, bladeLen, state }
// Returns the joints in canvas coordinates for optional overlays.
function drawInkRig(ctx, options) {
  const o = options || {};
  const x = o.x || 0;
  const y = o.y || 0;
  const scale = o.scale || 1;
  const facing = o.facing >= 0 ? 1 : -1;
  const clip = INK_RIG_CLIPS[o.clip] ? o.clip : 'idle';
  const t = Number.isFinite(o.t) ? o.t : 0;
  const dt = Math.max(0, o.dt || 0);
  const time = o.time || 0;
  const alpha = o.alpha === undefined ? 1 : o.alpha;
  const cloth = o.cloth || '#c8372d';
  const back = o.back || '#4a4d55';
  const ink = o.flash ? '#ffffff' : (o.body || '#15171c');
  const local = inkRigLocalJoints(clip, t, facing, o.bladeLen);
  const canvasJoints = inkRigToCanvas(local, x, y, scale, facing);
  const st = inkRigStateFor(o.state);

  // Scarf follow chain (visual only, deterministic; no RNG).
  if (st) {
    if (!st.ready || st.scarf.length !== 10) {
      st.scarf = Array.from({ length: 10 }, () => ({ x: local.neck.x, y: local.neck.y }));
      st.ready = true;
    }
    const nodes = st.scarf;
    nodes[0].x = local.neck.x;
    nodes[0].y = local.neck.y;
    const k = Math.min(1, dt * 30);
    for (let i = 1; i < nodes.length; i++) {
      const prev = nodes[i - 1];
      const tx = prev.x - 8;
      const ty = prev.y - 1 - Math.sin(time * 9 + i * 0.7) * 3;
      nodes[i].x += (tx - nodes[i].x) * k;
      nodes[i].y += (ty - nodes[i].y) * k;
    }
    // Sword smear: collect the tip while the brush is in contact.
    const smearing = (clip === 'slash' && t > 0.22 && t < 0.5) || (clip === 'slam' && t > 0.45 && t < 0.75);
    if (smearing) st.trail.push([local.fa[2], local.tip]);
    else if (st.trail.length) st.trail.shift();
    if (st.trail.length > 8) st.trail.shift();
  }

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.scale(facing * scale, -scale);

  if (st && st.trail.length > 1) {
    for (let i = 1; i < st.trail.length; i++) {
      const from = st.trail[i - 1];
      const to = st.trail[i];
      ctx.fillStyle = `rgba(21,23,28,${(i / st.trail.length) * 0.55})`;
      ctx.beginPath();
      ctx.moveTo(from[0].x, from[0].y);
      ctx.lineTo(from[1].x, from[1].y);
      ctx.lineTo(to[1].x, to[1].y);
      ctx.lineTo(to[0].x, to[0].y);
      ctx.fill();
    }
  }

  if (st && st.scarf.length > 1) {
    ctx.fillStyle = cloth;
    for (let i = 1; i < st.scarf.length; i++) {
      inkRigTaper(ctx, st.scarf[i - 1], st.scarf[i], 7 - i * 0.6, 6.4 - i * 0.6);
    }
  }

  // Paper halo so the ink silhouette still reads over the dark ink ground.
  ctx.fillStyle = 'rgba(251,249,242,0.88)';
  inkRigBone(ctx, local.ba, 7);
  inkRigBone(ctx, local.bl, 9.4);
  inkRigBone(ctx, local.fl, 9.6);
  inkRigTaper(ctx, local.hip, local.neck, 9, 11);
  ctx.beginPath();
  ctx.arc(local.head.x, local.head.y, 14, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = back;
  inkRigBone(ctx, local.ba, 5);
  inkRigBone(ctx, local.bl, 7);
  ctx.fillStyle = ink;
  inkRigBone(ctx, local.fl, 7.5);
  inkRigTaper(ctx, local.hip, local.neck, 7, 9);
  ctx.beginPath();
  ctx.arc(local.head.x, local.head.y, 12, 0, Math.PI * 2);
  ctx.fill();
  if (o.blade) {
    ctx.fillStyle = 'rgba(251,249,242,0.88)';
    inkRigTaper(ctx, local.fa[2], local.tip, 5.6, 2.4);
    ctx.fillStyle = o.bladeColor || '#0f172a';
    inkRigTaper(ctx, local.fa[2], local.tip, 3.5, 0.4);
  }
  ctx.fillStyle = ink;
  inkRigBone(ctx, local.fa, 6);
  ctx.fillStyle = cloth;
  inkRigTaper(ctx, local.head, { x: local.head.x + 11, y: local.head.y - 2 }, 3, 1);

  ctx.restore();
  return canvasJoints;
}
