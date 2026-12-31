'use strict';

// Tests for task 23: sample-driven hero animation (sword combo, bow levels, glider).
const fs = require('fs');
const path = require('path');
const { loadStage } = require('./helpers/stage-harness.js');
const { makeAsserter } = require('./helpers/assert.js');

const asserter = makeAsserter('hero-anim');
const check = (condition, message) => asserter.ok(condition, message);

function start() {
  const G = loadStage({ dir: 'stage-v2', search: '?seed=1' });
  G.run('progressUnlockAll()');
  G.reset(1);
  return G;
}

const fakeCtx = `(() => {
  const calls = { fill: 0, stroke: 0, save: 0, restore: 0, arc: 0, ellipse: 0 };
  const noop = (name) => () => { if (name in calls) calls[name] += 1; };
  const ctx = { calls };
  for (const m of ['save','restore','beginPath','closePath','moveTo','lineTo','quadraticCurveTo','bezierCurveTo','arc','ellipse','fill','stroke','clip','rect','fillRect','strokeRect','translate','rotate','scale','setLineDash','fillText','createRadialGradient']) ctx[m] = noop(m);
  ctx.createRadialGradient = () => ({ addColorStop() {} });
  return ctx;
})()`;

// ---------- 1. the module is loaded and pure ----------
{
  const G = start();
  check(G.run('typeof HeroAnim === "object" && typeof HeroAnim.pose === "function" && typeof HeroAnim.draw === "function"'),
    'hero-anim.js is loaded before art-hero uses it');
  const src = fs.readFileSync(path.join(__dirname, '..', 'stage-v2', 'hero-anim.js'), 'utf8');
  check(!src.includes('Math.random'), 'the animation uses no Math.random');
  const script = fs.readFileSync(path.join(__dirname, '..', 'stage-v2', 'index.html'), 'utf8');
  const animAt = script.indexOf('hero-anim.js');
  const heroAt = script.indexOf('art-hero.js');
  check(animAt > 0 && animAt < heroAt, 'index.html loads hero-anim.js before art-hero.js');
  const idle = G.run('(() => { const p = HeroAnim.pose(S.hero, S, 0.5); return { mode: p.meta.mode, hip: p.hip.y, hasSword: Boolean(p.sword) }; })()');
  check(idle.mode === 'sword' && idle.hasSword, 'the idle pose is a sword stance');
  check(G.run('(() => { const p = HeroAnim.pose({ state: "run", runPhase: 1.2, vx: 200, vy: 0 }, S, 0.5); return p.meta.tag === "RUN" && Math.abs(p.feet.right.x) > 1; })()'),
    'the run pose moves the feet');
  check(G.run('(() => { const p = HeroAnim.pose({ state: "air", vy: 200, vx: 0 }, S, 0.5); return p.meta.tag === "AIR"; })()'), 'the air pose exists');
  check(G.run('(() => { const p = HeroAnim.pose({ state: "hurt", stateTime: 0.1 }, S, 0.5); return p.meta.tag === "HURT" && p.torso.lean < 0; })()'),
    'the hurt pose recoils');
  check(G.run('(() => { const p = HeroAnim.pose({ state: "dead", stateTime: 0.5 }, S, 0.5); return p.meta.tag === "DEAD" && p.hip.y > -20; })()'),
    'the dead pose falls to the ground');
}

// ---------- 2. sword combo adopts the sample phases ----------
{
  const G = start();
  const low = G.run('(() => { const p = HeroAnim.pose({ state: "attack", attackIndex: 0, stateTime: 0.19, x: 100, y: 462 }, S, 1); return { tag: p.meta.tag, hip: p.hip.y, sword: p.sword.angle }; })()');
  check(low.tag === 'LOW SLIDE' && low.hip > -24, 'ground hit 1 uses the low slide pose');
  const flip = G.run('(() => { const p = HeroAnim.pose({ state: "attack", attackIndex: 1, stateTime: 0.21, x: 100, y: 462 }, S, 1); return { tag: p.meta.tag, rot: p.bodyRot, lift: p.position.y }; })()');
  check(flip.tag === 'BACKFLIP CUT' && Math.abs(flip.rot) > 0.5 && flip.lift < 0, 'ground hit 2 performs the backflip cut');
  const cyc = G.run('(() => { const p = HeroAnim.pose({ state: "attack", attackIndex: 2, stateTime: 0.25, x: 100, y: 462 }, S, 1); return { tag: p.meta.tag, sx: p.scale.x, flip: p.visualFlip }; })()');
  check(cyc.tag === 'CYCLONE 360°' && cyc.sx < 1.05, 'ground hit 3 turns on the vertical axis like the cyclone sample');
  const slam = G.run('(() => { const p = HeroAnim.pose({ state: "attack", attackIndex: 3, stateTime: 0.33, x: 100, y: 462 }, S, 1); return { tag: p.meta.tag, planted: p.sword.planted }; })()');
  check(slam.tag === 'HERO KNEEL' && slam.planted === true, 'the air dive ends in the hero kneel pose');
  const special = G.run('(() => { const p = HeroAnim.pose({ state: "spin", stateTime: 0.28 }, S, 1); return { tag: p.meta.tag, sx: p.scale.x, flip: p.visualFlip }; })()');
  check(special.tag === 'CYCLONE 360°' && special.sx >= 0.34, 'the special spin uses the cyclone pose');
}

// ---------- 3. bow three levels adopts the bow sample ----------
{
  const G = start();
  const levels = G.run(`(() => {
    const out = [];
    for (const age of [0.05, 0.45, 0.85]) {
      const bow = { life: 2.4 - age, timer: 0.05, shots: 2 };
      const p = HeroAnim.pose({ state: 'idle', x: 100, y: 462, facing: 1 }, { time: 1, bows: [bow], enemies: [] }, 1);
      out.push({ mode: p.meta.mode, tag: p.meta.tag, aim: p.bow.aimAngle, pull: p.bow.drawPull });
    }
    return out;
  })()`);
  check(levels[0].mode === 'bow' && levels[0].tag === 'LOW SHOT', 'the first bow shot is the low level');
  check(levels[1].tag === 'MID SHOT' && levels[2].tag === 'HIGH SHOT', 'the second and third shots are mid and high');
  check(levels[0].aim > levels[1].aim && levels[1].aim > levels[2].aim, 'the aim rises from low to high');
  const drawPull = G.run('(() => { const bow = { life: 2.2, timer: 0.2, shots: 2 }; const p = HeroAnim.pose({ state: "idle", x: 100, y: 462, facing: 1 }, { time: 1, bows: [bow], enemies: [] }, 1); return p.bow.drawPull; })()');
  check(drawPull > 0.4, 'the bowstring is pulled while the shot charges');
  const release = G.run('(() => { const bow = { life: 2.2, timer: 0.02, shots: 2 }; const p = HeroAnim.pose({ state: "idle", x: 100, y: 462, facing: 1 }, { time: 1, bows: [bow], enemies: [] }, 1); return { arrow: p.bow.showArrow, vib: p.bow.stringVib }; })()');
  check(release.arrow === false && Math.abs(release.vib) > 0.1, 'the string snaps at release');
}

// ---------- 4. glider adopts the glider sample ----------
{
  const G = start();
  const glide = G.run('(() => { const p = HeroAnim.pose({ state: "air", vy: 10, vx: 40, x: 100, y: 300 }, { time: 1, glider: { life: 11.6 }, bows: [], enemies: [] }, 1); return { mode: p.meta.mode, deploy: p.glider.deploy, pitch: p.glider.pitch, hand: p.arms.handAng }; })()');
  check(glide.mode === 'glider' && glide.deploy > 0.8 && glide.pitch > -0.05, 'the glider canopy opens above the hero');
  check(Math.abs(glide.hand) > 1, 'the hero holds the glider bar overhead');
  const dive = G.run('(() => { const p = HeroAnim.pose({ state: "air", vy: 500, vx: 0, x: 100, y: 300 }, { time: 1, glider: { life: 11.6 }, bows: [], enemies: [] }, 1); return p.glider.pitch; })()');
  check(dive < glide.pitch - 0.1, 'a fast fall pitches the canopy down');
}

// ---------- 5. drawing returns a head anchor and does not mutate the hero ----------
{
  const G = start();
  const drawn = G.run(`(() => {
    const ctx = ${fakeCtx};
    const before = JSON.stringify({ state: S.hero.state, x: S.hero.x, y: S.hero.y, facing: S.hero.facing, stateTime: S.hero.stateTime });
    const res = drawHero(ctx, S.hero, S);
    const after = JSON.stringify({ state: S.hero.state, x: S.hero.x, y: S.hero.y, facing: S.hero.facing, stateTime: S.hero.stateTime });
    return { res, same: before === after, fills: ctx.calls.fill, strokes: ctx.calls.stroke, saves: ctx.calls.save, restores: ctx.calls.restore };
  })()`);
  check(drawn.res === undefined || drawn.res === null || typeof drawn.res === 'object', 'drawHero completes with the sample renderer');
  check(drawn.same === true, 'drawing does not change gameplay state');
  check(drawn.fills > 5 && drawn.strokes > 2 && drawn.saves === drawn.restores, 'the sample renderer draws and balances save/restore');
  const head = G.run(`(() => {
    const ctx = ${fakeCtx};
    const out = HeroAnim.draw(ctx, S.hero, S, 1, 0.5);
    return out && out.head ? { x: out.head.x, y: out.head.y, mode: out.pose.meta.mode } : null;
  })()`);
  check(head && Number.isFinite(head.x) && Number.isFinite(head.y) && head.mode === 'sword', 'drawHero returns the head anchor for the intent icon');
}

asserter.summary();
