'use strict';
// Task 09: deterministic 10-theme layered zone art for the demo campaign.
// drawZoneArtLayers(ctx, part, S) is called from art-kit for each render pass.
// Back and mid draw in screen space; front runs inside the world transform,
// so its screen-fixed shapes offset by S.camX. Every value is seeded by a hash
// helper (no nondeterministic source), gradients are cached per context, and
// particle loops are capped and skipped when off screen.
const ZONE_ART = Object.freeze({
  parts: Object.freeze(['back', 'mid', 'front']),
  themes: Object.freeze([
    'library', 'forest', 'ruins', 'boss', 'courtyard', 'bridge', 'coral', 'desert', 'aurora', 'foundry',
  ]),
  // Demo chapter id -> theme per zone (clamped to the last entry).
  plans: Object.freeze({
    101: Object.freeze(['library', 'library', 'library', 'desert']), 102: Object.freeze(['forest']), 103: Object.freeze(['ruins', 'ruins', 'ruins', 'ruins', 'ruins', 'aurora', 'ruins']), 104: Object.freeze(['coral']),
    105: Object.freeze(['courtyard', 'bridge', 'foundry', 'foundry']), 106: Object.freeze(['boss', 'boss', 'aurora']),
  }),
  maxParticles: 24, coralBubbles: 18,
  parallax: Object.freeze({ back: 0.16, mid: 0.42 }),
});
// One palette per theme, adapted from docs/authoring/samples/zones-ten.html.
// paper is the soft readability veil colour over the gameplay band.
const ZA_PAL = Object.freeze({
  library: { top: '#1c110c', mid: '#4c2c1b', low: '#b57438', accent: '#f3d293', hot: '#c92a2a', dim: '#24130d', paper: '#f7ecd9', front: 'pages', motes: '#ffe7b0', vx: 8, vy: -8 },
  forest: { top: '#0c0f12', mid: '#263038', low: '#5c6d78', accent: '#e6edf2', hot: '#ff9e2c', dim: '#14211e', paper: '#e8efe9', front: 'plants', motes: '#dcff8c', vx: 6, vy: -12 },
  ruins: { top: '#2e3338', mid: '#596169', low: '#aeb6be', accent: '#f9f6ee', hot: '#ffbe4f', dim: '#2c3742', paper: '#f4f3ea', front: 'rocks', motes: '#d8fff5', vx: 5, vy: -10 },
  boss: { top: '#120d0a', mid: '#4f3624', low: '#b88642', accent: '#ffbe4f', hot: '#a855f7', dim: '#1d110d', paper: '#efe6d8', front: 'rocks', motes: '#c084fc', vx: 9, vy: -20 },
  courtyard: { top: '#36322b', mid: '#6d6558', low: '#b8ae99', accent: '#f2cf85', hot: '#dc2626', dim: '#3a342b', paper: '#f4eee0', front: 'chains', motes: '#ffc06a', vx: 12, vy: -16 },
  bridge: { top: '#0c0f12', mid: '#2b3238', low: '#707b85', accent: '#eef6ff', hot: '#ffbe4f', dim: '#141c22', paper: '#eef2f4', front: 'gears', motes: '#e8ecef', vx: -10, vy: 8 },
  coral: { top: '#06232b', mid: '#0e4d5c', low: '#1f8a96', accent: '#38f2e6', hot: '#ff6b57', dim: '#083a45', paper: '#dffbff', front: 'plants', motes: '#c9fbff', vx: 4, vy: -26 },
  desert: { top: '#2d130f', mid: '#7a2e1d', low: '#d97724', accent: '#ffd07b', hot: '#2ee6d6', dim: '#4a2117', paper: '#f9ead2', front: 'rocks', motes: '#ffe0a0', vx: -14, vy: -3 },
  aurora: { top: '#0a1124', mid: '#1f3b64', low: '#5ea8e6', accent: '#4ade80', hot: '#e879f9', dim: '#13223f', paper: '#e9f1fb', front: 'rocks', motes: '#ffffff', vx: -7, vy: 10 },
  foundry: { top: '#140c0c', mid: '#381814', low: '#8c2614', accent: '#ffc247', hot: '#ff5a1f', dim: '#211010', paper: '#f5e6d6', front: 'chains', motes: '#ffb04a', vx: 8, vy: -34 },
});
// ---------- deterministic helpers ----------
function zaHash(n) {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
}
function zaWrap(v, m) {
  return ((v % m) + m) % m;
}
function zaRgba(hex, alpha) {
  if (typeof hex !== 'string' || hex.charAt(0) !== '#' || hex.length < 7) return hex;
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}
// Static gradients (sky, veil, ray) are cached per context.
const ZA_CACHE = typeof WeakMap === 'function' ? new WeakMap() : null;
function zaCacheFor(ctx) {
  if (!ZA_CACHE || !ctx || typeof ctx !== 'object') return null;
  let cache = ZA_CACHE.get(ctx);
  if (!cache) { cache = new Map(); ZA_CACHE.set(ctx, cache); }
  return cache;
}
function zaLinear(ctx, key, x0, y0, x1, y1, stops) {
  const cache = zaCacheFor(ctx);
  if (cache && cache.has(key)) return cache.get(key);
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const s of stops) g.addColorStop(s[0], s[1]);
  if (cache) cache.set(key, g);
  return g;
}
function zaGlow(ctx, x, y, r, hex, alpha) {
  if (x + r < 0 || x - r > 10000 || y + r < 0 || y - r > 10000) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, zaRgba(hex, alpha)); g.addColorStop(1, zaRgba(hex, 0)); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
}
function zaPoly(ctx, pts, fill, stroke, lw) {
  ctx.beginPath();
  for (let i = 0; i < pts.length; i += 2) {
    if (i === 0) ctx.moveTo(pts[0], pts[1]);
    else ctx.lineTo(pts[i], pts[i + 1]);
  }
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1; ctx.stroke(); }
}
function zaCircle(ctx, x, y, r, fill, stroke, lw) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1; ctx.stroke(); }
}
// ---------- theme selection ----------
function zoneArtThemeFor(levelId, zoneIndex) {
  const plan = ZONE_ART.plans[levelId];
  if (!plan || !plan.length) return null;
  const i = Math.max(0, Math.min(plan.length - 1, Number(zoneIndex) || 0));
  return plan[i];
}
function zoneArtThemeOf(S) {
  if (typeof CAMPAIGN === 'undefined' || !CAMPAIGN || CAMPAIGN.specMode !== 'demo') return null;
  if (typeof LEVEL === 'undefined' || !LEVEL) return null;
  const id = typeof LEVEL_ID !== 'undefined' ? LEVEL_ID : LEVEL.id;
  const zi = S && Number.isFinite(S.zoneIndex) ? S.zoneIndex : 0;
  return zoneArtThemeFor(id, zi);
}
// ---------- back layers ----------
function zaBack(ctx, theme, p, o) {
  const W = o.width, H = o.height, t = o.time, camX = o.camX;
  ctx.save();
  ctx.fillStyle = zaLinear(ctx, `${theme}:sky:${W}x${H}`, 0, 0, 0, H, [
    [0, zaRgba(p.top, 0.72)], [0.52, zaRgba(p.mid, 0.32)], [1, zaRgba(p.low, 0.06)],
  ]); ctx.fillRect(0, 0, W, H);
  if (theme === 'library') {
    const shift = zaWrap(camX * ZONE_ART.parallax.back, 170);
    for (let i = 0; i < 8; i++) {
      const x = i * 170 - shift - 70;
      if (x < -140 || x > W + 140) continue;
      ctx.fillStyle = zaRgba(p.dim, 0.46); ctx.fillRect(x, 92, 36, H - 92); ctx.fillStyle = zaRgba(p.mid, 0.62); ctx.fillRect(x - 8, 84, 52, 12); ctx.beginPath(); ctx.moveTo(x + 18, 132);
      ctx.quadraticCurveTo(x + 76, 220, x + 18, 304); ctx.quadraticCurveTo(x - 40, 220, x + 18, 132); ctx.closePath(); ctx.fillStyle = zaRgba(p.low, 0.26); ctx.fill(); ctx.strokeStyle = zaRgba(p.accent, 0.2);
      ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + 18, 132); ctx.lineTo(x + 18, 304); ctx.stroke();
    }
    for (const fx of [0.18, 0.8]) {
      const x = W * fx - camX * 0.1;
      if (x < -80 || x > W + 80) continue;
      ctx.strokeStyle = zaRgba(p.accent, 0.25); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 108 + Math.sin(t + fx * 9) * 4); ctx.stroke(); zaGlow(ctx, x, 126, 44, p.hot, 0.4);
      zaCircle(ctx, x, 122, 10, zaRgba(p.accent, 0.7));
    }
  } else if (theme === 'forest') {
    const mx = W * 0.74 - camX * 0.04;
    zaGlow(ctx, mx, 96, 130, p.accent, 0.3); zaCircle(ctx, mx, 96, 38, zaRgba(p.accent, 0.55));
    for (const [depth, base, tall, alpha] of [[0.1, 410, 260, 0.32], [0.2, 446, 310, 0.46]]) {
      const step = 96, shift = zaWrap(camX * depth, step);
      for (let i = 0; i < 12; i++) {
        const x = i * step - shift - 40;
        if (x < -70 || x > W + 70) continue;
        const h = tall * (0.72 + zaHash(i * 3.1 + depth * 50) * 0.4);
        ctx.fillStyle = zaRgba(p.dim, alpha); ctx.fillRect(x - 4, base - h * 0.25, 8, h * 0.25); zaPoly(ctx, [x, base - h, x + 30, base - h * 0.22, x - 30, base - h * 0.22], zaRgba(p.dim, alpha));
      }
    }
    for (let b = 0; b < 2; b++) {
      ctx.fillStyle = zaRgba(p.accent, 0.09); ctx.fillRect(0, 330 + b * 44 + Math.sin(t * 0.5 + b) * 6, W, 26);
    }
  } else if (theme === 'ruins') {
    const hx = W * 0.62 - camX * 0.06, hy = H * 0.26;
    zaGlow(ctx, hx, hy, 150, p.accent, 0.2);
    for (let i = 0; i < 3; i++) {
      ctx.strokeStyle = zaRgba(p.accent, 0.16 + i * 0.04); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(hx, hy, 46 + i * 22 + Math.sin(t * 0.4 + i) * 3, 0, Math.PI * 2); ctx.stroke();
    }
    for (let i = 0; i < 3; i++) {
      const x = W * [0.12, 0.34, 0.88][i] - camX * (0.08 + i * 0.03);
      const y = H * (0.28 + zaHash(i + 4) * 0.16);
      if (x < -120 || x > W + 120) continue;
      ctx.fillStyle = zaRgba(p.dim, 0.42); zaPoly(ctx, [x - 54, y, x + 54, y, x + 18, y + 34, x - 6, y + 62], zaRgba(p.dim, 0.42)); ctx.fillStyle = zaRgba(p.mid, 0.5); ctx.fillRect(x - 26, y - 34, 9, 34);
      ctx.fillRect(x - 2, y - 52, 9, 52); ctx.fillRect(x + 22, y - 28, 9, 28);
    }
    ctx.strokeStyle = zaRgba(p.accent, 0.2); ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const x = W * (0.68 + i * 0.08) - camX * 0.12;
      ctx.beginPath(); ctx.moveTo(x, H * 0.34); ctx.lineTo(x, H * 0.62 + zaHash(i) * 40); ctx.stroke();
    }
  } else if (theme === 'boss') {
    zaGlow(ctx, W * 0.52 - camX * 0.05, H * 0.34, 210, p.hot, 0.14); ctx.strokeStyle = zaRgba(p.hot, 0.26); ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(W * 0.52 - camX * 0.05, H * 0.34, 92, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = zaRgba(p.accent, 0.22); ctx.lineWidth = 2;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + t * 0.08;
      ctx.beginPath(); ctx.moveTo(W * 0.52 - camX * 0.05 + Math.cos(a) * 98, H * 0.34 + Math.sin(a) * 98); ctx.lineTo(W * 0.52 - camX * 0.05 + Math.cos(a) * 114, H * 0.34 + Math.sin(a) * 114); ctx.stroke();
    }
    ctx.strokeStyle = zaRgba(p.mid, 0.5); ctx.lineWidth = 12;
    for (let i = 0; i < 4; i++) {
      const x = W * (0.12 + i * 0.25) - camX * ZONE_ART.parallax.back;
      ctx.beginPath(); ctx.moveTo(x, H); ctx.quadraticCurveTo(x + 26, H * 0.28, x + 92, 56); ctx.stroke();
    }
    for (const fx of [0.06, 0.94]) {
      const x = W * fx - camX * 0.08;
      ctx.fillStyle = zaRgba(p.dim, 0.6); ctx.fillRect(x - 16, H * 0.3, 32, H * 0.55); zaGlow(ctx, x, H * 0.28, 46, p.accent, 0.4);
    }
  } else if (theme === 'courtyard') {
    const ox = W * 0.36 - camX * 0.06, oy = H * 0.3;
    zaGlow(ctx, ox, oy, 170, p.accent, 0.22); zaCircle(ctx, ox, oy, 78, zaRgba(p.dim, 0.42), zaRgba(p.accent, 0.34), 6);
    const shift = zaWrap(camX * 0.1, 120);
    for (let i = 0; i < 10; i++) {
      const x = i * 120 - shift - 50;
      if (x < -100 || x > W + 100) continue;
      const w = 54 + zaHash(i + 2) * 44, h = 110 + zaHash(i * 2.3) * 150;
      ctx.fillStyle = zaRgba(p.dim, 0.4); ctx.fillRect(x, H * 0.48 - h, w, h); ctx.fillStyle = zaRgba(p.accent, 0.3);
      for (let k = 0; k < 3; k++) if (zaHash(i * 7 + k) > 0.45) ctx.fillRect(x + 10 + k * 14, H * 0.48 - h + 16 + k * 28, 8, 10);
    }
    ctx.strokeStyle = zaRgba(p.low, 0.35); ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(0, H * 0.16); ctx.lineTo(W, H * 0.16); ctx.moveTo(W * 0.14, H * 0.16); ctx.lineTo(W * 0.14, H * 0.5); ctx.stroke();
    zaGlow(ctx, W * 0.14 - camX * 0.08, H * 0.5, 38, p.hot, 0.45); zaCircle(ctx, W * 0.14 - camX * 0.08, H * 0.5, 5, zaRgba(p.hot, 0.8));
  } else if (theme === 'bridge') {
    for (let i = 0; i < 10; i++) {
      const x = i * 92 - zaWrap(camX * 0.12, 92) - 40;
      if (x < -60 || x > W + 60) continue;
      const h = 120 + zaHash(i * 4.7) * 90;
      ctx.fillStyle = zaRgba(p.dim, 0.4); zaPoly(ctx, [x, 420 - h, x + 24, 420 - h * 0.35, x - 24, 420 - h * 0.35], zaRgba(p.dim, 0.4));
      zaPoly(ctx, [x, 400 - h * 0.75, x + 18, 400 - h * 0.2, x - 18, 400 - h * 0.2], zaRgba(p.dim, 0.4));
    }
    ctx.save(); ctx.translate(W * 0.6 - camX * 0.08, H * 0.62); ctx.rotate(t * 0.1); ctx.strokeStyle = zaRgba(p.mid, 0.55); ctx.lineWidth = 8; ctx.beginPath();
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2, r = (i % 4 < 2 ? 118 : 94);
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath(); ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, 46, 0, Math.PI * 2); ctx.stroke();
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + t * 0.1;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * 94, Math.sin(a) * 94); ctx.stroke();
    }
    ctx.restore(); ctx.strokeStyle = zaRgba(p.accent, 0.24); ctx.lineWidth = 3;
    for (const fx of [0.08, 0.9]) {
      const x = W * fx - camX * 0.1;
      ctx.beginPath(); ctx.moveTo(x, 46); ctx.quadraticCurveTo(W * 0.5, 230, W - x, 46); ctx.stroke();
    }
  } else if (theme === 'coral') {
    ctx.strokeStyle = zaRgba(p.accent, 0.22); ctx.lineWidth = 12; ctx.beginPath(); ctx.arc(W * 0.5 - camX * 0.05, H * 0.9, W * 0.48, Math.PI, Math.PI * 2); ctx.stroke();
    for (let i = 0; i < 6; i++) {
      const x = W * (0.05 + i * 0.19) - camX * 0.1;
      const y = H * 0.84, h = 80 + zaHash(i + 3) * 120;
      if (x < -60 || x > W + 60) continue;
      ctx.fillStyle = zaRgba(i % 2 ? p.hot : p.low, 0.3); ctx.fillRect(x, y - h, 12, h); ctx.fillRect(x - 22, y - h * 0.72, 30, 9); ctx.fillRect(x + 2, y - h * 0.52, 34, 8);
      zaCircle(ctx, x + 16, y - h * 0.92, 14, zaRgba(p.hot, 0.24));
    }
    const ray = zaLinear(ctx, `coral:ray:${W}x${H}`, 0, 0, 0, H * 0.82, [
      [0, zaRgba(p.accent, 0.2)], [1, zaRgba(p.accent, 0)],
    ]); ctx.fillStyle = ray;
    for (let i = 0; i < 5; i++) {
      const x = W * (0.12 + i * 0.19) - camX * 0.12 + Math.sin(t * 0.35 + i * 2) * 18;
      if (x < -180 || x > W + 180) continue;
      ctx.globalAlpha = 0.7 + 0.25 * Math.sin(t * 0.8 + i); ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 44, 0); ctx.lineTo(x - 110, H * 0.82); ctx.lineTo(x - 190, H * 0.82); ctx.closePath(); ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else if (theme === 'desert') {
    const sx = W * 0.7 - camX * 0.05;
    zaGlow(ctx, sx, H * 0.3, 170, p.accent, 0.3); zaCircle(ctx, sx, H * 0.3, 46, zaRgba(p.accent, 0.65));
    for (let layer = 0; layer < 2; layer++) {
      const base = H * (0.52 + layer * 0.1);
      ctx.fillStyle = zaRgba(layer ? p.mid : p.low, layer ? 0.4 : 0.28); ctx.beginPath(); ctx.moveTo(0, H);
      for (let x = 0; x <= W; x += 24) {
        ctx.lineTo(x, base + Math.sin(x * 0.006 + layer * 2.2) * 42 - camX * (0.04 + layer * 0.06));
      }
      ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
    }
    const ox = W * 0.3 - camX * 0.12;
    ctx.fillStyle = zaRgba(p.dim, 0.5); zaPoly(ctx, [ox - 16, H * 0.66, ox - 8, H * 0.34, ox + 8, H * 0.34, ox + 16, H * 0.66], zaRgba(p.dim, 0.5)); zaGlow(ctx, ox, H * 0.34, 42, p.hot, 0.35);
    ctx.strokeStyle = zaRgba(p.accent, 0.4); ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const bx = W * (0.46 + i * 0.07) - camX * 0.08;
      ctx.beginPath(); ctx.moveTo(bx - 10, H * 0.2); ctx.lineTo(bx, H * 0.2 + 7); ctx.lineTo(bx + 10, H * 0.2); ctx.stroke();
    }
  } else if (theme === 'aurora') {
    for (let i = 0; i < 26; i++) {
      const x = zaHash(i + 1) * W - camX * 0.04;
      const y = zaHash(i + 31) * H * 0.5;
      ctx.fillStyle = zaRgba(p.accent, 0.25 + zaHash(i + 7) * 0.45); ctx.fillRect(x, y, 2, 2);
    }
    const cols = ['#4ade80', '#5ea8e6', '#e879f9'];
    for (let b = 0; b < 3; b++) {
      const top = (x) => H * (0.12 + b * 0.07) + Math.sin(x * 0.008 + t * 0.45 + b * 2) * 22;
      ctx.fillStyle = zaRgba(cols[b], 0.12); ctx.beginPath();
      for (let x = 0; x <= W + 16; x += 16) ctx.lineTo(x, top(x) - 12);
      for (let x = W + 16; x >= 0; x -= 16) ctx.lineTo(x, top(x) + 66);
      ctx.closePath(); ctx.fill();
    }
    for (let i = 0; i < 5; i++) {
      const x = W * (0.06 + i * 0.22) - camX * 0.12;
      if (x < -80 || x > W + 80) continue;
      const h = 110 + zaHash(i + 5) * 120;
      zaPoly(ctx, [x - 20, H * 0.86, x, H * 0.86 - h, x + 20, H * 0.86], zaRgba(p.low, 0.22), zaRgba(p.accent, 0.2), 2);
    }
  } else if (theme === 'foundry') {
    ctx.strokeStyle = zaRgba(p.dim, 0.65); ctx.lineWidth = 14;
    for (let i = 0; i < 4; i++) {
      const x = W * (0.1 + i * 0.26) - camX * ZONE_ART.parallax.back;
      ctx.beginPath(); ctx.moveTo(x, H); ctx.quadraticCurveTo(x + 18, H * 0.3, x + 70, 42); ctx.stroke();
    }
    ctx.fillStyle = zaRgba(p.mid, 0.45); ctx.fillRect(0, H * 0.22, W, 10); ctx.fillStyle = zaRgba(p.accent, 0.25); ctx.fillRect(0, H * 0.22, W, 2); zaGlow(ctx, W * 0.5 - camX * 0.05, H * 0.92, W * 0.4, p.hot, 0.3);
    for (let i = 0; i < 3; i++) {
      const x = W * (0.24 + i * 0.28) - camX * 0.1;
      if (x < -80 || x > W + 80) continue;
      ctx.strokeStyle = zaRgba(p.accent, 0.24); ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H * 0.26 + zaHash(i) * 50); ctx.stroke(); zaGlow(ctx, x, H * 0.32, 34, p.hot, 0.4);
      ctx.fillStyle = zaRgba(p.dim, 0.65); ctx.beginPath(); ctx.arc(x, H * 0.34, 18, 0, Math.PI); ctx.fill();
    }
  }
  // Readability veil over the gameplay band: keeps all five inks, chalk doors,
  // vision cones and hazard telegraphs distinct on every backdrop.
  ctx.fillStyle = zaLinear(ctx, `${theme}:veil:${W}x${H}`, 0, H * 0.36, 0, H * 0.95, [
    [0, zaRgba(p.paper, 0)], [0.42, zaRgba(p.paper, 0.2)], [1, zaRgba(p.paper, 0.05)],
  ]); ctx.fillRect(0, H * 0.36, W, H * 0.64); ctx.restore();
}
// ---------- mid layers ----------
function zaMid(ctx, theme, p, o) {
  const W = o.width, H = o.height, t = o.time, camX = o.camX;
  ctx.save();
  const mid = camX * ZONE_ART.parallax.mid;
  if (theme === 'library') {
    for (const side of [0, 1]) {
      const x = side ? W - 54 : 0;
      ctx.fillStyle = zaRgba(p.dim, 0.36); ctx.fillRect(x, 150, 54, H - 150); ctx.fillStyle = zaRgba(p.accent, 0.22);
      for (let r = 0; r < 6; r++) ctx.fillRect(x + 8, 170 + r * 46, 38, 4);
    }
  } else if (theme === 'forest') {
    for (const side of [0, 1]) {
      const x = side ? W - 66 : 0;
      ctx.fillStyle = zaRgba(p.dim, 0.42); ctx.beginPath(); ctx.moveTo(x, H); ctx.lineTo(x + (side ? 30 : 6), 190); ctx.lineTo(x + 64, H); ctx.closePath(); ctx.fill(); ctx.strokeStyle = zaRgba(p.low, 0.24); ctx.lineWidth = 3;
      for (let i = 0; i < 3; i++) {
        const bx = x + 22 + i * 12, sw = Math.sin(t + i + side) * 7;
        ctx.beginPath(); ctx.moveTo(bx, 210 + i * 30); ctx.quadraticCurveTo(bx + sw, 260, bx + sw * 1.4, 300); ctx.stroke();
      }
    }
  } else if (theme === 'ruins') {
    for (let i = 0; i < 2; i++) {
      const x = W * (i ? 0.9 : 0.1) - mid * 0.2;
      if (x < -70 || x > W + 70) continue;
      ctx.fillStyle = zaRgba(p.mid, 0.42); ctx.fillRect(x - 15, 210, 30, H - 210); ctx.fillStyle = zaRgba(p.low, 0.34); ctx.fillRect(x - 22, 198, 44, 12);
    }
  } else if (theme === 'boss') {
    for (const fx of [0.17, 0.83]) {
      const x = W * fx - mid * 0.12;
      ctx.fillStyle = zaRgba(p.dim, 0.5); ctx.fillRect(x - 18, 180, 36, H - 180); zaGlow(ctx, x, 170, 40, p.accent, 0.32); zaCircle(ctx, x, 170, 8, zaRgba(p.accent, 0.55));
    }
  } else if (theme === 'courtyard') {
    const x = W * 0.76 - mid * 0.12;
    ctx.fillStyle = zaRgba(p.dim, 0.44); ctx.fillRect(x - 26, 250, 52, H - 250);
    for (let i = 0; i < 4; i++) {
      const a = -0.5 - i * 0.32, len = 120 - i * 12;
      ctx.save(); ctx.translate(x, 256); ctx.rotate(a); ctx.fillRect(0, -7, len, 14); ctx.restore();
    }
  } else if (theme === 'bridge') {
    for (const fx of [0.06, 0.94]) {
      const x = W * fx - mid * 0.1;
      ctx.fillStyle = zaRgba(p.dim, 0.48); ctx.fillRect(x - 8, 120, 16, H - 120); ctx.strokeStyle = zaRgba(p.accent, 0.2); ctx.lineWidth = 3; ctx.beginPath();
      ctx.moveTo(x, 150); ctx.quadraticCurveTo(W * 0.5 - mid * 0.2, 330, W - x, 150); ctx.stroke();
    }
  } else if (theme === 'coral') {
    for (const side of [0, 1]) {
      const x = (side ? W - 90 : 20) - mid * 0.05;
      ctx.strokeStyle = zaRgba(p.low, 0.3); ctx.lineWidth = 6;
      for (let k = 0; k < 4; k++) {
        const sw = Math.sin(t * 1.1 + k + side) * 14;
        ctx.beginPath(); ctx.moveTo(x + k * 14, H); ctx.quadraticCurveTo(x + k * 14 + sw, H - 100, x + k * 14 + sw * 1.6, 300 - k * 20); ctx.stroke();
      }
    }
    for (let i = 0; i < 4; i++) {
      const x = zaWrap(zaHash(i + 14) * W + t * 26 - mid * 0.4, W + 80) - 40;
      const y = 250 + zaHash(i + 23) * 120;
      ctx.fillStyle = zaRgba(p.accent, 0.22); ctx.beginPath(); ctx.ellipse(x, y, 18, 7, 0.12, 0, Math.PI * 2); ctx.fill(); zaPoly(ctx, [x + 14, y, x + 28, y - 9, x + 28, y + 9], zaRgba(p.accent, 0.22));
    }
  } else if (theme === 'desert') {
    ctx.fillStyle = zaRgba(p.dim, 0.4); ctx.fillRect(W * 0.84 - mid * 0.14, 250, 16, H - 250); ctx.strokeStyle = zaRgba(p.hot, 0.3); ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(W * 0.84 - mid * 0.14 + 8, 252);
    ctx.quadraticCurveTo(W * 0.84 - mid * 0.14 - 28 + Math.sin(t * 2) * 8, 280, W * 0.84 - mid * 0.14 - 40, 310); ctx.stroke();
  } else if (theme === 'aurora') {
    for (let i = 0; i < 2; i++) {
      const x = W * (i ? 0.88 : 0.1) - mid * 0.15;
      zaPoly(ctx, [x - 26, H, x - 8, 250, x + 8, 250, x + 26, H], zaRgba(p.low, 0.26), zaRgba(p.accent, 0.22), 2);
    }
  } else if (theme === 'foundry') {
    ctx.strokeStyle = zaRgba(p.low, 0.34); ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(0, H * 0.3); ctx.lineTo(W, H * 0.3); ctx.moveTo(W * 0.88, H * 0.3); ctx.lineTo(W * 0.88, H); ctx.stroke();
    for (let i = 0; i < 2; i++) {
      const x = W * (i ? 0.92 : 0.07) - mid * 0.08;
      zaGlow(ctx, x, H - 46, 70, p.hot, 0.35);
    }
  }
  // Ambient depth particles (capped, deterministic, screen-wrapped).
  const n = Math.min(14, ZONE_ART.maxParticles);
  for (let i = 0; i < n; i++) {
    const d = 0.4 + zaHash(i + 3) * 1.0;
    const x = zaWrap(zaHash(i + 40) * W + t * p.vx * d - camX * d * 0.5, W);
    const y = zaWrap(zaHash(i + 80) * H + t * p.vy * d, H);
    if (x < -12 || x > W + 12 || y < -12 || y > H + 12) continue;
    ctx.globalAlpha = 0.22 + 0.32 * Math.abs(Math.sin(t * 1.4 + i)); ctx.fillStyle = p.motes; ctx.beginPath(); ctx.arc(x, y, d * 1.5, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 0.07;
    ctx.beginPath(); ctx.arc(x, y, d * 5.2, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1; ctx.restore();
}
// ---------- front layers ----------
function zaFrontCoral(ctx, p, o) {
  const W = o.width, H = o.height, t = o.time, camX = o.camX;
  const pools = Array.isArray(o.pools) ? o.pools : [];
  // Subtle full-view aqua wash for the coral zone.
  ctx.fillStyle = zaRgba(p.accent, 0.06); ctx.fillRect(camX, 0, W, H);
  let visible = 0;
  for (const pool of pools) {
    const x1 = Number(pool.x1) || 0, x2 = Number(pool.x2) || 0;
    const a = Math.max(x1, camX - 20), b = Math.min(x2, camX + W + 20);
    if (b <= a) continue;
    visible += 1;
    const top = Number.isFinite(pool.top) ? pool.top : H * 0.74;
    const depth = Number.isFinite(pool.depth) ? pool.depth : 150;
    ctx.fillStyle = zaLinear(ctx, `coral:pool:${top}:${depth}`, 0, top, 0, top + depth, [
      [0, zaRgba('#7ff3ff', 0.22)], [1, zaRgba('#063f50', 0.34)],
    ]); ctx.fillRect(a, top, b - a, depth); ctx.strokeStyle = zaRgba('#d5fbff', 0.5); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(a, top); ctx.lineTo(b, top); ctx.stroke();
    // Caustic shafts inside the submerged area.
    ctx.strokeStyle = zaRgba('#b9fbff', 0.16); ctx.lineWidth = 5;
    for (let k = 0; k < 4; k++) {
      const cy = top + 14 + k * Math.max(18, depth / 5);
      if (cy > H + 20) break;
      ctx.beginPath();
      for (let x = a; x <= b; x += 26) {
        const yy = cy + Math.sin(x * 0.025 + t * 1.2 + k) * 7;
        if (x === a) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
    // Rising bubbles, capped and clipped to the pool span.
    const bubbles = Math.min(ZONE_ART.coralBubbles, 12);
    for (let i = 0; i < bubbles; i++) {
      if (zaHash(i + visible * 17) < 0.35) continue;
      const bx = a + zaHash(i + 51 + visible) * (b - a);
      const rise = zaWrap(zaHash(i + 77) * depth + t * (16 + (i % 4) * 6), depth);
      const by = top + depth - rise;
      const r = 1.6 + zaHash(i + 9) * 2.4;
      ctx.strokeStyle = zaRgba('#d8fcff', 0.55); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(bx, by, r, 0, Math.PI * 2); ctx.stroke(); ctx.fillStyle = zaRgba('#d8fcff', 0.18); ctx.fill();
    }
  }
  if (!visible) {
    // Direct calls without pools still show a readable underwater front pass.
    for (let i = 0; i < ZONE_ART.coralBubbles; i++) {
      const bx = camX + zaHash(i + 5) * W;
      const by = zaWrap(zaHash(i + 19) * H - t * (18 + (i % 5) * 5), H);
      zaCircle(ctx, bx, by, 1.4 + zaHash(i + 7) * 2.2, null, zaRgba('#d8fcff', 0.45), 1.2);
    }
  }
}
function zaFront(ctx, theme, p, o) {
  const W = o.width, H = o.height, t = o.time, camX = o.camX;
  ctx.save();
  if (theme === 'coral') zaFrontCoral(ctx, p, o);
  else {
    // Foreground particles (8 max) for every non-coral theme.
    for (let i = 0; i < 8; i++) {
      const d = 0.5 + zaHash(i + 61) * 0.9;
      const x = camX + zaWrap(zaHash(i + 91) * W + t * p.vx * d * 0.8, W);
      const y = zaWrap(zaHash(i + 111) * H + t * p.vy * d, H);
      if (y < -12 || y > H + 12) continue;
      ctx.globalAlpha = 0.2 + 0.35 * Math.abs(Math.sin(t * 1.2 + i)); ctx.fillStyle = p.motes; ctx.beginPath(); ctx.arc(x, y, 1.4 + d * 1.4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  // Small low alpha corner silhouettes keep the centre readable.
  ctx.globalAlpha = 0.5;
  for (const side of [0, 1]) {
    const dir = side ? -1 : 1;
    const x = camX + (side ? W : 0);
    if (p.front === 'plants') {
      ctx.fillStyle = zaRgba(theme === 'coral' ? p.low : p.dim, 0.5);
      for (let i = 0; i < 5; i++) {
        const len = 54 + i * 16, sw = Math.sin(t * 1.2 + i + side) * 9;
        ctx.beginPath(); ctx.moveTo(x, H); ctx.quadraticCurveTo(x + dir * (12 + i * 5), H - len * 0.6, x + dir * (20 + i * 6) + sw, H - len); ctx.quadraticCurveTo(x + dir * (10 + i * 4), H - len * 0.5, x + dir * 8, H);
        ctx.closePath(); ctx.fill();
      }
    } else if (p.front === 'rocks') {
      zaPoly(ctx, [
        x, H, x + dir * 28, H - 84, x + dir * 74, H - 58, x + dir * 112, H - 24, x + dir * 150, H,
      ], zaRgba(p.dim, 0.55));
    } else if (p.front === 'gears') {
      ctx.save(); ctx.translate(x + dir * 44, H - 64); ctx.rotate(t * (side ? 0.35 : -0.35)); ctx.strokeStyle = zaRgba(p.mid, 0.6); ctx.lineWidth = 6; ctx.beginPath();
      for (let i = 0; i < 36; i++) {
        const a = (i / 36) * Math.PI * 2, r = i % 4 < 2 ? 54 : 42;
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath(); ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, 18, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    } else if (p.front === 'chains') {
      ctx.strokeStyle = zaRgba(p.dim, 0.55); ctx.lineWidth = 3.5;
      const sw = Math.sin(t * 0.9 + side) * 0.08;
      for (let k = 0; k < 2; k++) {
        ctx.save(); ctx.translate(x + dir * (34 + k * 28), 0); ctx.rotate(sw * (side ? -1 : 1));
        for (let y = 0; y < 90 + k * 40; y += 14) {
          ctx.beginPath(); ctx.ellipse(0, y, (y % 28 < 14 ? 5 : 2), 8, 0, 0, Math.PI * 2); ctx.stroke();
        }
        ctx.restore();
      }
    } else {
      // pages: a few sheet silhouettes drifting near the upper corners.
      const px = camX + (side ? W - 70 : 40) + Math.sin(t * 0.8 + side) * 12;
      const py = 100 + side * 58 + Math.cos(t * 0.7 + side) * 10;
      ctx.save(); ctx.translate(px, py); ctx.rotate(Math.sin(t + side) * 0.4); ctx.fillStyle = zaRgba(p.accent, 0.32); ctx.fillRect(-12, -8, 24, 16); ctx.restore();
    }
  }
  ctx.globalAlpha = 1; ctx.restore();
}
// ---------- public drawing API ----------
function drawZoneArtTheme(ctx, part, theme, info) {
  if (!ctx || !ZONE_ART.themes.includes(theme) || !ZONE_ART.parts.includes(part)) return false;
  const p = ZA_PAL[theme];
  const o = info || {};
  const o2 = {
    width: Number.isFinite(o.width) ? o.width : 960, height: Number.isFinite(o.height) ? o.height : 540, time: Number.isFinite(o.time) ? o.time : 0, camX: Number.isFinite(o.camX) ? o.camX : 0,
    pools: Array.isArray(o.pools) ? o.pools : (typeof WATER !== 'undefined' && Array.isArray(WATER) ? WATER : []),
  };
  if (part === 'back') zaBack(ctx, theme, p, o2);
  else if (part === 'mid') zaMid(ctx, theme, p, o2);
  else zaFront(ctx, theme, p, o2);
  return true;
}
function zoneArtInfoFromState(S) {
  const vw = typeof VIEW !== 'undefined' && VIEW ? VIEW.width : 960;
  const vh = typeof VIEW !== 'undefined' && VIEW ? VIEW.height : 540;
  return {
    width: vw, height: vh, time: S && Number.isFinite(S.time) ? S.time : 0, camX: S && Number.isFinite(S.camX) ? S.camX : 0, zoneIndex: S && Number.isFinite(S.zoneIndex) ? S.zoneIndex : 0,
    pools: typeof WATER !== 'undefined' && Array.isArray(WATER) ? WATER : [],
  };
}
// Called from art-kit for each render pass. Returns false outside the demo
// campaign or when the chapter has no theme plan, so legacy levels are intact.
function drawZoneArtLayers(ctx, part, S) {
  if (!ctx || !ZONE_ART.parts.includes(part)) return false;
  if (typeof CAMPAIGN === 'undefined' || !CAMPAIGN || CAMPAIGN.specMode !== 'demo') return false;
  if (typeof LEVEL === 'undefined' || !LEVEL) return false;
  const id = typeof LEVEL_ID !== 'undefined' ? LEVEL_ID : LEVEL.id;
  const zi = S && Number.isFinite(S.zoneIndex) ? S.zoneIndex : 0;
  const theme = zoneArtThemeFor(id, zi);
  if (!theme) return false;
  drawZoneArtTheme(ctx, part, theme, zoneArtInfoFromState(S));
  return true;
}