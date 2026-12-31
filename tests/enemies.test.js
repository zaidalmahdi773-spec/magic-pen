'use strict';

// Tests for task 14: enemies built from composable behaviors and the boss frame.
const { loadStage } = require('./helpers/stage-harness.js');
const { makeAsserter } = require('./helpers/assert.js');

const asserter = makeAsserter('enemies');
const check = (condition, message) => asserter.ok(condition, message);
const DT = 1 / 60;

function start(search = '?seed=1') {
  const G = loadStage({ dir: 'stage-v2', search });
  G.run('progressUnlockAll()');
  G.reset(1);
  G.run('S.enemies.forEach((e) => { e.gone = true; }); S.enemies = []; S.enemiesAlive = 0;');
  return G;
}

// ---------- 1. the data files ----------
{
  const G = start();
  const kinds = G.run('ENEMY_KINDS.map((k) => ({ id: k.id, hp: k.hp, speed: k.speed, behaviors: k.behaviors, anim: k.anim, name: k.name }))');
  check(kinds.length >= 6, `there are several data-file enemies (${kinds.length})`);
  let shapeOk = true, behaviorOk = true;
  for (const k of kinds) {
    if (!(k.hp > 0) || !k.speed || !Array.isArray(k.behaviors) || k.behaviors.length === 0 || !k.anim) shapeOk = false;
  }
  const known = G.run('ENEMY_BEHAVIORS');
  for (const k of kinds) {
    for (const b of k.behaviors) {
      const name = b.split(':')[0];
      if (known.indexOf(name) === -1) behaviorOk = false;
    }
  }
  check(shapeOk, 'every enemy file has hp, speed, behaviors and anim');
  check(behaviorOk, 'every behavior name is known to the code');
  check(G.run('ENEMY_KINDS.every((k) => ENEMY_TYPES[k.anim])') === true, 'every anim maps to an existing drawing');
  check(G.run('ENEMY_KIND_BY_ID.warden.boss') === true, 'the warden is marked as a boss');
}

// ---------- 2. the sapper plants a mine ----------
{
  const G = start();
  G.run('S.hero.x = 200; S.hero.y = 462;');
  G.run('spawnKindEnemy("sapper", 420, WORLD.floorY)');
  check(G.run('S.enemies.length') === 1, 'a data-file enemy joins the round');
  check(G.run('S.enemies[0].kind') === 'sapper' && G.run('S.enemies[0].type') === 'crawler', 'the enemy keeps its kind and its drawing');
  G.step(150, DT);
  check(G.run('S.mines.length') >= 1, 'the sapper plants a mine');
  const mine = G.run('({ x: S.mines[0].x, y: S.mines[0].y, fuse: S.mines[0].fuse })');
  G.run('S.enemies = []; S.enemiesAlive = 0; S.hero.hp = HERO.maxHp;');
  for (let i = 0; i < Math.ceil(mine.fuse / (1 / 60)) + 6; i++) {
    G.run(`S.hero.x = ${mine.x}; S.hero.y = 462; S.hero.vx = 0; S.hero.invuln = 0;`);
    G.step(1, DT);
  }
  check(G.run('S.hero.hp') < G.run('HERO.maxHp'), 'the mine hurts the hero');
  check(G.run('S.mines.length') === 0, 'the mine clears after it bursts');
}

// ---------- 3. the wraith drains ink ----------
{
  const G = start();
  G.run('S.hero.x = 400; S.hero.y = 462; S.inks.magic = 60;');
  G.run('spawnKindEnemy("wraith", 420, WORLD.floorY)');
  G.run('S.enemies[0].hp = 9999;');
  let lowest = 60;
  for (let i = 0; i < 60; i++) {
    G.run('S.hero.x = 400; S.hero.vx = 0; S.enemies[0].x = 420;');
    G.step(1, DT);
    lowest = Math.min(lowest, G.run('S.inks.magic'));
  }
  check(lowest < 59, `the wraith drains the ink (${lowest.toFixed(1)})`);
}

// ---------- 4. the moth hides in the dark ----------
{
  const G = start();
  G.run('S.hero.x = 200; S.hero.y = 462;');
  G.run('spawnKindEnemy("glowmoth", 700, 300)');
  G.step(10, DT);
  check(G.run('S.enemies[0].hidden') === true, 'the moth hides in the dark');
  const hp = G.run('S.enemies[0].hp');
  G.run('damageEnemy(S.enemies[0], 20, 1, { ink: "tool" })');
  check(G.run('S.enemies[0].hp') === hp, 'a hidden enemy takes no damage');
  G.run('const m = S.enemies[0]; S.fires.push({ x: m.x, y: m.y, r: 56, life: 5, maxLife: 5, tick: 0 })');
  G.step(4, DT);
  check(G.run('S.enemies[0].hidden') === false, 'a fire lights the moth');
  G.run('damageEnemy(S.enemies[0], 20, 1, { ink: "tool" })');
  check(G.run('S.enemies[0].hp') < hp, 'a lit enemy takes damage');
}

// ---------- 5. the ironback is immune to magic only ----------
{
  const G = start();
  G.run('spawnKindEnemy("ironback", 500, WORLD.floorY)');
  G.run('S.hero.x = 300;');
  const hp = G.run('S.enemies[0].hp');
  G.run('damageEnemy(S.enemies[0], 30, 1, { ink: "magic" })');
  check(G.run('S.enemies[0].hp') === hp, 'magic does nothing to the ironback');
  G.run('damageEnemy(S.enemies[0], 30, 1, { ink: "tool" })');
  check(G.run('S.enemies[0].hp') === hp - 30, 'the tool ink still hurts the ironback');
}

// ---------- 6. the caller summons ----------
{
  const G = start();
  G.run('S.hero.x = 300; S.hero.y = 462;');
  G.run('spawnKindEnemy("caller", 460, WORLD.floorY)');
  G.run('S.enemies[0].hp = 9999;');
  const before = G.run('S.enemies.length');
  for (let i = 0; i < 360; i++) {
    G.run('S.hero.x = 300; S.hero.vx = 0;');
    G.step(1, DT);
  }
  check(G.run('S.enemies.length') > before, 'the caller summons help');
  check(G.run('S.enemies.some((e) => e.kind === "wisp")') === true, 'the summoned enemy is the wisp');
}

// ---------- 7. the boss frame ----------
{
  const G = start();
  G.run('S.hero.x = 300; S.hero.y = 462;');
  G.run('spawnKindEnemy("warden", 520, WORLD.floorY)');
  check(G.run('S.enemies[0].maxHp') === 380, 'the boss uses its file hp');
  // Phase two: drawings are erased.
  G.run('S.bridges.push({ x: 900 }); S.walls.push({ x: 1 }); S.springs.push({ x: 1 });');
  G.run('S.enemies[0].hp = Math.floor(380 * 0.6)');
  G.step(2, DT);
  check(G.run('S.enemies[0].phase') === 1, 'the boss moves to its second phase');
  check(G.run('S.bridges.length') === 0 && G.run('S.walls.length') === 0 && G.run('S.springs.length') === 0,
    'the boss erases the round drawings');
  // Phase three: an ink is locked for a while.
  G.run('S.enemies[0].hp = Math.floor(380 * 0.3)');
  G.step(2, DT);
  check(G.run('S.enemies[0].phase') === 2, 'the boss moves to its third phase');
  check(G.run('S.inkLock && S.inkLock.ink') === 'magic', 'the boss locks the magic ink');
  check(G.run('S.inkLock.t') > 0 && G.run('S.inkLock.t') <= 6, 'the lock has a short timer');

  // Weak points: a hit from above cuts deeper than a hit from the side.
  G.run('spawnKindEnemy("warden", 700, WORLD.floorY)');
  G.run('const w = S.enemies[S.enemies.length - 1]; w.hp = 300; w.phase = 2; w.weakOpen = true;');
  const side = G.run('(() => { const e = S.enemies[S.enemies.length - 1]; const before = e.hp; S.hero.x = e.x - 120; S.hero.y = 462; damageEnemy(e, 100, 1, { ink: "tool" }); return before - e.hp; })()');
  const above = G.run('(() => { const e = S.enemies[S.enemies.length - 1]; const before = e.hp; S.hero.x = e.x; S.hero.y = e.y - 200; damageEnemy(e, 100, 1, { ink: "tool" }); return before - e.hp; })()');
  check(above > side, `the weak point is above (${above} vs ${side})`);
  check(G.run('S.enemies[S.enemies.length - 1].weakOpen') === true, 'the last phase opens the weak point');

  // The lock holds the ink: remove every ink source, then wait.
  G.run('S.enemies = []; S.enemiesAlive = 0; S.pickups = []; S.hero.x = 60; S.hero.y = 462; S.hero.state = "idle";');
  G.run('S.inks.magic = 20;');
  G.step(30, DT);
  check(G.run('S.inkLock') !== null, 'the lock is still on');
  check(G.run('S.inks.magic') === 20, `a locked ink stops filling (${G.run('S.inks.magic')})`);
  G.run('S.inkLock = null;');
  G.step(30, DT);
  check(G.run('S.inks.magic') > 20, 'the ink fills again after the lock');
}

// ---------- 8. the round still closes ----------
{
  const G = start();
  G.run('S.gateOpen = false; S.hero.x = 200;');
  G.run('spawnKindEnemy("wisp", 400, 300)');
  check(G.run('S.enemiesAlive') >= 1, 'a data-file enemy counts as alive');
  G.run('damageEnemy(S.enemies[0], 999, 1, { ink: "tool" })');
  check(G.run('S.enemies[0].state') === 'dead', 'a data-file enemy can die');
  check(G.run('S.enemiesAlive') === 0, 'the alive count drops');
  check(G.run('S.gateOpen') === true, 'the gate opens when the last one falls');
}

asserter.summary();
