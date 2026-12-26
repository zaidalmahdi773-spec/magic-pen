// fx.js - view-only combat effects. Never reads or writes simulation state.
'use strict';

// Visual-only tuning. Kept out of CONFIG so configHash and golden data stay unchanged.
const FX_CONFIG = Object.freeze({
  hitStop: Object.freeze({ light: 0.05, heavy: 0.09, kill: 0.25 }),
  trauma: Object.freeze({ light: 0.35, heavy: 0.6, kill: 1 }),
  drops: Object.freeze({ light: 10, heavy: 22, kill: 60 }),
  maxShake: 10,
  shakeDecay: 2.2,
  gravity: 900,
  burstLife: 0.16,
  stainLife: 5,
  maxDrops: 300,
  maxStains: 80,
  ink: '#14110f'
});

// Small seeded generator (mulberry32) so visuals are reproducible.
function createFxRandom(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Variable-width ink stroke: thin at both ends, thick in the middle.
function drawBrushStroke(ctx, points, width, color) {
  if (points.length < 2) return;
  const last = points.length - 1;
  const left = [];
  const right = [];
  for (let i = 0; i <= last; i++) {
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(last, i + 1)];
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const nx = -(b.y - a.y) / len;
    const ny = (b.x - a.x) / len;
    const half = (width / 2) * (0.2 + 0.8 * Math.sin((Math.PI * i) / last));
    left.push({ x: points[i].x + nx * half, y: points[i].y + ny * half });
    right.push({ x: points[i].x - nx * half, y: points[i].y - ny * half });
  }
  const outline = left.concat(right.reverse());
  ctx.beginPath();
  ctx.moveTo(outline[0].x, outline[0].y);
  for (let i = 1; i < outline.length; i++) ctx.lineTo(outline[i].x, outline[i].y);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

function createFx(seed, options) {
  const groundY = options.groundY;
  const random = createFxRandom(seed);
  let drops = [];
  let stains = [];
  let bursts = [];
  let stop = 0;
  let trauma = 0;

  // dir: +1 if the blow travels right, -1 if left. kind: 'light' | 'heavy' | 'kill'.
  function impact(x, y, dir, kind) {
    const k = kind || 'light';
    stop = Math.max(stop, FX_CONFIG.hitStop[k]);
    trauma = Math.min(1, trauma + FX_CONFIG.trauma[k]);

    for (let i = 0; i < FX_CONFIG.drops[k]; i++) {
      drops.push({
        x: x,
        y: y,
        vx: dir * (60 + random() * 320) + (random() - 0.5) * 120,
        vy: -60 - random() * 260,
        r: 1 + random() * (k === 'light' ? 2 : 3.5)
      });
    }
    drops = drops.slice(-FX_CONFIG.maxDrops);

    const rays = [];
    const count = k === 'light' ? 5 : 9;
    for (let i = 0; i < count; i++) {
      rays.push({
        angle: (i / count) * Math.PI * 2 + random() * 0.6,
        length: (k === 'light' ? 22 : 44) * (0.6 + random() * 0.8)
      });
    }
    bursts.push({ x: x, y: y, rays: rays, life: FX_CONFIG.burstLife });
  }

  // Returns the dt the simulation should advance by (0 during hit stop).
  function consumeHitStop(dt) {
    if (stop <= 0) return dt;
    stop = Math.max(0, stop - dt);
    return 0;
  }

  function update(dt) {
    trauma = Math.max(0, trauma - FX_CONFIG.shakeDecay * dt);

    const flying = [];
    for (const d of drops) {
      d.vy += FX_CONFIG.gravity * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      if (d.y >= groundY) {
        stains.push({ x: d.x, r: d.r * (1.2 + random()), life: FX_CONFIG.stainLife });
      } else {
        flying.push(d);
      }
    }
    drops = flying;

    for (const s of stains) s.life -= dt;
    stains = stains.filter((s) => s.life > 0).slice(-FX_CONFIG.maxStains);
    for (const b of bursts) b.life -= dt;
    bursts = bursts.filter((b) => b.life > 0);
  }

  function shakeOffset() {
    const amount = FX_CONFIG.maxShake * trauma * trauma;
    if (amount === 0) return { x: 0, y: 0 };
    return {
      x: amount * (random() * 2 - 1),
      y: amount * (random() * 2 - 1) * 0.6
    };
  }

  function draw(ctx) {
    ctx.save();
    ctx.fillStyle = FX_CONFIG.ink;
    ctx.strokeStyle = FX_CONFIG.ink;
    ctx.lineCap = 'round';

    for (const s of stains) {
      ctx.globalAlpha = Math.min(1, s.life / 2) * 0.55;
      ctx.beginPath();
      ctx.ellipse(s.x, groundY + 1, s.r * 1.8, s.r * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalAlpha = 1;
    for (const d of drops) {
      ctx.lineWidth = d.r * 2;
      ctx.beginPath();
      ctx.moveTo(d.x - d.vx * 0.02, d.y - d.vy * 0.02);
      ctx.lineTo(d.x, d.y);
      ctx.stroke();
    }

    for (const b of bursts) {
      const age = 1 - b.life / FX_CONFIG.burstLife;
      ctx.globalAlpha = 1 - age;
      for (const ray of b.rays) {
        const points = [];
        for (let i = 0; i <= 4; i++) {
          const dist = ray.length * (0.25 + age + (i / 4) * 0.75);
          points.push({
            x: b.x + Math.cos(ray.angle) * dist,
            y: b.y + Math.sin(ray.angle) * dist
          });
        }
        drawBrushStroke(ctx, points, 7, FX_CONFIG.ink);
      }
    }
    ctx.restore();
  }

  function reset() {
    drops = [];
    stains = [];
    bursts = [];
    stop = 0;
    trauma = 0;
  }

  function counts() {
    return { drops: drops.length, stains: stains.length, bursts: bursts.length };
  }

  return { impact, consumeHitStop, update, shakeOffset, draw, reset, counts };
}
