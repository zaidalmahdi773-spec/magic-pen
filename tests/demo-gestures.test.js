'use strict';

// Task 03 tests: demo-only gesture rules. Black Ink shield, figure-eight
// direction with four headings, $P templates for seven core abilities, the
// silver surface/wall limit and the closed-door/gate placement block.
// Everything here must stay scoped to CAMPAIGN.specMode === 'demo'.
const { loadStage } = require('./helpers/stage-harness.js');
const { makeAsserter } = require('./helpers/assert.js');

const asserter = makeAsserter('demo-gestures');
const check = (condition, message) => asserter.ok(condition, message);
const DT = 1 / 60;

const G = loadStage({ seed: 1, dir: 'stage-v2', search: '?seed=1&level=2' });
const SPEC = JSON.parse(G.run(`JSON.stringify(DICTIONARY.map((e) => ({
  id: e.id, ink: e.ink, label: e.label, effect: e.effect,
  min: e.strokes.min, max: e.strokes.max, context: e.context, templates: e.templates,
})))`));
const BY_ID = Object.fromEntries(SPEC.map((e) => [e.id, e]));
const INKS_OF = {};
for (const el of SPEC) (INKS_OF[el.ink] = INKS_OF[el.ink] || []).push(el.id);

function lcg(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function setupDemo(G2, heroX = 480) {
  G2.run('progressUnlockAll();');
  G2.reset(1);
  G2.run(`progressUnlockAll();
    CAMPAIGN = manifestCampaignById('demo');
    S.status = 'playing'; S.command = 'stop'; S.hero.invuln = 999;
    S.enemies.forEach((e) => { e.gone = true; e.state = 'dead'; });
    S.projectiles.length = 0; S.camX = 0;
    S.hero.x = ${heroX}; S.hero.y = WORLD.floorY; S.hero.vx = 0; S.hero.vy = 0;
    S.casts.length = 0; S.bridges.length = 0; S.walls.length = 0;
    S.doors.forEach((d) => { d.open = false; });
    S.gateOpen = false; S.pending = null; S.pendingBow = null; S.stroke = null;
    __stage.setInk(100); S.inkSpent = 0;
    refreshDictionaryIds();`);
}

function jitter(strokes, rand, amp) {
  return strokes.map((s) => s.map(([x, y]) => [
    x + (rand() * 2 - 1) * amp, y + (rand() * 2 - 1) * amp,
  ]));
}

function place(el, strokes, rand) {
  const heroCtx = el.context === 'hero' || el.context === 'heroInside';
  const sc = heroCtx ? 2.2 + rand() * 0.5 : 2.1 + rand() * 0.7;
  let ox, oy;
  if (heroCtx) { ox = 480 - 50 * sc; oy = 416 - 50 * sc; }
  else { ox = 150 + rand() * 400; oy = 160 + rand() * 80; }
  return strokes.map((s) => s.map(([x, y]) => [
    Math.round((ox + x * sc) * 100) / 100, Math.round((oy + y * sc) * 100) / 100,
  ]));
}

function scribble(rand) {
  const n = 8 + Math.floor(rand() * 5);
  let cx = 180 + rand() * 480;
  let cy = 190 + rand() * 180;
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

function densify(strokes) {
  return strokes.map((s) => {
    const out = [s[0].slice()];
    for (let i = 1; i < s.length; i++) {
      const a = s[i - 1], b = s[i];
      const steps = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 5));
      for (let k = 1; k <= steps; k++) out.push([a[0] + (b[0] - a[0]) * k / steps, a[1] + (b[1] - a[1]) * k / steps]);
    }
    return out;
  });
}

function figureEight(heading, rand) {
  const cx = 480, cy = 300;
  const A = 76 + rand() * 8, B = 42 + rand() * 6;
  const pts = [];
  const steps = 64;
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    pts.push([cx + Math.sin(t) * A, cy + Math.sin(2 * t) * B]);
  }
  const tail = 56 + rand() * 14;
  const vec = { right: [1, 0], left: [-1, 0], up: [0, -1], down: [0, 1] }[heading];
  for (let i = 1; i <= 6; i++) {
    pts.push([cx + vec[0] * tail * (i / 6), cy + vec[1] * tail * (i / 6)]);
  }
  const jitterAmp = 1.8 + rand() * 0.7;
  return [pts.map(([x, y]) => [
    Math.round((x + (rand() * 2 - 1) * jitterAmp) * 100) / 100,
    Math.round((y + (rand() * 2 - 1) * jitterAmp) * 100) / 100,
  ])];
}

function toPoints(strokes) {
  return strokes.map((s) => s.map(([x, y]) => ({ x, y })));
}

// Run full live pending flow for a list of samples inside demo mode.
function runSamples(samples) {
  G.context.__samples = samples;
  return JSON.parse(G.run(`(() => {
    const out = [];
    for (const smp of __samples) {
      S.pending = null; S.pendingBow = null; S.stroke = null; S.casts = []; S.inkSpent = 0;
      __stage.setInk(100);
      const cam = smp.camX || 0;
      S.camX = cam; S.hero.x = 480 + cam; S.hero.y = 462; S.hero.vx = 0; S.hero.vy = 0;
      S.inkSelected = smp.ink;
      S.hero.hp = 40; S.hero.state = 'idle';
      const castBefore = S.casts.length;
      for (const st of smp.strokes) {
        S.stroke = { points: st }; endStroke();
        if (S.casts.length > castBefore) break;
        if (S.pending && S.pending.kind && !(S.pending.power && S.pending.power.rejected)) break;
      }
      let res = { kind: null, element: null, ink: null, dir: null, rejected: false, previewArrow: false, cost: 0, waitingBow: false };
      if (S.pending) {
        const pw = S.pending.power || {};
        res = { kind: S.pending.kind || null, element: pw.element || null, ink: pw.ink || null,
          dir: pw.dir || null, rejected: Boolean(pw.rejected), previewArrow: Boolean(pw.previewArrow),
          cost: pw.cost || S.pending.cost || 0, waitingBow: false };
      } else if (S.casts.length > castBefore) {
        res = { kind: S.casts[0].kind, element: S.casts[0].kind === 'bow' ? 'bow' : null, ink: smp.ink, dir: null, rejected: false, previewArrow: false, cost: S.casts[0].cost, waitingBow: false };
      } else if (S.pendingBow) {
        res = { kind: null, element: null, ink: null, dir: null, rejected: false, previewArrow: false, cost: 0, waitingBow: true };
      }
      out.push(res);
    }
    S.pending = null; S.pendingBow = null; S.stroke = null;
    return JSON.stringify(out);
  })()`));
}

// ---------- 0. UI texts for the sixteen core abilities ----------
{
  const book = JSON.parse(G.run('JSON.stringify(UI_TEXTS.book)'));
  const keys = Object.keys(book.core || {});
  check(keys.length === 16, `sketchbook lists the 16 core abilities (${keys.length})`);
  for (const id of ['surface', 'sword', 'wall', 'heart', 'stealth', 'shadow', 'door', 'bow',
    'fire', 'attack', 'wind', 'glider', 'direction', 'shield', 'strike', 'plus']) {
    check(Boolean(book.core && book.core[id] && book.core[id].label && book.core[id].text), `sketchbook has copy for ${id}`);
  }
  check(book.core.shield.label === 'درع الحبر الأسود' && book.core.shield.ink === 'أسود',
    'sketchbook names the shield as Black Ink');
  check(book.core.direction.text.includes('ثمانية'), 'sketchbook describes direction as a figure-eight');
  check(typeof book.sub === 'string' && book.sub.length > 0, 'sketchbook subtitle is present');
}

// ---------- 1. demo activation scope ----------
setupDemo(G);
{
  const ids = JSON.parse(G.run('JSON.stringify(Array.from(refreshDictionaryIds()))'));
  for (const id of ['shield', 'heart', 'plus', 'strike', 'fire', 'attack', 'surface']) {
    check(ids.includes(id), `demo turns on the $P template for ${id}`);
  }
  check(G.run('classifyStroke([{x:100,y:400},{x:200,y:400},{x:300,y:400},{x:400,y:400}], {hero:{x:480,y:416}, enemies:[], projectiles:[], ropes:[], drawable:true}, "env").element') === 'surface',
    'demo: a horizontal silver line is the $P surface template');
  check(G.run('classifyStroke([{x:100,y:400},{x:200,y:400},{x:300,y:400},{x:400,y:400}], {hero:{x:480,y:416}, enemies:[], projectiles:[], ropes:[], drawable:true}, "env").kind') === 'bridge',
    'demo: surface casts as the bridge kind');
  G.run('CAMPAIGN = manifestCampaignById("signature"); refreshDictionaryIds();');
  const mainIds = JSON.parse(G.run('JSON.stringify(Array.from(DICTIONARY_NEW_IDS))'));
  check(!mainIds.includes('surface') && !mainIds.includes('shield'), 'main keeps the old dictionary activation list');
  const mainLine = JSON.parse(G.run(`JSON.stringify(classifyStroke([{x:100,y:400},{x:200,y:400},{x:300,y:400},{x:400,y:400}], {hero:{x:480,y:416}, enemies:[], projectiles:[], ropes:[], drawable:true}, 'env'))`));
  check(mainLine.kind === 'bridge' && mainLine.element !== 'surface',
    'main: a horizontal silver line still uses the legacy bridge, not $P surface');
  G.run('CAMPAIGN = manifestCampaignById("demo"); refreshDictionaryIds();');
}

// ---------- 2. valid and negative sample matrix ----------
const TARGETS = [
  { id: 'shield', ink: 'self', kind: 'shield' },
  { id: 'heart', ink: 'self', kind: 'heal' },
  { id: 'plus', ink: 'self', kind: 'power' },
  { id: 'stealth', ink: 'command', kind: 'stealth' },
  { id: 'door', ink: 'env', kind: 'door' },
  { id: 'wall', ink: 'env', kind: 'wall' },
  { id: 'surface', ink: 'env', kind: 'bridge' },
  { id: 'bow', ink: 'tool', kind: 'bow' },
  { id: 'fire', ink: 'magic', kind: 'fire' },
  { id: 'strike', ink: 'magic', kind: 'strike' },
  { id: 'wind', ink: 'magic', kind: 'wind' },
  { id: 'shadow', ink: 'magic', kind: 'shadow' },
];

// Simple shapes that are not the target gesture. Some legacy families catch
// broad shapes (old bridge takes shallow angles, old strike takes any long
// scribble), so each target picks its primitives to stay outside its family.
function primitiveSamples(el, rand) {
  const heroCtx = el.context === 'hero' || el.context === 'heroInside';
  const cx = heroCtx ? 480 : 300 + rand() * 300;
  const cy = heroCtx ? 416 : 240 + rand() * 120;
  const circle = [];
  for (let i = 0; i <= 24; i++) {
    const t = (i / 24) * Math.PI * 2;
    circle.push([cx + Math.cos(t) * 50, cy + Math.sin(t) * 50]);
  }
  const arc = [];
  for (let i = 0; i <= 12; i++) arc.push([cx - 80 + i * 13, cy - Math.sin((i / 12) * Math.PI) * 55]);
  const shape = {
    horizontal: [[[cx - 90, cy], [cx + 90, cy]]],
    vertical: [[[cx, cy - 90], [cx, cy + 90]]],
    circle: [circle],
    vee: [[[cx - 80, cy - 70], [cx, cy], [cx + 80, cy + 70]]],
    zigzag: [[[cx - 70, cy + 60], [cx - 20, cy - 60], [cx + 30, cy + 60], [cx + 80, cy - 60]]],
    arc: [arc],
    box: [[[cx - 55, cy - 70], [cx + 55, cy - 70], [cx + 55, cy + 70], [cx - 55, cy + 70], [cx - 55, cy - 70]]],
    shortLine: [[[cx - 35, cy], [cx + 35, cy]]],
    shortArc: [[[cx - 35, cy + 12], [cx - 22, cy - 8], [cx, cy - 15], [cx + 22, cy - 8], [cx + 35, cy + 12]]],
  };
  const keysFor = {
    surface: ['vertical', 'circle', 'zigzag', 'box', 'shortLine', 'shortArc'],
    wall: ['horizontal', 'circle', 'zigzag', 'box', 'shortLine', 'arc'],
    stealth: ['horizontal', 'vertical', 'zigzag', 'vee', 'arc', 'box'],
    strike: ['horizontal', 'vertical', 'circle', 'vee', 'arc', 'box'],
    shield: ['horizontal', 'vertical', 'vee', 'zigzag', 'arc', 'box'],
    plus: ['horizontal', 'vertical', 'circle', 'zigzag', 'arc', 'box'],
  };
  const keys = keysFor[el.id] || ['horizontal', 'vertical', 'circle', 'vee', 'zigzag', 'box'];
  return keys.map((k) => densify(jitter(shape[k], rand, 1.4)));
}

// A short open wiggle under the legacy strike/bridge length thresholds.
function shortUnknown(rand, nearHero) {
  const cx = nearHero ? 420 + rand() * 120 : 260 + rand() * 380;
  const cy = nearHero ? 360 + rand() * 80 : 240 + rand() * 130;
  const pts = [[cx, cy], [cx + 18 + rand() * 6, cy + 18], [cx + rand() * 8, cy + 36], [cx + 18 + rand() * 6, cy + 54]];
  return densify(jitter([pts], rand, 0.8));
}

function makeNegatives(el, rand) {
  const wrongs = [];
  const heroCtx = el.context === 'hero' || el.context === 'heroInside';
  const others = INKS_OF[el.ink].filter((id) => id !== el.id);
  let oi = 0;
  while (wrongs.length < 10) {
    const other = BY_ID[others[oi % others.length]];
    oi++;
    const tpl = other.templates[oi % other.templates.length];
    const shaped = densify(jitter(tpl, rand, 0.9));
    wrongs.push(heroCtx
      ? place(other, shaped, rand) : place({ context: 'any' }, shaped, rand));
  }
  for (const prim of primitiveSamples(el, rand)) wrongs.push(prim);
  for (let i = 0; i < 4; i++) wrongs.push(shortUnknown(rand, heroCtx));
  return wrongs.slice(0, 20).map((strokes) => ({ ink: el.ink, strokes: toPoints(strokes) }));
}

const allValid = [];
const allNegative = [];
const sampleIndex = {};
for (const target of TARGETS) {
  const el = BY_ID[target.id];
  const rand = lcg(100 + allValid.length * 17);
  const valid = [];
  for (let i = 0; i < 20; i++) {
    const tpl = el.templates[i % el.templates.length];
    const shaped = densify(jitter(tpl, rand, 0.85));
    const placed = place(el, shaped, rand);
    const sample = { ink: target.ink, expected: target.kind, strokes: toPoints(placed) };
    if (target.id === 'door') sample.camX = 1402;
    valid.push(sample);
  }
  const negative = makeNegatives(el, lcg(5000 + allValid.length * 13));
  sampleIndex[target.id] = { valid: allValid.length, negative: allNegative.length };
  allValid.push(...valid);
  allNegative.push(...negative);
}

// Figure-eight direction: 20 samples per heading.
const HEADINGS = ['right', 'left', 'up', 'down'];
const figValid = [];
const figNeg = [];
for (const heading of HEADINGS) {
  const rand = lcg(9000 + HEADINGS.indexOf(heading) * 101);
  for (let i = 0; i < 20; i++) figValid.push({ ink: 'command', expected: 'direction', dir: heading, strokes: toPoints(figureEight(heading, rand)) });
  for (let i = 0; i < 20; i++) {
    let strokes;
    if (i < 6) {
      const tpl = BY_ID.direction.templates[i % BY_ID.direction.templates.length];
      strokes = place({ context: 'any' }, densify(jitter(tpl, rand, 0.9)), rand);
    } else if (i < 13) strokes = scribble(rand);
    else {
      const circ = [];
      const cx = 300 + rand() * 300, cy = 220 + rand() * 150;
      for (let k = 0; k <= 24; k++) {
        const t = (k / 24) * Math.PI * 2;
        circ.push([cx + Math.cos(t) * 80, cy + Math.sin(t) * 80]);
      }
      strokes = i < 17 ? [circ] : [[[cx - 90, cy], [cx + 90, cy]]];
    }
    figNeg.push({ heading, ink: 'command', strokes: toPoints(strokes) });
  }
}

const validRes = runSamples(allValid);
const negRes = runSamples(allNegative);
const figRes = runSamples(figValid);
const figNegRes = runSamples(figNeg);

function rate(ok, total) { return total ? ok / total : 0; }

let totalValidOk = 0;
for (const target of TARGETS) {
  const idx = sampleIndex[target.id];
  const samples = allValid.slice(idx.valid, idx.valid + 20);
  const results = validRes.slice(idx.valid, idx.valid + 20);
  const negs = negRes.slice(idx.negative, idx.negative + 20);
  let ok = 0;
  const misses = [];
  results.forEach((r, i) => {
    if (r.kind === target.kind && r.ink === target.ink) ok++;
    else misses.push(`${i}:${r.kind || 'null'}/${r.ink || '-'}`);
  });
  totalValidOk += ok;
  check(rate(ok, 20) >= 0.9, `${target.id}: valid samples accepted (${ok}/20${misses.length ? ' misses ' + misses.slice(0, 4).join(',') : ''})`);
  let falseAccept = 0;
  const bad = [];
  negs.forEach((r, i) => {
    if (r.kind === target.kind || r.element === target.id) {
      falseAccept++;
      bad.push(`${i}:${r.kind || 'null'}/${r.element || '-'}`);
    }
  });
  check(rate(falseAccept, 20) <= 0.1, `${target.id}: negatives are not taken for the target (${falseAccept}/20${bad.length ? ' ' + bad.join(',') : ''})`);
  check(negs.every((r) => r.ink === null || r.ink === target.ink), `${target.id}: no cross-ink result in negatives`);
  check(samples.length === 20 && results.length === 20, `${target.id}: matrix has 20 valid samples`);
}
check(totalValidOk >= Math.ceil(0.9 * allValid.length), `overall valid acceptance is at least 90% (${totalValidOk}/${allValid.length})`);

for (const heading of HEADINGS) {
  const start = HEADINGS.indexOf(heading) * 20;
  const results = figRes.slice(start, start + 20);
  const ok = results.filter((r) => r.kind === 'direction' && r.element === 'direction' && r.dir === heading && r.ink === 'command').length;
  const arrow = results.filter((r) => r.previewArrow === true).length;
  check(rate(ok, 20) >= 0.9, `figure-eight ${heading}: accepted with the right heading (${ok}/20)`);
  check(arrow === ok, `figure-eight ${heading}: preview flag is set for accepted samples (${arrow}/${ok})`);
}
const figFalse = figNegRes.filter((r) => r.kind === 'direction' || r.element === 'direction').length;
check(rate(figFalse, figNegRes.length) <= 0.1, `figure-eight negatives are not taken for direction (${figFalse}/${figNegRes.length})`);

// ---------- 3. legacy V arrow is rejected in demo, kept in main ----------
setupDemo(G);
{
  const rand = lcg(777);
  const vSam = toPoints(place({ context: 'any' }, jitter(BY_ID.direction.templates[0], rand, 0.6), rand));
  const demoRes = runSamples([{ ink: 'command', strokes: vSam }])[0];
  check(demoRes.kind !== 'direction', `demo: a V arrow is not a figure-eight direction (${demoRes.kind})`);
  const mainRes = JSON.parse(G.run(`(() => {
    const prev = CAMPAIGN; CAMPAIGN = manifestCampaignById('signature'); refreshDictionaryIds();
    const r = classifyStroke(${JSON.stringify(vSam[0])},
      { hero: { x: 480, y: 416 }, heroHp: 40, heroMaxHp: 92, camX: 0, enemies: [], projectiles: [], ropes: [], drawable: true }, 'command');
    refreshDictionaryIds(); CAMPAIGN = prev;
    return JSON.stringify({ kind: r && r.kind, element: r && r.element, dir: r && r.dir });
  })()`));
  check(mainRes.kind === 'direction' && typeof mainRes.dir === 'string' && ['left', 'right', 'up', 'down'].includes(mainRes.dir),
    `main: the V arrow stays a direction (${JSON.stringify(mainRes)})`);
}

// ---------- 4. Black Ink shield in demo ----------
setupDemo(G);
{
  const rand = lcg(4242);
  const circle = toPoints(place(BY_ID.shield, jitter(BY_ID.shield.templates[0], rand, 0.7), rand));
  const ctxHero = { hero: { x: 480, y: 416 }, heroHp: 40, heroMaxHp: 92, camX: 0, enemies: [], projectiles: [], ropes: [], drawable: true };
  const selfRes = JSON.parse(G.run(`JSON.stringify(classifyStroke(${JSON.stringify(circle[0])}, ${JSON.stringify(ctxHero)}, 'self'))`));
  check(selfRes && selfRes.kind === 'shield' && selfRes.element === 'shield' && selfRes.ink === 'self',
    'demo: a self circle around the hero is the $P shield');
  const magicDemo = JSON.parse(G.run(`JSON.stringify(classifyStroke(${JSON.stringify(circle[0])}, ${JSON.stringify(ctxHero)}, 'magic'))`));
  check(!magicDemo || magicDemo.kind !== 'shield', `demo: a magic circle around the hero is not a shield (${magicDemo && magicDemo.kind})`);
  const magicMain = JSON.parse(G.run(`(() => {
    const prev = CAMPAIGN; CAMPAIGN = manifestCampaignById('signature'); refreshDictionaryIds();
    const r = classifyStroke(${JSON.stringify(circle[0])}, ${JSON.stringify(ctxHero)}, 'magic');
    refreshDictionaryIds(); CAMPAIGN = prev;
    return JSON.stringify(r);
  })()`));
  check(magicMain && magicMain.kind === 'shield' && magicMain.ink === 'magic',
    'main: a magic circle around the hero stays the legacy shield');

  // Live cast: self ink is spent, timer and hits come from the demo tuning.
  const live = JSON.parse(G.run(`(() => {
    S.pending = null; S.pendingBow = null; S.inkSelected = 'self';
    S.hero.hp = 40; S.hero.state = 'idle';
    const before = { self: S.inks.self, magic: S.inks.magic, spent: S.inkSpent || 0 };
    S.stroke = { points: ${JSON.stringify(circle[0])} }; endStroke();
    const pending = { kind: S.pending && S.pending.kind, ink: S.pending && S.pending.power && S.pending.power.ink,
      cost: S.pending && S.pending.cost };
    const ok = confirmPending();
    return JSON.stringify({ before, pending, ok, casts: S.casts.length,
      after: { self: S.inks.self, magic: S.inks.magic, spent: S.inkSpent || 0 } });
  })()`));
  check(live.pending.kind === 'shield' && live.pending.ink === 'self', 'demo: confirming a black circle prepares a self shield');
  check(live.ok === true && live.after.self < live.before.self, 'demo: the shield spends Black Ink');
  check(live.after.magic === live.before.magic, 'demo: the shield spends no coloured ink');
  check(live.after.spent - live.before.spent === live.pending.cost, 'demo: the shield ink spent matches the pending cost');
  G.step(14, DT);
  const state = JSON.parse(G.run(`JSON.stringify({
    shieldT: S.hero.shieldT, shieldHits: S.hero.shieldHits, shieldInk: S.hero.shieldInk,
    shieldBubble: S.hero.shieldBubble, hitsWanted: INK.shieldHits,
    duration: DEMO_TUNING.underwaterShieldDuration })`));
  check(Math.abs(state.shieldT - state.duration) < 0.25, `demo: shield timer uses the demo duration (${state.shieldT}/${state.duration})`);
  check(state.shieldHits === state.hitsWanted, 'demo: shield hits use the ink rules');
  check(state.shieldInk === 'self' && state.shieldBubble === true, 'demo: the shield is marked as a Black Ink bubble');
}

// ---------- 5. Breath is held underwater while the Black Ink shield is on ----------
{
  const W = loadStage({ seed: 1, dir: 'stage-v2', search: '?seed=1&level=2' });
  setupDemo(W, 500);
  W.run(`S.hero.x = 500; S.hero.y = WORLD.floorY; S.swimAir = SIG.breathMax; S.hero.state = 'idle';`);
  const circle = [];
  for (let i = 0; i < 16; i++) {
    const t = (i / 16) * Math.PI * 2;
    circle.push({ x: 500 + Math.cos(t) * 85, y: 416 + Math.sin(t) * 85 });
  }
  W.run(`S.pending = null; S.inkSelected = 'self'; S.hero.hp = 40; S.hero.invuln = 999;
    const ok = castPower('shield', { x: 500, y: 416, points: ${JSON.stringify(circle)}, gold: false });`);
  W.step(14, DT);
  const a = JSON.parse(W.run('JSON.stringify({ air: S.swimAir, shieldT: S.hero.shieldT, inPool: Boolean(heroWaterPool(S.hero)) })'));
  check(a.inPool === true && a.shieldT > 0, 'underwater: the shield is active in the pool');
  for (let i = 0; i < 60; i++) {
    W.run('S.hero.x = 500; S.hero.y = WORLD.floorY; S.command = "stop";');
    W.step(1, DT);
  }
  const b = JSON.parse(W.run('JSON.stringify({ air: Math.round(S.swimAir * 1000) / 1000, shieldT: S.hero.shieldT, shieldInk: S.hero.shieldInk })'));
  check(Math.abs(b.air - a.air) < 0.0001, `underwater: breath is frozen while the shield is on (${a.air} -> ${b.air})`);
  check(b.shieldT > 0 && a.shieldT - b.shieldT <= 1.05, `underwater: the shield lasts its full demo duration (${a.shieldT} -> ${b.shieldT})`);
  check(b.shieldInk === 'self', 'underwater: the shield keeps its Black Ink tag');
}

// ---------- 6. Figure-eight casts direction live ----------
setupDemo(G, 480);
{
  const right = toPoints(figureEight('right', lcg(31)));
  G.run(`S.pending = null; S.pendingBow = null; S.inkSelected = 'command'; S.command = 'stop';
    S.stroke = { points: ${JSON.stringify(right[0])} }; endStroke();`);
  const pending = JSON.parse(G.run(`JSON.stringify({
    pending: Boolean(S.pending), kind: S.pending && S.pending.kind,
    dir: S.pending && S.pending.power && S.pending.power.dir,
    arrow: S.pending && S.pending.power && S.pending.power.previewArrow,
    cost: S.pending && S.pending.cost,
    before: { cmd: S.inks.command, spent: S.inkSpent || 0 } })`));
  check(pending.pending && pending.kind === 'direction' && pending.dir === 'right' && pending.arrow === true,
    'demo: figure-eight right creates a direction preview with a right arrow flag');
  const ok = G.run('confirmPending()');
  G.step(14, DT);
  const after = JSON.parse(G.run('JSON.stringify({ dir: S.direction, cmd: S.command, ink: S.inks.command, spent: S.inkSpent || 0 })'));
  check(ok === true && after.dir === 'right' && after.cmd === 'forward', 'demo: confirming the right figure-eight commands forward');
  check(after.ink < pending.before.cmd && after.spent > pending.before.spent, 'demo: direction spends crimson ink');

  // Up heading jumps on the ground.
  setupDemo(G, 300);
  const up = toPoints(figureEight('up', lcg(41)));
  G.run(`S.pending = null; S.pendingBow = null; S.inkSelected = 'command'; S.command = 'stop'; S.hero.onGround = true;
    S.stroke = { points: ${JSON.stringify(up[0])} }; endStroke();`);
  const upOk = G.run('confirmPending()');
  G.step(14, DT);
  const upState = JSON.parse(G.run('JSON.stringify({ dir: S.direction, vy: S.hero.vy, onGround: S.hero.onGround })'));
  check(upOk === true && upState.dir === 'up' && upState.vy < -100, `demo: confirming the up figure-eight jumps (${JSON.stringify(upState)})`);
}

// ---------- 7. Silver limit and placement block ----------
setupDemo(G, 480);
{
  const line = (x) => [{ x: x - 70, y: 300 }, { x: x + 70, y: 300 }];
  const castBridge = (x) => G.run(`S.pending = null;
    castPower('bridge', { x: ${x}, y: 300, points: ${JSON.stringify(line(x))}, length: 140, perimeter: 140, area: 0, ink: 'env' })`);
  const results = [];
  for (const x of [150, 330, 510, 700]) {
    G.run('__stage.setInk(100);');
    results.push(castBridge(x));
    G.step(14, DT);
  }
  const capState = JSON.parse(G.run('JSON.stringify({ bridges: S.bridges.map((b) => Math.round(b.x)), walls: S.walls.length, max: DEMO_TUNING.silverMaxActive })'));
  check(results.every((r) => r === true), 'demo: four silver surfaces cast in turn');
  check(capState.max === 3, 'demo: silverMaxActive tuning is 3');
  check(capState.bridges.length === 3 && capState.walls === 0, `demo: at most 3 silver drawings stay active (${JSON.stringify(capState)})`);
  check(!capState.bridges.includes(80), `demo: the oldest surface is removed first (${JSON.stringify(capState.bridges)})`);
  check(capState.bridges[2] === Math.max(...capState.bridges) && capState.bridges[0] < capState.bridges[1],
    `demo: the newest surface stays at the end (${JSON.stringify(capState.bridges)})`);

  // A wall counts in the same cap and removes the oldest remaining surface.
  G.run('__stage.setInk(100);');
  const wallOk = G.run(`castPower('wall', { x: 820, y: 300, points: [{ x: 820, y: 220 }, { x: 820, y: 380 }], length: 160, perimeter: 160, area: 0, ink: 'env' })`);
  G.step(14, DT);
  const wallState = JSON.parse(G.run('JSON.stringify({ bridges: S.bridges.length, walls: S.walls.length })'));
  check(wallOk === true && wallState.bridges + wallState.walls === 3 && wallState.walls === 1,
    `demo: a wall shares the 3-drawing cap (${JSON.stringify(wallState)})`);

  // Closed door blocks the placement before ink is spent.
  G.run('__stage.setInk(100); S.camX = 1600; S.gateOpen = false;');
  const doorResult = JSON.parse(G.run(`(() => {
    const before = { ink: S.inks.env, spent: S.inkSpent || 0, casts: S.casts.length };
    const ok = castPower('bridge', { x: 200, y: 400, points: [{ x: 160, y: 400 }, { x: 240, y: 400 }], length: 80, perimeter: 80, area: 0, ink: 'env' });
    return JSON.stringify({ ok, before, after: { ink: S.inks.env, spent: S.inkSpent || 0, casts: S.casts.length }, toast: S.toast && S.toast.text });
  })()`));
  check(doorResult.ok === false && doorResult.after.spent === doorResult.before.spent && doorResult.after.ink === doorResult.before.ink && doorResult.after.casts === doorResult.before.casts,
    'demo: a surface over a closed door is refused for free');
  check(Boolean(doorResult.toast && doorResult.toast.includes('باب')), `demo: closed-door refusal has an Arabic toast (${doorResult.toast})`);
  const wallDoor = JSON.parse(G.run(`(() => {
    const before = S.inkSpent || 0;
    const ok = castPower('wall', { x: 200, y: 400, points: [{ x: 200, y: 320 }, { x: 200, y: 440 }], length: 120, perimeter: 120, area: 0, ink: 'env' });
    return JSON.stringify({ ok, same: (S.inkSpent || 0) === before, toast: S.toast && S.toast.text });
  })()`));
  check(wallDoor.ok === false && wallDoor.same === true && Boolean(wallDoor.toast && wallDoor.toast.includes('جدار')),
    'demo: a wall over a closed door is refused for free');

  // Closed gate blocks, open gate accepts.
  const gate = JSON.parse(G.run('JSON.stringify({ x: GATE.x, w: GATE.w, top: GATE.top })'));
  G.run(`S.camX = ${gate.x - 480}; S.gateOpen = false; __stage.setInk(100);`);
  const gateBlocked = JSON.parse(G.run(`(() => {
    const before = S.inkSpent || 0;
    const ok = castPower('bridge', { x: 480, y: 400, points: [{ x: 430, y: 400 }, { x: 530, y: 400 }], length: 100, perimeter: 100, area: 0, ink: 'env' });
    return JSON.stringify({ ok, same: (S.inkSpent || 0) === before, toast: S.toast && S.toast.text });
  })()`));
  check(gateBlocked.ok === false && gateBlocked.same === true && Boolean(gateBlocked.toast && gateBlocked.toast.includes('بوابة')),
    `demo: a surface over the closed gate is refused for free (${gateBlocked.toast})`);
  const gateOpen = G.run(`(() => {
    S.gateOpen = true; __stage.setInk(100);
    return castPower('bridge', { x: 480, y: 400, points: [{ x: 430, y: 400 }, { x: 530, y: 400 }], length: 100, perimeter: 100, area: 0, ink: 'env' });
  })()`);
  check(gateOpen === true, 'demo: the same surface is allowed once the gate is open');

  // Main keeps the old rule: no door block.
  const mainDoor = JSON.parse(G.run(`(() => {
    const prev = CAMPAIGN; CAMPAIGN = manifestCampaignById('signature'); refreshDictionaryIds();
    S.camX = 1600; S.gateOpen = false; __stage.setInk(100);
    const ok = castPower('bridge', { x: 200, y: 400, points: [{ x: 160, y: 400 }, { x: 240, y: 400 }], length: 80, perimeter: 80, area: 0, ink: 'env' });
    refreshDictionaryIds(); CAMPAIGN = prev;
    return JSON.stringify({ ok });
  })()`));
  check(mainDoor.ok === true, 'main: a surface over a closed door still casts');
}

// ---------- 8. Rejected strokes cost zero ink ----------
setupDemo(G, 480);
{
  const rejects = [
    { ink: 'env', strokes: [{ x: 200, y: 300 }, { x: 240, y: 300 }] },
    { ink: 'command', strokes: [{ x: 250, y: 430 }, { x: 480, y: 220 }, { x: 710, y: 430 }] },
    { ink: 'self', strokes: [{ x: 700, y: 240 }, { x: 760, y: 280 }, { x: 730, y: 340 }, { x: 790, y: 380 }] },
    { ink: 'magic', strokes: [{ x: 250, y: 300 }, { x: 300, y: 300 }] },
    { ink: 'tool', strokes: [{ x: 300, y: 220 }, { x: 340, y: 260 }, { x: 310, y: 310 }] },
  ];
  for (const sample of rejects) {
    G.run(`S.pending = null; S.pendingBow = null; S.stroke = null; S.casts = []; S.inkSpent = 0;
      __stage.setInk(100); S.inkSelected = ${JSON.stringify(sample.ink)};
      S.hero.hp = 40; S.hero.state = 'idle';
      S.stroke = { points: ${JSON.stringify(sample.strokes)} }; endStroke();`);
    const res = JSON.parse(G.run(`(() => {
      const before = { ink: S.inks[S.inkSelected], spent: S.inkSpent || 0, casts: S.casts.length };
      const ok = confirmPending();
      return JSON.stringify({ ok, before, after: { ink: S.inks[S.inkSelected], spent: S.inkSpent || 0, casts: S.casts.length } });
    })()`));
    check(res.ok === false && res.after.spent === res.before.spent && res.after.ink === res.before.ink && res.after.casts === res.before.casts,
      `rejected ${sample.ink} stroke costs zero ink`);
  }
}

// ---------- 9. Attack stays an $P order template in demo ----------
setupDemo(G, 84);
{
  const rand = lcg(888);
  // Hero at screen 84,416; put an enemy at 760,462 like the dictionary tests.
  G.run('S.hero.x = 84; S.hero.y = 462; S.camX = 0;');
  G.run(`S.enemies = [{ id: 999, type: 'walker', x: 760, y: 462, state: 'idle', gone: false, hp: 30, maxHp: 30, width: 34, height: 70, vx: 0, vy: 0, facing: -1, hitFlash: 0, stunT: 0, alertT: 0 }];
    S.inkSelected = 'command'; S.pending = null; S.pendingBow = null; S.casts = []; S.inkSpent = 0; __stage.setInk(100);`);
  const tpl = BY_ID.attack.templates[0];
  // attack needs a straight line that starts at the hero, so place it by hand.
  const line = tpl[0].map(([x, y]) => ({ x: 120 + x * 5.6, y: 416 + y * 0.3 }));
  G.run(`S.stroke = { points: ${JSON.stringify(line)} }; endStroke();`);
  const res = JSON.parse(G.run(`JSON.stringify({
    pending: Boolean(S.pending), kind: S.pending && S.pending.kind,
    element: S.pending && S.pending.power && S.pending.power.element,
    ink: S.pending && S.pending.power && S.pending.power.ink,
    rejected: Boolean(S.pending && S.pending.power && S.pending.power.rejected),
    missing: S.pending && S.pending.power && S.pending.power.missing })`));
  check(res.pending === true && res.kind === 'order' && res.element === 'attack',
    `demo: a line from the hero to an enemy is the $P attack template (${JSON.stringify(res)})`);
}

asserter.summary();
