'use strict';

// HUD bars, combo badge, pages, the tracing screen and vignettes.
// Split from art.js (task 10). Plain script: globals are shared.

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
  ctx.strokeStyle = inkRgba('env', 0.9); ctx.lineWidth = 2.5;
  for (const b of S.bridges) {
    ctx.beginPath(); ctx.moveTo(mapX(b.x), sy - 5); ctx.lineTo(mapX(b.x + b.w), sy - 5); ctx.stroke();
  }
  if (S.walls) {
    ctx.strokeStyle = INKS.env.glow;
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
