'use strict';

// Task 07 tests: demo chapters 5 and 6 (levels 105 and 106).
// Proves the data is valid and data-only, the Plus buff multiplier, ironback
// magic immunity with a Plus Golden Sword clear, the Gear Bridge core-only
// crossing, and the Keeper P1 -> P2 -> P3 -> victory flow with the epilogue.
const fs = require('fs');
const path = require('path');
const { loadStage } = require('./helpers/stage-harness.js');
const { makeAsserter } = require('./helpers/assert.js');

const asserter = makeAsserter('demo-ch56');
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

// ---------- 1. manifest, validation, data-only and chapter shape ----------
{
  const G = stage(105);
  check(G.run('CAMPAIGN.id') === 'demo' && G.run('LEVEL_ERRORS.length') === 0,
    `chapter 105 loads in the demo campaign with no errors (${G.run('JSON.stringify(LEVEL_ERRORS)')})`);
  check(G.run('LEVEL_ID') === 105 && G.run('LEVEL_NAME') === 'مسبك المداد', 'chapter 105 has its id and Arabic title');
  const demo = JSON.parse(G.run('JSON.stringify(manifestCampaignById("demo"))'));
  check(demo.files.includes('levels/demo5.js') && demo.files.includes('levels/demo6.js'), 'the demo campaign lists chapters 5 and 6');
  check(demo.levelIds.includes(105) && demo.levelIds.includes(106), 'the demo campaign lists ids 105 and 106');
  check(G.run('levelById(104, LEVELS) ? levelById(104, LEVELS).next : 105') === 105, 'chapter 104 leads to chapter 105');
  check(G.run('LEVEL.next') === 106, 'chapter 105 leads to chapter 106');

  for (const id of [105, 106]) {
    const S = stage(id);
    const errors = JSON.parse(S.run(`JSON.stringify(validateLevel(LEVEL, {
      enemyTypes: Object.keys(ENEMY_TYPES), gestures: DRAWING_ORDER, inks: INK_ORDER, levelIds: LEVEL_IDS }))`));
    check(errors.length === 0, `chapter ${id} passes validateLevel (${errors.join(' | ')})`);
    const play = JSON.parse(S.run('JSON.stringify(validatePlayable(LEVEL, { starters: ["bridge"] }))'));
    check(play.ok === true && play.errors.length === 0, `chapter ${id} passes the prove-out tool (${(play.errors || []).join(' | ')})`);
  }

  const file5 = fs.readFileSync(path.join(ROOT, 'stage-v2', 'levels', 'demo5.js'), 'utf8');
  const file6 = fs.readFileSync(path.join(ROOT, 'stage-v2', 'levels', 'demo6.js'), 'utf8');
  for (const [name, file] of [['demo5', file5], ['demo6', file6]]) {
    check(/LEVELS\.push\(Object\.freeze\(\{/.test(file), `${name} is one frozen level record`);
    check(!/function\s|=>/.test(file.replace(/\/\/.*$/gm, '')), `${name} has no functions of its own`);
    check(!file.includes('Math.random'), `${name} uses no Math.random`);
  }

  const c5 = JSON.parse(G.run(`JSON.stringify({
    width: WORLD.width, gateMode: LEVEL.gateMode, pages: LEVEL.pages.map((p) => p.gesture),
    elements: LEVEL.elements.map((e) => e.type), doors: LEVEL.doors, movers: LEVEL.movers.length,
    winds: LEVEL.winds.length, plates: LEVEL.plates.length, ropes: LEVEL.ropes.length,
    cp: LEVEL.checkpoints.map((c) => (typeof c === 'number' ? c : c.x)),
    types: S.enemies.map((e) => e.kind || e.type),
  })`));
  check(c5.width === 4860 && c5.gateMode === 'event', `chapter 5 is about 4800px and uses gateMode event (${c5.width})`);
  check(c5.pages.includes('power'), 'chapter 5 introduces the Plus buff in its opening shrine');
  check(G.run('refreshDictionaryIds(); DICTIONARY_NEW_IDS.includes("plus") && DICTIONARY.some((d) => d.id === "plus")'),
    'the demo dictionary exposes the Plus ($P) template');
  check(c5.cp.every((x, i) => i === 0 || x - c5.cp[i - 1] <= 850), `chapter 5 checkpoints are never more than 850px apart (${c5.cp.join(',')})`);
  check(c5.elements.filter((t) => t === 'flammable').length >= 2 && c5.elements.includes('generator') &&
    c5.elements.includes('gear') && c5.elements.includes('lamp'), 'chapter 5 has oil slicks, a relay, a gear and a lamp');
  check(c5.doors.length === 1 && c5.doors[0].drawable === true, 'chapter 5 has one drawable crucible door');
  check(c5.movers === 1 && c5.winds === 4, 'chapter 5 has one gear platform and four updrafts');
  check(c5.plates === 0 && c5.ropes === 0, 'chapter 5 needs no rock plate or rope cut');
  for (const type of ['ironback', 'shieldBearer', 'sapper', 'caller', 'inkmage']) {
    check(c5.types.includes(type), `chapter 5 spawns ${type}`);
  }

  const G6 = stage(106);
  check(G6.run('LEVEL_ID') === 106 && G6.run('LEVEL_NAME') === 'ضريح الممحاة' && G6.run('LEVEL_ERRORS.length') === 0,
    `chapter 106 loads with its title and no errors (${G6.run('JSON.stringify(LEVEL_ERRORS)')})`);
  const c6 = JSON.parse(G6.run(`JSON.stringify({
    width: WORLD.width, gateMode: LEVEL.gateMode, pages: LEVEL.pages.length, next: LEVEL.next,
    doors: LEVEL.doors.length, plates: LEVEL.plates.length, ropes: LEVEL.ropes.length, water: LEVEL.water.length,
    platforms: LEVEL.platforms, cp: LEVEL.checkpoints, goal: GOAL_X,
    kinds: S.enemies.map((e) => e.kind), tags: S.enemies.map((e) => e.tag),
    black: LEVEL.pickupSpawns.filter((p) => p.type === 'black').length,
    elements: LEVEL.elements.map((e) => e.type),
  })`));
  check(c6.width === 2440 && c6.gateMode === 'event' && c6.next === null, 'chapter 6 is the final 2400px chapter with gateMode event');
  check(c6.pages === 0, 'chapter 6 introduces zero new abilities');
  check(c6.kinds.includes('warden') && c6.tags.includes('keeper'), 'chapter 6 spawns the Keeper of the Margin (warden)');
  check(c6.black >= 2 && c6.elements.includes('lamp'), 'the quiet anteroom holds Black Ink vials and wall relays');
  check(c6.platforms.length === 2 && c6.platforms.every((p) => p.x >= 650 && p.x + p.w <= 1700 && p.y >= 150 && p.y <= 462),
    'the two crown-level balconies sit inside the 650..1700 arena');
  check(c6.platforms.every((p) => p.y <= 320), 'the side balconies are elevated crown-level ledges');
  check(c6.doors === 0 && c6.plates === 0 && c6.ropes === 0 && c6.water === 0, 'the finale needs no door, plate, rope or water');
  check(c6.cp.every((x, i) => i === 0 || x - c6.cp[i - 1] <= 850), 'chapter 6 checkpoints are never more than 850px apart');
  check(c6.goal <= c6.width, 'chapter 6 goal sits inside the world');
}

// ---------- 2. chapter 5: Plus buff multiplier ----------
{
  const G = stage(105);
  quiet(G);
  check(G.run('SELF.powerMul === DEMO_TUNING.plusMultiplier && DEMO_TUNING.plusMultiplier === 1.3'),
    'Plus uses the centralized multiplier (x1.3)');
  G.run(`S.hero.x = 480; S.hero.y = WORLD.floorY; S.hero.vx = 0; S.hero.vy = 0; S.hero.onGround = true;
    S.hero.state = 'idle'; S.hero.invuln = 999; S.command = 'stop'; S.hero.facing = 1; S.camX = 0;
    __stage.setInk(100);`);
  const selfBefore = G.run('S.inks.self');
  G.run(`castPower('power', { x: S.hero.x - S.camX, y: S.hero.y - 46 });`);
  G.step(16, DT);
  check(G.run('S.buffs.power') > 25 && G.run('S.buffs.power <= SELF.powerTime && SELF.powerTime === 30'),
    `the Plus buff is active for about 30s (${G.run('S.buffs.power')})`);
  check(G.run('S.inks.self') < selfBefore && G.run('S.inks.self') === selfBefore - 30, 'Plus spends 30 Black Ink');

  // Attack damage with and without the buff on the same dummy.
  const dmg = JSON.parse(G.run(`(() => {
    const e = makeEnemy({ type: 'crawler', x: 545, y: WORLD.floorY, min: 500, max: 600 }, 0, 900);
    e.hp = 42; e.maxHp = 42; e.state = 'idle'; e.cooldown = 99; e.gone = false;
    S.enemies = [e]; S.enemiesAlive = 1; S.kills = 0;
    S.hero.x = 500; S.hero.y = WORLD.floorY; S.hero.face = 1; S.hero.facing = 1; S.hero.attackIndex = 0;
    S.buffs.power = 30;
    applyAttackHits(new Set(), new Set(), new Set());
    const buffed = e.hp;
    e.hp = 42; e.state = 'idle'; e.gone = false; S.buffs.power = 0;
    applyAttackHits(new Set(), new Set(), new Set());
    const plain = e.hp;
    return JSON.stringify({ buffed, plain });
  })()`));
  check(dmg.buffed === 32 && dmg.plain === 34, `a buffed hit deals more than a plain hit (${42 - dmg.buffed} vs ${42 - dmg.plain})`);
}

// ---------- 3. chapter 5: ironback immunity and the Plus Golden Sword clear ----------
{
  const G = stage(105);
  quiet(G);
  G.run(`S.hero.x = 480; S.hero.y = WORLD.floorY; S.hero.vx = 0; S.hero.vy = 0; S.hero.onGround = true;
    S.hero.state = 'idle'; S.hero.invuln = 999; S.command = 'stop'; S.hero.facing = 1; S.camX = 0; S.kills = 0;
    const e = S.enemies.find((x) => x.kind === 'ironback');
    e.gone = false; e.state = 'idle'; e.hp = 150; e.maxHp = 150; e.x = 540; e.y = WORLD.floorY;
    e.min = 540; e.max = 540; e.cooldown = 99; globalThis.__iron = e;`);
  check(G.run('Boolean(__iron)') === true, 'the Ironback spawns in chapter 5');
  G.run("damageEnemy(__iron, 24, 1, { ink: 'magic' });");
  check(G.run('__iron.hp') === 150, 'the ironback ignores Elemental Ink damage');
  G.run("damageEnemy(__iron, 13, 1, { ink: 'tool', weapon: 'sword' });");
  check(G.run('__iron.hp') === 137, `a Golden Sword hit damages the ironback (150 -> ${G.run('__iron.hp')})`);

  // A Plus-buffed Golden Sword hit clears a low ironback and opens the gate.
  G.run(`__iron.hp = 13; __iron.state = 'idle'; __iron.gone = false; __iron.cooldown = 99;
    S.hero.x = 500; S.hero.y = WORLD.floorY; S.hero.facing = 1; S.hero.attackIndex = 0;
    S.weapon = { kind: 'sword', life: 10, charge: null, chargeT: 0 };
    S.buffs.power = 30;
    applyAttackHits(new Set(), new Set(), new Set());`);
  check(G.run('__iron.state') === 'dead' && G.run('__iron.hp') <= 0, 'the Plus Golden Sword clears the ironback');
  G.step(12, DT);
  check(G.run('S.gateOpen') === true && G.run('S.stageEvents.find((it) => it.def.id === "foundry-crucible-down").fired') === 1,
    'the fallen ironback opens the foundry gate by event');
  const data = JSON.parse(G.run(`JSON.stringify({
    oil: LEVEL.elements.filter((e) => e.type === 'flammable').map((e) => e.x),
    door: LEVEL.doors[0].drawable, gear: LEVEL.elements.some((e) => e.type === 'gear'),
  })`));
  check(data.oil.some((x) => Math.abs(x - 4310) < 90) && data.door === true && data.gear === true,
    'the oil slicks, drawable door and gear support the multi-solution room');
}

// ---------- 4. chapter 5: Gear Bridge core-only crossing ----------
{
  const G = stage(105);
  quiet(G);
  G.run(`S.enemies.forEach((e) => { e.gone = true; e.state = 'dead'; }); S.enemiesAlive = 0;
    S.hero.x = 1055; S.hero.y = 410; S.hero.vx = 0; S.hero.vy = 0; S.hero.onGround = false;
    S.hero.state = 'air'; S.hero.facing = 1; S.hero.invuln = 999; S.command = 'forward';
    S.glider = { life: 12 }; S.camX = 700;`);
  G.step(18, DT);
  const mid = G.state();
  check(mid.hero.y < 405, `the first updraft lifts the glider over the gear chasm (y ${mid.hero.y.toFixed(1)})`);
  check(mid.hero.x > 1055 + 20, `the gliding hero advances over the bridge (x ${mid.hero.x.toFixed(1)})`);
  let far = null;
  for (let i = 0; i < 360 && !far; i++) {
    G.step(1, DT);
    const st = G.state();
    if (st.deaths > 0) break;
    if (st.hero.x >= 2060 && st.hero.onGround) far = st;
  }
  const end = far || G.state();
  check(far !== null, `wind + glider crosses the whole Gear Bridge with no legacy tool (deaths ${end.deaths}, x ${end.hero.x.toFixed(1)})`);
  check(end.deaths === 0, 'the core crossing costs no death');

  // Without a glider the updraft does not lift the hero.
  const G2 = stage(105);
  quiet(G2);
  G2.run(`S.enemies.forEach((e) => { e.gone = true; e.state = 'dead'; }); S.enemiesAlive = 0;
    S.hero.x = 1055; S.hero.y = 410; S.hero.vx = 0; S.hero.vy = 0; S.hero.onGround = false;
    S.hero.state = 'air'; S.hero.facing = 1; S.hero.invuln = 999; S.command = 'stop';
    S.glider = null; S.camX = 700;`);
  G2.step(18, DT);
  check(G2.state().hero.y > 414, `without the glider the updraft does not lift the hero (y ${G2.state().hero.y.toFixed(1)})`);
}

// ---------- 5. chapter 6: Keeper P1 -> P2 -> P3 -> victory flow ----------
{
  const G = stage(106);
  G.run(`S.command = 'stop'; S.hero.invuln = 999; S.hero.hp = HERO.maxHp;
    S.hero.x = 780; S.hero.y = WORLD.floorY; S.hero.vx = 0; S.hero.vy = 0; S.hero.onGround = true;
    S.camX = 350; S.bridges.push({ x: 1 }); S.walls.push({ x: 1 });`);
  const boss = G.run('S.enemies.find((e) => e.kind === "warden")');
  check(Boolean(boss) && G.run('S.enemies.find((e) => e.kind === "warden").phase') === 0, 'the Keeper starts in phase 1');
  check(G.run('S.enemies.find((e) => e.kind === "warden").tag') === 'keeper', 'the Keeper carries the keeper group tag');
  const weak = JSON.parse(G.run(`(() => {
    const w = S.enemies.find((e) => e.kind === 'warden');
    w.hp = w.maxHp; S.hero.y = 300;
    damageEnemy(w, 20, 1, { ink: 'tool' });
    const above = w.hp;
    w.hp = w.maxHp; w.state = 'idle'; S.hero.y = WORLD.floorY;
    damageEnemy(w, 20, 1, { ink: 'tool' });
    const ground = w.hp;
    w.hp = w.maxHp; w.state = 'idle';
    return JSON.stringify({ max: w.maxHp, above, ground });
  })()`));
  check(weak.max - weak.above === Math.round(20 * 1.5), `a crown-level hit uses the weak-point bonus (${weak.max - weak.above})`);
  check(weak.max - weak.ground === Math.round(20 * 0.3), `a ground hit is reduced elsewhere (${weak.max - weak.ground})`);

  // Phase 2 at 66%: erases drawings and shows its phase message.
  G.run(`var w = S.enemies.find((e) => e.kind === 'warden');
    w.hp = Math.floor(w.maxHp * 0.6); w.state = 'idle'; S.toast = null;`);
  G.step(12, DT);
  const p2 = JSON.parse(G.run(`JSON.stringify({
    phase: S.enemies.find((e) => e.kind === 'warden').phase,
    bridges: S.bridges.length, walls: S.walls.length,
    toast: S.toast ? S.toast.text : null })`));
  check(p2.phase === 1, `the Keeper enters phase 2 at 66% hp (phase ${p2.phase})`);
  check(p2.bridges === 0 && p2.walls === 0, 'phase 2 erases the drawn structures');
  check(Boolean(p2.toast), 'phase 2 shows an Arabic message');

  // Phase 3 at 33%: crown weak point opens and magic is locked briefly.
  G.run(`var w = S.enemies.find((e) => e.kind === 'warden');
    w.hp = Math.floor(w.maxHp * 0.3); w.state = 'idle'; S.toast = null;`);
  G.step(12, DT);
  const p3 = JSON.parse(G.run(`JSON.stringify({
    phase: S.enemies.find((e) => e.kind === 'warden').phase,
    weakOpen: S.enemies.find((e) => e.kind === 'warden').weakOpen,
    lock: S.inkLock ? S.inkLock.ink : null, lockT: S.inkLock ? S.inkLock.t : 0,
    toast: S.toast ? S.toast.text : null })`));
  check(p3.phase === 2, `the Keeper enters phase 3 below 33% hp (phase ${p3.phase})`);
  check(p3.weakOpen === true, 'the phase 3 crown weak point opens');
  check(p3.lock === 'magic' && p3.lockT > 0, 'phase 3 locks Elemental Ink for a while');
  check(Boolean(p3.toast), 'phase 3 shows an Arabic message');

  // Victory without legacy tools: a finishing hit, the gate event and the epilogue.
  G.run('var w = S.enemies.find((e) => e.kind === "warden"); damageEnemy(w, 9999, 1, { ink: "tool", weapon: "sword" });');
  check(G.run('S.enemies.find((e) => e.kind === "warden").state') === 'dead', 'the Keeper falls to a core-ability hit');
  // Phase 3 summoned two wisps with the same keeper tag: clear them too.
  G.run('S.enemies.forEach((e) => { if (e.state !== "dead" && !e.gone) killEnemy(e, 1); });');
  G.step(12, DT);
  check(G.run('S.gateOpen') === true && G.run('S.stageEvents.find((it) => it.def.id === "sanctum-fallen").fired') === 1,
    'the Keeper falling opens the epilogue gate by event');
  G.run('S.hero.x = 1720; S.hero.y = WORLD.floorY; S.hero.vx = 0; S.hero.vy = 0; S.hero.onGround = true; S.toast = null;');
  G.step(12, DT);
  check(G.run('S.stageEvents.find((it) => it.def.id === "demo-epilogue").fired') === 1 &&
    Boolean(G.run('S.toast && S.toast.text.includes("اكتملت النسخة التجريبية")')),
    `the aurora terrace shows the demo completion beat (${G.run('S.toast ? S.toast.text : null')})`);
  G.run('S.hero.x = GOAL_X + 10; S.hero.y = WORLD.floorY; S.hero.vx = 0; S.hero.onGround = true;');
  G.step(6, DT);
  check(G.state().status === 'won', 'the hero finishes chapter 6 after the Keeper falls');
}

asserter.summary();
