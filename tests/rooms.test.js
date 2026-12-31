'use strict';

// Task 22 part 2: four sample signature rooms. Each bot draws distorted
// drawings through the live classifier and finishes its room.
const { loadStage } = require('./helpers/stage-harness.js');
const { makeAsserter } = require('./helpers/assert.js');
const { botDraw, zigzagShape } = require('./helpers/drawing-bot.js');

const asserter = makeAsserter('rooms');
const check = (condition, message) => asserter.ok(condition, message);
const DT = 1 / 60;

function room(id, seed = 1) {
  const G = loadStage({ dir: 'stage-v2', search: `?campaign=signature&level=${id}&seed=${seed}` });
  check(G.run('LEVEL_ERRORS.length') === 0, `room ${id}: level has no format errors (${G.run('JSON.stringify(LEVEL_ERRORS)')})`);
  check(G.run('CAMPAIGN.id') === 'signature' && G.run('LEVEL_ID') === id, `room ${id}: signature campaign loads level ${id}`);
  check(G.run('Object.keys(MANIFEST.campaigns.reduce((a, c) => { a[c.id] = 1; return a; }, {})).length') >= 3, 'the manifest lists the signature campaign');
  G.run('if (typeof progressUnlockAll === "function") progressUnlockAll()');
  G.reset(seed);
  G.run('S.command = "stop"; __stage.setInk(100);');
  return G;
}

function until(G, code, maxFrames) {
  for (let i = 0; i < maxFrames; i++) {
    G.step(1, DT);
    if (G.run(code)) return true;
  }
  return Boolean(G.run(code));
}

function step(G, frames) { G.step(frames, DT); }

// ---------- 1. stealth -> marked door -> burning arrow on a dry plant ----------
{
  const G = room(31);
  check(G.run('S.enemies.length === 1 && DOORS.length === 1 && DOORS[0].drawable === true'), 'room 1 has a guard and one marked door');
  check(G.state().stealth === false && G.state().spotted === false, 'room 1 starts visible without an alert');
  const st = botDraw(G, 'stealth', { cx: 480, cy: 300 });
  check(st.ok && G.state().stealth === true, 'bot draws the stealth circle through the classifier');
  check(G.state().spotted === false && G.state().enemies[0].alert === false, 'the guard does not see the hero from outside the cone');
  const dr = botDraw(G, 'door', { cx: 480, cy: 300 });
  check(dr.ok && G.run('S.doors[0].open') === true, 'bot draws the door rectangle and opens the marked white door');
  const br = botDraw(G, 'bow', { mode: 'bowcombo', cx: 380, cy: 420 });
  check(br.ok && br.casts.includes('bowBurn'), 'bot draws a bow arc then fire into a burning arrow');
  const fired = until(G, 'S.enemies.every((e) => e.gone || e.state === "dead")', 360);
  check(fired, 'the burning arrow falls the guard');
  check(G.run('elementById("plant-sig-1").burning || elementById("plant-sig-1").collapsed') === true,
    'the burning arrow sets the plant alight');
  check(G.state().gateOpen === true, 'the gate opens after the guard falls');
  G.run('S.command = "forward";');
  const won = until(G, 'S.status === "won"', 720);
  check(won && G.state().finished, 'room 1 is finished by walking to the goal');
}

// ---------- 2. floating temple: wind current, glider and a surface over void ----------
{
  const G = room(32);
  check(G.run('S.windCurrents.length === 1 && S.enemiesTotal === 0'), 'room 2 has one wind current and no enemies');
  check(G.state().gateOpen === true, 'a room with no enemies has an open gate');
  const gl = botDraw(G, 'glider', { cx: 480, cy: 250 });
  check(gl.ok && G.state().glider !== null, 'bot draws the glider');
  const wi = botDraw(G, 'wind', { cx: 480, cy: 250 });
  check(wi.ok && G.state().winds.length >= 1, 'bot draws a wind zone');
  const su = botDraw(G, 'surface', { shape: [[[0, 50], [100, 50]]], cx: 480, cy: 475, size: 500 });
  check(su.ok && G.state().bridges === 1, 'bot draws a surface across the void');
  check(Math.abs(G.run('S.bridges[0].y') - 462) < 1 && G.run('S.bridges[0].x') <= 300 && G.run('S.bridges[0].x + S.bridges[0].w') >= 660,
    'the surface spans the gap flush with the floor');
  G.run('S.command = "forward";');
  let sawLift = false;
  for (let i = 0; i < 600 && G.state().status !== 'won'; i++) {
    G.step(1, DT);
    if (G.state().hero.y < 430 && G.state().glider) sawLift = true;
  }
  check(sawLift, 'the wind current lifts the glider above the floor');
  check(G.state().status === 'won', 'room 2 is finished by crossing the temple');
}

// ---------- 3. sunken reef: shield, dive, then lightning sword in water ----------
{
  const G = room(33);
  check(G.run('WATER.length === 1 && WATER[0].depth === 80 && S.enemies.length === 1'), 'room 3 has a deep pool and one guard');
  const sh = botDraw(G, 'shield', { ink: 'magic' });
  check(sh.ok && G.state().hero.shield > 0, 'bot draws the self shield around the hero');
  const sw = botDraw(G, 'sword', { cx: 480, cy: 300 });
  check(sw.ok && G.state().weapon && G.state().weapon.kind === 'sword', 'bot draws the sword');
  const stri = botDraw(G, 'strike', { shape: zigzagShape(), cx: 700, cy: 330 });
  check(stri.ok && G.state().weapon && G.state().weapon.charge === 'electrified', 'bot draws a shock and charges the sword with lightning');
  const airBefore = G.state().swimAir;
  G.run('S.command = "forward";');
  const entered = until(G, 'S.hero.y > 470 && S.diving === true', 300);
  check(entered && G.state().inWater === true, 'the hero dives under the water surface');
  const dn = botDraw(G, 'direction', { template: 1, cx: 480, cy: 300 });
  check(dn.ok && G.state().direction === 'down' && G.state().diving === true, 'bot draws direction down to dive');
  check(G.state().hero.shield > 0 && Math.abs(G.state().swimAir - airBefore) < 1e-6, 'the shield holds the breath meter under water');
  G.run('S.command = "forward";');
  const killed = until(G, 'S.enemies.every((e) => e.gone || e.state === "dead")', 480);
  check(killed && G.state().kills >= 1, 'the lightning sword falls the guard in the water');
  check(G.state().hero.shield > 0 && Math.abs(G.state().swimAir - airBefore) < 1e-6, 'breath stays held while the guard falls');
  G.run('S.command = "forward";');
  const toLedge = until(G, 'S.hero.x >= 950', 240);
  G.run('S.command = "stop";');
  check(toLedge && G.state().hero.x < 1000, 'the hero walks along the pool bottom to the exit ledge');
  const up = botDraw(G, 'direction', { template: 0, cx: 480, cy: 300 });
  check(up.ok && G.state().direction === 'up', 'bot draws direction up to swim to the surface');
  const surfaced = until(G, 'S.hero.onGround && S.hero.y <= 464', 180);
  check(surfaced, 'the hero surfaces onto the ledge');
  G.run('S.command = "forward";');
  const won = until(G, 'S.status === "won"', 420);
  check(won && G.state().finished, 'room 3 is finished by walking out of the water');
}

// ---------- 4. wall blocks projectiles, then the bow answers ----------
{
  const G = room(34);
  check(G.run('S.enemies.length === 1 && S.enemies[0].type === "thrower"'), 'room 4 has one thrower');
  const wa = botDraw(G, 'wall', { cx: 780, cy: 340, size: 200 });
  check(wa.ok && G.state().walls === 1 && G.run('S.walls[0].hits') === 3, 'bot draws the white wall between hero and thrower');
  G.run('S.command = "forward";');
  const reached = until(G, 'S.hero.x >= 680', 240);
  G.run('S.command = "stop";');
  check(reached, 'the hero advances into the thrower range behind the wall');
  const hpBefore = G.state().hero.hp;
  step(G, 170);
  check(G.state().hero.hp === hpBefore, 'no orb reaches the hero behind the wall');
  check(G.run('S.walls.length === 0 || S.walls[0].hits < 3'), 'the wall loses a hit when it blocks an orb');
  const heroScreen = JSON.parse(G.run('JSON.stringify({ x: S.hero.x - S.camX })'));
  const bo = botDraw(G, 'bow', { cx: heroScreen.x + 120, cy: 330 });
  check(bo.ok && bo.casts.includes('bow'), 'bot draws a bow arc and string through the classifier');
  const killed = until(G, 'S.enemies.every((e) => e.gone || e.state === "dead")', 300);
  check(killed && G.state().kills >= 1 && G.state().gateOpen === true, 'the bow falls the thrower and opens the gate');
  G.run('S.command = "forward";');
  const won = until(G, 'S.status === "won"', 420);
  check(won && G.state().finished, 'room 4 is finished by walking to the goal');
}

asserter.summary();
