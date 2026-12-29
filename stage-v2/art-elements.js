'use strict';

// Drawing for the ten world elements (task 15). Plain canvas shapes in the
// sketchbook style; no images and no state.

function drawElements(ctx, S) {
  const t = S.time || 0;
  for (const el of S.elements) {
    if (el.x + (el.w || 0) < S.camX - 120 || el.x > S.camX + VIEW.width + 120) continue;
    if (S.visibility && S.visibility[el.id] === false) continue;
    drawElement(ctx, el, t);
  }
}

function drawElement(ctx, el, t) {
  ctx.save();
  const flash = el.flash > 0 ? 0.55 : 0;
  if (el.type === 'generator') {
    ctx.fillStyle = '#57534e';
    ctx.fillRect(el.x - 18, el.y - 34, 36, 34);
    ctx.strokeStyle = '#292524';
    ctx.lineWidth = 2;
    ctx.strokeRect(el.x - 18, el.y - 34, 36, 34);
    ctx.fillStyle = el.on ? '#22c55e' : '#a8a29e';
    ctx.beginPath();
    ctx.arc(el.x, el.y - 24, 5 + flash * 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = el.on ? '#4ade80' : '#78716c';
    ctx.beginPath();
    ctx.moveTo(el.x - 10, el.y - 10); ctx.lineTo(el.x + 10, el.y - 10);
    ctx.moveTo(el.x - 6, el.y - 6); ctx.lineTo(el.x + 6, el.y - 6);
    ctx.stroke();
  } else if (el.type === 'flammable') {
    ctx.fillStyle = el.collapsed ? '#44403c' : '#365314';
    ctx.beginPath();
    ctx.ellipse(el.x, el.y - 18, 26, 22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = el.burning ? '#f97316' : '#84cc16';
    const lift = el.burning ? Math.sin(t * 12) * 6 : 0;
    ctx.beginPath();
    ctx.ellipse(el.x, el.y - 34 - lift, 12, 16, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (el.type === 'lever') {
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(el.x, el.y); ctx.lineTo(el.x, el.y - 26);
    ctx.stroke();
    const ang = el.on ? -0.7 : 0.7;
    ctx.beginPath();
    ctx.moveTo(el.x, el.y - 24);
    ctx.lineTo(el.x + Math.sin(ang) * 26, el.y - 24 - Math.cos(ang) * 26);
    ctx.strokeStyle = '#b45309';
    ctx.stroke();
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath(); ctx.arc(el.x + Math.sin(ang) * 26, el.y - 24 - Math.cos(ang) * 26, 5, 0, Math.PI * 2); ctx.fill();
  } else if (el.type === 'lamp') {
    ctx.strokeStyle = '#44403c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(el.x, el.y); ctx.lineTo(el.x, el.y - 54);
    ctx.stroke();
    ctx.beginPath(); ctx.arc(el.x, el.y - 60, 12, 0, Math.PI * 2);
    ctx.fillStyle = el.on ? '#fde68a' : '#57534e';
    ctx.fill();
    if (el.on) {
      const g = ctx.createRadialGradient(el.x, el.y - 60, 6, el.x, el.y - 60, 180);
      g.addColorStop(0, 'rgba(253,230,138,0.30)');
      g.addColorStop(1, 'rgba(253,230,138,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(el.x, el.y - 60, 180, 0, Math.PI * 2); ctx.fill();
    }
  } else if (el.type === 'gear') {
    ctx.save();
    ctx.translate(el.x, el.y - 30);
    ctx.rotate(el.spin);
    ctx.strokeStyle = el.jammed ? '#78716c' : '#a8a29e';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(0, 0, 18, 0, Math.PI * 2); ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 18, Math.sin(a) * 18);
      ctx.lineTo(Math.cos(a) * 26, Math.sin(a) * 26);
      ctx.stroke();
    }
    ctx.restore();
  } else if (el.type === 'bridge') {
    ctx.strokeStyle = el.collapsed ? 'rgba(120,113,108,0.25)' : '#a16207';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(el.x, el.y);
    ctx.lineTo(el.x + el.w, el.y);
    ctx.stroke();
    ctx.strokeStyle = el.collapsed ? 'rgba(120,113,108,0.2)' : '#713f12';
    ctx.lineWidth = 2;
    for (let x = el.x; x <= el.x + el.w; x += 18) {
      ctx.beginPath();
      ctx.moveTo(x, el.y - 6); ctx.lineTo(x, el.y + 6);
      ctx.stroke();
    }
  } else if (el.type === 'target') {
    ctx.strokeStyle = el.fired ? '#f59e0b' : '#ef4444';
    ctx.lineWidth = 3;
    for (let r = 26; r >= 10; r -= 8) {
      ctx.beginPath(); ctx.arc(el.x, el.y, r, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.fillStyle = '#fca5a5';
    ctx.beginPath(); ctx.arc(el.x, el.y, 4, 0, Math.PI * 2); ctx.fill();
  } else if (el.type === 'mover') {
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(el.x - 40, el.y - 10, 80, 10);
    ctx.strokeStyle = '#475569';
    ctx.strokeRect(el.x - 40, el.y - 10, 80, 10);
  }
  ctx.restore();
}

// The dark zone draws a shadow over the level, and lamps and fires cut holes
// in it by drawing warm light on top.
function drawDarkZones(ctx, S) {
  let any = false;
  for (const el of S.elements) {
    if (el.type !== 'dark') continue;
    any = true;
    ctx.save();
    ctx.fillStyle = 'rgba(12,10,20,0.62)';
    ctx.fillRect(el.x, el.y - 340, el.w, 340);
    ctx.restore();
  }
  if (!any) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const el of S.elements) {
    if (el.type === 'lamp' && el.on) {
      const g = ctx.createRadialGradient(el.x, el.y - 60, 8, el.x, el.y - 60, ELEMENT.lampRadius);
      g.addColorStop(0, 'rgba(255,236,180,0.55)');
      g.addColorStop(1, 'rgba(255,236,180,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(el.x, el.y - 60, ELEMENT.lampRadius, 0, Math.PI * 2); ctx.fill();
    }
  }
  for (const fire of S.fires) {
    const g = ctx.createRadialGradient(fire.x, fire.y, 6, fire.x, fire.y, fire.r + 70);
    g.addColorStop(0, 'rgba(255,190,120,0.5)');
    g.addColorStop(1, 'rgba(255,190,120,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(fire.x, fire.y, fire.r + 70, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}
