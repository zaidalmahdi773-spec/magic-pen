'use strict';

// The live stroke, the ghost preview, pickups, projectiles and particles.
// Split from art.js (task 10). Plain script: globals are shared.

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

