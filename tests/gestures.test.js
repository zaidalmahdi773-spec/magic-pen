'use strict';

// Confusion matrix per ink for the unified gesture dictionary. Every element
// has 20 correct and 20 wrong samples in tests/gestures/*.json, with fixed
// jitter. Any off-diagonal result fails the test. Also checks that the
// classifier looks only at the chosen ink, and that a slash with nothing in its
// way stays a gray "no target" ghost with no cost.
const fs = require('fs');
const path = require('path');
const { loadStage } = require('./helpers/stage-harness.js');
const { CANVAS_RECT } = require('./helpers/harness.js');
const { makeAsserter } = require('./helpers/assert.js');

const asserter = makeAsserter('gestures');
const check = (condition, message) => asserter.ok(condition, message);
const DIR = path.join(__dirname, 'gestures');

const FILES = ['fire', 'shield', 'rock', 'slash', 'strike', 'bridge', 'wall', 'heal', 'power'];
const INK_OF = {
  fire: 'magic', shield: 'magic', rock: 'magic', slash: 'magic', strike: 'magic',
  bridge: 'env', wall: 'env',
  heal: 'self', power: 'self',
};
const BY_INK = {
  magic: ['fire', 'shield', 'rock', 'slash', 'strike'],
  env: ['bridge', 'wall'],
  self: ['heal', 'power'],
};

const samples = [];
const noTarget = [];
for (const label of FILES) {
  const file = JSON.parse(fs.readFileSync(path.join(DIR, `${label}.json`), 'utf8'));
  check(file.id === label, `${label}: file id matches its name`);
  check(file.ink === INK_OF[label], `${label}: file says it needs the ${INK_OF[label]} ink`);
  check(Array.isArray(file.correct) && file.correct.length === 20, `${label}: 20 correct samples`);
  check(Array.isArray(file.wrong) && file.wrong.length === 20, `${label}: 20 wrong samples`);
  for (const sample of file.correct) {
    check(Array.isArray(sample.points) && sample.points.length >= 3, `${label}: correct sample has points`);
    samples.push({ ink: file.ink, expected: label, points: sample.points });
  }
  for (const sample of file.wrong) {
    if (sample.expected === 'flow') continue; // flow was removed (task 21)
    check(BY_INK[file.ink].includes(sample.expected) && sample.expected !== label, `${label}: wrong sample is another ${file.ink} element`);
    check(Array.isArray(sample.points) && sample.points.length >= 3, `${label}: wrong sample has points`);
    samples.push({ ink: file.ink, expected: sample.expected, points: sample.points });
  }
  for (const sample of file.noTarget || []) noTarget.push(sample.points);
}

const G = loadStage({ seed: 1, dir: 'stage-v2' });
G.context.__gestureSamples = samples;
G.context.__gestureNoTarget = noTarget;
G.context.__gestureContext = {
  hero: { x: 84, y: 416 },
  heroHp: 40, heroMaxHp: 92,
  camX: 0,
  enemies: [{ x: 760, y: 462, height: 76, state: 'idle', gone: false }],
  projectiles: [],
  ropes: [],
};

const result = G.run(`(() => {
  const byInk = ${JSON.stringify(BY_INK)};
  const matrix = {};
  const misses = [];
  let total = 0;
  let ghostMisses = 0;
  for (const ink of Object.keys(byInk)) {
    matrix[ink] = {};
    const actual = byInk[ink].concat(['null']);
    for (const expected of byInk[ink]) {
      matrix[ink][expected] = {};
      for (const got of actual) matrix[ink][expected][got] = 0;
    }
    for (const sample of __gestureSamples) {
      if (sample.ink !== ink) continue;
      const points = sample.points.map(([x, y]) => ({ x, y }));
      const info = classifyStroke(points, __gestureContext, ink);
      const got = info ? info.kind : 'null';
      if (!matrix[ink][sample.expected][got]) matrix[ink][sample.expected][got] = 0;
      matrix[ink][sample.expected][got] += 1;
      total += 1;
      if (got !== sample.expected) misses.push({ ink, expected: sample.expected, got, points: sample.points });
    }
  }
  const ghosts = [];
  for (const points of __gestureNoTarget) {
    const info = classifyStroke(points.map(([x, y]) => ({ x, y })), __gestureContext, 'magic');
    if (!info || info.kind !== 'slash' || !info.noTarget || info.cost !== 0) ghostMisses += 1;
    ghosts.push(info ? { kind: info.kind, noTarget: Boolean(info.noTarget), cost: info.cost, label: info.label } : null);
  }
  return { matrix, misses, total, ghosts, ghostMisses };
})()`);

for (const ink of Object.keys(BY_INK)) {
  const labels = BY_INK[ink];
  const actual = labels.concat(['null']);
  console.log(`\nConfusion matrix — ${ink} ink (expected \\ got):`);
  console.log('expected\\got  ' + actual.map((x) => x.padEnd(8)).join(''));
  for (const expected of labels) {
    const row = actual.map((got) => String(result.matrix[ink][expected][got]).padEnd(8)).join('');
    console.log(expected.padEnd(13) + row);
  }
}

const expectedTotal = samples.length;
check(result.total === expectedTotal, `the matrices cover every sample (${result.total}/${expectedTotal})`);
let correct = 0;
let wrongInk = 0;
for (const ink of Object.keys(BY_INK)) {
  for (const label of BY_INK[ink]) {
    correct += result.matrix[ink][label][label];
    wrongInk += result.matrix[ink][label].null || 0;
  }
}
check(wrongInk === 0, `no sample is rejected by its own ink (${wrongInk} null)`);
check(correct === result.total, `every sample lands on its expected element (${correct}/${result.total})`);
check(result.misses.length === 0, `no confusion between elements (got ${result.misses.length} misses)`);
for (const miss of result.misses.slice(0, 5)) {
  console.log(`  miss: ${miss.ink} ink, expected ${miss.expected}, got ${miss.got}, first point ${JSON.stringify(miss.points[0])}`);
}

// A slash with nothing in the way: gray ghost, no cost, never casts.
check(result.ghosts.length === 20, '20 no-target slash samples');
check(result.ghostMisses === 0, `every no-target slash is a gray no-cost ghost (${result.ghostMisses} misses)`);
check(result.ghosts.every((g) => g && g.kind === 'slash' && g.noTarget && g.cost === 0 && g.label === 'لا هدف'), 'the no-target ghost says "لا هدف" and costs nothing');

// The classifier looks only at the chosen ink.
{
  const bridge = JSON.parse(fs.readFileSync(path.join(DIR, 'bridge.json'), 'utf8')).correct[0].points;
  const shield = JSON.parse(fs.readFileSync(path.join(DIR, 'shield.json'), 'utf8')).correct[0].points;
  const asMagic = G.run(`classifyStroke(${JSON.stringify(bridge.map(([x, y]) => ({ x, y })))}, __gestureContext, 'magic')`);
  const asEnv = G.run(`classifyStroke(${JSON.stringify(shield.map(([x, y]) => ({ x, y })))}, __gestureContext, 'env')`);
  check(asMagic && asMagic.kind === 'slash' && asMagic.noTarget, 'an env line with magic ink is a gray no-target slash, never a surface');
  check(asEnv === null, 'a magic circle drawn with env ink is not understood');
}

// Black ink: a heal at full health is a free "لا حاجة", and a black drawing
// away from the hero is not understood at all.
{
  const heal = JSON.parse(fs.readFileSync(path.join(DIR, 'heal.json'), 'utf8')).correct[0].points;
  const full = G.run(`classifyStroke(${JSON.stringify(heal.map(([x, y]) => ({ x, y })))}, { ...__gestureContext, heroHp: 92 }, 'self')`);
  check(full && full.kind === 'heal' && full.noNeed && full.label === 'لا حاجة' && full.cost === 0,
    'a heal at full health is a free "لا حاجة"');
  const hurt = G.run(`classifyStroke(${JSON.stringify(heal.map(([x, y]) => ({ x, y })))}, __gestureContext, 'self')`);
  check(hurt && hurt.kind === 'heal' && !hurt.noNeed && hurt.cost === 40, 'the same heal costs 40 when the hero is hurt');

  const far = heal.map(([x, y]) => [x + 520, y]);
  const farInfo = G.run(`classifyStroke(${JSON.stringify(far.map(([x, y]) => ({ x, y })))}, __gestureContext, 'self')`);
  check(farInfo === null, 'a black drawing away from the hero is not understood');
  const blackLine = G.run(`classifyStroke(${JSON.stringify([{ x: 200, y: 300 }, { x: 260, y: 304 }, { x: 340, y: 306 }])}, __gestureContext, 'self')`);
  check(blackLine === null, 'a plain black line is not understood');
}

// stroke() takes the ink and spends only that ink.
{
  const G2 = loadStage({ seed: 1, dir: 'stage-v2' });
  G2.run('S.hero.x = 200; S.hero.y = 462; S.camX = 0; S.enemies.forEach((e) => { e.x = 3000; })');
  const points = [];
  for (let i = 0; i < 21; i++) points.push({ x: 300 + i * 9, y: 350 });
  const withMagic = G2.stroke(points, { ink: 'magic' });
  check(withMagic.power === 'slash' && withMagic.reason === 'no_target', 'magic ink cannot draw an env surface (no-target slash)');
  const withEnv = G2.stroke(points, { ink: 'env' });
  check(withEnv.power === 'bridge' && withEnv.accepted && withEnv.ink === 'env', 'env ink draws the surface');
  check(withEnv.cost >= 10 && G2.state().inks.env <= 100 - withEnv.cost + 0.001, 'the surface spends env ink only');

  // A slash away from every target is rejected as no_target and spends nothing.
  const flat = [];
  for (let i = 0; i < 17; i++) flat.push({ x: 200 + i * 8, y: 250 });
  const ghost = G2.stroke(flat, { ink: 'magic' });
  check(ghost.reason === 'no_target' && ghost.cost === 0, 'a no-target slash is rejected and free');
}

// ---------- pending drawing: ghost, tap to confirm, X or Esc to cancel ----------
function pointer(G, type, x, y) {
  G.canvas.dispatch(type, {
    pointerId: 1,
    button: 0,
    clientX: CANVAS_RECT.left + (x / 960) * CANVAS_RECT.width,
    clientY: CANVAS_RECT.top + (y / 540) * CANVAS_RECT.height,
    preventDefault() {},
  });
}

function drawAt(G, points) {
  pointer(G, 'pointerdown', points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) pointer(G, 'pointermove', points[i].x, points[i].y);
  const last = points[points.length - 1];
  pointer(G, 'pointerup', last.x, last.y);
}

function linePoints(x1, y1, x2, y2, count = 21) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    out.push({ x: x1 + (x2 - x1) * t, y: y1 + (y2 - y1) * t });
  }
  return out;
}

function circlePoints(cx, cy, r, count = 25) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const a = (i / (count - 1)) * Math.PI * 2;
    out.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
  }
  return out;
}

{
  const P = loadStage({ seed: 1, dir: 'stage-v2' });
  P.reset(1);
  P.run('S.inks.env = 100; S.enemies.forEach((e) => { e.x = 3000; }); selectInk("env")');

  // The ghost is live while drawing: name and cost are already known.
  pointer(P, 'pointerdown', 300, 300);
  pointer(P, 'pointermove', 360, 300);
  pointer(P, 'pointermove', 420, 300);
  const live = P.run('S.strokePreview && { kind: S.strokePreview.kind, cost: S.strokePreview.cost, label: S.strokePreview.label }');
  check(live && live.kind === 'bridge' && live.cost >= 10 && live.label === 'سطح صلب', 'the live ghost shows the element name and cost');
  pointer(P, 'pointerup', 420, 300);

  let state = P.state();
  check(state.pending && state.pending.kind === 'bridge', 'release stores a pending bridge');
  check(state.bridges === 0 && state.inks.env === 100, 'release does not cast and spends no ink');
  pointer(P, 'pointerdown', 500, 200);
  pointer(P, 'pointerup', 501, 201);
  state = P.state();
  check(state.pending === null, 'a short tap clears the pending drawing');
  check(state.inks.env < 100 && state.powers.casts.length === 1, 'the tap spends the env ink and starts the cast');
  P.step(14, 1 / 60);
  check(P.state().bridges === 1, 'the confirmed bridge becomes solid after settle');
}

{
  const P = loadStage({ seed: 1, dir: 'stage-v2' });
  P.run('S.inks.env = 100; selectInk("env")');
  drawAt(P, linePoints(300, 300, 420, 300));
  const x = P.run('PENDING_UI.x + 10');
  const y = P.run('PENDING_UI.y + 10');
  pointer(P, 'pointerdown', x, y);
  pointer(P, 'pointerup', x, y);
  let state = P.state();
  check(state.pending === null, 'the X box cancels the drawing');
  check(state.inks.env === 100 && state.powers.casts.length === 0, 'cancelling with X spends no ink');

  drawAt(P, linePoints(300, 300, 420, 300));
  P.run('handleMetaKey("Escape")');
  state = P.state();
  check(state.pending === null && state.status === 'playing', 'Escape cancels the drawing without pausing');
  check(state.inks.env === 100, 'Escape spends no ink');
}

{
  const P = loadStage({ seed: 1, dir: 'stage-v2' });
  P.run('S.inks.env = 100; selectInk("env")');
  drawAt(P, linePoints(300, 300, 420, 300));
  check(P.state().pending.kind === 'bridge', 'first drawing is pending');
  drawAt(P, linePoints(600, 260, 600, 380));
  let state = P.state();
  check(state.pending && state.pending.kind === 'wall', 'a new drawing replaces the pending one');
  check(state.bridges === 0 && state.inks.env === 100, 'replacing the pending drawing spends no ink');

  // Changing the ink drops the pending drawing.
  P.elements['ink-magic'].click();
  state = P.state();
  check(state.pending === null && state.inkSelected === 'magic', 'changing the ink cancels the pending drawing');
}

{
  const P = loadStage({ seed: 1, dir: 'stage-v2' });
  P.run('S.enemies[0].x = 500; S.enemies[0].y = 462; S.enemies[0].state = "idle"; S.camX = 0; S.inks.magic = 100');
  drawAt(P, linePoints(400, 420, 580, 420));
  check(P.state().pending && P.state().pending.kind === 'slash', 'a line across the enemy is a pending slash');
  P.run('S.enemies[0].x = 3000');
  pointer(P, 'pointerdown', 200, 200);
  pointer(P, 'pointerup', 200, 200);
  P.step(14, 1 / 60);
  check(P.state().powers.slashes.length === 1, 'the fixed slash type survives an enemy moving after release');
}

{
  const P = loadStage({ seed: 1, dir: 'stage-v2' });
  P.run('S.inks.magic = 100; S.enemies.forEach((e) => { e.x = 3000; })');
  drawAt(P, linePoints(200, 250, 340, 250));
  let state = P.state();
  check(state.pending && state.pending.noTarget && state.pending.cost === 0, 'a slash with no target is a gray ghost with no cost');
  check(state.pending && state.pending.label === 'لا هدف', 'the gray ghost says "لا هدف"');
  pointer(P, 'pointerdown', 500, 200);
  pointer(P, 'pointerup', 500, 200);
  state = P.state();
  check(state.pending === null && state.inks.magic === 100 && state.powers.casts.length === 0, 'tapping a no-target ghost casts nothing and spends nothing');
}

// ---------- slow breath: 0.15x, hold 1.5s, back to 1x at 4s ----------
{
  const P = loadStage({ seed: 1, dir: 'stage-v2' });
  P.reset(1);
  P.run('S.hero.x = 200; S.hero.vx = 0; S.enemies.forEach((e) => { e.x = 3000; }); S.command = "stop"');
  P.run('S.pending = { points: [{ x: 300, y: 300 }], power: null, kind: null, cost: 0, age: 0 }');
  const t0 = P.state().time;
  P.step(60, 1 / 60);
  const early = P.state().time - t0;
  check(Math.abs(early - 0.15) < 0.01, `a held drawing starts at 0.15x (got ${early.toFixed(4)})`);

  const t1 = P.state().time;
  P.step(30, 1 / 60); // 1.5s total: the hold is over
  const holdDelta = P.state().time - t1;
  check(holdDelta <= 0.151, `time still holds 0.15x up to 1.5s (got ${holdDelta.toFixed(4)})`);

  P.step(150, 1 / 60); // 4s total
  const t2 = P.state().time;
  P.step(10, 1 / 60);
  const normal = P.state().time - t2;
  check(Math.abs(normal - 10 / 60) < 0.01, `time is back to 1x at four seconds (got ${normal.toFixed(4)})`);
  check(P.run('S.breath') === 0, 'the four seconds of breath are spent');
  check(P.state().pending !== null, 'the drawing stays held after the breath ends');

  // The breath refills only while nothing is drawn or held.
  const t3 = P.state().time;
  P.step(60, 1 / 60);
  check(Math.abs(P.state().time - t3 - 1) < 0.01, 'a held drawing no longer slows time once the breath is gone');
  check(P.run('S.breath') === 0, 'a held drawing does not refill the breath');
  P.run('cancelPending()');
  P.step(60 * 6, 1 / 60);
  check(Math.abs(P.run('S.breath') - 4) < 0.01, 'the breath refills fully in six seconds outside drawing');
}

// ---------- both levels stay finishable with the new fill ----------
{
  for (const level of [1, 2]) {
    const L = loadStage({ seed: 1, dir: 'stage-v2', search: `?seed=1&level=${level}` });
    L.run('S.inks.env = 0; S.inks.magic = 0; S.enemies.forEach((e) => { e.x = 3000; });');
    L.step(180, 1 / 60); // three seconds of refill
    const inks = L.state().inks;
    check(inks.env >= 10 && inks.magic >= 10, `level ${level}: three seconds refill the cheapest element in both open inks (${inks.env.toFixed(1)}, ${inks.magic.toFixed(1)})`);
    L.run('selectInk("env")');
    const res = L.stroke(linePoints(300, 300, 420, 300), { ink: 'env' });
    check(res.power === 'bridge' && res.accepted, `level ${level}: a surface can be drawn again after the refill`);
  }
}

asserter.summary();
