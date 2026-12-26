'use strict';

// Checks for focus slowdown, hit stop, replay with slowed steps, and ?fx=off.
const { loadGame } = require('./helpers/harness.js');
const { makeAsserter } = require('./helpers/assert.js');

const STEP_MS = 16.67;
const DT = STEP_MS / 1000;
const asserter = makeAsserter('fx');
const check = (condition, message) => asserter.ok(condition, message);
const near = (a, b, tolerance, message) => asserter.near(a, b, tolerance, message);

function fxGame(search = '?ai=off&fx=on') {
  return loadGame({ search, templates: 'synthetic' });
}

function startStroke(G) {
  G.pointer('pointerdown', 300, 300);
  G.pointer('pointermove', 340, 300);
  G.pointer('pointermove', 380, 300);
}

function testFocusCredit() {
  const G = fxGame();
  const config = G.run('CONFIG');
  check(G.run('game.fx !== null'), 'fx is created without ?fx=off');
  near(G.run('game.focusCredit'), config.focus.max, 1e-9, 'focus starts full');

  startStroke(G);
  check(G.run('game.drawing.isGestureActive()') === true, 'drawing reports an active gesture');

  for (let i = 0; i < 5; i++) G.frame(STEP_MS);
  const state = G.state();
  check(state.focus.slow === true, `focus slows the simulation while drawing (got ${JSON.stringify(state.focus)})`);
  check(state.focus.credit < config.focus.max, `focus credit drains while drawing (got ${state.focus.credit})`);
  near(G.run('game.sim.time'), DT * config.focus.slowFactor * 4, 1e-6, 'simulation advances at the slow factor');
  check(G.canvas.style.transform === '' || G.canvas.style.transform === undefined, 'shake offset stays zero while drawing');

  // Drain the whole credit; then the simulation runs at normal speed again.
  for (let i = 0; i < 120; i++) G.frame(STEP_MS);
  near(G.run('game.focusCredit'), 0, 1e-9, 'focus credit empties after enough drawing');
  const beforeTime = G.run('game.sim.time');
  G.frame(STEP_MS);
  const afterTime = G.run('game.sim.time');
  near(afterTime - beforeTime, DT, 1e-6, 'simulation runs at normal speed when credit is empty');

  // Outside drawing the credit refills at refillPerSecond.
  G.run('game.drawing.clear()');
  const creditBefore = G.run('game.focusCredit');
  for (let i = 0; i < 10; i++) G.frame(STEP_MS);
  const creditAfter = G.run('game.focusCredit');
  near(creditAfter - creditBefore, DT * config.focus.refillPerSecond * 10, 1e-6, 'focus refills outside drawing');
  check(G.state().focus.slow === false, 'focus slowdown stops after drawing ends');

  // No slowdown after the round ends.
  const ended = fxGame();
  ended.run('game.sim.phase = "ended"');
  startStroke(ended);
  ended.frame(STEP_MS);
  check(ended.state().focus.slow === false, 'no slowdown after the round ends');
}

function testHitStop() {
  const G = fxGame();
  G.frame(STEP_MS);
  G.run('game.handleEvents([{ type: "fighter_hurt", side: "blue", hp: 90, amount: 10, x: 200, y: 380 }], 0.01667)');
  check(G.run('game.fx.counts().bursts') === 1, 'a light hit spawns one burst');
  check(G.run('game.fx.counts().drops') > 0, 'a light hit spawns ink drops');
  check(G.run('game.sim.tick') >= 1, 'simulation ran before the hit stop');

  const frozenTick = G.run('game.sim.tick');
  let frozen = 0;
  while (G.run('game.sim.tick') === frozenTick && frozen < 10) {
    G.frame(STEP_MS);
    frozen++;
  }
  check(frozen >= 2 && frozen <= 4, `tick stays frozen during the light hit stop (frozen ${frozen} frames)`);
  check(G.run('game.sim.tick') === frozenTick + 1, 'tick advances again after the hit stop');

  // A projectile hit uses the heavy hit stop and must not repeat the impact for its fighter_hurt.
  const heavy = fxGame();
  heavy.frame(STEP_MS);
  const burstsBefore = heavy.run('game.fx.counts().bursts');
  heavy.run('game.handleEvents([{ type: "projectile_hit", projectileId: 1, side: "red", target: "fighter", targetId: "blue", x: 300, damage: 10, broken: false, absorbed: false }, { type: "fighter_hurt", side: "blue", hp: 90, amount: 10, x: 200, y: 380 }], 0.01667)');
  check(heavy.run('game.fx.counts().bursts') === burstsBefore + 1, 'one projectile hit makes one impact, not two');

  // fx=off disables the effects and the hit stop together.
  const off = loadGame({ search: '?ai=off&fx=off', templates: 'synthetic' });
  check(off.run('game.fx === null'), '?fx=off disables fx');
  off.frame(STEP_MS);
  off.run('game.handleEvents([{ type: "fighter_hurt", side: "blue", hp: 90, amount: 10, x: 200, y: 380 }], 0.01667)');
  const tickBefore = off.run('game.sim.tick');
  off.frame(STEP_MS);
  check(off.run('game.sim.tick') === tickBefore + 1, 'no hit stop with ?fx=off');
}

function testDrawingWithoutFxOff() {
  const G = loadGame({ search: '?ai=off&fx=off', templates: 'synthetic' });
  startStroke(G);
  for (let i = 0; i < 4; i++) G.frame(STEP_MS);
  near(G.run('game.sim.time'), DT * 3, 1e-6, '?fx=off keeps normal simulation speed while drawing');
  check(G.state().focus.slow === false, '?fx=off disables the focus slowdown');
}

function testReplayWithSlowdown() {
  const G = fxGame();
  G.run('window.__debug.startRecording()');
  startStroke(G);
  for (let i = 0; i < 20; i++) G.frame(STEP_MS);
  G.pointer('pointerup', 380, 300);
  for (let i = 0; i < 20; i++) G.frame(STEP_MS);

  const recording = G.run('window.__debug.exportReplay()');
  check(Array.isArray(recording.steps) && recording.steps.length > 0, 'recording has steps');
  const slowed = recording.steps.some((step) => step[0] > 0 && Math.abs(step[0] - DT) > 1e-9);
  check(slowed, 'recording contains slowed step times');
  const digest = G.run('game.sim.digest()');
  const replayed = G.run(`Replayer.replay(${JSON.stringify(recording)}).digest`);
  check(replayed === digest, `replay of slowed steps matches the live digest (${replayed} vs ${digest})`);
}

function main() {
  testFocusCredit();
  testHitStop();
  testDrawingWithoutFxOff();
  testReplayWithSlowdown();
  asserter.summary();
}

main();
