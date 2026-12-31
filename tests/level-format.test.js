'use strict';

// Tests for task 11: the level file format, its validator, data-driven events
// (on / if / do) and the level registry with `next` transitions.
const { loadStage } = require('./helpers/stage-harness.js');
const { makeAsserter } = require('./helpers/assert.js');

const asserter = makeAsserter('level-format');
const check = (condition, message) => asserter.ok(condition, message);
const DT = 1 / 60;

const OPTS = '({ enemyTypes: Object.keys(ENEMY_TYPES), gestures: DRAWING_ORDER, inks: INK_ORDER, levelIds: LEVEL_IDS })';

function level1() {
  return loadStage({ dir: 'stage-v2', search: '?seed=1' });
}

function level2() {
  return loadStage({ dir: 'stage-v2', search: '?seed=1&level=2' });
}

// ---------- 1. the shipped level files pass the validator ----------
{
  const G = level1();
  const first = G.run(`validateLevel(LEVELS[0], ${OPTS})`);
  check(Array.isArray(first) && first.length === 0, `level 1 is valid (${JSON.stringify(first)})`);
  const second = G.run(`validateLevel(LEVELS[1], ${OPTS})`);
  check(Array.isArray(second) && second.length === 0, `level 2 is valid (${JSON.stringify(second)})`);
  const registry = G.run(`validateLevelRegistry(LEVELS, ${OPTS})`);
  check(Array.isArray(registry) && registry.length === 0, `the registry is valid (${JSON.stringify(registry)})`);
  check(G.run('LEVEL_ERRORS.length') === 0, 'the loaded level reports no errors');
}

// ---------- 2. wrong files are refused with a clear message ----------
{
  const G = level1();
  const cases = [
    ["lv.title = ''", 'title'],
    ['lv.ground = []', 'ground'],
    ['delete lv.start', 'start'],
    ["lv.enemySpawns[0].type = 'dragon'", 'dragon'],
    ["lv.pages[0].gesture = 'nope'", 'nope'],
    ['lv.pages[1].id = lv.pages[0].id', 'duplicate page id'],
    ["lv.events[0].do = [{ type: 'fly' }]", 'unknown action'],
    ["lv.events[0].do = [{ type: 'openDoor', door: 'nope' }]", 'unknown door'],
    ["lv.events[0].do = [{ type: 'grantPage', gesture: 'nope' }]", 'unknown drawing'],
    ['lv.next = 9', 'unknown level'],
    ['lv.world.width = 0', 'world.width'],
  ];
  for (const [mutation, expected] of cases) {
    const errors = G.run(`(() => {
      const lv = JSON.parse(JSON.stringify(LEVELS[0]));
      ${mutation};
      return validateLevel(lv, ${OPTS});
    })()`);
    check(Array.isArray(errors) && errors.some((e) => e.includes(expected)),
      `validator refuses ${mutation} (${JSON.stringify(errors)})`);
  }
  const duplicated = G.run(`validateLevelRegistry([LEVELS[0], LEVELS[0]])`);
  check(duplicated.some((e) => e.includes('duplicate level id')), 'the registry refuses a duplicate level id');
  const badNext = G.run(`(() => { const lv = JSON.parse(JSON.stringify(LEVELS[1])); lv.next = 7; return validateLevelRegistry([LEVELS[0], lv]); })()`);
  check(badNext.some((e) => e.includes('unknown level')), 'the registry refuses a next level that does not exist');
}

// ---------- 3. trigger matching is pure ----------
{
  const G = level1();
  check(G.run('eventTriggerHolds({ type: "enter", x1: 100, x2: 200 }, { heroX: 150 })') === true, 'enter matches inside its range');
  check(G.run('eventTriggerHolds({ type: "enter", x1: 100, x2: 200 }, { heroX: 260 })') === false, 'enter misses outside its range');
  check(G.run('eventTriggerHolds({ type: "kill", group: "a" }, { groupAlive: () => 0 })') === true, 'kill matches an empty group');
  check(G.run('eventTriggerHolds({ type: "key", key: "KeyE" }, { keys: ["KeyE"] })') === true, 'key matches a pressed code');
  check(G.run('eventTriggerHolds({ type: "time", at: 2 }, { time: 1.5 })') === false, 'time waits for its second');
  check(G.run('eventIfHolds({ ink: "self", atLeast: 40 }, { ink: () => 30 })') === false, 'if.ink compares the ink amount');
  check(G.run('eventIfHolds({ kills: 2 }, { kills: 3 })') === true, 'if.kills compares the kills');
}

// ---------- 4. level events fire once and apply their actions ----------
{
  const G = level1();
  check(G.state().eventsFired.length === 0, 'no level event fires at the start');
  G.run('__stage.teleport(900);');
  G.step(1, DT);
  check(G.run('S.toast && S.toast.text.includes("حفرة")') === true, 'entering the pit area shows its message');
  check(G.state().eventsFired.includes('first-pit'), 'the enter event is recorded');
  G.run('__stage.teleport(200);');
  G.step(1, DT);
  G.run('__stage.teleport(900);');
  G.step(1, DT);
  check(G.state().eventsFired.filter((id) => id === 'first-pit').length === 1, 'a level event fires only once');

  G.run(`S.enemies.filter(e => e.tag === 'guards').forEach(e => killEnemy(e, 1));`);
  G.step(40, DT); // kills freeze the world for a moment
  check(G.state().eventsFired.includes('guards-down'), 'the kill-group event fires when every guard is dead');
  check(G.run('S.toast && S.toast.text.includes("الحراس")') === true, 'the kill event shows its message');

  G.run('__stage.teleport(2560);');
  G.step(40, DT);
  check(G.state().secrets.includes('valley-roof'), 'a secret area is recorded when the hero enters it');
  check(G.run('S.toast && S.toast.text.includes("سقف الوادي")') === true, 'a secret area names itself once');
}

// ---------- 5. actions reach the live state ----------
{
  const G = level2();
  G.run(`runStageActions([
    { type: 'openDoor', door: 'door-2' },
    { type: 'hide', target: 'door-4' },
    { type: 'message', text: 'اختبار' },
  ])`);
  check(G.run('S.doors.find(d => d.id === "door-2").open') === true, 'openDoor opens the named door');
  check(G.run('S.visibility["door-4"]') === false, 'hide marks an element as hidden');
  check(G.run('S.toast.text') === 'اختبار', 'message sets the toast');
  G.run(`runStageActions([{ type: 'closeDoor', door: 'door-2' }, { type: 'show', target: 'door-4' }])`);
  check(G.run('S.doors.find(d => d.id === "door-2").open') === false, 'closeDoor closes the named door');
  check(G.run('S.visibility["door-4"]') === true, 'show marks an element as visible');

  const before = G.state().enemiesAlive;
  check(G.run('spawnEnemyGroup("ambush")') === 1, 'spawn adds the members of a named group');
  check(G.state().enemiesAlive === before + 1, 'the summoned enemy joins the alive count');
  check(G.run('S.enemies[S.enemies.length - 1].type') === 'crawler', 'the summoned enemy has the data type');
  check(G.run('spawnEnemyGroup("missing")') === 0, 'an unknown group adds nothing');

  G.run(`runStageActions([{ type: 'grantPage', gesture: 'rock' }])`);
  check(G.run('progressIsLearned("rock")') === true, 'grantPage teaches its drawing');
}

// ---------- 6. registry and transitions ----------
{
  const G = level1();
  check(G.run('levelById(2, LEVELS).title') === 'المكتبة الغارقة', 'levelById finds a level by id');
  check(G.run('levelAfter(1, LEVELS).id') === 2, 'level 1 points to level 2');
  check(G.run('levelAfter(2, LEVELS)') === null, 'the last level has no next');
  check(G.run('nextLevelInfo().id') === 2, 'the win screen offers the next level');
  check(G.state().secrets.length === 0, 'getState starts with no secrets');

  const last = level2();
  check(last.run('nextLevelInfo()') === null, 'the last level offers no next level');
}

// ---------- 7. a broken file stops the stage ----------
{
  const G = level1();
  G.run(`showLevelError(['id: is required', 'ground: needs at least one segment'])`);
  check(G.state().status === 'invalid', 'a broken level stops the stage');
  check(G.run('S.overlayOpen') === 'level-file', 'the error overlay opens');
  check(G.run('overlayTitle.textContent').includes('غير صالح'), 'the overlay names the problem');
  check(G.run('overlaySub.textContent').includes('ground'), 'the overlay lists the validator errors');
}

asserter.summary();
