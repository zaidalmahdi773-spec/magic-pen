'use strict';

// Sun, clouds, mountains, parallax props and the layered background.
// Split from art.js (task 10). Plain script: globals are shared.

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

