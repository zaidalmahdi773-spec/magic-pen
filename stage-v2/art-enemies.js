'use strict';

// Enemy poses and the drawing of every enemy type.
// Split from art.js (task 10). Plain script: globals are shared.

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

// ---------- T11: biome enemy skins and visual telegraphs ----------
const ENEMY_ART_PALETTE = Object.freeze({
  inkmage: Object.freeze({ cloth: '#4338ca', back: '#312e81', trim: '#fbbf24', glow: '#c084fc' }), ironback: Object.freeze({ cloth: '#64748b', back: '#334155', trim: '#cbd5e1', glow: '#e2e8f0' }), warden: Object.freeze({ cloth: '#4c1d95', back: '#2e1065', trim: '#fbbf24', glow: '#c4b5fd' }),
  footman: Object.freeze({ cloth: '#dc2626', back: '#7f1d1d', trim: '#fbbf24', glow: '#fecaca' }), reef: Object.freeze({ cloth: '#0e7490', back: '#155e75', trim: '#ff6b57', glow: '#38f2e6' }), quill: Object.freeze({ cloth: '#7c3aed', back: '#4c1d95', trim: '#fde68a', glow: '#e9d5ff' }),
  wraith: Object.freeze({ cloth: '#6d28d9', back: '#4c1d95', trim: '#c4b5fd', glow: '#a78bfa' }), glowmoth: Object.freeze({ cloth: '#e7e5e4', back: '#a8a29e', trim: '#fafaf9', glow: '#fef9c3' }), shieldBearer: Object.freeze({ cloth: '#b45309', back: '#78350f', trim: '#fde68a', glow: '#fbbf24' }),
});
function enemyArtTheme(S) { if (typeof zoneArtThemeOf === 'function') { const theme = zoneArtThemeOf(S || {}); if (theme) return theme; } return null; }
function enemyArtVariant(e, S) {
  const kind = (e && (e.kind || e.type)) || 'crawler';
  if (kind === 'crawler') return e.tag === 'reef' || enemyArtTheme(S) === 'coral' ? 'reef' : 'footman';
  return kind === 'thrower' || kind === 'caller' ? 'quill' : kind;
}
function enemyArtPalette(e, S) {
  const kind = (e && (e.kind || e.type)) || 'crawler';
  return ENEMY_ART_PALETTE[kind] || ENEMY_ART_PALETTE[enemyArtVariant(e, S)] || null;
}
function enemyArtProfile(e, S) {
  const kind = (e && (e.kind || e.type)) || 'crawler', variant = enemyArtVariant(e, S), wind = e.state === 'windup' || e.state === 'attack';
  const out = { kind, variant, features: [] }, add = (...items) => { for (const item of items) out.features.push(item); };
  if (kind === 'inkmage') { add('robedHood', 'nibStaff', 'channelRing'); if (e.barrierHits > 0) add('barrierShell'); }
  else if (kind === 'shieldBearer') add('folioTowerShield', 'frontBlock');
  else if (kind === 'ironback') add('rivets', 'metalSheen');
  else if (kind === 'wraith') add('translucent', 'drainAura');
  else if (kind === 'glowmoth') add(e.hidden ? 'hiddenShimmer' : 'chalkWings');
  else if (variant === 'footman') add('cap', 'spear');
  else if (variant === 'reef') add('coralSpines', 'cyanEyes');
  else if (variant === 'quill') { add('hunched', 'quill'); if (wind) add('firingTelegraph'); }
  else if (variant === 'warden') { add('runic', 'goldTrim'); if (e.crownOpen) add('crownGlow'); if (e.state === 'windup' && e.keeperAction) add('slamLanes'); }
  else if (e.type === 'brute' && e.state === 'windup') add('slamTelegraph');
  else if (e.type === 'flyer' && e.state === 'windup') add('swoopTelegraph');
  return out;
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

function drawWraithAura(ctx, e, alpha, time) {
  const pulse = 0.5 + 0.5 * Math.sin(time * 5 + e.x * 0.02);
  ctx.save(); ctx.globalAlpha = alpha * (0.22 + pulse * 0.2);
  const grd = ctx.createRadialGradient(e.x, e.y - 34, 6, e.x, e.y - 34, 46 + pulse * 6);
  grd.addColorStop(0, 'rgba(196,181,253,0.55)'); grd.addColorStop(1, 'rgba(109,40,217,0)');
  ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(e.x, e.y - 34, 48, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(167,139,250,0.7)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) { const a = time * 2.2 + i * (Math.PI * 2 / 3); ctx.beginPath(); ctx.arc(e.x, e.y - 34, 30 + i * 6, a, a + 1.25); ctx.stroke(); }
  ctx.restore();
}

function drawCrawler(ctx, e, c, d, flash, alpha, time, S) {
  const variant = enemyArtVariant(e, S), pal = ENEMY_ART_PALETTE[variant] || ENEMY_ART_PALETTE.footman, fac = e.facing;
  if (variant === 'reef') {
    drawClaws(ctx, c.fa[2], c.fa[1], 3, flash ? '#ffffff' : pal.glow, alpha, 9, 0.55);
    drawClaws(ctx, c.ba[2], c.ba[1], 3, flash ? '#ffffff' : pal.glow, alpha * 0.65, 7, 0.5);
    ctx.save(); ctx.globalAlpha = alpha; ctx.strokeStyle = flash ? '#ffffff' : pal.trim; ctx.lineWidth = 3; ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) { const bx = c.head.x - fac * 2, by = c.head.y - d.headR + 2; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx - fac * (5 + i * 2), by - 10 - i * 4); ctx.stroke(); }
    ctx.fillStyle = flash ? '#ffffff' : pal.glow; ctx.beginPath(); ctx.arc(c.head.x + fac * 3.4, c.head.y - 1, 3.8 + Math.sin(time * 6 + e.x) * 0.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#083a45'; ctx.beginPath(); ctx.arc(c.head.x + fac * 4.2, c.head.y - 1, 1.5, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  } else {
    drawEar(ctx, c.head, fac, -0.55, 11.5, 6, flash ? '#ffffff' : pal.back, alpha);
    drawEar(ctx, c.head, fac, 0.15, 10.5, 5.5, flash ? '#ffffff' : pal.back, alpha);
    drawClaws(ctx, c.fa[2], c.fa[1], 3, flash ? '#ffffff' : pal.glow, alpha, 9, 0.55);
    drawClaws(ctx, c.ba[2], c.ba[1], 3, flash ? '#ffffff' : pal.glow, alpha * 0.65, 7, 0.5);
    ctx.save(); ctx.globalAlpha = alpha; ctx.fillStyle = flash ? '#ffffff' : '#7f1d1d'; ctx.strokeStyle = '#450a0a'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.ellipse(c.head.x, c.head.y - d.headR + 1, d.headR + 3.5, 4.6, 0, Math.PI, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = flash ? '#ffffff' : pal.trim; ctx.beginPath(); ctx.arc(c.head.x + fac * 2.5, c.head.y - d.headR - 1, 2.2, 0, Math.PI * 2); ctx.fill();
    const sx = c.ba[2].x, sy = c.ba[2].y, tipX = sx + fac * 12, tipY = sy - 46;
    ctx.strokeStyle = '#78350f'; ctx.lineWidth = 3.2; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(sx, sy + 4); ctx.lineTo(tipX, tipY); ctx.stroke();
    ctx.fillStyle = flash ? '#ffffff' : '#e5e7eb'; ctx.beginPath(); ctx.moveTo(tipX, tipY - 8); ctx.lineTo(tipX + fac * 5, tipY + 2); ctx.lineTo(tipX, tipY + 5); ctx.lineTo(tipX - fac * 5, tipY + 2); ctx.closePath(); ctx.fill(); ctx.restore();
  }
  if (e.kind === 'wraith') drawWraithAura(ctx, e, alpha, time);
  if (e.state === 'attack') {
    ctx.save(); ctx.globalAlpha = alpha * 0.65; ctx.strokeStyle = variant === 'reef' ? pal.glow : '#fca5a5'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(e.x + fac * 20, e.y - 34, 28, fac > 0 ? -0.9 : Math.PI - 0.5, fac > 0 ? 0.5 : Math.PI + 0.9); ctx.stroke(); ctx.restore();
  }
}

function drawInkmageHood(ctx, e, c, d, flash, alpha, time) {
  const fac = e.facing, pal = ENEMY_ART_PALETTE.inkmage;
  ctx.save(); ctx.globalAlpha = alpha; ctx.fillStyle = flash ? '#ffffff' : pal.cloth; ctx.strokeStyle = flash ? '#ffffff' : pal.trim; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(c.head.x - d.headR - 5, c.head.y + 4);
  ctx.quadraticCurveTo(c.head.x - fac * 8, c.head.y - d.headR - 17, c.head.x + fac * 2, c.head.y - d.headR - 12);
  ctx.quadraticCurveTo(c.head.x + fac * (d.headR + 2), c.head.y - d.headR - 4, c.head.x + d.headR + 4, c.head.y + 6);
  ctx.quadraticCurveTo(c.head.x, c.head.y + 14, c.head.x - d.headR - 5, c.head.y + 4); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#1e1b4b'; ctx.beginPath(); ctx.ellipse(c.head.x + fac * 2, c.head.y + 1, d.headR * 0.72, d.headR * 0.66, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = flash ? '#ffffff' : pal.glow; ctx.beginPath(); ctx.arc(c.head.x + fac * 4, c.head.y - 1, 2.6 + Math.sin(time * 5) * 0.4, 0, Math.PI * 2); ctx.fill(); ctx.restore();
}
function drawInkmageStaff(ctx, e, c, time, alpha) {
  const fac = e.facing, pal = ENEMY_ART_PALETTE.inkmage;
  const bx = c.fa[2].x + fac * 12, by = c.fa[2].y + Math.sin(time * 3 + e.x * 0.02) * 3 - 6, tx = bx + fac * 8, ty = by - 40;
  ctx.save(); ctx.globalAlpha = alpha; ctx.strokeStyle = '#312e81'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(tx, ty); ctx.stroke();
  ctx.fillStyle = pal.trim; ctx.save(); ctx.translate(tx, ty); ctx.rotate(time * 0.8);
  ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(5.5, 0); ctx.lineTo(0, 8); ctx.lineTo(-5.5, 0); ctx.closePath(); ctx.fill(); ctx.restore();
  ctx.globalAlpha = alpha * 0.6; ctx.fillStyle = pal.glow; ctx.beginPath(); ctx.arc(tx, ty, 7 + Math.sin(time * 7) * 1.2, 0, Math.PI * 2); ctx.fill(); ctx.restore();
}
function drawInkmageBarrier(ctx, e, alpha, time) {
  if (!(e.barrierHits > 0)) return;
  const hits = Math.max(0, Math.min(3, Math.floor(e.barrierHits))), r = 42 + Math.sin(time * 6) * 2;
  ctx.save(); ctx.globalAlpha = alpha * 0.24; ctx.fillStyle = '#818cf8'; ctx.beginPath(); ctx.ellipse(e.x, e.y - 46, r * 0.82, r, 0, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = alpha * 0.8; ctx.strokeStyle = '#a5b4fc'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.ellipse(e.x, e.y - 46, r * 0.82, r, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(224,231,255,0.75)'; ctx.lineWidth = 1.6;
  for (let i = 0; i < 3 - hits; i++) { const a = time * 0.6 + i * 2.1; ctx.beginPath(); ctx.moveTo(e.x + Math.cos(a) * 8, e.y - 46 + Math.sin(a) * 9); ctx.lineTo(e.x + Math.cos(a + 0.4) * r * 0.72, e.y - 46 + Math.sin(a + 0.4) * r * 0.85); ctx.stroke(); }
  ctx.restore();
}
function drawQuillArcher(ctx, e, c, alpha) {
  const fac = e.facing, pal = ENEMY_ART_PALETTE.quill, qx = c.head.x - fac * 10, qy = c.head.y - 14;
  ctx.save(); ctx.globalAlpha = alpha; ctx.fillStyle = pal.trim;
  ctx.beginPath(); ctx.moveTo(qx, qy + 6); ctx.lineTo(qx - fac * 14, qy - 16); ctx.lineTo(qx - fac * 4, qy - 20); ctx.lineTo(qx + fac * 2, qy - 2); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#5b21b6'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(qx, qy + 6); ctx.lineTo(qx - fac * 14, qy - 16); ctx.stroke();
  ctx.strokeStyle = pal.trim; ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(c.fa[2].x - fac * 10, c.fa[2].y + 8); ctx.lineTo(c.fa[2].x + fac * 16, c.fa[2].y - 6); ctx.stroke();
  ctx.fillStyle = '#faf5ff'; ctx.beginPath(); ctx.moveTo(c.fa[2].x + fac * 23, c.fa[2].y - 9); ctx.lineTo(c.fa[2].x + fac * 14, c.fa[2].y - 10); ctx.lineTo(c.fa[2].x + fac * 16, c.fa[2].y - 3); ctx.closePath(); ctx.fill(); ctx.restore();
}

function drawThrower(ctx, e, c, d, flash, alpha, time, S) {
  const color = flash ? '#ffffff' : '#7c3aed', dark = flash ? '#ffffff' : '#4c1d95', fac = e.facing;
  const sway = Math.sin(time * 2.6 + e.x * 0.02) * 2.8 - clamp(e.vx * 0.03, -6, 6) * fac;
  ctx.save(); ctx.globalAlpha = alpha; ctx.fillStyle = dark;
  ctx.beginPath(); ctx.moveTo(c.hip.x - fac * 5, c.hip.y + 2); ctx.lineTo(c.hip.x + fac * 5, c.hip.y + 2);
  ctx.lineTo(e.x + fac * 15 + sway, e.y + 1); ctx.lineTo(e.x - fac * 13 + sway, e.y + 1); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#2e1065'; ctx.lineWidth = 2; ctx.stroke();
  ctx.strokeStyle = 'rgba(253,230,138,0.62)'; ctx.lineWidth = 2; ctx.beginPath();
  ctx.moveTo(c.hip.x - fac * 4, c.hip.y + 10); ctx.lineTo(c.hip.x + fac * 4, c.hip.y + 10); ctx.stroke(); ctx.restore();
  const inkmage = e.kind === 'inkmage';
  if (inkmage) { drawInkmageHood(ctx, e, c, d, flash, alpha, time); drawInkmageStaff(ctx, e, c, time, alpha); }
  else {
    drawQuillArcher(ctx, e, c, alpha);
    ctx.save(); ctx.globalAlpha = alpha; ctx.fillStyle = flash ? '#ffffff' : '#5b21b6'; ctx.strokeStyle = '#2e1065'; ctx.lineWidth = 2.2;
    const hx = c.head.x, hy = c.head.y, tipX = hx - fac * 6 + Math.sin(time * 3 + e.x) * 2, tipY = hy - d.headR - 22;
    ctx.beginPath(); ctx.moveTo(hx - d.headR - 3, hy - d.headR + 4); ctx.quadraticCurveTo(hx, hy - d.headR - 4, hx + d.headR + 3, hy - d.headR + 4);
    ctx.lineTo(tipX, tipY); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fbbf24'; ctx.beginPath(); ctx.arc(tipX, tipY, 3.2, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  }
  if (e.state === 'windup' || (e.state === 'attack' && e.stateTime < 0.1)) {
    const k = e.state === 'windup' ? clamp01(e.stateTime / 0.5) : 1;
    if (e.state === 'windup' && S && S.hero && S.hero.state !== 'dead') {
      ctx.save(); ctx.globalAlpha = alpha * (0.26 + k * 0.36); ctx.strokeStyle = inkmage ? '#c084fc' : '#a855f7'; ctx.lineWidth = 2.2; ctx.setLineDash([6, 6]);
      ctx.beginPath(); ctx.moveTo(c.fa[2].x, c.fa[2].y); ctx.lineTo(S.hero.x, S.hero.y - 42); ctx.stroke();
      ctx.setLineDash([]); ctx.beginPath(); ctx.arc(S.hero.x, S.hero.y - 42, 14 + k * 8, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    }
    if (inkmage) {
      ctx.save(); ctx.globalAlpha = alpha * (0.35 + k * 0.4); ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(c.fa[2].x, c.fa[2].y, 16 + k * 10 + Math.sin(time * 8) * 1.5, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(c.fa[2].x, c.fa[2].y, 23 + k * 10, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    }
    const r = 3 + 8.5 * k + Math.sin(time * 34) * 0.9;
    ctx.save(); ctx.globalAlpha = alpha; ctx.translate(c.fa[2].x, c.fa[2].y); ctx.rotate(time * 4);
    ctx.strokeStyle = 'rgba(232,121,249,0.75)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, 0, r + 6, 0, Math.PI * 2); ctx.stroke();
    drawStar(ctx, 0, 0, r + 5, r + 1, 4, 0); ctx.stroke(); ctx.restore();
    ctx.save(); ctx.globalAlpha = alpha;
    const grd = ctx.createRadialGradient(c.fa[2].x, c.fa[2].y, 0, c.fa[2].x, c.fa[2].y, r * 2.4);
    grd.addColorStop(0, 'rgba(245,208,254,0.95)'); grd.addColorStop(0.5, 'rgba(192,132,252,0.52)'); grd.addColorStop(1, 'rgba(192,132,252,0)');
    ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(c.fa[2].x, c.fa[2].y, r * 2.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f0abfc'; ctx.beginPath(); ctx.arc(c.fa[2].x, c.fa[2].y, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(c.fa[2].x - 1, c.fa[2].y - 1, r * 0.42, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  }
  if (inkmage) drawInkmageBarrier(ctx, e, alpha, time);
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
  const isMoth = e.kind === 'glowmoth', hidden = isMoth && e.hidden, pal = ENEMY_ART_PALETTE.glowmoth, fac = e.facing;
  const color = flash ? '#ffffff' : isMoth ? (hidden ? '#64748b' : pal.cloth) : '#0d9488';
  const dark = flash ? '#ffffff' : isMoth ? (hidden ? '#334155' : pal.back) : '#115e59', bodyAlpha = hidden ? alpha * 0.4 : alpha;
  if (e.state === 'windup' && S && S.hero && S.hero.state !== 'dead') {
    const k = clamp01(e.stateTime / 0.32);
    ctx.save(); ctx.globalAlpha = alpha * (0.24 + k * 0.34); ctx.strokeStyle = isMoth ? '#fef9c3' : '#14b8a6'; ctx.lineWidth = 2.2; ctx.setLineDash([7, 5]);
    ctx.beginPath(); ctx.moveTo(e.x, e.y - 26); ctx.lineTo(S.hero.x, S.hero.y - 42); ctx.stroke(); ctx.setLineDash([]);
    ctx.beginPath(); ctx.arc(S.hero.x, S.hero.y - 42, 15 + k * 9, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  }
  let flap;
  if (e.state === 'windup') flap = Math.sin(time * 32) * 0.72;
  else if (e.state === 'attack') flap = -0.88;
  else if (e.state === 'hurt') flap = 0.92;
  else flap = Math.sin(time * 15 + e.x * 0.03) * 0.78;
  if (hidden) {
    drawWing(ctx, { x: c.bShoulder.x + fac * 4, y: c.bShoulder.y - 3 }, fac, flap * 0.8, 0.86, dark, bodyAlpha * 0.7);
    drawWing(ctx, c.bShoulder, fac, flap, 1.05, pal.back, bodyAlpha * 0.8);
    ctx.save(); ctx.globalAlpha = alpha * (0.2 + 0.1 * Math.sin(time * 7 + e.x)); ctx.strokeStyle = pal.glow; ctx.lineWidth = 1.6;
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(e.x, e.y - 24, 16 + i * 6, time * 1.4 + i, time * 1.4 + i + 0.9); ctx.stroke(); }
    ctx.restore();
  } else {
    drawWing(ctx, { x: c.bShoulder.x + fac * 4, y: c.bShoulder.y - 3 }, fac, flap * 0.8, 0.86, dark, alpha * 0.8);
    drawWing(ctx, c.bShoulder, fac, flap, 1.05, flash ? '#ffffff' : isMoth ? '#f5f5f4' : '#134e4a', alpha * 0.95);
  }
  ctx.save(); ctx.globalAlpha = bodyAlpha * 0.9; ctx.strokeStyle = color; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(c.hip.x, c.hip.y); ctx.quadraticCurveTo(c.hip.x - fac * 12, c.hip.y + 6, c.hip.x - fac * 23, c.hip.y + 5 + Math.sin(time * 9) * 3.2); ctx.stroke(); ctx.restore();
  drawEar(ctx, c.head, fac, -0.5, 9.5, 4.5, color, bodyAlpha);
  drawEar(ctx, c.head, fac, 0.25, 9.5, 4.5, color, bodyAlpha);
  drawStickBody(ctx, c, {
    color, backColor: dark, lw: d.lw, headR: d.headR, alpha: bodyAlpha, facing: fac, legs: false,
    eyes: isMoth ? { white: '#fafaf9', pupil: '#292524' } : { white: '#ccfbf1', pupil: '#134e4a' }, eyeR: 2.6,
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

function drawIronRivets(ctx, c, alpha) {
  ctx.save(); ctx.globalAlpha = alpha * 0.9; ctx.fillStyle = '#e2e8f0';
  for (let i = 0; i < 4; i++) { const y = c.hip.y - 6 - i * 11; ctx.beginPath(); ctx.arc(c.neck.x - 7, y, 2.2, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(c.neck.x + 7, y, 2.2, 0, Math.PI * 2); ctx.fill(); }
  ctx.beginPath(); ctx.arc(c.neck.x - 10, c.neck.y + 5, 3.4, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(c.neck.x + 10, c.neck.y + 5, 3, 0, Math.PI * 2); ctx.fill(); ctx.restore();
}
function drawWardenCrown(ctx, e, c, d, alpha, time) {
  const pal = ENEMY_ART_PALETTE.warden, cx = c.head.x, cy = c.head.y - d.headR - 16 - Math.sin(time * 3) * 3;
  ctx.save(); ctx.globalAlpha = alpha * (0.55 + 0.35 * Math.sin(time * 6)); ctx.fillStyle = 'rgba(251,191,36,0.35)';
  ctx.beginPath(); ctx.arc(cx, cy, 22 + Math.sin(time * 6) * 3, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = alpha; ctx.fillStyle = pal.trim; ctx.strokeStyle = '#fef3c7'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(cx - 13, cy + 7); ctx.lineTo(cx - 13, cy - 2); ctx.lineTo(cx - 7, cy + 3); ctx.lineTo(cx, cy - 8); ctx.lineTo(cx + 7, cy + 3); ctx.lineTo(cx + 13, cy - 2); ctx.lineTo(cx + 13, cy + 7); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
}
function drawWardenRunes(ctx, e, c, alpha, time) {
  const pal = ENEMY_ART_PALETTE.warden, mx = (c.neck.x + c.hip.x) / 2, my = (c.neck.y + c.hip.y) / 2;
  ctx.save(); ctx.globalAlpha = alpha * 0.9; ctx.strokeStyle = pal.trim; ctx.fillStyle = pal.glow; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.moveTo(mx, my - 10); ctx.lineTo(mx + 8, my); ctx.lineTo(mx, my + 10); ctx.lineTo(mx - 8, my); ctx.closePath(); ctx.fill(); ctx.stroke();
  for (let i = 0; i < 3; i++) { const a = time * 0.8 + i * (Math.PI * 2 / 3); ctx.beginPath(); ctx.arc(mx + Math.cos(a) * 22, my + Math.sin(a) * 22, 2.6, 0, Math.PI * 2); ctx.fill(); }
  ctx.fillStyle = pal.trim; ctx.beginPath(); ctx.arc(c.neck.x - 11, c.neck.y + 6, 4.6, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(c.neck.x + 11, c.neck.y + 6, 4, 0, Math.PI * 2); ctx.fill(); ctx.restore();
}
function drawWardenTelegraph(ctx, e, alpha, time, S) {
  const action = e.keeperAction;
  if (!action || (e.state !== 'windup' && e.state !== 'attack')) return;
  const cfg = ENEMY_KIND_BY_ID.warden.keeper[action] || {}, k = e.state === 'windup' ? clamp01(e.stateTime / (cfg.telegraph || 0.5)) : 0.2;
  const fac = e.facing, col = cfg.color || '#f97316', floor = WORLD.floorY;
  ctx.save();
  if (action === 'stoneBarrage' || action === 'orbVolley') {
    if (S && S.hero) {
      const ox = e.x + fac * 26, oy = e.y - 70, a = Math.atan2((S.hero.y - 42) - oy, S.hero.x - ox);
      ctx.globalAlpha = alpha * (0.25 + k * 0.35); ctx.strokeStyle = col; ctx.lineWidth = 2.2; ctx.setLineDash([8, 6]);
      for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(ox + Math.cos(a + i * 0.16) * 300, oy + Math.sin(a + i * 0.16) * 300); ctx.stroke(); }
      ctx.setLineDash([]); ctx.beginPath(); ctx.arc(S.hero.x, S.hero.y - 42, 18 + k * 10, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore(); return;
  }
  const dirs = action === 'twinWave' ? [-1, 1] : [fac], reach = action === 'slam' ? 150 : 190;
  for (const dir of dirs) {
    const x0 = e.x + dir * 24;
    const grad = ctx.createLinearGradient(x0, 0, x0 + dir * reach, 0);
    grad.addColorStop(0, 'rgba(249,115,22,0.42)'); grad.addColorStop(1, 'rgba(249,115,22,0)');
    ctx.globalAlpha = alpha * (0.26 + k * 0.4); ctx.fillStyle = action === 'twinWave' ? 'rgba(167,139,250,0.28)' : grad;
    ctx.fillRect(Math.min(x0, x0 + dir * reach), floor - 16, reach, 16);
    ctx.strokeStyle = col; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(x0, floor - 18); ctx.lineTo(x0 + dir * reach, floor - 18); ctx.stroke();
    ctx.fillStyle = col;
    for (let i = 0; i < 3; i++) { const cx = e.x + dir * (40 + i * (reach / 4)); ctx.beginPath(); ctx.moveTo(cx, floor - 32); ctx.lineTo(cx + dir * 9, floor - 26); ctx.lineTo(cx, floor - 20); ctx.closePath(); ctx.fill(); }
  }
  ctx.restore();
}

function drawBrute(ctx, e, c, d, flash, alpha, time, S) {
  const kind = e.kind || 'brute';
  const iron = kind === 'ironback', warden = kind === 'warden';
  const enraged = Boolean(e.enraged) && !iron && !warden;
  const pal = iron ? ENEMY_ART_PALETTE.ironback : warden ? ENEMY_ART_PALETTE.warden : null;
  const color = flash ? '#ffffff' : (pal ? pal.cloth : (enraged ? '#b91c1c' : '#991b1b'));
  const fac = e.facing;
  if (enraged && e.state !== 'dead') {
    ctx.save(); ctx.globalAlpha = alpha * (0.2 + 0.1 * Math.sin(time * 10));
    const grd = ctx.createRadialGradient(e.x, e.y - 68, 12, e.x, e.y - 68, 88 + Math.sin(time * 12) * 8);
    grd.addColorStop(0, 'rgba(249,115,22,0.55)'); grd.addColorStop(0.6, 'rgba(185,28,28,0.28)'); grd.addColorStop(1, 'rgba(185,28,28,0)');
    ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(e.x, e.y - 68, 92, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  }
  if (e.state === 'windup') {
    if (warden) drawWardenTelegraph(ctx, e, alpha, time, S);
    else {
      const k = clamp01(e.stateTime / (enraged ? 0.54 : ENEMY_TYPES.brute.windup));
      const impactX = e.x + fac * 78;
      ctx.save(); ctx.globalAlpha = alpha * (0.18 + k * 0.42); ctx.fillStyle = iron ? '#94a3b8' : '#ef4444';
      ctx.beginPath(); ctx.ellipse(impactX, WORLD.floorY + 1, 90 * (0.55 + k * 0.45), 11, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = iron ? '#e2e8f0' : '#fbbf24'; ctx.lineWidth = 2.5; ctx.stroke(); ctx.restore();
    }
  }
  if (!iron) {
    drawHorn(ctx, c.head, fac, -1, d.headR, alpha);
    drawHorn(ctx, c.head, fac, 1, d.headR, alpha);
  }
  ctx.save(); ctx.globalAlpha = alpha * (enraged ? 0.65 : 0.4);
  ctx.fillStyle = pal ? pal.glow : (enraged ? '#ef4444' : '#f97316');
  ctx.beginPath(); ctx.arc(c.head.x + fac * 3.4, c.head.y - 1, enraged ? 9 : 6.8, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  const mx = (c.neck.x + c.hip.x) / 2, my = (c.neck.y + c.hip.y) / 2;
  if (iron) {
    ctx.save(); ctx.globalAlpha = alpha * 0.55;
    const grd = ctx.createLinearGradient(c.neck.x - 14, c.neck.y, c.neck.x + 14, c.hip.y);
    grd.addColorStop(0, 'rgba(226,232,240,0.2)'); grd.addColorStop(0.5, '#e2e8f0'); grd.addColorStop(1, 'rgba(148,163,184,0.2)');
    ctx.fillStyle = grd; ctx.beginPath(); ctx.ellipse(mx, my, 9, 20, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(mx, my, 16, -1.0, 1.0); ctx.stroke();
    ctx.restore(); drawIronRivets(ctx, c, alpha);
    ctx.save(); ctx.globalAlpha = alpha * 0.6; ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.arc(c.head.x, c.head.y, d.headR + 2.5, -0.8, 0.8); ctx.stroke(); ctx.restore();
  } else if (warden) {
    drawWardenRunes(ctx, e, c, alpha, time);
    if (e.crownOpen) drawWardenCrown(ctx, e, c, d, alpha, time);
  } else {
    ctx.save(); ctx.globalAlpha = alpha * 0.9; ctx.fillStyle = enraged ? '#ef4444' : '#f59e0b';
    ctx.beginPath(); ctx.moveTo(mx, my - 7); ctx.lineTo(mx + 6, my); ctx.lineTo(mx, my + 7); ctx.lineTo(mx - 6, my); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#fef3c7'; ctx.lineWidth = 1.4; ctx.stroke(); ctx.restore();
  }
  // Heavy club / iron maul / gilded runic mace.
  const dx = c.fa[2].x - c.fa[1].x, dy = c.fa[2].y - c.fa[1].y;
  const len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
  const knobX = c.fa[2].x + ux * 64, knobY = c.fa[2].y + uy * 64;
  ctx.save(); ctx.globalAlpha = alpha; ctx.lineCap = 'round';
  if (e.state === 'windup' || e.state === 'attack' || enraged) {
    ctx.strokeStyle = iron ? 'rgba(148,163,184,0.4)' : warden ? 'rgba(251,191,36,0.4)' : enraged ? 'rgba(239,68,68,0.45)' : 'rgba(249,115,22,0.35)';
    ctx.lineWidth = enraged ? 30 : 26;
    ctx.beginPath(); ctx.moveTo(c.fa[2].x, c.fa[2].y); ctx.lineTo(knobX, knobY); ctx.stroke();
  }
  ctx.strokeStyle = flash ? '#ffffff' : (iron ? '#475569' : warden ? '#2e1065' : '#1c1917'); ctx.lineWidth = 10.5;
  ctx.beginPath(); ctx.moveTo(c.fa[2].x - ux * 10, c.fa[2].y - uy * 10); ctx.lineTo(knobX, knobY); ctx.stroke();
  ctx.fillStyle = flash ? '#ffffff' : (iron ? '#94a3b8' : warden ? pal.cloth : '#292524');
  ctx.beginPath(); ctx.arc(knobX, knobY, 13.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = flash ? '#ffffff' : (iron ? '#e2e8f0' : warden ? pal.trim : '#0c0a09'); ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(knobX, knobY, 13.5, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = iron ? '#e2e8f0' : warden ? pal.trim : (enraged ? '#ef4444' : '#f97316');
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + (enraged ? time * 3 : iron ? 0.78 : warden ? time * 0.7 : 0.6);
    ctx.beginPath(); ctx.arc(knobX + Math.cos(a) * 11, knobY + Math.sin(a) * 11, 2.5, 0, Math.PI * 2); ctx.fill();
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

// Shield bearer lives in props-art; this overlay adds the folio tower shield
// and a clear front-block indicator without changing that file.
function drawShieldBearerPolish(ctx, e, S) {
  if (!e || e.gone || e.state === 'dead') return;
  const hits = Math.max(0, Math.floor(e.shieldHits || 0));
  if (hits <= 0) return;
  const fac = e.facing === -1 ? -1 : 1, flash = e.hitFlash > 0, pal = ENEMY_ART_PALETTE.shieldBearer, x = e.x + fac * 24, y = e.y - 44;
  ctx.save(); ctx.translate(x, y); ctx.scale(fac, 1); ctx.globalAlpha = 0.96;
  ctx.fillStyle = flash ? '#ffffff' : '#f5ecd9'; ctx.strokeStyle = flash ? '#fde68a' : '#b45309'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(-15, -25); ctx.lineTo(15, -25); ctx.lineTo(17, 8); ctx.lineTo(0, 29); ctx.lineTo(-17, 8); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = pal.trim; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-10, -17); ctx.lineTo(10, -17); ctx.moveTo(-11, -7); ctx.lineTo(11, -7); ctx.moveTo(-11, 3); ctx.lineTo(11, 3); ctx.stroke();
  ctx.fillStyle = pal.glow;
  for (const p of [[-11, -21], [11, -21], [-12, 9], [12, 9], [0, 22]]) { ctx.beginPath(); ctx.arc(p[0], p[1], 2, 0, Math.PI * 2); ctx.fill(); }
  ctx.fillStyle = '#b45309'; ctx.beginPath(); ctx.arc(0, -3, 6, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#fde68a'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(0, -3, 6, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  ctx.save(); ctx.globalAlpha = 0.9; ctx.strokeStyle = flash ? '#ffffff' : pal.glow; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  const cx = e.x + fac * 54, cy = y;
  ctx.beginPath(); ctx.moveTo(cx - fac * 6, cy - 10); ctx.lineTo(cx + fac * 5, cy); ctx.lineTo(cx - fac * 6, cy + 10); ctx.stroke();
  ctx.fillStyle = pal.trim;
  for (let i = 0; i < hits; i++) { ctx.beginPath(); ctx.arc(cx + fac * 2, cy - 16 - i * 7, 3, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore();
}
function enemyArtInstallShieldBearer() {
  if (typeof drawShieldBearerEnemy !== 'function' || drawShieldBearerEnemy.__enemyArt) return false;
  const base = drawShieldBearerEnemy, wrapped = function (ctx, e, S) { base(ctx, e, S); drawShieldBearerPolish(ctx, e, S); };
  wrapped.__enemyArt = true; drawShieldBearerEnemy = wrapped; return true;
}
if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('DOMContentLoaded', enemyArtInstallShieldBearer);

function drawEnemy(ctx, e, S) {
  if (e.gone) return;
  enemyArtInstallShieldBearer();
  const kind = e.kind || e.type;
  const pal = enemyArtPalette(e, S);
  if (typeof drawCharacterAnimated === 'function') {
    const state = e.state === 'dead' ? 'death'
      : e.state === 'hurt' ? 'hurt'
        : (e.state === 'windup' || e.state === 'attack') ? 'attack'
          : e.state === 'walk' ? 'walk' : 'idle';
    if (drawCharacterAnimated(e.kind || e.type, state, ctx, {
      x: e.x, y: e.y, facing: e.facing, time: S.time || 0,
      scale: e.type === 'brute' ? 1.6 : 1, enemy: e, S,
    })) return;
  }
  const time = S.time;
  const d = DIMS[e.type];
  let alpha = 1;
  if (e.state === 'dead') alpha = 1 - clamp01((e.deadTime - 0.3) / 0.55);
  if (alpha <= 0.01) return;
  const bodyAlpha = kind === 'wraith' ? alpha * 0.6 : alpha;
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
    clip: anim.clip, t: anim.t, dt: S.drawDt || 0, time, alpha: bodyAlpha,
    cloth: pal ? pal.cloth : (e.enraged && e.type === 'brute' ? '#b91c1c' : (ENEMY_CLOTH[e.type] || '#1d4ed8')),
    back: pal ? pal.back : (ENEMY_BACK[e.type] || '#1e3a8a'), flash,
    blade: false, state: e,
  });
  if (e.type === 'crawler') drawCrawler(ctx, e, c, d, flash, alpha, time, S);
  else if (e.type === 'thrower') drawThrower(ctx, e, c, d, flash, alpha, time, S);
  else drawBrute(ctx, e, c, d, flash, alpha, time, S);
  drawEnemyHealthBar(ctx, e, c, d);
  if (e.state === 'windup') drawAlertMark(ctx, e, c, d, time);
}

