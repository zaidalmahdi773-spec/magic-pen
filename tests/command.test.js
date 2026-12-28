'use strict';

// Tests for task 13: the command ink. A line from the hero marks an enemy
// first, then an element, then a point the hero walks to. The three movement
// buttons stay in charge.
const fs = require('fs');
const path = require('path');
const { loadStage } = require('./helpers/stage-harness.js');
const { makeAsserter } = require('./helpers/assert.js');

const asserter = makeAsserter('command');
const check = (condition, message) => asserter.ok(condition, message);
const DT = 1 / 60;
// Land the cast at once, so a walking enemy stays under the mark.
const settle = (G) => {
  G.run('S.casts.forEach((c) => { c.settle = 0; c.age = 0; });');
  G.step(2, DT);
};

const FILE = JSON.parse(fs.readFileSync(path.join(__dirname, 'gestures', 'command.json'), 'utf8'));
const toPoints = (pairs) => pairs.map(([x, y]) => ({ x, y }));

function linePoints(x1, y1, x2, y2, n = 20) {
  const points = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    points.push({ x: x1 + (x2 - x1) * t, y: y1 + (y2 - y1) * t });
  }
  return points;
}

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

// ---------- 1. the command confusion matrix ----------
{
  const G = level1();
  G.context.__ctx = G.run(`({ hero: { x: 84, y: 416 }, heroHp: 40, heroMaxHp: 92, camX: 0,
    enemies: [], projectiles: [], ropes: [] })`);
  G.context.__file = FILE;
  check(FILE.id === 'order' && FILE.ink === 'command', 'the sample file names the order drawing');
  check(FILE.correct.length === 20 && FILE.wrong.length === 20, '20 correct and 20 wrong samples');
  const rows = G.run(`(() => {
    const out = { ok: 0, bad: [], nullOk: 0, nullBad: [] };
    for (const s of __file.correct) {
      const info = classifyStroke(s.points.map(([x, y]) => ({ x, y })), __ctx, 'command');
      const kind = info ? info.kind : 'null';
      if (kind === 'order') out.ok += 1; else out.bad.push(kind);
    }
    for (const s of __file.wrong) {
      const info = classifyStroke(s.points.map(([x, y]) => ({ x, y })), __ctx, 'command');
      if (!info) out.nullOk += 1; else out.nullBad.push(info.kind);
    }
    return out;
  })()`);
  check(rows.ok === 20, `every order sample classifies as order (${JSON.stringify(rows.bad)})`);
  check(rows.nullOk === 20, `a line away from the hero stays unknown (${JSON.stringify(rows.nullBad)})`);
  const leaks = G.run(`__file.correct.filter((s) => {
    const info = classifyStroke(s.points.map(([x, y]) => ({ x, y })), __ctx, 'tool');
    return info && info.kind === 'order';
  }).length`);
  check(leaks === 0, 'the tool ink never returns a command order');
  check(G.run('INKS.command.color') === '#b91c1c', 'the command ink is red');
}

// ---------- 2. an enemy is the first target ----------
{
  const G = level1();
  G.run(`S.enemies = S.enemies.slice(0, 2);
    S.enemies[0].x = 420; S.enemies[0].y = 462; S.enemies[0].state = 'idle'; S.enemies[0].hp = 200;
    S.enemies[1].x = 3000; S.enemiesAlive = 2;
    S.camX = 0; S.hero.x = 200; S.hero.y = 462; S.hero.vx = 0; S.command = 'forward';`);
  const res = G.stroke(linePoints(200, 416, 420, 420, 22), { ink: 'command' });
  check(res.accepted === true, 'a line from the hero to an enemy is accepted');
  check(res.ink === 'command', 'the order spends the command ink');
  settle(G);
  check(G.run('S.order && S.order.mode') === 'attack', 'the nearest enemy becomes the order');
  check(G.run('S.order.targetId') === G.run('S.enemies[0].id'), 'the order names the enemy under the line end');
  check(G.run('S.order.mark && S.order.mark.kind') === 'enemy', 'the target carries a mark');
  check(G.run('S.toast.text.includes("هجوم")') === true, 'the order says what it does');
  const heroX = G.run('S.hero.x');
  G.step(45, DT);
  check(G.run('Math.abs(S.hero.x - S.enemies[0].x) < Math.abs(' + heroX + ' - S.enemies[0].x)') === true,
    'the hero closes on the marked enemy');
}

// ---------- 3. an element is the second target ----------
{
  const G = level2();
  G.run(`S.enemies.forEach((e) => { e.gone = true; }); S.camX = 1200; S.hero.x = 1650; S.hero.y = 462;
    S.hero.vx = 0; S.doors[0].open = false;`);
  // The door sits at x=1800; its screen x with camX 1200 is 600.
  const res = G.stroke(linePoints(450, 416, 600, 402, 22), { ink: 'command' });
  check(res.accepted === true, 'a line to a door is accepted');
  settle(G);
  check(G.run('S.doors[0].open') === true, 'the order opens the door');
  check(G.run('S.order.mark.kind') === 'door', 'the door gets a mark');
}

// ---------- 4. a plain point becomes a walk order ----------
{
  const G = level1();
  G.run(`S.enemies.forEach((e) => { e.gone = true; }); S.enemiesAlive = 0;
    S.camX = 0; S.hero.x = 200; S.hero.y = 462; S.command = 'stop';`);
  const res = G.stroke(linePoints(200, 416, 400, 300, 22), { ink: 'command' });
  check(res.accepted === true, 'a line to an empty spot is accepted');
  settle(G);
  check(G.run('S.order.mode') === 'move', 'an empty spot becomes a move order');
  check(G.run('S.order.mark.kind') === 'point', 'the spot gets a mark');
  G.step(2, DT);
  check(G.run('S.command') === 'forward', 'the hero walks toward the mark');
  G.run('S.hero.x = S.order.x - 10;');
  G.step(3, DT);
  check(G.run('S.order') === null, 'the order clears on arrival');
  check(G.run('S.command') === 'stop', 'the hero stops at the mark');
}

// ---------- 5. the mark fades and the buttons stay ----------
{
  const G = level1();
  G.run(`S.enemies = S.enemies.slice(0, 1); S.enemies[0].x = 420; S.enemies[0].y = 462;
    S.enemies[0].state = 'idle'; S.enemiesAlive = 1; S.camX = 0; S.hero.x = 200;`);
  G.stroke(linePoints(200, 416, 420, 420, 22), { ink: 'command' });
  settle(G);
  check(G.run('S.order && S.order.life') > 0, 'the order has a lifetime');
  check(G.run('S.order.mode') === 'attack', 'the enemy order is live');
  G.run('S.order.life = 0.01;');
  G.step(2, DT);
  check(G.run('S.order') === null, 'the mark fades away');
  check(G.run('S.enemies[0].state') !== 'dead', 'the order does not hurt the enemy by itself');

  // The three buttons keep working while an order is live.
  G.run(`S.hero.x = 200;`);
  G.stroke(linePoints(200, 416, 420, 420, 22), { ink: 'command' });
  settle(G);
  G.run('setCommand("stop")');
  check(G.state().command === 'stop', 'the stop button still works with an order');
  G.run('setCommand("back")');
  check(G.state().command === 'back', 'the back button still works with an order');
  check(G.run('S.order !== null'), 'a button press does not cancel the order');
}

asserter.summary();
