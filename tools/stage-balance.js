'use strict';

// Stage balance probe: 20 seeds, once with no drawing at all and once with a
// simple delay-0.4s bot that bridges pits, shields orbs and zaps enemy groups.
// CLI: node tools/stage-balance.js [--runs 20] [--verbose]
const { loadStage } = require('../tests/helpers/stage-harness.js');

const DT = 1 / 60;
const DELAY_FRAMES = Math.round(0.4 / DT);
const MAX_SECONDS = 300;

function line(x1, y1, x2, y2, count = 21) {
  const points = [];
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    points.push({ x: x1 + (x2 - x1) * t, y: y1 + (y2 - y1) * t });
  }
  return points;
}

function circle(cx, cy, r, count = 26) {
  const points = [];
  for (let i = 0; i < count; i++) {
    const a = (i / (count - 1)) * Math.PI * 2;
    points.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
  }
  return points;
}

function zigzag(cx, cy, count = 12) {
  const points = [];
  for (let i = 0; i < count; i++) {
    points.push({ x: cx + (i % 2 ? -26 : 26), y: cy - 70 + i * 13 });
  }
  return points;
}

function runOne(seed, bot, verbose) {
  const G = loadStage({ seed });
  const queue = [];
  let frames = 0;
  let shots = 0;
  const shotKinds = { bridge: 0, shield: 0, strike: 0 };
  while (frames < MAX_SECONDS * 60) {
    const st = G.state();
    if (st.finished || st.status === 'dead') break;
    if (bot) {
      const hero = st.hero;
      const info = G.run(`({
        overPit: !hasSupportAt(S.hero.x, WORLD.floorY),
        ink: S.ink,
        orbs: S.projectiles.filter((p) => !p.fromHero && !p.dead).map((p) => ({ x: p.x, y: p.y, vx: p.vx })),
        enemies: S.enemies.filter((e) => e.state !== 'dead' && !e.gone).map((e) => ({ x: e.x, y: e.y, type: e.type })),
        camX: S.camX,
        floorY: WORLD.floorY,
      })`);
      const sx = hero.x - info.camX;
      let action = null;
      let kind = null;
      // 1) Bridge under the falling hero over a pit.
      if (info.overPit && !hero.onGround && hero.vy > 40) {
        const y = Math.min(info.floorY - 34, hero.y + 26);
        action = line(Math.max(20, sx - 70), y, Math.min(940, sx + 110), y);
        kind = 'bridge';
      }
      // 2) Reflect shield when an enemy orb is close and incoming.
      if (!action) {
        const orb = info.orbs.find((p) => Math.abs(p.x - hero.x) < 260 && Math.abs(p.y - (hero.y - 44)) < 90);
        if (orb) { action = circle(sx, Math.max(130, hero.y - 46), 46); kind = 'shield'; }
      }
      // 3) Chain zap on a group of two or more enemies near the hero.
      if (!action) {
        let best = null;
        for (const e of info.enemies) {
          if (Math.abs(e.x - hero.x) > 300) continue;
          const count = info.enemies.filter((o) => Math.hypot(o.x - e.x, o.y - e.y) < 210).length;
          if (count >= 2 && (!best || count > best.count)) best = { x: e.x, y: e.y, count };
        }
        if (best) {
          action = zigzag(best.x - info.camX, Math.max(240, best.y - 30));
          kind = 'strike';
        }
      }
      if (action) queue.push({ at: frames + DELAY_FRAMES, points: action, kind });
    }
    for (let i = queue.length - 1; i >= 0; i--) {
      if (queue[i].at === frames) {
        const result = G.stroke(queue[i].points);
        if (result.accepted) {
          shots += 1;
          if (shotKinds[queue[i].kind] !== undefined) shotKinds[queue[i].kind] += 1;
        }
        queue.splice(i, 1);
      }
    }
    G.step(1, DT);
    frames += 1;
  }
  const st = G.state();
  if (verbose) {
    console.log(`  seed ${seed}: ${st.finished ? 'won' : st.status} t=${st.time.toFixed(1)} kills=${st.kills}/${st.enemiesTotal} deaths=${st.deaths} strokes=${shots} ${JSON.stringify(shotKinds)}`);
  }
  return {
    seed,
    finished: Boolean(st.finished),
    status: st.status,
    time: Number(st.time.toFixed(2)),
    kills: st.kills,
    deaths: st.deaths,
    strokes: shots,
    shotKinds,
  };
}

function summarize(label, rows) {
  const wins = rows.filter((r) => r.finished).length;
  const avg = rows.reduce((s, r) => s + r.time, 0) / rows.length;
  const deaths = rows.reduce((s, r) => s + r.deaths, 0);
  const strokes = rows.reduce((s, r) => s + r.strokes, 0);
  console.log(`\n${label}: ${wins}/${rows.length} finished (${((wins / rows.length) * 100).toFixed(0)}%), average time ${avg.toFixed(1)}s, deaths ${deaths}, accepted strokes ${strokes}`);
  return { wins, total: rows.length, avg, deaths, strokes };
}

function main() {
  const argv = process.argv.slice(2);
  const verbose = argv.includes('--verbose');
  const runsIndex = argv.indexOf('--runs');
  const runs = runsIndex >= 0 ? Number(argv[runsIndex + 1]) || 20 : 20;
  const seeds = [];
  for (let i = 1; i <= runs; i++) seeds.push(i);

  console.log('Stage balance — 20 seeds, no drawing vs delay-0.4s bot');
  const noDraw = seeds.map((seed) => runOne(seed, false, verbose));
  const withBot = seeds.map((seed) => runOne(seed, true, verbose));
  summarize('no drawing', noDraw);
  summarize('bot (0.4s delay)', withBot);
  console.log('\nseed | no-draw      | bot');
  for (let i = 0; i < seeds.length; i++) {
    const a = noDraw[i], b = withBot[i];
    console.log(`${String(a.seed).padStart(4)} | ${(a.finished ? 'won ' : a.status.padEnd(4))} ${a.time.toFixed(1).padStart(5)}s | ${(b.finished ? 'won ' : b.status.padEnd(4))} ${b.time.toFixed(1).padStart(5)}s`);
  }
}

main();
