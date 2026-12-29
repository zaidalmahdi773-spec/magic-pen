'use strict';

// Tests for task 16: the art port. Background layers, sprite-sheet animation
// math, code animations and the fallback to the current drawing.
const fs = require('fs');
const path = require('path');
const { loadStage } = require('./helpers/stage-harness.js');
const { makeAsserter } = require('./helpers/assert.js');

const asserter = makeAsserter('art-kit');
const check = (condition, message) => asserter.ok(condition, message);

function start() {
  const G = loadStage({ dir: 'stage-v2', search: '?seed=1' });
  G.run('progressUnlockAll()');
  G.reset(1);
  return G;
}

// A tiny fake 2D context that counts the calls the art kit makes.
const fakeCtx = `
(() => {
  const calls = { drawImage: 0, fillRect: 0, beginPath: 0, stroke: 0, restore: 0, save: 0 };
  const fn = (name) => (...args) => { calls[name] += 1; return undefined; };
  const ctx = {
    calls, save: fn('save'), restore: fn('restore'), beginPath: fn('beginPath'),
    stroke: fn('stroke'), moveTo: fn('moveTo'), lineTo: fn('lineTo'),
    fillRect: fn('fillRect'), drawImage: fn('drawImage'), translate: fn('translate'),
    scale: fn('scale'), fill: fn('fill'), arc: fn('arc'), ellipse: fn('ellipse'),
    rotate: fn('rotate'), strokeRect: fn('strokeRect'), fillText: fn('fillText'),
    createRadialGradient: () => ({ addColorStop() {} }),
    set strokeStyle(v) {}, set fillStyle(v) {}, set lineWidth(v) {},
    set globalAlpha(v) {}, set globalCompositeOperation(v) {},
  };
  return ctx;
})()`;

// ---------- 1. layers ----------
{
  const G = start();
  check(G.run('ART.layerParts.join(",")') === 'back,mid,front', 'there are three layer parts');
  check(G.run('ART.states.join(",")') === 'idle,walk,attack,hurt,death', 'there are five animation states');
  const parsed = G.run(`(() => {
    const layers = loadArtLayers({
      back: { parallax: 0.2, draw: (ctx, info) => { ctx.fillRect(info.offset, 0, 10, 10); } },
      front: { parallax: 0.9, draw: (ctx, info) => { ctx.fillRect(0, 0, 5, 5); } },
    });
    const ctx = ${fakeCtx};
    const S = { camX: 400, time: 1 };
    drawArtLayer(ctx, layers.back, S);
    const backCalls = ctx.calls.fillRect;
    drawArtLayer(ctx, layers.front, S);
    return { parts: Object.keys(layers).filter((k) => layers[k]), backCalls, frontCalls: ctx.calls.fillRect - backCalls, par: layers.back.parallax };
  })()`);
  check(parsed.parts.join(',') === 'back,front', 'a level can define any subset of layers');
  check(parsed.par === 0.2, 'the layer keeps its parallax');
  check(parsed.backCalls === 1 && parsed.frontCalls === 1, 'each layer draws once');
  check(G.run('artLayerOffset(0.5, 400)') === -200, 'the parallax offset follows the camera');
  check(G.run('drawArtLayers(' + fakeCtx + ', "mid", { camX: 0, time: 0 })') === false, 'a missing layer draws nothing');
}

// ---------- 2. sprite sheets ----------
{
  const G = start();
  check(G.run('animFrameAt({ fps: 10, frames: [2, 3, 4] }, 0.25)') === 4, 'the frame follows the clock and fps');
  check(G.run('animFrameAt({ fps: 10, frames: [7] }, 99)') === 7, 'a one-frame animation repeats');
  check(G.run('animFrameAt({}, 1)') === 0, 'an empty sheet stays on frame zero');
  const sheet = G.run(`(() => {
    const sprite = { width: 192, height: 64 };
    const ctx = ${fakeCtx};
    ctx.drawImage = () => { ctx.calls.drawImage += 1; };
    registerAnimation('demo', 'walk', { sprite, frameW: 64, frameH: 64, fps: 8, frames: [1, 2, 3] });
    const drawn = drawCharacterAnimated('demo', 'walk', ctx, { x: 10, y: 20, facing: 1, time: 0.3, scale: 1 });
    const missed = drawCharacterAnimated('demo', 'idle', ctx, { x: 0, y: 0, facing: 1, time: 0 });
    return { drawn, missed, images: ctx.calls.drawImage };
  })()`);
  check(sheet.drawn === true && sheet.images === 1, 'a sprite sheet draws one frame');
  check(sheet.missed === false, 'a state without art falls back to the old drawing');
}

// ---------- 3. code animations and the hero fallback ----------
{
  const G = start();
  const code = G.run(`(() => {
    let called = 0;
    registerAnimation('hero', 'walk', (ctx, info) => { called += 1; ctx.fillRect(info.x, info.y, 1, 1); });
    let walked = false;
    try {
      S.hero.state = 'run';
      drawHero(${fakeCtx}, S.hero, S);
      walked = called === 1;
    } catch (err) { walked = 'error: ' + err.message; }
    delete ANIMATIONS.hero;
    return { walked, after: Boolean(animationFor('hero', 'walk')) };
  })()`);
  check(code.walked === true, 'a code animation replaces the hero drawing for its state');
  check(code.after === false, 'removing the animation brings the old drawing back');
  check(G.run('heroArtState({ state: "run" })') === 'walk' && G.run('heroArtState({ state: "windup" })') === 'attack',
    'the hero states map to the five animation states');
  check(G.run('heroArtState({ state: "weird" })') === 'idle', 'an unknown state shows idle');
}

// ---------- 4. the notebook lines and the preview page ----------
{
  const G = start();
  const lines = G.run(`(() => {
    const ctx = ${fakeCtx};
    drawNotebookLines(ctx, { camX: 120, time: 0 });
    return ctx.calls.stroke;
  })()`);
  check(lines > 4, 'the notebook lines draw above the ground');
  const file = path.join(__dirname, '..', 'stage-v2', 'anim-preview.html');
  check(fs.existsSync(file), 'the animation preview page exists');
  const html = fs.readFileSync(file, 'utf8');
  check(html.includes('canvas') && html.includes('idle') && html.includes('attack') && html.includes('death'),
    'the preview page shows the five states');
  check(html.includes('ART') || html.includes('ANIMATIONS'), 'the preview page explains the art hooks');
  check(G.run('ART.notebook.alpha') > 0 && G.run('ART.notebook.alpha') < 0.2, 'the notebook lines stay faint');
}

asserter.summary();
