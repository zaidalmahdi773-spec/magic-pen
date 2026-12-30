'use strict';

// Tests for task 17: the game shell, the saved progress with a version, the
// permanent upgrades, the zone map and the results screen.
const fs = require('fs');
const path = require('path');
const { loadStage } = require('./helpers/stage-harness.js');
const { makeAsserter } = require('./helpers/assert.js');

const asserter = makeAsserter('shell');
const check = (condition, message) => asserter.ok(condition, message);

function start(search = '?seed=1') {
  const G = loadStage({ dir: 'stage-v2', search });
  G.run('progressUnlockAll()');
  G.reset(1);
  return G;
}

function withStore(G) {
  const store = {};
  G.context.localStorage = {
    getItem(key) { return key in store ? store[key] : null; },
    setItem(key, value) { store[key] = String(value); },
  };
  return store;
}

// ---------- 1. one text file ----------
{
  const G = start();
  const screens = G.run('SHELL_SCREENS');
  check(screens.length === 7, `the shell has seven screens (${screens.length})`);
  check(screens.every((s) => G.run(`Boolean(UI_TEXTS.${s} && UI_TEXTS.${s}.title)`)), 'every screen has a title in the text file');
  check(G.run('Boolean(UI_TEXTS.menu.continue && UI_TEXTS.menu.newGame && UI_TEXTS.map.locked && UI_TEXTS.settings.reset && UI_TEXTS.results.none)'),
    'the text file holds the menu, map, settings and results copy');
  const html = fs.readFileSync(path.join(__dirname, '..', 'stage-v2', 'index.html'), 'utf8');
  check(html.includes('ui-texts.js') && html.includes('shell.js'), 'the page loads the text file and the shell');
  check(html.includes('id="shell"') && html.includes('id="btn-shell"'), 'the page has the shell panel and its button');
}

// ---------- 2. the save has a version ----------
{
  const G = start();
  const store = withStore(G);
  G.run('PROGRESS = emptyProgress(); PROGRESS.bank = 12; saveProgress()');
  const raw = store['magicpen.stageV2.progress.v1'];
  check(raw.includes('"version":2'), 'the save writes its version');
  check(raw.includes('"bank":12'), 'the save keeps the progress fields');
  G.run('PROGRESS = loadProgress()');
  check(G.run('PROGRESS.bank') === 12, 'a current save loads as it is');
  check(G.run('progressSaveVersion()') === 2, 'the code reports the save version');

  // An old save has no version field: it loads and gets the new defaults.
  store['magicpen.stageV2.progress.v1'] = JSON.stringify({ bank: 9, learned: ['bridge'], upgrades: {} });
  G.run('PROGRESS = loadProgress()');
  check(G.run('PROGRESS.bank') === 9, 'an old save keeps its bank');
  check(G.run('PROGRESS.lastLevel') === 1 && Array.isArray(G.run('PROGRESS.completed')), 'an old save gains the new fields');
  check(G.run('progressWasMigrated()') === true, 'the old save is marked as migrated');

  // Reset wipes the save and writes the empty one.
  G.run('PROGRESS.bank = 50; PROGRESS.completed = [1]; progressReset()');
  check(G.run('PROGRESS.bank') === 0 && G.run('PROGRESS.completed.length') === 0, 'reset clears the progress');
  check(JSON.parse(store['magicpen.stageV2.progress.v1']).version === 2, 'reset writes the current version');
}

// ---------- 3. permanent upgrades cost black ink ----------
{
  const G = start();
  withStore(G);
  G.run('progressSetBank(100); PROGRESS.upgrades = {};');
  const first = G.run('progressBuyUpgrade("ink")');
  check(first.ok === true && first.level === 1, 'a first upgrade costs the bank');
  check(G.run('progressBank()') === 60, `the cost leaves the bank (${G.run('progressBank()')})`);
  const second = G.run('progressBuyUpgrade("ink")');
  check(second.ok === false && second.reason === 'bank', 'a second level needs more ink');
  G.run('progressSetBank(999)');
  G.run('progressBuyUpgrade("ink"); progressBuyUpgrade("ink");');
  const fourth = G.run('progressBuyUpgrade("ink")');
  check(fourth.ok === false && fourth.reason === 'max', 'the upgrade stops at its top level');
  check(G.run('progressUpgradeList().length') === 3, 'three permanent upgrades exist');
  G.run('progressSetUpgrade("ink", 2); progressSetUpgrade("regen", 1); resetLevel();');
  check(G.run('S.inkCap') === 120 + 20 || G.run('S.inkCap') === 100 + 20, `the ink upgrade raises the capacity (${G.run('S.inkCap')})`);
  check(G.run('S.inkRegen') > 10.6, 'the regen upgrade raises the fill');
}

// ---------- 4. completion, map and continue ----------
{
  const G = start();
  withStore(G);
  G.run('progressReset()');
  check(G.run('shellMapModel()[1].state') === 'locked', 'level 2 starts locked');
  check(G.run('shellMapModel()[0].state') !== 'locked', 'level 1 starts open');
  G.run('shellRecordWin({ stars: 2, rank: "A", time: 61, damage: 40, combo: 6 })');
  check(G.run('progressCompleted().includes(1)') === true, 'a win records the level');
  check(G.run('progressLastLevel()') === 2, 'continue points at the next level');
  check(G.run('shellMapModel()[1].state') !== 'locked', 'finishing level 1 opens level 2');
  check(G.run('shellMapModel()[0].state') === 'done', 'the finished level shows as done');
  const continued = G.run('shellContinue()');
  check(continued === 2, `continue returns the saved level (${continued})`);
  const blocked = G.run('(() => { openShell("map"); return shellOpenMapLevel(9); })()');
  check(blocked === false, 'an unknown level cannot be opened');
}

// ---------- 5. settings and the two-step reset ----------
{
  const G = start();
  withStore(G);
  G.run('progressReset(); progressSetSetting("inkSide", "left"); openShell("settings");');
  G.run('shellRunAction("side")');
  check(G.run('S.inkBarSide') === 'right' && G.run('progressSettings().inkSide') === 'right', 'the ink side setting is saved');
  const armed = G.run('(() => { progressSetBank(40); return shellResetSave(); })()');
  check(armed === false, 'the reset needs a second press');
  check(G.run('progressBank()') === 40, 'the first press keeps the save');
  const done = G.run('shellResetSave()');
  check(done === true, 'the second press resets the save');
}

// ---------- 6. the screens open and close ----------
{
  const G = start();
  withStore(G);
  check(G.run('S.status') === 'playing', 'the round starts playing');
  G.run('openShell("menu")');
  check(G.run('S.status') === 'paused', 'the menu pauses the round');
  const model = G.run('shellModel()');
  check(model.title === G.run('UI_TEXTS.menu.title'), 'the menu uses the text file');
  check(model.actions.some((a) => a.id === 'continue'), 'the menu offers continue');
  G.run('shellRunAction("map")');
  check(G.run('shellScreen()') === 'map', 'the map screen opens');
  G.run('shellRunAction("settings")');
  check(G.run('shellScreen()') === 'settings', 'the settings screen opens');
  G.run('shellRunAction("upgrades")');
  check(G.run('shellScreen()') === 'upgrades', 'the upgrades screen opens');
  G.run('closeShell()');
  check(G.run('S.status') === 'playing' && G.run('shellScreen()') === null, 'closing the shell resumes the round');
}

// ---------- 7. the results screen ----------
{
  const G = start();
  withStore(G);
  G.run('shellRecordWin({ stars: 3, rank: "S", time: 42, damage: 9, combo: 12 })');
  G.run('openShell("results")');
  const model = G.run('shellModel()');
  check(model.title === G.run('UI_TEXTS.results.title'), 'the results screen has a title');
  check(model.rows.length >= 5, 'the results screen lists the run numbers');
  check(model.rows.some((r) => r.value === 'S'), 'the results show the rank');
  check(G.run('progressSnapshot().results.stars') === 3, 'the best run is saved');
  check(G.run('shellResultsModel().level') === 1, 'the results keep their level');
}

// ---------- 8. every shell screen pauses the simulation (task 20) ----------
{
  const M = loadStage({ dir: 'stage-v2', search: '?seed=1&menu=1' });
  withStore(M);
  check(M.run('shellScreen()') === 'menu', '?menu=1 opens the menu first');
  const t0 = M.state().time;
  M.step(30, 1 / 60);
  check(M.state().time === t0, 'a menu-first start pauses the simulation');
  M.run('closeShell()');
  M.step(30, 1 / 60);
  check(M.state().time > t0, 'closing the menu resumes the simulation');

  for (const screen of ['map', 'pause', 'book', 'upgrades', 'settings', 'results']) {
    const G = start();
    withStore(G);
    if (screen === 'results') G.run('shellRecordWin({ stars: 1, rank: "B", time: 30, damage: 0, combo: 1 })');
    G.run(`openShell("${screen}")`);
    const before = G.state().time;
    G.step(12, 1 / 60);
    check(G.state().time === before, `the ${screen} screen pauses the simulation`);
  }
}

// ---------- 9. interface words (task 20) ----------
{
  const root = path.join(__dirname, '..', 'stage-v2');
  const ui = fs.readFileSync(path.join(root, 'stage-ui.js'), 'utf8');
  const progress = fs.readFileSync(path.join(root, 'progress.js'), 'utf8');
  check(!ui.includes('مقفل'), 'the open-ink message does not say "مقفل"');
  check(ui.includes('غير مفتوح الآن'), 'an unavailable ink says it is not open now');
  check(!progress.includes('خط سريع'), 'the slash drawing does not say "خط سريع"');
}

asserter.summary();
