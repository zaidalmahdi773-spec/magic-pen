'use strict';

// Tests for game modes (?ai= / ?blueai=), enemy toast, and enemy ink rendering.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { loadGame, makeCtxMock } = require('./helpers/harness.js');

const ROOT = path.resolve(__dirname, '..');
const STEP_MS = 16.67;

let passed = 0;
const failures = [];

function check(condition, message) {
  if (condition) {
    passed++;
    return true;
  }
  failures.push(message);
  return false;
}

function near(a, b, tolerance, message) {
  return check(Number.isFinite(a) && Math.abs(a - b) <= tolerance, `${message} (got ${a}, expected ${b} +/- ${tolerance})`);
}

function testParseModeQuery() {
  const G = loadGame({ search: '?ai=off', templates: 'synthetic' });
  const parse = (search) => G.run(`parseModeQuery(${JSON.stringify(search)})`);

  const off = parse('?ai=off');
  check(off.red === 'none' && off.blue === 'human' && off.redDifficulty === 'normal' && off.blueDifficulty === 'normal', `?ai=off disables red AI (got ${JSON.stringify(off)})`);

  const easy = parse('?ai=easy');
  check(easy.red === 'ai' && easy.redDifficulty === 'easy' && easy.blue === 'human', '?ai=easy enables red AI at easy');

  const both = parse('?blueai=hard&ai=normal');
  check(both.red === 'ai' && both.redDifficulty === 'normal' && both.blue === 'ai' && both.blueDifficulty === 'hard', '?blueai=hard&ai=normal enables both AIs');

  const defaults = parse('');
  check(defaults.red === 'ai' && defaults.redDifficulty === 'normal' && defaults.blue === 'human', `empty query uses CONFIG defaults (got ${JSON.stringify(defaults)})`);

  const unknown = parse('?ai=turbo&blueai=giant');
  check(unknown.red === 'ai' && unknown.redDifficulty === 'normal' && unknown.blue === 'human', 'unknown values are ignored');

  const blueOff = parse('?blueai=off');
  check(blueOff.blue === 'human', 'blueai=off is not a valid value and is ignored');

  const hashOnly = parse('?foo=bar');
  check(hashOnly.red === 'ai' && hashOnly.blue === 'human', 'unrelated params keep defaults');
}

function testControllersByMode() {
  const aiNormal = loadGame({ search: '?ai=normal', templates: 'synthetic' });
  check(aiNormal.run('game.controllers.red instanceof AiController'), '?ai=normal creates AiController for red');
  check(aiNormal.run('game.controllers.blue instanceof HumanDrawController'), '?ai=normal keeps human controller for blue');
  check(aiNormal.run('game.controllers.red.difficulty') === 'normal', 'red controller uses normal difficulty');
  check(aiNormal.run('game.mode.red') === 'ai' && aiNormal.run('game.mode.redDifficulty') === 'normal', 'game.mode reflects query');
  const aiState = aiNormal.state();
  check(aiState.mode && aiState.mode.red === 'ai' && aiState.mode.blue === 'human' && aiState.mode.redDifficulty === 'normal' && aiState.mode.blueDifficulty === 'normal', 'getState exposes mode');

  const off = loadGame({ search: '?ai=off', templates: 'synthetic' });
  check(off.run('game.controllers.red instanceof NullController'), '?ai=off creates NullController for red');
  check(off.state().mode.red === 'none', 'getState mode reports red none');

  const demo = loadGame({ search: '?blueai=hard&ai=hard', templates: 'synthetic' });
  check(demo.run('game.controllers.blue instanceof AiController'), 'blueai creates AiController for blue');
  check(demo.run('game.controllers.red instanceof AiController'), 'ai=hard creates AiController for red');
  check(demo.run('!(game.controllers.blue instanceof HumanDrawController) && !(game.controllers.red instanceof HumanDrawController)'), 'no HumanDrawController exists in AI demo mode');
  check(demo.run('game.drawing.enabled') === false, 'drawing is disabled when blue is not human');
  check(demo.state().mode.blueDifficulty === 'hard' && demo.state().mode.redDifficulty === 'hard', 'getState mode reports both hard difficulties');

  const defaultGame = loadGame({ templates: 'synthetic' });
  check(defaultGame.run('game.mode.red') === 'none' && defaultGame.run('game.mode.blue') === 'human', 'default harness search is ?ai=off so red is none');
  check(defaultGame.run('game.controllers.red instanceof NullController'), 'default harness mode uses NullController for red');

  const fresh = loadGame({ search: '', templates: 'synthetic' });
  check(fresh.run('game.controllers.red instanceof AiController') && fresh.run('game.controllers.blue instanceof HumanDrawController'), 'empty search creates human vs default AI');
  check(fresh.run('game.drawing.enabled') === true, 'drawing stays enabled for human blue');
}

function testAiRoundThroughGame() {
  const G = loadGame({ search: '?ai=normal', templates: 'synthetic' });
  const config = G.run('CONFIG');
  const toastDuration = config.recognizer.toastDuration;
  let winner = null;
  let frames = 0;
  let lastPlacementNull = true;
  let toastSeen = false;
  let toastFrame = -1;
  let toastClearedFrame = -1;
  let toastSnapshot = null;
  let enemyPlaced = false;
  const maxFrames = Math.ceil(40 / (STEP_MS / 1000)) + 10;

  while (frames < maxFrames) {
    G.frame(STEP_MS);
    frames++;
    const uiLastPlacement = G.run('game.ui.lastPlacement');
    if (uiLastPlacement !== null) lastPlacementNull = false;
    const toast = G.run('game.ui.enemyToast ? JSON.parse(JSON.stringify(game.ui.enemyToast)) : null');
    if (toast && !toastSeen) {
      toastSeen = true;
      toastFrame = frames;
      toastSnapshot = toast;
    } else if (!toast && toastSeen && toastClearedFrame === -1) {
      toastClearedFrame = frames;
    }
    const stepEvents = G.run('game.sim.lastEvents') || [];
    if (stepEvents.some((event) => event.type === 'place_result' && event.side === 'red' && event.ok)) enemyPlaced = true;
    const state = G.state();
    if (state.winner !== null) {
      winner = state.winner;
      break;
    }
  }

  check(winner !== null, `AI round reaches a winner (frames=${frames})`);
  check(lastPlacementNull, 'red placements never touch ui.lastPlacement');
  check(toastSeen, 'ui.enemyToast appears at the first successful red placement');
  if (toastSeen) {
    check(toastSnapshot.side === 'red' && typeof toastSnapshot.text === 'string' && toastSnapshot.text.length > 0, 'enemyToast carries text and side');
    check(typeof toastSnapshot.x === 'number' && typeof toastSnapshot.y === 'number', 'enemyToast has numeric position');
    check(toastClearedFrame !== -1, 'enemyToast is removed later');
    if (toastClearedFrame !== -1) {
      const seconds = ((toastClearedFrame - toastFrame) * STEP_MS) / 1000;
      near(seconds, toastDuration, 0.06, 'enemyToast lasts about toastDuration');
    }
  }
  check(enemyPlaced, 'red AI places at least one world item during the round');

  // Restart recreates AI controllers with a new seed for the new round.
  const beforeRed = G.run('game.controllers.red');
  const beforeRound = G.run('game.sim.roundNumber');
  G.clickRestart();
  const afterRed = G.run('game.controllers.red');
  check(afterRed !== beforeRed, 'restart creates a fresh AI controller');
  check(G.run('game.controllers.red instanceof AiController'), 'red stays an AI controller after restart');
  check(G.run('game.sim.roundNumber') === beforeRound + 1, 'restart advances roundNumber');
  const expectedSeed = G.run('CONFIG.sim.seed + game.sim.roundNumber');
  const actualState = G.run('game.controllers.red.rng.state');
  const expectedState = G.run(`(() => { const r = new Rng(${expectedSeed} * 2654435761 + 2); r.range(CONFIG.ai.openingWindow[0], CONFIG.ai.openingWindow[1]); return r.state; })()`);
  check(actualState === expectedState, 'new AI controller is seeded with CONFIG.sim.seed + roundNumber');
  G.frame(STEP_MS);
  check(G.state().mode.red === 'ai', 'mode survives restart');
}

function makeRendererSandbox() {
  const code = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
  const sandbox = { console, Math };
  vm.createContext(sandbox);
  sandbox.window = sandbox;
  vm.runInContext(code('config.js'), sandbox, { filename: 'config.js' });
  vm.runInContext(code('ink.js'), sandbox, { filename: 'ink.js' });
  vm.runInContext(
    'var drawStickFigure = function () {}; var drawChargeOrb = function () {}; var drawEquipment = function () {};' +
    'var drawEquipmentHud = function () {}; var drawItemIcon = function () {};',
    sandbox,
  );
  vm.runInContext(code('renderer.js'), sandbox, { filename: 'renderer.js' });
  vm.runInContext(
    'globalThis.__trace = [];' +
    'drawInkBar = function (ctx, ink, bar) { __trace.push("inkEnemy:" + ink.tag + ":" + bar.x); };',
    sandbox,
  );
  return sandbox;
}

function testRendererStages() {
  const sandbox = makeRendererSandbox();
  const api = vm.runInContext('({ Renderer, CONFIG })', sandbox);
  const expectedStages = [
    'background', 'healthBar:blue', 'healthBar:red', 'world',
    'fighter:blue', 'fighter:red', 'equipment:blue', 'equipment:red',
    'chargeOrb:blue', 'chargeOrb:red', 'projectiles', 'drawing', 'drawingDebug',
    'toast', 'toast:enemy', 'recognitionDebug', 'placementDebug', 'ink', 'inkEnemy', 'chips',
  ];
  check(JSON.stringify(Array.from(api.Renderer.STAGES)) === JSON.stringify(expectedStages), 'Renderer.STAGES has 20 stages in the required order');

  const ctxMock = makeCtxMock({ record: true });
  const sandboxSim = {
    fighters: {
      blue: { x: 100, y: 380, hp: 100, state: 'idle', facing: 1 },
      red: { x: 800, y: 380, hp: 100, state: 'idle', facing: -1 },
    },
    world: { render() {}, renderChips() {} },
    projectiles: { render() {} },
    inks: {
      blue: { value: 60, max: 100, tag: 'blue', render() { vm.runInContext('__trace.push("ink:blue")', sandbox); } },
      red: { value: 40, max: 100, tag: 'red', render() {} },
    },
  };
  const drawing = { owner: 'blue', render() {}, renderDebug() {} };
  const renderer = new api.Renderer(ctxMock);

  const baseFrame = (overrides = {}) => ({
    sim: sandboxSim,
    ui: { toast: null, lastRecognition: null, lastPlacement: null, enemyToast: null },
    drawing,
    inkSide: 'blue',
    ...overrides,
  });

  const stages = [];
  vm.runInContext('__trace.length = 0', sandbox);
  renderer.render(baseFrame({ showEnemyInk: false }), { onStage: (name) => stages.push(name) });
  check(JSON.stringify(stages) === JSON.stringify(expectedStages), 'onStage receives all 20 stages in order');
  check(vm.runInContext('__trace.join(",")', sandbox) === 'ink:blue', 'inkEnemy does not draw when showEnemyInk is false');

  vm.runInContext('__trace.length = 0', sandbox);
  renderer.render(baseFrame({ showEnemyInk: true }));
  const trace = vm.runInContext('__trace.join(",")', sandbox);
  check(trace === `ink:blue,inkEnemy:red:${api.CONFIG.ink.enemyBar.x}`, `inkEnemy draws the enemy ink bar at enemyBar.x when enabled (got ${trace})`);

  const toastCtx = makeCtxMock({ record: true });
  const toastRenderer = new api.Renderer(toastCtx);
  toastRenderer.render(baseFrame({
    showEnemyInk: false,
    ui: {
      toast: null,
      lastRecognition: null,
      lastPlacement: null,
      enemyToast: { text: 'جدار', x: 500, y: 250, age: 0.1, side: 'red' },
    },
  }));
  const enemyText = toastCtx.calls.find((call) => call.name === 'fillText' && call.args[0] === 'جدار');
  check(Boolean(enemyText), 'toast:enemy draws the enemy toast text');
  const colorCall = toastCtx.calls.find((call) => call.name === 'fillText' && call.args[0] === 'جدار');
  check(Boolean(colorCall), 'enemy toast text is rendered');
}

try {
  testParseModeQuery();
  testControllersByMode();
  testAiRoundThroughGame();
  testRendererStages();
} catch (error) {
  failures.push(`fatal: ${error.stack || error}`);
}

console.log(`Passed checks: ${passed}`);
console.log(`Failed checks: ${failures.length}`);
if (failures.length > 0) {
  console.log('Failures:');
  for (const failure of failures.slice(0, 40)) console.log(`  - ${failure}`);
  process.exitCode = 1;
} else {
  process.exitCode = 0;
}
