'use strict';

// Confusion matrix per ink for the unified gesture dictionary. Every element
// has 20 correct and 20 wrong samples in tests/gestures/*.json, with fixed
// jitter. Any off-diagonal result fails the test. Also checks that the
// classifier looks only at the chosen ink, and that a slash with nothing in its
// way stays a gray "no target" ghost with no cost.
const fs = require('fs');
const path = require('path');
const { loadStage } = require('./helpers/stage-harness.js');
const { makeAsserter } = require('./helpers/assert.js');

const asserter = makeAsserter('gestures');
const check = (condition, message) => asserter.ok(condition, message);
const DIR = path.join(__dirname, 'gestures');

const FILES = ['shield', 'rock', 'slash', 'strike', 'bridge', 'wall'];
const INK_OF = {
  shield: 'magic', rock: 'magic', slash: 'magic', strike: 'magic',
  bridge: 'env', wall: 'env',
};
const BY_INK = {
  magic: ['shield', 'rock', 'slash', 'strike'],
  env: ['bridge', 'wall'],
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

asserter.summary();
