'use strict';

// Drawing bot for task 22 part 2. It draws distorted versions of the real
// dictionary templates (same distortions as tests/robustness.test.js: 4px
// cutting, +-20% scale, +-12 degree shear, 3px jitter, corner smoothing) and
// feeds them through the live classifier, pending flow and confirmPending.
// It never calls a cast effect directly.

function lcg(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function cutEvery(points, step) {
  if (points.length < 2) return points.slice();
  const out = [points[0]];
  let need = step;
  for (let i = 1; i < points.length; i++) {
    let a = points[i - 1], b = points[i];
    let d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    while (d >= need) {
      const t = need / d;
      a = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      out.push(a);
      d -= need;
      need = step;
    }
    need -= d;
  }
  return out;
}

function smoothCorners(points, radius) {
  if (points.length < 3) return points;
  const out = [];
  for (let i = 0; i < points.length; i++) {
    const a = Math.max(0, i - radius), b = Math.min(points.length - 1, i + radius);
    let sx = 0, sy = 0;
    for (let j = a; j <= b; j++) { sx += points[j][0]; sy += points[j][1]; }
    out.push([sx / (b - a + 1), sy / (b - a + 1)]);
  }
  return out;
}

function wobble(points, rand, amp) {
  const phases = [rand() * 6.28, rand() * 6.28, rand() * 6.28, rand() * 6.28];
  const freqs = [0.015 + rand() * 0.01, 0.032 + rand() * 0.02];
  const out = [];
  let s = 0;
  for (let i = 0; i < points.length; i++) {
    if (i > 0) s += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
    const dx = Math.sin(s * freqs[0] + phases[0]) + 0.5 * Math.sin(s * freqs[1] + phases[1]);
    const dy = Math.sin(s * freqs[0] + phases[2]) + 0.5 * Math.sin(s * freqs[1] + phases[3]);
    out.push([points[i][0] + dx * amp / 1.5, points[i][1] + dy * amp / 1.5]);
  }
  return out;
}

function distort(spec, template, rand, opts = {}) {
  const size = opts.size || 180;
  const sx = 1 + (rand() * 2 - 1) * 0.2;
  const sy = 1 + (rand() * 2 - 1) * 0.2;
  const shear = (rand() * 2 - 1) * (12 * Math.PI / 180);
  const k = size / 100;
  const all = [].concat(...template);
  const xs = all.map((p) => p[0]), ys = all.map((p) => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  const cx = opts.cx, cy = opts.cy;
  const midX = (minX + maxX) / 2, midY = (minY + maxY) / 2;
  const out = [];
  for (const stroke of template) {
    const placed = stroke.map(([x, y]) => {
      let px = (x - midX) * k * sx;
      let py = (y - midY) * k * sy;
      px += Math.tan(shear) * py;
      return [cx + px, cy + py];
    });
    let pts = cutEvery(placed, 4);
    pts = wobble(pts, rand, 3);
    pts = smoothCorners(pts, 4);
    out.push(pts.map(([x, y]) => ({ x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 })));
  }
  return out;
}

function specOf(G, id) {
  return JSON.parse(G.run(`JSON.stringify((() => {
    const e = DICTIONARY.find((d) => d.id === ${JSON.stringify(id)});
    return { id: e.id, ink: e.ink, context: e.context, templates: e.templates };
  })())`));
}

function contextOf(G) {
  return JSON.parse(G.run(`JSON.stringify({
    hero: { x: S.hero.x - S.camX, y: S.hero.y - 46 },
    drawable: (S.doors || []).some((d) => !d.open && d.drawable === true),
    camX: S.camX,
  })`));
}

function precheck(G, strokes, inks, expected, mode) {
  return Boolean(G.run(`(() => {
    const strokes = ${JSON.stringify(strokes)};
    const inks = ${JSON.stringify(inks)};
    const pts = [].concat(...strokes);
    const ctx = buildStrokeContext(pts);
    const mode = ${JSON.stringify(mode)};
    const expected = ${JSON.stringify(expected)};
    if (mode === 'dict') {
      const r = dictionaryRecognize(strokes, ctx, inks[0], { limit: 24 });
      return Boolean(r.accepted && r.element === expected);
    }
    if (mode === 'bow') {
      const p = classifyStroke(strokes[0], ctx, inks[0]);
      if (!p || p.kind !== 'bow') return false;
      const arc = { x: p.x, y: p.y, points: strokes[0], length: p.length, perimeter: p.perimeter, ink: inks[0] };
      return gestureIsBowString(strokes[1], arc);
    }
    if (mode === 'bowcombo') {
      const a = classifyStroke(strokes[0], ctx, 'tool');
      const f = classifyStroke(strokes[1], ctx, 'magic');
      return Boolean(a && a.kind === 'bow' && f && f.kind === 'fire');
    }
    const p = classifyStroke(pts, ctx, inks[0]);
    return Boolean(p && p.kind === expected);
  })()`));
}

// Draw one element. opts: { cx, cy, size, template, seed, settle, comboWith, mode }
// mode defaults by element: new dictionary ids use dictionaryRecognize, bow uses
// the live bow arc + string flow, and legacy single strokes use classifyStroke.
function botDraw(G, id, opts = {}) {
  const spec = specOf(G, id);
  const ctx = contextOf(G);
  const defaultTpl = id === 'bow' ? 1 : 0;
  const tpl = opts.shape || (id === 'fire' ? spiralShape() : spec.templates[opts.template !== undefined ? opts.template : defaultTpl]);
  const heroContext = spec.context === 'hero' || spec.context === 'heroInside';
  const center = {
    cx: opts.cx !== undefined ? opts.cx : (heroContext ? ctx.hero.x : 480),
    cy: opts.cy !== undefined ? opts.cy : (heroContext ? ctx.hero.y : 300),
  };
  const mode = opts.mode || (opts.shape ? 'single'
    : (['sword', 'glider', 'wind', 'shadow', 'door', 'direction', 'stealth'].includes(id) ? 'dict'
      : (id === 'bow' ? (opts.comboWith ? 'bowcombo' : 'bow') : 'single')));
  const expected = opts.expect || (id === 'surface' ? 'bridge' : id);
  const baseInk = opts.ink || spec.ink;
  G.run('__stage.setInk(100);');
  let strokes = null;
  let inks = null;
  for (let trySeed = (opts.seed || 1); trySeed < (opts.seed || 1) + 80; trySeed++) {
    const rand = lcg(trySeed * 2654435761 + 12345);
    const dist = distort(spec, tpl, rand, { ...center, size: opts.size });
    if (mode === 'bowcombo') {
      const fireSpec = specOf(G, 'fire');
      const fire = distort(fireSpec, opts.fireShape || spiralShape(), rand, { ...center, size: opts.size });
      const cand = [dist[0], fire[0]];
      if (precheck(G, cand, ['tool', 'magic'], 'bow', 'bowcombo')) { strokes = cand; inks = ['tool', 'magic']; break; }
      continue;
    }
    const cand = dist;
    const candInks = cand.map((_, si) => (mode === 'bowcombo' && si === 1 ? 'magic' : baseInk));
    if (precheck(G, cand, candInks, expected, mode)) { strokes = cand; inks = candInks; break; }
  }
  if (!strokes) return { ok: false, reason: 'no distorted sample classified', id };

  for (let i = 0; i < strokes.length; i++) {
    G.run(`(() => { selectInk(${JSON.stringify(inks[i])}); S.stroke = { points: ${JSON.stringify(strokes[i])} }; endStroke(); })()`);
  }
  let state = JSON.parse(G.run(`JSON.stringify({
    pending: S.pending ? { kind: S.pending.kind, rejected: Boolean(S.pending.power && (S.pending.power.rejected === true || S.pending.power.accepted === false)), element: S.pending.power && S.pending.power.element } : null,
    pendingBow: Boolean(S.pendingBow),
    casts: S.casts.map((c) => c.kind),
    toast: S.toast ? S.toast.text : null,
  })`));
  if (mode === 'bow' || mode === 'bowcombo') {
    const want = mode === 'bowcombo' ? 'bowBurn' : 'bow';
    const ok = state.casts.includes(want) && !state.pending && !state.pendingBow;
    if (opts.settle !== false) G.step(opts.settle || 14, 1 / 60);
    return { ok, id, mode, casts: state.casts, toast: state.toast };
  }
  if (!state.pending) return { ok: false, id, mode, reason: 'no pending drawing', state };
  const pendingKind = state.pending.kind;
  if (state.pending.rejected || pendingKind !== expected) {
    G.run('cancelPending()');
    return { ok: false, id, mode, reason: `pending ${pendingKind} rejected=${state.pending.rejected}`, toast: state.toast };
  }
  const confirmed = Boolean(G.run('confirmPending()'));
  const after = JSON.parse(G.run(`JSON.stringify({ casts: S.casts.map((c) => c.kind), toast: S.toast ? S.toast.text : null })`));
  const ok = confirmed && after.casts.includes(expected);
  if (opts.settle !== false) G.step(opts.settle || 14, 1 / 60);
  return { ok, id, mode, casts: after.casts, toast: after.toast };
}

// A simple open spiral for the fire gesture (more than 540 degrees of turn).
function spiralShape() {
  const pts = [[0, 50]];
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    const a = t * Math.PI * 4.5;
    const r = 45 * (1 - 0.6 * t);
    pts.push([50 + Math.cos(a) * r, 50 + Math.sin(a) * r]);
  }
  return [pts];
}

// An open zigzag for the shock gesture.
function zigzagShape() {
  const pts = [];
  for (let i = 0; i < 12; i++) pts.push([i % 2 ? 80 : 20, i * 9.1]);
  return [pts];
}

module.exports = { botDraw, distort, lcg, spiralShape, zigzagShape };
