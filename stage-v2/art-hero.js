'use strict';

// Shadows, blades, drawing helpers, rig animation and the hero drawing.
// Split from art.js (task 10). Plain script: globals are shared.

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
  if (typeof drawCharacterAnimated === 'function' && p && p.state !== 'dead') {
    const drawn = drawCharacterAnimated('hero', heroArtState(p), ctx, { x: p.x, y: p.y, facing: p.facing, time: S.time || 0, scale: 1, hero: p, S });
    if (drawn) {
      p.facing = p.facing || 1;
      return;
    }
  }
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

