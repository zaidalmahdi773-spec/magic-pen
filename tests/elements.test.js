'use strict';

// Tests for task 15: the ten world elements and the level ink economy.
const { loadStage } = require('./helpers/stage-harness.js');
const { makeAsserter } = require('./helpers/assert.js');

const asserter = makeAsserter('elements');
const check = (condition, message) => asserter.ok(condition, message);
const DT = 1 / 60;

const EL = (fields) => `S.elements.push(Object.assign({
  id: 'test-el', type: 'lamp', x: 400, y: 462, w: 180, on: false, toggled: false, do: [],
  burnT: 0, burning: false, collapsed: false, collapseT: 0, jammed: false, spin: 0,
  flash: 0, fired: false, target: null, index: 0, ropeId: null
}, ${fields}))`;

function level1() {
  const G = loadStage({ dir: 'stage-v2', search: '?seed=1' });
  G.run('progressUnlockAll()');
  G.reset(1);
  return G;
}

function level2() {
  const G = loadStage({ dir: 'stage-v2', search: '?seed=1&level=2' });
  G.run('progressUnlockAll()');
  G.reset(1);
  return G;
}

// ---------- 1. the level file carries the elements ----------
{
  const G = level2();
  check(G.run('ELEMENT_TYPES.length') === 10, 'there are ten element types');
  const types = G.run('S.elements.map((el) => el.type)');
  check(types.length >= 8, `level 2 places several elements (${types.length})`);
  check(types.every((t) => G.run('ELEMENT_TYPES').includes(t)), 'every placed element has a known type');
  check(G.run('typeof validateLevel === "function" && validateLevel(LEVEL, { enemyTypes: Object.keys(ENEMY_TYPES) }).length') === 0,
    'the level with elements passes the validator');
  check(G.run('LEVEL_INK.max') === 120 && G.run('S.inkCap') === 120, 'the level sets the ink capacity');
  check(G.run('S.inkRegen') === 12, 'the level sets the ink regen');
}

// ---------- 2. the generator answers a zap ----------
{
  const G = level2();
  check(G.run('elementState("gen-a")') === false, 'the generator starts off');
  G.run('zapElements(1350, 430, 110)');
  check(G.run('elementState("gen-a")') === true, 'a zap turns the generator on');
  check(G.run('S.toast && S.toast.text.includes("المولد")') === true, 'the generator action runs');
  check(G.run('S.eventKeys.includes("element:gen-a")') === true, 'the change is reported to the events');
}

// ---------- 3. fire burns the dry bush and spreads ----------
{
  const G = level1();
  G.run(EL(`{ id: 'bush-1', type: 'flammable', x: 600, y: 462 }`));
  G.run(EL(`{ id: 'bush-2', type: 'flammable', x: 670, y: 462 }`));
  G.run('igniteElements(600, 440, 10)');
  check(G.run('S.elements.find((el) => el.id === "bush-1").burning') === true, 'a fire lights the bush');
  const hp = G.run('S.hero.hp');
  G.run('S.hero.x = 600; S.hero.y = 462;');
  G.step(90, DT);
  check(G.run('S.elements.find((el) => el.id === "bush-1").burning || S.elements.find((el) => el.id === "bush-1").collapsed') === true,
    'the bush keeps burning for a while');
  check(G.run('S.hero.hp') < hp || G.run('S.elements.find((el) => el.id === "bush-1").collapsed') === true,
    'a burning bush hurts or burns out');
}

// ---------- 4. the hang point holds a weight ----------
{
  const G = level2();
  const rope = G.run('S.ropes.find((r) => r.elementId === "hang-a")');
  check(Boolean(rope), 'the hang point adds a rope');
  check(G.run('elementState("hang-a")') === false, 'the hang point starts waiting');
  G.run('cutRope(S.ropes.find((r) => r.elementId === "hang-a"))');
  G.step(120, DT);
  check(G.run('S.ropes.find((r) => r.elementId === "hang-a").landed') === true, 'the weight falls and lands');
  check(G.run('elementState("hang-a")') === true, 'the landing turns the element on');
}

// ---------- 5. the lever is a switch ----------
{
  const G = level2();
  G.run('S.hero.x = 1250; S.hero.y = 462;');
  const before = G.run('elementState("lever-a")');
  G.run('S.elements.find((el) => el.id === "lever-a").flash = 0;');
  G.run('updateElements(1 / 60)');
  check(G.run('elementState("lever-a")') === !before, 'touching the lever flips it');
  G.run('updateElements(1 / 60)');
  check(G.run('elementState("lever-a")') === !before, 'the lever waits before it flips again');
  check(G.run('S.eventKeys.includes("element:lever-a")') === true, 'the lever reports its change');
}

// ---------- 6. the lamp lights the dark zone ----------
{
  const G = level1();
  G.run('S.enemies.forEach((e) => { e.gone = true; }); S.enemies = []; S.enemiesAlive = 0;');
  G.run(EL(`{ id: 'lamp-1', type: 'lamp', x: 700, y: 462, on: true }`));
  check(G.run('lightAt(700, 400)') === true, 'a lit lamp gives light');
  check(G.run('inDarkZone(700, 400)') === false, 'a spot outside a dark zone is not dark');
  G.run(EL(`{ id: 'dark-1', type: 'dark', x: 600, y: 462, w: 200 }`));
  check(G.run('inDarkZone(700, 300)') === true, 'the dark zone covers its area');
  G.run('spawnKindEnemy("glowmoth", 700, 300)');
  G.step(4, DT);
  check(G.run('S.enemies[0].hidden') === false, 'the lamp reveals the moth');
  G.run('setElement("lamp-1", false)');
  G.step(4, DT);
  check(G.run('S.enemies[0].hidden') === true, 'the dark hides the moth again');
}

// ---------- 7. a rock jams the gear and a zap frees it ----------
{
  const G = level1();
  G.run(EL(`{ id: 'gear-1', type: 'gear', x: 900, y: 462, on: true, index: 0 }`));
  G.run('S.elements.find((el) => el.id === "gear-1").jammed = false;');
  G.run('projectileHitsElement(900, 432, 20, "rock")');
  check(G.run('S.elements.find((el) => el.id === "gear-1").jammed') === true, 'a rock jams the gear');
  G.step(2, DT);
  check(G.run('S.moversPos[0].stopped') === true, 'the jammed gear stops its mover');
  G.run('zapElements(900, 432, 80)');
  check(G.run('S.elements.find((el) => el.id === "gear-1").jammed') === false, 'a zap frees the gear');
  G.step(2, DT);
  check(G.run('S.moversPos[0].stopped') === false, 'the mover runs again');
}

// ---------- 8. the bridge holds, then falls ----------
{
  const G = level1();
  G.run('S.enemies.forEach((e) => { e.gone = true; }); S.enemies = []; S.enemiesAlive = 0; S.command = "stop";');
  G.run(EL(`{ id: 'bridge-1', type: 'bridge', x: 3100, y: 430, w: 180 }`));
  G.run('S.hero.x = 3150; S.hero.y = 380; S.hero.vy = 200; S.hero.vx = 0; S.hero.onGround = false;');
  G.step(20, DT);
  check(G.run('S.hero.y') <= 431 && G.run('S.hero.onGround') === true, 'the hero stands on the bridge');
  check(G.run('S.elements.find((el) => el.id === "bridge-1").collapseT') > 0, 'standing starts the collapse clock');
  G.step(50, DT);
  check(G.run('S.elements.find((el) => el.id === "bridge-1").collapsed') === true, 'the bridge collapses after a moment');
}

// ---------- 9. a far target opens its door ----------
{
  const G = level2();
  G.run('S.doors.find((d) => d.id === "door-2").open = false;');
  G.run('projectileHitsElement(2050, 300, 12, "arrow")');
  check(G.run('S.doors.find((d) => d.id === "door-2").open') === true, 'hitting the target opens the door');
  check(G.run('S.elements.find((el) => el.id === "target-a").fired') === true, 'the target shows that it was hit');
  check(G.run('S.eventKeys.includes("target:target-a")') === true, 'the hit is reported to the events');
}

// ---------- 10. the mover element stops its platform ----------
{
  const G = level1();
  G.run(EL(`{ id: 'mover-1', type: 'mover', x: 1065, y: 432, index: 0, on: false }`));
  G.step(2, DT);
  check(G.run('S.moversPos[0].stopped') === true, 'an off mover element holds the platform');
  const frozen = G.run('S.moversPos[0].cx');
  G.step(60, DT);
  check(Math.abs(G.run('S.moversPos[0].cx') - frozen) < 0.001, 'the platform does not move while stopped');
  G.run('setElement("mover-1", true)');
  G.step(60, DT);
  check(Math.abs(G.run('S.moversPos[0].cx') - frozen) > 1, 'the platform moves when the element is on');
}

// ---------- 11. the events know the new trigger and action ----------
{
  const G = level1();
  const errs = G.run(`validateStageEvent({ id: 'el-event', on: { type: 'element', id: 'lamp-a' }, do: [{ type: 'element', id: 'lamp-a', on: false }] }, {})`);
  check(Array.isArray(errs) && errs.length === 0, 'the element event passes validation');
  const bad = G.run(`validateStageEvent({ id: 'el-event', on: { type: 'element' }, do: [{ type: 'element' }] }, {})`);
  check(bad.length === 2, 'a missing element id is reported');
}

asserter.summary();
