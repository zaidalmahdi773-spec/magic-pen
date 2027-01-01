'use strict';

// Tests for task 10: collectible Arabic lore inscriptions, the dismissible
// parchment card, progress persistence and the Sketchbook Lore tab.
const fs = require('fs');
const path = require('path');
const { loadStage } = require('./helpers/stage-harness.js');
const { makeAsserter } = require('./helpers/assert.js');

const asserter = makeAsserter('demo-lore');
const check = (condition, message) => asserter.ok(condition, message);
const ARABIC = /[\u0600-\u06FF]/;
const DT = 1 / 60;
const LEVELS_DIR = path.join(__dirname, '..', 'stage-v2', 'levels');

// A campaign-scoped localStorage stub that survives across Progress calls.
function attachStorage(G) {
  const store = {};
  G.sandbox.localStorage = {
    getItem: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
  };
  return store;
}

function demoG(level) {
  const G = loadStage({ dir: 'stage-v2', search: `?campaign=demo&level=${level}&seed=1` });
  const store = attachStorage(G);
  G.run('progressUnlockAll();');
  G.reset(1);
  G.run('progressUnlockAll();');
  return { G, store };
}

// ---------- 1. schema validation ----------
{
  const { G } = demoG(104);
  const result = G.run(`(() => {
    const base = JSON.parse(JSON.stringify(LEVEL));
    const opts = {
      enemyTypes: Object.keys(ENEMY_TYPES), gestures: DRAWING_ORDER,
      inks: INK_ORDER, levelIds: LEVEL_IDS,
    };
    const insErrors = (level) => validateLevel(level, opts).filter((e) => e.startsWith('inscriptions'));
    const valid = insErrors(base);
    const dup = JSON.parse(JSON.stringify(base));
    dup.inscriptions = [
      { id: 'same', x: 200, y: 404, title: 'عنوان', text: 'نص' },
      { id: 'same', x: 300, y: 404, title: 'عنوان', text: 'نص' },
    ];
    const dupErrors = insErrors(dup);
    const bad = JSON.parse(JSON.stringify(base));
    bad.inscriptions = [{ id: '', x: 'left', y: 'up', title: '', text: '' }];
    const badErrors = insErrors(bad);
    const outside = JSON.parse(JSON.stringify(base));
    outside.inscriptions = [{ id: 'far', x: 99999, y: 404, title: 'عنوان', text: 'نص' }];
    const outsideErrors = insErrors(outside);
    const shape = JSON.parse(JSON.stringify(base));
    shape.inscriptions = { id: 'not-array' };
    const shapeErrors = insErrors(shape);
    const optional = JSON.parse(JSON.stringify(base));
    delete optional.inscriptions;
    const optionalErrors = insErrors(optional);
    return JSON.stringify({ valid, dupErrors, badErrors, outsideErrors, shapeErrors, optionalErrors });
  })()`);
  const r = JSON.parse(result);
  check(r.valid.length === 0, 'a valid inscriptions array passes validation');
  check(r.optionalErrors.length === 0, 'inscriptions stay optional for older chapters');
  check(r.dupErrors.some((e) => e.includes('duplicate inscription id "same"')), 'duplicate inscription ids are rejected');
  for (const field of ['id', 'x', 'y', 'title', 'text']) {
    check(r.badErrors.some((e) => e.includes(`inscriptions[0].${field}`)), `missing or bad ${field} is rejected`);
  }
  check(r.outsideErrors.some((e) => e.includes('inscriptions[0].x')), 'an inscription outside the world is rejected');
  check(r.shapeErrors.some((e) => e.includes('inscriptions')), 'a non-array inscriptions field is rejected');
}

// ---------- 2. one Arabic inscription per available chapter, unique ids ----------
{
  const { G } = demoG(103);
  const levels = JSON.parse(G.run(`JSON.stringify(LEVELS.map((lv) => ({
    id: lv.id, title: lv.title, width: lv.world.width, inscriptions: lv.inscriptions || [],
  })))`));
  const ids = [];
  check(levels.length >= 4, `the demo campaign has chapters loaded (${levels.length})`);
  for (const lv of levels) {
    check(Array.isArray(lv.inscriptions) && lv.inscriptions.length === 1,
      `chapter ${lv.id} has one inscription (${lv.inscriptions.length})`);
    const ins = lv.inscriptions[0];
    if (!ins) continue;
    check(typeof ins.id === 'string' && ins.id.startsWith('inscription-'), `chapter ${lv.id} inscription has a stable id`);
    check(!ids.includes(ins.id), `inscription id ${ins.id} is unique across chapters`);
    ids.push(ins.id);
    check(ARABIC.test(ins.title) && ARABIC.test(ins.text), `chapter ${lv.id} inscription is Arabic`);
    check(/هو|توقّف|ذاك الذي/.test(ins.text), `chapter ${lv.id} inscription references «هو» / «ذاك الذي توقّف» subtly`);
    check(Number.isFinite(ins.x) && Number.isFinite(ins.y) && ins.x >= 0 && ins.x <= lv.width, `chapter ${lv.id} inscription sits inside the world`);
  }
  const demoFiles = fs.readdirSync(LEVELS_DIR).filter((n) => /^demo\d+\.js$/.test(n)).sort();
  for (const file of demoFiles) {
    const src = fs.readFileSync(path.join(LEVELS_DIR, file), 'utf8');
    check(src.includes('inscriptions: Object.freeze([') && /inscription-[a-z]+/.test(src),
      `${file} defines its inscription field`);
  }
}

// ---------- 3. discovery pauses at the card and persists in the demo slot ----------
{
  const { G, store } = demoG(104);
  const info = JSON.parse(G.run(`JSON.stringify({
    key: PROGRESS_KEY, saveKey: CAMPAIGN.saveKey,
    ins: LEVEL.inscriptions[0], has: progressHasInscription(LEVEL.inscriptions[0].id),
  })`));
  check(info.key === info.saveKey && info.key === 'magicpen.demo.v1', 'inscriptions live in the campaign save slot');
  check(info.has === false, 'the inscription starts undiscovered');
  check(G.run('loreIsDiscovered("inscription-archive")') === false, 'the lore helper agrees it is undiscovered');

  let rendered = true;
  try { G.render(); } catch (e) { rendered = String(e && e.message); }
  check(rendered === true, `the inscription marker renders inside the world (${rendered})`);

  // Walk the hero onto the inscription in dry archive ground.
  G.run(`S.hero.x = ${info.ins.x}; S.hero.y = WORLD.floorY; S.hero.vx = 0; S.hero.vy = 0;
    S.hero.onGround = true; S.command = 'stop'; S.hero.invuln = 999; S.enemies = [];`);
  G.step(1, DT);
  const open = JSON.parse(G.run('JSON.stringify({ status: S.status, overlay: S.overlayOpen, card: loreCardState() })'));
  check(open.status === 'paused' && open.overlay === 'lore', 'touching the inscription pauses the game on the card');
  check(open.card.open && open.card.hidden === false && open.card.id === info.ins.id, 'the card opens for the discovered inscription');
  check(open.card.dir === 'rtl' && open.card.title === info.ins.title && open.card.text === info.ins.text,
    'the card is RTL and shows the inscription title and text');
  check(open.card.button === 'متابعة', 'the card has a dismiss button');

  const saved = JSON.parse(G.run('JSON.stringify({ has: progressHasInscription("inscription-archive"), list: progressInscriptions() })'));
  check(saved.has && saved.list.includes('inscription-archive'), 'discovery is kept in the progress ledger');
  const raw = store['magicpen.demo.v1'];
  check(Boolean(raw) && JSON.parse(raw).inscriptions.includes('inscription-archive'),
    'discovery is written to the demo campaign save key');
  check(store['magicpen.stageV2.progress.v1'] === undefined, 'the main campaign save slot is untouched');
  check(G.run('progressDiscoverInscription("inscription-archive")') === false, 'the same inscription is never counted twice');

  // The card stays open at player pace: way past the old 1.85 s toast timer.
  G.step(150, DT);
  const later = JSON.parse(G.run('JSON.stringify({ status: S.status, card: loreCardState() })'));
  check(later.status === 'paused' && later.card.open && later.card.hidden === false,
    'the card stays open after several seconds until dismissed');
  G.step(300, DT);
  check(G.run('loreCardOpen()') === true, 'the card never auto-vanishes with time');

  // The dismiss button resumes the game.
  G.run('loreBtnEl.click()');
  const closed = JSON.parse(G.run('JSON.stringify({ status: S.status, overlay: S.overlayOpen, card: loreCardState() })'));
  check(closed.status === 'playing' && closed.overlay === null && closed.card.open === false && closed.card.hidden === true,
    'dismissing the card resumes the game');

  // Revisiting a discovered inscription does not reopen the card.
  G.step(3, DT);
  check(G.run('S.status') === 'playing' && G.run('loreCardOpen()') === false,
    'a discovered inscription does not trigger again');

  // Persistence round trip through the save key, with normalization.
  const rebuilt = JSON.parse(G.run(`JSON.stringify({
    reloaded: (() => { PROGRESS = loadProgress(); return progressHasInscription('inscription-archive'); })(),
    dedup: normalizeProgress({ inscriptions: ['a', 'a', '', 5, null, 'b'] }).inscriptions,
    snapshot: progressSnapshot().inscriptions,
  })`));
  check(rebuilt.reloaded === true, 'loading the save restores discovered inscriptions');
  check(rebuilt.dedup.join(',') === 'a,b', 'normalization removes duplicates and invalid ids');
  check(rebuilt.snapshot.includes('inscription-archive'), 'the progress snapshot exposes discovered inscriptions');
}

// ---------- 4. Sketchbook Lore tab model ----------
{
  const { G } = demoG(104);
  G.run(`S.hero.x = 1100; S.hero.y = WORLD.floorY; S.hero.vx = 0; S.hero.vy = 0;
    S.hero.onGround = true; S.command = 'stop'; S.hero.invuln = 999; S.enemies = [];`);
  G.step(1, DT);
  G.run('loreBtnEl.click()');
  const model = JSON.parse(G.run('JSON.stringify(loreSketchbookModel())'));
  check(model.total >= 4 && model.discovered === 1, `the Lore tab counts discovered inscriptions (${model.discovered}/${model.total})`);
  const found = model.entries.find((e) => e.id === 'inscription-archive');
  const other = model.entries.find((e) => e.id !== 'inscription-archive');
  check(found && found.found === true && found.title && found.text && found.levelTitle,
    'the Lore tab entry keeps its title, text and chapter');
  check(other && other.found === false, 'undiscovered inscriptions stay listed as locked');

  check(G.run('loreSetSketchTab("lore")') === 'lore' && G.run('loreSketchTab') === 'lore',
    'the Lore tab can be selected');
  G.run('openSketchbook()');
  const rows = JSON.parse(G.elements['sketch-list'].getAttribute('data-states'));
  check(rows.length === 20, 'the drawings list still renders in the Sketchbook');
  check(G.run('loreSetSketchTab("drawings")') === 'drawings', 'the drawings tab can be selected back');

  // Every loaded chapter's inscription can be discovered through the helper.
  G.run('loreDiscover("inscription-library"); loreCloseCard();');
  G.run('loreDiscover("inscription-rampart"); loreCloseCard();');
  G.run('loreDiscover("inscription-sky"); loreCloseCard();');
  G.run('loreDiscover("inscription-foundry"); loreCloseCard();');
  G.run('loreDiscover("inscription-sanctum"); loreCloseCard();');
  const all = JSON.parse(G.run('JSON.stringify(loreSketchbookModel())'));
  check(all.discovered === all.total, 'all chapter inscriptions can be discovered');
  check(all.entries.every((e) => e.found && ARABIC.test(e.title) && ARABIC.test(e.text)),
    'all discovered entries stay Arabic with their text');
  check(G.run('S.status') === 'playing', 'closing every card leaves the game playing');
}

// ---------- 5. the main campaign keeps working without inscriptions ----------
{
  const G = loadStage({ dir: 'stage-v2', search: '?campaign=main&level=1&seed=1' });
  G.run('progressUnlockAll()');
  G.reset(1);
  check(G.run('JSON.stringify(loreCurrentInscriptions())') === '[]', 'legacy levels have no inscriptions');
  let ok = true;
  try {
    G.run('S.hero.x = 1178; S.hero.y = WORLD.floorY; S.command = "stop";');
    G.step(2, DT);
  } catch (e) { ok = String(e && e.message); }
  check(ok === true && G.run('S.status') !== 'paused', 'legacy gameplay is not paused by the lore module');
}

asserter.summary();
