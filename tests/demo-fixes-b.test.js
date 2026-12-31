'use strict';

// Task 02 tests (core fixes part B): gateMode, openGate action, demo door
// proximity, ink-scoped page tracing, stealth AI guards, water shock magic
// tag, and boss phase isolation with file text.
const { loadStage } = require('./helpers/stage-harness.js');
const { makeAsserter } = require('./helpers/assert.js');

const asserter = makeAsserter('demo-fixes-b');
const check = (condition, message) => asserter.ok(condition, message);
const DT = 1 / 60;

function stage(search = '?seed=1') {
  return loadStage({ dir: 'stage-v2', search });
}

// ---------- 1. gateMode and the openGate action ----------
{
  const G = stage('?seed=1&level=2');
  check(G.run('gateModeFor({ gateMode: "event" })') === 'event', 'gateMode accepts event');
  check(G.run('gateModeFor({ gateMode: "alwaysOpen" })') === 'alwaysOpen', 'gateMode accepts alwaysOpen');
  check(G.run('gateModeFor({})') === 'clearAll', 'a level without gateMode defaults to clearAll');
  check(G.run('gateModeFor({ gateMode: "bogus" })') === 'clearAll', 'an unknown gateMode falls back to clearAll');
  check(G.run('gateModeFor(null)') === 'clearAll', 'gateModeFor handles a missing level');
  check(G.run('EVENT_ACTIONS.includes("openGate")') === true, 'openGate is a known event action');
  const valid = G.run(`validateStageEvent(
    { id: 'open-gate', on: { type: 'enter', x1: 0, x2: 10 }, do: [{ type: 'openGate' }] },
    { doors: [], groups: [], gestures: DRAWING_ORDER, levelIds: LEVEL_IDS })`);
  check(Array.isArray(valid) && valid.length === 0, `the validator accepts the openGate action (${JSON.stringify(valid)})`);

  // Default clearAll keeps the old rule: the last kill opens the gate.
  const D = stage('?seed=1&level=2');
  D.run('S.enemies.filter((e) => e.state !== "dead").forEach((e) => killEnemy(e, 1));');
  check(D.run('S.enemiesAlive') === 0 && D.run('S.gateOpen') === true,
    'clearAll opens the gate when the last enemy falls');

  // Event mode: the last kill does not open the gate; the action does.
  const E = stage('?seed=1&level=2');
  E.run('stageGateMode = function () { return "event"; }; resetLevel();');
  check(E.run('S.gateOpen') === false && E.run('S.enemiesTotal') > 0, 'event mode starts with a closed gate');
  E.run('S.enemies.filter((e) => e.state !== "dead").forEach((e) => killEnemy(e, 1));');
  check(E.run('S.enemiesAlive') === 0, 'every enemy is down');
  check(E.run('S.gateOpen') === false, 'event mode does not open the gate when enemies fall');
  E.run('runStageActions([{ type: "openGate" }]);');
  check(E.run('S.gateOpen') === true, 'the openGate action opens the gate');

  // Event mode with no enemies still waits for the event.
  const Z = stage('?campaign=signature&level=32&seed=1');
  Z.run('stageGateMode = function () { return "event"; }; resetLevel();');
  check(Z.run('S.enemiesTotal') === 0 && Z.run('S.gateOpen') === false,
    'event mode with no enemies keeps the gate closed until the event');

  // Always open: the gate is open from the start even with enemies alive.
  const A = stage('?seed=1&level=2');
  A.run('stageGateMode = function () { return "alwaysOpen"; }; resetLevel();');
  check(A.run('S.enemiesTotal') > 0 && A.run('S.gateOpen') === true, 'alwaysOpen opens the gate at once');
}

// ---------- 2. demo door proximity ----------
{
  function doorPoints(G) {
    return G.run(`DICTIONARY.find((d) => d.id === 'door').templates[0][0]
      .map(([x, y]) => ({ x: 480 + (x - 50) * 2.4, y: 300 + (y - 50) * 2.2 }))`);
  }
  function drawDoor(G, points) {
    G.run(`S.pending = null; S.stroke = { points: ${JSON.stringify(points)} }; endStroke();`);
  }

  // Demo scope: far from every marked door, the drawing is refused for free.
  const G = stage('?seed=1&level=2');
  G.run('progressUnlockAll();');
  G.reset(1);
  G.run(`S.command = 'stop'; S.enemies.forEach((e) => { e.gone = true; }); __stage.setInk(100);
    CAMPAIGN = manifestCampaignById('demo'); selectInk('env');`);
  const before = JSON.parse(G.run(`JSON.stringify({
    ink: S.inks.env, spent: S.inkSpent || 0, casts: S.casts.length,
    open: S.doors.find((d) => d.id === 'door-2').open, hero: S.hero.x, camX: S.camX })`));
  const points = doorPoints(G);
  drawDoor(G, points);
  const preview = JSON.parse(G.run(`JSON.stringify({
    pending: Boolean(S.pending), kind: S.pending ? S.pending.kind : null,
    rejected: Boolean(S.pending && S.pending.power && S.pending.power.rejected),
    cost: S.pending ? S.pending.cost : null,
    missing: S.pending && S.pending.power ? S.pending.power.missing : null })`));
  check(preview.pending === true && preview.rejected === true && preview.cost === 0,
    'a door drawn far from every marked door is refused as a free preview');
  check(preview.kind === null, 'the far door preview has no cast kind');
  check(Boolean(preview.missing && preview.missing.includes('اقترب')), `the far door preview shows a near hint (${preview.missing})`);
  const confirmed = G.run('confirmPending()');
  const afterFar = JSON.parse(G.run(`JSON.stringify({
    ink: S.inks.env, spent: S.inkSpent || 0, casts: S.casts.length,
    open: S.doors.find((d) => d.id === 'door-2').open, toast: S.toast ? S.toast.text : null })`));
  check(confirmed === false, 'confirming the far door does nothing');
  check(afterFar.open === false, 'the far door stays closed');
  check(afterFar.casts === before.casts, 'the far door creates no cast');
  check(afterFar.spent === before.spent && afterFar.ink === before.ink, `the far door costs no ink (${afterFar.spent}, ${afterFar.ink})`);
  check(Boolean(afterFar.toast && afterFar.toast.includes('اقترب')), `the far door confirm shows a near hint (${afterFar.toast})`);

  // Inside the demo limit: the door opens and the ink is spent.
  G.run('S.hero.x = 1730; S.hero.y = WORLD.floorY; S.hero.invuln = 99; S.camX = 1402;');
  drawDoor(G, points);
  check(G.run('S.pending && S.pending.kind') === 'door', 'a door drawn near a marked door is accepted');
  const nearConfirmed = G.run('confirmPending()');
  G.step(14, DT);
  const afterNear = JSON.parse(G.run(`JSON.stringify({
    open: S.doors.find((d) => d.id === 'door-2').open, spent: S.inkSpent || 0 })`));
  check(nearConfirmed === true, 'confirming the near door casts it');
  check(afterNear.open === true, 'the near marked door opens');
  check(afterNear.spent > before.spent, 'the near door spends its ink');

  // Legacy campaign keeps the old rule: no proximity limit.
  const M = stage('?seed=1&level=2');
  M.run('progressUnlockAll();');
  M.reset(1);
  M.run(`S.command = 'stop'; S.enemies.forEach((e) => { e.gone = true; }); __stage.setInk(100); selectInk('env');`);
  check(M.run('CAMPAIGN.specMode === undefined') === true, 'the legacy check runs outside demo mode');
  const legacyPoints = doorPoints(M);
  drawDoor(M, legacyPoints);
  check(M.run('S.pending && S.pending.kind') === 'door' && M.run('S.pending.power.rejected !== true'),
    'the legacy campaign accepts a door drawn far from the marked door');
  const legacyConfirmed = M.run('confirmPending()');
  M.step(14, DT);
  check(legacyConfirmed === true && M.run('S.doors.find((d) => d.id === "door-2").open') === true,
    'the legacy campaign still opens a marked door from a distance');
}

// ---------- 3. traceStroke is scoped to the page ink ----------
{
  const G = stage('?seed=1&level=1');
  G.run('progressUnlockAll();');
  const spy = JSON.parse(G.run(`(() => {
    const orig = classifyStroke;
    const origAnnounce = announceAchievements;
    const seen = [];
    classifyStroke = function (points, ctx, ink) {
      seen.push(ink);
      return { kind: 'stealth', ink: 'command', noTarget: false, cost: 0 };
    };
    announceAchievements = function () {};
    S.status = 'tracing';
    S.trace = { id: 'page-stealth', gesture: 'stealth', reps: 2, need: 3, misses: 0 };
    const ok = traceStroke([{ x: 400, y: 300 }, { x: 420, y: 300 }, { x: 440, y: 300 }]);
    classifyStroke = orig;
    announceAchievements = origAnnounce;
    return JSON.stringify({
      ok: Boolean(ok), inks: seen, status: S.status,
      toast: S.toast ? S.toast.text : null,
    });
  })()`));
  check(spy.ok === true && spy.inks.length === 1 && spy.inks[0] === 'command',
    `the trace asks the classifier for the drawing ink (${spy.inks.join(',')})`);
  check(Boolean(spy.toast && spy.toast.includes('تسلل')) && !spy.toast.includes('page-stealth'),
    `the learned toast names the drawing, not the page id (${spy.toast})`);

  // The real stealth shape: unscoped it looks like a rock, scoped it is stealth.
  const C = stage('?seed=1&level=1');
  const stealthStroke = C.run(`DICTIONARY.find((d) => d.id === 'stealth').templates[0][0]
    .map(([x, y]) => ({ x: 420 + (x - 50) * 2.2, y: 320 + (y - 50) * 2.2 }))`);
  check(C.run(`classifyStroke(${JSON.stringify(stealthStroke)}, buildStrokeContext(${JSON.stringify(stealthStroke)}), 'magic').kind`) === 'rock',
    'in the magic ink the stealth circle is mistaken for a rock');
  C.run("S.status = 'tracing'; S.trace = { id: 'p-stealth', gesture: 'stealth', reps: 0, need: 3, misses: 0 };");
  check(C.run(`traceStroke(${JSON.stringify(stealthStroke)})`) === true,
    'with the page ink the stealth shape is accepted for its own page');
  const fireStroke = C.run(`DICTIONARY.find((d) => d.id === 'fire').templates[0][0]
    .map(([x, y]) => ({ x: 420 + (x - 50) * 2.2, y: 320 + (y - 50) * 2.2 }))`);
  C.run("S.trace = { id: 'p-stealth', gesture: 'stealth', reps: 0, need: 3, misses: 0 }; S.status = 'tracing'; S.toast = null;");
  check(C.run(`traceStroke(${JSON.stringify(fireStroke)})`) === false && C.run('S.trace.misses') === 1,
    'a fire-ink shape is refused for the stealth page');
  check(Boolean(C.run('S.trace.misses') === 1 && C.run('S.status') === 'tracing'), 'a miss keeps the trace open');
}

// ---------- 4. stealth AI guards ----------
{
  const G = stage('?seed=1&level=1');
  G.run(`progressUnlockAll();
    S.command = 'stop';
    S.enemies.forEach((e) => { e.gone = true; });
    S.enemies = []; S.enemiesAlive = 0;
    S.hero.x = 500; S.hero.y = WORLD.floorY; S.hero.hp = HERO.maxHp; S.hero.invuln = 99;
    S.enemies.push(makeEnemy({ type: 'flyer', x: 700, y: 330 }, 0, 101));
    S.enemies.push(makeEnemy({ type: 'brute', x: 720, y: WORLD.floorY, min: 400, max: 900 }, 1, 102));
    S.enemies.push(makeEnemy({ type: 'shieldBearer', x: 740, y: WORLD.floorY, min: 400, max: 900 }, 2, 103));
    S.enemies.forEach((e) => { e.cooldown = 0; });`);

  // Visible hero: the flyer winds up, the brute and the shield bearer aggro.
  G.step(30, DT);
  const seen = JSON.parse(G.run(`JSON.stringify({
    flyer: S.enemies.find((e) => e.type === 'flyer').state,
    brute: S.enemies.find((e) => e.type === 'brute').aggro,
    shield: S.enemies.find((e) => e.type === 'shieldBearer').aggro,
  })`));
  check(seen.flyer === 'windup' || seen.flyer === 'attack', `the flyer attacks a visible hero (${seen.flyer})`);
  check(seen.brute === true && seen.shield === true, 'the brute and shield bearer aggro a visible hero');

  // Hidden hero: no new aggro or attack.
  G.run(`S.hero.x = 500; S.hero.y = WORLD.floorY; S.hero.hp = HERO.maxHp; S.hero.invuln = 99;
    S.shadowT = 5; S.stealthOn = true; S.heroSpotted = false;
    S.enemies.forEach((e) => { e.state = 'idle'; e.stateTime = 0; e.cooldown = 0; e.aggro = false; e.hitDone = false; });`);
  G.step(60, DT);
  const hidden = JSON.parse(G.run(`JSON.stringify({
    flyer: S.enemies.find((e) => e.type === 'flyer').state,
    brute: S.enemies.find((e) => e.type === 'brute').aggro,
    shield: S.enemies.find((e) => e.type === 'shieldBearer').aggro,
    hp: S.hero.hp, maxHp: HERO.maxHp,
    anyWindup: S.enemies.some((e) => e.state === 'windup' || e.state === 'attack'),
  })`));
  check(hidden.flyer !== 'windup' && hidden.flyer !== 'attack', `the flyer ignores a hidden hero (${hidden.flyer})`);
  check(hidden.brute === false && hidden.shield === false, 'the brute and shield bearer drop aggro on a hidden hero');
  check(hidden.anyWindup === false, 'no enemy starts an attack on a hidden hero');
  check(hidden.hp === hidden.maxHp, 'the hidden hero takes no damage');
}

// ---------- 5. water shock respects magic immunity ----------
{
  const G = stage('?seed=1&level=2');
  G.run(`S.enemies.forEach((e) => { e.gone = true; });
    S.enemies = []; S.enemiesAlive = 0;
    S.hero.x = 100; S.hero.y = WORLD.floorY; S.hero.invuln = 99;
    spawnKindEnemy('ironback', 520, WORLD.floorY);
    spawnKindEnemy('wraith', 560, WORLD.floorY);`);
  const res = JSON.parse(G.run(`(() => {
    const iron = S.enemies.find((e) => e.kind === 'ironback');
    const wraith = S.enemies.find((e) => e.kind === 'wraith');
    const before = { iron: iron.hp, wraith: wraith.hp };
    const hits = applyWaterShock(500, WORLD.floorY, 20, []);
    return JSON.stringify({ hits, before, iron: iron.hp, wraith: wraith.hp });
  })()`));
  check(res.hits === 2, `the water shock reaches both enemies (${res.hits})`);
  check(res.iron === res.before.iron, 'the ironback takes no water shock magic damage');
  check(res.wraith === res.before.wraith - 20, `a non-immune enemy still takes the shock (${res.wraith})`);
}

// ---------- 6. boss phases are isolated from brute enrage ----------
{
  const G = stage('?seed=1&level=1');
  G.run(`progressUnlockAll();
    S.command = 'stop';
    S.enemies.forEach((e) => { e.gone = true; });
    S.enemies = []; S.enemiesAlive = 0;
    S.hero.x = 100; S.hero.y = WORLD.floorY; S.hero.invuln = 99;`);
  // Let the level kill-group event fire once before the boss check.
  G.step(4, DT);
  G.run(`S.toast = null;
    S.bridges.push({ x: 1 }); S.walls.push({ x: 1 });
    ENEMY_KIND_BY_ID.warden.phases[0].text = 'هل تظن أن الحبر ينفعك؟';
    ENEMY_KIND_BY_ID.warden.phases[1].text = 'سأمحو كل ما رسمته!';
    spawnKindEnemy('warden', 600, WORLD.floorY);
    const w = S.enemies[0]; w.hp = 180; w.phase = 0; w.enraged = false;`);
  G.run('damageEnemy(S.enemies[0], 1, 1, { ink: "tool" });');
  check(G.run('S.enemies[0].enraged') === false, 'the kind boss does not trigger the brute enrage at 50% hp');
  G.run('S.toast = null;');
  G.step(5, DT);
  check(G.run('S.enemies[0].phase') === 1, 'the boss still moves to its first file phase');
  check(G.run('S.bridges.length') === 0 && G.run('S.walls.length') === 0, 'the first phase erases the drawings');
  G.run("S.toast = null; runBossAction(S.enemies[0], ENEMY_KIND_BY_ID.warden, 'message', { text: 'هل تظن أن الحبر ينفعك؟' });");
  check(G.run('S.toast && S.toast.text') === 'هل تظن أن الحبر ينفعك؟', `the phase message comes from the file (${G.run('S.toast && S.toast.text')})`);
  G.run("S.toast = null; runBossAction(S.enemies[0], ENEMY_KIND_BY_ID.warden, 'message');");
  check(G.run('S.toast && S.toast.text') === 'حارس الوادي يغضب!', 'a message action without text keeps the safe fallback');

  // The last phase uses its own text too.
  G.run(`spawnKindEnemy('warden', 700, WORLD.floorY);
    const w2 = S.enemies[S.enemies.length - 1]; w2.hp = Math.floor(380 * 0.3); w2.phase = 0; w2.enraged = false;
    updateBossPhases(w2);`);
  check(G.run('S.enemies[S.enemies.length - 1].phase') === 2, 'the boss reaches its last phase');
  check(G.run('S.toast && S.toast.text') === 'سأمحو كل ما رسمته!', 'the last phase message comes from the file');

  // Without a text the old wording is the safe fallback.
  G.run(`delete ENEMY_KIND_BY_ID.warden.phases[1].text;
    spawnKindEnemy('warden', 800, WORLD.floorY);
    const w3 = S.enemies[S.enemies.length - 1]; w3.hp = Math.floor(380 * 0.3); w3.phase = 1; w3.enraged = false;
    updateBossPhases(w3);`);
  check(G.run('S.toast && S.toast.text') === 'حارس الوادي يغضب!', 'a phase without text keeps the safe fallback');

  // A plain brute still enrages at half hp.
  G.run(`S.enemies = []; S.enemiesAlive = 0; S.toast = null;
    S.enemies.push(makeEnemy({ type: 'brute', x: 600, y: WORLD.floorY, min: 400, max: 900 }, 0, 900));
    S.enemies[0].hp = 110;`);
  G.run('damageEnemy(S.enemies[0], 10, 1, {});');
  check(G.run('S.enemies[0].enraged') === true, 'a legacy brute still enrages at half hp');
  check(Boolean(G.run('S.toast && S.toast.text.includes("غضب الحارس")')), 'the legacy brute keeps its enrage toast');
}

asserter.summary();
