'use strict';

// Task 22 part 1: signature mechanics from level data and the editor, with
// every reaction driven by the REACTIONS table (no room-specific branch).
const fs = require('fs');
const path = require('path');
const { loadStage } = require('./helpers/stage-harness.js');
const { makeAsserter } = require('./helpers/assert.js');

const asserter = makeAsserter('signature');
const check = (condition, message) => asserter.ok(condition, message);
const DT = 1 / 60;

function fresh() {
  const G = loadStage({ seed: 1, dir: 'stage-v2' });
  G.run('if (typeof progressUnlockAll === "function") progressUnlockAll()');
  G.reset(1);
  return G;
}

function quiet(G) {
  G.run('S.command = "stop"; S.enemies.forEach((e) => { e.gone = true; }); S.crates.forEach((c) => { c.dead = true; }); S.projectiles.length = 0; S.waves.length = 0; S.ink = 100;');
}

// ---------- 0. data, format, editor and docs ----------
{
  const G = fresh();
  check(G.run('typeof SIG === "object" && SIG.visionRange > 0 && SIG.breathMax > 0 && SIG.swordWaterMul === 2'),
    'SIG tuning lives in data.js');
  check(G.run('Array.isArray(WINDS) && Array.isArray(WATER)'), 'WINDS and WATER come from the level file');
  check(G.run('reactionThen({ spell: "wind", tag: "burning" })') === 'spread', 'wind fire spread is a reaction rule');
  check(G.run('reactionThen({ tag: "burning", on: "wet" })') === 'extinguish', 'water extinguish is a reaction rule');
  check(G.run('reactionThen({ tag: "electrified", on: "wet" })') === 'shock', 'water shock is a reaction rule');

  const base = JSON.parse(G.run('JSON.stringify(LEVEL)'));
  const withWinds = { ...base, winds: [{ x: 400, y: 300, r: 150, vx: 0, vy: -420 }], water: [{ x1: 300, x2: 500, depth: 160 }], doors: [{ id: 'door-1', x: 700, top: 296, drawable: true }] };
  check(G.run(`validateLevel(${JSON.stringify(withWinds)}, {}).length`) === 0, 'validator accepts winds, deep water and drawable doors');
  const badWind = { ...withWinds, winds: [{ x: 400, y: 300, r: -1, vx: 0, vy: 0 }] };
  check(G.run(`validateLevel(${JSON.stringify(badWind)}, {}).length`) > 0, 'validator refuses a wind with a bad radius');
  const badWater = { ...withWinds, water: [{ x1: 300, x2: 500, depth: 0 }] };
  check(G.run(`validateLevel(${JSON.stringify(badWater)}, {}).length`) > 0, 'validator refuses water with zero depth');
  const badDoor = { ...withWinds, doors: [{ id: 'door-1', x: 700, top: 296, drawable: 'yes' }] };
  check(G.run(`validateLevel(${JSON.stringify(badDoor)}, {}).length`) > 0, 'validator refuses a non-boolean drawable');

  const editor = fs.readFileSync(path.join(__dirname, '..', 'stage-v2', 'editor.html'), 'utf8');
  check(G.run('Boolean(EDITOR_SECTIONS.winds)'), 'editor has a wind current section');
  check(G.run('(() => { const d = editorClone(LEVEL); const w = editorAdd(d, "winds", "wind", 500, 400); editorMove(d, "winds", d.winds.length - 1, 600, 350); return w && w.r > 0 && w.vy < 0 && d.winds[d.winds.length - 1].x === 600 && d.winds[d.winds.length - 1].y === 350; })()'),
    'editor adds and moves a wind current');
  check(G.run('(() => { const d = editorClone(LEVEL); return editorAdd(d, "doors", "door", 900, 296).drawable === false; })()'),
    'a new editor door starts non-drawable');
  check(editor.includes('winds:') && editor.includes("section === 'winds'"), 'editor draws wind currents');
  const docs = fs.readFileSync(path.join(__dirname, '..', 'docs', 'LEVEL_FORMAT.md'), 'utf8');
  check(docs.includes('winds') && docs.includes('الميكانيكا المميزة') && docs.includes('drawable'), 'docs describe winds, doors and the signature mechanics');
  const src = fs.readFileSync(path.join(__dirname, '..', 'stage-v2', 'stage-signature.js'), 'utf8');
  check(!src.includes('LEVEL_ID') && src.includes('reactionThen('), 'signature mechanics have no room-specific branch');
}

// ---------- 1. stealth: slower, no auto attack, vision cone, alert ----------
{
  const G = fresh();
  quiet(G);
  G.run('S.command = "forward"; S.hero.x = 100; S.hero.y = WORLD.floorY; S.hero.vx = 0; S.hero.onGround = true;');
  G.step(30, DT);
  const normalVx = G.state().hero.vx;
  G.run('S.stealthOn = true; S.command = "forward"; S.hero.x = 100; S.hero.vx = 0; S.hero.y = WORLD.floorY; S.hero.onGround = true;');
  G.step(30, DT);
  const stealthVx = G.state().hero.vx;
  check(normalVx > 260, `normal run speed is full (got ${normalVx.toFixed(1)})`);
  check(stealthVx <= 275 * 0.8 + 1 && stealthVx > 180, `stealth slows the hero to 0.8x (got ${stealthVx.toFixed(1)})`);

  // No auto attack: an enemy right in front, with the hero spotted.
  quiet(G);
  G.run(`(() => { S.stealthOn = true; S.hero.x = 220; S.hero.y = WORLD.floorY; S.hero.invuln = 99; S.command = "forward";
    const e = S.enemies[0]; e.gone = false; e.hp = 42; e.x = 280; e.y = WORLD.floorY; e.baseY = WORLD.floorY;
    e.min = 200; e.max = 600; e.state = "idle"; e.facing = -1; e.alertT = 2; })();`);
  G.step(30, DT);
  check(G.run('S.hero.state !== "attack" && S.hero.attackBuffer === false'),
    'stealth suppresses automatic attacks');
  check(G.state().enemies[0].hp === 42, 'the enemy in front takes no automatic hit under stealth');

  // Vision cone: facing the hero sees him; facing away does not.
  quiet(G);
  G.run(`(() => { S.stealthOn = true; S.hero.x = 220; S.hero.y = WORLD.floorY; S.hero.vx = 0;
    const e = S.enemies[0]; e.gone = false; e.x = 320; e.y = WORLD.floorY; e.baseY = WORLD.floorY;
    e.min = 320; e.max = 320; e.state = "hurt"; e.stateTime = -100; e.facing = -1; e.alertT = 0; })();`);
  G.step(3, DT);
  check(G.state().spotted === true && G.state().enemies[0].alert === true, 'an enemy facing the hero sees him in the cone');
  G.run('(() => { const e = S.enemies[0]; e.facing = 1; e.alertT = 0; })();');
  G.step(2, DT);
  check(G.run('signatureEnemySees(S.enemies[0], S.hero)') === false, 'an enemy facing away does not see the hero');
  check(G.state().spotted === false && G.state().enemies[0].alert === false, 'the alert clears when the hero leaves the cone');
  G.run('S.enemies[0].facing = -1; S.shadowT = 1.2;');
  G.step(2, DT);
  check(G.state().spotted === false && G.state().enemies[0].alert === false, 'shadow hides the hero fully, even inside the cone');
  G.run('S.stealthOn = false; S.shadowT = 0;');
  G.step(2, DT);
  check(G.run('Boolean(S.hero && !heroHidden())'), 'without stealth or shadow the hero is visible');
}

// ---------- 2. glider, wind currents, projectiles, fire spread ----------
{
  const G = fresh();
  quiet(G);
  G.run('S.hero.x = 500; S.hero.y = 130; S.hero.vy = 0; S.hero.vx = 0; S.hero.onGround = false; S.hero.state = "air";');
  G.step(20, DT);
  const plainY = G.state().hero.y;
  G.run('S.hero.x = 500; S.hero.y = 130; S.hero.vy = 0; S.hero.vx = 0; S.hero.onGround = false; S.hero.state = "air"; S.glider = { life: 6 };');
  G.step(20, DT);
  const gliderY = G.state().hero.y;
  check(gliderY < plainY - 20, `the glider slows the fall (plain ${plainY.toFixed(1)}, glider ${gliderY.toFixed(1)})`);

  G.run(`S.hero.x = 500; S.hero.y = 350; S.hero.vy = 0; S.hero.vx = 0; S.hero.onGround = false; S.hero.state = "air";
    S.glider = { life: 6 }; S.windCurrents = [{ id: "w1", x: 500, y: 300, r: 200, vx: 0, vy: -520 }];
    S.projectiles = [{ id: 900, x: 620, y: 300, vx: 0, vy: 0, r: 6, damage: 5, life: 3, dead: false, fromHero: false, trail: 0 }];`);
  G.step(12, DT);
  const lifted = G.state();
  check(lifted.hero.vy < -100 || lifted.hero.y < 350, 'a wind current lifts the glider');
  const pr = lifted.powers && G.run('S.projectiles.find((p) => p.id === 900)');
  check(pr && pr.vy < 0, 'a wind current pushes an enemy projectile');

  // Drawn wind lifts the glider too.
  G.run(`S.windCurrents = []; S.projectiles = []; S.hero.x = 420; S.hero.y = 360; S.hero.vy = 0; S.hero.onGround = false;
    S.hero.state = "air"; S.glider = { life: 6 }; S.winds = [{ x: 420, y: 320, r: 140, life: 1 }];`);
  G.step(8, DT);
  check(G.state().hero.vy < -50 || G.state().hero.y < 360, 'a drawn wind lifts the glider');

  // Wind spreads fire through the reaction table.
  G.run(`S.winds = []; S.windCurrents = [{ id: "wf", x: 600, y: 420, r: 120, vx: 0, vy: 0 }];
    S.elements = [
      { id: "f1", type: "flammable", x: 500, y: 462, w: 30, on: true, do: [], burning: true, burnT: 4, burnTick: null, collapsed: false, flash: 0, jammed: false, spin: 0, fired: false },
      { id: "f2", type: "flammable", x: 630, y: 462, w: 30, on: true, do: [], burning: false, burnT: 0, collapsed: false, flash: 0, jammed: false, spin: 0, fired: false },
    ]; S.hero.x = 100; S.hero.y = WORLD.floorY;`);
  G.step(2, DT);
  check(G.run('elementById("f2").burning') === true, 'wind spreads burning to another flammable');
}

// ---------- 3. diving, breath, shield, water reactions ----------
{
  const G = loadStage({ seed: 1, dir: 'stage-v2', search: '?seed=1&level=2' });
  G.run('if (typeof progressUnlockAll === "function") progressUnlockAll()');
  G.reset(1);
  quiet(G);
  G.run('S.hero.x = 450; S.hero.y = WORLD.floorY; S.hero.onGround = true; S.hero.vy = 0;');
  G.step(2, DT);
  check(G.state().inWater === true, 'the hero in a pool is in water');
  check(G.run('isHeroInWater({ state: "idle", onGround: true, y: WORLD.floorY - 90, x: 500 })') === false, 'above the surface is not in water');
  const airStart = G.state().swimAir;
  G.step(60, DT);
  check(G.state().swimAir < airStart - 0.5, 'breath drains under water');

  // Self shield stops the drain.
  G.run('castPower("shield", { x: S.hero.x - S.camX, y: S.hero.y - 46 });');
  G.step(14, DT);
  const held = G.state().swimAir;
  G.step(60, DT);
  check(G.state().hero.shield > 0, 'the self shield is active under water');
  check(Math.abs(G.state().swimAir - held) < 1e-6, 'the shield stops breath drain');

  // Shield protects from water shock; without it the hero is shocked.
  G.run('(() => { S.hero.invuln = 0; S.hero.shieldHits = 2; S.hero.shieldT = 5; globalThis.__hp = S.hero.hp; applyWaterShock(450, WORLD.floorY, 20, []); })();');
  check(G.state().hero.hp === G.run('__hp'), 'the shield protects from water shock');
  G.run('S.hero.invuln = 0; S.hero.shieldT = 0; S.hero.shieldHits = 0; S.hero.hp = 80; applyWaterShock(450, WORLD.floorY, 20, []);');
  check(G.state().hero.hp === 80 - 12, 'without a shield, water shock hurts the hero by 12');

  // Drowning at zero breath.
  G.run('S.hero.x = 450; S.hero.y = WORLD.floorY; S.hero.vx = 0; S.hero.vy = 0; S.hero.onGround = true; S.hero.state = "idle"; S.hero.shieldT = 0; S.hero.shieldHits = 0; S.hero.invuln = 0; S.hero.hp = 80; S.swimAir = 0.001; S.drownTick = 0.01;');
  G.step(10, DT);
  check(G.state().hero.hp < 80, 'zero breath causes drowning damage');

  // Water puts out fire and burning flammables.
  G.run(`S.hero.invuln = 99; S.swimAir = 7;
    S.fires = [{ x: 450, y: 470, r: 50, life: 3, maxLife: 3, tick: 1 }];
    S.elements = [{ id: "wf1", type: "flammable", x: 450, y: 462, w: 30, on: true, do: [], burning: true, burnT: 4, burnTick: null, collapsed: false, flash: 0, jammed: false, spin: 0, fired: false }];`);
  G.step(3, DT);
  check(G.state().powers && G.run('S.fires.length') === 0, 'water puts out a fire zone');
  check(G.run('elementById("wf1").burning') === false, 'water puts out a burning flammable');

  // Direction down dives and up swims; breath refills in air.
  G.run('S.hero.x = 900; S.hero.y = WORLD.floorY; S.hero.onGround = true;');
  G.step(30, DT);
  check(G.state().inWater === false && G.state().swimAir > 0.01, 'breath refills outside water');
  G.run('S.hero.x = 450; S.hero.y = WORLD.floorY + 30; S.hero.vy = 0; S.hero.onGround = false; S.hero.state = "air"; S.hero.shieldT = 0; S.hero.shieldHits = 0;');
  G.run('activateDictionaryCast("direction", { dir: "down" }, S.hero);');
  check(G.run('S.hero.vy') === undefined || G.state().hero.vy > 120, 'direction down dives fast in water');
  G.run('activateDictionaryCast("direction", { dir: "up" }, S.hero);');
  check(G.state().hero.vy < -100, 'direction up swims up in water');

  // The pool bottom holds the hero inside the pool.
  G.run('S.hero.x = 450; S.hero.y = 540; S.hero.vy = 100; S.hero.onGround = false; S.hero.state = "air"; S.hero.invuln = 99;');
  G.step(2, DT);
  const bottom = G.run('WORLD.floorY + 70');
  check(Math.abs(G.state().hero.y - bottom) < 2 && G.state().hero.onGround === true, 'the pool bottom stops the hero inside the pool');
}

// ---------- 4. lightning sword in water ----------
{
  const G = loadStage({ seed: 1, dir: 'stage-v2', search: '?seed=1&level=2' });
  G.run('if (typeof progressUnlockAll === "function") progressUnlockAll()');
  G.reset(1);
  quiet(G);
  G.run(`(() => {
    const e = S.enemies[0]; e.gone = false; e.type = "crawler"; e.state = "idle"; e.hp = 42; e.maxHp = 42;
    e.x = 450; e.y = WORLD.floorY; e.baseY = WORLD.floorY; e.min = 300; e.max = 700; e.shieldHits = 0;
    S.hero.x = 200; S.hero.y = WORLD.floorY; S.hero.invuln = 99; })();`);
  const wet = G.run('(() => { const e = S.enemies[0]; damageEnemy(e, 10, 1, { weapon: "sword", charge: "electrified" }); return e.hp; })()');
  check(wet === 22, `an electrified sword hit in water is doubled (42 -> ${wet})`);
  G.run('(() => { const e = S.enemies[0]; e.x = 900; e.y = WORLD.floorY; e.hp = 42; })();');
  const dry = G.run('(() => { const e = S.enemies[0]; damageEnemy(e, 10, 1, { weapon: "sword", charge: "electrified" }); return e.hp; })()');
  check(dry === 32, `an electrified sword hit on dry ground stays normal (42 -> ${dry})`);
}

// ---------- 5. door marker, direction and wall ----------
{
  const G = fresh();
  quiet(G);
  G.run(`S.doors = [
      { id: "plain", x: 800, top: 296, w: 24, drawable: false, open: false, openTime: -10 },
      { id: "marked", x: 1000, top: 296, w: 24, drawable: true, open: false, openTime: -10 },
    ];`);
  G.run('castPower("door", { x: 100, y: 300, points: [{ x: 100, y: 300 }, { x: 110, y: 300 }] });');
  G.step(14, DT);
  check(G.run('S.doors[1].open') === true, 'the door drawing opens a drawable door');
  check(G.run('S.doors[0].open') === false, 'the door drawing never opens an unmarked door');

  G.run('S.command = "stop"; castPower("direction", { dir: "right", x: 100, y: 300, points: [{ x: 100, y: 300 }, { x: 108, y: 300 }] });');
  G.step(14, DT);
  check(G.run('S.command') === 'forward' && G.state().direction === 'right', 'direction right orders the hero forward');
  G.run('castPower("direction", { dir: "left", x: 100, y: 300, points: [{ x: 100, y: 300 }, { x: 92, y: 300 }] });');
  G.step(14, DT);
  check(G.run('S.command') === 'back' && G.state().direction === 'left', 'direction left orders the hero back');

  // A white wall blocks a projectile.
  G.run('S.command = "stop"; S.camX = 0; S.hero.x = 200; S.hero.y = WORLD.floorY; S.hero.invuln = 99;');
  G.run('castPower("wall", { x: 420, y: 300, points: [{ x: 420, y: 360 }, { x: 420, y: 250 }], length: 150 });');
  G.step(14, DT);
  G.run('S.projectiles.push({ id: 901, x: 480, y: 330, vx: -330, vy: 0, r: 8, damage: 10, life: 3, dead: false, fromHero: false, trail: 0 });');
  G.step(20, DT);
  const shot = G.run('S.projectiles.find((p) => p.id === 901)');
  check(!shot || shot.dead, 'the drawn wall blocks the projectile');
  check(G.run('S.walls.length === 0 || S.walls[0].hits < 3'), 'the wall loses a hit when it blocks');
}

asserter.summary();
