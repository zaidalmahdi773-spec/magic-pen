'use strict';

// Headless checks for the pure simulation, commands/events, replay, controllers, renderer, and fixed step.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { makeAsserter } = require('./helpers/assert.js');
const { makeCtxMock } = require('./helpers/harness.js');

const ROOT = path.resolve(__dirname, '..');
const SIM_FILES = ['config.js', 'items.js', 'fighter.js', 'ink.js', 'world.js', 'projectile.js', 'rng.js', 'simulation.js', 'replay.js'];
const GOLDEN_FILE = path.join(__dirname, 'golden', 'golden.json');
const HEX16 = /^[0-9a-f]{16}$/;

const asserter = makeAsserter('sim');
const check = (condition, message) => asserter.ok(condition, message);
const eq = (a, b, message) => asserter.eq(a, b, message);
const near = (a, b, tolerance, message) => asserter.near(a, b, tolerance, message);

function hasOwn(object, key) {
  return Object.prototype.hasOwnProperty.call(object, key);
}

function readFile(file) {
  return fs.readFileSync(path.join(ROOT, file), 'utf8');
}

function createSimContext(options = {}) {
  const sandbox = { console, Math };
  vm.createContext(sandbox);
  let replaced = false;
  for (const file of SIM_FILES) {
    let code = readFile(file);
    if (file === 'config.js' && typeof options.configTransform === 'function') {
      const original = code;
      code = options.configTransform(code);
      if (code !== original) replaced = true;
    }
    vm.runInContext(code, sandbox, { filename: file });
  }
  const api = vm.runInContext(
    '({ CONFIG, ITEM_DEFS, Simulation, FixedStepper, Recorder, Replayer, Rng, Fighter, ProjectileSystem, ItemWorld })',
    sandbox,
  );
  api.sandbox = sandbox;
  api.replaced = replaced;
  api.run = (code) => vm.runInContext(code, sandbox);
  return api;
}

function legacyTransform(code) {
  return code.replace('rangedEnabled: true', 'rangedEnabled: false');
}

function runRound(ctx, stepSec = 0.01667, commandsByStep = {}) {
  const sim = new ctx.Simulation({ seed: ctx.CONFIG.sim.seed, firstStriker: 'blue' });
  const events = [];
  const digests = [];
  let allArrays = true;
  let frames = 0;
  let first = true;
  const maxFrames = Math.ceil(60 / stepSec) + 100;
  while (sim.phase === 'running' && frames < maxFrames) {
    const dt = first ? 0 : Math.min(stepSec, ctx.CONFIG.maxDeltaTime);
    first = false;
    const commands = commandsByStep[frames] || [];
    const stepEvents = sim.step(dt, commands);
    allArrays = allArrays && Array.isArray(stepEvents);
    if (Array.isArray(stepEvents)) events.push(...stepEvents);
    digests.push(sim.digest());
    frames += 1;
  }
  return { sim, events, digests, frames, allArrays };
}

function findFirstIndex(events, type, side = null) {
  return events.findIndex((event) => event.type === type && (side === null || event.side === side));
}

function validateEvent(event) {
  if (!event || typeof event !== 'object') return check(false, `event is an object (got ${JSON.stringify(event)})`);
  const type = event.type;
  if (type === 'round_start') {
    return check(
      Number.isInteger(event.roundNumber) && event.roundNumber >= 1 && (event.firstStriker === 'blue' || event.firstStriker === 'red'),
      `round_start has roundNumber and firstStriker (got ${JSON.stringify(event)})`,
    );
  }
  if (type === 'place_result') {
    return check(
      (event.side === 'blue' || event.side === 'red') &&
        typeof event.label === 'string' &&
        typeof event.ok === 'boolean' &&
        (event.reason === null || typeof event.reason === 'string') &&
        (event.itemId === null || Number.isInteger(event.itemId)) &&
        (event.displayName === null || typeof event.displayName === 'string') &&
        Number.isFinite(event.x) && Number.isFinite(event.y) && hasOwn(event, 'meta'),
      `place_result has the agreed fields (got ${JSON.stringify(event)})`,
    );
  }
  if (type === 'command_rejected') {
    return check(
      typeof event.reason === 'string' &&
        (event.side === null || event.side === 'blue' || event.side === 'red') &&
        (event.commandType === null || typeof event.commandType === 'string'),
      `command_rejected has reason/side/commandType (got ${JSON.stringify(event)})`,
    );
  }
  if (type === 'charge_start') {
    return check(
      (event.side === 'blue' || event.side === 'red') && Number.isFinite(event.x) && Number.isFinite(event.y),
      `charge_start has side/x/y (got ${JSON.stringify(event)})`,
    );
  }
  if (type === 'shot_fired') {
    return check(
      (event.side === 'blue' || event.side === 'red') &&
        Number.isInteger(event.projectileId) &&
        Number.isFinite(event.x) && Number.isFinite(event.y) &&
        (event.dir === 1 || event.dir === -1) && Number.isFinite(event.damage),
      `shot_fired has side/projectileId/x/y/dir/damage (got ${JSON.stringify(event)})`,
    );
  }
  if (type === 'projectile_hit') {
    return check(
      Number.isInteger(event.projectileId) &&
        (event.side === 'blue' || event.side === 'red') &&
        (event.target === 'fighter' || event.target === 'barrier') &&
        (event.targetId === 'blue' || event.targetId === 'red' || Number.isInteger(event.targetId)) &&
        Number.isFinite(event.x) && Number.isFinite(event.damage) && typeof event.broken === 'boolean',
      `projectile_hit has projectileId/side/target/targetId/x/damage/broken (got ${JSON.stringify(event)})`,
    );
  }
  if (type === 'item_hit') {
    return check(
      (event.source === 'projectile' || event.source === 'melee') &&
        Number.isInteger(event.itemId) &&
        (event.side === 'blue' || event.side === 'red') &&
        typeof event.hit === 'boolean' && typeof event.broken === 'boolean',
      `item_hit has source/itemId/side/hit/broken (got ${JSON.stringify(event)})`,
    );
  }
  if (type === 'fighter_hurt') {
    return check(
      (event.side === 'blue' || event.side === 'red') &&
        Number.isFinite(event.hp) && Number.isFinite(event.amount) && event.amount > 0 &&
        Number.isFinite(event.x) && Number.isFinite(event.y),
      `fighter_hurt has side/hp/amount/x/y (got ${JSON.stringify(event)})`,
    );
  }
  if (type === 'fighter_died') {
    return check(
      (event.side === 'blue' || event.side === 'red') && Number.isFinite(event.x) && Number.isFinite(event.y),
      `fighter_died has side/x/y (got ${JSON.stringify(event)})`,
    );
  }
  if (type === 'equipment_equip') {
    return check(
      (event.side === 'blue' || event.side === 'red') &&
        (event.slot === 'weapon' || event.slot === 'offhand') &&
        typeof event.itemType === 'string' && Number.isInteger(event.durability) && typeof event.refreshed === 'boolean',
      `equipment_equip has side/slot/itemType/durability/refreshed (got ${JSON.stringify(event)})`,
    );
  }
  if (type === 'equipment_absorb') {
    return check(
      (event.side === 'blue' || event.side === 'red') && event.slot === 'offhand' &&
        typeof event.itemType === 'string' && Number.isInteger(event.durability) &&
        typeof event.broken === 'boolean' && (event.source === 'melee' || event.source === 'projectile' || event.source === null),
      `equipment_absorb has side/slot/itemType/durability/broken/source (got ${JSON.stringify(event)})`,
    );
  }
  if (type === 'equipment_use') {
    return check(
      (event.side === 'blue' || event.side === 'red') && event.slot === 'weapon' &&
        typeof event.itemType === 'string' && Number.isInteger(event.durability) && typeof event.broken === 'boolean',
      `equipment_use has side/slot/itemType/durability/broken (got ${JSON.stringify(event)})`,
    );
  }
  if (type === 'equipment_end') {
    return check(
      (event.side === 'blue' || event.side === 'red') &&
        (event.slot === 'weapon' || event.slot === 'offhand') &&
        typeof event.itemType === 'string' && (event.reason === 'expired' || event.reason === 'broken'),
      `equipment_end has side/slot/itemType/reason (got ${JSON.stringify(event)})`,
    );
  }
  if (type === 'round_end') {
    return check(
      (event.winner === 'blue' || event.winner === 'red') && (event.reason === 'ko' || event.reason === 'double_ko'),
      `round_end has winner/reason (got ${JSON.stringify(event)})`,
    );
  }
  return check(false, `unknown event type: ${String(type)}`);
}

function testNoDomAndGoldenRound() {
  const ctx = createSimContext();
  check(ctx.run('typeof document') === 'undefined', 'sim context has no document');
  check(ctx.run('typeof window') === 'undefined', 'sim context has no window');
  check(ctx.run('typeof canvas') === 'undefined' && ctx.run('typeof ctx') === 'undefined', 'sim context has no canvas/ctx');
  check(ctx.run('typeof drawStickFigure') === 'undefined' && ctx.run('typeof DrawingInput') === 'undefined', 'sim context has no drawing/rendering scripts');
  check(ctx.CONFIG.combat.rangedEnabled === true, 'default context has rangedEnabled=true');

  const golden = JSON.parse(fs.readFileSync(GOLDEN_FILE, 'utf8'));
  const legacyCtx = createSimContext({ configTransform: legacyTransform });
  check(legacyCtx.replaced && legacyCtx.CONFIG.combat.rangedEnabled === false, 'legacy config transform applied rangedEnabled=false');

  const cases = [
    { label: 'S1-legacy', ctx: legacyCtx, scenario: 'S1-legacy' },
    { label: 'S2-ranged', ctx, scenario: 'S2-ranged' },
  ];
  for (const entry of cases) {
    const expected = golden.scenarios[entry.scenario].steps.find((step) => step.stepMs === 16.67).rounds[0];
    const { sim, events, frames, allArrays } = runRound(entry.ctx, 0.01667);
    check(allArrays, `${entry.label}: every step returns an events array`);
    check(sim.phase === 'ended', `${entry.label}: simulation round ended (frames=${frames})`);
    check(sim.winner === expected.winner, `${entry.label}: winner matches golden (${sim.winner} vs ${expected.winner})`);
    check(sim.fighters.blue.hp === expected.hp.blue && sim.fighters.red.hp === expected.hp.red, `${entry.label}: hp matches golden (${sim.fighters.blue.hp}/${sim.fighters.red.hp})`);
    near(sim.time, expected.durationSec, 1e-9, `${entry.label}: duration matches golden (${sim.time} vs ${expected.durationSec})`);
    check(events[0] && events[0].type === 'round_start' && events[0].roundNumber === 1 && events[0].firstStriker === 'blue', `${entry.label}: first step starts with round_start`);
    check(events[events.length - 1] && events[events.length - 1].type === 'round_end' && events[events.length - 1].winner === expected.winner, `${entry.label}: last event is round_end`);
    check(sim.tick === frames, `${entry.label}: tick counts executed running steps (${sim.tick} vs ${frames})`);
  }

  const ranged = runRound(ctx, 0.01667);
  for (const event of ranged.events) validateEvent(event);
  const firstRoundStart = ranged.events.findIndex((event) => event.type === 'round_start');
  const firstChargeBlue = findFirstIndex(ranged.events, 'charge_start', 'blue');
  const firstChargeRed = findFirstIndex(ranged.events, 'charge_start', 'red');
  const firstShotBlue = findFirstIndex(ranged.events, 'shot_fired', 'blue');
  const firstShotRed = findFirstIndex(ranged.events, 'shot_fired', 'red');
  const firstProjectileBlue = findFirstIndex(ranged.events, 'projectile_hit', 'blue');
  const firstProjectileRed = findFirstIndex(ranged.events, 'projectile_hit', 'red');
  const firstHurtBlue = findFirstIndex(ranged.events, 'fighter_hurt', 'blue');
  const firstHurtRed = findFirstIndex(ranged.events, 'fighter_hurt', 'red');
  const firstDied = ranged.events.findIndex((event) => event.type === 'fighter_died');
  const roundEnd = ranged.events.findIndex((event) => event.type === 'round_end');
  check(firstRoundStart === 0, 'ranged events start with round_start');
  check(firstChargeBlue >= 0 && firstChargeRed > firstChargeBlue, 'both fighters emit charge_start (blue then red)');
  check(firstShotBlue > firstChargeRed && firstShotRed > firstShotBlue, 'both fighters emit shot_fired after charging (blue then red)');
  check(firstProjectileBlue > firstShotRed && firstProjectileRed > firstProjectileBlue, 'both projectile_hit events follow shots (blue then red)');
  check(firstHurtBlue > firstProjectileRed && firstHurtRed > firstHurtBlue, 'both fighter_hurt events follow projectile hits (blue then red)');
  check(firstDied > firstHurtRed && roundEnd > firstDied, 'fighter_died and round_end come after hurts');
  const hurts = ranged.events.filter((event) => event.type === 'fighter_hurt');
  check(hurts.some((event) => event.side === 'blue') && hurts.some((event) => event.side === 'red'), 'ranged round produces hurts for both sides');
  check(ranged.events.some((event) => event.type === 'fighter_died') && ranged.events.some((event) => event.type === 'round_end'), 'ranged round produces death and round_end events');
}

function testCommandsAndEvents() {
  const ctx = createSimContext();
  const sim = new ctx.Simulation({ seed: 1, firstStriker: 'blue' });
  const wallMeta = { tag: 'first-wall', nested: { ok: true } };
  const events = sim.step(0, [
    { type: 'place', side: 'blue', item: 'wall', x: 450, y: 300, meta: wallMeta },
    { type: 'place', side: 'blue', item: 'wall', x: 500, y: 300 },
    { type: 'place', side: 'blue', item: 'sword', x: 200, y: 200 },
    { type: 'place', side: 'blue', item: 'shield', x: 350, y: 200 },
  ]);
  for (const event of events) validateEvent(event);
  const results = events.filter((event) => event.type === 'place_result');
  check(results.length === 4, `four place_result events returned (got ${results.length})`);
  const [wallOk, wallCooldown, swordOk, shieldNoInk] = results;
  check(wallOk && wallOk.ok === true && wallOk.reason === null && wallOk.itemId === 1 && wallOk.displayName === 'جدار', 'wall placement succeeds with id and displayName');
  check(wallOk && wallOk.side === 'blue' && wallOk.label === 'wall' && wallOk.x === 450 && wallOk.y === 300, 'wall place_result echoes side/label/x/y');
  eq(wallOk.meta, wallMeta, 'place_result returns command meta');
  check(wallCooldown && wallCooldown.ok === false && wallCooldown.reason === 'cooldown' && wallCooldown.itemId === null && wallCooldown.displayName === 'جدار', 'second wall is rejected with cooldown');
  check(swordOk && swordOk.ok === true && swordOk.itemId === null && swordOk.equipped === true && swordOk.displayName === 'سيف', 'sword placement equips after wall');
  check(shieldNoInk && shieldNoInk.ok === false && shieldNoInk.reason === 'no_ink' && shieldNoInk.displayName === 'درع' && shieldNoInk.itemId === null, 'shield placement fails with no_ink');
  check(sim.world.items.length === 1, `only the wall is a world item after the command batch (got ${sim.world.items.length})`);
  check(sim.world.items.some((item) => item.type === 'wall'), 'world contains the wall');
  check(sim.fighters.blue.equipment.weapon && sim.fighters.blue.equipment.weapon.type === 'sword', 'blue fighter has the sword equipped');
  near(sim.inks.blue.value, 10, 1e-9, 'ink spent by successful placements (60 - 30 - 20 = 10)');

  const blockedSim = new ctx.Simulation({ seed: 1 });
  const blockedEvents = blockedSim.step(0, [{ type: 'place', side: 'blue', item: 'wall', x: 100, y: 300 }]);
  const blocked = blockedEvents.find((event) => event.type === 'place_result');
  check(blocked && blocked.ok === false && blocked.reason === 'blocked' && blocked.displayName === 'جدار' && blocked.itemId === null, 'wall over a fighter fails with blocked');

  const unknownSim = new ctx.Simulation({ seed: 1 });
  const unknownEvents = unknownSim.step(0, [{ type: 'place', side: 'blue', item: 'dragon', x: 450, y: 200 }]);
  const unknown = unknownEvents.find((event) => event.type === 'place_result');
  check(unknown && unknown.ok === false && unknown.reason === 'unknown_item' && unknown.displayName === null && unknown.itemId === null && unknown.label === 'dragon', 'unknown item label returns place_result unknown_item');

  const badInputs = [
    { input: null, reason: 'invalid_command' },
    { input: 5, reason: 'invalid_command' },
    { input: {}, reason: 'unknown_command' },
    { input: { type: 'place', side: 'blue', item: 'wall', x: NaN, y: 200 }, reason: 'invalid_command' },
    { input: { type: 'place', side: 'green', item: 'wall', x: 450, y: 200 }, reason: 'invalid_command' },
    { input: { type: 'dance', side: 'blue' }, reason: 'unknown_command' },
  ];
  for (let i = 0; i < badInputs.length; i++) {
    const badSim = new ctx.Simulation({ seed: 1 });
    let error = null;
    let badEvents = null;
    try {
      badEvents = badSim.step(0, [badInputs[i].input]);
    } catch (caught) {
      error = caught;
    }
    check(error === null, `corrupt command #${i} never throws (${error && error.message})`);
    const rejected = Array.isArray(badEvents) ? badEvents.find((event) => event.type === 'command_rejected') : null;
    check(rejected && rejected.reason === badInputs[i].reason, `corrupt command #${i} rejects with ${badInputs[i].reason} (got ${rejected && rejected.reason})`);
  }
  const nullCommandsSim = new ctx.Simulation({ seed: 1 });
  let nullError = null;
  try {
    nullCommandsSim.step(0, null);
  } catch (caught) {
    nullError = caught;
  }
  check(nullError === null, 'step with non-array commands does not throw');

  const overSim = new ctx.Simulation({ seed: 1 });
  overSim.fighters.red.state = 'dead';
  const endEvents = overSim.step(0, []);
  check(endEvents.some((event) => event.type === 'round_end' && event.winner === 'blue'), 'forced death ends the round');
  check(overSim.phase === 'ended' && overSim.winner === 'blue', 'phase/winner updated at round end');
  const tickBefore = overSim.tick;
  const timeBefore = overSim.time;
  const overEvents = overSim.step(0.01, [{ type: 'place', side: 'blue', item: 'wall', x: 450, y: 300 }]);
  const overRejected = overEvents.find((event) => event.type === 'command_rejected');
  check(overRejected && overRejected.reason === 'round_over', 'command after round end is rejected with round_over');
  check(!overEvents.some((event) => event.type === 'place_result'), 'round_over command does not place an item');
  check(overSim.world.items.length === 0, 'world stays empty after round_over command');
  check(overSim.tick === tickBefore && overSim.time === timeBefore, 'ended round does not advance time/tick');
}

function scriptedDigests(ctx, seed, commandsByStep, steps) {
  const sim = new ctx.Simulation({ seed, firstStriker: 'blue' });
  const digests = [];
  for (let i = 0; i < steps; i++) {
    const commands = commandsByStep[i] || [];
    sim.step(i === 0 ? 0 : 0.01667, commands);
    digests.push(sim.digest());
  }
  return digests;
}

function testDeterminismAndReplay() {
  const ctx = createSimContext();
  const commands = {
    0: [{ type: 'place', side: 'blue', item: 'wall', x: 300, y: 200, meta: { note: 'wall' } }],
    60: [{ type: 'place', side: 'blue', item: 'sword', x: 200, y: 200 }],
    120: [{ type: 'place', side: 'blue', item: 'shield', x: 650, y: 200 }],
  };
  const first = scriptedDigests(ctx, 123, commands, 180);
  const second = scriptedDigests(ctx, 123, commands, 180);
  eq(first, second, 'same seed and commands produce identical digests after every step');
  check(first.every((digest) => HEX16.test(digest)), 'digest is always 16 lowercase hex characters');
  const modified = JSON.parse(JSON.stringify(commands));
  modified[0][0].x = 500;
  const changed = scriptedDigests(ctx, 123, modified, 180);
  check(first.some((digest, index) => digest !== changed[index]), 'changing one command changes the digest');

  // Recorder/Replayer round with commands.
  const sim = new ctx.Simulation({ seed: 7, firstStriker: 'blue' });
  const recorder = new ctx.Recorder(sim);
  const originalDigests = [];
  const maxSteps = 5000;
  let recFrames = 0;
  while (sim.phase === 'running' && recFrames < maxSteps) {
    const dt = recFrames === 0 ? 0 : 0.01667;
    let cmds = [];
    if (recFrames === 0) cmds = [{ type: 'place', side: 'blue', item: 'wall', x: 300, y: 200, meta: { recognition: { label: 'wall' }, bounds: { centerX: 300, minY: 120 } } }];
    else if (recFrames === 60) cmds = [{ type: 'place', side: 'blue', item: 'sword', x: 200, y: 200, meta: { tag: 's' } }];
    else if (recFrames === 120) cmds = [{ type: 'place', side: 'blue', item: 'shield', x: 650, y: 200, meta: { tag: 'h' } }];
    recorder.record(dt, cmds);
    sim.step(dt, cmds);
    originalDigests.push(sim.digest());
    recFrames += 1;
  }
  check(sim.phase === 'ended', `recorded round finished (steps=${recFrames})`);
  const recording = recorder.toJSON();
  check(recording.version === 1, 'recording version is 1');
  check(recording.seed === 7 && recording.firstStriker === 'blue' && recording.roundNumber === 1, 'recording stores seed/firstStriker/roundNumber');
  check(typeof recording.configHash === 'string' && recording.configHash.length > 0, 'recording stores configHash');
  check(recording.steps.length === recFrames, `recording stores every step (${recording.steps.length} vs ${recFrames})`);
  check(recording.steps[0][1].length === 1 && !hasOwn(recording.steps[0][1][0], 'meta'), 'recorded commands omit meta');
  check(recording.steps[0][1][0].type === 'place' && recording.steps[0][1][0].x === 300, 'recorded commands keep placement fields');
  check(sim.digest() !== null && originalDigests[originalDigests.length - 1] === sim.digest(), 'original final digest matches recorded run');

  const jsonRoundTrip = JSON.parse(JSON.stringify(recording));
  const replayDigests = [];
  let onStepCalls = 0;
  let stepEventsValid = true;
  const replay = ctx.Replayer.replay(jsonRoundTrip, {
    onStep(index, replaySim, events) {
      onStepCalls += 1;
      stepEventsValid = stepEventsValid && Array.isArray(events);
      check(index === onStepCalls - 1, `onStep index is sequential (${index})`);
      replayDigests.push(replaySim.digest());
    },
  });
  check(onStepCalls === recording.steps.length, `onStep called once per step (${onStepCalls})`);
  check(stepEventsValid, 'onStep receives an events array');
  eq(replayDigests, originalDigests, 'replayed digests match at every step');
  check(replay.digest === originalDigests[originalDigests.length - 1], 'replay final digest matches original');
  check(replay.steps === recording.steps.length, 'replay reports executed step count');
  eq(replay.finalSnapshot, sim.snapshot(), 'replay finalSnapshot matches original snapshot');

  const tampered = JSON.parse(JSON.stringify(recording));
  tampered.configHash = '00000000';
  let tamperError = null;
  try {
    ctx.Replayer.replay(tampered, {});
  } catch (error) {
    tamperError = error;
  }
  check(tamperError !== null && /configHash/i.test(tamperError.message), `tampered configHash throws a clear error (${tamperError && tamperError.message})`);

  const otherCtx = createSimContext({
    configTransform: (code) => code.replace('seed: 1', 'seed: 2'),
  });
  check(otherCtx.replaced, 'config copy transform for hash mismatch applied');
  let configError = null;
  try {
    otherCtx.Replayer.replay(jsonRoundTrip, {});
  } catch (error) {
    configError = error;
  }
  check(configError !== null && /configHash/i.test(configError.message), `different config text causes Replayer hash error (${configError && configError.message})`);
}

function runFixedToTick(ctx, frameMs, targetTick, commands) {
  const sim = new ctx.Simulation({ seed: 1, firstStriker: 'blue' });
  const stepper = new ctx.FixedStepper(sim, 1 / 60, ctx.CONFIG.sim.maxStepsPerFrame);
  const frameSec = frameMs / 1000;
  const scale = ctx.run('FixedStepper.SCALE');
  let frames = 0;
  let guard = 0;
  let sent = false;
  while (sim.tick < targetTick && guard < 200000) {
    guard += 1;
    const cmds = sent ? [] : commands;
    sent = true;
    const dt = Math.min(frameSec, ctx.CONFIG.sim.maxFrameTime);
    const wouldStep = Math.floor((stepper.accumulator + Math.round((dt / stepper.step) * scale)) / scale);
    const capped = Math.min(wouldStep, stepper.maxSteps);
    if (sim.tick + capped > targetTick) {
      const needed = targetTick - sim.tick;
      const units = needed * scale - stepper.accumulator;
      const partialDt = (units / scale) * stepper.step;
      stepper.advance(partialDt, cmds);
    } else {
      stepper.advance(frameSec, cmds);
    }
    frames += 1;
    if (sim.tick === targetTick) break;
  }
  return { sim, stepper, frames };
}

function testFixedStep() {
  const ctx = createSimContext();
  const frameSizes = [16.67, 33.33, 6.94, 50, 100];
  // Commands are scheduled on simulation tick 1 for every frame length.
  const commands = [
    { type: 'place', side: 'blue', item: 'wall', x: 300, y: 200 },
    { type: 'place', side: 'blue', item: 'sword', x: 200, y: 200 },
  ];

  const directSim = new ctx.Simulation({ seed: ctx.CONFIG.sim.seed, firstStriker: 'blue' });
  for (let i = 0; i < 300; i++) directSim.step(1 / 60, i === 0 ? commands : []);
  const directDigest = directSim.digest();

  const digests = [];
  const roundResults = [];
  for (const frameMs of frameSizes) {
    const reached = runFixedToTick(ctx, frameMs, 300, commands);
    check(reached.sim.tick === 300, `fixed step ${frameMs}ms reaches tick 300 exactly (got ${reached.sim.tick})`);
    const digest = reached.sim.digest();
    check(HEX16.test(digest), `fixed step ${frameMs}ms digest format valid`);
    digests.push(digest);
    check(digest === directDigest, `fixed step ${frameMs}ms digest at tick 300 matches direct simulation`);

    const sim = new ctx.Simulation({ seed: 1, firstStriker: 'blue' });
    const stepper = new ctx.FixedStepper(sim, 1 / 60, ctx.CONFIG.sim.maxStepsPerFrame);
    let frames = 0;
    let sent = false;
    while (sim.phase === 'running' && frames < 200000) {
      const cmds = sent ? [] : commands;
      sent = true;
      stepper.advance(frameMs / 1000, cmds);
      frames += 1;
    }
    check(sim.phase === 'ended', `fixed step ${frameMs}ms full round ends (frames=${frames})`);
    roundResults.push({
      frameMs,
      winner: sim.winner,
      hp: { blue: sim.fighters.blue.hp, red: sim.fighters.red.hp },
      tick: sim.tick,
      time: sim.time,
    });
  }
  check(digests.every((digest) => digest === digests[0]), 'fixed step digest at tick 300 is identical for all frame lengths');
  for (let i = 1; i < roundResults.length; i++) {
    check(roundResults[i].winner === roundResults[0].winner, `fixed step ${roundResults[i].frameMs}ms winner matches (${roundResults[i].winner} vs ${roundResults[0].winner})`);
    eq(roundResults[i].hp, roundResults[0].hp, `fixed step ${roundResults[i].frameMs}ms hp matches`);
    check(roundResults[i].tick === roundResults[0].tick, `fixed step ${roundResults[i].frameMs}ms final tick matches (${roundResults[i].tick} vs ${roundResults[0].tick})`);
    near(roundResults[i].time, roundResults[0].time, 1e-9, `fixed step ${roundResults[i].frameMs}ms final time matches`);
  }

  // Pending commands wait for the first executed step, and maxSteps caps a batch.
  const pendingSim = new ctx.Simulation({ seed: 1 });
  const pendingStepper = new ctx.FixedStepper(pendingSim, 1 / 60, 10);
  const firstAdvance = pendingStepper.advance(0.001, [{ type: 'place', side: 'blue', item: 'wall', x: 300, y: 200 }]);
  check(firstAdvance.steps === 0 && firstAdvance.events.length === 0, 'small frame executes no step');
  check(pendingStepper.pendingCommands.length === 1, 'commands stay pending when no step executes');
  const secondAdvance = pendingStepper.advance(0.02, []);
  check(secondAdvance.steps === 1, `next frame executes one step (got ${secondAdvance.steps})`);
  check(secondAdvance.events.some((event) => event.type === 'place_result' && event.ok === true), 'pending command applies on first executed step');
  check(pendingSim.world.items.length === 1 && pendingSim.world.items[0].type === 'wall', 'pending command placed exactly one wall');
  check(pendingStepper.pendingCommands.length === 0, 'pending commands cleared after execution');
  check(Number.isInteger(pendingStepper.accumulator), 'fixed stepper accumulator is an integer');

  const capSim = new ctx.Simulation({ seed: 1 });
  const capStepper = new ctx.FixedStepper(capSim, 1 / 60, 2);
  const capped = capStepper.advance(0.1, []);
  check(capped.steps === 2 && capSim.tick === 2, `maxSteps caps a batch (steps=${capped.steps}, tick=${capSim.tick})`);
  const rest = capStepper.advance(0, []);
  check(rest.steps === 2 && capSim.tick === 4, `leftover accumulator advances on next frame (steps=${rest.steps}, tick=${capSim.tick})`);
}

function testGetView() {
  const ctx = createSimContext();
  const sim = new ctx.Simulation({ seed: 1 });
  sim.step(0, [{ type: 'place', side: 'blue', item: 'wall', x: 450, y: 200 }]);
  const view = sim.getView('blue');
  let jsonText = null;
  let jsonError = null;
  try {
    jsonText = JSON.stringify(view);
  } catch (error) {
    jsonError = error;
  }
  check(jsonError === null && typeof jsonText === 'string' && jsonText.length > 0, 'getView is JSON-serializable');
  check(view.side === 'blue' && view.phase === 'running' && view.winner === null && view.tick === 1 && view.time === 0, 'getView top-level fields are present');
  for (const key of ['x', 'hp', 'state', 'facing', 'rangedCooldown', 'attackCooldown']) {
    check(hasOwn(view.self, key) && hasOwn(view.enemy, key), `getView self/enemy include ${key}`);
  }
  check(view.self.x === 100 && view.enemy.x === 800, 'getView self/enemy map blue to blue and red to red');
  check(view.ink.value === sim.inks.blue.value && view.ink.max === CONFIG_MAX(ctx), 'getView ink has value and max');
  check(view.items.length === 1, 'getView includes placed item');
  for (const key of ['id', 'type', 'owner', 'kind', 'x', 'y', 'width', 'height', 'durability', 'state']) {
    check(hasOwn(view.items[0], key), `getView item includes ${key}`);
  }
  check(view.cooldowns.wall > 0 && view.cooldowns.sword === 0 && view.cooldowns.shield === 0, 'getView cooldowns report remaining time per item type');
  for (const type of Object.keys(ctx.ITEM_DEFS)) {
    const def = view.itemDefs[type];
    check(
      Boolean(def) && ['cost', 'cooldown', 'kind', 'slot', 'width', 'height', 'durability'].every((key) => hasOwn(def, key)),
      `getView itemDefs.${type} has the agreed fields`,
    );
  }
  check(
    Boolean(view.config) && view.config.projectileSpeed === ctx.CONFIG.combat.projectileSpeed && view.config.projectileRadius === ctx.CONFIG.combat.projectileRadius,
    'getView exposes projectile config',
  );
  check(Boolean(view.self.equipment) && Boolean(view.enemy.equipment), 'getView fighters expose equipment info');

  const beforeDigest = sim.digest();
  const beforeHp = sim.fighters.blue.hp;
  view.self.hp = -999;
  view.enemy.x = -999;
  view.ink.value = -50;
  view.items[0].x = 9999;
  view.cooldowns.wall = 999;
  view.itemDefs.wall.cost = 999;
  view.items.push({ id: 999 });
  eq(sim.digest(), beforeDigest, 'mutating getView does not change digest');
  check(sim.fighters.blue.hp === beforeHp && sim.fighters.blue.x === 100, 'mutating getView does not change simulation state');

  const cooldownBefore = sim.getView('blue').cooldowns.wall;
  for (let i = 0; i < 30; i++) sim.step(1 / 60, []);
  const later = sim.getView('blue');
  check(later.cooldowns.wall < cooldownBefore, `cooldowns decrease with time (${later.cooldowns.wall} < ${cooldownBefore})`);
  check(later.tick === 31 && later.time > 0.49 && later.time < 0.51, 'getView time/tick advance with steps');
  const redView = sim.getView('red');
  check(redView.side === 'red' && redView.self.x === sim.fighters.red.x && redView.enemy.x === sim.fighters.blue.x, 'getView(red) swaps self and enemy');

  const projectileSim = new ctx.Simulation({ seed: 1 });
  let projectileFound = false;
  for (let i = 0; i < 300 && !projectileFound; i++) {
    projectileSim.step(1 / 60, []);
    const pv = projectileSim.getView('blue');
    if (pv.projectiles.length > 0) {
      projectileFound = true;
      for (const key of ['id', 'side', 'x', 'y', 'dir', 'state']) {
        check(hasOwn(pv.projectiles[0], key), `getView projectile includes ${key}`);
      }
    }
  }
  check(projectileFound, 'getView reports projectiles once fired');
}

function CONFIG_MAX(ctx) {
  return ctx.CONFIG.ink.max;
}

function testRng() {
  const ctx = createSimContext();
  const Rng = ctx.Rng;
  const r1 = new Rng(12345);
  const r2 = new Rng(12345);
  const seq1 = [];
  const seq2 = [];
  for (let i = 0; i < 60; i++) {
    const a = r1.next();
    const b = r2.next();
    seq1.push(a);
    seq2.push(b);
    check(a >= 0 && a < 1, `Rng.next in [0,1) (${a})`);
  }
  eq(seq1, seq2, 'Rng is deterministic for the same seed');
  check(seq1.some((value) => value !== 0) && seq1.some((value, i) => i > 0 && value !== seq1[0]), 'Rng sequence varies');

  const r3 = new Rng(12345);
  for (let i = 0; i < 100; i++) {
    const value = r3.int(10);
    check(Number.isInteger(value) && value >= 0 && value < 10, `Rng.int(10) in [0,10) (${value})`);
  }
  const r4 = new Rng(54321);
  for (let i = 0; i < 100; i++) {
    const value = r4.range(-2, 3);
    check(value >= -2 && value < 3, `Rng.range(-2,3) in range (${value})`);
    const picked = r4.pick(['a', 'b', 'c']);
    check(picked === 'a' || picked === 'b' || picked === 'c', `Rng.pick returns an array element (${picked})`);
  }
  const r5 = new Rng(999);
  let trueSeen = false;
  let falseSeen = false;
  for (let i = 0; i < 100; i++) {
    check(r5.chance(0) === false, 'Rng.chance(0) is always false');
    check(r5.chance(1) === true, 'Rng.chance(1) is always true');
    const value = r5.chance(0.5);
    if (value) trueSeen = true;
    else falseSeen = true;
  }
  check(trueSeen && falseSeen, 'Rng.chance(0.5) yields both outcomes over 100 calls');

  const ra = new Rng(1);
  const rb = new Rng(2);
  const aSeq = [];
  const bSeq = [];
  for (let i = 0; i < 12; i++) {
    aSeq.push(ra.next());
    bSeq.push(rb.next());
  }
  check(JSON.stringify(aSeq) !== JSON.stringify(bSeq), 'different seeds produce different sequences');

  const stateRng = new Rng(42);
  for (let i = 0; i < 7; i++) stateRng.next();
  const state = stateRng.getState();
  check(Number.isInteger(state), 'Rng.getState returns an integer');
  const next1 = stateRng.next();
  stateRng.setState(state);
  const next2 = stateRng.next();
  check(next1 === next2, 'Rng.setState resumes the same sequence');
  const restored = Rng.fromState(state);
  check(restored.next() === next1, 'Rng.fromState resumes the same sequence');
  const tail1 = [];
  const tail2 = [];
  for (let i = 0; i < 10; i++) {
    tail1.push(stateRng.next());
    tail2.push(restored.next());
  }
  eq(tail1, tail2, 'restored Rng continues identically');
}

function testControllers() {
  const sandbox = { console, Math };
  vm.createContext(sandbox);
  vm.runInContext(readFile('controllers.js'), sandbox, { filename: 'controllers.js' });
  const api = vm.runInContext('({ PlayerController, NullController, ScriptedController, HumanDrawController })', sandbox);

  const base = new api.PlayerController('blue');
  check(base.side === 'blue' && base.update(0.1, { time: 0 }) === undefined, 'PlayerController keeps side and no-op update');
  eq(base.drainCommands(), [], 'PlayerController drains no commands');

  const nullController = new api.NullController('red');
  nullController.update(0.1, { time: 5 });
  check(nullController.side === 'red', 'NullController keeps side');
  eq(nullController.drainCommands(), [], 'NullController emits no commands');

  const script = [
    { at: 0.5, command: { type: 'place', side: 'blue', item: 'wall', x: 10, y: 20 } },
    { at: 1.0, command: { type: 'place', side: 'blue', item: 'sword', x: 30, y: 40 } },
    { at: 1.0, command: { type: 'place', side: 'blue', item: 'shield', x: 50, y: 60 } },
  ];
  const scripted = new api.ScriptedController('blue', script);
  scripted.update(0.1, { time: 0.4 });
  eq(scripted.drainCommands(), [], 'ScriptedController waits before at time');
  scripted.update(0.1, { time: 0.5 });
  eq(scripted.drainCommands(), [script[0].command], 'ScriptedController emits command at view.time >= at');
  scripted.update(0.1, { time: 0.6 });
  eq(scripted.drainCommands(), [], 'ScriptedController emits each command only once');
  scripted.update(0.1, { time: 1.0 });
  eq(scripted.drainCommands(), [script[1].command, script[2].command], 'ScriptedController emits all due commands');
  scripted.update(0.1, { time: 5 });
  eq(scripted.drainCommands(), [], 'ScriptedController does not re-emit commands');

  const acceptedResult = { accepted: true, label: 'wall', distance: 0.01, score: 0.99, margin: 0.5 };
  const acceptedGesture = { bounds: { centerX: 123, centerY: 234, minY: 100 } };
  const acceptedDrawing = { onGesture: null };
  const recognized = [];
  let recognizeCalls = 0;
  const recognizer = {
    recognize(gesture) {
      recognizeCalls += 1;
      return acceptedResult;
    },
  };
  const human = new api.HumanDrawController('blue', {
    drawing: acceptedDrawing,
    recognizer,
    onRecognized: (result, gesture) => recognized.push([result, gesture]),
  });
  check(typeof acceptedDrawing.onGesture === 'function', 'HumanDrawController binds drawing.onGesture');
  acceptedDrawing.onGesture(acceptedGesture);
  check(recognizeCalls === 1, 'HumanDrawController calls recognizer.recognize');
  check(human.lastRecognition === acceptedResult, 'HumanDrawController stores lastRecognition');
  check(recognized.length === 1 && recognized[0][0] === acceptedResult && recognized[0][1] === acceptedGesture, 'HumanDrawController calls onRecognized(result, gesture)');
  const acceptedCommands = human.drainCommands();
  eq(acceptedCommands, [{
    type: 'place',
    side: 'blue',
    item: 'wall',
    x: 123,
    y: 234,
    meta: { recognition: acceptedResult, bounds: acceptedGesture.bounds },
  }], 'accepted gesture queues a place command with bounds meta');
  eq(human.drainCommands(), [], 'HumanDrawController drainCommands empties the queue');

  const rejectedResult = { accepted: false, label: null, reason: 'too_far' };
  const rejectedDrawing = { onGesture: null };
  const rejectedCalls = [];
  const rejectedHuman = new api.HumanDrawController('red', {
    drawing: rejectedDrawing,
    recognizer: { recognize: () => rejectedResult },
    onRecognized: (result, gesture) => rejectedCalls.push([result, gesture]),
  });
  const rejectedGesture = { bounds: { centerX: 1, centerY: 2, minY: 0 } };
  rejectedDrawing.onGesture(rejectedGesture);
  check(rejectedHuman.lastRecognition === rejectedResult, 'rejected gesture updates lastRecognition');
  check(rejectedCalls.length === 1 && rejectedCalls[0][0] === rejectedResult, 'rejected gesture calls onRecognized');
  eq(rejectedHuman.drainCommands(), [], 'rejected gesture queues no command');

  const nullComputeDrawing = { onGesture: null };
  let nullRecognized = 0;
  const nullHuman = new api.HumanDrawController('blue', {
    drawing: nullComputeDrawing,
    recognizer: null,
    onRecognized: () => { nullRecognized += 1; },
  });
  let nullError = null;
  try {
    nullComputeDrawing.onGesture({ bounds: { centerX: 0, centerY: 0, minY: 0 } });
  } catch (error) {
    nullError = error;
  }
  check(nullError === null, 'HumanDrawController with null recognizer does not throw');
  check(nullRecognized === 0 && nullHuman.lastRecognition === null, 'HumanDrawController with null recognizer does nothing');
  eq(nullHuman.drainCommands(), [], 'HumanDrawController with null recognizer queues nothing');
}

function testRenderer() {
  const sandbox = { console, Math };
  vm.createContext(sandbox);
  vm.runInContext(readFile('config.js'), sandbox, { filename: 'config.js' });
  vm.runInContext('var drawStickFigure = function (ctx, fighter) {}; var drawChargeOrb = function (ctx, fighter) {}; var drawEquipment = function (ctx, fighter) {}; var drawEquipmentHud = function (ctx, fighter) {}; var drawItemIcon = function () {};', sandbox);
  vm.runInContext(readFile('renderer.js'), sandbox, { filename: 'renderer.js' });
  const api = vm.runInContext('({ Renderer, CONFIG })', sandbox);
  const expectedStages = [
    'background', 'healthBar:blue', 'healthBar:red', 'world',
    'fighter:blue', 'fighter:red', 'equipment:blue', 'equipment:red',
    'chargeOrb:blue', 'chargeOrb:red',
    'projectiles', 'drawing', 'drawingDebug', 'toast', 'toast:enemy',
    'recognitionDebug', 'placementDebug', 'ink', 'inkEnemy', 'chips',
  ];
  eq(Array.from(api.Renderer.STAGES), expectedStages, 'Renderer.STAGES lists the drawing order exactly');

  function makeFrame(overrides = {}) {
    const drawTrace = [];
    const blue = {
      x: 100, y: api.CONFIG.groundY, hp: 100, state: 'idle', facing: 1,
      rangedCooldown: 0, attackCooldown: 0, side: 'blue',
    };
    const red = {
      x: 800, y: api.CONFIG.groundY, hp: 100, state: 'idle', facing: -1,
      rangedCooldown: 0, attackCooldown: 0, side: 'red',
    };
    const sim = {
      fighters: { blue, red },
      world: {
        render(ctx) { drawTrace.push('world.render'); },
        renderChips(ctx, ink, owner) { drawTrace.push(`chips:${owner}`); },
      },
      projectiles: {
        render(ctx) { drawTrace.push('projectiles.render'); },
      },
      inks: {
        blue: { value: 60, max: 100, render(ctx) { drawTrace.push('ink:blue'); } },
        red: { value: 60, max: 100, render(ctx) { drawTrace.push('ink:red'); } },
      },
    };
    const drawing = {
      owner: 'blue',
      render(ctx) { drawTrace.push('drawing.render'); },
      renderDebug(ctx) { drawTrace.push('drawing.renderDebug'); },
    };
    const ui = {
      toast: null,
      lastRecognition: null,
      lastPlacement: null,
      ...(overrides.ui || {}),
    };
    return {
      frame: { sim, ui, drawing, inkSide: overrides.inkSide || 'blue' },
      drawTrace,
      ui,
    };
  }

  function renderCase(label, frame, hooks) {
    const ctxMock = makeCtxMock({ record: true });
    const renderer = new api.Renderer(ctxMock);
    const stages = [];
    const wrappedHooks = hooks === undefined
      ? { onStage: (name) => stages.push(name) }
      : hooks;
    let error = null;
    try {
      renderer.render(frame, wrappedHooks);
    } catch (caught) {
      error = caught;
    }
    check(error === null, `${label}: renderer throws no exceptions (${error && error.message})`);
    if (wrappedHooks && wrappedHooks.onStage === undefined) {
      const names = [];
      let err2 = null;
      try {
        new api.Renderer(makeCtxMock({ record: true })).render(frame, { onStage: (name) => names.push(name) });
      } catch (caught) {
        err2 = caught;
      }
      check(err2 === null && JSON.stringify(names) === JSON.stringify(expectedStages), `${label}: works with hooks`);
    }
    return { stages, ctxMock };
  }

  const base = makeFrame();
  const firstRun = renderCase('empty ui', base.frame);
  eq(firstRun.stages, expectedStages, 'onStage receives Renderer.STAGES in order');
  check(firstRun.ctxMock.totalCalls > 0, 'renderer draws background/health bars through ctx');
  const drawingStage = firstRun.stages.indexOf('drawing');
  const worldIndex = base.drawTrace.indexOf('world.render');
  const drawingIndex = base.drawTrace.indexOf('drawing.render');
  const drawingDebugIndex = base.drawTrace.indexOf('drawing.renderDebug');
  const projectilesIndex = base.drawTrace.indexOf('projectiles.render');
  const inkIndex = base.drawTrace.indexOf('ink:blue');
  const chipsIndex = base.drawTrace.indexOf('chips:blue');
  check(worldIndex >= 0 && projectilesIndex > worldIndex && drawingIndex > projectilesIndex && drawingDebugIndex > drawingIndex, 'world/projectiles/drawing callbacks run in order');
  check(inkIndex > drawingDebugIndex && chipsIndex > inkIndex, 'ink then chips callbacks run last');
  check(drawingStage === 11, 'drawing stage sits at its declared index');

  const filled = makeFrame({
    ui: {
      toast: { text: 'جدار', x: 300, y: 150, age: 0.2, accepted: true },
      lastRecognition: {
        accepted: true, label: 'wall', distance: 0.01, score: 0.98, margin: 0.5,
        second: { label: 'sword', distance: 0.4 },
      },
      lastPlacement: { ok: true, reason: null, item: { type: 'wall', id: 1 } },
    },
  });
  filled.frame.sim.fighters.blue.hp = 50;
  filled.frame.sim.inks.blue.value = 42.5;
  const filledRun = renderCase('accepted ui', filled.frame);
  eq(filledRun.stages, expectedStages, 'accepted ui keeps stage order');
  const filledText = filledRun.ctxMock.calls.filter((call) => call.name === 'fillText').map((call) => String(call.args[0]));
  check(filledText.includes('جدار'), 'toast text is drawn');
  check(filledText.some((text) => text.startsWith('recognized: wall')), 'accepted recognition debug is drawn');
  check(filledText.some((text) => text.startsWith('place: ok wall id=1 ink=42.5')), 'successful placement debug is drawn');

  const rejected = makeFrame({
    ui: {
      toast: { text: '?', x: 300, y: 150, age: 0, accepted: false },
      lastRecognition: {
        accepted: false, label: null, reason: 'too_far',
        best: { label: 'wall', distance: 0.2 }, second: null,
      },
      lastPlacement: { ok: false, reason: 'cooldown', item: null },
    },
  });
  const rejectedRun = renderCase('rejected ui', rejected.frame);
  eq(rejectedRun.stages, expectedStages, 'rejected ui keeps stage order');
  const rejectedText = rejectedRun.ctxMock.calls.filter((call) => call.name === 'fillText').map((call) => String(call.args[0]));
  check(rejectedText.includes('?'), 'rejected toast draws question mark');
  check(rejectedText.some((text) => text.startsWith('rejected(too_far)')), 'rejected recognition debug is drawn');
  check(rejectedText.some((text) => text.startsWith('place: FAILED(cooldown) ? ink=')), 'failed placement debug is drawn');

  const redFrame = makeFrame({
    inkSide: 'red',
    ui: { toast: { text: 'سيف', x: 300, y: 150, age: 0, accepted: true } },
  });
  redFrame.frame.drawing.owner = 'red';
  const redRun = renderCase('red ink side', redFrame.frame);
  eq(redRun.stages, expectedStages, 'red ink side keeps stage order');
  check(redFrame.drawTrace.includes('ink:red') && !redFrame.drawTrace.includes('ink:blue'), 'renderer uses frame.inkSide for ink');
  check(redFrame.drawTrace.includes('chips:red'), 'renderer uses frame.inkSide for chips');

  const noHooks = makeFrame();
  const noHookRenderer = new api.Renderer(makeCtxMock({ record: true }));
  let noHookError = null;
  try {
    noHookRenderer.render(noHooks.frame);
  } catch (caught) {
    noHookError = caught;
  }
  check(noHookError === null, 'renderer works without hooks');
}

function testPostRoundUpdates() {
  const ctx = createSimContext();
  const sim = new ctx.Simulation({ seed: 1 });
  sim.step(0, []);
  sim.fighters.red.state = 'dead';
  const endEvents = sim.step(0.01, []);
  check(endEvents.some((event) => event.type === 'round_end'), 'round_end occurs after death');
  check(sim.phase === 'ended' && sim.winner === 'blue', 'post-round fixture ended with blue winner');
  const timeAfterEnd = sim.time;
  const tickAfterEnd = sim.tick;
  const deadTimerBefore = sim.fighters.red.deadTimer;
  const animTimeBefore = sim.fighters.blue.animTime;
  const xBefore = { blue: sim.fighters.blue.x, red: sim.fighters.red.x };
  for (let i = 0; i < 5; i++) {
    const events = sim.step(0.02, []);
    check(Array.isArray(events) && events.length === 0, 'step after round end returns no new events');
  }
  check(sim.fighters.red.deadTimer > deadTimerBefore, `deadTimer keeps increasing after round end (${sim.fighters.red.deadTimer} > ${deadTimerBefore})`);
  check(sim.fighters.blue.animTime > animTimeBefore, 'animTime keeps increasing after round end');
  check(sim.fighters.blue.x === xBefore.blue && sim.fighters.red.x === xBefore.red, 'ended round still runs fighter updates without moving');
  check(sim.time === timeAfterEnd && sim.tick === tickAfterEnd, 'time and tick stay frozen after round end');
  check(sim.phase === 'ended' && sim.winner === 'blue', 'phase and winner stay unchanged after extra steps');
}

function testProjectileImpacts() {
  const ctx = createSimContext();
  const sim = new ctx.Simulation({ seed: 1 });
  sim.step(0, [{ type: 'place', side: 'blue', item: 'wall', x: 450, y: 200 }]);
  const wall = sim.world.items.find((item) => item.type === 'wall');
  check(Boolean(wall) && wall.durability === 2, 'wall exists with full durability for impact test');
  const projectile = sim.projectiles.spawn({
    side: 'red',
    x: 470,
    prevX: 470,
    y: ctx.CONFIG.groundY - ctx.CONFIG.combat.projectileHeight,
    dir: -1,
    damage: ctx.CONFIG.combat.rangedDamage,
  });
  check(Boolean(projectile), 'projectile spawned for barrier impact test');
  const impacts = sim.projectiles.update(0.01, {
    fighters: [sim.fighters.blue, sim.fighters.red],
    world: sim.world,
  });
  check(Array.isArray(impacts) && impacts.length === 1, 'ProjectileSystem.update returns one barrier impact');
  const impact = impacts && impacts[0];
  check(
    impact && impact.projectileId === projectile.id && impact.side === 'red' && impact.target === 'barrier' &&
      impact.targetId === wall.id && Number.isFinite(impact.x) && impact.broken === false,
    'barrier impact has projectileId/side/target/targetId/x/broken',
  );
  check(wall.durability === 1 && wall.state === 'resting', 'barrier impact reduces durability without breaking it');

  const second = sim.projectiles.spawn({
    side: 'red',
    x: 470,
    prevX: 470,
    y: ctx.CONFIG.groundY - ctx.CONFIG.combat.projectileHeight,
    dir: -1,
    damage: ctx.CONFIG.combat.rangedDamage,
  });
  const secondImpacts = sim.projectiles.update(0.01, {
    fighters: [sim.fighters.blue, sim.fighters.red],
    world: sim.world,
  });
  const secondImpact = secondImpacts.find((entry) => entry.projectileId === second.id);
  check(secondImpact && secondImpact.target === 'barrier' && secondImpact.broken === true, 'barrier impact reports broken when durability reaches zero');
  check(wall.durability === 0 && wall.state === 'despawning', 'broken barrier starts despawning');

  const fighterSim = new ctx.Simulation({ seed: 1 });
  fighterSim.fighters.red.x = 300;
  fighterSim.fighters.blue.x = 100;
  const shot = fighterSim.projectiles.spawn({
    side: 'blue',
    x: 280,
    prevX: 280,
    y: ctx.CONFIG.groundY - ctx.CONFIG.combat.projectileHeight,
    dir: 1,
    damage: ctx.CONFIG.combat.rangedDamage,
  });
  const fighterImpacts = fighterSim.projectiles.update(0.01, {
    fighters: [fighterSim.fighters.blue, fighterSim.fighters.red],
    world: fighterSim.world,
  });
  check(Array.isArray(fighterImpacts) && fighterImpacts.length === 1, 'ProjectileSystem.update returns one fighter impact');
  const fighterImpact = fighterImpacts && fighterImpacts[0];
  check(
    fighterImpact && fighterImpact.projectileId === shot.id && fighterImpact.target === 'fighter' &&
      fighterImpact.targetId === 'red' && fighterImpact.damage === ctx.CONFIG.combat.rangedDamage &&
      fighterImpact.broken === false,
    'fighter impact has projectileId/side/target/targetId/x/damage/broken',
  );
  check(fighterSim.fighters.red.hp === ctx.CONFIG.fighter.maxHp - ctx.CONFIG.combat.rangedDamage, 'fighter impact applies projectile damage');
}

testNoDomAndGoldenRound();
testCommandsAndEvents();
testDeterminismAndReplay();
testFixedStep();
testGetView();
testRng();
testControllers();
testRenderer();
testPostRoundUpdates();
testProjectileImpacts();

asserter.summary();
