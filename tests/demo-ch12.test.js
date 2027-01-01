'use strict';

// Task 05 tests: demo chapters 1 and 2 (levels 101 and 102).
// Proves the data is valid and data-only, Ch.1 pit/wall/sword/heart flow,
// Ch.2 stealth gate bypass, fire-bow sabotage, and the Direct Siege route.
// Every route completes without rock, slash, hook or spring.
const fs = require('fs');
const path = require('path');
const { loadStage } = require('./helpers/stage-harness.js');
const { makeAsserter } = require('./helpers/assert.js');

const asserter = makeAsserter('demo-ch12');
const check = (condition, message) => asserter.ok(condition, message);
const DT = 1 / 60;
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

function templatePoints(G, id, cx, cy, sx, sy) {
  const tpl = JSON.parse(G.run(`JSON.stringify(DICTIONARY.find((d) => d.id === ${JSON.stringify(id)}).templates[0][0])`));
  return tpl.map(([x, y]) => ({ x: cx + (x - 50) * sx, y: cy + (y - 50) * sy }));
}

// ---------- 1. manifest, validation, data-only and chapter shape ----------
{
  const G = stage(101);
  check(G.run('CAMPAIGN.id') === 'demo' && G.run('CAMPAIGN.specMode') === 'demo', 'levels 101/102 open in the demo campaign');
  check(G.run('LEVEL_ID') === 101 && G.run('LEVEL_NAME') === 'الرف المستيقظ', 'chapter 101 has its id and Arabic title');
  check(G.run('LEVEL_ERRORS.length') === 0, `chapter 101 loads with no format errors (${G.run('JSON.stringify(LEVEL_ERRORS)')})`);
  const demo = JSON.parse(G.run('JSON.stringify(manifestCampaignById("demo"))'));
  check(demo.files.includes('levels/demo1.js') && demo.files.includes('levels/demo2.js'), 'the demo campaign lists chapters 1 and 2');
  check(demo.levelIds.includes(101) && demo.levelIds.includes(102), 'the demo campaign lists ids 101 and 102');
  check(G.run('LEVEL.next') === 102, 'chapter 101 leads to chapter 102');
  check(JSON.stringify(demo.starters) === JSON.stringify(['bridge']), 'the demo still starts with Surface only');

  for (const id of [101, 102]) {
    const S = stage(id);
    const errors = JSON.parse(S.run(`JSON.stringify(validateLevel(LEVEL, {
      enemyTypes: Object.keys(ENEMY_TYPES), gestures: DRAWING_ORDER, inks: INK_ORDER, levelIds: LEVEL_IDS }))`));
    check(errors.length === 0, `chapter ${id} passes validateLevel (${errors.join(' | ')})`);
    const play = JSON.parse(S.run('JSON.stringify(validatePlayable(LEVEL, { starters: ["bridge"] }))'));
    check(play.ok === true && play.errors.length === 0, `chapter ${id} passes the prove-out tool (${(play.errors || []).join(' | ')})`);
  }

  const file1 = fs.readFileSync(path.join(ROOT, 'stage-v2', 'levels', 'demo1.js'), 'utf8');
  const file2 = fs.readFileSync(path.join(ROOT, 'stage-v2', 'levels', 'demo2.js'), 'utf8');
  for (const [name, file] of [['demo1', file1], ['demo2', file2]]) {
    check(/LEVELS\.push\(Object\.freeze\(\{/.test(file), `${name} is one frozen level record`);
    check(!/function\s|=>/.test(file.replace(/\/\/.*$/gm, '')), `${name} has no functions of its own`);
    check(!file.includes('Math.random'), `${name} uses no Math.random`);
    check(file.includes('inscriptions: Object.freeze(['), `${name} keeps its lore inscription`);
  }

  // Chapter 1: library + optional desert alcove, 2 crawlers and 1 thrower.
  const c1 = JSON.parse(G.run(`JSON.stringify({
    width: WORLD.width, gateMode: LEVEL.gateMode, pages: LEVEL.pages.map((p) => p.gesture),
    enemies: S.enemies.map((e) => e.type), cp: LEVEL.checkpoints, goal: GOAL_X,
    secrets: LEVEL.secrets, zones: LEVEL.zones.map((z) => z.name),
    platforms: LEVEL.platforms, plates: LEVEL.plates.length, ropes: LEVEL.ropes.length,
    elements: LEVEL.elements.map((e) => e.type), inscription: LEVEL.inscriptions[0].id,
  })`));
  check(c1.width === 3600, `chapter 101 is about 3600px wide (${c1.width})`);
  check(c1.gateMode === 'event', 'chapter 101 uses gateMode event');
  check(c1.enemies.filter((t) => t === 'crawler').length === 2 && c1.enemies.filter((t) => t === 'thrower').length === 1 && c1.enemies.length === 3,
    `chapter 101 has exactly 2 crawlers and 1 thrower (${c1.enemies.join(',')})`);
  check(!c1.enemies.includes('sapper'), 'chapter 101 has no sapper');
  check(gapEverywhere(c1.cp, 850), `chapter 101 checkpoints are never more than 850px apart (${c1.cp.join(',')})`);
  check(!c1.pages.some((g) => ['rock', 'slash', 'hook', 'spring'].includes(g)), `chapter 101 teaches no legacy-only drawing (${c1.pages.join(',')})`);
  check(['sword', 'wall', 'heal'].every((g) => c1.pages.includes(g)), 'chapter 101 teaches sword, wall and heart');
  check(c1.secrets.some((s) => s.id === 'desert-alcove') && c1.zones.some((n) => n.includes('الصحراء')),
    'chapter 101 holds the optional desert alcove secret');
  check(c1.platforms.some((p) => p.y < 350 && p.w > 0), 'the desert alcove has an upper platform route');
  check(c1.plates === 0 && c1.ropes === 0 && !c1.elements.some((t) => t === 'hang' || t === 'gear'),
    'chapter 101 needs no rock plate or rope cut');
  check(c1.goal <= c1.width && c1.inscription === 'inscription-library', 'chapter 101 goal and lore inscription sit inside the world');

  // Chapter 2: forest to courtyard, Beat A stealth, calm midpoint, Beat B offense.
  const G2 = stage(102);
  const c2 = JSON.parse(G2.run(`JSON.stringify({
    width: WORLD.width, gateMode: LEVEL.gateMode, goal: GOAL_X, next: LEVEL.next,
    pages: LEVEL.pages.map((p) => ({ g: p.gesture, x: p.x, y: p.y })),
    doors: LEVEL.doors, cp: LEVEL.checkpoints, zones: LEVEL.zones.map((z) => z.name),
    elements: LEVEL.elements.map((e) => ({ id: e.id, type: e.type, x: e.x, target: e.target || null })),
    plates: LEVEL.plates.length, ropes: LEVEL.ropes.length, water: LEVEL.water.length,
    sentries: S.enemies.map((e) => ({ type: e.type, kind: e.kind || null, tag: e.tag })),
  })`));
  check(G2.run('LEVEL_NAME') === 'السور المقمر' && G2.run('LEVEL_ERRORS.length') === 0,
    `chapter 102 loads with its title and no errors (${G2.run('JSON.stringify(LEVEL_ERRORS)')})`);
  check(c2.width === 4400 && c2.gateMode === 'event' && c2.next === 103,
    `chapter 102 is about 4400px, uses gateMode event and leads to 103 (${c2.width})`);
  check(c2.doors.length === 1 && c2.doors[0].drawable === true, 'chapter 102 has one chalked drawable guardhouse door');
  const pageAt = (g) => c2.pages.find((p) => p.g === g);
  for (const g of ['stealth', 'shadow', 'door', 'bow', 'fire', 'order']) {
    check(Boolean(pageAt(g)), `chapter 102 teaches ${g}`);
  }
  check(!c2.pages.some((p) => ['slash', 'hook', 'spring'].includes(p.g)), 'chapter 102 teaches no slash, hook or spring page');
  const rockPage = pageAt('rock');
  check(!rockPage || rockPage.y < 430, 'the spare rock page, if present, stays off the main path');
  check(pageAt('stealth').x < pageAt('shadow').x && pageAt('shadow').x < pageAt('door').x,
    'Beat A teaches stealth, then shadow, then door');
  check(c2.cp.includes(2050) && pageAt('door').x < 2050 && pageAt('bow').x > 2050 && pageAt('fire').x > pageAt('bow').x && pageAt('order').x > pageAt('fire').x,
    'the calm checkpoint at 2050 separates Beat A from Beat B');
  check(c2.sentries.length === 2 && c2.sentries.filter((e) => e.type === 'shieldBearer').length === 1 &&
    c2.sentries.filter((e) => e.kind === 'inkmage').length === 1 && c2.sentries.every((e) => e.tag === 'guardhouse'),
    `chapter 102 has 1 shieldBearer and 1 inkmage sentry (${JSON.stringify(c2.sentries)})`);
  const vines = c2.elements.filter((e) => e.type === 'flammable');
  const target = c2.elements.find((e) => e.type === 'target');
  check(vines.length >= 3 && Boolean(target) && target.target === 'door-guardhouse',
    'chapter 102 has dry vines and a sabotage target tied to the guardhouse door');
  check(vines.every((v) => v.x < target.x) && target.x < c2.doors[0].x,
    'the dry vines and target sit before the closed guardhouse door');
  check(c2.plates === 0 && c2.ropes === 0 && c2.water === 0 && !c2.elements.some((e) => ['hang', 'gear'].includes(e.type)),
    'chapter 102 needs no rock plate, rope cut, water or gear');
  check(gapEverywhere(c2.cp, 850), `chapter 102 checkpoints are never more than 850px apart (${c2.cp.join(',')})`);
  check(c2.goal <= c2.width && c2.zones.some((n) => n.includes('الغابة')) && c2.zones.some((n) => n.includes('الفناء')),
    'chapter 102 spans the forest and the moonlit courtyard');

  // Concise one-line Arabic messages on both chapters.
  for (const id of [101, 102]) {
    const S = stage(id);
    const msgs = JSON.parse(S.run(`JSON.stringify(LEVEL.events.flatMap((ev) => ev.do.filter((a) => a.type === 'message').map((a) => a.text)))`));
    check(msgs.length > 0 && msgs.every((t) => typeof t === 'string' && t.length <= 72 && !t.includes('\n') && /[\u0600-\u06FF]/.test(t)),
      `chapter ${id} prompts are concise one-line Arabic`);
  }
}

function gapEverywhere(list, maxGap) {
  const xs = list.map((cp) => (typeof cp === 'number' ? cp : cp.x));
  return xs.every((x, i) => i === 0 || x - xs[i - 1] <= maxGap);
}

// ---------- 2. chapter 1: surface pit, wall, sword and heart flow ----------
{
  const G = stage(101);
  quiet(G);

  // Horizontal silver line is Surface (starter), cast as a bridge.
  const surface = JSON.parse(G.run(`(() => {
    const pts = [{ x: 100, y: 300 }, { x: 180, y: 300 }, { x: 260, y: 300 }];
    const r = classifyStroke(pts, buildStrokeContext(pts), 'env');
    return JSON.stringify({ kind: r && r.kind, element: r && r.element });
  })()`));
  check(surface.kind === 'bridge' && surface.element === 'surface', `a horizontal silver line is the starter Surface (${JSON.stringify(surface)})`);

  // Cross the first 180px pit on a Surface without jumping or dying.
  G.run(`S.camX = 0; S.hero.x = 820; S.hero.y = WORLD.floorY; S.hero.vx = 0; S.hero.vy = 0;
    S.hero.onGround = true; S.hero.facing = 1; S.command = 'stop'; S.hero.invuln = 999;
    S.hero.hp = HERO.maxHp; S.bridges.length = 0; __stage.setInk(100);`);
  const pitCast = G.run(`castPower('bridge', { x: 970, y: 462,
    points: [{ x: 850, y: 462 }, { x: 1090, y: 462 }], length: 240, perimeter: 240, ink: 'env' })`);
  check(pitCast === true, 'a Surface bridges the first pit');
  G.step(14, DT);
  check(G.run('S.bridges.length') === 1, 'the Surface is live over the pit');
  G.run(`S.hero.x = 820; S.hero.y = WORLD.floorY; S.hero.vx = 0; S.hero.vy = 0;
    S.hero.onGround = true; S.hero.facing = 1; S.hero.invuln = 999;
    S.hero.hp = HERO.maxHp; S.command = 'forward';`);
  G.step(120, DT);
  const crossed = G.state();
  check(crossed.hero.x > 1080, `the hero walks over the Surface across the pit (x ${crossed.hero.x.toFixed(1)})`);
  check(crossed.deaths === 0, 'the Surface pit crossing costs no death');

  // A vertical silver wall stops an enemy projectile.
  G.run(`S.camX = 1200; S.hero.x = 1400; S.hero.y = WORLD.floorY; S.hero.vx = 0; S.hero.vy = 0;
    S.hero.onGround = true; S.hero.facing = 1; S.command = 'stop'; S.hero.invuln = 999;
    S.walls.length = 0; S.projectiles.length = 0; __stage.setInk(100);`);
  const wallCast = G.run(`castPower('wall', { x: 480, y: 370,
    points: [{ x: 480, y: 310 }, { x: 480, y: 430 }], length: 120, perimeter: 120, ink: 'env' })`);
  check(wallCast === true, 'a vertical silver line casts a wall');
  G.step(14, DT);
  const wallHits = G.run('INK.wallHits');
  check(G.run('S.walls.length') === 1 && G.run('S.walls[0].hits') === wallHits, 'the wall spawns with its full hit count');
  G.run(`S.projectiles.push({ id: 9001, x: S.walls[0].x - 24, y: 380, vx: 320, vy: 0, r: 8, life: 3, trail: 0,
    fromHero: false, dead: false, source: 'test' }); globalThis.__wallBefore = S.walls[0].hits;`);
  G.step(20, DT);
  const wall = JSON.parse(G.run(`JSON.stringify({
    before: __wallBefore, hits: S.walls.length ? S.walls[0].hits : 0,
    proj: S.projectiles.some((p) => p.id === 9001),
  })`));
  check(wall.before === wallHits && wall.hits === wallHits - 1 && wall.proj === false,
    `the wall blocks the projectile and loses one hit (${JSON.stringify(wall)})`);

  // Sword: equip it, then strike a crawler with the hero's melee combo.
  G.run(`S.enemies.forEach((e) => { e.gone = true; e.state = 'dead'; });
    S.enemiesAlive = 0; S.kills = 0; S.camX = 1200;
    const e = makeEnemy({ type: 'crawler', x: 1280, y: WORLD.floorY, min: 1260, max: 1300, tag: 'test-sword' }, 0, 9002);
    e.hp = 42; e.maxHp = 42; e.state = 'idle'; e.gone = false;
    S.enemies = [e]; S.enemiesAlive = 1; globalThis.__sw = e;
    S.hero.x = 1215; S.hero.y = WORLD.floorY; S.hero.vx = 0; S.hero.vy = 0;
    S.hero.onGround = true; S.hero.facing = 1; S.hero.attackIndex = 0; S.hero.state = 'idle';
    S.hero.invuln = 999; S.hero.hp = HERO.maxHp; __stage.setInk(100); S.pending = null; S.casts.length = 0;
    castPower('sword', { x: 480, y: 416, points: [{ x: 450, y: 450 }, { x: 510, y: 390 }], length: 60, perimeter: 60 });`);
  G.step(14, DT);
  check(G.run('S.weapon && S.weapon.kind') === 'sword', 'the Sword page cast equips a sword');
  const swordFight = JSON.parse(G.run(`(() => {
    let n = 0;
    for (let i = 0; i < 6 && __sw.state !== 'dead'; i++) {
      __sw.state = 'idle'; __sw.gone = false;
      S.hero.x = 1215; S.hero.y = WORLD.floorY; S.hero.facing = 1; S.hero.attackIndex = 0;
      applyAttackHits(new Set(), new Set(), new Set());
      n++;
    }
    return JSON.stringify({ n, state: __sw.state, hp: __sw.hp, kills: S.kills });
  })()`));
  check(swordFight.state === 'dead' && swordFight.kills >= 1,
    `the equipped sword kills the crawler (${JSON.stringify(swordFight)})`);

  // Heart: draw the heart on the hero and heal with Black Ink.
  G.run(`S.camX = 0; S.hero.x = 480; S.hero.y = WORLD.floorY; S.hero.vx = 0; S.hero.vy = 0;
    S.hero.onGround = true; S.hero.hp = 20; S.hero.invuln = 999; S.hero.state = 'idle';
    S.pending = null; S.stroke = null; S.casts.length = 0; __stage.setInk(100); S.inkSelected = 'self';
    S.selfBefore = S.inks.self;`);
  const heartPts = templatePoints(G, 'heart', 480, 416, 2.2, 2.2);
  G.run(`S.stroke = { points: ${JSON.stringify(heartPts)} }; endStroke();`);
  const heartPend = JSON.parse(G.run(`JSON.stringify({
    pending: Boolean(S.pending), kind: S.pending && S.pending.kind,
    element: S.pending && S.pending.power && S.pending.power.element,
  })`));
  check(heartPend.pending === true && heartPend.kind === 'heal' && heartPend.element === 'heart',
    `a heart drawn on the hero is recognised (${JSON.stringify(heartPend)})`);
  const heartOk = G.run('confirmPending()');
  G.step(14, DT);
  const healed = JSON.parse(G.run(`JSON.stringify({
    ok: ${heartOk}, hp: S.hero.hp, before: 20, self: S.inks.self, selfBefore: S.selfBefore,
    max: HERO.maxHp,
  })`));
  check(healed.ok === true && healed.hp > healed.before && healed.hp <= healed.max,
    `the heart heals the hero (${healed.before} -> ${healed.hp})`);
  check(healed.self === healed.selfBefore - G.run('SELF.healCost'), `the heart spends its fixed Black Ink cost (${healed.selfBefore} -> ${healed.self})`);
}

// ---------- 3. chapter 1: the exit gate opens by event and the chapter is won ----------
{
  const G = stage(101);
  quiet(G);
  G.run(`S.gateOpen = false; S.hero.x = 3320; S.hero.y = WORLD.floorY; S.hero.vx = 0; S.hero.vy = 0;
    S.hero.onGround = true; S.hero.invuln = 999; S.command = 'stop';`);
  G.step(3, DT);
  check(G.run('S.gateOpen') === true, 'entering the shelf exit opens the gate by event');
  check(G.run('S.stageEvents.find((it) => it.def.id === "library-exit-open").fired') === 1,
    'the library exit event fires once');
  G.run('S.hero.x = GOAL_X + 10; S.hero.y = WORLD.floorY; S.hero.vx = 0; S.hero.onGround = true;');
  G.step(3, DT);
  check(G.state().status === 'won', 'the hero wins chapter 1 after the exit gate opens');
}

// ---------- 4. chapter 2: stealth + shadow + door bypass the guardhouse gate ----------
{
  const G = stage(102);
  G.run(`S.command = 'stop'; S.projectiles.length = 0; S.waves.length = 0;
    S.hero.invuln = 999; S.hero.hp = HERO.maxHp; __stage.setInk(100);
    S.hero.x = 3340; S.hero.y = WORLD.floorY; S.hero.vx = 0; S.hero.vy = 0;
    S.hero.onGround = true; S.hero.facing = 1; S.hero.state = 'idle';
    S.camX = 3340 + 75 - VIEW.width * CAMERA.anchor;
    S.gateOpen = false; S.kills = 0; S.stealthOn = false; S.shadowT = 0; S.heroSpotted = false;
    const e = S.enemies.find((x) => x.type === 'shieldBearer');
    e.x = 3560; e.min = 3560; e.max = 3560; e.facing = -1; e.state = 'idle'; e.alertT = 0; e.aggro = false;`);
  check(G.run('S.enemies.filter((e) => e.tag === "guardhouse" && e.state !== "dead" && !e.gone).length') === 2,
    'both guardhouse sentries start alive');

  const stealthCast = G.run(`castPower('stealth', { x: 480, y: 416, points: [{ x: 430, y: 416 }, { x: 530, y: 416 }], length: 100 });`);
  check(stealthCast === true, 'the stealth circle casts in command ink');
  G.step(18, DT);
  const seen = JSON.parse(G.run(`JSON.stringify({
    on: S.stealthOn, spotted: S.heroSpotted, alert: S.alert,
    sees: signatureEnemySees(S.enemies.find((e) => e.type === 'shieldBearer'), S.hero),
  })`));
  check(seen.on === true, 'stealth is on');
  check(seen.sees === true && seen.spotted === true && seen.alert === true,
    `the sentry cone spots a visible stealth hero (${JSON.stringify(seen)})`);

  const shadowCast = G.run(`__stage.setInk(100); S.pending = null; castPower('shadow', { x: 480, y: 416, points: [{ x: 430, y: 416 }, { x: 530, y: 416 }], length: 100 });`);
  check(shadowCast === true, 'the shadow crescent casts in magic ink');
  G.step(14, DT);
  G.run(`S.enemies.forEach((e) => { e.alertT = 0; });`);
  G.step(2, DT);
  const hidden = JSON.parse(G.run(`JSON.stringify({
    shadowT: S.shadowT, hidden: heroHidden(), spotted: S.heroSpotted, alert: S.alert,
    sees: signatureEnemySees(S.enemies.find((e) => e.type === 'shieldBearer'), S.hero),
  })`));
  check(hidden.shadowT > 0 && hidden.hidden === true, 'shadow hides the hero while it lasts');
  check(hidden.sees === false && hidden.spotted === false && hidden.alert === false,
    `the sentry cone cannot see the shadowed hero (${JSON.stringify(hidden)})`);

  // Draw the chalked door while hidden, then slip through without a kill.
  G.run(`S.pending = null; S.stroke = null; S.inkSelected = 'env'; __stage.setInk(100);`);
  const doorPts = templatePoints(G, 'door', 480, 300, 2.4, 2.2);
  G.run(`S.stroke = { points: ${JSON.stringify(doorPts)} }; endStroke();`);
  const doorPend = JSON.parse(G.run(`JSON.stringify({
    pending: Boolean(S.pending), kind: S.pending && S.pending.kind,
    accepted: Boolean(S.pending && S.pending.power && S.pending.power.accepted),
  })`));
  check(doorPend.pending === true && doorPend.kind === 'door' && doorPend.accepted === true,
    `the door drawing is accepted near the chalked wall (${JSON.stringify(doorPend)})`);
  const doorOk = G.run('confirmPending()');
  G.step(14, DT);
  check(doorOk === true && G.run('S.doors.find((d) => d.id === "door-guardhouse").open') === true,
    'the door drawing opens the chalked guardhouse door');
  check(G.run('S.kills') === 0, 'the stealth route opens the door with zero kills');

  G.run(`S.hero.x = 4060; S.hero.y = WORLD.floorY; S.hero.vx = 0; S.hero.vy = 0;
    S.hero.onGround = true; S.hero.invuln = 999;`);
  G.step(3, DT);
  const exit = JSON.parse(G.run(`JSON.stringify({
    gate: S.gateOpen, kills: S.kills, event: S.stageEvents.find((it) => it.def.id === 'courtyard-exit').fired,
    alive: S.enemies.filter((e) => e.tag === 'guardhouse' && e.state !== 'dead' && !e.gone).length,
  })`));
  check(exit.gate === true && exit.event === 1, 'reaching the courtyard exit opens the gate by event');
  check(exit.kills === 0 && exit.alive === 2, `the stealth hero exits without killing the sentries (${JSON.stringify(exit)})`);
  G.run('S.hero.x = GOAL_X + 10; S.hero.y = WORLD.floorY; S.hero.vx = 0; S.hero.onGround = true;');
  G.step(3, DT);
  check(G.state().status === 'won', 'the stealth hero wins chapter 2 without clearing the guardhouse');
}

// ---------- 5. chapter 2: fire-bow sabotage burns the dry vines and opens the exit ----------
{
  const G = stage(102);
  quiet(G);
  check(G.run('COMBOS.some((c) => c.base === "bow" && c.modifier === "fire" && c.result === "bowBurn")') === true,
    'the bow + fire combo is the burning bow (bowBurn)');
  const camX = 2820 + 75 - 960 * 0.42;
  G.run(`S.hero.x = 2820; S.hero.y = WORLD.floorY; S.hero.vx = 0; S.hero.vy = 0;
    S.hero.onGround = true; S.hero.facing = 1; S.hero.invuln = 999; S.command = 'stop';
    S.camX = ${camX}; S.gateOpen = false; S.kills = 0; __stage.setInk(100);
    S.pending = null; S.casts.length = 0; S.bows.length = 0; S.arrows.length = 0; S.fires.length = 0;
    S.doors.forEach((d) => { d.open = false; });`);
  const bowX = 2920 - camX;
  const bowCast = G.run(`castPower('bowBurn', { x: ${bowX}, y: 430,
    points: [{ x: ${bowX}, y: 400 }, { x: ${bowX + 40}, y: 430 }], length: 80, perimeter: 80, combo: 'fire' })`);
  check(bowCast === true, 'a burning bow is cast from before the vines');
  G.step(14, DT);
  G.step(80, DT);
  const burn = JSON.parse(G.run(`JSON.stringify({
    vines: ['vine-guard-a', 'vine-guard-b', 'vine-guard-c'].map((id) => elementById(id).burning),
    target: elementById('target-guardhouse').fired,
    door: S.doors.find((d) => d.id === 'door-guardhouse').open,
    gate: S.gateOpen, kills: S.kills,
    event: S.stageEvents.find((it) => it.def.id === 'guardhouse-burned').fired,
  })`));
  check(burn.vines.every(Boolean), `the burning arrows ignite all three dry vine patches (${burn.vines.join(',')})`);
  check(burn.target === true, 'the burning arrow hits the dry guardhouse target');
  check(burn.door === true && burn.gate === true, 'the sabotage target opens the guardhouse door and the exit gate');
  check(burn.event === 1 && burn.kills === 0, `the fire-bow route opens the gate by event with zero kills (${JSON.stringify(burn)})`);
  G.run('S.hero.x = GOAL_X + 10; S.hero.y = WORLD.floorY; S.hero.vx = 0; S.hero.onGround = true;');
  G.step(3, DT);
  check(G.state().status === 'won', 'the fire-bow hero wins chapter 2 from range');
}

// ---------- 6. chapter 2: Direct Siege opens the door with Attack and clears the guardhouse ----------
{
  const G = stage(102);
  const camX = 3340 + 75 - 960 * 0.42;
  G.run(`S.command = 'stop'; S.projectiles.length = 0; S.waves.length = 0;
    S.hero.invuln = 999; S.hero.hp = HERO.maxHp; __stage.setInk(100);
    S.hero.x = 3340; S.hero.y = WORLD.floorY; S.hero.vx = 0; S.hero.vy = 0;
    S.hero.onGround = true; S.hero.facing = 1; S.hero.state = 'idle';
    S.camX = ${camX}; S.gateOpen = false; S.kills = 0; S.pending = null; S.casts.length = 0;
    S.enemies.forEach((e) => { e.gone = false; e.state = 'idle'; e.hp = e.maxHp; e.cooldown = 99; });
    S.doors.forEach((d) => { d.open = false; });`);
  const orderCast = G.run(`castPower('order', { x: 328, y: 402, x2: 408, y2: 402,
    points: [{ x: 328, y: 416 }, { x: 408, y: 402 }], length: 90, perimeter: 90 })`);
  check(orderCast === true, 'the Attack order casts toward the closed guardhouse door');
  G.step(14, DT);
  check(G.run('S.doors.find((d) => d.id === "door-guardhouse").open') === true,
    'the Attack order opens the guardhouse door');
  G.run(`S.enemies.forEach((e) => { if (!e.gone && e.state !== 'dead' && e.tag === 'guardhouse') killEnemy(e, 1); });`);
  G.step(12, DT);
  const won = JSON.parse(G.run(`JSON.stringify({
    kills: S.kills, gate: S.gateOpen,
    event: S.stageEvents.find((it) => it.def.id === 'guardhouse-down').fired,
    alive: S.enemies.filter((e) => e.tag === 'guardhouse' && e.state !== 'dead' && !e.gone).length,
  })`));
  check(won.kills >= 2 && won.alive === 0, `the Direct Siege clears both sentries (${JSON.stringify(won)})`);
  check(won.gate === true && won.event === 1, 'the fallen guardhouse opens the exit gate by event');
}

asserter.summary();
