'use strict';

// Confusion-matrix test for the unified gesture dictionary. Each of the six
// elements has 20 correct samples and 20 wrong samples in tests/gestures/*.json.
// Any off-diagonal result (or a rejected sample) fails the test.
const fs = require('fs');
const path = require('path');
const { loadStage } = require('./helpers/stage-harness.js');
const { CANVAS_RECT } = require('./helpers/harness.js');
const { makeAsserter } = require('./helpers/assert.js');

const asserter = makeAsserter('gestures');
const check = (condition, message) => asserter.ok(condition, message);
const LABELS = ['shield', 'rock', 'slash', 'bridge', 'wall', 'strike'];
const DIR = path.join(__dirname, 'gestures');

const samples = [];
for (const label of LABELS) {
  const file = JSON.parse(fs.readFileSync(path.join(DIR, `${label}.json`), 'utf8'));
  check(file.id === label, `${label}: file id matches its name`);
  check(Array.isArray(file.correct) && file.correct.length === 20, `${label}: 20 correct samples`);
  check(Array.isArray(file.wrong) && file.wrong.length === 20, `${label}: 20 wrong samples`);
  for (const sample of file.correct) {
    check(Array.isArray(sample.points) && sample.points.length >= 3, `${label}: correct sample has points`);
    samples.push({ expected: label, points: sample.points });
  }
  for (const sample of file.wrong) {
    check(LABELS.includes(sample.expected) && sample.expected !== label, `${label}: wrong sample has another expected label`);
    check(Array.isArray(sample.points) && sample.points.length >= 3, `${label}: wrong sample has points`);
    samples.push({ expected: sample.expected, points: sample.points });
  }
}

const G = loadStage({ seed: 1, dir: 'stage-v2' });
G.context.__gestureSamples = samples;
G.context.__gestureContext = {
  hero: { x: 84, y: 416 },
  camX: 0,
  enemies: [{ x: 760, y: 462, height: 76, state: 'idle', gone: false }],
  projectiles: [],
  ropes: [],
};

const result = G.run(`(() => {
  const labels = ${JSON.stringify(LABELS)};
  const actual = labels.concat(['null']);
  const matrix = {};
  for (const expected of labels) {
    matrix[expected] = {};
    for (const got of actual) matrix[expected][got] = 0;
  }
  const misses = [];
  for (const sample of __gestureSamples) {
    const points = sample.points.map(([x, y]) => ({ x, y }));
    const info = classifyStroke(points, __gestureContext);
    const got = info ? info.kind : 'null';
    matrix[sample.expected][got] += 1;
    if (got !== sample.expected) {
      misses.push({ expected: sample.expected, got, points: sample.points });
    }
  }
  return { matrix, misses, total: __gestureSamples.length };
})()`);

const labels = LABELS.slice();
const actual = labels.concat(['null']);

console.log('\nConfusion matrix (expected -> actual):');
console.log('expected\\got  ' + actual.map((x) => x.padEnd(8)).join(''));
for (const expected of labels) {
  const row = actual.map((got) => String(result.matrix[expected][got]).padEnd(8)).join('');
  console.log(expected.padEnd(13) + row);
}

check(result.total === 240, `the matrix covers 240 samples (got ${result.total})`);
let correct = 0;
for (const label of labels) correct += result.matrix[label][label];
check(correct === result.total, `every sample lands on its expected element (${correct}/${result.total})`);
check(result.misses.length === 0, `no confusion between elements (got ${result.misses.length} misses)`);
for (const miss of result.misses.slice(0, 5)) {
  console.log(`  miss: expected ${miss.expected}, got ${miss.got}, first point ${JSON.stringify(miss.points[0])}`);
}

// ---------- pending confirmation, cancel, fixed type and the 4s slow ----------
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
  G.reset(1);
  G.run('S.ink = 100; S.enemies.forEach((e) => { e.x = 3000; })');
  drawAt(G, linePoints(300, 300, 420, 300));
  let state = G.state();
  check(state.pending && state.pending.kind === 'bridge', 'release stores a pending bridge');
  check(state.bridges === 0 && state.ink === 100, 'release does not cast or spend ink');
  pointer(G, 'pointerdown', 500, 200);
  pointer(G, 'pointerup', 501, 201);
  state = G.state();
  check(state.pending === null, 'a short tap clears the pending drawing');
  check(state.ink < 100 && state.powers.casts.length === 1, 'the tap spends ink and starts the cast');
  G.step(14, 1 / 60);
  check(G.state().bridges === 1, 'the confirmed bridge becomes solid after settle');
}

{
  G.reset(1);
  G.run('S.ink = 100');
  drawAt(G, linePoints(300, 300, 420, 300));
  const x = G.run('PENDING_UI.x + 10');
  const y = G.run('PENDING_UI.y + 10');
  pointer(G, 'pointerdown', x, y);
  pointer(G, 'pointerup', x, y);
  const state = G.state();
  check(state.pending === null, 'the X button cancels the drawing');
  check(state.ink === 100 && state.powers.casts.length === 0, 'cancelling the X button spends no ink');
}

{
  G.reset(1);
  G.run('S.ink = 100');
  drawAt(G, linePoints(300, 300, 420, 300));
  G.run('handleMetaKey("Escape")');
  const state = G.state();
  check(state.pending === null && state.status === 'playing', 'Escape cancels the drawing without pausing');
  check(state.ink === 100, 'Escape spends no ink');
}

{
  G.reset(1);
  G.run('S.ink = 100; S.enemies.forEach((e) => { e.x = 3000; })');
  drawAt(G, linePoints(300, 300, 420, 300));
  check(G.state().pending.kind === 'bridge', 'first drawing is pending');
  drawAt(G, circlePoints(600, 300, 48));
  const state = G.state();
  check(state.pending && state.pending.kind === 'rock', 'a new drawing replaces the pending one');
  check(state.bridges === 0 && state.ink === 100, 'replacing the pending drawing spends no ink');
}

{
  G.reset(1);
  G.run('S.ink = 100; S.enemies[0].x = 500; S.enemies[0].y = 462; S.enemies[0].state = "idle"; S.camX = 0');
  drawAt(G, linePoints(400, 420, 580, 420));
  check(G.state().pending && G.state().pending.kind === 'slash', 'a line across the enemy is a pending slash');
  G.run('S.enemies[0].x = 3000');
  pointer(G, 'pointerdown', 200, 200);
  pointer(G, 'pointerup', 200, 200);
  G.step(14, 1 / 60);
  const state = G.state();
  check(state.powers.slashes.length === 1, 'the fixed slash type survives an enemy moving after release');
}

{
  G.reset(1);
  G.run('S.ink = 100; S.enemies.forEach((e) => { e.x = 3000; })');
  drawAt(G, linePoints(300, 300, 420, 300));
  const t0 = G.state().time;
  G.step(60, 1 / 60);
  const slowDelta = G.state().time - t0;
  check(Math.abs(slowDelta - 0.25) < 0.002, `pending drawing slows time to 0.25 (got ${slowDelta.toFixed(4)})`);
  G.step(190, 1 / 60);
  const t1 = G.state().time;
  G.step(10, 1 / 60);
  const normalDelta = G.state().time - t1;
  check(Math.abs(normalDelta - 10 / 60) < 0.002, `after 4 seconds time returns to normal (got ${normalDelta.toFixed(4)})`);
  check(G.state().pending !== null, 'the drawing stays pending after the slow ends');
}

asserter.summary();
