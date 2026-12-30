'use strict';

// Tests for task 04: level selection, water, plates/doors, hanging weights,
// the shield bearer, the gold wall and a full scripted finish of level 2.
const { loadStage } = require('./helpers/stage-harness.js');
const { makeAsserter } = require('./helpers/assert.js');

const asserter = makeAsserter('levels');
const check = (condition, message) => asserter.ok(condition, message);
const DT = 1 / 60;

const pts = (points) => points.map((p) => ({ x: p[0], y: p[1] }));

function line(x1, y1, x2, y2, n = 18) {
  return Array.from({ length: n }, (_, i) => [x1 + (x2 - x1) * (i / (n - 1)), y1 + (y2 - y1) * (i / (n - 1))]);
}

function circle(cx, cy, r, n = 24) {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / (n - 1)) * Math.PI * 2;
    return [cx + Math.cos(a) * r + (i % 3) * 0.7, cy + Math.sin(a) * r];
  });
}

function zigzag(cx, cy) {
  const points = [];
  for (let i = 0; i < 12; i++) points.push([cx + (i % 2 ? 26 : -26), cy - 70 + i * 13]);
  return points;
}

// Task 04 tests exercise every drawing, so progress starts fully learned here.
// The learning flow itself is covered by tests/progress.test.js.
function unlocked(G) {
  G.run('if (typeof progressUnlockAll === "function") progressUnlockAll()');
  G.reset(1);
  return G;
}

function level1() {
  return unlocked(loadStage({ dir: 'stage-v2', search: '?seed=1' }));
}

function level2(seed = 1) {
  return unlocked(loadStage({ dir: 'stage-v2', search: `?seed=${seed}&level=2` }));
}

// Freeze the camera at camX by placing the hero at its exact camera target.
function freeze(G, camX) {
  G.run(`S.command = 'stop'; S.camX = ${camX}; S.hero.facing = 1;
    S.hero.x = S.camX + VIEW.width * 0.42 - 75;
    S.hero.y = WORLD.floorY; S.hero.vx = 0; S.hero.vy = 0;
    S.hero.onGround = true; S.hero.invuln = 0;`);
}

// ---------- 1. level selection and level 1 remains the default ----------
{
  const G1 = level1();
  const G2 = level2();
  const G9 = unlocked(loadStage({ dir: 'stage-v2', search: '?seed=1&level=9' }));
  check(G1.run('LEVEL_ID') === 1, 'default level is 1');
  check(G2.run('LEVEL_ID') === 2, '?level=2 selects level 2');
  check(G9.run('LEVEL_ID') === 1, 'unknown ?level=9 falls back to level 1');
  check(G2.run('CAMPAIGN.id') === 'main', 'the default campaign is main');
  check(G1.run('PROGRESS_KEY') === 'magicpen.stageV2.progress.v1', 'the main campaign keeps the main save key');
  check(G1.run('STARTER_DRAWINGS.join(",")') === 'bridge,slash', 'the main campaign starts with bridge and slash');
  check(G2.run('LEVELS.map((lv) => lv.id).join(",")') === '1,2', 'the main campaign registers levels 1 and 2');
  check(G2.run('LEVEL_NAME') === 'المكتبة الغارقة', 'level 2 has its title');
  check(G2.run('WORLD.width') === 4200, 'level 2 world width is 4200');
  check(G2.run('WORLD.floorY') === 462, 'level 2 floor matches level 1');
  check(G1.run('WATER.length + PLATES.length + DOORS.length + ROPES.length') === 0, 'level 1 has no mechanics');
  check(G2.run('WATER.length') === 2, 'level 2 has two water pools');
  check(G2.run('PLATES.length') === 2 && G2.run('DOORS.length') === 2, 'level 2 has two plates and doors');
  check(G2.run('ROPES.length') === 2, 'level 2 has two hanging weights');
  check(G2.run('CHECKPOINTS.join(",")') === '1050,2050,3150', 'level 2 checkpoints');
  check(G2.run('START.x') === 84 && G2.run('GOAL_X') === 4120, 'level 2 start and goal');
  check(G2.run('S.enemies.filter(e => e.type === "shieldBearer").length') === 3, 'level 2 has three shield bearers');
}

// ---------- 2. water: success and failure ----------
{
  const G = level2();
  freeze(G, 0);
  G.run(`S.camX = 0; S.hero.x = 450; S.hero.y = WORLD.floorY; S.hero.onGround = true;
    let c1 = S.enemies.find(e => e.id === 1), c2 = S.enemies.find(e => e.id === 2);
    c1.x = 690; c1.y = WORLD.floorY; c1.cooldown = 99; c2.x = 710; c2.y = WORLD.floorY; c2.cooldown = 99;
    S.ink = 100; S.command = "stop";`);
  G.step(2, DT);
  const before = G.state();
  G.run('S.hero.x = 450; S.hero.y = WORLD.floorY; S.hero.onGround = true; S.hero.vx = 0; S.hero.vy = 0;');
  const res = G.stroke(pts(zigzag(450, 470)));
  G.step(24, DT);
  const after = G.state();
  check(res.accepted && res.power === 'strike', 'shock inside a pool is accepted');
  check(after.hero.hp === before.hero.hp - 12, 'the hero in the pool loses exactly 12 HP');
  const waterEnemy = after.enemies.find((e) => e.id === 1);
  const outsideEnemy = after.enemies.find((e) => e.id === 3);
  check(waterEnemy && waterEnemy.hp < 42, 'the shock hits the crawler in the pool');
  check(outsideEnemy && outsideEnemy.hp === 42, 'the shock does not hit a crawler outside the pool');

  const G2 = level2();
  freeze(G2, 0);
  G2.run('S.camX = 0; S.hero.x = 900; S.hero.y = WORLD.floorY; S.hero.onGround = true; S.ink = 100; S.enemies.forEach(e => { if (e.id === 1 || e.id === 2) { e.x = 900; e.cooldown = 99; } });');
  G2.step(2, DT);
  const dryBefore = G2.state();
  const dry = G2.stroke(pts(zigzag(900, 470)));
  G2.step(24, DT);
  const dryAfter = G2.state();
  check(dry.accepted && dryAfter.hero.hp === dryBefore.hero.hp, 'a shock outside the pool does not hurt the hero');
  check(G2.run('isHeroInWater({ state: "idle", onGround: true, y: WORLD.floorY - 90, x: 500 })') === false, 'standing above the water is not in the water');
  check(G2.run('Boolean(poolAt(500)) && !poolAt(900)'), 'poolAt covers only the pool span');
}

// ---------- 3. plates, doors and the closed door ----------
{
  const G = level2();
  freeze(G, 1000);
  G.run('S.enemies.forEach(e => { e.gone = true; }); S.ink = 100;');
  G.step(2, DT);
  freeze(G, 1000);
  const missed = G.stroke(pts(circle(1400 - 1000, 300, 48)));
  G.step(120, DT);
  check(missed.accepted && G.run('S.doors[0].open') === false, 'a rock away from the plate does not open the door');

  freeze(G, 1000);
  G.run('S.hero.invuln = 99; S.ink = 100;');
  const hit = G.stroke(pts(circle(1580 - 1000, 300, 48)));
  G.step(120, DT);
  check(hit.accepted && G.run('S.plates[0].pressed') === true, 'a rock on the plate presses it');
  check(G.run('S.doors[0].open') === true, 'pressing the plate opens its door');
  G.step(240, DT);
  check(G.run('S.doors[0].open') === true, 'the door stays open');

  const G2 = level2();
  G2.run('S.enemies.forEach(e => { e.gone = true; }); S.hero.x = 1700; S.hero.y = WORLD.floorY; S.hero.onGround = true; S.camX = 1300; __stage.command("forward");');
  G2.step(90, DT);
  check(G2.state().hero.x < 1800, 'a closed door blocks the hero');
  G2.run('let c = S.enemies.find(e => e.id === 3); c.gone = false; c.x = 1850; c.min = 1850; c.max = 1950; c.y = WORLD.floorY; c.patrolDir = -1;');
  G2.step(90, DT);
  const crawler = G2.run('S.enemies.find(e => e.id === 3)');
  check(crawler.x > 1810, 'a closed door blocks an enemy');
  G2.run('S.projectiles.push({ id: 900, x: 1700, y: 400, vx: 420, vy: 0, r: 7, life: 3, fromHero: false, trail: 0, dead: false });');
  G2.step(20, DT);
  const shot = G2.run('S.projectiles.find(p => p.id === 900)');
  check(!shot || shot.dead || shot.x < 1800, 'a closed door blocks a projectile');
}

// ---------- 4. ropes and the hanging weight ----------
{
  const G = level2();
  freeze(G, 1800);
  G.run('S.enemies.forEach(e => { if (e.id !== 5) e.gone = true; }); let s = S.enemies.find(e => e.id === 5); s.x = 2460; s.min = 2460; s.max = 2460; s.aggro = false; S.ink = 100;');
  G.step(2, DT);
  freeze(G, 1800);
  const away = G.stroke(pts(line(2600 - 1800 - 60, 250, 2600 - 1800 + 60, 250)));
  G.step(80, DT);
  check(!away.accepted && away.reason === 'no_target', 'a cut with nothing in the way is a gray no-target ghost');
  check(G.run('S.ropes[0].falling || S.ropes[0].landed') === false, 'a cut away from the rope does not drop the weight');

  freeze(G, 1800);
  G.run('S.hero.x = S.camX + 328; S.ink = 100;');
  const cut = G.stroke(pts(line(2450 - 1800 - 60, 160, 2450 - 1800 + 60, 160)));
  G.step(100, DT);
  check(cut.accepted && cut.power === 'slash', 'a cut across the rope is accepted');
  check(G.run('S.ropes[0].landed') === true && Math.abs(G.run('S.ropes[0].y') - (462 - 30)) < 0.01, 'the weight falls and lands on the floor');
  G.step(30, DT);
  check(G.state().enemies.find((e) => e.id === 5) === undefined, 'the weight kills the shield bearer under it');
  check(G.run('S.enemies.find(e => e.id === 5).shieldHits') === 0, 'the weight removes the whole shield');

  const G2 = level2();
  G2.run('cutRope(S.ropes[0]);');
  check(G2.run('S.ropes[0].falling') === true, 'cutRope starts the fall');
  G2.run('killHero(1);');
  check(G2.run('S.ropes[0].falling === false && S.ropes[0].landed === false && S.ropes[0].y === 230'), 'death resets the hanging weights');
}

// ---------- 5. shield bearer: front shield, back damage, rocks, hint ----------
{
  const G = level2();
  check(G.run('ENEMY_TYPES.shieldBearer.hp === 60 && ENEMY_TYPES.shieldBearer.chaseSpeed === 70 && ENEMY_TYPES.shieldBearer.damage === 16 && ENEMY_TYPES.shieldBearer.shieldHits === 2'), 'shield bearer numbers match the task');
  G.run(`let s = S.enemies.find(e => e.type === 'shieldBearer'); s.x = 2900; s.min = 2900; s.max = 2900; s.facing = -1; s.aggro = false; s.cooldown = 99;`);
  const e = () => G.run('S.enemies.find(e => e.type === "shieldBearer")');
  G.run('damageEnemy(S.enemies.find(e => e.type === "shieldBearer"), 9, 1, {});');
  check(e().hp === 60 && e().shieldHits === 2, 'a normal front hit is blocked and does not chip the shield');
  check(G.run('S.toast && S.toast.text') === 'الدرع يحتاج ثقلًا', 'the first blocked hit shows the weight hint');
  G.run('S.toast = null; damageEnemy(S.enemies.find(e => e.type === "shieldBearer"), 9, 1, {});');
  check(e().hp === 60 && G.run('S.toast') === null, 'the hint is shown only once');
  G.run('damageEnemy(S.enemies.find(e => e.type === "shieldBearer"), 9, -1, {});');
  check(e().hp === 51, 'a hit from behind bypasses a live shield');
  G.run('damageEnemy(S.enemies.find(e => e.type === "shieldBearer"), 40, 1, { fromRock: true, sourceX: 2900, gold: true });');
  check(e().shieldHits === 0 && e().hp === 51, 'gold rocks remove the whole shield');
  G.run('damageEnemy(S.enemies.find(e => e.type === "shieldBearer"), 9, 1, {});');
  check(e().hp === 42, 'a front hit damages HP after the shield is gone');

  const G2 = level2();
  G2.run(`let s = S.enemies.find(e => e.type === 'shieldBearer'); s.x = 2900; s.min = 2900; s.max = 2900; s.facing = -1; s.aggro = false;`);
  G2.run('damageEnemy(S.enemies.find(e => e.type === "shieldBearer"), 40, 1, { fromRock: true, sourceX: 2900, gold: false });');
  check(G2.run('S.enemies.find(e => e.type === "shieldBearer").shieldHits') === 1, 'a normal rock removes one shield hit');
  check(G2.run('S.enemies.find(e => e.type === "shieldBearer").hp') === 60, 'the rock that hits the shield does not damage HP');
  G2.run('damageEnemy(S.enemies.find(e => e.type === "shieldBearer"), 40, 1, { fromRock: true, sourceX: 2930, gold: true });');
  check(G2.run('S.enemies.find(e => e.type === "shieldBearer").shieldHits') === 0, 'a gold rock removes two shield hits');
  check(G2.run('S.enemies.find(e => e.type === "shieldBearer").hp') === 60, 'a rock from above always hits the shield first');

  const G3 = level2();
  G3.run('__stage.teleport(2880); S.camX = 2437;');
  const rendered = (() => { try { G3.render(); return true; } catch (error) { return String(error && error.message); } })();
  check(rendered === true, `level 2 renders its shield bearer (${rendered})`);
  check(G3.run('typeof drawShieldBearer') === 'function', 'the shield bearer asset is loaded');
}

// ---------- 6. gold wall reflection ----------
{
  const G = level2();
  G.run(`S.enemies.forEach(e => { e.gone = true; });
    S.walls.push({ id: 700, x: 1600, y1: 250, y2: 450, h: 200, w: 20,
      pts: [{ x: 1600, y: 250 }, { x: 1600, y: 450 }], hits: 3, life: 5, maxLife: 5,
      age: 0, hitFlash: 0, gold: true });
    S.projectiles.push({ id: 701, x: 1500, y: 350, vx: 430, vy: 0, r: 7, life: 3, fromHero: false, trail: 0, dead: false });`);
  G.step(25, DT);
  const shot = G.run('S.projectiles.find(p => p.id === 701)');
  check(shot && shot.fromHero === true, 'a gold wall reflects an enemy projectile');
  check(G.run('S.walls.find(w => w.id === 700).hits') === 2, 'the reflection costs the wall one hit');

  const G2 = level2();
  G2.run(`S.enemies.forEach(e => { e.gone = true; });
    S.walls.push({ id: 702, x: 1600, y1: 250, y2: 450, h: 200, w: 20,
      pts: [{ x: 1600, y: 250 }, { x: 1600, y: 450 }], hits: 3, life: 5, maxLife: 5,
      age: 0, hitFlash: 0, gold: false });
    S.projectiles.push({ id: 703, x: 1500, y: 350, vx: 430, vy: 0, r: 7, life: 3, fromHero: false, trail: 0, dead: false });`);
  G2.step(25, DT);
  check(G2.run('(() => { const p = S.projectiles.find(p => p.id === 703); return !p || p.dead === true || p.fromHero === false; })()') === true && G2.run('S.walls.find(w => w.id === 702).hits') === 2, 'a normal wall destroys the projectile instead of reflecting it');
}

// ---------- 7. stars ----------
{
  const G = level2();
  G.run('S.status = "won"; S.deaths = 0; S.inkSpent = 120;');
  check(G.run('computeStars()') === 3, 'finish + no death + low ink = 3 stars');
  check(G.state().stars === 3, 'getState exposes the star count');
  check(G.state().stats.inkSpent === 120, 'getState exposes the ink spent');
  G.run('S.deaths = 1;');
  check(G.run('computeStars()') === 2, 'a death removes one star');
  G.run('S.deaths = 0; S.inkSpent = 700;');
  check(G.run('computeStars()') === 2, 'spending 600 ink or more removes one star');
  G.run('S.status = "playing";');
  check(G.run('computeStars()') === 0, 'an unfinished level has no stars');
}

// ---------- 8. level 2 finish script: no drawing vs scripted drawing ----------
{
  const idle = level2();
  idle.run('S.command = "forward";');
  idle.step(90 * 60, DT);
  const idleState = idle.state();
  check(idleState.finished === false, 'level 2 cannot be finished without drawing');
  check(idleState.hero.x < 1800, 'without drawing the hero is stopped at the first door');

  const G = level2();
  G.run('S.command = "forward";');
  let wait = 0;
  const info = () => G.run(`({
    camX: S.camX, x: S.hero.x, hp: S.hero.hp, shield: S.hero.shieldHits, ink: S.ink,
    plate1: S.plates[0].pressed, plate2: S.plates[1].pressed,
    rope1: S.ropes[0].falling || S.ropes[0].landed,
    rope2: S.ropes[1].falling || S.ropes[1].landed,
    sb: S.enemies.filter(e => e.type === 'shieldBearer' && e.state !== 'dead' && !e.gone).map(e => ({ id: e.id, x: e.x, hp: e.hp, shieldHits: e.shieldHits })),
    casts: S.casts.length,
  })`);
  function act(kind, worldX, y) {
    G.run('__stage.command("stop")');
    G.step(14, DT);
    const inf = info();
    const sx = worldX - inf.camX;
    const points = kind === 'rock' ? circle(sx, y, 46) : line(sx - 56, y, sx + 56, y + 4);
    const res = G.stroke(pts(points));
    if (res.accepted) {
      let guard = 0;
      while (info().casts > 0 && guard++ < 60) G.step(1, DT);
      G.step(45, DT);
    }
    G.run('__stage.command("forward")');
    return res.accepted;
  }
  let shots = 0;
  for (let frames = 0; frames < 60 * 180; frames++) {
    const st = G.state();
    if (st.finished || st.status === 'dead') break;
    if (wait > 0) { wait--; G.step(1, DT); continue; }
    const inf = info();
    if (inf.hp < 46 && inf.shield === 0 && inf.ink >= 24) {
      G.run('__stage.command("stop")');
      G.step(12, DT);
      const i2 = info();
      G.stroke(pts(circle(i2.x - i2.camX, 418, 52, 20)));
      G.run('__stage.command("forward")');
      wait = 30; continue;
    }
    if (!inf.plate1 && inf.x > 1380 && inf.x < 1780 && inf.ink >= 28) {
      if (act('rock', 1580, 260)) shots++;
      wait = 40; continue;
    }
    if (!inf.rope1 && inf.sb.some((e) => e.id === 5) && inf.x > 2150 && inf.x < 2400 && inf.ink >= 12) {
      if (act('slash', 2450, 170)) shots++;
      wait = 40; continue;
    }
    const sb2 = inf.sb.find((e) => e.id === 6);
    if (sb2 && inf.x > 2500 && inf.x < 2830 && inf.ink >= 30) {
      if (act('rock', sb2.x, 300)) shots++;
      wait = 40; continue;
    }
    if (!inf.rope2 && inf.sb.some((e) => e.id === 9) && inf.x > 3150 && inf.x < 3420 && inf.ink >= 12) {
      if (act('slash', 3600, 170)) shots++;
      wait = 40; continue;
    }
    const sb3 = inf.sb.find((e) => e.id === 9);
    if (sb3 && inf.x > 3260 && inf.x < 3550 && inf.ink >= 30) {
      if (act('rock', sb3.x, 300)) shots++;
      wait = 40; continue;
    }
    if (!inf.plate2 && inf.x > 3650 && inf.x < 4000 && inf.ink >= 28) {
      if (act('rock', 3850, 260)) shots++;
      wait = 40; continue;
    }
    G.step(1, DT);
  }
  const won = G.state();
  check(won.finished === true, 'a scripted drawing bot can finish level 2');
  check(G.run('S.doors.every(d => d.open)') === true, 'the bot opened both doors');
  check(won.deaths === 0 && won.stats.inkSpent < 600, 'the scripted finish earns all three stars');
  check(won.stars === 3, 'the finished run reports three stars');
  check(shots >= 5, `the bot used at least five drawings (used ${shots})`);
}

// ---------- 9. level 1: every ink pit is crossable (task 10 review) ----------
// Task 07 asked to confirm both levels stay finishable with the current ink
// fill. Level 2 has the scripted bot above; here the hero must cross the four
// pits of level 1 with its normal jump and the moving platforms.
{
  const G = level1();
  G.run("S.enemies.forEach(e => { e.gone = true; }); S.enemiesAlive = 0;");
  const ground = G.run('GROUND.map(g => ({ x1: g.x1, x2: g.x2 }))');
  const pits = [];
  for (let i = 1; i < ground.length; i++) pits.push({ x1: ground[i - 1].x2, x2: ground[i].x1 });
  check(pits.length === 4, `level 1 has four ink pits (${pits.length})`);
  for (const pit of pits) {
    G.run(`__stage.teleport(${pit.x1 - 130}); S.command = 'forward';`);
    G.step(5 * 60, DT);
    const st = G.state();
    check(st.hero.x > pit.x2 + 50, `the hero crosses the pit at ${pit.x1} (x ${Math.round(st.hero.x)})`);
    check(st.deaths === 0, `crossing the pit at ${pit.x1} costs no death`);
  }
}

asserter.summary();
