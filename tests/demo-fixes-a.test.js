'use strict';

// Task 01 tests (core fixes part A + demo campaign shell): ink reset order,
// ENEMY_KINDS spawn groups, elevated checkpoints with ink refill, level.next
// progression, ?campaign= navigation, the demo campaign shell and DEMO_TUNING.
const fs = require('fs');
const path = require('path');
const { loadStage } = require('./helpers/stage-harness.js');
const { makeAsserter } = require('./helpers/assert.js');

const asserter = makeAsserter('demo-fixes-a');
const check = (condition, message) => asserter.ok(condition, message);

function stage(search = '?seed=1') {
  return loadStage({ dir: 'stage-v2', search });
}

// ---------- 1. resetInks runs before applyLevelInk ----------
{
  const G = stage();
  G.run(`progressSetUpgrade('selfStart', 2);
    LEVEL_INK.start = 30;
    INK_GRANTS.push({ ink: 'self', amount: 5 }, { ink: 'magic', amount: 4 });
    resetLevel();`);
  check(G.run('S.inks.magic') === 34, `LEVEL_INK.start and INK_GRANTS apply to magic (${G.run('S.inks.magic')})`);
  check(G.run('S.inks.env') === 30 && G.run('S.inks.tool') === 30 && G.run('S.inks.command') === 30,
    'LEVEL_INK.start fills every refillable unlocked ink');
  check(G.run('S.inks.self') === 55, `the selfStart upgrade and its grant apply on reset (${G.run('S.inks.self')})`);
  check(G.run('S.selfAtCheckpoint') === 55, 'the starting black ink is kept as the checkpoint value');
}

// ---------- 2. spawnEnemyGroup accepts ENEMY_KINDS ----------
{
  const G = stage('?seed=1&level=2');
  const before = G.run('({ n: S.enemies.length, total: S.enemiesTotal, alive: S.enemiesAlive })');
  const added = G.run('spawnEnemyGroup("kinds")');
  const after = G.run(`({
    n: S.enemies.length, total: S.enemiesTotal, alive: S.enemiesAlive,
    last: S.enemies.slice(-2).map((e) => ({ id: e.id, kind: e.kind, type: e.type })),
    unique: new Set(S.enemies.map((e) => e.id)).size === S.enemies.length,
  })`);
  check(added === 2, `a group of ENEMY_KINDS spawns both enemies (${added})`);
  check(after.n === before.n + 2 && after.total === before.total + 2 && after.alive === before.alive + 2,
    'the kind group adds each enemy exactly once');
  check(after.last[0].kind === 'sapper' && after.last[1].kind === 'wraith', 'the spawned enemies keep their kind');
  check(after.unique === true, 'spawned enemies keep unique ids');
  check(G.run('spawnEnemyGroup("ambush")') === 1, 'a plain ENEMY_TYPES group still works');
}

// ---------- 3. elevated checkpoints and ink refill ----------
{
  const G = stage();
  G.run(`S.enemies.forEach((e) => { e.gone = true; });
    S.hero.x = 500; S.hero.y = 300; S.hero.vx = 0; S.hero.vy = 0; S.hero.onGround = true;
    S.checkpoints = [checkpointState({ x: 500, y: 300 }, 0)];
    S.respawn = { x: 84, y: 462 };
    S.inks = { magic: 10, env: 20, tool: 30, command: 40, self: 50 };
    S.inkCap = 100;
    updateCheckpoints(1 / 60);`);
  check(G.run('S.checkpoints[0].active') === true, 'a checkpoint on a platform height triggers');
  const respawn = G.run('JSON.stringify(S.respawn)');
  check(respawn === JSON.stringify({ x: 500, y: 300 }), `the elevated checkpoint sets its respawn height (${respawn})`);
  check(G.run('S.inks.magic') === 25 && G.run('S.inks.env') === 35 && G.run('S.inks.tool') === 45 && G.run('S.inks.command') === 55,
    'the checkpoint tops up every unlocked non-black ink by 15');
  check(G.run('S.inks.self') === 50, 'the checkpoint does not refill black ink');

  const floor = G.run(`(() => {
    S.hero.x = 120; S.hero.y = WORLD.floorY; S.hero.onGround = true;
    S.checkpoints = [checkpointState(120, 0)];
    S.inks = { magic: 10, env: 20, tool: 30, command: 40, self: 50 };
    S.respawn = { x: 84, y: 462 };
    updateCheckpoints(1 / 60);
    return { active: S.checkpoints[0].active, y: S.checkpoints[0].y, respawn: S.respawn.y, floor: WORLD.floorY };
  })()`);
  check(floor.active === true && floor.y === floor.floor && floor.respawn === floor.floor,
    'a plain number checkpoint still sits on the floor');

  const plain = G.run('checkpointState(120, 0)');
  const elevated = G.run('checkpointState({ x: 300, y: 250 }, 1)');
  check(plain.x === 120 && plain.y === 462 && plain.id === 1, 'a number checkpoint sits on the floor');
  check(elevated.x === 300 && elevated.y === 250 && elevated.id === 2, 'an object checkpoint keeps its height');

  const OPTS = '({ enemyTypes: Object.keys(ENEMY_TYPES), gestures: DRAWING_ORDER, inks: INK_ORDER, levelIds: LEVEL_IDS })';
  const ok = G.run(`(() => {
    const lv = JSON.parse(JSON.stringify(LEVELS[0]));
    lv.checkpoints = [120, { x: 300, y: 300 }];
    return validateLevel(lv, ${OPTS});
  })()`);
  check(Array.isArray(ok) && ok.length === 0, `the validator accepts object checkpoints (${JSON.stringify(ok)})`);
  const bad = G.run(`(() => {
    const lv = JSON.parse(JSON.stringify(LEVELS[0]));
    lv.checkpoints = [{ x: 300, y: 'high' }];
    return validateLevel(lv, ${OPTS});
  })()`);
  check(Array.isArray(bad) && bad.some((e) => e.includes('checkpoints[0].y')), 'the validator refuses a non-numeric checkpoint height');
}

// ---------- 4. progressCompleteLevel follows level.next ----------
{
  const G = stage();
  G.run('PROGRESS = emptyProgress(); LEVELS.push({ id: 50, next: 1 }); progressCompleteLevel(50);');
  check(G.run('progressLastLevel()') === 1, 'the next level follows the next field, not the id order');
  G.run('progressCompleteLevel(1);');
  check(G.run('progressLastLevel()') === 2, 'level 1 still leads to level 2');
  G.run('progressCompleteLevel(2);');
  check(G.run('progressLastLevel()') === 2, 'a level with next: null stays on itself');
}

// ---------- 5. goToLevel keeps the campaign ----------
{
  const G = stage('?campaign=example&level=99&seed=1');
  const nav = [];
  G.context.location = { search: '?campaign=example&level=99&seed=1', assign(url) { nav.push(url); } };
  G.run('goToLevel(99)');
  check(nav[0] === '?level=99&campaign=example', `goToLevel keeps the campaign (${nav[0]})`);

  const M = stage();
  const mainNav = [];
  M.context.location = { search: '?seed=1', assign(url) { mainNav.push(url); } };
  M.run('goToLevel(2)');
  check(mainNav[0] === '?level=2&campaign=main', `goToLevel names the main campaign (${mainNav[0]})`);
}

// ---------- 6. demo campaign shell ----------
{
  const G = stage();
  const demo = JSON.parse(G.run('JSON.stringify(manifestCampaignById("demo"))'));
  check(demo && demo.id === 'demo', 'the manifest registers the demo campaign');
  check(demo.title === 'النسخة التجريبية — وادي الحبر', `the demo campaign has its Arabic title (${demo.title})`);
  check(demo.files.includes('levels/demo3.js') && demo.files.includes('levels/demo4.js'),
    'the demo campaign lists its playable chapters (task 06)');
  check(demo.levelIds.includes(103) && demo.levelIds.includes(104),
    'the demo campaign lists chapter ids 103 and 104');
  check(JSON.stringify(demo.starters) === JSON.stringify(['bridge']), 'the demo campaign starts with bridge only');
  check(demo.saveKey === 'magicpen.demo.v1' && demo.specMode === 'demo', 'the demo campaign has its save key and spec mode');
  check(G.run('manifestCampaignFor("?campaign=demo").id') === 'demo', '?campaign=demo selects the demo campaign');

  const main = JSON.parse(G.run('JSON.stringify(manifestCampaignById("main"))'));
  check(JSON.stringify(main.files) === JSON.stringify(['levels/level1.js', 'levels/level2.js']),
    'the main campaign keeps both level files');
  check(JSON.stringify(main.starters) === JSON.stringify(['bridge', 'slash']), 'the main campaign keeps bridge and slash');
  check(G.run('CAMPAIGN.id') === 'main' && G.run('LEVEL_IDS.join(",")') === '1,2',
    'the default page still opens the main campaign');
  check(G.run('manifestCampaignFor("?level=2").id') === 'main', '?level=2 still resolves to the main campaign');

  const root = path.join(__dirname, '..');
  const campaigns = JSON.parse(G.run(`JSON.stringify(MANIFEST.campaigns.map((c) => ({ id: c.id, files: c.files })))`));
  const ids = campaigns.map((c) => c.id);
  check(new Set(ids).size === ids.length, 'campaign ids are unique');
  for (const c of campaigns) {
    for (const file of c.files) {
      check(fs.existsSync(path.join(root, 'stage-v2', file)), `campaign ${c.id} lists an existing file (${file})`);
    }
  }
}

// ---------- 7. centralized DEMO_TUNING ----------
{
  const G = stage();
  const tuning = JSON.parse(G.run('JSON.stringify(DEMO_TUNING)'));
  check(G.run('Object.isFrozen(DEMO_TUNING)') === true, 'DEMO_TUNING is frozen');
  const expected = {
    underwaterShieldDuration: 10, underwaterShieldDrain: 0, waterElectricMultiplier: 2.0,
    silverMaxActive: 3, doorProximityPx: 180, fig8Tolerance: 0.22, plusMultiplier: 1.3,
    plusDuration: 30, blackInkKillGain: 8, blackInkVialGain: 25, bossMagicLockSec: 6,
  };
  for (const [key, value] of Object.entries(expected)) {
    check(tuning[key] === value, `DEMO_TUNING.${key} starts at ${value} (${tuning[key]})`);
  }
  check(Object.keys(tuning).length === Object.keys(expected).length, 'DEMO_TUNING holds only the tunable demo values');
}

asserter.summary();
