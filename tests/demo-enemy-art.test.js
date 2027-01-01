'use strict';

// Tests for task 11: distinct biome enemy silhouettes and visual telegraphs.
const fs = require('fs');
const path = require('path');
const { loadStage } = require('./helpers/stage-harness.js');
const { makeAsserter } = require('./helpers/assert.js');

const asserter = makeAsserter('demo-enemy-art');
const check = (condition, message) => asserter.ok(condition, message);

const SRC = fs.readFileSync(path.join(__dirname, '..', 'stage-v2', 'art-enemies.js'), 'utf8');
const G = loadStage({ dir: 'stage-v2', search: '?seed=1' });
G.run('progressUnlockAll()');
G.reset(1);
const DEMO = loadStage({ dir: 'stage-v2', search: '?campaign=demo&level=104&seed=1' });
DEMO.run('progressUnlockAll()');
DEMO.reset(1);

function capture(Game, script) {
  const ctx = Game.ctx;
  const events = [];
  const methods = ['fill', 'stroke', 'fillRect', 'fillText'];
  const originals = {};
  ctx.fillStyle = '#000000'; ctx.strokeStyle = '#000000'; ctx.globalAlpha = 1; ctx._dash = [];
  for (const name of methods) {
    originals[name] = ctx[name];
    ctx[name] = (...args) => {
      const isStroke = name === 'stroke';
      events.push({
        name,
        args,
        fill: isStroke ? '' : (typeof ctx.fillStyle === 'string' ? ctx.fillStyle : 'gradient'),
        stroke: isStroke ? (typeof ctx.strokeStyle === 'string' ? ctx.strokeStyle : 'gradient') : '',
        alpha: ctx.globalAlpha,
        dash: Array.isArray(ctx._dash) ? ctx._dash.slice() : [],
      });
      originals[name](...args);
    };
  }
  originals.arc = ctx.arc;
  ctx.arc = (...args) => {
    events.push({ name: 'arc', args, fill: '', stroke: '', alpha: ctx.globalAlpha, dash: [] });
    originals.arc(...args);
  };
  const origDash = ctx.setLineDash;
  ctx.setLineDash = (d) => { ctx._dash = Array.isArray(d) ? d.slice() : []; origDash(d); };
  try {
    Game.run(script);
  } finally {
    for (const name of methods) ctx[name] = originals[name];
    ctx.arc = originals.arc;
    ctx.setLineDash = origDash;
  }
  return events;
}

function drawSafe(spec) {
  G.sandbox.__tCtx = G.ctx;
  return capture(G, `(() => {
    S.time = 1.25; S.drawDt = 0; S.hero.x = 420; S.hero.y = WORLD.floorY; S.hero.state = 'idle';
    const spec = ${JSON.stringify(spec)};
    const kind = spec.kind && ENEMY_KIND_BY_ID[spec.kind];
    const e = Object.assign({ id: 7, type: kind ? kind.anim : 'crawler', kind: null, x: 380, y: WORLD.floorY, baseY: WORLD.floorY,
      facing: 1, hp: kind ? kind.hp : 40, maxHp: kind ? kind.hp : 40, state: 'idle', stateTime: 0.25, deadTime: 0,
      hitFlash: 0, hpBarTimer: 0, walkPhase: 0.7, vx: 0, phase: 0, enraged: false, aggro: false, gone: false, hidden: false,
      shieldHits: 0, barrierHits: 0, crownOpen: false, keeperAction: null }, spec);
    if (kind) e.type = kind.anim;
    drawEnemy(__tCtx, e, S);
  })()`);
}

// Some calls above use a global alias; keep the sandbox helper defined.
G.sandbox.__tCtx = G.ctx;

function hasColor(events, hex) {
  const needle = hex.toLowerCase();
  return events.some((e) => e.fill.toLowerCase() === needle || e.stroke.toLowerCase() === needle);
}
function countColor(events, hex) {
  const needle = hex.toLowerCase();
  return events.filter((e) => e.fill.toLowerCase() === needle || e.stroke.toLowerCase() === needle).length;
}
function hasDash(events, dash) {
  return events.some((e) => e.dash.length === dash.length && e.dash.every((v, i) => v === dash[i]));
}
function hasFeature(list, ...wanted) {
  return wanted.every((item) => list.indexOf(item) !== -1);
}

// ---------- 1. scope and deterministic source ----------
{
  check(!/Math\.random/.test(SRC), 'art-enemies uses no Math.random');
  check(!/\bDate\.now\b|\bperformance\.now\b/.test(SRC), 'art-enemies uses no wall-clock time');
  const lines = SRC.replace(/\r?\n$/, '').split(/\r?\n/).length;
  check(lines <= 600, `art-enemies stays at or under 600 lines (${lines})`);
  check(/final|const ENEMY_ART_PALETTE/.test(SRC) && /enemyArtProfile/.test(SRC), 'art-enemies defines the skin palette and profile');
}

// ---------- 2. profiles and biome variants ----------
{
  const p = G.run(`(() => {
    const base = { kind: 'crawler', type: 'crawler', tag: null, state: 'idle' };
    const f = (e, S) => enemyArtProfile(e, S || {});
    return {
      inkmage: f(Object.assign({}, base, { kind: 'inkmage', type: 'thrower', barrierHits: 3 })).features,
      inkmagePlain: f(Object.assign({}, base, { kind: 'inkmage', type: 'thrower', barrierHits: 0 })).features,
      shieldBearer: f(Object.assign({}, base, { kind: 'shieldBearer', type: 'shieldBearer' })).features,
      ironback: f(Object.assign({}, base, { kind: 'ironback', type: 'brute' })).features,
      footman: f(base).features,
      reef: f(Object.assign({}, base, { tag: 'reef' })).features,
      quillIdle: f({ kind: 'caller', type: 'thrower', state: 'idle' }).features,
      quillWind: f({ kind: 'caller', type: 'thrower', state: 'windup' }).features,
      wraith: f(Object.assign({}, base, { kind: 'wraith', tag: null })).features,
      mothHidden: f(Object.assign({}, base, { kind: 'glowmoth', type: 'flyer', hidden: true })).features,
      mothLit: f(Object.assign({}, base, { kind: 'glowmoth', type: 'flyer', hidden: false })).features,
      warden: f(Object.assign({}, base, { kind: 'warden', type: 'brute' })).features,
      wardenCrown: f(Object.assign({}, base, { kind: 'warden', type: 'brute', crownOpen: true })).features,
      wardenSlam: f(Object.assign({}, base, { kind: 'warden', type: 'brute', state: 'windup', keeperAction: 'slam' })).features,
      bruteWind: f({ kind: null, type: 'brute', state: 'windup' }).features,
      flyerWind: f({ kind: null, type: 'flyer', state: 'windup' }).features,
      palettes: {
        reef: enemyArtPalette({ kind: 'crawler', type: 'crawler', tag: 'reef' }, {}),
        footman: enemyArtPalette({ kind: 'crawler', type: 'crawler' }, {}),
        ironback: enemyArtPalette({ kind: 'ironback', type: 'brute' }, {}),
      },
    };
  })()`);
  check(hasFeature(p.inkmage, 'robedHood', 'nibStaff', 'channelRing', 'barrierShell'), 'Ink Mage profile carries hood, nib staff, channel ring and barrier shell');
  check(hasFeature(p.inkmagePlain, 'robedHood', 'nibStaff', 'channelRing') && p.inkmagePlain.indexOf('barrierShell') === -1, 'barrier shell appears only while the barrier is up');
  check(hasFeature(p.shieldBearer, 'folioTowerShield', 'frontBlock'), 'shield bearer profile carries the folio tower shield and front block');
  check(hasFeature(p.ironback, 'rivets', 'metalSheen'), 'ironback profile carries rivets and metallic sheen');
  check(hasFeature(p.footman, 'cap', 'spear'), 'Ink Footman profile has a cap and spear');
  check(hasFeature(p.reef, 'coralSpines', 'cyanEyes'), 'Reef Stalker profile has coral spines and cyan eyes');
  check(hasFeature(p.quillIdle, 'hunched', 'quill') && p.quillIdle.indexOf('firingTelegraph') === -1, 'Quill Archer is hunched with a quill');
  check(hasFeature(p.quillWind, 'firingTelegraph'), 'Quill Archer telegraphs its shot during windup');
  check(hasFeature(p.wraith, 'translucent', 'drainAura'), 'wraith profile is translucent with a drain aura');
  check(hasFeature(p.mothHidden, 'hiddenShimmer') && hasFeature(p.mothLit, 'chalkWings'), 'glowmoth shimmers when hidden and shows chalk wings when lit');
  check(hasFeature(p.warden, 'runic', 'goldTrim'), 'Keeper profile is a runic gilded construct');
  check(hasFeature(p.wardenCrown, 'crownGlow'), 'Keeper profile adds the crown glow in phase 3');
  check(hasFeature(p.wardenSlam, 'slamLanes'), 'Keeper profile adds slam lanes during a telegraphed slam');
  check(hasFeature(p.bruteWind, 'slamTelegraph') && hasFeature(p.flyerWind, 'swoopTelegraph'), 'generic brute and flyer keep their windup telegraphs');
  check(p.palettes.reef.glow === '#38f2e6' && p.palettes.reef.trim === '#ff6b57', 'Reef Stalker palette uses coral trim and cyan glow');
  check(p.palettes.footman.cloth === '#dc2626' && p.palettes.footman.back === '#7f1d1d', 'Ink Footman keeps the red ink palette');
  check(p.palettes.ironback.cloth === '#64748b' && p.palettes.ironback.trim === '#cbd5e1', 'ironback uses a steel palette');
  const theme = DEMO.run(`(() => { S.zoneIndex = 0; return { theme: enemyArtTheme(S), variant: enemyArtVariant({ type: 'crawler', kind: 'crawler', tag: null }, S) }; })()`);
  check(theme.theme === 'coral' && theme.variant === 'reef', 'crawlers in the coral chapter become Reef Stalkers');
  const mainVariant = G.run(`enemyArtVariant({ type: 'crawler', kind: 'crawler', tag: null }, S)`);
  check(mainVariant === 'footman', 'non-coral crawlers stay Ink Footmen');
}

// ---------- 3. rendered silhouettes ----------
{
  const mage = drawSafe({ kind: 'inkmage', barrierHits: 3 });
  check(hasColor(mage, '#fbbf24'), 'Ink Mage draws a gold hood trim and nib staff');
  check(hasColor(mage, '#a5b4fc') && hasColor(mage, '#818cf8'), 'Ink Mage draws the fragile barrier shell');
  const mageNoBarrier = drawSafe({ kind: 'inkmage', barrierHits: 0 });
  check(!hasColor(mageNoBarrier, '#a5b4fc'), 'Ink Mage barrier shell hides when the barrier breaks');
  const mageWind = drawSafe({ kind: 'inkmage', barrierHits: 0, state: 'windup', stateTime: 0.35 });
  check(mageWind.length > mageNoBarrier.length && hasColor(mageWind, '#c084fc'), 'Ink Mage adds a channeling ring and aim telegraph while winding up');
  check(hasDash(mageWind, [6, 6]), 'Ink Mage aim telegraph is dashed');

  const footman = drawSafe({ type: 'crawler', kind: null });
  check(hasColor(footman, '#78350f') && hasColor(footman, '#e5e7eb'), 'Ink Footman draws a spear shaft and tip');
  const reef = drawSafe({ type: 'crawler', kind: null, tag: 'reef' });
  check(hasColor(reef, '#38f2e6') && hasColor(reef, '#ff6b57'), 'Reef Stalker draws cyan eyes and coral spines');
  check(!hasColor(reef, '#78350f') && hasColor(footman, '#78350f'), 'Reef Stalker drops the footman spear');
  check(JSON.stringify(footman) !== JSON.stringify(reef), 'footman and reef silhouettes differ');

  const quillIdle = drawSafe({ type: 'thrower', kind: null, state: 'idle' });
  const quillWind = drawSafe({ type: 'thrower', kind: null, state: 'windup', stateTime: 0.3 });
  check(hasColor(quillIdle, '#fde68a') && hasColor(quillIdle, '#faf5ff'), 'Quill Archer draws its quill and pale arrowhead');
  check(hasDash(quillWind, [6, 6]) && quillWind.length > quillIdle.length + 8, 'Quill Archer firing telegraph adds a strong aim line');
  check(quillWind.some((e) => e.name === 'arc' && e.args[2] >= 14), 'Quill Archer marks the target ring during windup');

  const wraith = drawSafe({ kind: 'wraith', state: 'idle' });
  check(wraith.some((e) => e.alpha <= 0.62), 'wraith body renders translucent');
  check(wraith.some((e) => String(e.fill).indexOf('rgba(196,181,253') === 0 || String(e.stroke).indexOf('rgba(167,139,250') === 0), 'wraith draws its drain aura');

  const hidden = drawSafe({ kind: 'glowmoth', hidden: true });
  const lit = drawSafe({ kind: 'glowmoth', hidden: false });
  check(hasColor(hidden, '#fef9c3') && hidden.some((e) => e.alpha <= 0.3), 'hidden glowmoth uses a faint shimmer');
  check(hasColor(lit, '#f5f5f4') && !hasColor(lit, '#fef9c3'), 'lit glowmoth shows bright pale chalk wings');
  check(JSON.stringify(hidden) !== JSON.stringify(lit), 'hidden and lit glowmoth renders differ');

  const iron = drawSafe({ kind: 'ironback', state: 'idle' });
  check(hasColor(iron, '#94a3b8') && hasColor(iron, '#e2e8f0'), 'ironback draws steel body and bright rivets/sheen');
  check(!hasColor(iron, '#f5f5f4'), 'ironback silhouette has no horns');

  const wardenIdle = drawSafe({ kind: 'warden', state: 'idle' });
  check(hasColor(wardenIdle, '#fbbf24') && hasColor(wardenIdle, '#c4b5fd'), 'Keeper draws gilded runes on a violet body');
  const wardenCrown = drawSafe({ kind: 'warden', state: 'idle', crownOpen: true });
  check(wardenCrown.length > wardenIdle.length && hasColor(wardenCrown, '#fbbf24') && hasColor(wardenCrown, '#fef3c7'), 'phase 3 adds a floating gilded crown');
  const wardenSlam = drawSafe({ kind: 'warden', state: 'windup', stateTime: 0.3, keeperAction: 'slam' });
  check(wardenSlam.some((e) => e.name === 'fillRect') && hasColor(wardenSlam, '#f97316'), 'Keeper slam draws a clear ground lane');
  const wardenTwin = drawSafe({ kind: 'warden', state: 'windup', stateTime: 0.3, keeperAction: 'twinWave' });
  check(wardenTwin.filter((e) => e.name === 'fillRect').length >= 2, 'Keeper twin wave draws two ground lanes');
  const wardenOrbs = drawSafe({ kind: 'warden', state: 'windup', stateTime: 0.3, keeperAction: 'orbVolley' });
  check(hasDash(wardenOrbs, [8, 6]), 'Keeper projectile barrage draws dashed aim lanes');
}

// ---------- 4. shield bearer tower shield overlay ----------
{
  G.sandbox.__tCtx = G.ctx;
  const installed = DEMO.run('enemyArtInstallShieldBearer()');
  check(installed === true && DEMO.run('drawShieldBearerEnemy.__enemyArt === true'), 'the shield bearer overlay installs on the real renderer');
  check(DEMO.run('enemyArtInstallShieldBearer()') === false && DEMO.run('drawShieldBearerEnemy.__enemyArt === true'), 'the shield bearer overlay installs only once');
  check(G.run('drawShieldBearerEnemy.__enemyArt === true'), 'drawing an enemy installs the shield bearer overlay automatically');
  const drawShield = (spec) => {
    const call = capture(G, `(() => {
      S.time = 1.25;
      const spec = ${JSON.stringify(spec)};
      const e = Object.assign({ id: 3, type: 'shieldBearer', x: 380, y: WORLD.floorY, facing: 1, hp: 60, maxHp: 60,
        state: 'idle', deadTime: 0, phase: 0, shieldHits: 2, hitFlash: 0 }, spec);
      drawShieldBearerEnemy(__tCtx, e, S);
    })()`);
    return call;
  };
  const intact = drawShield({ shieldHits: 2 });
  check(hasColor(intact, '#f5ecd9') && hasColor(intact, '#b45309'), 'foliobound tower shield draws parchment and brass rim');
  check(hasColor(intact, '#fbbf24') && hasColor(intact, '#fde68a'), 'front-block chevron and pips are bright brass');
  const broken = drawShield({ shieldHits: 0 });
  check(!hasColor(broken, '#f5ecd9') && intact.length > broken.length, 'the tower shield overlay hides after the shield breaks');
}

// ---------- 5. determinism and safe frames ----------
{
  const a = drawSafe({ kind: 'inkmage', state: 'windup', stateTime: 0.3, barrierHits: 2 });
  const b = drawSafe({ kind: 'inkmage', state: 'windup', stateTime: 0.3, barrierHits: 2 });
  check(JSON.stringify(a) === JSON.stringify(b), 'same state and time gives the same draw calls');

  const kinds = [
    { kind: 'inkmage' }, { kind: 'ironback' }, { kind: 'caller' }, { kind: 'wraith' },
    { kind: 'glowmoth' }, { kind: 'warden' }, { type: 'crawler', kind: null }, { type: 'crawler', kind: null, tag: 'reef' },
  ];
  const states = ['idle', 'walk', 'windup', 'attack', 'hurt', 'dead'];
  let rendered = 0, bad = [];
  for (const base of kinds) {
    for (const state of states) {
      const events = drawSafe(Object.assign({ state, stateTime: 0.25, deadTime: 0.1 }, base));
      if (!events.length) bad.push(`${base.kind || base.type}/${state}: empty`);
      for (const e of events) {
        for (const arg of e.args) {
          if (typeof arg === 'number' && !Number.isFinite(arg)) bad.push(`${base.kind || base.type}/${state}: ${e.name}`);
        }
      }
      rendered += 1;
    }
  }
  check(rendered === 48 && bad.length === 0, `all enemy kinds render finite frames across six states (${bad.slice(0, 3).join('; ')})`);
}

asserter.summary();
