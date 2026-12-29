'use strict';

// Tests for task 18: the playtest log and the debug panel.
const fs = require('fs');
const path = require('path');
const { loadStage } = require('./helpers/stage-harness.js');
const { makeAsserter } = require('./helpers/assert.js');

const asserter = makeAsserter('debug-log');
const check = (condition, message) => asserter.ok(condition, message);

function start(search = '?seed=1') {
  const G = loadStage({ dir: 'stage-v2', search });
  G.run('progressUnlockAll()');
  G.reset(1);
  return G;
}

// ---------- 1. the page has the panel behind ?debug=1 ----------
{
  const html = fs.readFileSync(path.join(__dirname, '..', 'stage-v2', 'index.html'), 'utf8');
  check(html.includes('debug-log.js'), 'the game loads the playtest log');
  check(html.includes('id="debuglog"') && html.includes('id="debug-export"'), 'the panel has an export button');
  const G = start('?debug=1');
  check(G.run('debugEnabled()') === true, '?debug=1 turns the log on');
  check(G.run('renderDebugPanel(); true') === true, 'the panel render is safe without the DOM');
  const off = start('?seed=2');
  check(off.run('debugEnabled()') === false, 'the log is off without the flag');
}

// ---------- 2. a rejected drawing is logged ----------
{
  const G = start();
  G.run('debugClear()');
  G.run('S.pending = { power: { kind: "fire", unlearned: true } }; confirmPending();');
  const entries = G.run('debugEntries()');
  check(entries.length === 1, `one entry for one rejected drawing (${entries.length})`);
  check(entries[0].type === 'drawing-rejected' && entries[0].reason === 'unlearned', 'the entry keeps the reason');
  G.run('Object.keys(S.inks).forEach((key) => { S.inks[key] = 0; }); castPower("rock", { x: 400, y: 300 });');
  const after = G.run('debugEntries()');
  check(after.some((e) => e.type === 'drawing-rejected' && e.reason === 'low-ink'), 'a drawing with too little ink is logged');
}

// ---------- 3. a cancelled drawing is logged ----------
{
  const G = start();
  G.run('debugClear(); S.pending = { power: { kind: "bridge" } }; cancelPending();');
  const entries = G.run('debugEntries()');
  check(entries.length === 1 && entries[0].type === 'drawing-cancelled', 'a cancelled drawing is logged');
  check(G.run('S.pending') === null, 'the cancel still clears the pending drawing');
}

// ---------- 4. a death site is logged ----------
{
  const G = start();
  G.run('debugClear(); S.deathSites = []; S.hero.x = 1234; killHero(0);');
  const entries = G.run('debugEntries()');
  const death = entries.find((e) => e.type === 'death');
  check(Boolean(death), 'a death is logged');
  check(death && death.heroX === 1234, 'the death keeps the hero x');
  check(G.run('debugSummary().deathSites.length') === 1, 'the death site is kept for the export');
  check(G.run('S.status') === 'dead', 'the death still stops the round');
}

// ---------- 5. export JSON ----------
{
  const G = start();
  G.run('debugClear(); logDrawingRejected("no-target", { kind: "slash" }); logDeath("pit");');
  const text = G.run('debugExportJson()');
  const data = JSON.parse(text);
  check(data.version === 1 && data.level === 1, 'the export carries a version and the level');
  check(data.entries.length === 2, 'the export carries every entry');
  check(data.summary.counts.death === 1 && data.summary.counts['drawing-rejected'] === 1, 'the export carries a summary');
  check(typeof data.exportedAt === 'string', 'the export carries the time');
}

// ---------- 6. the log is bounded ----------
{
  const G = start();
  G.run('debugClear(); for (let i = 0; i < 450; i += 1) logGameEvent("test", { i });');
  check(G.run('debugEntries().length') === 400, 'the log keeps the last 400 entries');
  check(G.run('debugEntries()[399].i') === 449, 'the newest entry stays');
}

asserter.summary();
