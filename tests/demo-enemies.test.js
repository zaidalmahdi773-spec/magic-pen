'use strict';

// Tests for task 04: the Ink Mage behavior and the 3-phase Keeper of the Margin.
const { loadStage } = require('./helpers/stage-harness.js');
const { makeAsserter } = require('./helpers/assert.js');

const asserter = makeAsserter('demo-enemies');
const check = (condition, message) => asserter.ok(condition, message);
const DT = 1 / 60;
const ARABIC = /[\u0600-\u06FF]/;

function start(search = '?seed=1') {
  const G = loadStage({ dir: 'stage-v2', search });
  G.run('progressUnlockAll()');
  G.reset(1);
  G.run(`S.enemies.forEach((e) => { e.gone = true; });
    S.enemies = []; S.enemiesAlive = 0;
    S.projectiles = []; S.waves = []; S.mines = []; S.winds = [];
    S.walls = []; S.bridges = []; S.springs = [];
    S.inkLock = null; S.toast = null; S.command = 'stop';`);
  return G;
}

// ---------- 1. the data file: Ink Mage, spark, 3-phase Keeper ----------
{
  const G = start();
  const info = G.run(`(() => {
    const m = ENEMY_KIND_BY_ID.inkmage;
    const s = ENEMY_KIND_BY_ID.inkspark;
    const w = ENEMY_KIND_BY_ID.warden;
    return {
      mage: m ? {
        hp: m.hp, anim: m.anim, behaviors: m.behaviors.slice(),
        cycle: m.inkMage.cycle.slice(),
        volleyTelegraph: m.inkMage.volley.telegraph,
        volleyCount: m.inkMage.volley.count,
        channelMul: m.inkMage.channelDamageMul,
        barrierHits: m.inkMage.barrier.hits,
        summonKind: m.inkMage.summon.kind,
        summonCount: m.inkMage.summon.count,
        summonCap: m.inkMage.summon.cap,
      } : null,
      spark: s ? { hp: s.hp, anim: s.anim, behaviors: s.behaviors.slice() } : null,
      warden: {
        boss: w.boss, hp: w.hp, weak: w.weak,
        phases: w.phases.map((p) => ({ at: p.at, text: p.text, do: p.do.slice() })),
        cycles: w.keeper.cycles.map((c) => c.slice()),
        json: JSON.stringify(w),
      },
      known: ENEMY_BEHAVIORS.slice(),
      animsOk: ENEMY_KINDS.every((k) => ENEMY_TYPES[k.anim]),
      lockSec: DEMO_TUNING.bossMagicLockSec,
    };
  })()`);
  check(Boolean(info.mage) && info.mage.hp > 0, 'the Ink Mage is a data-file enemy');
  check(Array.isArray(info.mage.behaviors) && info.mage.behaviors.indexOf('inkMage') !== -1, 'the Ink Mage uses the inkMage behavior');
  check(info.mage.behaviors.every((b) => info.known.indexOf(b.split(':')[0]) !== -1), 'every Ink Mage behavior name is known');
  check(['volley', 'barrier', 'summon'].every((a) => info.mage.cycle.indexOf(a) !== -1), 'the Ink Mage cycles volley, barrier and summon');
  check(info.mage.volleyTelegraph >= 0.3, 'the orb volley has a readable telegraph');
  check(info.mage.volleyCount >= 2, 'the orb volley fires several orbs');
  check(info.mage.channelMul > 1, 'channeling makes the Ink Mage take extra damage');
  check(info.mage.barrierHits >= 2, 'the barrier needs sustained hits or one magic hit');
  check(info.mage.summonKind === 'inkspark' && info.mage.summonCount === 1 && info.mage.summonCap === 1,
    'the Ink Mage summons one capped ink spark');
  check(Boolean(info.spark) && info.spark.hp > 0, 'the ink spark is a data-file enemy');
  check(info.animsOk === true, 'every enemy anim maps to an existing drawing');
  check(info.warden.boss === true && info.warden.hp === 380, 'the Keeper is a 380 hp boss');
  check(info.warden.phases.length === 2, 'the Keeper has three phases (two thresholds)');
  check(info.warden.phases[0].at === 0.66 && info.warden.phases[1].at === 0.33, 'the Keeper phases change at 66% and 33%');
  check(ARABIC.test(info.warden.phases[0].text) && ARABIC.test(info.warden.phases[1].text), 'both phase texts are Arabic');
  check(info.warden.phases[0].do.indexOf('eraseDrawings') !== -1
    && info.warden.phases[0].do.indexOf('inkLock:magic') !== -1
    && info.warden.phases[0].do.indexOf('summon') !== -1, 'phase 2 erases drawings, locks magic ink and summons');
  check(info.warden.phases[1].do.indexOf('crown') !== -1, 'phase 3 opens the crown weak point');
  check(info.warden.phases[0].do[info.warden.phases[0].do.length - 1] === 'message'
    && info.warden.phases[1].do[info.warden.phases[1].do.length - 1] === 'message', 'the phase message lands last');
  check(info.warden.cycles.length === 3, 'each Keeper phase has its own attack cycle');
  const p1Cycle = info.warden.cycles[0];
  const p3Cycle = info.warden.cycles[2];
  check(['slam', 'stoneBarrage', 'sweep'].every((a) => p1Cycle.indexOf(a) !== -1), 'P1 cycles slam, stone barrage and sweep');
  check(['twinWave', 'orbVolley'].every((a) => p3Cycle.indexOf(a) !== -1), 'P3 cycles twin waves and orb volleys');
  check(info.warden.weak.above > 1 && info.warden.weak.elsewhere < 1, 'the crown weak point multiplies above and reduces elsewhere');
  check(!/(rock|slash|spring|hook)/i.test(info.warden.json), 'the Keeper never requires rock, slash, spring or hook');
  check(info.lockSec > 0 && info.lockSec === 6, `the magic lock uses DEMO_TUNING.bossMagicLockSec (${info.lockSec})`);
}

// ---------- 2. Ink Mage levitates, telegraphs and fires a volley ----------
{
  const G = start();
  G.run('S.hero.x = 300; S.hero.y = WORLD.floorY; S.hero.vx = 0; S.hero.invuln = 999; spawnKindEnemy("inkmage", 520, WORLD.floorY);');
  G.step(8, DT);
  const hover = G.run(`(() => { const m = S.enemies[0]; return { y: m.y, baseY: m.baseY, floorY: WORLD.floorY }; })()`);
  check(hover.baseY === hover.floorY, 'the Ink Mage base height starts on the floor');
  const lift = hover.baseY - hover.y;
  check(lift >= 15 && lift <= 25, `the Ink Mage hovers above the ground (lift ${lift.toFixed(1)})`);

  let telegraphSeen = false, telegraphTick = -1, firstOrbTick = -1, orbBeforeTelegraph = false, channeling = false;
  for (let i = 0; i < 400; i++) {
    G.step(1, DT);
    const s = G.run(`(() => { const m = S.enemies[0]; return {
      state: m.state, action: m.inkAction, channeling: m.channeling,
      orbs: S.projectiles.filter((q) => q.source === 'inkmage').length,
    }; })()`);
    if (!telegraphSeen) {
      if (s.orbs > 0) orbBeforeTelegraph = true;
      if (s.state === 'windup' && s.action === 'volley') {
        telegraphSeen = true;
        telegraphTick = i;
        channeling = s.channeling === true;
        check(s.orbs === 0, 'no orb leaves before the volley telegraph finishes');
      }
    } else if (s.orbs > 0) {
      firstOrbTick = i;
      break;
    }
  }
  check(telegraphSeen && !orbBeforeTelegraph && channeling, 'the Ink Mage visibly channels before the volley');
  check(firstOrbTick >= 0, 'the telegraphed volley releases an orb');
  check(firstOrbTick - telegraphTick >= 18, `the telegraph lasts long enough to read (${firstOrbTick - telegraphTick} ticks)`);

  let maxOrbs = 0;
  const orbIds = new Set();
  for (let i = 0; i < 120; i++) {
    G.step(1, DT);
    const snap = G.run('S.projectiles.filter((q) => q.source === "inkmage").map((q) => q.id)');
    for (const id of snap) orbIds.add(id);
    maxOrbs = Math.max(maxOrbs, snap.length);
  }
  check(maxOrbs === 3, `the volley fires three orbs (max alive ${maxOrbs})`);
  check(orbIds.size === 3, `three distinct volley orbs were created (${orbIds.size})`);
}

// ---------- 3. a volley orb hurts the hero ----------
{
  const G = start();
  G.run('S.hero.x = 300; S.hero.y = WORLD.floorY; S.hero.vx = 0; S.hero.invuln = 999; spawnKindEnemy("inkmage", 520, WORLD.floorY);');
  let orb = null;
  for (let i = 0; i < 300 && !orb; i++) {
    G.step(1, DT);
    orb = G.run(`(() => { const p = S.projectiles.find((q) => q.source === 'inkmage');
      return p ? { id: p.id, x: p.x, y: p.y, damage: p.damage } : null; })()`);
  }
  check(Boolean(orb), 'the Ink Mage fires an orb to test its damage');
  if (orb) {
    G.run(`(() => { S.hero.invuln = 0; S.hero.hp = HERO.maxHp; S.hero.x = ${orb.x}; S.hero.y = ${orb.y + 44}; S.hero.vx = 0; S.hero.vy = 0; })()`);
    G.step(1, DT);
    const hp = G.run('S.hero.hp');
    check(hp === G.run('HERO.maxHp') - orb.damage, `the volley orb hurts the hero for its damage (${hp})`);
  }
}

// ---------- 4. an ink wall stops the volley ----------
{
  const G = start();
  G.run('S.hero.x = 300; S.hero.y = WORLD.floorY; S.hero.invuln = 999; spawnKindEnemy("inkmage", 520, WORLD.floorY);');
  let orb = null;
  for (let i = 0; i < 300 && !orb; i++) {
    G.step(1, DT);
    orb = G.run(`(() => { const p = S.projectiles.find((q) => q.source === 'inkmage');
      return p ? { id: p.id, x: p.x, y: p.y, vx: p.vx } : null; })()`);
  }
  check(Boolean(orb), 'the Ink Mage fires an orb into the wall test');
  if (orb) {
    G.run(`(() => {
      const p = S.projectiles.find((q) => q.id === ${orb.id});
      const wx = p.x + Math.sign(p.vx) * 42;
      S.walls.push({
        id: S.nextId++, x: wx, y: p.y, y1: 40, y2: 450, h: 410, w: 14,
        pts: [{ x: wx, y: 40 }, { x: wx, y: 450 }], hits: 9, life: 5, maxLife: 5, age: 0,
      });
    })()`);
    G.step(20, DT);
    check(G.run('S.walls.length === 1 && S.walls[0].hits < 9'), 'the ink wall absorbs the orb');
    check(G.run(`S.projectiles.every((p) => p.id !== ${orb.id})`) === true, 'the blocked orb is destroyed');
  }
}

// ---------- 5. wind pushes the volley orb ----------
{
  const G = start();
  G.run('S.hero.x = 300; S.hero.y = WORLD.floorY; S.hero.invuln = 999; spawnKindEnemy("inkmage", 520, WORLD.floorY);');
  let orb = null;
  for (let i = 0; i < 300 && !orb; i++) {
    G.step(1, DT);
    orb = G.run(`(() => { const p = S.projectiles.find((q) => q.source === 'inkmage');
      return p ? { id: p.id, x: p.x, y: p.y, vx: p.vx, vy: p.vy } : null; })()`);
  }
  check(Boolean(orb), 'the Ink Mage fires an orb into the wind test');
  if (orb) {
    G.run(`S.winds.push({ x: ${orb.x}, y: ${orb.y}, r: 140, life: 1.2 });`);
    G.step(1, DT);
    const after = G.run(`(() => { const p = S.projectiles.find((q) => q.id === ${orb.id});
      return p ? { vx: p.vx, vy: p.vy } : null; })()`);
    check(Boolean(after), 'the wind leaves the orb in flight');
    check(Boolean(after) && after.vy < orb.vy - 2, `the wind pushes the orb upward (${orb.vy.toFixed(1)} -> ${after ? after.vy.toFixed(1) : 'gone'})`);
    check(Boolean(after) && Math.abs(after.vx - orb.vx) < 0.001, 'the wind does not push the orb sideways');
  }
}

// ---------- 6. the fragile barrier: one magic hit or sustained tool hits ----------
{
  const G = start();
  G.run('S.hero.x = 300; S.hero.y = WORLD.floorY; S.hero.invuln = 999; spawnKindEnemy("inkmage", 520, WORLD.floorY);');
  let active = false;
  for (let i = 0; i < 700; i++) {
    G.step(1, DT);
    if (G.run('S.enemies[0].barrierHits > 0')) { active = true; break; }
  }
  check(active, 'the Ink Mage raises its volatile barrier in its cycle');
  if (active) {
    check(G.run('S.enemies[0].barrierT') > 0, 'the barrier has a short lifetime');
    const magic = G.run(`(() => {
      const m = S.enemies[0]; const before = m.hp; const hits = m.barrierHits;
      damageEnemy(m, 20, 1, { ink: 'magic' });
      return { before, after: m.hp, hits, left: m.barrierHits };
    })()`);
    check(magic.hits >= 2, 'the barrier starts with several hits');
    check(magic.after === magic.before, 'breaking the barrier with magic costs no hp');
    check(magic.left === 0, 'a magic hit shatters the barrier in one blow');
  }
  const sustain = G.run(`(() => {
    const m = S.enemies[0];
    m.state = 'idle'; m.stateTime = 0; m.hp = 68; m.barrierHits = 3; m.barrierT = 8;
    damageEnemy(m, 20, 1, { ink: 'tool' });
    const a = { hp: m.hp, hits: m.barrierHits };
    damageEnemy(m, 20, 1, { ink: 'tool' });
    const b = { hp: m.hp, hits: m.barrierHits };
    damageEnemy(m, 20, 1, { ink: 'tool' });
    const c = { hp: m.hp, hits: m.barrierHits };
    damageEnemy(m, 20, 1, { ink: 'tool' });
    const d = { hp: m.hp, hits: m.barrierHits };
    m.state = 'idle'; m.stateTime = 0; m.hp = 68; m.barrierHits = 2; m.barrierT = 0.05;
    return { a, b, c, d };
  })()`);
  check(sustain.a.hp === 68 && sustain.a.hits === 2, 'one tool hit cracks the barrier');
  check(sustain.b.hp === 68 && sustain.b.hits === 1, 'a second tool hit cracks it again');
  check(sustain.c.hp === 68 && sustain.c.hits === 0, 'a third tool hit breaks the barrier');
  check(sustain.d.hp === 48, 'the next tool hit after the barrier breaks hurts the mage');
  G.step(6, DT);
  check(G.run('S.enemies[0].barrierHits') === 0, 'the barrier fades when its lifetime runs out');
}

// ---------- 7. channeling makes the Ink Mage fragile and interruptible ----------
{
  const G = start();
  G.run('S.hero.x = 300; S.hero.y = WORLD.floorY; spawnKindEnemy("inkmage", 520, WORLD.floorY);');
  const res = G.run(`(() => {
    const m = S.enemies[0];
    const mul = ENEMY_KIND_BY_ID.inkmage.inkMage.channelDamageMul;
    m.hp = 68; m.barrierHits = 0; m.barrierT = 0;
    m.state = 'windup'; m.stateTime = 0.05; m.inkAction = 'volley'; m.inkVolleyLeft = 0;
    damageEnemy(m, 20, 1, { ink: 'tool' });
    const tool = { hp: m.hp, state: m.state };
    m.hp = 68; m.vx = 0; m.vy = 0;
    m.state = 'windup'; m.stateTime = 0.05; m.inkAction = 'barrier';
    damageEnemy(m, 10, 1, { ink: 'magic' });
    const magic = { hp: m.hp, state: m.state, action: m.inkAction };
    return { mul, tool, magic };
  })()`);
  check(res.mul > 1, 'the channeling damage multiplier is configured');
  check(res.tool.hp === 38, `channeling takes extra tool damage (${res.tool.hp} from 68)`);
  check(res.magic.hp === 53, `channeling takes extra magic damage (${res.magic.hp} from 68)`);
  check(res.magic.state === 'recover' && res.magic.action === null, 'a magic hit cuts the channel short');
}

// ---------- 8. the spark summon is capped at one ----------
{
  const G = start();
  G.run('S.hero.x = 300; S.hero.y = WORLD.floorY; S.hero.vx = 0; S.hero.invuln = 999; spawnKindEnemy("inkmage", 520, WORLD.floorY);');
  let sparkSeen = false, maxSparks = 0;
  for (let i = 0; i < 1500; i++) {
    G.step(1, DT);
    const n = G.run('S.enemies.filter((e) => e.kind === "inkspark" && e.state !== "dead" && !e.gone).length');
    if (n > 0) sparkSeen = true;
    maxSparks = Math.max(maxSparks, n);
  }
  check(sparkSeen, 'the Ink Mage summons an ink spark');
  check(maxSparks === 1, `the spark summon stays capped at one (max ${maxSparks})`);

  const cap = G.run(`(() => {
    S.enemies.forEach((e) => { e.gone = true; });
    S.enemies = []; S.enemiesAlive = 0; S.projectiles = []; S.shadowT = 0; S.stealthOn = false;
    const kind = ENEMY_KIND_BY_ID.inkmage;
    const p = S.hero; p.x = 300; p.y = WORLD.floorY; p.vx = 0;
    const m = spawnKindEnemy('inkmage', 520, WORLD.floorY);
    m.inkStep = 2; m.inkCooldown = 0; m.state = 'idle'; m.stateTime = 0; m.inkAction = null;
    for (let i = 0; i < 20 && m.state !== 'windup'; i++) kindInkMage(m, kind, 1 / 60, p);
    const chosen = m.inkAction;
    for (let i = 0; i < 120 && m.state === 'windup'; i++) {
      m.stateTime += 1 / 60;
      kindInkMage(m, kind, 1 / 60, p);
    }
    const afterSummon = kindAliveCount('inkspark');
    m.inkStep = 2; m.inkCooldown = 0; m.state = 'idle'; m.stateTime = 0; m.inkAction = null; m.inkVolleyLeft = 0;
    for (let i = 0; i < 20 && m.state !== 'windup'; i++) kindInkMage(m, kind, 1 / 60, p);
    const nextChosen = m.inkAction;
    for (let i = 0; i < 200 && m.state === 'windup'; i++) {
      m.stateTime += 1 / 60;
      kindInkMage(m, kind, 1 / 60, p);
    }
    const afterSecond = kindAliveCount('inkspark');
    return { chosen, afterSummon, nextChosen, afterSecond };
  })()`);
  check(cap.chosen === 'summon', 'the summon step fires the summon action');
  check(cap.afterSummon === 1, 'the summon creates exactly one spark');
  check(cap.nextChosen === 'volley', `the summon step is skipped while a spark is alive (picked ${cap.nextChosen})`);
  check(cap.afterSecond === 1, 'the spark cap blocks a second summon');
}

// ---------- 9. the Ink Mage respects a hidden hero ----------
{
  const G = start();
  G.run(`S.hero.x = 300; S.hero.y = WORLD.floorY; S.hero.hp = HERO.maxHp; S.hero.invuln = 0;
    S.stealthOn = true; S.heroSpotted = false; S.shadowT = 5;
    spawnKindEnemy("inkmage", 520, WORLD.floorY);`);
  const hp0 = G.run('S.hero.hp');
  let attacked = false, hiddenOk = true;
  for (let i = 0; i < 120; i++) {
    G.step(1, DT);
    const s = G.run(`(() => {
      const m = S.enemies[0];
      return {
        state: m.state, aggro: m.aggro, hidden: heroHidden(), hp: S.hero.hp,
        proj: S.projectiles.length,
        sparks: S.enemies.filter((e) => e.kind === 'inkspark' && e.state !== 'dead').length,
      };
    })()`);
    if (!s.hidden) hiddenOk = false;
    if (s.state === 'windup' || s.aggro || s.proj > 0 || s.sparks > 0 || s.hp < hp0) attacked = true;
  }
  check(hiddenOk, 'the shadow keeps the hero hidden for the whole window');
  check(!attacked, 'the Ink Mage neither aims nor fires while the hero is hidden');
}

// ---------- 10. ironback magic immunity ----------
{
  const G = start();
  G.run('S.hero.x = 300; S.hero.y = WORLD.floorY; spawnKindEnemy("ironback", 500, WORLD.floorY);');
  const hp = G.run('S.enemies[0].hp');
  G.run('damageEnemy(S.enemies[0], 30, 1, { ink: "magic" });');
  check(G.run('S.enemies[0].hp') === hp, 'magic does nothing to the ironback');
  G.run('damageEnemy(S.enemies[0], 30, 1, { ink: "tool" });');
  check(G.run('S.enemies[0].hp') === hp - 30, 'the tool ink still hurts the ironback');
}

// ---------- 11. glowmoth darkness invulnerability ----------
{
  const G = start();
  G.run('S.hero.x = 200; S.hero.y = WORLD.floorY; spawnKindEnemy("glowmoth", 700, 300);');
  G.step(10, DT);
  check(G.run('S.enemies[0].hidden') === true, 'the glowmoth hides in darkness');
  const hp = G.run('S.enemies[0].hp');
  G.run('damageEnemy(S.enemies[0], 20, 1, { ink: "tool" });');
  check(G.run('S.enemies[0].hp') === hp, 'a hidden glowmoth is invulnerable');
  G.run('(() => { const m = S.enemies[0]; S.fires.push({ x: m.x, y: m.y, r: 56, life: 5, maxLife: 5, tick: 0 }); })()');
  G.step(4, DT);
  check(G.run('S.enemies[0].hidden') === false, 'fire reveals the glowmoth');
  G.run('damageEnemy(S.enemies[0], 20, 1, { ink: "tool" });');
  check(G.run('S.enemies[0].hp') < hp, 'the lit glowmoth takes damage');
}

// ---------- 12. Keeper: phase 1 heavy slam, stone barrage and sweep ----------
{
  const G = start();
  G.run('S.hero.x = 100; S.hero.y = WORLD.floorY; S.hero.vx = 0; S.hero.invuln = 999; spawnKindEnemy("warden", 700, WORLD.floorY);');
  check(G.run('S.enemies[0].maxHp') === 380, 'the Keeper uses its file hp');
  let sawSlamWindup = false, telegraphBeforeWave = true, sawStone = false, sawSweepWindup = false;
  let sawBossWave = false, wispInP1 = false, stayedP1 = true;
  const waveDamages = new Set();
  for (let i = 0; i < 330; i++) {
    G.step(1, DT);
    const s = G.run(`(() => {
      const w = S.enemies[0];
      return {
        state: w.state, action: w.keeperAction, phase: w.phase,
        waves: S.waves.filter((q) => !q.dead).map((q) => ({ dmg: q.damage, boss: Boolean(q.boss) })),
        stones: S.projectiles.filter((p) => p.source === 'stoneBarrage' && !p.dead).length,
        wisps: S.enemies.filter((e) => e.kind === 'wisp' && e.state !== 'dead' && !e.gone).length,
      };
    })()`);
    if (s.phase !== 0) stayedP1 = false;
    if (s.wisps > 0) wispInP1 = true;
    if (s.stones > 0) sawStone = true;
    if (s.action === 'slam' && s.state === 'windup') {
      sawSlamWindup = true;
      if (s.waves.some((w) => w.boss)) telegraphBeforeWave = false;
    }
    if (s.action === 'sweep' && s.state === 'windup') sawSweepWindup = true;
    for (const w of s.waves) {
      if (w.boss) { sawBossWave = true; waveDamages.add(w.dmg); }
    }
  }
  check(stayedP1, 'the Keeper stays in phase 1 while its hp holds');
  check(sawSlamWindup && sawBossWave && telegraphBeforeWave, 'the Keeper telegraphs its heavy slam before the shockwave');
  check(sawStone, 'phase 1 fires a stone barrage');
  check(sawSweepWindup, 'phase 1 cycles a sweeping attack');
  check(waveDamages.has(14) && waveDamages.has(15), 'both slam and sweep shockwaves appear');
  check(!wispInP1, 'phase 1 does not summon wisps yet');
}

// ---------- 13. Keeper phase 2: erase, magic lock, wisps, Arabic text ----------
{
  const G = start();
  G.run('S.hero.x = 100; S.hero.y = WORLD.floorY; S.hero.vx = 0; S.hero.invuln = 999; spawnKindEnemy("warden", 700, WORLD.floorY);');
  // Let the level intro event fire once before testing the phase message.
  G.step(4, DT);
  G.run('S.toast = null; S.waves = []; S.projectiles = []; S.inkLock = null;');
  G.run('S.bridges.push({ x: 900 }); S.walls.push({ x: 1 }); S.springs.push({ x: 1 });');
  G.run('S.enemies[0].hp = Math.floor(380 * 0.6);');
  G.step(2, DT);
  const p2 = G.run(`(() => {
    const w = S.enemies[0];
    return {
      phase: w.phase, state: w.state, action: w.keeperAction,
      bridges: S.bridges.length, walls: S.walls.length, springs: S.springs.length,
      lock: S.inkLock ? { ink: S.inkLock.ink, t: S.inkLock.t } : null,
      lockSec: DEMO_TUNING.bossMagicLockSec,
      toast: S.toast && S.toast.text,
      text: ENEMY_KIND_BY_ID.warden.phases[0].text,
      wisps: S.enemies.filter((e) => e.kind === 'wisp' && e.state !== 'dead' && !e.gone).length,
    };
  })()`);
  check(p2.phase === 1, 'at 60% hp the Keeper enters phase 2');
  check(p2.state !== 'windup' && p2.state !== 'attack' && p2.action === null, 'a phase change cancels the old telegraph');
  check(p2.bridges === 0 && p2.walls === 0 && p2.springs === 0, 'phase 2 erases every drawing');
  check(Boolean(p2.lock) && p2.lock.ink === 'magic', 'phase 2 locks the magic ink');
  check(Boolean(p2.lock) && p2.lock.t > 0 && p2.lock.t <= p2.lockSec, `the magic lock is bounded by DEMO_TUNING (${p2.lock && p2.lock.t})`);
  check(ARABIC.test(p2.text) && p2.toast === p2.text, 'phase 2 shows its Arabic text');
  check(p2.wisps === 2, `phase 2 summons two wisps (${p2.wisps})`);

  let maxWisps = p2.wisps;
  for (let i = 0; i < 360; i++) {
    G.step(1, DT);
    const n = G.run('S.enemies.filter((e) => e.kind === "wisp" && e.state !== "dead" && !e.gone).length');
    maxWisps = Math.max(maxWisps, n);
  }
  check(maxWisps === 2, `the Keeper never exceeds two wisps (max ${maxWisps})`);
}

// ---------- 14. Keeper phase 3: crown weak point, twin waves, orb volleys ----------
{
  const G = start();
  G.run('S.hero.x = 100; S.hero.y = WORLD.floorY; S.hero.vx = 0; S.hero.invuln = 999; spawnKindEnemy("warden", 700, WORLD.floorY);');
  G.step(4, DT);
  // Jump straight to phase 2 first so the phase 3 threshold uses the real chain.
  G.run('S.toast = null; S.waves = []; S.projectiles = []; S.inkLock = null; S.enemies[0].hp = Math.floor(380 * 0.6);');
  G.step(2, DT);
  G.run('S.toast = null; S.waves = []; S.projectiles = []; S.enemies[0].hp = Math.floor(380 * 0.3);');
  G.step(2, DT);
  const p3 = G.run(`(() => {
    const w = S.enemies[0];
    return {
      phase: w.phase, weakOpen: w.weakOpen, crownOpen: w.crownOpen,
      lock: S.inkLock ? { ink: S.inkLock.ink, t: S.inkLock.t } : null,
      toast: S.toast && S.toast.text,
      text: ENEMY_KIND_BY_ID.warden.phases[1].text,
    };
  })()`);
  check(p3.phase === 2, 'at 30% hp the Keeper enters phase 3');
  check(p3.weakOpen === true && p3.crownOpen === true, 'phase 3 opens the crown as an elevated weak point');
  check(Boolean(p3.lock) && p3.lock.ink === 'magic' && p3.lock.t > 0 && p3.lock.t <= 6, 'phase 3 locks magic ink too');
  check(ARABIC.test(p3.text) && p3.toast === p3.text, 'phase 3 shows its Arabic text');

  G.run('S.waves = []; S.projectiles = [];');
  let sawTwinAction = false, sawOrbAction = false, maxWaves = 0, maxOrbs = 0, stayedP3 = true;
  for (let i = 0; i < 330; i++) {
    G.step(1, DT);
    const s = G.run(`(() => {
      const w = S.enemies[0];
      return {
        phase: w.phase, action: w.keeperAction,
        waves: S.waves.filter((q) => !q.dead).length,
        orbs: S.projectiles.filter((p) => p.source === 'orbVolley' && !p.dead).length,
      };
    })()`);
    if (s.phase !== 2) stayedP3 = false;
    if (s.action === 'twinWave') sawTwinAction = true;
    if (s.action === 'orbVolley') sawOrbAction = true;
    maxWaves = Math.max(maxWaves, s.waves);
    maxOrbs = Math.max(maxOrbs, s.orbs);
  }
  check(stayedP3, 'the Keeper stays in phase 3 while its hp holds');
  check(sawTwinAction && maxWaves >= 2, `phase 3 fires twin shockwaves (max ${maxWaves})`);
  check(sawOrbAction && maxOrbs >= 4, `phase 3 fires a four-orb volley (max ${maxOrbs})`);
}

// ---------- 15. the elevated crown is the weak point ----------
{
  const G = start();
  G.run('S.hero.x = 700; S.hero.y = WORLD.floorY; spawnKindEnemy("warden", 700, WORLD.floorY);');
  const drops = G.run(`(() => {
    const w = S.enemies[0]; const kind = ENEMY_KIND_BY_ID.warden;
    w.hp = 300; w.phase = 2; w.weakOpen = true;
    S.hero.x = w.x - 120; S.hero.y = WORLD.floorY;
    const before = w.hp;
    damageEnemy(w, 100, 1, { ink: 'tool' });
    const side = before - w.hp;
    S.hero.x = w.x; S.hero.y = w.y - 200;
    const before2 = w.hp;
    damageEnemy(w, 100, 1, { ink: 'tool' });
    const above = before2 - w.hp;
    return { side, above, aboveMul: kind.weak.above, elseMul: kind.weak.elsewhere, weakOpen: w.weakOpen };
  })()`);
  check(drops.side === Math.round(100 * drops.elseMul), `a side hit uses the reduced multiplier (${drops.side})`);
  check(drops.above === Math.round(100 * drops.aboveMul), `an elevated hit uses the crown multiplier (${drops.above})`);
  check(drops.above > drops.side, 'the crown weak point hurts more from above');
  check(drops.weakOpen === true, 'the last phase keeps the weak point open');
}

// ---------- 16. the Keeper falls to basic tool strikes only ----------
{
  const G = start();
  G.run('S.hero.x = 700; S.hero.y = 262; S.hero.invuln = 999; spawnKindEnemy("warden", 700, WORLD.floorY);');
  const res = G.run(`(() => {
    const w = S.enemies[0];
    S.hero.x = w.x; S.hero.y = w.y - 200;
    let hits = 0;
    while (w.state !== 'dead' && hits < 20) {
      damageEnemy(w, 40, 1, { ink: 'tool' });
      hits++;
    }
    return { hits, state: w.state, alive: S.enemiesAlive, gateOpen: S.gateOpen };
  })()`);
  check(res.state === 'dead', 'the Keeper can be defeated with basic tool ink alone');
  check(res.hits <= 16, `the Keeper falls within sixteen basic strikes (${res.hits})`);
  check(res.alive === 0 && res.gateOpen === true, 'defeating the Keeper clears the round and opens the gate');
}

asserter.summary();
