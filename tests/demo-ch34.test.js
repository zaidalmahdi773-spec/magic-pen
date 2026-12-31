'use strict';

// Task 06 tests: demo chapters 3 and 4 (levels 103 and 104).
// Proves the data is valid and data-only, wind + glider crossing, figure-eight
// direction steering, underwater shield breath-freeze, electrified sword water
// bonus, glowmoth light reveal, and both exits open without legacy tools.
const fs = require('fs');
const path = require('path');
const { loadStage } = require('./helpers/stage-harness.js');
const { makeAsserter } = require('./helpers/assert.js');

const asserter = makeAsserter('demo-ch34');
const check = (condition, message) => asserter.ok(condition, message);
const DT = 1 / 60;
const WORLD_FLOOR = 462;
const ROOT = path.join(__dirname, '..');

function stage(id) {
  const G = loadStage({ dir: 'stage-v2', search: `?campaign=demo&level=${id}&seed=1` });
  G.run('progressUnlockAll();');
  G.reset(1);
  G.run('progressUnlockAll();');
  return G;
}

function quiet(G) {
  G.run(`S.command = 'stop';
    S.enemies.forEach((e) => { e.gone = true; e.state = 'dead'; });
    S.enemiesAlive = 0;
    S.projectiles.length = 0; S.waves.length = 0;
    S.crates.forEach((c) => { c.dead = true; });
    __stage.setInk(100);
    S.hero.invuln = 999; S.hero.hp = HERO.maxHp;`);
}

function figureEight(heading) {
  const cx = 480, cy = 300, A = 78, B = 44;
  const pts = [];
  for (let i = 0; i <= 64; i++) {
    const t = (i / 64) * Math.PI * 2;
    pts.push({ x: cx + Math.sin(t) * A, y: cy + Math.sin(2 * t) * B });
  }
  const vec = { right: [1, 0], left: [-1, 0], up: [0, -1], down: [0, 1] }[heading];
  for (let i = 1; i <= 6; i++) {
    pts.push({ x: cx + vec[0] * 62 * (i / 6), y: cy + vec[1] * 62 * (i / 6) });
  }
  return pts;
}

// ---------- 1. manifest, validation, data-only and chapter shape ----------
{
  const G = stage(103);
  check(G.run('CAMPAIGN.id') === 'demo' && G.run('CAMPAIGN.specMode') === 'demo', 'levels 103/104 open in the demo campaign');
  check(G.run('LEVEL_ID') === 103 && G.run('LEVEL_NAME') === 'أطلال السماء', 'chapter 103 has its id and Arabic title');
  check(G.run('LEVEL_ERRORS.length') === 0, `chapter 103 loads with no format errors (${G.run('JSON.stringify(LEVEL_ERRORS)')})`);
  const demo = JSON.parse(G.run('JSON.stringify(manifestCampaignById("demo"))'));
  check(demo.files.includes('levels/demo3.js') && demo.files.includes('levels/demo4.js'), 'the demo campaign lists chapters 3 and 4');
  check(demo.levelIds.includes(103) && demo.levelIds.includes(104), 'the demo campaign lists ids 103 and 104');
  check(G.run('LEVEL.next') === 104, 'chapter 103 leads to chapter 104');

  for (const id of [103, 104]) {
    const S = stage(id);
    const errors = JSON.parse(S.run(`JSON.stringify(validateLevel(LEVEL, {
      enemyTypes: Object.keys(ENEMY_TYPES), gestures: DRAWING_ORDER, inks: INK_ORDER, levelIds: LEVEL_IDS }))`));
    check(errors.length === 0, `chapter ${id} passes validateLevel (${errors.join(' | ')})`);
    const play = JSON.parse(S.run('JSON.stringify(validatePlayable(LEVEL, { starters: ["bridge"] }))'));
    check(play.ok === true && play.errors.length === 0, `chapter ${id} passes the prove-out tool (${(play.errors || []).join(' | ')})`);
  }

  const file3 = fs.readFileSync(path.join(ROOT, 'stage-v2', 'levels', 'demo3.js'), 'utf8');
  const file4 = fs.readFileSync(path.join(ROOT, 'stage-v2', 'levels', 'demo4.js'), 'utf8');
  for (const [name, file] of [['demo3', file3], ['demo4', file4]]) {
    check(/LEVELS\.push\(Object\.freeze\(\{/.test(file), `${name} is one frozen level record`);
    check(!/function\s|=>/.test(file.replace(/\/\/.*$/gm, '')), `${name} has no functions of its own`);
    check(!file.includes('Math.random'), `${name} uses no Math.random`);
  }

  // Chapter 3: ruins + optional aurora secret, y inside the playable band.
  const c3 = JSON.parse(G.run(`JSON.stringify({
    width: WORLD.width, gateY: GATE.top, platforms: LEVEL.platforms, winds: LEVEL.winds,
    secrets: LEVEL.secrets, pages: LEVEL.pages.map((p) => p.gesture), gateMode: LEVEL.gateMode,
    flyers: S.enemies.filter((e) => e.type === 'flyer').length,
    throwers: S.enemies.filter((e) => e.type === 'thrower').length,
    cp: LEVEL.checkpoints, goal: GOAL_X,
  })`));
  check(c3.width === 4580, `chapter 3 is about 4500px wide (${c3.width})`);
  check(c3.gateMode === 'event', 'chapter 3 uses gateMode event');
  check(c3.flyers === 3 && c3.throwers === 2, `chapter 3 has 3 flyers and 2 throwers (${c3.flyers}/${c3.throwers})`);
  check(c3.platforms.every((p) => p.y >= 150 && p.y <= 462) && c3.gateY >= 150, 'chapter 3 verticality stays inside y 150..462');
  check(c3.winds.length === 3 && c3.winds.every((w) => w.vy < 0 && w.y >= 150), 'chapter 3 has three upward wind currents');
  check(c3.secrets.some((s) => s.id === 'aurora-observatory'), 'chapter 3 holds the optional aurora observatory secret');
  check(['wind', 'glider', 'direction', 'bow'].every((g) => c3.pages.includes(g)), `chapter 3 teaches wind, glider, direction and bow (${c3.pages.join(',')})`);
  check(c3.cp.every((x, i) => i === 0 || x - c3.cp[i - 1] <= 850), 'chapter 3 checkpoints are never more than 850px apart');
  check(c3.goal <= c3.width, 'chapter 3 goal sits inside the world');
  check(c3.platforms.some((p) => p.y < 350 && p.w > 0), 'chapter 3 has an upper aurora route');

  // Chapter 4: coral dome, shield + strike, generous black ink before every dive.
  const G4 = stage(104);
  const c4 = JSON.parse(G4.run(`JSON.stringify({
    width: WORLD.width, gateMode: LEVEL.gateMode, pages: LEVEL.pages.map((p) => p.gesture),
    water: LEVEL.water, pickups: LEVEL.pickupSpawns, plates: LEVEL.plates.length, ropes: LEVEL.ropes.length,
    elements: LEVEL.elements.map((e) => ({ id: e.id, type: e.type, x: e.x })),
    crawlers: S.enemies.filter((e) => e.type === 'crawler' && e.kind !== 'wraith').length,
    wraiths: S.enemies.filter((e) => e.kind === 'wraith').length,
    moths: S.enemies.filter((e) => e.kind === 'glowmoth').length,
    cp: LEVEL.checkpoints,
  })`));
  check(G4.run('LEVEL_ID') === 104 && G4.run('LEVEL_NAME') === 'الأرشيف الغارق', 'chapter 104 has its id and Arabic title');
  check(G4.run('LEVEL_ERRORS.length') === 0, `chapter 104 loads with no format errors (${G4.run('JSON.stringify(LEVEL_ERRORS)')})`);
  check(c4.width === 4220, `chapter 4 is about 4200px wide (${c4.width})`);
  check(c4.gateMode === 'event', 'chapter 4 uses gateMode event');
  check(c4.crawlers === 2 && c4.wraiths === 2 && c4.moths === 1, `chapter 4 has 2 stalkers, 2 leeches and 1 glowmoth (${c4.crawlers}/${c4.wraiths}/${c4.moths})`);
  check(c4.water.length === 3, `chapter 4 has three water pools (${c4.water.length})`);
  check(c4.pages.includes('shield') && c4.pages.includes('strike'), 'chapter 4 teaches shield and strike');
  check(c4.plates === 0 && c4.ropes === 0, 'chapter 4 needs no rock plate or rope cut');
  for (const pool of c4.water) {
    const before = c4.pickups.filter((p) => p.type === 'black' && p.x < pool.x1 && pool.x1 - p.x <= 200);
    const need = (pool.depth || 70) >= 150 ? 2 : 1;
    check(before.length >= need, `black ink sits before the pool at ${pool.x1} (${before.length} drops)`);
  }
  check(c4.elements.some((e) => e.id === 'lamp-coral') && c4.elements.filter((e) => e.type === 'generator').length === 2,
    'chapter 4 has a lamp and two generators');
  check(c4.elements.some((e) => e.type === 'lever' && e.id === 'lever-sub'), 'chapter 4 has the submerged lever');
  const cp4 = c4.cp.map((cp) => (typeof cp === 'number' ? cp : cp.x));
  check(cp4.every((x, i) => i === 0 || x - cp4[i - 1] <= 850), `chapter 4 checkpoints are never more than 850px apart (${cp4.join(',')})`);

  // Zero legacy reliance: no rock/slash/hook/spring pages, no hang/gear.
  for (const id of [103, 104]) {
    const S = stage(id);
    const legacy = JSON.parse(S.run(`JSON.stringify({
      pages: LEVEL.pages.map((p) => p.gesture),
      elements: LEVEL.elements.map((e) => e.type),
      plates: LEVEL.plates.length, ropes: LEVEL.ropes.length,
    })`));
    check(!legacy.pages.some((g) => ['rock', 'slash', 'hook', 'spring'].includes(g)), `chapter ${id} teaches no legacy-only drawing`);
    check(!legacy.elements.some((t) => t === 'hang' || t === 'gear') && legacy.plates === 0 && legacy.ropes === 0,
      `chapter ${id} has no rock/slash-only obstacle`);
  }
}

// ---------- 2. chapter 3: wind + glider crossing ----------
{
  const G = stage(103);
  quiet(G);
  // Mid-chasm above the first gap: the updraft lifts the glider forward.
  G.run(`S.hero.x = 1920; S.hero.y = 430; S.hero.vx = 0; S.hero.vy = 0; S.hero.onGround = false;
    S.hero.state = 'air'; S.hero.facing = 1; S.hero.invuln = 999; S.command = 'forward';
    S.glider = { life: 8 }; S.camX = 1500;`);
  G.step(18, DT);
  const mid = G.state();
  check(mid.hero.y < 430 - 5, `the updraft lifts the gliding hero (y ${mid.hero.y.toFixed(1)})`);
  check(mid.hero.x > 1920 + 20, `the gliding hero keeps moving forward (x ${mid.hero.x.toFixed(1)})`);
  G.step(100, DT);
  const landed = G.state();
  check(landed.deaths === 0, 'the wind + glider crossing costs no death');
  check(landed.hero.x > 2060 && landed.hero.y <= WORLD_FLOOR + 8, `the hero lands on the next island (x ${landed.hero.x.toFixed(1)}, y ${landed.hero.y.toFixed(1)})`);

  // Without a glider the updraft does not lift the hero.
  const G2 = stage(103);
  quiet(G2);
  G2.run(`S.hero.x = 1985; S.hero.y = 410; S.hero.vx = 0; S.hero.vy = 0; S.hero.onGround = false;
    S.hero.state = 'air'; S.hero.facing = 1; S.hero.invuln = 999; S.command = 'stop';
    S.glider = null; S.camX = 1500;`);
  G2.step(18, DT);
  const fall = G2.state();
  check(fall.hero.y > 410 + 4, `without the glider the updraft does not lift the hero (y ${fall.hero.y.toFixed(1)})`);
}

// ---------- 3. chapter 3: figure-eight direction steering ----------
{
  const G = stage(103);
  quiet(G);
  G.run(`S.hero.x = 480; S.hero.y = WORLD.floorY; S.hero.vx = 0; S.hero.vy = 0; S.hero.onGround = true;
    S.hero.state = 'idle'; S.camX = 0; S.command = 'stop'; S.hero.invuln = 999;
    S.inkSelected = 'command'; S.pending = null; __stage.setInk(100); S.inkSpent = 0;`);
  G.run(`S.stroke = { points: ${JSON.stringify(figureEight('right'))} }; endStroke();`);
  const pend = JSON.parse(G.run(`JSON.stringify({
    pending: Boolean(S.pending), kind: S.pending && S.pending.kind,
    dir: S.pending && S.pending.power && S.pending.power.dir,
    arrow: Boolean(S.pending && S.pending.power && S.pending.power.previewArrow),
    ink: S.pending && S.pending.power && S.pending.power.ink,
  })`));
  check(pend.pending === true && pend.kind === 'direction', `a figure-eight is read as direction (${pend.kind})`);
  check(pend.dir === 'right' && pend.ink === 'command' && pend.arrow === true,
    `the figure-eight heading and preview flag are set (${pend.dir}/${pend.ink}/${pend.arrow})`);
  const confirmed = G.run('confirmPending()');
  G.step(16, DT);
  check(confirmed === true && G.run('S.command') === 'forward' && G.state().direction === 'right',
    `confirming the right figure-eight orders the hero forward (${G.run('S.command')}/${G.state().direction})`);
  check(G.run('S.inkSpent') > 0 && G.run('S.inks.command') < 100, 'the direction cast spends command ink');

  G.run(`S.pending = null; S.command = 'stop'; S.hero.x = 480; S.hero.y = WORLD.floorY; S.hero.vx = 0; S.hero.vy = 0;
    S.hero.onGround = true; S.hero.state = 'idle'; S.camX = 0; S.hero.invuln = 999; __stage.setInk(100);
    S.stroke = { points: ${JSON.stringify(figureEight('left'))} }; endStroke();`);
  G.run('confirmPending();');
  G.step(16, DT);
  check(G.run('S.command') === 'back' && G.state().direction === 'left',
    `confirming the left figure-eight orders the hero back (${G.run('S.command')}/${G.state().direction})`);
  const vArrow = JSON.parse(G.run(`JSON.stringify(DICTIONARY.find((d) => d.id === 'direction').templates[0][0]
    .map(([x, y]) => ({ x: 300 + (x - 50) * 2.4, y: 300 + (y - 50) * 2.2 })))`));
  const legacy = G.run(`classifyStroke(${JSON.stringify(vArrow)}, buildStrokeContext(${JSON.stringify(vArrow)}), 'command')`);
  check(!legacy || legacy.kind !== 'direction', `a plain V arrow is not a demo direction (${legacy && legacy.kind})`);
}

// ---------- 4. chapter 4: shield air dome freezes breath ----------
{
  const G = stage(104);
  quiet(G);
  G.run(`S.hero.x = 450; S.hero.y = WORLD.floorY; S.hero.vx = 0; S.hero.vy = 0; S.hero.onGround = true;
    S.hero.state = 'idle'; S.hero.shieldT = 0; S.hero.shieldHits = 0; S.hero.invuln = 999;
    S.swimAir = SIG.breathMax; S.camX = 0; S.drownTick = SIG.drownTick;`);
  G.step(30, DT);
  const drained = G.state();
  check(drained.inWater === true, 'the hero is in the first coral pool');
  check(drained.swimAir < drained.breathMax - 0.3, `breath drains without a shield (${drained.swimAir.toFixed(2)} / ${drained.breathMax})`);

  const selfBefore = G.run('S.inks.self');
  G.run(`S.hero.x = 450; S.hero.y = WORLD.floorY; S.hero.onGround = true; S.hero.vx = 0; S.hero.vy = 0;
    castPower('shield', { x: S.hero.x - S.camX, y: S.hero.y - 46 });`);
  G.step(16, DT);
  const held = G.state();
  check(G.run('S.hero.shieldT') > 0 && held.hero.shield > 0, 'the air dome shield is active under water');
  check(G.run('S.hero.shieldInk') === 'self' && G.run('S.hero.shieldBubble') === true,
    'the demo shield is Black Ink with its breathing bubble');
  check(selfBefore > 0 && G.run('S.inks.self') < selfBefore, 'the shield spends Black Ink, not another ink');
  check(G.run('S.hero.shieldT <= DEMO_TUNING.underwaterShieldDuration + 0.01 && S.hero.shieldT > 9'),
    `the dome duration comes from DEMO_TUNING (${G.run('S.hero.shieldT')})`);

  G.run(`S.hero.x = 450; S.hero.y = WORLD.floorY; S.hero.onGround = true; S.hero.vx = 0; S.hero.vy = 0; S.hero.invuln = 999;`);
  const airHeld = G.state().swimAir;
  G.step(60, DT);
  check(Math.abs(G.state().swimAir - airHeld) < 1e-6, `the shield freezes breath under water (${airHeld.toFixed(2)} -> ${G.state().swimAir.toFixed(2)})`);
  check(G.state().hero.hp === G.run('HERO.maxHp'), 'the shielded diver takes no drowning damage');
}

// ---------- 5. chapter 4: electrified sword water bonus ----------
{
  const G = stage(104);
  quiet(G);
  G.run(`S.hero.x = 200; S.hero.y = WORLD.floorY; S.hero.onGround = true; S.hero.invuln = 999;
    S.weapon = { kind: 'sword', life: 10, charge: null, chargeT: 0 };
    chargeEquippedWeapon('strike');`);
  check(G.run('S.weapon.charge') === 'electrified', 'a strike spell charges the equipped sword');

  G.run(`const e = S.enemies.find((x) => x.type === 'crawler' && !x.kind);
    e.gone = false; e.state = 'idle'; e.hp = 42; e.maxHp = 42; e.x = 2800; e.y = WORLD.floorY;
    e.min = 2800; e.max = 2800; e.cooldown = 99; globalThis.__e = e;`);
  check(G.run('isEnemyInWater(__e)') === true, 'the Reef Stalker stands in the flooded chamber');
  G.run("damageEnemy(__e, 10, 1, { weapon: 'sword', charge: 'electrified' });");
  check(G.run('__e.hp') === 22, `an electrified sword hit in water doubles (42 -> ${G.run('__e.hp')})`);
  G.run("__e.x = 2450; __e.hp = 42; __e.state = 'idle'; __e.y = WORLD.floorY;");
  check(G.run('isEnemyInWater(__e)') === false, 'the dry lip before the chamber is not water');
  G.run("damageEnemy(__e, 10, 1, { weapon: 'sword', charge: 'electrified' });");
  check(G.run('__e.hp') === 32, `the same electrified hit on dry ground stays normal (42 -> ${G.run('__e.hp')})`);
  G.run("__e.x = 2800; __e.hp = 42; __e.state = 'idle'; __e.y = WORLD.floorY;");
  G.run("damageEnemy(__e, 10, 1, { weapon: 'sword' });");
  check(G.run('__e.hp') === 32, `a plain sword hit in water is not doubled (42 -> ${G.run('__e.hp')})`);
}

// ---------- 6. chapter 4: glowmoth stays hidden until lit ----------
{
  const G = stage(104);
  quiet(G);
  G.run(`S.hero.x = 3060; S.hero.y = 430; S.hero.vx = 0; S.hero.vy = 0; S.hero.onGround = true;
    S.hero.state = 'idle'; S.hero.invuln = 999; S.camX = 2700;
    S.pickups.forEach((p) => { p.taken = true; });
    S.fires = []; S.gateOpen = false;
    const m = S.enemies.find((e) => e.kind === 'glowmoth');
    m.gone = false; m.state = 'idle'; m.hp = 26; m.maxHp = 26; m.x = 3100; m.y = 340;
    globalThis.__m = m;
    setElement('lamp-coral', false);`);
  G.step(1, DT);
  check(G.run('__m.hidden') === true, 'the glowmoth is hidden while the coral lamp is off');
  G.run('S.toast = null; damageEnemy(__m, 20, 1, { ink: "tool" });');
  check(G.run('__m.hp') === 26, 'a hidden glowmoth takes no damage');
  G.run('setElement("lamp-coral", true);');
  G.step(1, DT);
  check(G.run('__m.hidden') === false, 'turning the coral lamp on reveals the glowmoth');
  G.run('__m.x = 3100; __m.y = 340; __m.hp = 26; __m.state = "idle"; damageEnemy(__m, 20, 1, { ink: "tool" });');
  check(G.run('__m.hp') === 6, `a lit glowmoth takes damage (26 -> ${G.run('__m.hp')})`);

  // Generator A (in the flooded chamber) switches the lamp on via a strike.
  const G2 = stage(104);
  quiet(G2);
  G2.run(`S.hero.x = 3060; S.hero.y = 430; S.hero.vx = 0; S.hero.vy = 0; S.hero.onGround = true;
    S.hero.state = 'idle'; S.hero.invuln = 999; S.camX = 2700;
    S.pickups.forEach((p) => { p.taken = true; });
    S.fires = []; S.gateOpen = false;
    const m = S.enemies.find((e) => e.kind === 'glowmoth');
    m.gone = false; m.state = 'idle'; m.hp = 26; m.x = 3100; m.y = 340; globalThis.__m = m;
    setElement('lamp-coral', false); S.casts.length = 0;
    const hp0 = S.hero.hp;
    const cam = S.camX;
    const cast = castPower('strike', { x: 2940 - cam, y: WORLD.floorY,
      points: [{ x: 2940 - cam, y: WORLD.floorY }, { x: 2920 - cam, y: WORLD.floorY }], length: 80 });
    globalThis.__cast = cast; globalThis.__hp0 = hp0;`);
  G2.step(18, DT);
  check(G2.run('__cast') === true && G2.run('elementById("gen-a").on') === true, 'a strike from the coral lip powers Generator A');
  check(G2.run('elementById("lamp-coral").on') === true, 'Generator A switches the coral lamp on');
  check(G2.run('__m.hidden') === false, 'the generator-lit lamp reveals the glowmoth');
  check(G2.state().hero.hp === G2.run('__hp0'), 'the dry caster takes no water shock');

  // Generator B opens the airlock gate (event mode), still without legacy tools.
  G2.run(`S.casts.length = 0;
    const cam2 = S.camX;
    castPower('strike', { x: 3320 - cam2, y: WORLD.floorY,
      points: [{ x: 3320 - cam2, y: WORLD.floorY }, { x: 3300 - cam2, y: WORLD.floorY }], length: 80 });`);
  G2.step(18, DT);
  check(G2.run('elementById("gen-b").on') === true, 'a second strike powers Generator B');
  check(G2.run('S.gateOpen') === true, 'Generator B opens the airlock gate by event');
  check(G2.run('S.stageEvents.find((it) => it.def.id === "coral-floodgate").fired') === 1,
    'the floodgate event fires once');

  // The submerged lever is an alternate way to light the lamp.
  const G3 = stage(104);
  quiet(G3);
  G3.run(`S.hero.x = 1950; S.hero.y = WORLD.floorY; S.hero.onGround = true; S.hero.invuln = 999;
    setElement('lamp-coral', false); S.hero.shieldT = 0; S.hero.shieldHits = 0;`);
  G3.step(2, DT);
  check(G3.run('elementById("lever-sub").on') === true && G3.run('elementById("lamp-coral").on') === true,
    'the submerged lever lights the coral lamp');
}

// ---------- 7. chapter 3: both exits open and the chapter can be won ----------
{
  const G = stage(103);
  quiet(G);
  G.run('hitTarget(elementById("target-sky"));');
  G.step(2, DT);
  check(G.run('S.gateOpen') === true, 'hitting the far sky target opens the exit gate');
  check(G.run('S.stageEvents.find((it) => it.def.id === "sky-target-hit").fired') === 1, 'the sky target event fires once');
  G.run('S.hero.x = GOAL_X + 12; S.hero.y = WORLD.floorY; S.hero.vx = 0; S.hero.onGround = true;');
  G.step(2, DT);
  check(G.state().status === 'won', 'the hero wins chapter 3 after the target opens the gate');

  const G2 = stage(103);
  quiet(G2);
  G2.run('S.hero.x = 4310; S.hero.y = WORLD.floorY; S.hero.onGround = true; S.hero.vx = 0; S.hero.vy = 0;');
  G2.step(2, DT);
  check(G2.run('elementById("lever-sky").on') === true && G2.run('S.gateOpen') === true,
    'the landing lever is the alternate way to open the sky gate');
}

asserter.summary();
