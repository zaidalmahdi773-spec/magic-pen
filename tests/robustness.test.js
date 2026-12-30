'use strict';

// Task 22 part 0: recognition robustness gate.
// For every dictionary element, 200 drawings of its templates at 180px with
// a fixed seed, cut every 4px, non-uniform scale +-20%, shear +-12 degrees,
// continuous 3px jitter and corner smoothing (average of +-4 points).
// Self elements are drawn on the hero. The gate:
//   - correct acceptance >= 92% per element (the four directions separately)
//   - a drawing accepted as another element of the same ink: 0
//   - random scribbles and drawings missing a part: accepted <= 2%.
const { loadStage } = require('./helpers/stage-harness.js');
const { makeAsserter } = require('./helpers/assert.js');

const asserter = makeAsserter('robustness');
const check = (condition, message) => asserter.ok(condition, message);

function lcg(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const G = loadStage({ seed: 1, dir: 'stage-v2' });
G.run('S.enemies = []; S.projectiles.length = 0; S.camX = 0; S.hero.x = 84; S.hero.y = 462; S.hero.vx = 0;');

const SPEC = JSON.parse(G.run(`JSON.stringify(DICTIONARY.map((e) => ({
  id: e.id, ink: e.ink, label: e.label, effect: e.effect,
  min: e.strokes.min, max: e.strokes.max, context: e.context,
  templates: e.templates,
})))`));
const BY_ID = Object.fromEntries(SPEC.map((e) => [e.id, e]));
const INKS_OF = {};
for (const el of SPEC) (INKS_OF[el.ink] = INKS_OF[el.ink] || []).push(el.id);

const HERO = { x: 84, y: 416 };
const SIZE = 180;

function ctxFor(el, extra = {}) {
  return {
    hero: { x: HERO.x, y: HERO.y }, heroHp: 40, heroMaxHp: 92, camX: 0,
    enemies: [{ x: 760, y: 462, height: 76, state: 'idle', gone: false }],
    projectiles: [], ropes: [], drawable: true, ...extra,
  };
}

// A path resampled at a fixed 4px step.
function cutEvery(points, step) {
  if (points.length < 2) return points.slice();
  const out = [points[0]];
  let need = step;
  for (let i = 1; i < points.length; i++) {
    let a = points[i - 1];
    const b = points[i];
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

// Corner smoothing: average of the points within +-4 indices.
function smoothCorners(points, radius) {
  if (points.length < 3) return points;
  const out = [];
  for (let i = 0; i < points.length; i++) {
    const a = Math.max(0, i - radius);
    const b = Math.min(points.length - 1, i + radius);
    let sx = 0, sy = 0;
    for (let j = a; j <= b; j++) { sx += points[j][0]; sy += points[j][1]; }
    out.push([sx / (b - a + 1), sy / (b - a + 1)]);
  }
  return out;
}

// Continuous jitter along the path: 3px of smooth wobble.
function wobble(points, rand, amp) {
  const m = points.length;
  const phases = [rand() * 6.28, rand() * 6.28, rand() * 6.28, rand() * 6.28];
  const freqs = [0.015 + rand() * 0.01, 0.032 + rand() * 0.02];
  const out = [];
  let s = 0;
  for (let i = 0; i < m; i++) {
    if (i > 0) s += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
    const dx = Math.sin(s * freqs[0] + phases[0]) + 0.5 * Math.sin(s * freqs[1] + phases[1]);
    const dy = Math.sin(s * freqs[0] + phases[2]) + 0.5 * Math.sin(s * freqs[1] + phases[3]);
    out.push([points[i][0] + dx * amp / 1.5, points[i][1] + dy * amp / 1.5]);
  }
  return out;
}

// One distorted drawing of a template at 180px.
function distort(el, template, rand) {
  const sx = 1 + (rand() * 2 - 1) * 0.2;
  const sy = 1 + (rand() * 2 - 1) * 0.2;
  const shear = (rand() * 2 - 1) * (12 * Math.PI / 180);
  const k = SIZE / 100;
  const all = [].concat(...template);
  const xs = all.map((p) => p[0]), ys = all.map((p) => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  let cx, cy;
  if (el.context === 'hero' || el.context === 'heroInside') { cx = HERO.x; cy = HERO.y; }
  else if (el.context === 'target') { cx = HERO.x + 80; cy = HERO.y; }
  else { cx = 140 + rand() * 170; cy = 200 + rand() * 160; }
  const midX = (minX + maxX) / 2, midY = (minY + maxY) / 2;
  const placed = template.map((stroke) => stroke.map(([x, y]) => {
    let px = (x - midX) * k * sx;
    let py = (y - midY) * k * sy;
    px += Math.tan(shear) * py;
    return [cx + px - (minX + maxX > 0 ? 0 : 0), cy + py];
  }));
  // For self-target drawings start the line on the hero.
  if (el.context === 'target') {
    const first = placed[0][0];
    const dx = HERO.x - first[0], dy = HERO.y - first[1];
    for (const stroke of placed) for (const pt of stroke) { pt[0] += dx; pt[1] += dy; }
  }
  const amp = 3;
  const out = [];
  for (const stroke of placed) {
    let pts = cutEvery(stroke, 4);
    pts = wobble(pts, rand, amp);
    pts = smoothCorners(pts, 4);
    out.push(pts.map(([x, y]) => [Math.round(x * 100) / 100, Math.round(y * 100) / 100]));
  }
  return out;
}

function correctSamples(el, seed) {
  const rand = lcg(seed);
  const out = [];
  for (let i = 0; i < 200; i++) {
    const tpl = el.templates[i % el.templates.length];
    out.push({ strokes: distort(el, tpl, rand), ctx: ctxFor(el), template: i % el.templates.length });
  }
  return out;
}

function scribble(rand, center) {
  const n = 9 + Math.floor(rand() * 4);
  let cx = center ? HERO.x - 60 + rand() * 30 : 160 + rand() * 420;
  let cy = center ? HERO.y - 70 + rand() * 30 : 200 + rand() * 180;
  const pts = [[cx, cy]];
  let ang = rand() * Math.PI * 2;
  for (let i = 1; i < n; i++) {
    ang += (rand() * 2 - 1) * Math.PI * 0.8;
    cx += Math.cos(ang) * (40 + rand() * 35);
    cy += Math.sin(ang) * (40 + rand() * 35);
    pts.push([cx, cy]);
  }
  return [pts];
}

// Every drawing that misses a required part, under the same distortions.
function incompleteTemplates(el) {
  const minTpl = el.templates.find((t) => t.length === el.min) || el.templates[0];
  const out = [];
  if (minTpl.length > 1) {
    for (let i = 0; i < minTpl.length; i++) out.push(minTpl.filter((_, j) => j !== i));
    const cut = minTpl.map((s, i) => {
      if (i !== 0) return s;
      const a = s[0], b = s[s.length - 1];
      return [a, [a[0] + (b[0] - a[0]) * 0.3, a[1] + (b[1] - a[1]) * 0.3]];
    });
    out.push(cut);
    return out;
  }
  const tpl = minTpl[0];
  if (['wall', 'surface', 'slash', 'attack', 'hook'].includes(el.id)) {
    const a = tpl[0], b = tpl[tpl.length - 1];
    out.push([[a, [a[0] + (b[0] - a[0]) * 0.12, a[1] + (b[1] - a[1]) * 0.12]]]);
  } else if (el.id === 'spring') {
    out.push([tpl.slice(0, 3)]);
  } else if (el.id === 'direction') {
    out.push([[[10, 50], [50, 50], [90, 50]]]);
  } else {
    const dense = cutEvery(tpl, 2);
    out.push([dense.slice(0, Math.floor(dense.length * 0.55))]);
  }
  return out;
}

function wrongSamples(el, seed) {
  const rand = lcg(seed);
  const out = [];
  for (let i = 0; i < 40; i++) {
    const center = el.context === 'hero' || el.context === 'heroInside' || el.context === 'target';
    out.push({ strokes: scribble(rand, center), ctx: ctxFor(el), kind: 'scribble' });
  }
  for (const tpl of incompleteTemplates(el)) {
    for (let i = 0; i < 4; i++) {
      out.push({ strokes: distort(el, tpl, rand), ctx: ctxFor(el), kind: 'incomplete' });
    }
  }
  if (el.context === 'drawable') {
    out.push({ strokes: distort(el, el.templates[0], rand), ctx: ctxFor(el, { drawable: false }), kind: 'context' });
  }
  if (el.context === 'hero' || el.context === 'heroInside') {
    out.push({ strokes: distort(el, el.templates[0], rand).map((s) => s.map(([x, y]) => [x + 320, y - 220])), ctx: ctxFor(el), kind: 'context' });
  }
  return out;
}

function recognizeAll(samples, ink) {
  G.context.__robustSamples = samples;
  return JSON.parse(G.run(`JSON.stringify(__robustSamples.map((s) => {
    const r = dictionaryRecognize(s.strokes, s.ctx, ${JSON.stringify(ink)}, { limit: 24 });
    return { accepted: r.accepted, element: r.element, dir: r.dir || null, reason: r.reason, missing: r.missing };
  }))`));
}

const rows = [];
let allCorrect = true, allWrongZero = true, allNoiseOk = true;

for (let ei = 0; ei < SPEC.length; ei++) {
  const el = SPEC[ei];
  const correct = correctSamples(el, 22000 + ei * 101);
  const res = recognizeAll(correct, el.ink);
  let ok = 0, wrong = 0;
  const got = {};
  for (let i = 0; i < res.length; i++) {
    const r = res[i];
    if (r.accepted && r.element === el.id) ok++;
    else if (r.accepted) { wrong++; got[r.element] = (got[r.element] || 0) + 1; }
  }
  const pct = ok / res.length * 100;
  let dirLine = '';
  let dirOk = true;
  if (el.id === 'direction') {
    const names = ['up', 'down', 'right', 'left'];
    const parts = [];
    for (let t = 0; t < 4; t++) {
      let dok = 0, total = 0;
      for (let i = 0; i < res.length; i++) {
        if (correct[i].template !== t) continue;
        total++;
        if (res[i].accepted && res[i].element === 'direction' && res[i].dir === names[t]) dok++;
      }
      parts.push(`${names[t]}=${dok}/${total}`);
      if (dok / total < 0.92) dirOk = false;
    }
    dirLine = parts.join(' ');
  }
  const wrongs = wrongSamples(el, 32000 + ei * 131);
  const wres = recognizeAll(wrongs, el.ink);
  let accepted = 0;
  const noiseRej = {};
  for (let i = 0; i < wres.length; i++) {
    if (wres[i].accepted) {
      accepted++;
      const key = wrongs[i].kind + ':' + wres[i].element;
      noiseRej[key] = (noiseRej[key] || 0) + 1;
    }
  }
  const noisePct = accepted / wres.length * 100;
  rows.push({ id: el.id, ok, total: res.length, pct, wrong, got, noise: accepted, noiseTotal: wres.length, noisePct, noiseRej, dirLine });
  console.log(`ROBUST ${el.id.padEnd(10)} correct ${ok}/${res.length} (${pct.toFixed(1)}%)  wrongAsOther ${wrong}${wrong ? ' ' + JSON.stringify(got) : ''}  noiseAccepted ${accepted}/${wres.length} (${noisePct.toFixed(1)}%)${accepted ? ' ' + JSON.stringify(noiseRej) : ''}${dirLine ? '  ' + dirLine : ''}`);
  if (pct < 92 || !dirOk) allCorrect = false;
  if (wrong !== 0) allWrongZero = false;
  if (noisePct > 2) allNoiseOk = false;
}

console.log('ROBUST SUMMARY ' + JSON.stringify({ allCorrect, allWrongZero, allNoiseOk }));
if (process.env.ROBUST_DEBUG) console.log('ROBUST ROWS ' + JSON.stringify(rows));

for (const row of rows) {
  check(row.pct >= 92, `${row.id}: correct acceptance ${row.pct.toFixed(1)}% >= 92%`);
  if (row.id === 'direction') {
    for (const part of row.dirLine.split(' ')) {
      const [name, frac] = part.split('=');
      const [a, b] = frac.split('/').map(Number);
      check(a / b >= 0.92, `direction ${name}: ${a}/${b} (${(a / b * 100).toFixed(1)}%) >= 92%`);
    }
  }
  check(row.wrong === 0, `${row.id}: accepted as another ${BY_ID[row.id].ink} element ${row.wrong} times ${JSON.stringify(row.got)}`);
  check(row.noisePct <= 2, `${row.id}: scribbles and incomplete drawings accepted ${row.noisePct.toFixed(1)}% <= 2% (${JSON.stringify(row.noiseRej)})`);
}
check(allCorrect, 'all elements reach 92% correct acceptance');
check(allWrongZero, 'no drawing is accepted as another element of the same ink');
check(allNoiseOk, 'scribbles and incomplete drawings stay at or below 2% acceptance');

// The gesture lab keeps an attempt counter, an acceptance ratio and exports
// the real drawings as JSON.
{
  const fs = require('fs');
  const path = require('path');
  const lab = fs.readFileSync(path.join(__dirname, '..', 'stage-v2', 'gesture-lab.html'), 'utf8');
  check(lab.includes('المحاولات') && lab.includes('نسبة القبول') && lab.includes('acceptedCount'),
    'the gesture lab shows the attempt counter and the acceptance ratio');
  check(lab.includes('صدّر الرسمات JSON') && lab.includes('gesture-lab-drawings.json') && lab.includes('records.push'),
    'the gesture lab exports the real drawings as JSON');
}

asserter.summary();
