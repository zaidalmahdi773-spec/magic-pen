'use strict';

// Task 09 tests: progress.js (learned drawings, pages, achievements, bank),
// the grey "لم تتعلمها بعد" ghost, the ink buttons, the page tracing and the
// sketchbook screen.
const { loadStage } = require('./helpers/stage-harness.js');
const { makeAsserter } = require('./helpers/assert.js');

const asserter = makeAsserter('progress');
const check = (condition, message) => asserter.ok(condition, message);

function fresh(search) {
  return loadStage({ seed: 1, dir: 'stage-v2', search });
}

const pts = (points) => points.map((p) => ({ x: p[0], y: p[1] }));

function circle(cx, cy, r, n = 41) {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / (n - 1)) * Math.PI * 2;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  });
}

function line(x1, y1, x2, y2, n = 21) {
  return Array.from({ length: n }, (_, i) => [x1 + (x2 - x1) * (i / (n - 1)), y1 + (y2 - y1) * (i / (n - 1))]);
}

// ---------- 1. start state: bridge and slash only ----------
{
  const G = fresh();
  const progress = G.state().progress;
  check(progress.learned.join(',') === 'bridge,slash', `the player starts with bridge and slash (${progress.learned.join(',')})`);
  check(progress.achievements.length === 0 && progress.bank === 0, 'progress starts empty');
  check(progress.upgrades && typeof progress.upgrades === 'object', 'progress keeps an upgrade ledger');
  const states = Object.fromEntries(progress.drawings.map((d) => [d.id, d.state]));
  check(states.bridge === 'learned' && states.slash === 'learned', 'the two starters are learned');
  check(states.rock === 'unknown' && states.heal === 'unknown', 'the other drawings start unknown');

  // The unseen self ink has no button yet; magic and env show their starters.
  check(G.elements['ink-self'].hidden === true, 'the self ink button starts hidden');
  check(G.elements['ink-magic'].hidden === false && G.elements['ink-env'].hidden === false, 'magic and env show at the start');
}

// ---------- 2. an unlearned drawing is a grey ghost with no cost ----------
{
  const G = fresh();
  G.run('S.enemies = []; S.projectiles.length = 0; S.camX = 0; S.hero.x = 84; S.hero.y = 462; S.hero.vx = 0; S.command = "stop"; S.inks.magic = 100; selectInk("magic")');
  const rock = pts(circle(500, 280, 45));
  const result = G.stroke(rock, { ink: 'magic' });
  check(result.power === 'rock' && result.reason === 'unlearned' && result.cost === 0 && result.accepted === false,
    `an unlearned rock is a free ghost (${result.reason})`);
  check(G.state().inks.magic === 100, 'the ghost spends no ink');
  check(G.state().powers.casts.length === 0, 'the ghost never casts');

  // The preview says "لم تتعلمها بعد" and the drawing is now seen.
  G.run('S.stroke = { points: [] }');
  G.run(`S.strokePreview = gateUnlearned(classifyStroke(${JSON.stringify(rock)}, buildStrokeContext(${JSON.stringify(rock)}), 'magic'))`);
  const preview = G.run('S.strokePreview && { label: S.strokePreview.label, cost: S.strokePreview.cost, unlearned: S.strokePreview.unlearned }');
  check(preview && preview.label === 'لم تتعلمها بعد' && preview.cost === 0 && preview.unlearned,
    'the unlearned ghost says "لم تتعلمها بعد" and costs nothing');
  const state = G.state().progress.drawings.find((d) => d.id === 'rock');
  check(state.state === 'seen', 'drawing a ghost marks the page as seen');

  // A hidden ink appears at its first drawing.
  G.run('S.inks.self = 100; S.hero.hp = 40; selectInk("self")');
  G.stroke(pts(circle(84, 416, 46)), { ink: 'self' });
  const seenInks = G.state().progress.inksSeen;
  check(seenInks.includes('self'), 'the first black drawing marks the black ink as seen');
  G.run('selectInk("magic")');
  check(G.elements['ink-self'].hidden === false, 'the black ink button appears after its first drawing');
}

// ---------- 3. a page stops the game and teaches after 3 traces ----------
{
  const G = fresh();
  G.run('S.enemies = []; S.projectiles.length = 0; S.hero.x = 1240; S.hero.y = WORLD.floorY; S.hero.vx = 0; S.command = "stop"');
  check(G.state().pages === 5, 'level 1 starts with five pages');
  G.step(1, 1 / 60);
  let state = G.state();
  check(state.status === 'tracing', `the page stops the game (${state.status})`);
  check(state.trace && state.trace.id === 'rock' && state.trace.reps === 0 && state.trace.need === 3,
    'the page asks for the rock shape 3 times');
  const beforeX = state.hero.x;
  G.step(30, 1 / 60);
  check(Math.abs(G.state().hero.x - beforeX) < 0.001, 'the world holds still during the tracing');

  const rock = pts(circle(500, 280, 45));
  check(G.run(`__stage.trace(${JSON.stringify(rock)})`) === true, 'a correct trace counts');
  check(G.state().trace.reps === 1, 'the trace count goes up');
  check(G.run(`__stage.trace(${JSON.stringify(pts(line(200, 300, 420, 304)))})`) === false, 'a wrong shape does not count');
  check(G.state().trace.misses === 1, 'a wrong trace is counted as a miss');

  G.run(`__stage.trace(${JSON.stringify(rock)})`);
  check(G.state().status === 'tracing', 'the game stays stopped after two traces');
  check(G.run(`__stage.trace(${JSON.stringify(rock)})`) === true, 'the third trace finishes the page');
  state = G.state();
  check(state.status === 'playing' && state.trace === null, 'the game resumes after the third trace');
  check(state.progress.learned.includes('rock'), 'the third trace teaches the rock');
  check(state.progress.secrets.includes('rock') && state.progress.pages.includes('rock'), 'the page is kept as a secret');

  G.reset(1);
  check(G.state().pages === 4, 'a learned page no longer spawns in the world');
}

// ---------- 4. the sketchbook from the pause menu ----------
{
  const G = fresh();
  G.run('S.enemies = []; S.camX = 0; S.hero.x = 84; S.hero.y = 462; S.inks.magic = 100; selectInk("magic")');
  G.stroke(pts(circle(500, 280, 45)), { ink: 'magic' });
  G.run('openDevMenu()');
  check(G.elements['devmenu'].hidden === false, 'the pause menu opens');
  G.elements['dev-book'].click();
  check(G.elements['sketchbook'].hidden === false, 'the sketchbook opens from the pause menu');
  check(G.elements['devmenu'].hidden === true, 'the dev menu gives way to the book');
  const rows = JSON.parse(G.elements['sketch-list'].getAttribute('data-states'));
  check(rows.length === 13, `the book has a page per drawing (${rows.length})`);
  const byId = Object.fromEntries(rows.map((row) => [row.id, row]));
  check(byId.bridge.state === 'learned' && byId.rock.state === 'seen' && byId.heal.state === 'unknown',
    'the book shows the three states');
  check(rows.every((row) => row.motion && row.effect && row.inkName), 'every page shows its motion, ink and effect');
  const text = G.elements['sketch-list'].textContent;
  check(text.includes('سطح صلب') && text.includes('سطح حبر تسير عليه'), 'the book lists the drawings with their effect');
  G.elements['sketch-close'].click();
  check(G.elements['sketchbook'].hidden === true, 'the book closes');
}

// ---------- 5. achievements listen to game events ----------
{
  const G2 = fresh();
  G2.run('killEnemy(S.enemies[0], 1)');
  const progress = G2.state().progress;
  check(progress.achievements.includes('first-blood'), 'the first kill unlocks "أول ضربة"');
  check(progress.bank >= 10 && G2.state().bank >= 10, `the reward goes into the bank (${progress.bank})`);

  // A clean drawing pays another reward.
  G2.run('S.enemies = []; S.camX = 0; S.hero.x = 84; S.hero.y = 462; S.inks.env = 100; selectInk("env")');
  const linePts = pts(line(200, 300, 420, 300));
  const cast = G2.stroke(linePts, { ink: 'env' });
  if (cast.accepted) {
    check(G2.state().progress.achievements.includes('clean-line'), 'a gold drawing unlocks "رسم متقن"');
  }
}

// ---------- 6. ?unlock=all and storage in try/catch ----------
{
  const G = fresh('?seed=1&unlock=all');
  const progress = G.state().progress;
  check(progress.learned.length === 13, `unlock=all learns every drawing (${progress.learned.length})`);
  check(G.state().pages === 0, 'unlock=all removes every page from the level');
  check(G.elements['ink-self'].hidden === false, 'unlock=all shows every ink button');

  const store = {};
  G.context.localStorage = {
    getItem(key) { return key in store ? store[key] : null; },
    setItem(key, value) { store[key] = String(value); },
  };
  G.run('PROGRESS = emptyProgress(); PROGRESS.bank = 12; saveProgress()');
  check(store['magicpen.stageV2.progress.v1'] && store['magicpen.stageV2.progress.v1'].includes('"bank":12'),
    'progress saves to storage');
  G.run('PROGRESS = loadProgress()');
  check(G.run('PROGRESS.bank') === 12, 'progress loads from storage');

  // A blocked storage must never throw.
  G.context.localStorage = {
    getItem() { throw new Error('blocked'); },
    setItem() { throw new Error('blocked'); },
  };
  let threw = false;
  try {
    G.run('PROGRESS = loadProgress(); PROGRESS.bank = 5; saveProgress()');
  } catch (e) {
    threw = true;
  }
  check(threw === false, 'blocked storage never throws');
}

asserter.summary();
