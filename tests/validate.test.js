'use strict';

// Tests for task 18: the level prove-out tool.
const { execFileSync } = require('child_process');
const path = require('path');
const { loadStage } = require('./helpers/stage-harness.js');
const { makeAsserter } = require('./helpers/assert.js');

const asserter = makeAsserter('validate');
const check = (condition, message) => asserter.ok(condition, message);

const G = loadStage({ dir: 'stage-v2', search: '?seed=1' });

// ---------- 1. the report on the shipped levels ----------
{
  const report = G.run('validatePlayable(LEVEL, {})');
  check(report.ok === true, 'level 1 passes the prove-out');
  check(report.proven.length >= 1, 'the report lists what it proved');
  check(report.unproven.length >= 3, 'the report lists what it cannot prove');
  check(report.checked.length >= 4, 'the report lists the checks it ran');
  const ladder = G.run('validatePlayable(LEVEL, { known: ["rock"] })');
  check(ladder.ok === true, 'a drawing taught earlier counts as learned');
  check(G.run('validatePlayable(LEVEL, { starters: [] })').unproven.length >= 1, 'the report always names its limits');
}

// ---------- 2. a door with no opener ----------
{
  const broken = G.run('(() => { const copy = JSON.parse(JSON.stringify(LEVEL)); copy.doors = [{ id: "door-x", x: 500, w: 60, h: 120 }]; copy.plates = []; copy.elements = []; copy.events = []; return validatePlayable(copy, {}); })()');
  check(broken.ok === false, 'a door with no opener fails');
  check(broken.errors.some((e) => e.includes('door-x') && e.includes('بلا مفتاح')), 'the error names the door');
}

// ---------- 3. a gap in the ground ----------
{
  const broken = G.run('(() => { const copy = JSON.parse(JSON.stringify(LEVEL)); copy.ground = [{ x1: 0, x2: 900 }]; copy.goalX = 1800; copy.platforms = []; copy.movers = []; copy.elements = (copy.elements || []).filter((el) => el.type !== "bridge"); return validatePlayable(copy, {}); })()');
  check(broken.warnings.some((w) => w.includes('لا أرض')), 'a gap in the ground is a warning');
  check(broken.unproven.some((u) => u.includes('العبور')), 'the gap crossing is listed as unproven');
}

// ---------- 4. a page that comes too late ----------
{
  const bad = G.run('(() => { const copy = JSON.parse(JSON.stringify(LEVEL)); copy.plates = [{ x: 200, w: 80, door: "d" }]; copy.doors = [{ id: "d", x: 500, top: 296 }]; copy.pages = [{ id: "rock", gesture: "rock", x: 900, y: 430 }]; return validatePlayable(copy, {}); })()');
  check(bad.ok === false, 'a needed drawing with a later page fails');
  check(bad.errors.some((e) => e.includes('بعد موضع')), 'the error says the page comes after the need');
  const missing = G.run('(() => { const copy = JSON.parse(JSON.stringify(LEVEL)); copy.plates = [{ x: 200, w: 80, door: "d" }]; copy.doors = [{ id: "d", x: 500, top: 296 }]; copy.pages = []; return validatePlayable(copy, {}); })()');
  check(missing.ok === false && missing.errors.some((e) => e.includes('rock')), 'a needed drawing with no page fails');
}

// ---------- 4b. element and enemy drawing dependencies (task 20) ----------
{
  const probe = (mutate, opts = '{}') => G.run(`(() => {
    const copy = JSON.parse(JSON.stringify(LEVEL));
    ${mutate}
    return validatePlayable(copy, ${opts});
  })()`);
  const need = (mutate, name, message, opts = '{}') => {
    const bad = probe(mutate, opts);
    check(bad.ok === false && bad.errors.some((e) => e.includes(name)), message);
  };
  need('copy.elements = [{ id: "p", type: "flammable", x: 300, y: 462 }]; copy.pages = [{ id: "fire", gesture: "fire", x: 600, y: 430 }];',
    'fire', 'flammable before the fire page fails');
  const fireBefore = probe('copy.elements = [{ id: "p", type: "flammable", x: 600, y: 462 }]; copy.pages = [{ id: "fire", gesture: "fire", x: 300, y: 430 }];');
  check(fireBefore.ok === true, 'flammable after the fire page passes');
  const fireKnown = probe('copy.elements = [{ id: "p", type: "flammable", x: 300, y: 462 }]; copy.pages = [];', '{ known: ["fire"] }');
  check(fireKnown.ok === true, 'a fire learned earlier covers a flammable with no page');
  need('copy.water = [{ x1: 300, x2: 500 }]; copy.pages = [{ id: "strike", gesture: "strike", x: 600, y: 430 }];',
    'strike', 'water before the strike page fails');
  need('copy.elements = [{ id: "g", type: "generator", x: 300, y: 462 }]; copy.pages = [];',
    'المولد', 'a generator with no shock or shot page fails');
  const genStrike = probe('copy.elements = [{ id: "g", type: "generator", x: 600, y: 462 }]; copy.pages = [{ id: "strike", gesture: "strike", x: 300, y: 430 }];');
  check(genStrike.ok === true, 'a generator after the strike page passes');
  need('copy.elements = [{ id: "gr", type: "gear", x: 300, y: 462 }]; copy.pages = [{ id: "rock", gesture: "rock", x: 600, y: 430 }];',
    'rock', 'gear before the rock page fails');
  need('copy.enemySpawns = [{ type: "shieldBearer", x: 300, y: 462 }]; copy.pages = [{ id: "rock", gesture: "rock", x: 600, y: 430 }];',
    'rock', 'shield bearer before the rock page fails');
  need('copy.elements = [{ id: "h", type: "hang", x: 300, y: 170 }]; copy.pages = [{ id: "slash", gesture: "slash", x: 600, y: 430 }];',
    'slash', 'hanging weight before the slash page fails', '{ starters: [] }');
  need('copy.ropes = [{ x: 300, ropeTop: 120, y: 230, r: 30, damage: 60 }]; copy.pages = [{ id: "slash", gesture: "slash", x: 600, y: 430 }];',
    'slash', 'rope before the slash page fails', '{ starters: [] }');
  const hangStarter = probe('copy.elements = [{ id: "h", type: "hang", x: 300, y: 170 }]; copy.pages = [];');
  check(hangStarter.ok === true, 'slash is a starter drawing, so a hanging weight passes by default');
}

// ---------- 5. the command line ----------
{
  const tool = path.join(__dirname, '..', 'tools', 'validate-level.js');
  const level1 = path.join(__dirname, '..', 'stage-v2', 'levels', 'level1.js');
  const level2 = path.join(__dirname, '..', 'stage-v2', 'levels', 'level2.js');
  const out1 = execFileSync(process.execPath, [tool, level1, '--json'], { encoding: 'utf8' });
  const report1 = JSON.parse(out1);
  check(Array.isArray(report1) && report1[0].ok === true, 'the CLI proves level 1');
  check(report1[0].unproven.length >= 3, 'the CLI prints the unproven list');
  const out2 = execFileSync(process.execPath, [tool, level2, '--json'], { encoding: 'utf8' });
  const report2 = JSON.parse(out2);
  check(report2[0].ok === true, 'the CLI proves level 2 with the drawings of level 1');
}

asserter.summary();
