'use strict';

// Tests for task 12: the rest of the drawings. Bow with two strokes, its
// combinations, hook, spring and fire, the confusion matrix of the tool ink,
// and the gold rule. Task 20 moved fire to the magic ink and added the
// electric and burning arrows.
const fs = require('fs');
const path = require('path');
const { loadStage } = require('./helpers/stage-harness.js');
const { makeAsserter } = require('./helpers/assert.js');

const asserter = makeAsserter('tools');
const check = (condition, message) => asserter.ok(condition, message);
const DT = 1 / 60;
const DIR = path.join(__dirname, 'gestures');

const FILES = ['bow', 'hook', 'spring'];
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

// ---------- 1b. fire lives in the magic ink, before shield and rock ----------
{
  const G = stage();
  G.context.__ctx = G.run(`(${CONTEXT})`);
  check(G.run('INK_BY_KIND.fire') === 'magic', 'fire is a magic-ink drawing');
  check(G.run('DRAWINGS.fire.ink') === 'magic', 'the drawing book lists fire under the magic ink');
  const order = G.run('GESTURES.map((g) => g.id)');
  const fi = order.indexOf('fire');
  const si = order.indexOf('shield');
  const ri = order.indexOf('rock');
  check(fi >= 0 && si >= 0 && ri >= 0 && fi < si && fi < ri, `fire is classified before shield and rock (${order.join(',')})`);

  const file = sample('fire');
  check(file.id === 'fire' && file.ink === 'magic', 'the fire sample file uses the magic ink');
  check(file.correct.length === 20 && file.wrong.length === 20, 'fire has 20 correct and 20 wrong samples');
  G.context.__file = file;
  const rows = G.run(`(() => {
    const out = { ok: 0, bad: [], wrongOk: 0, wrongBad: [] };
    for (const s of __file.correct) {
      const info = classifyStroke(s.points.map(([x, y]) => ({ x, y })), __ctx, 'magic');
      const kind = info ? info.kind : 'null';
      if (kind === 'fire') out.ok += 1; else out.bad.push(kind);
    }
    for (const s of __file.wrong) {
      const info = classifyStroke(s.points.map(([x, y]) => ({ x, y })), __ctx, 'magic');
      const kind = info ? info.kind : 'null';
      if (kind === s.expected) out.wrongOk += 1; else out.wrongBad.push(s.expected + '->' + kind);
    }
    return out;
  })()`);
  check(rows.ok === 20, `fire: all 20 correct samples classify as fire (${JSON.stringify(rows.bad)})`);
  check(rows.wrongOk === 20, `fire: all 20 wrong samples keep their own element (${JSON.stringify(rows.wrongBad)})`);

  // A spiral drawn in the tool ink is not a tool drawing.
  const leaks = G.run(`__file.correct.filter((s) => {
    const info = classifyStroke(s.points.map(([x, y]) => ({ x, y })), __ctx, 'tool');
    return info && info.kind === 'fire';
  }).length`);
  check(leaks === 0, 'the tool ink never returns fire');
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
    { base: 'bow', modifier: 'fire', result: 'bowBurn' },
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

  // Bow + fire (magic ink): the burning arrow.
  const G3 = stage();
  strokePending(G3, toPoints(sample('bow').correct[0].points), 'tool');
  G3.run('selectInk("magic")');
  strokePending(G3, toPoints(sample('fire').correct[0].points), 'magic');
  G3.step(18, DT);
  check(G3.run('S.bows.length') === 1 && G3.run('S.bows[0].kind') === 'bowBurn', 'a bow plus fire gives the burning bow');
  check(G3.run('S.bows[0].gold') === true, 'the burning bow keeps the gold mark');
  G3.step(30, DT);
  const arrows = G3.run('S.arrows.map((a) => ({ burn: a.burn, chain: a.chain }))');
  check(arrows.length > 0 && arrows.every((a) => a.burn === true), 'the burning bow fires burning arrows');

  // A burning arrow lights a dry bush it passes.
  const G4 = stage();
  G4.run('S.bows = [{ x: 300, y: 410, life: 2, shots: 1, timer: 0, kind: "bowBurn", gold: true }]; S.arrows = []; S.hero.x = 200; S.hero.y = 462; S.hero.facing = 1; S.elements.push({ id: "dry", type: "flammable", x: 420, y: 462, burning: false, burnT: 0, collapsed: false, flash: 0 }); S.enemies = [];');
  G4.step(30, DT);
  check(G4.run('S.elements.find((el) => el.id === "dry").burning') === true, 'a burning arrow lights a flammable bush');

  // A plain arrow does not light it.
  const G5 = stage();
  G5.run('S.bows = [{ x: 300, y: 395, life: 2, shots: 1, timer: 0, kind: "bow", gold: true }]; S.arrows = []; S.hero.x = 200; S.hero.y = 462; S.hero.facing = 1; S.elements.push({ id: "dry", type: "flammable", x: 420, y: 462, burning: false, burnT: 0, collapsed: false, flash: 0 }); S.enemies = [];');
  G5.step(30, DT);
  check(G5.run('S.elements.find((el) => el.id === "dry").burning') === false, 'a plain arrow does not light the bush');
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
  check(G3.stroke(fire, { ink: 'magic' }).accepted === true, 'a fire stroke is accepted with the magic ink');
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
  const info = (name, ink = 'tool') => G.run(`classifyStroke(${JSON.stringify(sample(name).correct[0].points)}.map(([x, y]) => ({ x, y })), ${CONTEXT}, '${ink}')`);
  check(info('bow').gold === true, 'the bow is always gold');
  check(info('hook').gold === true, 'the hook is always gold');
  check(info('spring').gold === true, 'the spring is always gold');
  check(info('fire', 'magic').gold === false, 'the fire is coloured, not gold');
  check(info('bow').cost >= 10 && info('fire', 'magic').cost >= 10, 'every drawing costs ink');

  G.run('S.inks.tool = 100; S.inks.magic = 100; S.inks.env = 100; S.inks.command = 100; S.inks.self = 100; S.camX = 0; S.hero.x = 300; S.hero.y = 462; S.fires = [];');
  const before = G.run('S.inks.magic');
  const res = G.stroke(toPoints(sample('fire').correct[0].points), { ink: 'magic' });
  check(res.accepted === true && res.ink === 'magic', 'a fire drawing spends the magic ink');
  check(G.run('S.inks.magic') < before, 'the magic counter goes down');
  check(G.run('S.inks.tool === 100 && S.inks.env === 100 && S.inks.command === 100 && S.inks.self === 100'), 'the other inks stay untouched');
}

// ---------- 6. ink colours come from INKS alone (task 20) ----------
{
  const G = stage();
  check(G.run('INKS.magic.color') === '#7c3aed', 'magic is the purple ink');
  check(G.run('INKS.env.color') === '#e2e8f0' && G.run('INKS.env.border') === '#0f172a', 'env is shiny silver-white with a dark border');
  check(G.run('INKS.tool.color') === '#b45309', 'tool is the gold-brown ink');
  check(G.run('INKS.command.color') === '#b91c1c', 'command is crimson red');
  check(G.run('INKS.self.color') === '#0f172a', 'self is black');
  for (const id of ['magic', 'env', 'tool', 'command', 'self']) {
    const painted = G.run(`INK_BUTTONS.${id}.button.style['--ink']`);
    const glow = G.run(`INK_BUTTONS.${id}.button.style['--ink-glow']`);
    const border = G.run(`INK_BUTTONS.${id}.button.style['--ink-border']`);
    check(painted === G.run(`INKS.${id}.color`) && glow === G.run(`INKS.${id}.glow`) && border === G.run(`INKS.${id}.border`),
      `the ${id} button takes its colours from INKS`);
  }
  check(G.run('inkFor("fire").id') === 'magic' && G.run('inkFor("bow").id') === 'tool', 'inkFor maps a drawing to its ink');
  check(G.run('inkFor("bridge").color') === G.run('INKS.env.color'), 'inkFor accepts an ink id too');
  check(G.run('POWER_META.bridge.color === undefined && POWER_META.shield.color === undefined'),
    'the ghost preview has no separate ink colours');
}

asserter.summary();
