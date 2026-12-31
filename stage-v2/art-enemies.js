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

