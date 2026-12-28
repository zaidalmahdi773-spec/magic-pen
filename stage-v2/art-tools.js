'use strict';

// Tool ink drawings (task 12): bows with their strings, arrows, spring pads,
// fire zones and the hook line. Visual only; the renderer has already applied
// the camera translation.

// The red mark of a command order: a dashed line from the hero and a ring.
function drawOrderMark(ctx, S) {
  const order = S.order;
  if (!order || !order.mark) return;
  const hero = S.hero;
  const m = order.mark;
  ctx.save();
  ctx.strokeStyle = 'rgba(185,28,28,0.55)';
  ctx.setLineDash([6, 6]);
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (hero) ctx.moveTo(hero.x, hero.y - 46);
  ctx.lineTo(m.x, m.y);
  ctx.stroke();
  ctx.setLineDash([]);
  const pulse = 1 + 0.12 * Math.sin((S.time || 0) * 8);
  ctx.strokeStyle = '#ef4444';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(m.x, m.y, 16 * pulse, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(m.x, m.y - 22);
  ctx.lineTo(m.x - 7, m.y - 34);
  ctx.lineTo(m.x + 7, m.y - 34);
  ctx.closePath();
  ctx.fillStyle = '#ef4444';
  ctx.fill();
  ctx.restore();
}

function drawToolDrawings(ctx, S) {
  const t = S.time || 0;
  drawOrderMark(ctx, S);
  for (const sp of S.springs || []) {
    ctx.save();
    ctx.translate(sp.x, sp.y);
    ctx.globalAlpha = clamp01(sp.life / 1.2);
    ctx.strokeStyle = '#fcd34d';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i <= 8; i++) {
      const x = -sp.r + (i / 8) * sp.r * 2;
      const y = i % 2 === 0 ? -16 : -4;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.fillStyle = '#b45309';
    ctx.fillRect(-sp.r, -4, sp.r * 2, 7);
    ctx.restore();
  }
  for (const fire of S.fires || []) {
    const k = clamp01(fire.life / fire.maxLife);
    ctx.save();
    ctx.globalAlpha = 0.25 + 0.35 * k;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + t * 2.2;
      const rr = fire.r * (0.35 + 0.5 * hash01(i + Math.floor(t * 4)));
      const fx = fire.x + Math.cos(a) * rr * 0.8;
      const fy = fire.y + Math.sin(a) * rr * 0.35 - 8 - Math.sin(t * 6 + i) * 6;
      ctx.fillStyle = i % 2 === 0 ? '#f97316' : '#facc15';
      ctx.beginPath();
      ctx.ellipse(fx, fy, 10 + (i % 3) * 4, 16 + (i % 2) * 6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  for (const bow of S.bows || []) {
    ctx.save();
    ctx.translate(bow.x, bow.y);
    if (S.hero && S.hero.facing < 0) ctx.rotate(Math.PI);
    ctx.strokeStyle = bow.kind === 'bowCoil' ? '#fcd34d' : bow.kind === 'bowStorm' ? '#a78bfa' : '#b45309';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, 34, -1.15, 1.15);
    ctx.stroke();
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(Math.cos(-1.15) * 34, Math.sin(-1.15) * 34);
    ctx.lineTo(Math.cos(1.15) * 34, Math.sin(1.15) * 34);
    ctx.stroke();
    ctx.restore();
  }
  for (const a of S.arrows || []) {
    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.rotate(Math.atan2(a.vy, a.vx));
    ctx.strokeStyle = a.chain > 0 ? '#c4b5fd' : '#fcd34d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-16, 0);
    ctx.lineTo(12, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(12, 0);
    ctx.lineTo(4, -5);
    ctx.lineTo(4, 5);
    ctx.closePath();
    ctx.fillStyle = ctx.strokeStyle;
    ctx.fill();
    ctx.restore();
  }
  if (S.hookLine) {
    ctx.save();
    ctx.strokeStyle = '#fcd34d';
    ctx.lineWidth = 3;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.moveTo(S.hookLine.x1, S.hookLine.y1);
    ctx.lineTo(S.hookLine.x2, S.hookLine.y2);
    ctx.stroke();
    ctx.restore();
  }
}
