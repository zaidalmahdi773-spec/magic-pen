'use strict';

// Tests for task 09: deterministic 10-theme layered zone art.
const fs = require('fs');
const path = require('path');
const { loadStage } = require('./helpers/stage-harness.js');
const { makeAsserter } = require('./helpers/assert.js');

const asserter = makeAsserter('zone-art');
const check = (condition, message) => asserter.ok(condition, message);

// Recording 2D context: logs drawing calls and gradient creation counts.
const fakeCtx = `
(() => {
  const log = [];
  const counts = { linear: 0, radial: 0, pattern: 0 };
  const grad = { addColorStop() {} };
  const ctx = { log, counts };
  const nums = (a) => a.filter((x) => typeof x === 'number');
  const names = ['save', 'restore', 'beginPath', 'closePath', 'moveTo', 'lineTo',
    'arc', 'ellipse', 'quadraticCurveTo', 'fill', 'stroke', 'fillRect', 'strokeRect',
    'translate', 'rotate', 'scale', 'setLineDash'];
  for (const n of names) ctx[n] = (...a) => { log.push([n].concat(nums(a))); };
  ctx.fillStyle = '#000000';
  ctx.strokeStyle = '#000000';
  ctx.globalAlpha = 1;
  ctx.lineWidth = 1;
  ctx.lineCap = 'round';
  ctx.createLinearGradient = () => { counts.linear += 1; return grad; };
  ctx.createRadialGradient = () => { counts.radial += 1; return grad; };
  ctx.createPattern = () => { counts.pattern += 1; return {}; };
  return ctx;
})()`;

const G = loadStage({ dir: 'stage-v2', search: '?campaign=demo&level=104&seed=1' });
G.run('progressUnlockAll()');
G.reset(1);

// ---------- 1. the module and its 10 themes ----------
{
  const file = path.join(__dirname, '..', 'stage-v2', 'zone-art.js');
  check(fs.existsSync(file), 'zone-art.js exists');
  const src = fs.readFileSync(file, 'utf8');
  check(!src.includes('Math' + '.random'), 'zone-art.js has no Math.random');
  check(src.split(/\r?\n/).length <= 600, `zone-art.js stays under 600 lines (${src.split(/\r?\n/).length})`);
  const html = fs.readFileSync(path.join(__dirname, '..', 'stage-v2', 'index.html'), 'utf8');
  check(/<script\s+src="zone-art\.js"><\/script>/.test(html), 'index.html loads zone-art.js');
  check(html.indexOf('zone-art.js') < html.indexOf('art-kit.js'), 'zone-art.js loads before art-kit.js');

  const info = JSON.parse(G.run(`JSON.stringify({
    themes: ZONE_ART.themes,
    parts: ZONE_ART.parts,
    plans: ZONE_ART.plans,
    maxParticles: ZONE_ART.maxParticles,
    bubbles: ZONE_ART.coralBubbles,
    palettes: Object.keys(ZA_PAL),
  })`));
  const wanted = ['library', 'forest', 'ruins', 'boss', 'courtyard', 'bridge', 'coral', 'desert', 'aurora', 'foundry'];
  check(info.themes.length === 10 && wanted.every((t) => info.themes.includes(t)),
    'all ten themes exist');
  check(info.parts.join(',') === 'back,mid,front', 'the renderer has back, mid and front parts');
  check(info.palettes.length === 10 && wanted.every((t) => info.palettes.includes(t)),
    'every theme has a palette');
  check(info.maxParticles > 0 && info.maxParticles <= 24, 'the particle cap stays small');
  check(info.bubbles > 0 && info.bubbles <= 24, 'the coral bubble cap stays small');
  check(info.plans[103].includes('ruins') && info.plans[103].includes('aurora'), 'chapter 103 uses ruins and aurora');
  check(info.plans[104].every((t) => t === 'coral'), 'chapter 104 uses coral');
  check(info.plans[105].includes('courtyard') && info.plans[105].includes('bridge') && info.plans[105].includes('foundry'),
    'chapter 105 uses courtyard, bridge and foundry');
  check(info.plans[106].includes('boss') && info.plans[106].includes('aurora'), 'chapter 106 uses boss and aurora');
  check(G.run('zoneArtThemeFor(105, 1)') === 'bridge' && G.run('zoneArtThemeFor(106, 2)') === 'aurora',
    'zone indices map to the intended theme');
  check(G.run('zoneArtThemeFor(105, 99)') === 'foundry' && G.run('zoneArtThemeFor(999, 0)') === null,
    'zone indices clamp and unknown chapters have no theme');
}

// ---------- 2. every theme renders every part without throwing ----------
{
  const res = G.run(`(() => {
    const out = [];
    for (const theme of ZONE_ART.themes) {
      for (const part of ZONE_ART.parts) {
        const ctx = ${fakeCtx};
        let ok = false, err = null;
        try {
          ok = drawZoneArtTheme(ctx, part, theme, {
            width: 960, height: 540, time: 0.8, camX: 240,
            pools: [{ x1: 300, x2: 600, top: 400, depth: 140 }],
          });
        } catch (e) { err = String(e && e.message); }
        out.push({ theme, part, ok, calls: ctx.log.length, err });
      }
    }
    return out;
  })()`);
  const broken = res.filter((r) => !r.ok || r.err || r.calls < 3);
  check(broken.length === 0, broken.length === 0
    ? 'all ten themes render back, mid and front without throwing'
    : `broken renders: ${JSON.stringify(broken.slice(0, 3))}`);
  check(G.run('drawZoneArtTheme(' + fakeCtx + ', "back", "nope", {})') === false && G.run(
    'drawZoneArtTheme(' + fakeCtx + ', "diagonal", "library", {})') === false,
    'unknown theme or part returns false');
  check(G.run('drawZoneArtTheme(' + fakeCtx + ', "mid", "desert")') === true,
    'missing info falls back to safe defaults');
}

// ---------- 3. integration with drawArtLayers ----------
{
  const demo = JSON.parse(G.run(`(() => {
    const out = {};
    for (const part of ['back', 'mid', 'front']) {
      const ctx = ${fakeCtx};
      out[part] = { drawn: drawArtLayers(ctx, part, S), calls: ctx.log.length };
    }
    return JSON.stringify(out);
  })()`));
  check(demo.back.drawn && demo.mid.drawn && demo.front.drawn, 'demo chapters draw all three zone-art layers');
  check(demo.back.calls > 0 && demo.mid.calls > 0 && demo.front.calls > 0, 'each demo layer draws something');

  const Gc = loadStage({ dir: 'stage-v2', search: '?campaign=demo&level=103&seed=1' });
  Gc.run('progressUnlockAll()');
  Gc.reset(1);
  check(Gc.run('drawArtLayers(' + fakeCtx + ', "back", S)') === true, 'chapter 103 also uses zone art');
  const Gl = loadStage({ dir: 'stage-v2', search: '?campaign=main&level=1&seed=1' });
  Gl.run('progressUnlockAll()');
  Gl.reset(1);
  const legacy = Gl.run(`(() => ['back', 'mid', 'front'].map((part) => drawArtLayers(${fakeCtx}, part, S)))()`);
  check(legacy.every((v) => v === false), 'legacy campaigns keep their old background');

  // The real render path must survive a full frame on the coral chapter.
  let rendered = true;
  try { G.render(); } catch (e) { rendered = String(e && e.message); }
  check(rendered === true, `chapter 104 renders a full frame (${rendered})`);
}

// ---------- 4. coral underwater tint, caustics and capped bubbles ----------
{
  const coral = JSON.parse(G.run(`(() => {
    const ctx = ${fakeCtx};
    drawZoneArtTheme(ctx, 'front', 'coral', {
      width: 960, height: 540, time: 1.2, camX: 240,
      pools: [{ x1: 300, x2: 600, top: 400, depth: 140 }],
    });
    const arcs = ctx.log.filter((c) => c[0] === 'arc');
    const poolTint = ctx.log.some((c) => c[0] === 'fillRect' && c[1] === 300 && c[2] === 400 && c[3] === 300 && c[4] === 140);
    const caustic = ctx.log.filter((c) => c[0] === 'stroke').length;
    return JSON.stringify({ poolTint, bubbles: arcs.length, caustic });
  })()`));
  check(coral.poolTint, 'coral draws a cyan tint over the visible pool rect');
  check(coral.bubbles > 0 && coral.bubbles <= 18, `coral bubbles are capped (${coral.bubbles})`);
  check(coral.caustic > 2, 'coral draws caustic shafts');

  const off = G.run(`(() => {
    const ctx = ${fakeCtx};
    drawZoneArtTheme(ctx, 'front', 'coral', {
      width: 960, height: 540, time: 0.5, camX: 0,
      pools: [{ x1: 5000, x2: 5200, top: 400, depth: 140 }],
    });
    return ctx.log.some((c) => c[0] === 'fillRect' && c[1] === 5000);
  })()`);
  check(off === false, 'off screen coral pools are skipped');
}

// ---------- 5. deterministic output and cached gradients ----------
{
  const twice = G.run(`(() => {
    const a = ${fakeCtx}, b = ${fakeCtx}, c = ${fakeCtx};
    const info = { width: 960, height: 540, time: 1.5, camX: 320 };
    drawZoneArtTheme(a, 'back', 'boss', info);
    drawZoneArtTheme(c, 'back', 'boss', info);
    drawZoneArtTheme(b, 'back', 'boss', info);
    drawZoneArtTheme(b, 'back', 'boss', info);
    return { same: JSON.stringify(a.log) === JSON.stringify(c.log), linear: b.counts.linear };
  })()`);
  check(twice.same, 'the same inputs produce the same draw calls');
  check(twice.linear === 2, `static gradients are cached per context (${twice.linear} created)`);
  const diff = G.run(`(() => {
    const a = ${fakeCtx}, b = ${fakeCtx};
    drawZoneArtTheme(a, 'mid', 'foundry', { width: 960, height: 540, time: 0.2, camX: 100 });
    drawZoneArtTheme(b, 'mid', 'foundry', { width: 960, height: 540, time: 3.2, camX: 500 });
    return JSON.stringify(a.log) !== JSON.stringify(b.log);
  })()`);
  check(diff === true, 'time and camera change the animated output');
}

// ---------- 6. readability veil on every backdrop ----------
{
  const palettes = JSON.parse(G.run('JSON.stringify(ZA_PAL)'));
  const themes = Object.keys(palettes);
  check(themes.length === 10 && themes.every((t) => /^#[0-9a-f]{6}$/i.test(palettes[t].paper)),
    'every theme defines a paper veil colour');
  const veil = G.run(`(() => {
    const out = [];
    for (const theme of ZONE_ART.themes) {
      const ctx = ${fakeCtx};
      drawZoneArtTheme(ctx, 'back', theme, { width: 960, height: 540, time: 0.5, camX: 0 });
      const band = ctx.log.some((c) => c[0] === 'fillRect' && c[1] === 0 && Math.abs(c[2] - 194.4) < 0.01 && c[3] === 960 && Math.abs(c[4] - 345.6) < 0.01);
      out.push({ theme, band });
    }
    return out;
  })()`);
  check(veil.every((v) => v.band), 'every backdrop paints the readability veil over the gameplay band');
}

asserter.summary();
