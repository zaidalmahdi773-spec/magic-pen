'use strict';

// Tests for task 12: the rest of the drawings. Bow with two strokes, its
// combinations, hook, spring and fire, the confusion matrix of the tool ink,
// and the gold rule.
const fs = require('fs');
const path = require('path');
const { loadStage } = require('./helpers/stage-harness.js');
const { makeAsserter } = require('./helpers/assert.js');

const asserter = makeAsserter('tools');
const check = (condition, message) => asserter.ok(condition, message);
const DT = 1 / 60;
const DIR = path.join(__dirname, 'gestures');

const FILES = ['bow', 'hook', 'spring', 'fire'];
const sample = (name) => JSON.parse(fs.readFileSync(path.join(DIR, `${name}.json`), 'utf8'));
const toPoints = (pairs) => pairs.map(([x, y]) => ({ x, y }));

function stage() {
  const G = loadStage({ dir: 'stage-v2', search: '?seed=1' });
  G.run('progressUnlockAll()');
  G.reset(1);
  return G;
}

// Feed a real stroke through the input path so endStroke decides what happens.
function strokePending(G, points, ink) {
  G.run(`selectInk("${ink}"); S.stroke = { points: [] };`);
  G.context.__pts = points;
  G.run('for (const pt of __pts) addStrokePoint(pt)');
  G.run('endStroke()');
}

const CONTEXT = `{
  hero: { x: 84, y: 416 }, heroHp: 40, heroMaxHp: 92, camX: 0,
  enemies: [{ x: 760, y: 462, height: 76, state: 'idle', gone: false }],
  projectiles: [], ropes: [],
}`;

// ---------- 1. the confusion matrix of the tool ink ----------
{
  const G = stage();
  G.context.__ctx = G.run(`(${CONTEXT})`);
  const misses = [];
  for (const name of FILES) {
    const file = sample(name);
    check(file.id === name && file.ink === 'tool', `${name}: file id and ink are right`);
    check(file.correct.length === 20 && file.wrong.length === 20, `${name}: 20 correct and 20 wrong samples`);
    G.context.__file = file;
    const rows = G.run(`(() => {
      const out = { ok: 0, bad: [], wrongOk: 0, wrongBad: [] };
      for (const s of __file.correct) {
        const info = classifyStroke(s.points.map(([x, y]) => ({ x, y })), __ctx, 'tool');
        const kind = info ? info.kind : 'null';
        if (kind === __file.id) out.ok += 1; else out.bad.push(kind);
      }
      for (const s of __file.wrong) {
        const info = classifyStroke(s.points.map(([x, y]) => ({ x, y })), __ctx, 'tool');
        const kind = info ? info.kind : 'null';
        if (kind === s.expected) out.wrongOk += 1; else out.wrongBad.push(s.expected + '->' + kind);
      }
      return out;
    })()`);
    check(rows.ok === 20, `${name}: all 20 correct samples classify as ${name} (${JSON.stringify(rows.bad)})`);
    check(rows.wrongOk === 20, `${name}: all 20 wrong samples keep their own element (${JSON.stringify(rows.wrongBad)})`);
    if (rows.ok !== 20 || rows.wrongOk !== 20) misses.push(name);
    // The ink filter: no tool drawing comes out of the magic ink.
    const leaks = G.run(`__file.correct.filter((s) => {
      const info = classifyStroke(s.points.map(([x, y]) => ({ x, y })), __ctx, 'magic');
      return info && info.kind === __file.id;
    }).length`);
    check(leaks === 0, `${name}: the magic ink never returns a tool drawing`);
  }
  check(misses.length === 0, 'the tool ink has no off-diagonal case');
}

// ---------- 2. a bow takes two strokes and the string completes it ----------
{
  const G = stage();
  const bow = sample('bow').correct[0].points;
  strokePending(G, toPoints(bow), 'tool');
  check(G.run('S.pendingBow !== null'), 'the bow arc stays pending after the first stroke');
  check(G.run('S.pending === null'), 'the bow arc is not a normal pending drawing');
  check(G.run('S.toast && S.toast.text.includes("قوس")') === true, 'the game asks for the string');

  // Changing the ink must not drop the pending bow (task 12).
  G.run('selectInk("magic")');
  check(G.run('S.pendingBow !== null'), 'changing the ink keeps the pending bow');
  check(G.run('selectInk("tool")') === 'tool', 'the tool ink can be selected again');

  // The string: a straight stroke joining the arc ends.
  const first = bow[0];
  const last = bow[bow.length - 1];
  const string = [];
  for (let i = 0; i <= 18; i++) {
    const t = i / 18;
    string.push({ x: first[0] + (last[0] - first[0]) * t, y: first[1] + (last[1] - first[1]) * t });
  }
  strokePending(G, string, 'tool');
  check(G.run('S.pendingBow === null'), 'the string closes the bow');
  G.step(18, DT); // the ink runs along the line before the bow is real
  check(G.run('S.bows.length') === 1, 'the bow becomes a live drawing');
  check(G.run('S.bows[0].kind') === 'bow', 'the plain bow keeps its kind');
  check(G.run('S.bows[0].shots') >= 1 && G.run('S.bows[0].shots') <= 3, 'the bow fires its three arrows over time');

  G.run('S.enemies = S.enemies.slice(0, 1); S.enemies[0].x = 300; S.enemies[0].y = 462; S.enemies[0].state = "idle"; S.enemies[0].hp = 200; S.enemies[0].maxHp = 200; S.enemiesAlive = 1;');
  const hpBefore = G.run('S.enemies[0].hp');
  G.step(90, DT);
  check(G.run('S.arrows.length') > 0 || G.run('S.enemies[0].hp') < hpBefore, 'the bow fires arrows at an enemy');
  check(G.run('S.enemies[0].hp') < hpBefore, 'an arrow damages the enemy it meets');
}

// ---------- 3. combinations from the {base, modifier, result} table ----------
{
  const G = stage();
  const table = G.run('COMBOS.map((c) => ({ base: c.base, modifier: c.modifier, result: c.result }))');
  check(JSON.stringify(table) === JSON.stringify([
    { base: 'bow', modifier: 'strike', result: 'bowStorm' },
    { base: 'bow', modifier: 'spring', result: 'bowCoil' },
  ]), 'the combination table is the documented one');

  // Bow + spring (same ink).
  const bow = toPoints(sample('bow').correct[0].points);
  strokePending(G, bow, 'tool');
  strokePending(G, toPoints(sample('spring').correct[0].points), 'tool');
  G.step(18, DT);
  check(G.run('S.bows.length') === 1 && G.run('S.bows[0].kind') === 'bowCoil', 'a bow plus a spring gives the coil bow');

  // Bow + strike (magic ink): the pending arc survives the ink change.
  const G2 = stage();
  strokePending(G2, toPoints(sample('bow').correct[0].points), 'tool');
  G2.run('selectInk("magic")');
  const zigzag = [];
  for (let i = 0; i < 14; i++) zigzag.push({ x: 300 + (i % 2 ? 40 : -40), y: 250 + i * 14 });
  strokePending(G2, zigzag, 'magic');
  G2.step(18, DT);
  check(G2.run('S.bows.length') === 1 && G2.run('S.bows[0].kind') === 'bowStorm', 'a bow plus a strike gives the storm bow');
  check(G2.run('S.bows[0].gold') === true, 'a combination keeps the gold mark');
}

// ---------- 4. hook, spring and fire act on the world ----------
{
  const G = stage();
  G.run('S.enemies = S.enemies.slice(0, 1); S.enemies[0].x = 420; S.enemies[0].y = 462; S.enemies[0].hp = 200; S.enemies[0].state = "idle"; S.enemiesAlive = 1; S.camX = 0; S.hero.x = 200; S.hero.y = 462;');
  const hook = toPoints(sample('hook').correct[0].points);
  const hookRes = G.stroke(hook, { ink: 'tool' });
  check(hookRes.accepted === true, 'a hook stroke is accepted');
  const heroStart = G.run('({ x: S.hero.x, y: S.hero.y })');
  G.step(18, DT);
  check(G.run('S.hookLine !== null'), 'the hook leaves a visible line');
  const moved = G.run(`Math.hypot(S.hero.x - ${heroStart.x}, S.hero.y - ${heroStart.y})`);
  check(moved > 20, `the hook pulls the hero toward its end (${Math.round(moved)})`);
  check(G.run('S.hookLine.life') > 0, 'the hook line lasts a moment');
  G.run('S.hero.vx = 0; S.hero.vy = 0;');

  const G2 = stage();
  const spring = toPoints(sample('spring').correct[0].points);
  check(G2.stroke(spring, { ink: 'tool' }).accepted === true, 'a spring stroke is accepted');
  G2.step(18, DT);
  check(G2.run('S.springs.length') === 1, 'the spring becomes a pad');
  const pad = G2.run('({ x: S.springs[0].x, y: S.springs[0].y })');
  G2.run(`S.hero.x = ${pad.x}; S.hero.y = ${pad.y}; S.hero.vy = 10; S.hero.onGround = true;`);
  G2.step(2, DT);
  check(G2.run('S.hero.vy') < -200, `the spring launches the hero (${Math.round(G2.run('S.hero.vy'))})`);

  const G3 = stage();
  G3.run('S.enemies = S.enemies.slice(0, 1); S.enemies[0].x = 480; S.enemies[0].y = 462; S.enemies[0].hp = 200; S.enemies[0].state = "idle"; S.enemiesAlive = 1;');
  const fire = toPoints(sample('fire').correct[0].points);
  check(G3.stroke(fire, { ink: 'tool' }).accepted === true, 'a fire stroke is accepted');
  G3.step(18, DT);
  check(G3.run('S.fires.length') === 1, 'the fire becomes a burning zone');
  G3.run('S.fires[0].x = S.enemies[0].x; S.fires[0].y = 400;');
  const hp = G3.run('S.enemies[0].hp');
  G3.step(60, DT);
  check(G3.run('S.enemies[0].hp') < hp, 'fire burns an enemy inside it');
}

// ---------- 5. gold rule and ink cost ----------
{
  const G = stage();
  const info = (name) => G.run(`classifyStroke(${JSON.stringify(sample(name).correct[0].points)}.map(([x, y]) => ({ x, y })), ${CONTEXT}, 'tool')`);
  check(info('bow').gold === true, 'the bow is always gold');
  check(info('hook').gold === true, 'the hook is always gold');
  check(info('spring').gold === true, 'the spring is always gold');
  check(info('fire').gold === false, 'the fire is coloured, not gold');
  check(info('bow').cost >= 10 && info('fire').cost >= 10, 'every tool drawing costs ink');

  G.run('S.inks.tool = 100; S.camX = 0; S.hero.x = 300; S.hero.y = 462; S.fires = [];');
  const before = G.run('S.inks.tool');
  const res = G.stroke(toPoints(sample('fire').correct[0].points), { ink: 'tool' });
  check(res.accepted === true && res.ink === 'tool', 'a tool drawing spends the tool ink');
  check(G.run('S.inks.tool') < before, 'the tool counter goes down');
  check(G.run('S.inks.magic === 100'), 'the other inks stay untouched');
}

asserter.summary();
