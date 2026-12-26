'use strict';

// Golden safety net: deterministic frame-by-frame SHA-1 chains of game behavior.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { loadGame } = require('./helpers/harness.js');
const { makeAsserter } = require('./helpers/assert.js');
const strokes = require('./helpers/strokes.js');

const ROOT = path.resolve(__dirname, '..');
const GOLDEN_FILE = path.join(__dirname, 'golden', 'golden.json');
const STEP_VALUES = [16.67, 33.33, 6.94, 50];
const NUMBER_TOLERANCE = 1e-6;
const CHECKPOINT_EVERY = 30;

const asserter = makeAsserter('golden');
const check = (condition, message) => asserter.ok(condition, message);

function legacyTransform(code) {
  return code.replace('rangedEnabled: true', 'rangedEnabled: false');
}

function passOwnFalseTransform(code) {
  return code.replace('ownProjectilesPassOwnBarriers: true', 'ownProjectilesPassOwnBarriers: false');
}

// Scripted strokes preserve the task's intent. The second wall and scribble are
// shifted slightly after their requested frames so each gesture completes on its
// own (gestureTimeout is 0.35s = ~21 frames at 16.67ms).
const EQUIPMENT_STROKES = [
  { frame: 20, id: 2001, points: strokes.diagonalLine(500, 200, 100, -45) },
  { frame: 60, id: 2002, points: strokes.circle(600, 250, 40) },
];

const SCRIPTED_STROKES = [
  { frame: 73, id: 1001, points: strokes.verticalLine(284, 80, 180) },
  { frame: 100, id: 1002, points: strokes.diagonalLine(450, 90, 120, -45) },
  { frame: 130, id: 1003, points: strokes.circle(700, 300, 40) },
  { frame: 152, id: 1004, points: strokes.verticalLine(284, 80, 180) },
  { frame: 174, id: 1005, points: strokes.scribble() },
];

const SCENARIOS = {
  'S1-legacy': {
    steps: STEP_VALUES,
    rounds: 3,
    scripted: false,
    configTransform: legacyTransform,
  },
  'S2-ranged': {
    steps: STEP_VALUES,
    rounds: 3,
    scripted: false,
  },
  'S3-scripted-ranged': {
    steps: [16.67],
    rounds: 1,
    scripted: true,
  },
  'S4-scripted-passOwn-false': {
    steps: [16.67],
    rounds: 1,
    scripted: true,
    configTransform: passOwnFalseTransform,
  },
  'S5-equipment': {
    steps: [16.67],
    rounds: 1,
    scripted: 'equipment',
    trackEquipment: true,
  },
};

function fmt(value) {
  return Number(value).toFixed(5);
}

function equipmentToken(info) {
  if (!info) return '';
  const parts = [];
  for (const slot of ['weapon', 'offhand']) {
    const entry = info[slot];
    if (entry) parts.push(`${entry.type}:${entry.durability}:${Number(entry.remaining).toFixed(3)}`);
  }
  return parts.join('/');
}

function frameLine(frame, state) {
  const b = state.fighters.blue;
  const r = state.fighters.red;
  const items = state.items
    .map((item) => [item.id, item.type, fmt(item.x), fmt(item.y), fmt(item.durability), item.state].join(':'))
    .join(';');
  const projectiles = state.projectiles
    .map((p) => [p.id, fmt(p.x), p.state].join(':'))
    .join(';');
  const parts = [
    `f|${frame}`,
    `b:${fmt(b.x)},${fmt(b.hp)},${b.state}`,
    `r:${fmt(r.x)},${fmt(r.hp)},${r.state}`,
    `i:${items}`,
    `p:${projectiles}`,
    `k:${fmt(state.ink)}`,
  ];
  const blueEquipment = equipmentToken(b.equipment);
  const redEquipment = equipmentToken(r.equipment);
  if (blueEquipment || redEquipment) {
    parts.push(`e:${blueEquipment};${redEquipment}`);
  }
  return parts.join('|');
}

function chainHash(previous, line) {
  return crypto.createHash('sha1').update(previous + '\n' + line).digest('hex');
}

function roundTimeValue(value) {
  return value === null || value === undefined ? null : value;
}

function createScriptedController() {
  const schedule = new Map(SCRIPTED_STROKES.map((entry) => [entry.frame, entry]));
  let sixthSent = false;
  const sentFrames = {};

  function handleFrame(G, frame, state, wallCost, attackRange) {
    const scheduled = schedule.get(frame);
    if (scheduled) {
      G.drawStroke(scheduled.points, { id: scheduled.id });
      sentFrames[scheduled.id] = frame;
    }
    if (
      !sixthSent &&
      frame > 200 &&
      state.winner === null &&
      state.ink >= wallCost &&
      Math.abs(state.fighters.blue.x - state.fighters.red.x) <= attackRange &&
      !state.items.some((item) => item.type === 'wall')
    ) {
      sixthSent = true;
      G.drawStroke(strokes.verticalLine(state.fighters.blue.x, 80, 180), { id: 1006 });
      sentFrames[1006] = frame;
    }
  }

  return { handleFrame, sentFrames, get sixthSent() { return sixthSent; } };
}

function createEquipmentController() {
  const schedule = new Map(EQUIPMENT_STROKES.map((entry) => [entry.frame, entry]));
  const sentFrames = {};
  function handleFrame(G, frame) {
    const scheduled = schedule.get(frame);
    if (scheduled) {
      G.drawStroke(scheduled.points, { id: scheduled.id });
      sentFrames[scheduled.id] = frame;
    }
  }
  return { handleFrame, sentFrames };
}

function runRound(G, stepMs, roundNumber, scripted, trackEquipment = false) {
  const startRead = G.read();
  const config = startRead.CONFIG;
  const wallCost = G.run('ITEM_DEFS.wall.cost');
  const stepSec = stepMs / 1000;
  const maxFrames = Math.ceil(40 / stepSec) + 5;
  const controller = scripted === 'equipment' ? createEquipmentController() : scripted ? createScriptedController() : null;

  let frame = 0;
  let roundTime = 0;
  let previousHp = { blue: 100, red: 100 };
  let firstCharge = { blue: null, red: null };
  let firstProjectile = { blue: null, red: null };
  let firstHit = { blue: null, red: null };
  const projectileHits = { blue: 0, red: 0 };
  const seenImpactIds = new Set();
  let winner = null;
  let durationSec = null;
  let hpAtEnd = null;
  let lastGestureCount = 0;
  let itemsCreated = 0;
  const placements = [];
  const placementFailures = [];
  const equipmentEvents = [];
  let fingerprint = '';
  const checkpoints = {};
  const frameLines = {};

  while (frame < maxFrames && winner === null) {
    const dt = G.timeMs === 0 ? 0 : Math.min(stepSec, config.maxDeltaTime);
    G.frame(stepMs);
    frame++;
    roundTime += dt;

    let state = G.state();
    if (controller) controller.handleFrame(G, frame, state, wallCost, config.fighter.attackRange);

    if (trackEquipment) {
      const stepEvents = G.run('game.sim.lastEvents') || [];
      for (const event of stepEvents) {
        if (event && typeof event.type === 'string' && event.type.startsWith('equipment_')) {
          equipmentEvents.push([frame, event.type, event.side]);
        }
      }
    }

    const line = frameLine(frame, state);
    fingerprint = chainHash(fingerprint, line);
    frameLines[frame] = { line, hash: fingerprint };
    if (frame % CHECKPOINT_EVERY === 0) {
      checkpoints[String(frame)] = fingerprint.slice(0, 8);
    }

    if (state.drawing.gestureCount > lastGestureCount) {
      lastGestureCount = state.drawing.gestureCount;
      const rec = state.lastRecognition;
      const placement = state.lastPlacement;
      placements.push({
        frame,
        gesture: lastGestureCount,
        accepted: rec ? rec.accepted : false,
        label: rec ? rec.label : null,
        recognitionReason: rec ? rec.reason : null,
        placementOk: placement ? placement.ok : null,
        placementReason: placement ? placement.reason : null,
      });
      if (placement && placement.ok) itemsCreated++;
      if (placement && !placement.ok) placementFailures.push(placement.reason);
    }

    for (const side of ['blue', 'red']) {
      const fighter = state.fighters[side];
      if (fighter.state === 'charge' && firstCharge[side] === null) {
        firstCharge[side] = roundTime;
      }
      if (fighter.hp < previousHp[side]) {
        if (firstHit[side] === null) firstHit[side] = roundTime;
        previousHp[side] = fighter.hp;
      }
    }
    for (const projectile of state.projectiles) {
      if ((projectile.side === 'blue' || projectile.side === 'red') && firstProjectile[projectile.side] === null) {
        firstProjectile[projectile.side] = roundTime;
      }
      if (projectile.state === 'impact' && !seenImpactIds.has(projectile.id)) {
        seenImpactIds.add(projectile.id);
        if (projectile.impactTarget === 'fighter' && (projectile.side === 'blue' || projectile.side === 'red')) {
          projectileHits[projectile.side]++;
        }
      }
    }

    if (state.winner !== null) {
      winner = state.winner;
      durationSec = roundTime;
      hpAtEnd = { blue: state.fighters.blue.hp, red: state.fighters.red.hp };
      break;
    }
  }

  if (winner === null) {
    throw new Error(`golden round did not finish within ${maxFrames} frames (step=${stepMs}, round=${roundNumber})`);
  }

  const summary = {
    winner,
    durationSec: roundTimeValue(durationSec),
    hp: hpAtEnd,
    projectileHits,
    firstCharge,
    firstProjectile,
    firstHit,
    itemsCreated,
    placementFailures,
    placements,
    gestureCount: lastGestureCount,
    fingerprint,
    checkpoints,
  };
  if (trackEquipment) summary.equipmentEvents = equipmentEvents;
  const details = {
    frameLines,
    sentFrames: controller ? controller.sentFrames : null,
  };
  return { summary, details };
}

function runScenario(name) {
  const def = SCENARIOS[name];
  const steps = [];
  const details = { steps: [] };

  for (const stepMs of def.steps) {
    const G = loadGame({
      templates: 'synthetic',
      configTransform: def.configTransform || undefined,
    });
    const rounds = [];
    const stepDetails = { rounds: [] };
    for (let round = 1; round <= def.rounds; round++) {
      if (round > 1) G.clickRestart();
      const { summary, details: roundDetails } = runRound(G, stepMs, round, def.scripted, Boolean(def.trackEquipment));
      rounds.push(summary);
      stepDetails.rounds.push(roundDetails);
    }
    steps.push({ stepMs, rounds });
    details.steps.push(stepDetails);
  }
  return { result: { scenario: name, steps }, details };
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function compareValues(expected, actual, pathText, diffs, options = {}) {
  if (typeof expected === 'number' && typeof actual === 'number') {
    if (Number.isNaN(expected) || Number.isNaN(actual) || Math.abs(expected - actual) > NUMBER_TOLERANCE) {
      diffs.push({ path: pathText, expected, actual });
    }
    return;
  }
  if (expected === null || actual === null || typeof expected !== 'object' || typeof actual !== 'object') {
    if (!Object.is(expected, actual)) diffs.push({ path: pathText, expected, actual });
    return;
  }
  if (Array.isArray(expected) || Array.isArray(actual)) {
    if (!Array.isArray(expected) || !Array.isArray(actual)) {
      diffs.push({ path: pathText, expected, actual });
      return;
    }
    if (expected.length !== actual.length) {
      diffs.push({ path: `${pathText}.length`, expected: expected.length, actual: actual.length });
    }
    const length = Math.min(expected.length, actual.length);
    for (let i = 0; i < length; i++) {
      compareValues(expected[i], actual[i], `${pathText}[${i}]`, diffs, options);
    }
    return;
  }
  const keys = new Set([...Object.keys(expected), ...Object.keys(actual)]);
  for (const key of keys) {
    if (!(key in expected)) {
      diffs.push({ path: `${pathText}.${key}`, expected: undefined, actual: actual[key] });
    } else if (!(key in actual)) {
      diffs.push({ path: `${pathText}.${key}`, expected: expected[key], actual: undefined });
    } else {
      compareValues(expected[key], actual[key], `${pathText}.${key}`, diffs, options);
    }
  }
}

function findCheckpointMismatch(expected, actual, details) {
  if (!isObject(expected) || !isObject(actual)) return null;
  const steps = Array.isArray(expected.steps) && Array.isArray(actual.steps) ? Math.min(expected.steps.length, actual.steps.length) : 0;
  for (let si = 0; si < steps; si++) {
    const expRounds = expected.steps[si] && expected.steps[si].rounds;
    const actRounds = actual.steps[si] && actual.steps[si].rounds;
    if (!Array.isArray(expRounds) || !Array.isArray(actRounds)) continue;
    for (let ri = 0; ri < Math.min(expRounds.length, actRounds.length); ri++) {
      const expC = expRounds[ri] && expRounds[ri].checkpoints;
      const actC = actRounds[ri] && actRounds[ri].checkpoints;
      if (!isObject(expC) || !isObject(actC)) continue;
      for (const key of Object.keys(expC)) {
        if (expC[key] !== actC[key]) {
          const detailRound = details
            && details.steps[si]
            && details.steps[si].rounds[ri];
          const frameEntry = detailRound && detailRound.frameLines[Number(key)];
          return {
            stepMs: expected.steps[si].stepMs,
            round: ri + 1,
            frame: Number(key),
            expected: expC[key],
            actual: actC[key],
            line: frameEntry ? frameEntry.line : null,
            hash: frameEntry ? frameEntry.hash : null,
          };
        }
      }
    }
  }
  return null;
}

function describeDiff(diff) {
  return `${diff.path}: ${JSON.stringify(diff.expected)} -> ${JSON.stringify(diff.actual)}`;
}

function readGolden() {
  if (!fs.existsSync(GOLDEN_FILE)) return null;
  return JSON.parse(fs.readFileSync(GOLDEN_FILE, 'utf8'));
}

function parseArgs(argv) {
  const options = { update: false, verbose: false, scenario: null };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--update') options.update = true;
    else if (arg === '--verbose') options.verbose = true;
    else if (arg === '--scenario') {
      options.scenario = argv[++i] || null;
    } else if (arg.startsWith('--scenario=')) {
      options.scenario = arg.slice('--scenario='.length);
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }
  return options;
}

function selectScenarios(filter) {
  if (!filter) return Object.keys(SCENARIOS);
  const lower = filter.toLowerCase();
  const selected = Object.keys(SCENARIOS).filter((name) => name.toLowerCase() === lower || name.toLowerCase().includes(lower));
  if (selected.length === 0) throw new Error(`No scenario matches '${filter}'`);
  return selected;
}

function collectResult(selectedNames) {
  const scenarios = {};
  const detailsByName = {};
  for (const name of selectedNames) {
    const first = runScenario(name);
    const second = runScenario(name);
    const identical = JSON.stringify(first.result) === JSON.stringify(second.result);
    check(identical, `${name}: two runs are identical (determinism)`);
    if (!identical) {
      const diffs = [];
      compareValues(first.result, second.result, name, diffs);
      for (const diff of diffs.slice(0, 10)) {
        console.log(`  determinism diff: ${describeDiff(diff)}`);
      }
    }
    scenarios[name] = first.result;
    detailsByName[name] = first.details;
  }
  return { scenarios, detailsByName };
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  const selected = selectScenarios(options.scenario);
  const oldGolden = readGolden();
  const { scenarios, detailsByName } = collectResult(selected);

  if (options.update) {
    const nextGolden = {
      version: 1,
      note: 'Generated by node tests/golden.js --update; run only when game behavior intentionally changes.',
      numberTolerance: NUMBER_TOLERANCE,
      checkpointEvery: CHECKPOINT_EVERY,
      scenarios: oldGolden && oldGolden.scenarios ? { ...oldGolden.scenarios } : {},
    };
    for (const name of selected) nextGolden.scenarios[name] = scenarios[name];
    fs.mkdirSync(path.dirname(GOLDEN_FILE), { recursive: true });
    fs.writeFileSync(GOLDEN_FILE, JSON.stringify(nextGolden, null, 2) + '\n');
    console.log(`Wrote ${path.relative(ROOT, GOLDEN_FILE)} (${selected.join(', ')}).`);
    for (const name of selected) {
      const oldScenario = oldGolden && oldGolden.scenarios ? oldGolden.scenarios[name] : undefined;
      if (!oldScenario) {
        console.log(`  ${name}: new scenario (no previous data)`);
        continue;
      }
      const diffs = [];
      compareValues(oldScenario, scenarios[name], name, diffs);
      if (diffs.length === 0) {
        console.log(`  ${name}: no changes`);
      } else {
        console.log(`  ${name}: ${diffs.length} difference(s)`);
        for (const diff of diffs.slice(0, 20)) console.log(`    ${describeDiff(diff)}`);
        if (diffs.length > 20) console.log(`    ... and ${diffs.length - 20} more`);
      }
    }
    return;
  }

  if (!oldGolden || !oldGolden.scenarios) {
    check(false, 'tests/golden/golden.json is missing; run node tests/golden.js --update');
    return;
  }

  for (const name of selected) {
    const expected = oldGolden.scenarios[name];
    if (!expected) {
      check(false, `${name}: missing from golden.json (run --update to add it)`);
      continue;
    }
    const actual = scenarios[name];
    const diffs = [];
    compareValues(expected, actual, name, diffs);
    check(diffs.length === 0, `${name}: matches golden.json (${diffs.length} difference(s))`);
    if (diffs.length > 0) {
      for (const diff of diffs.slice(0, 15)) console.log(`  diff ${describeDiff(diff)}`);
      if (diffs.length > 15) console.log(`  ... and ${diffs.length - 15} more`);
      if (options.verbose) {
        const mismatch = findCheckpointMismatch(expected, actual, detailsByName[name]);
        if (mismatch) {
          console.log(`  first checkpoint mismatch: step=${mismatch.stepMs}ms round=${mismatch.round} frame=${mismatch.frame}`);
          console.log(`    checkpoint golden=${mismatch.expected} current=${mismatch.actual}`);
          if (mismatch.line) console.log(`    frame line: ${mismatch.line}`);
          if (mismatch.hash) console.log(`    frame hash: ${mismatch.hash}`);
        } else {
          console.log('  no checkpoint mismatch found (divergence may be in summary fields only)');
        }
      }
    } else {
      console.log(`${name}: OK (${actual.steps.reduce((sum, step) => sum + step.rounds.length, 0)} round(s))`);
    }
  }
}

try {
  main();
} catch (error) {
  check(false, `fatal: ${error.stack || error}`);
}

asserter.summary();
