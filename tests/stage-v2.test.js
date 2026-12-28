'use strict';

// Tests for the free-drawing copy (stage-v2): classification of every drawn
// shape, ink cost from size, the settle delay, landing on a drawn path, the
// rock damage, gold ink and the drawing slow-down.
const { loadStage } = require('./helpers/stage-harness.js');
const { makeAsserter } = require('./helpers/assert.js');

const asserter = makeAsserter('stage-v2');
const check = (condition, message) => asserter.ok(condition, message);

function fresh(seed = 1) {
  const G = loadStage({ seed, dir: 'stage-v2' });
  // Most tests need every drawing learned; the sketchbook tests start fresh.
  G.run('if (typeof progressUnlockAll === "function") progressUnlockAll()');
  G.reset(seed);
  return G;
}

const pts = (points) => points.map((p) => ({ x: p[0], y: p[1] }));

function line(x1, y1, x2, y2, n = 21) {
  return Array.from({ length: n }, (_, i) => [x1 + (x2 - x1) * (i / (n - 1)), y1 + (y2 - y1) * (i / (n - 1))]);
}

function circle(cx, cy, r, n = 41) {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / (n - 1)) * Math.PI * 2;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  });
}

function zigzag() {
  const points = [];
  for (let i = 0; i < 12; i++) points.push([260 + (i % 2 ? 40 : 0), 340 + i * 12]);
  return points;
}

// The live stage always passes its ink; the tests name it too.
const INK_OF_KIND = { bridge: 'env', wall: 'env', shield: 'magic', rock: 'magic', slash: 'magic', strike: 'magic' };

function classify(G, points, ink) {
  const arg = ink ? `, null, ${JSON.stringify(ink)}` : '';
  return G.run('classifyStroke(' + JSON.stringify(pts(points)) + arg + ')');
}

function inkCost(G, kind, points) {
  const ink = JSON.stringify(INK_OF_KIND[kind] || 'magic');
  return G.run(`strokeInkCost(${JSON.stringify(kind)}, classifyStroke(${JSON.stringify(pts(points))}, null, ${ink}))`);
}

// ---------- 1. one closed test per shape ----------
{
  const G = fresh();
  const flat = classify(G, line(200, 300, 480, 304), 'env');
  check(flat && flat.kind === 'bridge', `flat line -> solid surface (got ${flat && flat.kind})`);
  const wall = classify(G, line(300, 180, 300, 360), 'env');
  check(wall && wall.kind === 'wall', `near-vertical line -> wall (got ${wall && wall.kind})`);
  const far = classify(G, circle(500, 280, 45), 'magic');
  check(far && far.kind === 'rock', `closed shape away from the hero -> rock (got ${far && far.kind})`);
  const near = classify(G, circle(84, 416, 50), 'magic');
  check(near && near.kind === 'shield', `closed shape around the hero -> shield (got ${near && near.kind})`);

  // A fast line across a live enemy becomes a cut, not a surface.
  G.run('S.hero.x = 200; S.hero.y = 462; S.camX = 0; S.enemies[0].x = 320; S.enemies[0].y = 462; S.enemies[0].state = "idle"');
  const cut = classify(G, line(250, 420, 380, 420), 'magic');
  check(cut && cut.kind === 'slash', `straight line across an enemy -> cut (got ${cut && cut.kind})`);
  const zig = classify(G, zigzag(), 'magic');
  check(zig && zig.kind === 'strike', `scribble -> shock (got ${zig && zig.kind})`);

  // Rejections stay as before.
  check(classify(G, [[300, 300]]) === null, 'single point rejected');
  check(classify(G, line(300, 300, 320, 300), 'env') === null, 'short line rejected');
  check(classify(G, line(200, 80, 480, 84), 'env') === null, 'stroke in the HUD band rejected');
  check(classify(G, line(300, 280, 480, 300), 'env').kind === 'bridge', 'gentle slope 8 degrees is still a surface');
}

// ---------- 2. gold ink ----------
{
  const G = fresh();
  const smooth = classify(G, line(200, 300, 480, 300, 41), 'env');
  check(smooth && smooth.kind === 'bridge' && smooth.gold, 'smooth straight line is gold');
  const wobbly = line(200, 300, 480, 300, 11).map(([x, y], i) => [x, y + (i % 2 ? 10 : -10)]);
  const loose = classify(G, wobbly, 'env');
  check(loose && loose.kind === 'bridge' && !loose.gold, 'a wobbly line is not gold');
  const tight = classify(G, circle(500, 280, 45, 81), 'magic');
  check(tight && tight.kind === 'rock' && tight.gold, 'tight closed circle is gold');
  G.run('S.hero.x = 84; S.hero.y = 462; S.camX = 0');
  check(classify(G, circle(84, 416, 45, 81), 'magic').kind === 'shield', 'same tight circle near the hero is a shield');

  // Gold adds 50% life to a surface.
  G.run('S.ink = 100; S.hero.x = 200; S.camX = 0');
  G.stroke(pts(line(300, 350, 500, 350, 41)), { ink: 'env' });
  G.step(14, 1 / 60);
  const goldBridge = G.state().powers.bridges[0];
  check(goldBridge && Math.abs(goldBridge.maxLife - 16.5) < 1e-6, `gold surface lives 50% longer (got ${goldBridge && goldBridge.maxLife})`);
}

// ---------- 3. settle: not solid before 0.2s ----------
{
  const G = fresh();
  G.run('S.ink = 100; S.hero.x = 200; S.hero.y = 462; S.camX = 0');
  const plain = line(300, 350, 500, 350, 11).map(([x, y], i) => [x, y + (i % 2 ? 10 : -10)]);
  const result = G.stroke(pts(plain), { ink: 'env' });
  check(result.power === 'bridge' && result.accepted, 'surface cast accepted');
  check(G.state().bridges === 0 && G.state().powers.casts.length === 1, 'nothing solid right after release (pending cast only)');
  G.step(6, 1 / 60); // 0.1s
  check(G.state().bridges === 0, 'still not solid at 0.1s');
  G.step(8, 1 / 60); // past 0.2s
  check(G.state().bridges === 1 && G.state().powers.casts.length === 0, 'solid after the 0.2s settle');
  const bridge = G.state().powers.bridges[0];
  check(Math.abs(bridge.maxLife - 11) < 1e-6, `plain surface life stays 11 (got ${bridge.maxLife})`);
}

// ---------- 4. landing on the drawn line ----------
{
  const G = fresh();
  G.run('S.ink = 100; S.hero.x = 200; S.hero.y = 462; S.camX = 0');
  // A ramp: 300,380 -> 520,320 (slope about 15 degrees).
  G.stroke(pts(line(300, 380, 520, 320, 31)), { ink: 'env' });
  G.step(20, 1 / 60);
  check(G.state().bridges === 1, 'ramp is solid');
  const x = 420;
  const expected = 380 + ((x - 300) / (520 - 300)) * (320 - 380);
  G.run(`S.command = 'stop'; S.hero.x = ${x}; S.hero.y = 260; S.hero.vx = 0; S.hero.vy = 0; S.hero.onGround = false; S.hero.groundOneWay = null`);
  let landedY = null;
  for (let i = 0; i < 120; i++) {
    G.step(1, 1 / 60);
    const s = G.state();
    if (s.hero.onGround) { landedY = s.hero.y; break; }
  }
  check(landedY !== null, 'hero lands on the drawn ramp');
  check(landedY !== null && Math.abs(landedY - expected) < 2, `landing height matches the interpolated path (${landedY} vs ${expected.toFixed(2)})`);
}

// ---------- 5. rock damage by area ----------
{
  const G = fresh();
  G.run('S.ink = 100; S.hero.x = 200; S.hero.y = 462; S.camX = 0; S.enemies.forEach((e) => { e.x = 3000; })');
  const shape = circle(600, 300, 50, 41);
  const info = classify(G, shape, 'magic');
  check(info.kind === 'rock', 'far circle is a rock');
  const areaT = Math.min(1, Math.max(0, (info.area - 900) / (9000 - 900)));
  const expected = Math.round((15 + (45 - 15) * areaT) * (info.gold ? 1.5 : 1));
  const cost = inkCost(G, 'rock', shape);
  G.run('S.ink = 100');
  const result = G.stroke(pts(shape));
  check(result.power === 'rock' && result.accepted, 'rock cast accepted');
  check(Math.abs(100 - G.state().ink - cost) < 1e-6, `rock ink cost comes from the area (${cost})`);
  G.step(14, 1 / 60);
  const rock = G.state().powers.rocks[0];
  check(Boolean(rock), 'rock exists after settle');
  check(rock && rock.damage >= 15 && rock.damage <= 68, `rock damage in 15..45 (gold up to 68): ${rock && rock.damage}`);
  check(rock && rock.damage === expected, `rock damage follows the shoelace area (${rock && rock.damage} vs ${expected})`);
  // A big shape gives more damage than a small one.
  const small = classify(G, circle(600, 300, 20, 41), 'magic');
  check(small === null || small.kind !== 'rock', 'a circle under the minimum area is not a rock');
}

// ---------- 6. rock breaks crates ----------
{
  const G = fresh();
  G.run('S.ink = 100; S.hero.x = 200; S.hero.y = 462; S.camX = 0; S.enemies.forEach((e) => { e.x = 3000; })');
  const before = G.state().crates;
  G.stroke(pts(circle(240, 330, 55, 41)));
  G.step(90, 1 / 60);
  const after = G.state().crates;
  check(after < before, `the falling rock breaks a crate (${before} -> ${after})`);
}

// ---------- 7. ink cost from size, clamped ----------
{
  const G = fresh();
  const short = classify(G, line(300, 300, 380, 300), 'env');
  const long = classify(G, line(150, 300, 700, 300, 61), 'env');
  check(short && long && short.kind === 'bridge' && long.kind === 'bridge', 'both lines are surfaces');
  if (short && long) {
    const shortCost = inkCost(G, 'bridge', line(300, 300, 380, 300));
    const longCost = inkCost(G, 'bridge', line(150, 300, 700, 300, 61));
    check(longCost > shortCost, `longer line costs more (${shortCost} -> ${longCost})`);
    check(shortCost >= 10 && longCost <= 40, `cost stays between 10 and 40 (${shortCost}, ${longCost})`);
  }
  G.run('S.inks.env = 100');
  const cost = inkCost(G, 'bridge', line(200, 300, 480, 300));
  G.stroke(pts(line(200, 300, 480, 300)), { ink: 'env' });
  check(Math.abs(100 - G.state().inks.env - cost) < 1e-6, `surface ink comes from the env ink (${cost})`);
  G.run('S.inks.env = 5');
  const rejected = G.stroke(pts(line(200, 340, 480, 340)), { ink: 'env' });
  check(!rejected.accepted && rejected.reason === 'no_ink', 'not enough ink rejects the draw');
}

// ---------- 8. drawing slows the game to 0.15 ----------
{
  const G = fresh();
  G.run('S.hero.x = 200; S.camX = 0');
  const t0 = G.state().time;
  G.run('S.stroke = { points: [{ x: 300, y: 300, t: S.time }, { x: 400, y: 300, t: S.time }] }');
  G.step(10, 1 / 60);
  const delta = G.state().time - t0;
  check(Math.abs(delta - 10 * (1 / 60) * 0.15) < 1e-6, `time runs at 0.15 while drawing (delta ${delta.toFixed(4)})`);
  check(Math.abs(G.run('S.breath') - (4 - 10 / 60)) < 1e-6, 'drawing drains the four-second breath');
}

// ---------- 9. determinism and rendering ----------
{
  const A = fresh(7);
  const B = fresh(7);
  let same = true;
  for (let i = 0; i < 600; i++) {
    A.step(1, 1 / 60);
    B.step(1, 1 / 60);
    if (A.digest() !== B.digest()) { same = false; break; }
  }
  check(same, 'same seed gives the same digest');
  A.render();
  check(/^[0-9a-f]{16}$/.test(A.digest()), 'render keeps a 16-hex digest');
  const state = A.state();
  let json = null;
  try { json = JSON.stringify(state); } catch (error) { json = null; }
  check(typeof json === 'string' && json.length > 100, 'state is JSON-safe');
}

// ---------- 10. four separate inks (task 07) ----------
{
  const G = fresh();
  const inks = G.state().inks;
  check(Object.keys(inks).join(',') === 'magic,env,tool,command,self', `five inks exist (${Object.keys(inks).join(',')})`);
  check(inks.magic === 100 && inks.env === 100 && inks.tool === 100 && inks.command === 100, 'each ink starts at its own 100 capacity');
  check(G.run('INKS.tool.locked === false && INKS.command.locked === false'), 'tasks 12 and 13 open the tool and command inks');
  check(G.run('selectInk("nope")') === 'magic', 'an unknown ink cannot be selected');
  check(G.run('selectInk("env")') === 'env' && G.state().inkSelected === 'env', 'an unlocked ink can be selected');

  const rate = G.run('INK.regen');
  G.run('S.inks.magic = 50; S.inks.env = 50; S.inks.tool = 50; S.inks.command = 50;');
  G.step(60, 1 / 60);
  const mid = G.state().inks;
  check(Math.abs(mid.magic - (50 + rate * 0.4)) < 0.2, `magic fills at 40% of the rate (${mid.magic.toFixed(2)})`);
  check(Math.abs(mid.env - (50 + rate * 0.4)) < 0.2, `env fills at 40% of the rate (${mid.env.toFixed(2)})`);
  check(Math.abs(mid.tool - (50 + rate * 0.4)) < 0.2, `the tool ink fills like the other open inks (${mid.tool.toFixed(2)})`);
  check(Math.abs(mid.command - (50 + rate * 0.4)) < 0.2, `the command ink fills like the other open inks (${mid.command.toFixed(2)})`);
  // No ink is locked now; lock one for a moment to keep the rule covered.
  G.run('INKS.self.locked = true; S.inks.self = 50;');
  G.step(30, 1 / 60);
  check(G.state().inks.self === 50, 'a locked ink does not fill');
  G.run('INKS.self.locked = false;');

  G.run('S.inks.magic = 4; S.inks.env = 50;');
  G.step(15, 1 / 60);
  const low = G.state().inks;
  check(Math.abs(low.magic - (4 + rate * 0.25)) < 0.02, `an ink below the cheapest cost fills at the full rate (${low.magic.toFixed(2)})`);
  check(low.magic > 4 + rate * 0.4 * 0.25, 'the low-ink fill is faster than the 40% fill');

  // A magic drawing spends magic only, and the env ink keeps filling.
  G.run('S.inks.magic = 60; S.inks.env = 60; S.hero.x = 200; S.hero.y = 462; S.camX = 0; S.enemies.forEach((e) => { e.x = 3000; })');
  G.stroke(pts(line(300, 350, 500, 350, 21)), { ink: 'env' });
  const spent = G.state().inks;
  check(spent.env < 60 && spent.magic >= 60, 'an env drawing comes from the env ink');
  G.run('S.inks.magic = 100; S.inks.env = 100;');
  const before = G.state().inks.magic;
  G.run('S.hero.x = 200; S.camX = 0; S.enemies.forEach((e) => { e.x = 3000; })');
  G.stroke(pts(circle(500, 280, 45, 41)), { ink: 'magic' });
  check(G.state().inks.magic < before && G.state().inks.env === 100, 'a magic drawing leaves the env ink alone');
}

// ---------- 11. ink buttons, keys, dev menu and the centred HUD ----------
{
  const G = fresh();
  const click = (id) => G.elements[id].click();
  check(G.elements['inkbar'].attributes['data-side'] === 'left', 'the ink column starts on the left');
  check(G.elements['ink-magic'].attributes['aria-pressed'] === 'true', 'the magic ink is selected at boot');
  check(G.elements['ink-tool'].attributes['aria-disabled'] === 'false', 'the open tool ink is not marked disabled');
  click('ink-env');
  check(G.state().inkSelected === 'env', 'a click on an ink button selects that ink');
  click('ink-tool');
  check(G.state().inkSelected === 'tool', 'a click on the tool ink selects it');
  click('btn-ink-side');
  check(G.run('S.inkBarSide') === 'right' && G.elements['inkbar'].attributes['data-side'] === 'right', 'the side button moves the column to the right');
  click('btn-ink-side');
  check(G.run('S.inkBarSide') === 'left', 'the side button moves it back');

  G.run('handleMetaKey("Digit1")');
  check(G.state().inkSelected === 'magic', 'key 1 selects the magic ink');
  G.run('handleMetaKey("Digit2")');
  check(G.state().inkSelected === 'env', 'key 2 selects the env ink');
  G.run('handleMetaKey("Digit3")');
  check(G.state().inkSelected === 'tool', 'key 3 picks the tool ink');
  G.run('handleMetaKey("Digit4")');
  check(G.state().inkSelected === 'command', 'key 4 picks the command ink');

  // Pressing a button never starts a drawing.
  G.step(1, 1 / 60);
  click('ink-magic');
  check(G.run('S.stroke === null'), 'an ink button does not start a stroke');

  check(G.elements['ink-count-magic'].textContent === String(Math.floor(G.state().inks.magic)), 'the button shows its own counter');

  // The pause button stops the game and opens the dev menu.
  click('btn-pause');
  check(G.state().status === 'paused', 'the pause button stops the game');
  check(G.elements['devmenu'].hidden === false, 'the pause button opens the dev menu');
  click('dev-close');
  check(G.state().status === 'playing' && G.elements['devmenu'].hidden === true, 'the dev menu closes and the game resumes');
}

// ---------- 12. black ink (task 08) ----------
{
  const G = fresh();
  const inks = G.state().inks;
  check(Object.keys(inks).join(',') === 'magic,env,tool,command,self', `five inks exist (${Object.keys(inks).join(',')})`);
  check(inks.self === 40, `the black ink starts at 40 (${inks.self})`);
  check(G.run('INKS.self.refill === false && INKS.self.locked === false'), 'the black ink is open and never refills with time');
  check(G.run('selectInk("self")') === 'self', 'the black ink can be selected');
  check(G.elements['ink-self'].attributes['aria-pressed'] === 'true', 'the black ink button shows the selection');

  G.run('S.inks.self = 10');
  G.step(180, 1 / 60);
  check(G.state().inks.self === 10, `the black ink does not refill with time (${G.state().inks.self})`);

  G.run('S.inks.self = 10; killEnemy(S.enemies[0], 1)');
  check(G.state().inks.self === 18, `every kill adds 8 black ink (${G.state().inks.self})`);

  // Level 1 starts with a black droplet at x=1160.
  G.run('S.inks.self = 0; S.enemies = []; S.projectiles.length = 0; S.hitStop = 0; S.hero.x = 1160; S.hero.y = WORLD.floorY; S.hero.vx = 0; S.command = "stop"');
  check(G.run('S.pickups.some((pk) => pk.type === "black" && Math.abs(pk.x - 1160) < 2)'), 'level 1 has a black droplet');
  G.step(3, 1 / 60);
  check(G.state().inks.self === 25, `a black droplet adds 25 black ink (${G.state().inks.self})`);

  check(G.run('S.ink') === 0 || G.run('S.ink') === 25, 'S.ink reads the selected black counter');
  G.run('handleMetaKey("Digit5")');
  check(G.state().inkSelected === 'self', 'key 5 selects the black ink');
}

// ---------- 13. black ink effects (task 08) ----------
function blackStage() {
  const G = fresh();
  G.run('S.enemies = []; S.projectiles.length = 0; S.camX = 0; S.hero.x = 84; S.hero.y = 462; S.hero.vx = 0; S.command = "stop"; S.inks.self = 100; selectInk("self")');
  return G;
}

const healShape = circle(84, 416, 46);
const powerShape = [...line(84, 410, 84, 300, 10), ...line(84, 300, 180, 410, 10).slice(1)];
const flowShape = Array.from({ length: 12 }, (_, i) => [84 + (i % 2 ? 34 : -24), 380 + i * 11]);

{
  const G = blackStage();
  const full = classify(G, healShape, 'self');
  check(full && full.kind === 'heal' && full.noNeed && full.label === 'لا حاجة' && full.cost === 0,
    `a heal at full health is a free "لا حاجة" (${full && full.label})`);
  const free = G.stroke(pts(healShape), { ink: 'self' });
  check(free.reason === 'no_need' && free.accepted === false && G.state().inks.self === 100,
    'a heal at full health spends no black ink');

  G.run('S.hero.hp = 40');
  const heal = classify(G, healShape, 'self');
  check(heal && heal.kind === 'heal' && heal.cost === 40, `a closed shape around the hero is a 40 heal (${heal && heal.cost})`);
  const healed = G.stroke(pts(healShape), { ink: 'self' });
  check(healed.power === 'heal' && healed.accepted && G.state().inks.self === 60, 'the heal spends 40 black ink');
  G.step(14, 1 / 60);
  check(Math.abs(G.state().hero.hp - 63) < 0.01, `the heal adds 25% health (${G.state().hero.hp})`);

  G.run('S.inks.self = 100; S.hero.hp = 92; S.hero.x = 84; S.hero.y = 462');
  const powerInfo = classify(G, powerShape, 'self');
  check(powerInfo && powerInfo.kind === 'power' && powerInfo.cost === 30, `one corner on the hero is a 30 power (${powerInfo && powerInfo.kind})`);
  const powered = G.stroke(pts(powerShape), { ink: 'self' });
  check(powered.accepted && G.state().inks.self === 70, 'the power spends 30 black ink');
  G.step(14, 1 / 60);
  check(G.state().buffs.power > 29 && G.state().buffs.power <= 30, `the power lasts 30 seconds (${G.state().buffs.power})`);

  const poweredHit = G.run('(() => { S.enemies = spawnEnemies(); const e = S.enemies[0]; e.x = S.hero.x + 40; e.y = WORLD.floorY; e.state = "idle"; S.hero.attackIndex = 0; const before = e.hp; applyAttackHits(new Set(), new Set(), new Set()); return before - e.hp; })()');
  G.run('S.buffs.power = 0');
  const plainHit = G.run('(() => { S.enemies = spawnEnemies(); const e = S.enemies[0]; e.x = S.hero.x + 40; e.y = WORLD.floorY; e.state = "idle"; S.hero.attackIndex = 0; const before = e.hp; applyAttackHits(new Set(), new Set(), new Set()); return before - e.hp; })()');
  check(poweredHit === 10 && plainHit === 8, `the power raises hero hit damage by 1.3 (${poweredHit} vs ${plainHit})`);

  G.run('S.inks.self = 100; S.hero.x = 84; S.hero.y = 462; S.hero.vx = 0');
  const flowInfo = classify(G, flowShape, 'self');
  check(flowInfo && flowInfo.kind === 'flow' && flowInfo.cost === 30, `a scribble from the hero is a 30 flow (${flowInfo && flowInfo.kind})`);
  const flowing = G.stroke(pts(flowShape), { ink: 'self' });
  check(flowing.accepted && G.state().inks.self === 70, 'the flow spends 30 black ink');
  G.step(14, 1 / 60);
  check(G.state().buffs.flow > 19 && G.state().buffs.flow <= 20, `the flow lasts 20 seconds (${G.state().buffs.flow})`);

  // The same buff refreshes its time and never stacks.
  G.run('S.hero.x = 84; S.hero.y = 462; S.hero.vx = 0; S.inks.self = 100; S.buffs.flow = 3');
  G.stroke(pts(flowShape), { ink: 'self' });
  G.step(14, 1 / 60);
  check(G.state().buffs.flow > 19.9 && G.state().buffs.flow <= 20, `a second flow refreshes the time and does not stack (${G.state().buffs.flow})`);

  // A black drawing away from the hero is not understood.
  const farShape = powerShape.map(([x, y]) => [x + 500, y]);
  check(classify(G, farShape, 'self') === null, 'a black drawing away from the hero is not understood');
  check(classify(G, line(200, 300, 420, 304), 'self') === null, 'a plain black line is not understood');
  check(classify(G, healShape, 'env') === null, 'a heal shape with env ink is not understood');
}

{
  // Magic fills 1.5x faster while the flow is active.
  const A = blackStage();
  A.run('S.inks.magic = 10; S.buffs.flow = 0');
  A.step(60, 1 / 60);
  const plain = A.state().inks.magic - 10;
  const B = blackStage();
  B.run('S.inks.magic = 10; S.buffs.flow = 20');
  B.step(60, 1 / 60);
  const fast = B.state().inks.magic - 10;
  check(plain > 0 && Math.abs(fast / plain - 1.5) < 0.01, `the flow refills magic at 1.5x (${fast.toFixed(2)} / ${plain.toFixed(2)})`);
}

{
  // The HUD shows an icon and a timer for each active buff, near the health bar.
  const G = blackStage();
  G.run('S.buffs.power = 20; S.buffs.flow = 10; S.time = 1');
  G.ctx.calls.length = 0;
  G.render();
  const texts = G.ctx.calls.filter((c) => c.name === 'fillText').map((c) => String(c.args[0]));
  check(texts.includes('قوة') && texts.includes('انسياب'), 'the HUD names each active buff near the health');
  check(texts.includes('20ث') && texts.includes('10ث'), 'the buff badges show a live timer');

  // An active buff draws an ink aura on the hero.
  G.run('S.buffs.power = 0; S.buffs.flow = 0; S.time = 1');
  G.ctx.calls.length = 0;
  G.render();
  const plainArcs = G.ctx.calls.filter((c) => c.name === 'arc').length;
  G.run('S.buffs.power = 10');
  G.ctx.calls.length = 0;
  G.render();
  const buffArcs = G.ctx.calls.filter((c) => c.name === 'arc').length;
  check(buffArcs >= plainArcs + 6, `an active buff draws an ink aura on the hero (${buffArcs} vs ${plainArcs})`);
}

// ---------- 14. saved black ink and checkpoints (task 08) ----------
{
  const G = blackStage();
  check(G.state().bank === 0, 'the saved bank starts at 0 without storage');
  // Keep achievement rewards out of this check: it is about the leftover ink.
  G.run('PROGRESS.achievements = ACHIEVEMENTS.map((a) => a.id); S.hero.x = GOAL_X - 5; S.hero.y = WORLD.floorY; S.hero.vx = 0; S.gateOpen = true; S.inks.self = 55');
  G.step(1, 1 / 60);
  const won = G.state();
  check(won.status === 'won', `the stage ends at the goal (${won.status})`);
  check(won.bank === 55, `the rest of the black ink goes into the bank (${won.bank})`);
  check(won.inks.self === 55, 'the bank never spends or drains the live ink');

  G.run('S.bank = 42; openDevMenu()');
  check(String(G.elements['dev-list'].textContent).includes('42'), 'the dev menu shows the saved bank');
}

{
  const G = blackStage();
  G.run('S.pickups = []; S.hero.x = S.checkpoints[0].x; S.hero.y = WORLD.floorY; S.hero.vx = 0; S.inks.self = 30');
  G.step(1, 1 / 60);
  check(G.run('S.checkpoints[0].active'), 'the first checkpoint activates');
  check(G.state().selfAtCheckpoint === 30, 'the checkpoint remembers the black ink balance');
  G.run('S.inks.self = 90; killHero(1)');
  check(G.state().inks.self === 30, `death sends the black ink back to the checkpoint value (${G.state().inks.self})`);
  G.run('respawnHero()');
  check(G.state().inks.self === 30, 'the respawn keeps the checkpoint black ink');
}

asserter.summary();
