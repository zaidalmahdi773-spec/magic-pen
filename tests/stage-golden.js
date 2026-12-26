'use strict';

// Golden safety net for the side stage: chained SHA-1 per frame plus a summary.
// CLI: --update, --scenario <A1|A2|A3|A3:<seed>>, --verbose.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { loadStage } = require('./helpers/stage-harness.js');
const { makeAsserter } = require('./helpers/assert.js');

const GOLDEN_FILE = path.join(__dirname, 'golden', 'stage-golden.json');
const DT = 1 / 60;
const CHECKPOINT_EVERY = 60;
const NUMBER_TOLERANCE = 1e-6;
const MAX_SECONDS = 300;

const asserter = makeAsserter('stage-golden');
const check = (condition, message) => asserter.ok(condition, message);

function parseArgs(argv) {
  const options = { update: false, scenario: null, verbose: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--update') options.update = true;
    else if (arg === '--verbose') options.verbose = true;
    else if (arg === '--scenario') options.scenario = argv[++i] || null;
    else if (arg.startsWith('--scenario=')) options.scenario = arg.slice('--scenario='.length);
  }
  return options;
}

function fmt(value) {
  return Number(value).toFixed(5);
}

function frameLine(frame, state) {
  const h = state.hero;
  const enemies = state.enemies
    .map((e) => [e.id, e.type, fmt(e.x), fmt(e.hp)].join(':'))
    .join(';');
  return [
    `f|${frame}`,
    `h:${fmt(h.x)},${fmt(h.y)},${fmt(h.hp)},${fmt(state.ink)}`,
    `e:${enemies}`,
    `b:${state.boss ? fmt(state.boss.hp) : '0.00000'}`,
    `k:${state.kills}`,
  ].join('|');
}

function chainHash(previous, line) {
  return crypto.createHash('sha1').update(previous + '\n' + line).digest('hex');
}

function lineAt(x1, y1, x2, y2, count = 21) {
  const points = [];
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    points.push({ x: x1 + (x2 - x1) * t, y: y1 + (y2 - y1) * t });
  }
  return points;
}

function circleAt(cx, cy, radius, count = 21) {
  const points = [];
  for (let i = 0; i < count; i++) {
    const a = (i / (count - 1)) * Math.PI * 2;
    points.push({ x: cx + Math.cos(a) * radius, y: cy + Math.sin(a) * radius });
  }
  return points;
}

function zigzagAt() {
  const points = [];
  for (let i = 0; i < 12; i++) points.push({ x: 260 + (i % 2 ? 40 : 0), y: 340 + i * 12 });
  return points;
}

// Five scripted strokes, one per power. Frames are chosen after the hero has
// entered the level and with full ink forced so acceptance is about geometry.
const SCRIPTED = [
  { frame: 90, name: 'bridge', points: lineAt(280, 300, 520, 302) },
  { frame: 200, name: 'wall', points: lineAt(600, 200, 600, 380) },
  { frame: 320, name: 'shield', points: circleAt(480, 300, 45) },
  { frame: 440, name: 'slash', points: lineAt(400, 360, 540, 220) },
  { frame: 560, name: 'strike', points: zigzagAt() },
];

function runScenario(name, options) {
  const G = loadStage({ seed: 1 });
  const maxFrames = MAX_SECONDS * 60;
  let frame = 0;
  let fingerprint = '';
  const checkpoints = {};
  const zoneTimes = {};
  const strokes = [];
  let strokesSent = 0;

  while (frame < maxFrames) {
    const state = G.state();
    if (state.finished) break;
    if (zoneTimes[state.zone] === undefined) zoneTimes[state.zone] = Number(state.time.toFixed(5));
    if (name === 'A2' && strokesSent < SCRIPTED.length && frame === SCRIPTED[strokesSent].frame) {
      const entry = SCRIPTED[strokesSent];
      G.run('S.ink = 100');
      const result = G.stroke(entry.points);
      strokes.push({ frame, name: entry.name, power: result.power, accepted: result.accepted, reason: result.reason });
      strokesSent++;
    }
    G.step(1, DT);
    frame++;
    const next = G.state();
    fingerprint = chainHash(fingerprint, frameLine(frame, next));
    if (frame % CHECKPOINT_EVERY === 0) checkpoints[frame] = fingerprint.slice(0, 8);
  }

  const state = G.state();
  const summary = {
    frames: frame,
    finished: state.finished,
    status: state.status,
    time: Number(state.time.toFixed(5)),
    kills: state.kills,
    totalEnemies: state.enemiesTotal,
    deaths: state.deaths,
    maxCombo: state.maxCombo,
    ink: Number(state.ink.toFixed(5)),
    zoneTimes,
    strokes,
    digest: state.fingerprint === undefined ? G.digest() : state.fingerprint,
    fingerprint,
    checkpoints,
  };
  if (options.verbose) {
    console.log(`  ${name}: frames=${frame} finished=${state.finished} time=${summary.time} kills=${state.kills}/${state.enemiesTotal} digest=${summary.digest}`);
    for (const s of strokes) console.log(`    stroke ${s.frame} ${s.name} -> ${s.power} accepted=${s.accepted} reason=${s.reason}`);
  }
  return summary;
}

function runSeedsSweep(seeds) {
  const rows = {};
  for (const seed of seeds) {
    const G = loadStage({ seed });
    let frame = 0;
    while (frame < MAX_SECONDS * 60) {
      G.step(1, DT);
      frame++;
      const state = G.state();
      if (state.finished || state.status === 'dead') break;
    }
    const state = G.state();
    rows[seed] = {
      frames: frame,
      finished: state.finished,
      status: state.status,
      time: Number(state.time.toFixed(5)),
      kills: state.kills,
      deaths: state.deaths,
      maxCombo: state.maxCombo,
      digest: G.digest(),
    };
  }
  return rows;
}

function numbersMatch(a, b) {
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) <= NUMBER_TOLERANCE;
  if (a === null || b === null || typeof a !== typeof b) return a === b;
  if (typeof a !== 'object') return a === b;
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  for (const key of keysA) {
    if (!numbersMatch(a[key], b[key])) return false;
  }
  return true;
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  const stored = fs.existsSync(GOLDEN_FILE) ? JSON.parse(fs.readFileSync(GOLDEN_FILE, 'utf8')) : {};
  const seeds = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  const wanted = options.scenario && !options.scenario.startsWith('A3') ? [options.scenario] : ['A1', 'A2', 'A3'];
  const result = { version: 1, dt: DT, scenarios: {} };

  for (const name of wanted) {
    if (name === 'A3') result.scenarios.A3 = { seeds: runSeedsSweep(seeds) };
    else result.scenarios[name] = runScenario(name, options);
  }

  if (options.update) {
    const merged = { version: 1, dt: DT, scenarios: { ...(stored.scenarios || {}), ...result.scenarios } };
    fs.mkdirSync(path.dirname(GOLDEN_FILE), { recursive: true });
    fs.writeFileSync(GOLDEN_FILE, JSON.stringify(merged, null, 2) + '\n');
    console.log(`Updated ${path.relative(process.cwd(), GOLDEN_FILE)}`);
    asserter.summary();
    return;
  }

  if (!stored.scenarios) {
    console.log('Missing stage-golden.json. Run: node tests/stage-golden.js --update');
    check(false, 'stage-golden.json exists');
    asserter.summary();
    return;
  }

  // Determinism: run every requested scenario twice and compare fingerprints.
  for (const name of wanted) {
    const first = name === 'A3' ? { seeds: runSeedsSweep(seeds) } : runScenario(name, options);
    const second = name === 'A3' ? { seeds: runSeedsSweep(seeds) } : runScenario(name, options);
    const firstText = JSON.stringify(name === 'A3' ? first : first);
    const secondText = JSON.stringify(name === 'A3' ? second : second);
    check(firstText === secondText, `${name} is deterministic across two runs`);

    const expected = stored.scenarios[name];
    if (!expected) {
      check(false, `${name} exists in stage-golden.json (run --update)`);
      continue;
    }
    if (name === 'A3') {
      for (const seed of seeds) {
        const got = first.seeds[seed];
        const want = expected.seeds[String(seed)];
        if (!check(Boolean(want), `A3 seed ${seed} exists`)) continue;
        check(got.digest === want.digest, `A3 seed ${seed} digest matches`);
        check(numbersMatch(got, want), `A3 seed ${seed} summary matches within ${NUMBER_TOLERANCE}`);
      }
    } else {
      check(first.fingerprint === expected.fingerprint, `${name} fingerprint matches golden`);
      check(numbersMatch({ ...first, fingerprint: undefined }, { ...expected, fingerprint: undefined }),
        `${name} summary matches within ${NUMBER_TOLERANCE}`);
      for (const frame of Object.keys(expected.checkpoints)) {
        check(first.checkpoints[frame] === expected.checkpoints[frame], `${name} checkpoint ${frame} matches`);
      }
    }
  }

  asserter.summary();
}

main();
