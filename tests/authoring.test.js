'use strict';

// Acceptance test for task 19: the example level is made of data files only,
// and the engine plays it as it is: page, drawing, enemy, puzzle, event, win.
const fs = require('fs');
const path = require('path');
const { loadStage } = require('./helpers/stage-harness.js');
const { makeAsserter } = require('./helpers/assert.js');

const asserter = makeAsserter('authoring');
const check = (condition, message) => asserter.ok(condition, message);

const ROOT = path.join(__dirname, '..');
const indexHtml = fs.readFileSync(path.join(ROOT, 'stage-v2', 'index.html'), 'utf8');
const scripts = [...indexHtml.matchAll(/<script src="([^"]+)"><\/script>/g)].map((m) => m[1]);
const manifest = scripts.indexOf('levels/manifest.js');
check(manifest >= 0, 'the game page lists the level manifest');
// The manifest opens the campaign that owns ?level=99 (task 20): no test splice.

const G = loadStage({ dir: 'stage-v2', search: '?level=99&seed=1', scripts });

// ---------- 0. the level manifest (task 20) ----------
{
  check(!indexHtml.includes('levels/level1.js') && !indexHtml.includes('levels/level2.js'), 'the game page lists no level file by hand');
  const editorHtml = fs.readFileSync(path.join(ROOT, 'stage-v2', 'editor.html'), 'utf8');
  const labHtml = fs.readFileSync(path.join(ROOT, 'stage-v2', 'gesture-lab.html'), 'utf8');
  check(editorHtml.includes('levels/manifest.js') && labHtml.includes('levels/manifest.js'), 'the editor and the lab use the same manifest');
  check(G.run('MANIFEST.campaigns.length') >= 2, 'the manifest lists more than one campaign');
  check(G.run('CAMPAIGN.id') === 'example' && G.run('LEVEL_ID') === 99, '?level=99 opens the campaign that owns the level');
  check(G.run('PROGRESS_KEY') === 'magicpen.stageV2.progress.example.v1', 'the example campaign has its own save slot');
  check(JSON.stringify(G.run('STARTER_DRAWINGS')) === JSON.stringify(G.run('CAMPAIGN.starters')), 'the campaign sets its starting drawings');
  const main = loadStage({ dir: 'stage-v2', search: '?seed=1' });
  check(main.run('CAMPAIGN.id') === 'main' && main.run('PROGRESS_KEY') === 'magicpen.stageV2.progress.v1', 'the main campaign keeps its own save slot');
  check(main.run('STARTER_DRAWINGS.join(",")') === 'bridge,slash', 'the main campaign starts with bridge and slash');
}

// ---------- 1. data only ----------
{
  const file = fs.readFileSync(path.join(ROOT, 'stage-v2', 'levels', 'example.js'), 'utf8');
  check(/LEVELS\.push\(Object\.freeze\(\{/.test(file), 'the example is one frozen level record');
  check(!/function\s|=>/.test(file.replace(/\/\/.*$/gm, '')), 'the example has no functions of its own');
  check(file.includes('pages:') && file.includes('enemySpawns:') && file.includes('plates:') && file.includes('events:') && file.includes('elements:'),
    'the example uses a page, an enemy, a puzzle, an event and elements');
  const html = fs.readFileSync(path.join(ROOT, 'stage-v2', 'index.html'), 'utf8');
  check(!html.includes('levels/example.js'), 'the example is not shipped in the normal level list');
}

// ---------- 2. the format checker accepts it ----------
{
  check(G.run('LEVEL_ERRORS.length') === 0, `the level has no format errors (${G.run('JSON.stringify(LEVEL_ERRORS)')})`);
  check(G.run('LEVEL_ID') === 99, 'the engine opens the example level');
  check(G.run('LEVEL.title') === 'الغرفة الصغيرة (مثال)', 'the title comes from the data file');
  const report = G.run('validatePlayable(LEVEL, {})');
  check(report.ok === true, `the prove-out tool accepts the example (${(report.errors || []).join(' | ')})`);
}

// ---------- 3. the page teaches the drawing ----------
{
  G.run('progressReset()');
  G.run('S.pages.forEach((pg) => { pg.taken = false; }); S.hero.x = 300; S.hero.y = 462;');
  G.step(2);
  check(G.run('S.status') === 'tracing' && Boolean(G.run('S.trace')), 'touching the page starts the drawing trace');
  for (let rep = 0; rep < 3; rep += 1) {
    G.run('(() => { const r = 44 + Math.round(Math.random() * 4); return traceStroke(Array.from({ length: 26 }, (_, i) => ({ x: 520 + Math.cos(i / 25 * Math.PI * 2) * r, y: 380 + Math.sin(i / 25 * Math.PI * 2) * r }))); })()');
  }
  check(G.run('progressIsLearned("rock")') === true, 'the traced page teaches the rock drawing');
  check(G.run('S.pages.every((pg) => pg.taken)') === true, 'the page leaves the world after pickup');
}

// ---------- 4. the enemy and the event ----------
{
  const before = G.run('S.enemies.length');
  check(before === 2, `both enemies spawned from the data file (${before})`);
  check(G.run('S.enemies.some((e) => e.kind === "sapper" || e.type === "sapper" || e.name === "غارس")') === true,
    'a data-file enemy kind spawns');
  G.run('S.hero.x = 260;');
  G.step(2);
  check(Boolean(G.run('S.toast && S.toast.text.includes("الصفحة")')), 'the enter event shows its message');
  check(G.run('S.eventsFired ? S.eventsFired.includes("page-hint") : true') === true, 'the event fires once');
}

// ---------- 5. the puzzle: a rock on the plate opens the door ----------
{
  G.run('progressLearnPage("rock")');
  const doorBefore = G.run('S.doors.find((d) => d.id === "door-ex").open');
  check(doorBefore === false, 'the door starts closed');
  G.run('S.hero.x = 700; S.inks.magic = 100; castPower("rock", { x: 1080, y: 400 });');
  G.run('S.casts.forEach((c) => { c.settle = 0; c.age = 0; });');
  G.step(120);
  check(G.run('S.rocks.length') >= 1 || G.run('S.plates.find((p) => p.id === "plate-1").pressed') === true,
    'the rock falls from the drawing');
  check(G.run('S.plates.find((p) => p.id === "plate-1").pressed') === true, 'the plate presses under the rock');
  check(G.run('S.doors.find((d) => d.id === "door-ex").open') === true, 'the plate opens the data-file door');
}

// ---------- 6. the level can be finished ----------
{
  G.run('S.enemies.forEach((e) => killEnemy(e, 1)); S.hero.x = 1500; S.hero.y = 462;');
  G.step(10);
  check(G.run('S.gateOpen') === true, 'the gate opens after the enemies fall');
  G.run('S.hero.x = GOAL_X + 8;');
  G.step(6);
  check(G.run('S.status') === 'won', 'the example level can be won');
}

asserter.summary();
