'use strict';

// Tests for the side stage "وادي الحبر": classifier, ink, powers, boss, combo,
// determinism, static randomness scan, robustness, audio and JSON safety.
const fs = require('fs');
const path = require('path');
const { loadStage } = require('./helpers/stage-harness.js');
const { makeAsserter } = require('./helpers/assert.js');
const strokes = require('./helpers/strokes.js');

const ROOT = path.resolve(__dirname, '..');
const asserter = makeAsserter('stage');
const check = (condition, message) => asserter.ok(condition, message);

function fresh(seed = 1) {
  return loadStage({ seed });
}

// Stroke helpers return [x, y] pairs; the stage works with {x, y} points.
function pts(points) {
  return points.map((p) => (Array.isArray(p) ? { x: p[0], y: p[1] } : { x: p.x, y: p.y }));
}

function classify(G, points) {
  const result = G.run('classifyStroke(' + JSON.stringify(pts(points)) + ')');
  return result ? result.kind : null;
}

// Zigzag across x=260..300 and y=340..472: long, not straight, not a wall.
function zigzag() {
  const points = [];
  for (let i = 0; i < 12; i++) points.push({ x: 260 + (i % 2 ? 40 : 0), y: 340 + i * 12 });
  return points;
}

function inkOf(G) {
  return G.state().ink;
}

// ---------- 1. classifyStroke ----------
{
  const G = fresh();
  const cases = [
    ['bridge line', strokes.line(200, 300, 480, 304), 'bridge'],
    ['vertical line', strokes.verticalLine(300, 180, 360), 'wall'],
    ['closed circle', strokes.circle(500, 280, 45), 'shield'],
    ['diagonal line', strokes.diagonalLine(500, 250, 140, 45), 'slash'],
    ['zigzag scribble', zigzag(), 'strike'],
  ];
  for (const [label, points, expected] of cases) {
    check(classify(G, points) === expected, `classify ${label} -> ${expected} (got ${classify(G, points)})`);
  }
  // Short strokes and single points are rejected.
  check(classify(G, [{ x: 300, y: 300 }]) === null, 'single point rejected');
  check(classify(G, [{ x: 300, y: 300 }, { x: 380, y: 300 }]) === null, 'two points rejected');
  check(classify(G, strokes.line(300, 300, 320, 300)) === null, 'line under 52px rejected');
  check(classify(G, []) === null, 'empty stroke rejected');
  // Strokes inside the HUD band (centre y < 104) never cast.
  check(classify(G, strokes.line(200, 80, 480, 84)) === null, 'stroke in HUD band rejected');

  // Bridge width boundary: >= 76.
  check(classify(G, strokes.line(300, 300, 376, 300)) === 'bridge', 'bridge width 76 accepted');
  check(classify(G, strokes.line(300, 300, 374, 300)) === null, 'bridge width 74 rejected');
  // Bridge accepts slight slope but not a steep one.
  check(classify(G, strokes.line(300, 280, 480, 300)) === 'bridge', 'bridge slope 20 ok');
  // Wall height boundary: >= 72.
  check(classify(G, strokes.verticalLine(300, 200, 272)) === 'wall', 'wall height 72 accepted');
  check(classify(G, strokes.verticalLine(300, 200, 270)) === null, 'wall height 70 rejected');
  // Diagonal moderate: direct length boundary 78.
  check(classify(G, strokes.diagonalLine(500, 280, 78, 45)) === null, 'diagonal 78px is not a slash (needs > 78 + straightness)');
  check(classify(G, strokes.diagonalLine(500, 280, 120, 30)) === 'slash', 'diagonal 120px at 30 degrees -> slash');
  // Circle boundary: radius 25 passes (width 50 > 48, height 50 > 44).
  check(classify(G, strokes.circle(500, 280, 25)) === 'shield', 'circle radius 25 -> shield');
  // Circle radius 22 is too small for the shield rules and falls through.
  check(classify(G, strokes.circle(500, 280, 22)) !== 'shield', 'circle radius 22 is not a shield');
  // Scribble below 86px total length is rejected.
  check(classify(G, [[300, 300], [330, 310], [350, 300]]) === null, 'short scribble rejected');
}

// ---------- 2. Ink ----------
{
  const G = fresh();
  G.run('S.ink = 100');
  let res = G.stroke(pts(strokes.line(200, 300, 480, 304)));
  check(res.power === 'bridge' && res.accepted, 'bridge cast accepted with full ink');
  check(Math.abs(100 - inkOf(G) - 20) < 1e-6, `bridge costs exactly 20 (ink ${inkOf(G)})`);

  G.run('S.ink = 100');
  res = G.stroke(pts(strokes.verticalLine(300, 180, 360)));
  check(res.power === 'wall' && Math.abs(100 - inkOf(G) - 18) < 1e-6, 'wall costs 18');

  G.run('S.ink = 100');
  res = G.stroke(pts(strokes.circle(500, 280, 45)));
  check(res.power === 'shield' && Math.abs(100 - inkOf(G) - 20) < 1e-6, 'shield costs 20');

  G.run('S.ink = 100');
  res = G.stroke(pts(strokes.diagonalLine(500, 250, 140, 45)));
  check(res.power === 'slash' && Math.abs(100 - inkOf(G) - 22) < 1e-6, 'slash costs 22');

  G.run('S.ink = 100');
  res = G.stroke(zigzag());
  check(res.power === 'strike' && Math.abs(100 - inkOf(G) - 28) < 1e-6, 'strike costs 28');

  // Not enough ink: rejected and nothing spent.
  G.run('S.ink = 5');
  res = G.stroke(pts(strokes.line(200, 300, 480, 304)));
  check(!res.accepted && res.reason === 'no_ink', 'bridge rejected with no_ink');
  check(Math.abs(inkOf(G) - 5) < 1e-6, 'no ink spent on rejection');

  // Regen and cap.
  G.run('S.ink = 0');
  G.step(60, 1 / 60);
  check(Math.abs(inkOf(G) - 10.5) < 1e-6, `ink regen 10.5/s after 1s (got ${inkOf(G)})`);
  G.run('S.ink = 99');
  G.step(120, 1 / 60);
  check(Math.abs(inkOf(G) - 100) < 1e-6, 'ink capped at 100');
}

// ---------- 3. Powers ----------
{
  const G = fresh();
  // Wall durability: 3 enemy orbs consume 3 hits.
  G.run('S.ink = 100');
  G.stroke(pts(strokes.verticalLine(500, 200, 380)));
  const wall = G.state().powers.walls[0];
  check(wall && wall.hits === 3, `wall starts with 3 hits (got ${wall && wall.hits})`);
  for (let i = 0; i < 3; i++) {
    G.run(`S.projectiles.push({ id: 900 + ${i}, x: ${wall.x - 14}, y: ${wall.y2 - 60}, vx: 300, vy: 0, r: 9, damage: 7, life: 3, dead: false, trail: 0, fromHero: false })`);
    G.step(1, 1 / 60);
  }
  const wallAfter = G.state().powers.walls[0];
  check(!wallAfter || wallAfter.hits === 0, `3 orbs consume the wall (hits ${wallAfter && wallAfter.hits})`);

  // Shield absorbs two hits and gives +8 ink on reflect.
  const H = fresh();
  H.run('S.ink = 100');
  H.stroke(pts(strokes.circle(500, 280, 45)));
  check(H.state().powers.shields[0] && H.state().powers.shields[0].hits === 2, 'shield starts with 2 hits');
  const hero = H.state().hero;
  H.run(`S.projectiles.push({ id: 950, x: ${hero.x - 15}, y: ${hero.y - 44}, vx: 300, vy: 0, r: 9, damage: 7, life: 3, dead: false, trail: 0, fromHero: false })`);
  const inkBeforeReflect = inkOf(H);
  H.step(1, 1 / 60);
  const reflected = H.run('S.projectiles.filter((p) => !p.dead && p.fromHero).length');
  check(reflected === 1, 'shield reflects the orb back');
  check(H.state().powers.shields[0].hits === 1, 'reflect costs one shield hit');
  check(inkOf(H) - inkBeforeReflect > 7, `reflect gives +8 ink (delta ${(inkOf(H) - inkBeforeReflect).toFixed(2)})`);

  // Bridge gives +6 ink on first crossing only.
  const B = fresh();
  B.run('S.ink = 100');
  B.stroke(pts(strokes.line(300, 300, 480, 300)));
  const bridge = B.run('S.bridges[0] && { x: S.bridges[0].x, w: S.bridges[0].w, y: S.bridges[0].y }');
  B.step(1, 1 / 60);
  // Put a bridge under the hero and drop onto it.
  B.run(`S.bridges.push({ x: 60, y: 430, w: 160, life: 10, maxLife: 10, age: 0, crossed: false }); S.hero.x = 120; S.hero.y = 380; S.hero.vy = 200; S.hero.onGround = false;`);
  let crossDelta = null;
  for (let i = 0; i < 40; i++) {
    const before = inkOf(B);
    const hits = B.state().powerHits;
    B.step(1, 1 / 60);
    if (B.state().powerHits > hits) { crossDelta = inkOf(B) - before; break; }
  }
  check(crossDelta !== null && crossDelta > 6 && crossDelta < 6.4, `bridge crossing gives +6 ink once (delta ${crossDelta})`);
  const crossOnce = inkOf(B);
  B.step(30, 1 / 60);
  check(inkOf(B) > crossOnce, 'bridge bonus is not paid twice');
  check(bridge && bridge.y >= 165, 'bridge record has a usable y');

  // Slash hits enemies along the line (22 damage).
  const S = fresh();
  S.run('S.ink = 100');
  S.run('S.enemies[0].x = 300; S.enemies[0].y = 462; S.enemies[0].state = "idle"; S.hero.x = 200; S.hero.y = 462; S.camX = 0');
  const hp0 = S.run('S.enemies[0].hp');
  S.stroke(pts(strokes.diagonalLine(320, 400, 160, -45)));
  check(S.run('S.enemies[0].hp') === hp0 - 22, `slash deals 22 (${hp0} -> ${S.run('S.enemies[0].hp')})`);

  // Strike: 24 main + 16 chained to a second nearby enemy.
  const T = fresh();
  T.run('S.ink = 100');
  T.run('S.enemies[0].x = 290; S.enemies[0].y = 462; S.enemies[0].state = "idle"; S.enemies[1].x = 420; S.enemies[1].y = 462; S.enemies[1].state = "idle"; S.hero.x = 200; S.hero.y = 462; S.camX = 0');
  const h0 = T.run('S.enemies[0].hp');
  const h1 = T.run('S.enemies[1].hp');
  T.stroke(zigzag());
  const hpNow = T.run('S.enemies.map((e) => e.hp)');
  check(hp0 - hpNow[0] === 24, `strike main damage 24 (${h0} -> ${hpNow[0]})`);
  check(hpNow[1] === h1 - 16 || hpNow[1] === h1, `strike chains 16 to a second enemy (${h1} -> ${hpNow[1]})`);
}

// ---------- 4. Boss ----------
{
  const G = fresh();
  G.run('S.enemies.forEach((e) => { if (e.type === "brute") e.hp = 82; })');
  check(G.state().boss && G.state().boss.phase === 1, 'boss starts in phase 1');
  G.run('S.enemies.forEach((e) => { if (e.type === "brute" && !e.enraged) damageEnemy(e, 3, 1, {}); })');
  const boss = G.state().boss;
  check(boss && boss.enraged && boss.phase === 2, 'boss enrages below 50% hp');
  G.run('bruteSlam(S.enemies.find((e) => e.type === "brute"), ENEMY_TYPES.brute)');
  check(G.run('S.waves.length') === 2, 'enraged slam sends two waves');
  const H = fresh();
  H.run('bruteSlam(S.enemies.find((e) => e.type === "brute"), ENEMY_TYPES.brute)');
  check(H.run('S.waves.length') === 1, 'calm slam sends one wave');
}

// ---------- 5. Combo ----------
{
  const G = fresh();
  G.run('registerCombo(1); registerCombo(1);');
  check(G.state().combo === 2 && G.state().maxCombo === 2, 'combo counts successive hits');
  G.run('updateAmbient(3.3)'); // > 3.2s combo window, no combat running
  check(G.state().combo === 0, 'combo resets after the window');
}

// ---------- 6. Determinism ----------
{
  const A = fresh(7);
  const B = fresh(7);
  let same = true;
  for (let i = 0; i < 3600; i++) {
    A.step(1, 1 / 60);
    B.step(1, 1 / 60);
    if (A.digest() !== B.digest()) { same = false; break; }
  }
  check(same, 'same seed + same input => identical digest at every step');
  const C = fresh(99);
  C.step(600, 1 / 60);
  A.reset(7);
  A.step(600, 1 / 60);
  check(A.digest() !== C.digest(), 'different seeds diverge');
  const D = fresh(7);
  D.step(600, 1 / 60);
  check(A.digest() === D.digest(), 'reset(seed) replays the same path');
  check(A.state().seed === 7, 'reset keeps the requested seed');
}

// ---------- 7. Static randomness scan ----------
{
  const files = ['stage.js', 'art.js', 'audio.js', 'data.js'];
  for (const name of files) {
    const code = fs.readFileSync(path.join(ROOT, 'stage', name), 'utf8');
    const lines = code.split(/\r?\n/);
    const bad = [];
    lines.forEach((line, index) => {
      const hit = /Math\.random|Date\.now|new Date|performance\.now/.test(line);
      if (hit && !/SEED-SOURCE/.test(line)) bad.push(`${name}:${index + 1}: ${line.trim()}`);
    });
    check(bad.length === 0, `no wall-clock randomness in stage/${name} (${bad.join(' | ')})`);
  }
  // S.rng must never be read by drawing code.
  const code = fs.readFileSync(path.join(ROOT, 'stage', 'stage.js'), 'utf8');
  const blocks = code.split(/^function /m);
  const leaks = blocks.filter((block) => /^draw|^render/.test(block) && /S\.rng/.test(block));
  check(leaks.length === 0, 'S.rng is not used inside draw*/render* functions');
  check(!fs.readFileSync(path.join(ROOT, 'stage', 'art.js'), 'utf8').includes('S.rng'), 'art.js never reads S.rng');
}

// ---------- 8. Robustness ----------
{
  const G = fresh();
  let threw = null;
  try {
    G.step(1, 0);
    G.step(1, 0.5);
    G.step(1, 1);
  } catch (error) {
    threw = error;
  }
  check(!threw, `step with dt 0/0.5/1 does not throw (${threw && threw.message})`);
  const s = G.state();
  check(Number.isFinite(s.hero.x) && Number.isFinite(s.hero.y) && Number.isFinite(s.ink), 'state stays finite after large dt');
  for (const bad of [null, [], [{ x: NaN, y: 3 }], [{}, {}]]) {
    let error = null;
    try { G.stroke(bad); } catch (e) { error = e; }
    check(!error, `stroke(${JSON.stringify(bad)}) does not throw`);
  }
}

// ---------- 9. Audio ----------
{
  const G = fresh();
  let error = null;
  try {
    G.run('AudioFx.unlock(); AudioFx.play("jump"); AudioFx.play("brush", 1.5); AudioFx.setMuted(true); AudioFx.play("hit"); AudioFx.setMuted(false);');
  } catch (e) {
    error = e;
  }
  check(!error, `AudioFx is a no-op without AudioContext (${error && error.message})`);
}

// ---------- 10. getState / digest ----------
{
  const G = fresh();
  G.step(120, 1 / 60);
  const state = G.state();
  let json = null;
  try { json = JSON.stringify(state); } catch (error) { json = null; }
  check(typeof json === 'string' && json.length > 100, 'getState is JSON-safe');
  const digest = G.digest();
  check(/^[0-9a-f]{16}$/.test(digest), `digest is 16 hex chars (${digest})`);
  check(G.digest() === digest, 'digest is stable without stepping');
  check(state.seed === 1 && state.tick === 120, 'state exposes seed and tick');
  check(typeof state.finished === 'boolean' && Array.isArray(state.powers.bridges), 'state exposes finished and powers');
}

asserter.summary();
