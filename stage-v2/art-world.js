'use strict';

// Terrain, platforms, props, drawings in the world and the world draw pass.
// Split from art.js (task 10). Plain script: globals are shared.

// ---------- world terrain ----------
function groundWobble(x) {
  return Math.sin(x * 0.045 + 0.6) * 2.2 + Math.sin(x * 0.11) * 1.1;
}

function drawPits(ctx, camX, time) {
  for (let i = 0; i < GROUND.length - 1; i++) {
    const x1 = GROUND[i].x2, x2 = GROUND[i + 1].x1;
    if (x2 < camX - 40 || x1 > camX + VIEW.width + 40) continue;
    const top = WORLD.floorY - 26;
    const grad = ctx.createLinearGradient(0, top, 0, VIEW.height + 20);
    grad.addColorStop(0, 'rgba(23,23,23,0)');
    grad.addColorStop(0.28, 'rgba(24,20,36,0.74)');
    grad.addColorStop(1, '#050508');
    ctx.fillStyle = grad;
    ctx.fillRect(x1, top, x2 - x1, VIEW.height + 20 - top);

    // Rising ink bubbles & abyss sheen!
    ctx.save();
    for (let k = 0; k < 4; k++) {
      const cycle = (time * 0.65 + hash01(i * 13 + k * 7)) % 1;
      const bx = x1 + 24 + ((x2 - x1 - 48) * hash01(i * 5 + k * 3.1));
      const by = VIEW.height - cycle * 66;
      ctx.globalAlpha = Math.sin(cycle * Math.PI) * 0.42;
      ctx.fillStyle = k % 2 === 0 ? '#4c1d95' : '#334155';
      ctx.beginPath(); ctx.arc(bx, by, 2.5 + cycle * 4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    // Animated ink drips hanging from both edges.
    ctx.fillStyle = '#141414';
    for (let k = 0; k < 3; k++) {
      const dx = x1 + 6 + k * 9;
      const len = 16 + hash01(i * 7 + k) * 30 + Math.sin(time * 1.8 + k) * 3.5;
      ctx.beginPath(); ctx.moveTo(dx - 4, WORLD.floorY + 4); ctx.quadraticCurveTo(dx, WORLD.floorY + len, dx + 4, WORLD.floorY + 4); ctx.closePath(); ctx.fill();
      const dx2 = x2 - 6 - k * 9;
      const len2 = 16 + hash01(i * 9 + k + 4) * 30 + Math.cos(time * 1.5 + k) * 3.5;
      ctx.beginPath(); ctx.moveTo(dx2 - 4, WORLD.floorY + 4); ctx.quadraticCurveTo(dx2, WORLD.floorY + len2, dx2 + 4, WORLD.floorY + 4); ctx.closePath(); ctx.fill();
    }
  }
}

function drawGroundSegment(ctx, x1, x2, time) {
  const top = WORLD.floorY;
  const bottom = VIEW.height + 70;
  ctx.save();
  ctx.fillStyle = '#141414';
  ctx.beginPath();
  ctx.moveTo(x1, bottom);
  ctx.lineTo(x1, top + 5);
  for (let x = x1; x <= x2; x += 24) ctx.lineTo(x, top + groundWobble(x));
  ctx.lineTo(x2, top + 5);
  ctx.lineTo(x2, bottom);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.11)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  let first = true;
  for (let x = x1 + 10; x <= x2 - 10; x += 24) {
    const y = top + groundWobble(x) + 5;
    if (first) { ctx.moveTo(x, y); first = false; } else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.055)';
  ctx.lineWidth = 2;
  for (let x = x1 + 20; x < x2; x += 40) {
    const len = 12 + ((x * 7) % 11);
    ctx.beginPath(); ctx.moveTo(x, top + 22); ctx.lineTo(x - 12, top + 32 + len); ctx.stroke();
  }
  // Ink reeds gently swaying in the valley wind!
  ctx.strokeStyle = '#141414';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  for (let x = x1 + 46; x < x2 - 40; x += 118) {
    if (hash01(x * 0.37) < 0.35) continue;
    const h = 9 + hash01(x) * 11;
    const sway = Math.sin(time * 1.9 + x * 0.025) * 3.8;
    ctx.beginPath(); ctx.moveTo(x, top + 1); ctx.quadraticCurveTo(x + sway * 0.5, top - h * 0.6, x + sway + 2.5, top - h); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + 5, top + 1); ctx.quadraticCurveTo(x + 5 + sway * 0.3, top - h * 0.5, x + 5 + sway * 0.8 - 2, top - h * 0.8); ctx.stroke();
  }
  ctx.restore();
}

// Persistent fading calligraphy splatters on the ground.
function drawStains(ctx, stains, camX) {
  if (!stains || !stains.length) return;
  for (const st of stains) {
    if (st.x < camX - 80 || st.x > camX + VIEW.width + 80) continue;
    const a = clamp01(st.life / st.maxLife) * 0.65;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = st.color;
    ctx.beginPath();
    ctx.ellipse(st.x, st.y + 3, st.r, st.r * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < st.dots.length; i++) {
      const d = st.dots[i];
      ctx.beginPath();
      ctx.ellipse(st.x + d.dx, st.y + 3 + d.dy, d.r, d.r * 0.35, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawPlatform(ctx, x, y, w, opts = {}) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#141414';
  ctx.lineWidth = 12;
  ctx.beginPath(); ctx.moveTo(x + 6, y + 7); ctx.lineTo(x + w - 6, y + 7); ctx.stroke();
  ctx.strokeStyle = opts.moving ? '#785a2c' : '#333338';
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(x + 6, y + 7); ctx.lineTo(x + w - 6, y + 7); ctx.stroke();
  ctx.strokeStyle = 'rgba(20,20,20,0.52)';
  ctx.lineWidth = 2;
  for (let i = 1; i <= 3; i++) {
    const px = x + (w * i) / 4;
    ctx.beginPath(); ctx.moveTo(px, y + 13); ctx.lineTo(px - 4, y + 20); ctx.stroke();
  }
  if (opts.moving) {
    for (const fx of [0.22, 0.78]) {
      const cx = x + w * fx, cy = y + 21;
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(cx, cy, 5, opts.spin || 0, (opts.spin || 0) + Math.PI * 1.45); ctx.stroke();
    }
  }
  ctx.restore();
}

function drawSpikes(ctx, sp) {
  const top = WORLD.floorY + 1;
  const step = 13;
  ctx.save();
  for (let x = sp.x1; x < sp.x2 - 2; x += step) {
    const w = Math.min(step, sp.x2 - x);
    const h = 15 + hash01(x * 0.31) * 4;
    ctx.fillStyle = '#7f1d1d';
    ctx.beginPath();
    ctx.moveTo(x, top); ctx.lineTo(x + w * 0.5, top - h); ctx.lineTo(x + w, top);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#1c1917'; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.strokeStyle = 'rgba(252,165,165,0.7)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(x + w * 0.5, top - h + 2); ctx.lineTo(x + w * 0.5, top - h * 0.45); ctx.stroke();
  }
  ctx.restore();
}

function drawCrate(ctx, c, time) {
  const s = CRATE_SIZE;
  const x = c.x - s / 2, y = c.y - s;
  const shake = c.hitFlash > 0 ? Math.sin(time * 90) * 2.5 * clamp01(c.hitFlash / 0.15) : 0;
  ctx.save();
  ctx.translate(shake, 0);
  ctx.fillStyle = '#efe6cf';
  roundRectPath(ctx, x, y, s, s, 6);
  ctx.fill();
  ctx.strokeStyle = '#1c1917'; ctx.lineWidth = 3; ctx.stroke();
  ctx.strokeStyle = 'rgba(28,25,23,0.45)'; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x + s * 0.2, y + 3); ctx.lineTo(x + s * 0.2, y + s - 3);
  ctx.moveTo(x + s * 0.8, y + 3); ctx.lineTo(x + s * 0.8, y + s - 3);
  ctx.stroke();
  ctx.fillStyle = c.drop === 'heart' ? '#b91c1c' : '#d97706';
  ctx.beginPath(); ctx.arc(x + s / 2, y + s / 2, 5.5, 0, Math.PI * 2); ctx.fill();
  if (c.hp <= 1) {
    ctx.strokeStyle = '#1c1917'; ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(x + 8, y + 6); ctx.lineTo(x + 18, y + 17); ctx.lineTo(x + 10, y + 24); ctx.lineTo(x + 22, y + 34);
    ctx.stroke();
  }
  ctx.restore();
}

function drawCheckpoint(ctx, cp, time) {
  const baseY = WORLD.floorY;
  ctx.save();
  ctx.strokeStyle = '#1c1917'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(cp.x, baseY); ctx.lineTo(cp.x, baseY - 74); ctx.stroke();
  const w = 34, h = 22;
  const t = time * (cp.active ? 7 : 2.5);
  ctx.beginPath();
  ctx.moveTo(cp.x, baseY - 72);
  for (let i = 0; i <= 6; i++) { const u = i / 6; ctx.lineTo(cp.x + u * w, baseY - 72 + Math.sin(t - u * 4) * 3 * u); }
  for (let i = 6; i >= 0; i--) { const u = i / 6; ctx.lineTo(cp.x + u * w, baseY - 72 + h + Math.sin(t - u * 4 - 0.5) * 3 * u - u * 3); }
  ctx.closePath();
  ctx.fillStyle = cp.active ? '#2563eb' : 'rgba(120,113,108,0.32)'; ctx.fill();
  ctx.strokeStyle = cp.active ? '#1e3a8a' : 'rgba(68,64,60,0.6)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = cp.active ? '#fbbf24' : '#78716c';
  ctx.beginPath(); ctx.arc(cp.x, baseY - 76, 4.5, 0, Math.PI * 2); ctx.fill();
  if (cp.flash > 0) {
    const k = 1 - clamp01(cp.flash / 0.6);
    ctx.globalAlpha = 0.72 * (1 - k);
    ctx.strokeStyle = '#3b82f6'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cp.x, baseY - 40, 20 + k * 56, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}

function drawGateAndGoal(ctx, S, time) {
  const top = GATE.top, bottom = WORLD.floorY;
  const left = GATE.x - GATE.w / 2 + 6;
  ctx.save();
  ctx.fillStyle = '#1c1917';
  roundRectPath(ctx, left - 15, top - 18, 12, bottom - top + 20, 4); ctx.fill();
  roundRectPath(ctx, left + GATE.w - 4, top - 18, 12, bottom - top + 20, 4); ctx.fill();
  if (!S.gateOpen) {
    const grad = ctx.createLinearGradient(0, top, 0, bottom);
    grad.addColorStop(0, 'rgba(124,58,237,0.55)');
    grad.addColorStop(1, 'rgba(30,27,75,0.94)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(left, top);
    for (let y = top; y <= bottom; y += 10) ctx.lineTo(left + Math.sin(y * 0.08 + time * 4) * 3.5, y);
    ctx.lineTo(left + GATE.w, bottom);
    for (let y = bottom; y >= top; y -= 10) ctx.lineTo(left + GATE.w + Math.sin(y * 0.09 - time * 4) * 3.5, y);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(196,181,253,0.65)'; ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      const y = top + 24 + i * 36 + Math.sin(time * 3 + i) * 4;
      ctx.beginPath(); ctx.moveTo(left + 5, y); ctx.lineTo(left + GATE.w - 5, y); ctx.stroke();
    }
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath(); ctx.arc(GATE.x, (top + bottom) / 2, 13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1c1917';
    ctx.font = 'bold 14px Tahoma, Arial, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.direction = 'rtl';
    ctx.fillText('ق', GATE.x, (top + bottom) / 2 + 1);
    if (S.hero.x > GATE.x - 320) {
      ctx.font = 'bold 13px Tahoma, Arial, sans-serif';
      ctx.fillStyle = '#b45309';
      ctx.textAlign = 'center';
      ctx.fillText(`اهزم كل الأعداء لفتح البوابة (${S.enemiesAlive})`, GATE.x - 20, top - 34);
    }
  } else {
    const k = clamp01((time - S.gateOpenTime) / 0.6);
    if (k < 1) {
      ctx.globalAlpha = 1 - k;
      ctx.fillStyle = 'rgba(167,139,250,0.6)';
      ctx.fillRect(left, top - k * 120, GATE.w, 120);
      ctx.globalAlpha = 1;
    }
    const glow = ctx.createLinearGradient(0, bottom, 0, top - 20);
    glow.addColorStop(0, 'rgba(251,191,36,0.32)');
    glow.addColorStop(1, 'rgba(251,191,36,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(left, top - 20, GATE.w, bottom - top + 20);
  }
  const gy = bottom - 84;
  const pulse = 1 + Math.sin(time * 3.2) * 0.08;
  ctx.save();
  ctx.translate(GOAL_X, gy);
  if (S.gateOpen) {
    ctx.globalAlpha = 0.9; ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, 44 * pulse, 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = 0.4;
    ctx.beginPath(); ctx.arc(0, 0, 56 * pulse, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = S.gateOpen ? '#fbbf24' : '#a8a29e';
  ctx.strokeStyle = '#1c1917'; ctx.lineWidth = 3;
  drawStar(ctx, 0, 0, 24 * pulse, 10 * pulse, 5, time * (S.gateOpen ? 1.6 : 0.3));
  ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.fillStyle = S.gateOpen ? '#b45309' : 'rgba(87,83,78,0.75)';
  ctx.font = 'bold 13px Tahoma, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.direction = 'rtl';
  ctx.fillText('النهاية', GOAL_X, gy - 36);
  ctx.restore();
}

function drawStartSign(ctx, camX) {
  const fade = clamp(1 - (camX - 20) / 220, 0, 1);
  if (fade <= 0.02) return;
  ctx.save();
  ctx.globalAlpha = fade;
  ctx.fillStyle = inkRgba('self', 0.68);
  ctx.font = 'bold 13px Tahoma, Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.direction = 'rtl';
  ctx.fillText('خط أفقي: سطح صلب  •  عمودي: جدار  •  دائرة: درع أو صخرة', 110, 326);
  ctx.fillText('خط مستقيم يمر على عدو: قطع  •  خربشة: صعقة متسلسلة', 110, 348);
  ctx.restore();
}

// The drawn surface keeps the drawn path: a bridge or a ramp.
function drawBridges(ctx, S) {
  const env = INKS.env;
  for (const b of S.bridges) {
    const fade = b.life < 1.5 ? clamp(b.life / 1.5, 0, 1) : 1;
    const reveal = easeOutCubic(clamp01((b.age || 1) / 0.2));
    const pts = b.pts && b.pts.length > 1 ? b.pts : [{ x: b.x, y: b.y }, { x: b.x + b.w, y: b.y }];
    const upto = Math.max(1, Math.ceil((pts.length - 1) * reveal));
    ctx.save();
    ctx.globalAlpha = 0.45 + 0.55 * fade;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i <= upto; i++) ctx.lineTo(pts[i].x, pts[i].y);
    // Silver-white surface, shiny with a dark border so it reads on paper.
    ctx.strokeStyle = hexToRgba(env.glow, b.gold ? 0.55 : 0.3);
    ctx.lineWidth = 18; ctx.stroke();
    ctx.strokeStyle = env.border;
    ctx.lineWidth = 14; ctx.stroke();
    ctx.strokeStyle = b.crossed ? hexToRgba(env.color, 0.55) : env.color;
    ctx.lineWidth = 10; ctx.stroke();
    ctx.strokeStyle = b.gold ? env.glow : env.color;
    ctx.lineWidth = 2.4; ctx.stroke();
    // Thin life-bar accent under the path.
    const ratio = clamp01(b.life / b.maxLife);
    ctx.fillStyle = b.gold ? env.glow : env.color;
    ctx.fillRect(b.x + 4, b.y + 12.5, Math.max(0, (b.w - 8) * ratio), 2);
    ctx.restore();
  }
}

function drawWalls(ctx, S) {
  if (!S.walls) return;
  const env = INKS.env;
  for (const wl of S.walls) {
    const fade = wl.life < 1.3 ? clamp(wl.life / 1.3, 0, 1) : 1;
    const reveal = easeOutCubic(clamp01((wl.age || 1) / 0.18));
    const pts = wl.pts && wl.pts.length > 1 ? wl.pts : [{ x: wl.x, y: wl.y1 }, { x: wl.x, y: wl.y2 }];
    const x = wl.x - wl.w / 2;
    const y = wl.y2 - wl.h * reveal;
    const shake = wl.hitFlash > 0 ? Math.sin(S.time * 95) * 3 * clamp01(wl.hitFlash / 0.16) : 0;
    ctx.save();
    ctx.translate(shake, 0);
    ctx.globalAlpha = 0.5 + 0.5 * fade;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const py = wl.y2 + (pts[i].y - wl.y2) * reveal;
      if (i === 0) ctx.moveTo(pts[i].x, py); else ctx.lineTo(pts[i].x, py);
    }
    ctx.strokeStyle = wl.hitFlash > 0 ? env.glow : (wl.gold ? env.glow : env.border);
    ctx.lineWidth = 20; ctx.stroke();
    ctx.strokeStyle = wl.gold ? env.color : env.glow;
    ctx.lineWidth = 2.2; ctx.stroke();
    // Inner brush rune.
    ctx.strokeStyle = hexToRgba(env.color, 0.45);
    ctx.lineWidth = 2;
    for (let ry = y + 18; ry < wl.y2 - 14; ry += 24) {
      ctx.beginPath(); ctx.moveTo(x + 4, ry); ctx.lineTo(x + wl.w - 4, ry - 6); ctx.stroke();
    }
    // Cracks when damaged.
    if (wl.hits < INK.wallHits) {
      ctx.strokeStyle = hexToRgba(env.glow, 0.75);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(wl.x - 4, y + wl.h * 0.25); ctx.lineTo(wl.x + 5, y + wl.h * 0.45); ctx.lineTo(wl.x - 3, y + wl.h * 0.68);
      ctx.stroke();
    }
    // Durability pips above wall.
    for (let i = 0; i < INK.wallHits; i++) {
      const px = wl.x + (i - (INK.wallHits - 1) / 2) * 10;
      ctx.fillStyle = i < wl.hits ? env.color : hexToRgba(env.color, 0.35);
      ctx.beginPath(); ctx.arc(px, y - 9, 3.3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
}

function drawSlashes(ctx, S) {
  if (!S.slashes) return;
  const magic = INKS.magic;
  for (const sl of S.slashes) {
    const k = clamp01(sl.life / sl.maxLife);
    const dx = sl.x2 - sl.x1, dy = sl.y2 - sl.y1;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    const bulge = (1 - k) * 18;
    ctx.save();
    ctx.globalAlpha = Math.min(1, k * 1.45);
    ctx.lineCap = 'round';
    // Wide outer ink slash glow.
    ctx.strokeStyle = hexToRgba(magic.glow, 0.45);
    ctx.lineWidth = 22 * k + 4;
    ctx.beginPath(); ctx.moveTo(sl.x1, sl.y1);
    ctx.quadraticCurveTo((sl.x1 + sl.x2) / 2 + nx * bulge, (sl.y1 + sl.y2) / 2 + ny * bulge, sl.x2, sl.y2);
    ctx.stroke();
    // Dark sumi-e blade ribbon.
    ctx.strokeStyle = magic.color;
    ctx.lineWidth = 10 * k + 2;
    ctx.stroke();
    // Razor bright core line.
    ctx.strokeStyle = magic.glow;
    ctx.lineWidth = 3.6 * k + 1;
    ctx.stroke();
    ctx.restore();
  }
}

function drawBoltSegment(ctx, x1, y1, x2, y2, seed, jitter) {
  const steps = 7;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  for (let i = 1; i < steps; i++) {
    const u = i / steps;
    const nx = lerp(x1, x2, u) + Math.sin(seed + i * 2.13) * jitter * (1 - Math.abs(u - 0.5) * 1.4);
    const ny = lerp(y1, y2, u) + Math.cos(seed + i * 1.71) * jitter * 0.35;
    ctx.lineTo(nx, ny);
  }
  ctx.lineTo(x2, y2);
}

function drawBolts(ctx, S) {
  const magic = INKS.magic;
  for (const bolt of S.bolts) {
    const k = clamp01(bolt.life / bolt.maxLife);
    ctx.save();
    ctx.globalAlpha = clamp(k * 1.5, 0, 1);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // Main vertical bolt.
    ctx.strokeStyle = magic.glow; ctx.lineWidth = 7 * k + 2;
    ctx.shadowColor = magic.color; ctx.shadowBlur = 18;
    drawBoltSegment(ctx, bolt.x + (bolt.seed % 1 - 0.5) * 34, -10, bolt.x, bolt.y, bolt.seed, 28);
    ctx.stroke();
    ctx.strokeStyle = INKS.env.glow; ctx.lineWidth = 2.2; ctx.shadowBlur = 0;
    ctx.stroke();
    // Secondary chain lightning arcs jumping between enemies!
    if (bolt.chains && bolt.chains.length) {
      for (const ch of bolt.chains) {
        ctx.strokeStyle = magic.glow; ctx.lineWidth = 4.5 * k + 1;
        drawBoltSegment(ctx, ch.x1, ch.y1, ch.x2, ch.y2, ch.seed, 16);
        ctx.stroke();
        ctx.strokeStyle = INKS.env.glow; ctx.lineWidth = 1.6;
        ctx.stroke();
      }
    }
    ctx.fillStyle = hexToRgba(magic.glow, 0.4);
    ctx.beginPath(); ctx.arc(bolt.x, bolt.y, 32 * k + 8, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

function drawShieldBubble(ctx, S) {
  const p = S.hero;
  if (!p || p.shieldHits <= 0) return;
  const t = S.time;
  const cy = p.y - 46;
  const r = 56 + Math.sin(t * 6) * 2.5;
  const magic = INKS.magic;
  ctx.save();
  ctx.globalAlpha = 0.78;
  const grd = ctx.createRadialGradient(p.x, cy, 8, p.x, cy, r + 4);
  grd.addColorStop(0, hexToRgba(magic.glow, 0.10));
  grd.addColorStop(0.7, hexToRgba(magic.glow, 0.22));
  grd.addColorStop(1, hexToRgba(magic.color, 0.45));
  ctx.fillStyle = grd;
  // Shield keeps the perimeter of the drawn shape around the hero.
  if (p.shieldShape && p.shieldShape.length > 2) {
    ctx.beginPath();
    for (let i = 0; i < p.shieldShape.length; i++) {
      const pt = p.shieldShape[i];
      const x = p.x + pt.dx, y = cy + pt.dy;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = p.shieldGold ? INKS.env.glow : hexToRgba(magic.glow, 0.9);
    ctx.lineWidth = 3;
    ctx.stroke();
  } else {
    ctx.beginPath(); ctx.arc(p.x, cy, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = hexToRgba(magic.glow, 0.9); ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.arc(p.x, cy, r, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.globalAlpha = 0.4; ctx.strokeStyle = magic.glow; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(p.x, cy, r - 9, t * 1.4, t * 1.4 + 1.9); ctx.stroke();
  // Orbiting glowing pips representing remaining shield hits (with reflect ability!).
  ctx.globalAlpha = 1;
  for (let i = 0; i < p.shieldHits; i++) {
    const a = t * 2.6 + (i * Math.PI * 2) / Math.max(1, p.shieldHits);
    const ox = p.x + Math.cos(a) * (r + 1);
    const oy = cy + Math.sin(a) * (r + 1);
    ctx.fillStyle = magic.glow;
    ctx.strokeStyle = INKS.env.glow;
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(ox, oy, 5.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

// Ink still running along the line, before the shape becomes real.
function drawCasts(ctx, S) {
  if (!S.casts) return;
  for (const cast of S.casts) {
    const pts = cast.info.points || [];
    if (pts.length < 2) continue;
    const k = clamp01(cast.age / cast.settle);
    const reveal = easeOutCubic(k);
    const upto = Math.max(1, Math.ceil((pts.length - 1) * reveal));
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i <= upto; i++) ctx.lineTo(pts[i].x, pts[i].y);
    const inkLook = INKS[cast.info.ink || INK_BY_KIND[cast.kind] || 'magic'] || INKS.magic;
    ctx.strokeStyle = cast.gold ? hexToRgba(INKS.env.glow, 0.75) : hexToRgba(inkLook.glow, 0.55);
    ctx.lineWidth = 12 - k * 4;
    ctx.stroke();
    ctx.strokeStyle = cast.gold ? INKS.env.color : inkLook.color;
    ctx.lineWidth = 5 - k * 2;
    ctx.stroke();
    // The filled shape appears only at the end of the settle.
    if (k > 0.65) {
      ctx.globalAlpha = (k - 0.65) / 0.35;
      ctx.fillStyle = cast.gold ? inkRgba('env', 0.24) : inkRgba(inkLook.id, 0.18);
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawRocks(ctx, S) {
  if (!S.rocks) return;
  const magic = INKS.magic;
  for (const r of S.rocks) {
    ctx.save();
    ctx.translate(r.x, r.y);
    ctx.rotate(r.spin * 0.35);
    ctx.fillStyle = r.gold ? magic.color : hexToRgba(magic.color, 0.72);
    ctx.strokeStyle = r.gold ? INKS.env.glow : magic.glow;
    ctx.lineWidth = 3;
    ctx.beginPath();
    const sides = 8;
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      const rr = r.r * (0.82 + 0.18 * Math.sin(i * 2.3 + r.x));
      const px = Math.cos(a) * rr, py = Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.restore();
  }
}

function drawWorld(ctx, S, camX) {
  const minX = camX - 80, maxX = camX + VIEW.width + 80;
  drawPits(ctx, camX, S.time);
  for (const seg of GROUND) {
    if (seg.x2 < minX || seg.x1 > maxX) continue;
    drawGroundSegment(ctx, seg.x1, seg.x2, S.time);
  }
  drawStains(ctx, S.stains, camX);
  for (const sp of SPIKES) {
    if (sp.x2 < minX || sp.x1 > maxX) continue;
    drawSpikes(ctx, sp);
  }
  for (const pl of PLATFORMS) {
    if (pl.x + pl.w < minX || pl.x > maxX) continue;
    drawPlatform(ctx, pl.x, pl.y, pl.w, {});
  }
  for (const mv of S.moversPos) {
    if (mv.x2 < minX || mv.x1 > maxX) continue;
    drawPlatform(ctx, mv.x1, mv.y, mv.x2 - mv.x1, { moving: true, spin: S.time * 2.6 });
  }
  for (const cp of S.checkpoints) {
    if (cp.x < minX || cp.x > maxX) continue;
    drawCheckpoint(ctx, cp, S.time);
  }
  if (GOAL_X > minX - 100) drawGateAndGoal(ctx, S, S.time);
  for (const c of S.crates) {
    if (c.dead || c.x < minX || c.x > maxX) continue;
    drawCrate(ctx, c, S.time);
  }
  if (camX < 260) drawStartSign(ctx, camX);
  drawBridges(ctx, S);
  drawWalls(ctx, S);
  drawSlashes(ctx, S);
  drawBolts(ctx, S);
  drawCasts(ctx, S);
  drawRocks(ctx, S);
}

