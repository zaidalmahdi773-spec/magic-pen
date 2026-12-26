'use strict';

// Browser smoke checks: index round, missing templates, and the three gallery pages.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { launch, findChrome } = require('./browser.js');
const strokes = require('../tests/helpers/strokes.js');

const ROOT = path.resolve(__dirname, '..');
const SMOKE_DIR = path.join(ROOT, 'reports', 'smoke');
const SCREENS_FILE = path.join(ROOT, 'tests', 'golden', 'screens.json');
const GOLDEN_FILE = path.join(ROOT, 'tests', 'golden', 'golden.json');
const STEP_MS = 16.67;
const DURATION_TOLERANCE = 0.02;

const SCREEN_NAMES = {
  charge: 'smoke-1-charge.png',
  projectiles: 'smoke-2-projectiles.png',
  end: 'smoke-3-end.png',
  wallEnd: 'smoke-4-wall-end.png',
  equipment: 'smoke-5-equipment.png',
  ai: 'smoke-6-ai.png',
  drawLab: 'smoke-draw-lab.png',
  equipmentGallery: 'smoke-equipment-gallery.png',
  itemsGallery: 'smoke-items-gallery.png',
  poseGallery: 'smoke-pose-gallery.png',
  stage1: 'smoke-stage-1.png',
  stage2: 'smoke-stage-2-powers.png',
  fxHit1: 'smoke-fx-hit-1.png',
  fxHit2: 'smoke-fx-hit-2.png',
  fxFocus: 'smoke-fx-focus.png',
};

const updatedScreens = [];
let totalPassed = 0;
let totalFailed = 0;

function makeScenario(label) {
  let passed = 0;
  let failed = 0;
  let committed = false;
  return {
    check(condition, message) {
      if (condition) {
        passed++;
        return true;
      }
      failed++;
      console.log(`  FAIL [${label}] ${message}`);
      return false;
    },
    finish() {
      // Commit counters once so a retried scenario is never counted twice.
      if (!committed) {
        committed = true;
        totalPassed += passed;
        totalFailed += failed;
      }
      console.log(`${failed === 0 ? 'PASS' : 'FAIL'} ${label} (${passed} passed, ${failed} failed)`);
      return failed === 0;
    },
  };
}

// Chrome can crash during a headless run on Windows; retry such infrastructure failures once.
function isBrowserCrash(error) {
  const text = String((error && error.message) || error);
  return /CDP connection closed|CDP WebSocket|CDP connection is not open|Target closed|Page is closed|Chrome exited|ECONNRESET|ECONNREFUSED|Timed out waiting for Chrome/i.test(text);
}

async function runScenario(label, run) {
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      await run();
      return;
    } catch (error) {
      if (error && error.code === 'NO_CHROME') {
        console.log(`FAIL ${label} (Chrome unavailable)`);
        totalFailed++;
        return;
      }
      if (attempt === 1 && isBrowserCrash(error)) {
        console.log(`RETRY ${label} after browser failure: ${error.message}`);
        await sleep(500);
        continue;
      }
      console.log(`FAIL ${label} (exception: ${error.message})`);
      totalFailed++;
      return;
    }
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function screenshotPath(name) {
  return path.join(SMOKE_DIR, name);
}

function sha1File(filePath) {
  return crypto.createHash('sha1').update(fs.readFileSync(filePath)).digest('hex');
}

function relativeKey(filePath) {
  return path.relative(ROOT, filePath).split(path.sep).join('/');
}

async function getState(page) {
  return page.evaluate(() => window.__debug.getState());
}

async function advanceUntilWinner(page, initialChunkMs = 10000, maxSingleSteps = 2000) {
  if (initialChunkMs > 0) await page.advance(initialChunkMs, STEP_MS);
  let state = await getState(page);
  let steps = 0;
  while (state.winner === null && steps < maxSingleSteps) {
    await page.advance(STEP_MS, STEP_MS);
    state = await getState(page);
    steps++;
  }
  return state;
}

async function scenarioIndexAndDrawing() {
  const scenario = makeScenario('index manual-clock round + wall drawing');
  const browser = await launch();
  try {
    return await runIndexAndDrawing(browser, scenario);
  } finally {
    await browser.close();
  }
}

async function runIndexAndDrawing(browser, scenario) {
  // Round 1: no input; equivalent to S2 golden round 1.
  const page = await browser.newPage();
  try {
    await page.useManualClock();
    await page.goto('index.html?ai=off&fx=off');

    await page.advance(1000, STEP_MS);
    let state = await getState(page);
    scenario.check(
      state.fighters.blue.state === 'charge' && state.fighters.red.state === 'charge',
      `at 1.0s both fighters are charging (got ${state.fighters.blue.state}/${state.fighters.red.state})`,
    );
    const chargeShot = screenshotPath(SCREEN_NAMES.charge);
    await page.screenshot(chargeShot);
    updatedScreens.push(chargeShot);

    await page.advance(1000, STEP_MS);
    state = await getState(page);
    scenario.check(
      state.projectiles.length === 2 && state.projectiles.every((projectile) => projectile.state === 'flying'),
      `near 2.0s both projectiles are flying (got ${JSON.stringify(state.projectiles)})`,
    );
    const flyingShot = screenshotPath(SCREEN_NAMES.projectiles);
    await page.screenshot(flyingShot);
    updatedScreens.push(flyingShot);

    // Jump safely close to the end, then single-step so the winner frame is exact.
    await page.advance(10000, STEP_MS);
    state = await getState(page);
    let guard = 0;
    while (state.winner === null && guard < 2000) {
      await page.advance(STEP_MS, STEP_MS);
      state = await getState(page);
      guard++;
    }
    const clock = await page.evaluate(() => window.__manualClock.now);
    scenario.check(state.winner !== null, 'round reaches a winner');
    const endShot = screenshotPath(SCREEN_NAMES.end);
    await page.screenshot(endShot);
    updatedScreens.push(endShot);

    const durationSec = (clock - STEP_MS) / 1000;
    const golden = JSON.parse(fs.readFileSync(GOLDEN_FILE, 'utf8'));
    const expected = golden.scenarios['S2-ranged'].steps.find((step) => step.stepMs === STEP_MS).rounds[0];
    scenario.check(state.winner === expected.winner, `winner matches S2 golden (${state.winner} vs ${expected.winner})`);
    scenario.check(
      state.fighters.blue.hp === expected.hp.blue && state.fighters.red.hp === expected.hp.red,
      `hp matches S2 golden (${state.fighters.blue.hp}/${state.fighters.red.hp} vs ${expected.hp.blue}/${expected.hp.red})`,
    );
    scenario.check(
      Math.abs(durationSec - expected.durationSec) <= DURATION_TOLERANCE,
      `duration ${durationSec.toFixed(4)}s matches S2 golden ${expected.durationSec.toFixed(4)}s (+/- ${DURATION_TOLERANCE}s)`,
    );
    const errors = page.consoleErrors();
    scenario.check(errors.length === 0, `no console errors in index round: ${errors.join(' | ')}`);
  } finally {
    await page.close();
  }

  // New round in a fresh page: draw a real-mouse wall at 1.2s.
  const wallPage = await browser.newPage();
  try {
    await wallPage.useManualClock();
    await wallPage.goto('index.html?ai=off&fx=off');
    await wallPage.advance(1200, STEP_MS);
    const before = await getState(wallPage);
    const wallPoints = strokes.verticalLine(300, 80, 180);
    const pagePoints = [];
    for (const [x, y] of wallPoints) {
      pagePoints.push(await wallPage.canvasToPage(x, y, '#game'));
    }
    await wallPage.mouse.drag(pagePoints, { stepsPerSegment: 1 });
    await wallPage.advance(500, STEP_MS);
    const placed = await getState(wallPage);
    scenario.check(
      Boolean(placed.lastRecognition) && placed.lastRecognition.accepted === true && placed.lastRecognition.label === 'wall',
      `mouse wall gesture is recognized as wall (got ${JSON.stringify(placed.lastRecognition)})`,
    );
    scenario.check(
      Boolean(placed.lastPlacement) && placed.lastPlacement.ok === true,
      `wall placement succeeds at 1.2s (got ${JSON.stringify(placed.lastPlacement)})`,
    );
    scenario.check(
      placed.items.some((item) => item.type === 'wall' && item.owner === 'blue'),
      `a wall item exists after placement (got ${JSON.stringify(placed.items)})`,
    );
    scenario.check(
      before.items.length === 0,
      `new round starts without items (got ${before.items.length})`,
    );
    const wallEnd = await advanceUntilWinner(wallPage, 10000);
    scenario.check(wallEnd.winner !== null, 'wall round reaches a winner');
    const wallEndShot = screenshotPath(SCREEN_NAMES.wallEnd);
    await wallPage.screenshot(wallEndShot);
    updatedScreens.push(wallEndShot);
    const wallErrors = wallPage.consoleErrors();
    scenario.check(wallErrors.length === 0, `no console errors in wall round: ${wallErrors.join(' | ')}`);
  } finally {
    await wallPage.close();
  }

  return scenario.finish();
}

async function scenarioEquipment() {
  const scenario = makeScenario('equipment drawing round');
  const browser = await launch();
  try {
    const page = await browser.newPage();
    try {
      await page.useManualClock();
      await page.goto('index.html?ai=off&fx=off');
      await page.advance(1200, STEP_MS);

      const swordPoints = [];
      for (const [x, y] of strokes.diagonalLine(450, 150, 120, -45)) {
        swordPoints.push(await page.canvasToPage(x, y, '#game'));
      }
      await page.mouse.drag(swordPoints, { stepsPerSegment: 1 });
      await page.advance(500, STEP_MS);
      let state = await getState(page);
      scenario.check(
        Boolean(state.fighters.blue.equipment) && state.fighters.blue.equipment.weapon && state.fighters.blue.equipment.weapon.type === 'sword',
        `sword is equipped on blue (got ${JSON.stringify(state.fighters.blue.equipment)})`,
      );

      const shieldPoints = [];
      for (const [x, y] of strokes.circle(620, 250, 40)) {
        shieldPoints.push(await page.canvasToPage(x, y, '#game'));
      }
      await page.mouse.drag(shieldPoints, { stepsPerSegment: 1 });
      await page.advance(500, STEP_MS);
      state = await getState(page);
      const equipment = state.fighters.blue.equipment || {};
      scenario.check(
        Boolean(equipment.offhand) && equipment.offhand.type === 'shield',
        `shield is equipped on blue (got ${JSON.stringify(equipment)})`,
      );
      scenario.check(
        Boolean(equipment.weapon) && equipment.weapon.durability === 4 && equipment.offhand.durability === 3,
        `both equipment pieces start with full durability (got ${JSON.stringify(equipment)})`,
      );
      scenario.check(
        Boolean(state.lastPlacement) && state.lastPlacement.ok === true,
        `equipment placement reports ok (got ${JSON.stringify(state.lastPlacement)})`,
      );
      const shot = screenshotPath(SCREEN_NAMES.equipment);
      await page.screenshot(shot);
      updatedScreens.push(shot);
      const errors = page.consoleErrors();
      scenario.check(errors.length === 0, `no console errors while equipping: ${errors.join(' | ')}`);
    } finally {
      await page.close();
    }
  } finally {
    await browser.close();
  }
  return scenario.finish();
}

async function scenarioAiRound() {
  const scenario = makeScenario('ai round');
  const browser = await launch();
  try {
    const page = await browser.newPage();
    try {
      await page.useManualClock();
      await page.goto('index.html?ai=normal&fx=off');
      let state = await getState(page);
      let elapsed = 0;
      let redPlaced = false;
      let shotTaken = false;
      let firstEquipElapsed = null;
      while (state.winner === null && elapsed < 25000) {
        await page.advance(250, STEP_MS);
        elapsed += 250;
        state = await getState(page);
        const redEquipment = state.fighters.red.equipment || {};
        const redWorldItem = state.items.some((item) => item.owner === 'red');
        const hasEquipment = Boolean(redEquipment.weapon || redEquipment.offhand);
        if (redWorldItem || hasEquipment) redPlaced = true;
        if (hasEquipment && firstEquipElapsed === null) firstEquipElapsed = elapsed;
        if (!shotTaken && (redWorldItem || (firstEquipElapsed !== null && elapsed >= firstEquipElapsed + 500))) {
          shotTaken = true;
          const shot = screenshotPath(SCREEN_NAMES.ai);
          await page.screenshot(shot);
          updatedScreens.push(shot);
        }
      }
      while (state.winner === null && elapsed < 45000) {
        await page.advance(250, STEP_MS);
        elapsed += 250;
        state = await getState(page);
      }
      if (!shotTaken) {
        const shot = screenshotPath(SCREEN_NAMES.ai);
        await page.screenshot(shot);
        updatedScreens.push(shot);
        shotTaken = true;
        scenario.check(false, 'red AI never equipped or placed anything before the round ended');
      }
      scenario.check(state.mode.red === 'ai' && state.mode.redDifficulty === 'normal', `ai=normal mode is active (got ${JSON.stringify(state.mode)})`);
      scenario.check(redPlaced, 'red AI placed at least one item during the round');
      scenario.check(shotTaken, 'ai screenshot was captured while red had a placed item');
      scenario.check(state.winner !== null, 'ai round reaches a winner');
      const errors = page.consoleErrors();
      scenario.check(errors.length === 0, `no console errors in ai round: ${errors.join(' | ')}`);
    } finally {
      await page.close();
    }
  } finally {
    await browser.close();
  }
  return scenario.finish();
}

async function scenarioAiDemo() {
  const scenario = makeScenario('ai demo');
  const browser = await launch();
  try {
    const page = await browser.newPage();
    try {
      await page.useManualClock();
      await page.goto('index.html?blueai=hard&ai=normal&fx=off');
      let state = await getState(page);
      let elapsed = 0;
      while (state.winner === null && elapsed < 45000) {
        await page.advance(250, STEP_MS);
        elapsed += 250;
        state = await getState(page);
      }
      scenario.check(state.mode.blue === 'ai' && state.mode.blueDifficulty === 'hard', `blueai=hard mode is active (got ${JSON.stringify(state.mode)})`);
      scenario.check(state.mode.red === 'ai' && state.mode.redDifficulty === 'normal', 'red AI normal is active in the demo');
      scenario.check(state.drawing.enabled === false, 'drawing is disabled in the AI demo');
      scenario.check(state.winner !== null, 'ai demo round reaches a winner');
      const errors = page.consoleErrors();
      scenario.check(errors.length === 0, `no console errors in ai demo: ${errors.join(' | ')}`);
    } finally {
      await page.close();
    }
  } finally {
    await browser.close();
  }
  return scenario.finish();
}

async function scenarioStage() {
  const scenario = makeScenario('stage round + five powers');
  const browser = await launch();
  try {
    const page = await browser.newPage();
    try {
      await page.useManualClock();
      await page.goto('stage/index.html?seed=1');
      await page.advance(10000, STEP_MS);
      let state = await page.evaluate('window.__stage.getState()');
      scenario.check(state.seed === 1, `stage uses ?seed=1 (got ${state.seed})`);
      scenario.check(state.status === 'playing' || state.finished, `stage is running (got ${state.status})`);
      const stageErrors = page.consoleErrors();
      scenario.check(stageErrors.length === 0, `no console errors in stage: ${stageErrors.join(' | ')}`);
      const firstShot = screenshotPath(SCREEN_NAMES.stage1);
      await page.screenshot(firstShot);
      updatedScreens.push(firstShot);

      const before = state;
      const gestures = [
        { name: 'bridge', points: strokes.line(280, 300, 520, 302), check: (s) => s.powers.bridges.length > 0 },
        { name: 'wall', points: strokes.verticalLine(600, 200, 380), check: (s) => s.powers.walls.length > 0 },
        { name: 'shield', points: strokes.circle(480, 300, 45), check: (s) => s.powers.shields.length > 0 },
        { name: 'slash', points: strokes.diagonalLine(470, 300, 140, -45), check: (s) => s.powers.slashes.length > 0 },
        { name: 'strike', points: Array.from({ length: 12 }, (_, i) => [260 + (i % 2 ? 40 : 0), 340 + i * 12]), check: (s) => s.powers.bolts.length > 0 },
      ];
      let minInk = before.ink;
      for (const gesture of gestures) {
        const pagePoints = [];
        for (const point of gesture.points) {
          const [x, y] = Array.isArray(point) ? point : [point.x, point.y];
          pagePoints.push(await page.canvasToPage(x, y, '#stage'));
        }
        await page.mouse.drag(pagePoints, { stepsPerSegment: 1 });
        await page.advance(250, STEP_MS);
        state = await page.evaluate('window.__stage.getState()');
        scenario.check(gesture.check(state), `${gesture.name} gesture produced its effect`);
        minInk = Math.min(minInk, state.ink);
        await page.advance(1000, STEP_MS);
      }
      state = await page.evaluate('window.__stage.getState()');
      scenario.check(minInk < before.ink - 20, `the five gestures spent ink (low ${minInk.toFixed(2)} from ${before.ink.toFixed(2)})`);
      scenario.check(state.powers.bridges.length > 0, 'bridge exists after the gestures');
      scenario.check(state.powers.walls.length > 0, 'wall exists after the gestures');
      scenario.check(state.powers.shields.length > 0, 'shield exists after the gestures');
      const secondShot = screenshotPath(SCREEN_NAMES.stage2);
      await page.screenshot(secondShot);
      updatedScreens.push(secondShot);
      scenario.check(page.consoleErrors().length === 0, `no console errors after the powers: ${page.consoleErrors().join(' | ')}`);

      // Compare the first 10s with the vm harness for the same seed.
      const { loadStage } = require('../tests/helpers/stage-harness.js');
      const G = loadStage({ seed: 1 });
      // Reproduce the manual clock exactly: first frame 1/60, then 598 x 16.67ms, then the 14.67ms remainder.
      G.step(1, 1 / 60);
      G.step(598, 16.67 / 1000);
      G.step(1, 14.67 / 1000);
      const vm = G.state();
      scenario.check(Math.abs(vm.hero.x - before.hero.x) <= 1e-6, `stage hero x matches vm (${vm.hero.x} vs ${before.hero.x})`);
      scenario.check(Math.abs(vm.ink - before.ink) <= 1e-6, `stage ink matches vm (${vm.ink} vs ${before.ink})`);
      scenario.check(vm.enemiesAlive === before.enemiesAlive, `stage enemies match vm (${vm.enemiesAlive} vs ${before.enemiesAlive})`);
    } finally {
      await page.close();
    }
  } finally {
    await browser.close();
  }
  return scenario.finish();
}

async function scenarioFxHits() {
  const scenario = makeScenario('fx hit moments');
  const browser = await launch();
  try {
    const page = await browser.newPage();
    try {
      await page.useManualClock();
      await page.goto('index.html?ai=off');
      let shots = 0;
      let lastTotal = 200;
      let guard = 0;
      while (shots < 2 && guard < 3000) {
        await page.advance(STEP_MS, STEP_MS);
        guard++;
        const state = await getState(page);
        const total = state.fighters.blue.hp + state.fighters.red.hp;
        if (total < lastTotal) {
          const shot = screenshotPath(shots === 0 ? SCREEN_NAMES.fxHit1 : SCREEN_NAMES.fxHit2);
          await page.screenshot(shot);
          updatedScreens.push(shot);
          shots++;
        }
        lastTotal = total;
      }
      scenario.check(shots === 2, `two hit moments were captured (got ${shots})`);
      const fxState = await page.evaluate('window.__debug.getState().fx.enabled');
      scenario.check(fxState === true, 'fx stays enabled without ?fx=off');

      // Hold a stroke so the focus bar and the slowdown are visible, then capture them.
      const full = await page.evaluate('window.__debug.getState().focus.credit');
      const from = await page.canvasToPage(260, 300, '#game');
      const to = await page.canvasToPage(460, 300, '#game');
      await page.mouseDown(from.x, from.y);
      for (let i = 1; i <= 4; i++) {
        await page.mouseMove(from.x + ((to.x - from.x) * i) / 4, from.y);
      }
      await page.advance(400, STEP_MS);
      const drawingState = await page.evaluate('window.__debug.getState()');
      scenario.check(drawingState.focus.slow === true, `focus slows the round while drawing (got ${JSON.stringify(drawingState.focus)})`);
      scenario.check(drawingState.focus.credit < full, `focus credit drains while drawing (${drawingState.focus.credit} from ${full})`);
      const focusShot = screenshotPath(SCREEN_NAMES.fxFocus);
      await page.screenshot(focusShot);
      updatedScreens.push(focusShot);
      await page.mouseUp(to.x, to.y);
      const errors = page.consoleErrors();
      scenario.check(errors.length === 0, `no console errors during fx hits: ${errors.join(' | ')}`);
    } finally {
      await page.close();
    }
  } finally {
    await browser.close();
  }
  return scenario.finish();
}

async function scenarioMissingTemplates() {
  const scenario = makeScenario('missing templates');
  const browser = await launch({ blockPaths: ['data/templates.js'] });
  try {
    const page = await browser.newPage();
    try {
      await page.useManualClock();
      await page.goto('index.html?ai=off&fx=off');
      const recognizerNull = await page.evaluate('typeof game !== "undefined" && game.recognizer === null');
      scenario.check(recognizerNull, 'recognizer is null when templates are absent');
      await page.advance(1000, STEP_MS);
      const state = await getState(page);
      scenario.check(
        state.fighters.blue.state === 'charge' && state.fighters.red.state === 'charge',
        `game loop works without templates (got ${state.fighters.blue.state}/${state.fighters.red.state})`,
      );
      // Ignore only the templates 404 itself; any JS exception must fail.
      page.ignore([/data\/templates\.js/]);
      const errors = page.consoleErrors();
      scenario.check(errors.length === 0, `no JS exceptions (got ${errors.join(' | ')})`);
    } finally {
      await page.close();
    }
  } finally {
    await browser.close();
  }
  return scenario.finish();
}

async function scenarioFixedStep() {
  const scenario = makeScenario('fixed timestep browser round');
  const transforms = {
    'config.js': (code) => {
      if (!code.includes('fixedStep: null')) throw new Error('fixedStep: null not found in config.js');
      return code.replace('fixedStep: null', 'fixedStep: 1 / 60');
    },
  };
  const browser = await launch({ transforms });
  try {
    const page = await browser.newPage();
    try {
      await page.useManualClock();
      await page.goto('index.html?ai=off&fx=off');
      const fixedStep = await page.evaluate('game.stepper ? CONFIG.sim.fixedStep : null');
      scenario.check(typeof fixedStep === 'number' && Math.abs(fixedStep - 1 / 60) < 1e-12, `fixedStep is 1/60 in browser (got ${fixedStep})`);
      await page.advance(10000, STEP_MS);
      let state = await getState(page);
      let guard = 0;
      while (state.winner === null && guard < 2000) {
        await page.advance(STEP_MS, STEP_MS);
        state = await getState(page);
        guard++;
      }
      const clock = await page.evaluate(() => window.__manualClock.now);
      const durationSec = (clock - STEP_MS) / 1000;
      const golden = JSON.parse(fs.readFileSync(GOLDEN_FILE, 'utf8'));
      const expected = golden.scenarios['S2-ranged'].steps.find((step) => step.stepMs === STEP_MS).rounds[0];
      scenario.check(state.winner !== null, 'fixed-step round reaches a winner');
      scenario.check(state.winner === expected.winner, `fixed-step winner matches S2 golden (${state.winner} vs ${expected.winner})`);
      scenario.check(
        state.fighters.blue.hp === expected.hp.blue && state.fighters.red.hp === expected.hp.red,
        `fixed-step hp matches S2 golden (${state.fighters.blue.hp}/${state.fighters.red.hp} vs ${expected.hp.blue}/${expected.hp.red})`,
      );
      scenario.check(
        Math.abs(durationSec - expected.durationSec) <= 0.1,
        `fixed-step duration ${durationSec.toFixed(4)}s matches S2 golden ${expected.durationSec.toFixed(4)}s (+/- 0.1s)`,
      );
      const errors = page.consoleErrors();
      scenario.check(errors.length === 0, `no console errors in fixed-step round: ${errors.join(' | ')}`);
    } finally {
      await page.close();
    }
  } finally {
    await browser.close();
  }
  return scenario.finish();
}

async function scenarioGalleries() {
  const scenario = makeScenario('gallery pages');
  const browser = await launch();
  try {
    const pages = [
      { file: 'tests/draw-lab.html', name: SCREEN_NAMES.drawLab },
      { file: 'tests/items-gallery.html', name: SCREEN_NAMES.itemsGallery },
      { file: 'tests/equipment-gallery.html', name: SCREEN_NAMES.equipmentGallery },
      { file: 'tests/pose-gallery.html', name: SCREEN_NAMES.poseGallery },
    ];
    for (const entry of pages) {
      const page = await browser.newPage();
      try {
        await page.goto(entry.file);
        await sleep(150);
        const errors = page.consoleErrors();
        scenario.check(errors.length === 0, `${entry.file} has no console errors (got ${errors.join(' | ')})`);
        const shot = screenshotPath(entry.name);
        await page.screenshot(shot);
        updatedScreens.push(shot);
        scenario.check(fs.existsSync(shot) && fs.statSync(shot).size > 0, `${entry.name} was written`);
      } finally {
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
  return scenario.finish();
}

function checkScreens(options) {
  const current = {};
  for (const file of updatedScreens) {
    if (fs.existsSync(file)) current[relativeKey(file)] = sha1File(file);
  }
  if (options.updateScreens) {
    const doc = {
      version: 1,
      algorithm: 'sha1',
      note: 'Generated by node tools/smoke.js --update-screens.',
      screens: current,
    };
    fs.mkdirSync(path.dirname(SCREENS_FILE), { recursive: true });
    fs.writeFileSync(SCREENS_FILE, JSON.stringify(doc, null, 2) + '\n');
    console.log(`PASS screens updated (${Object.keys(current).length} files)`);
    totalPassed++;
    return true;
  }
  if (!fs.existsSync(SCREENS_FILE)) {
    if (options.checkScreens) {
      console.log('FAIL screens.json is missing');
      totalFailed++;
      return false;
    }
    console.log('WARNING: tests/golden/screens.json is missing; run node tools/smoke.js --update-screens');
    return true;
  }
  const stored = JSON.parse(fs.readFileSync(SCREENS_FILE, 'utf8')).screens || {};
  const changed = [];
  const keys = new Set([...Object.keys(stored), ...Object.keys(current)]);
  for (const key of keys) {
    if (!(key in stored)) changed.push(`${key} (new)`);
    else if (!(key in current)) changed.push(`${key} (missing)`);
    else if (stored[key] !== current[key]) changed.push(`${key} (hash changed)`);
  }
  if (changed.length > 0) {
    const label = options.checkScreens ? 'FAIL' : 'WARNING';
    console.log(`${label} screens differ: ${changed.join(', ')}`);
    if (options.checkScreens) {
      totalFailed++;
      return false;
    }
    console.log('WARNING: screen hashes differ from tests/golden/screens.json; run --update-screens only if intended.');
    return true;
  }
  console.log(`PASS screens match (${Object.keys(current).length} files)`);
  totalPassed++;
  return true;
}

async function main() {
  const args = process.argv.slice(2);
  const options = {
    updateScreens: args.includes('--update-screens'),
    checkScreens: args.includes('--check-screens'),
  };
  if (options.updateScreens && options.checkScreens) {
    console.error('Use either --update-screens or --check-screens, not both.');
    process.exitCode = 1;
    return;
  }
  fs.mkdirSync(SMOKE_DIR, { recursive: true });

  try {
    findChrome();
  } catch (error) {
    if (error && error.code === 'NO_CHROME') {
      console.error('تخطي فحص الدخان: Google Chrome غير متوفر.');
      process.exitCode = 2;
      return;
    }
    throw error;
  }

  await runScenario('index manual-clock round + wall drawing', scenarioIndexAndDrawing);
  await runScenario('equipment drawing round', scenarioEquipment);
  await runScenario('ai round', scenarioAiRound);
  await runScenario('ai demo', scenarioAiDemo);
  await runScenario('missing templates', scenarioMissingTemplates);
  await runScenario('stage round + five powers', scenarioStage);
  await runScenario('fx hit moments', scenarioFxHits);
  await runScenario('gallery pages', scenarioGalleries);
  await runScenario('fixed timestep browser round', scenarioFixedStep);

  checkScreens(options);

  console.log(`Passed checks: ${totalPassed}`);
  console.log(`Failed checks: ${totalFailed}`);
  process.exitCode = totalFailed > 0 ? 1 : 0;
}

main().catch((error) => {
  if (error && error.code === 'NO_CHROME') {
    console.error('تخطي فحص الدخان: Google Chrome غير متوفر.');
    process.exitCode = 2;
    return;
  }
  console.error(`FAIL smoke fatal: ${error.stack || error}`);
  console.log(`Passed checks: ${totalPassed}`);
  console.log(`Failed checks: ${totalFailed + 1}`);
  process.exitCode = 1;
});
