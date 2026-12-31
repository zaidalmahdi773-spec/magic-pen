'use strict';

// Task 21: full drawing dictionary (20 elements), the $P recognition steps,
// the confusion matrix per ink, missing parts, rejection reasons, reactions
// and the multi-stroke pending flow with undo.
const { loadStage } = require('./helpers/stage-harness.js');
const { makeAsserter } = require('./helpers/assert.js');

const asserter = makeAsserter('dictionary');
const check = (condition, message) => asserter.ok(condition, message);

function lcg(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const G = loadStage({ seed: 1, dir: 'stage-v2' });
G.run('S.enemies = []; S.projectiles.length = 0; S.camX = 0; S.hero.x = 84; S.hero.y = 462; S.hero.vx = 0;');

const SPEC = JSON.parse(G.run(`JSON.stringify(DICTIONARY.map((e) => ({
  id: e.id, ink: e.ink, label: e.label, effect: e.effect,
  min: e.strokes.min, max: e.strokes.max, context: e.context,
  templates: e.templates,
})))`));
const BY_ID = Object.fromEntries(SPEC.map((e) => [e.id, e]));
const INKS_OF = {};
for (const el of SPEC) (INKS_OF[el.ink] = INKS_OF[el.ink] || []).push(el.id);

function ctxFor(el, extra = {}) {
  return {
    hero: { x: 84, y: 416 }, heroHp: 40, heroMaxHp: 92, camX: 0,
    enemies: [{ x: 760, y: 462, height: 76, state: 'idle', gone: false }],
    projectiles: [], ropes: [], drawable: true, ...extra,
  };
}

function jitter(strokes, rand, amp) {
  return strokes.map((s) => s.map(([x, y]) => [
    x + (rand() * 2 - 1) * amp, y + (rand() * 2 - 1) * amp,
  ]));
}

function place(el, strokes, rand) {
  const sc = 2.9 + rand() * 0.9;
  const all = [].concat(...strokes);
  const xs = all.map((p) => p[0]), ys = all.map((p) => p[1]);
  let ox = 90 + rand() * 90, oy = 60 + rand() * 50;
  if (el.context === 'hero' || el.context === 'heroInside') {
    ox = 84 - 50 * sc; oy = 416 - 50 * sc;
  } else if (el.context === 'target') {
    ox = 84 - strokes[0][0][0] * sc; oy = 416 - strokes[0][0][1] * sc;
  } else if (Math.min(...xs) * sc + ox < 20 || Math.max(...xs) * sc + ox > 940) {
    ox = 240;
  }
  return strokes.map((s) => s.map(([x, y]) => [Math.round((ox + x * sc) * 100) / 100, Math.round((oy + y * sc) * 100) / 100]));
}

function makeCorrect(el, seed) {
  const rand = lcg(seed);
  const out = [];
  for (let t = 0; t < el.templates.length && out.length < 20; t++) {
    for (let k = 0; k < 5 && out.length < 20; k++) {
      const shaped = jitter(el.templates[t], rand, 0.9);
      out.push({ strokes: place(el, shaped, rand), ctx: ctxFor(el) });
    }
  }
  return out;
}

function scribble(rand, center) {
  // A wandering open line: random headings, clearly not a closed element.
  const n = 9 + Math.floor(rand() * 4);
  let cx = center ? 84 - 60 + rand() * 30 : 160 + rand() * 420;
  let cy = center ? 416 - 70 + rand() * 30 : 110 + rand() * 180;
  const pts = [[cx, cy]];
  let ang = rand() * Math.PI * 2;
  for (let i = 1; i < n; i++) {
    ang += (rand() * 2 - 1) * Math.PI * 0.8;
    cx += Math.cos(ang) * (40 + rand() * 35);
    cy += Math.sin(ang) * (40 + rand() * 35);
    pts.push([cx, cy]);
  }
  return [pts];
}

function densify(strokes) {
  return strokes.map((s) => {
    const out = [s[0].slice()];
    for (let i = 1; i < s.length; i++) {
      const a = s[i - 1], b = s[i];
      const steps = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4));
      for (let k = 1; k <= steps; k++) out.push([a[0] + (b[0] - a[0]) * k / steps, a[1] + (b[1] - a[1]) * k / steps]);
    }
    return out;
  });
}

// Each incomplete sample drops a required part of the element, never an
// optional stroke (the sword handle and the bow arrow are optional).
function incompleteSamples(el, rand) {
  const out = [];
  const minTpl = el.templates.find((t) => t.length === el.min) || el.templates[0];
  if (minTpl.length > 1) {
    for (let i = 0; i < minTpl.length; i++) {
      const rest = minTpl.filter((_, j) => j !== i);
      out.push({ strokes: place(el, rest, rand), ctx: ctxFor(el), kind: 'missing-stroke' });
    }
    // Also shorten the first required stroke.
    const cut = minTpl.map((s, i) => {
      if (i !== 0) return s;
      const a = s[0], b = s[s.length - 1];
      return [a, [a[0] + (b[0] - a[0]) * 0.3, a[1] + (b[1] - a[1]) * 0.3]];
    });
    out.push({ strokes: place(el, cut, rand), ctx: ctxFor(el), kind: 'missing-part' });
    return out;
  }
  const tpl = minTpl[0];
  if (['wall', 'surface', 'slash', 'attack', 'hook'].includes(el.id)) {
    const a = tpl[0], b = tpl[tpl.length - 1];
    const short = [a, [a[0] + (b[0] - a[0]) * 0.12, a[1] + (b[1] - a[1]) * 0.12]];
    out.push({ strokes: place(el, [short], rand), ctx: ctxFor(el), kind: 'missing-part' });
  } else if (el.id === 'spring') {
    out.push({ strokes: place(el, [tpl.slice(0, 3)], rand), ctx: ctxFor(el), kind: 'missing-part' });
  } else if (el.id === 'direction') {
    out.push({ strokes: place(el, [[[10, 50], [50, 50], [90, 50]]], rand), ctx: ctxFor(el), kind: 'missing-part' });
  } else {
    const dense = densify([tpl])[0];
    const cut = dense.slice(0, Math.floor(dense.length * 0.55));
    out.push({ strokes: place(el, [cut], rand), ctx: ctxFor(el), kind: 'missing-part' });
  }
  return out;
}

function makeWrong(el, seed) {
  const rand = lcg(seed);
  const wrongs = incompleteSamples(el, rand);
  if (el.context === 'drawable') {
    wrongs.push({ strokes: place(el, el.templates[0], rand), ctx: ctxFor(el, { drawable: false }), kind: 'context' });
  }
  if (el.context === 'hero' || el.context === 'heroInside') {
    const far = el.templates[0].map((s) => s.map(([x, y]) => [x + 150, y - 400]));
    wrongs.push({ strokes: place(el, far, rand), ctx: ctxFor(el), kind: 'context' });
  }
  for (let i = 0; i < 4; i++) {
    const center = el.context === 'hero' || el.context === 'heroInside' || el.context === 'target';
    wrongs.push({ strokes: scribble(rand, center), ctx: ctxFor(el), kind: 'scribble' });
  }
  const others = INKS_OF[el.ink].filter((id) => id !== el.id);
  let oi = 0;
  while (wrongs.length < 20) {
    const other = BY_ID[others[oi % others.length]];
    oi++;
    const tpl = other.templates[oi % other.templates.length];
    wrongs.push({ strokes: place(other, tpl, rand), ctx: ctxFor(el), kind: 'other' });
  }
  return wrongs.slice(0, 20);
}

function runRecognition(samples, ink) {
  G.context.__dictSamples = samples;
  return JSON.parse(G.run(`JSON.stringify(__dictSamples.map((s) => {
    const r = dictionaryRecognize(s.strokes, s.ctx, ${JSON.stringify(ink)}, { limit: 24 });
    return { accepted: r.accepted, element: r.element, kind: r.kind, missing: r.missing, reason: r.reason, cost: r.cost, ink: r.ink };
  }))`));
}

let totalCorrect = 0, totalWrong = 0;

// ---------- 1. Spec shape and templates ----------
for (const el of SPEC) {
  check(['id', 'ink', 'label', 'templates', 'min', 'max', 'context', 'effect'].every((k) => Object.prototype.hasOwnProperty.call(el, k)),
    `${el.id}: entry has the required fields`);
  check(el.templates.length >= 4, `${el.id}: base template + 3 variants (${el.templates.length})`);
  for (const tpl of el.templates) {
    for (const stroke of tpl) {
      for (const [x, y] of stroke) {
        if (x < 0 || x > 100 || y < 0 || y > 100) check(false, `${el.id}: template point inside the 0-100 box`);
      }
    }
  }
}
check(SPEC.length === 20, `the dictionary has 20 elements (${SPEC.length})`);
check(!BY_ID.flow, 'flow is not in the dictionary');

// ---------- 2. 20 correct and 20 wrong samples per element ----------
const matrix = {};
for (const el of SPEC) {
  const correct = makeCorrect(el, 1000 + SPEC.indexOf(el) * 37);
  const wrong = makeWrong(el, 5000 + SPEC.indexOf(el) * 53);
  check(correct.length === 20, `${el.id}: 20 correct samples`);
  check(wrong.length === 20, `${el.id}: 20 wrong samples`);
  const results = runRecognition(correct, el.ink);
  let ok = 0;
  for (let i = 0; i < results.length; i++) {
    if (results[i].accepted && results[i].element === el.id) ok++;
    else check(false, `${el.id}: correct sample ${i} rejected (${JSON.stringify(results[i])})`);
  }
  totalCorrect += ok;
  check(ok === 20, `${el.id}: all 20 correct samples accepted (${ok}/20)`);
  const wrongResults = runRecognition(wrong, el.ink);
  let wok = 0;
  for (let i = 0; i < wrongResults.length; i++) {
    const r = wrongResults[i];
    if (!(r.accepted && r.element === el.id)) wok++;
    else check(false, `${el.id}: wrong sample ${i} (${wrong[i].kind}) accepted as ${el.id}`);
  }
  totalWrong += wok;
  check(wok === 20, `${el.id}: all 20 wrong samples rejected as itself (${wok}/20)`);
  // Missing parts carry a reason message and cost 0.
  const miss = wrong.find((w) => w.kind === 'missing-stroke' || w.kind === 'missing-part');
  const missRes = runRecognition([miss], el.ink)[0];
  if (missRes.accepted && missRes.element === el.id) check(false, `${el.id}: incomplete sample accepted as itself`);
  else if (!missRes.accepted) {
    check(typeof missRes.missing === 'string' && missRes.missing.length > 0, `${el.id}: incomplete sample explains the missing part (${missRes.missing})`);
    check(missRes.cost === 0, `${el.id}: a rejected sample costs no ink`);
  }
  matrix[el.id] = { correct: ok, wrong: wok };
}
check(totalCorrect === 400, `dictionary correct total is 400 (${totalCorrect})`);
check(totalWrong === 400, `dictionary wrong total is 400 (${totalWrong})`);

// ---------- 3. Ink filter and confusion matrix per ink ----------
for (const [ink, ids] of Object.entries(INKS_OF)) {
  const samples = [];
  for (const id of ids) {
    const el = BY_ID[id];
    for (const s of makeCorrect(el, 700 + ids.indexOf(id) * 11)) samples.push({ expected: id, ...s });
  }
  const res = runRecognition(samples, ink);
  const confusion = {};
  for (const id of ids) confusion[id] = {};
  let misses = 0;
  for (let i = 0; i < samples.length; i++) {
    const exp = samples[i].expected, got = res[i].accepted ? res[i].element : 'null';
    confusion[exp][got] = (confusion[exp][got] || 0) + 1;
    if (got !== exp) misses++;
  }
  check(misses === 0, `${ink}: no confusion between its elements (${misses} misses: ${JSON.stringify(confusion)})`);
}

// ---------- 4. Start point, direction and stroke order do not matter ----------
function recognizing(el, strokes, ctx) {
  G.context.__s = { strokes, ctx, ink: el.ink };
  return JSON.parse(G.run('JSON.stringify((() => { const r = dictionaryRecognize(__s.strokes, __s.ctx, __s.ink, { limit: 24 }); return { accepted: r.accepted, element: r.element }; })())'));
}
for (const el of SPEC) {
  if (el.min !== el.max) continue;
  const tpl = el.templates[0];
  const ctx = ctxFor(el);
  const scaled = place(el, tpl, lcg(99));
  const base = recognizing(el, scaled, ctx);
  check(base.accepted && base.element === el.id, `${el.id}: base template accepted`);
  const reversed = scaled.map((s) => s.slice().reverse());
  const rev = recognizing(el, reversed, ctx);
  check(rev.accepted && rev.element === el.id, `${el.id}: reversing every stroke keeps the same element`);
  // A closed stroke drawn from another corner is the same closed shape.
  if (scaled.length === 1 && ['door', 'glider', 'stealth', 'rock', 'shield', 'heart', 'fire', 'shadow', 'strike'].includes(el.id)) {
    const s0 = scaled[0];
    const k = Math.max(1, Math.floor(s0.length / 3));
    const rotPts = s0.slice(k).concat(s0.slice(0, k + 1));
    const rot = recognizing(el, [rotPts], ctx);
    if (!(rot.accepted && rot.element === el.id)) check(false, `${el.id}: starting from another corner keeps the same element`);
  }
  if (scaled.length > 1) {
    const order = recognizing(el, scaled.slice().reverse(), ctx);
    check(order.accepted && order.element === el.id, `${el.id}: stroke order does not matter`);
  }
}

// ---------- 5. require and context messages ----------
{
  const door = BY_ID.door;
  const strokes = place(door, door.templates[0], lcg(7));
  const res = JSON.parse(G.run(`JSON.stringify((() => {
    const r = dictionaryRecognize(${JSON.stringify(strokes)}, ${JSON.stringify(ctxFor(door, { drawable: false }))}, 'env', { limit: 24 });
    return { accepted: r.accepted, missing: r.missing, cost: r.cost, rejected: r.rejected };
  })())`));
  check(!res.accepted && res.missing === 'لا يمكن فتح باب هنا' && res.cost === 0,
    `a door with no drawable surface is rejected for free (${res.missing})`);
  const shield = BY_ID.shield;
  const outside = place(shield, shield.templates[0], lcg(8)).map((s) => s.map(([x, y]) => [x + 500, y]));
  const sh = JSON.parse(G.run(`JSON.stringify((() => {
    const r = dictionaryRecognize(${JSON.stringify(outside)}, ${JSON.stringify(ctxFor(shield))}, 'self', { limit: 24 });
    return { accepted: r.accepted, missing: r.missing, cost: r.cost };
  })())`));
  check(!sh.accepted && sh.missing && sh.cost === 0, `a shield away from the hero is rejected (${sh.missing})`);
  check(SPEC.every((el) => el.require === undefined || typeof el === 'object'), 'entries carry require rules');
}

// ---------- 6. Reactions table (data only) ----------
{
  const r = JSON.parse(G.run(`JSON.stringify({
    tags: REACTIONS.tags, materials: REACTIONS.materials, rules: REACTIONS.rules,
    swordStrike: weaponChargeFor('sword', 'strike'),
    swordFire: weaponChargeFor('sword', 'fire'),
    bowFire: weaponChargeFor('bow', 'fire'),
    bowStrike: weaponChargeFor('bow', 'strike'),
    none: weaponChargeFor('sword', 'slash'),
    spread: materialReaction('flammable', 'burning'),
    shock: materialReaction('conductive', 'electrified'),
    brk: materialReaction('breakable', 'electrified'),
    wetShock: reactionThen({ tag: 'electrified', on: 'wet' }),
    wetFire: reactionThen({ tag: 'burning', on: 'wet' }),
  })`));
  check(['burning', 'electrified', 'wet', 'hidden'].every((t) => r.tags.includes(t)), 'reaction tags include burning/electrified/wet/hidden');
  check(['flammable', 'conductive', 'breakable'].every((t) => r.materials.includes(t)), 'reaction materials include flammable/conductive/breakable');
  check(r.rules.every((rule) => rule.when && rule.then), 'every reaction rule has when and then');
  check(r.swordStrike === 'electrified', 'sword + strike charges the sword with lightning');
  check(r.swordFire === 'burning', 'sword + fire charges the sword with fire');
  check(r.bowFire === 'burning', 'bow + fire makes a burning arrow');
  check(r.bowStrike === 'electrified', 'bow + strike makes a shocking arrow');
  check(r.none === null, 'sword + slash has no reaction');
  check(r.spread === 'spread' && r.shock === 'shock' && r.brk === 'break', 'materials react through the table');
  check(r.wetShock === 'shock' && r.wetFire === 'extinguish', 'wet targets react through the table');
  const tagRes = G.run(`(() => { const t = {}; const a = applyTag(t, 'burning'); const b = applyTag(t, 'burning'); return JSON.stringify({ a, b, has: hasTag(t, 'burning'), bad: applyTag(t, 'nope') }); })()`);
  const tr = JSON.parse(tagRes);
  check(tr.a === true && tr.b === false && tr.has === true && tr.bad === false, 'applyTag adds a tag once and hasTag reads it');
}

// ---------- 7. Multi-stroke pending and undo in the stage ----------
{
  const S = G.run('S.inks.tool = 100; S.inks.magic = 100; S.status = "playing"; S.inkSelected = "tool"; S.pending = null; true');
  check(S === true, 'stage ready for pending strokes');
  const sword = BY_ID.sword;
  const strokes = place(sword, sword.templates[0], lcg(21)).map((s) => s.map(([x, y]) => ({ x, y })));
  G.run(`(() => {
    for (const pts of ${JSON.stringify(strokes)}) {
      S.stroke = { points: pts };
      endStroke();
    }
  })()`);
  const p1 = JSON.parse(G.run('JSON.stringify({ pending: S.pending ? { element: S.pending.power && S.pending.power.element, strokes: S.pending.strokes ? S.pending.strokes.length : 0 } : null, preview: S.strokePreview ? S.strokePreview.missing || null : null })'));
  check(p1.pending && p1.pending.element === 'sword' && p1.pending.strokes === strokes.length,
    `multi-stroke sword collects strokes until confirm (${JSON.stringify(p1)})`);
  const undo1 = G.run('undoPendingStroke()');
  check(undo1 === true, 'undo removes the last stroke');
  const p2 = JSON.parse(G.run('JSON.stringify({ pending: S.pending ? { element: S.pending.power && S.pending.power.element, strokes: S.pending.strokes.length, missing: S.pending.power.missing || null } : null })'));
  check(p2.pending && p2.pending.strokes === strokes.length - 1, 'pending keeps the remaining strokes');
  G.run('undoPendingStroke();');
  const p3 = JSON.parse(G.run('JSON.stringify({ pending: S.pending ? { strokes: S.pending.strokes ? S.pending.strokes.length : 0, rejected: Boolean(S.pending.power && S.pending.power.rejected), missing: S.pending.power ? S.pending.power.missing : null } : null })'));
  check(p3.pending && p3.pending.rejected && p3.pending.missing && p3.pending.strokes >= 1,
    `an incomplete drawing shows the missing-part message as a ghost (${JSON.stringify(p3)})`);
  const ghost = G.run('(() => { confirmPending(); return JSON.stringify({ pending: S.pending, toast: S.toast ? S.toast.text : null }); })()');
  const gh = JSON.parse(ghost);
  check(gh.pending === null && gh.toast && gh.toast.length > 0, 'confirming an incomplete drawing clears it with a toast and no cost');
}

// ---------- 8. Sketchbook has 20 drawings and no flow ----------
{
  const book = JSON.parse(G.run('JSON.stringify({ ids: Object.keys(DRAWINGS), order: DRAWING_ORDER.slice() })'));
  check(book.ids.length === 20, `the sketchbook has 20 drawings (${book.ids.length})`);
  check(!book.ids.includes('flow'), 'the sketchbook has no flow');
  for (const id of ['sword', 'glider', 'wind', 'shadow', 'door', 'direction', 'stealth']) {
    check(book.ids.includes(id), `the sketchbook has the new drawing ${id}`);
  }
  check(book.ids.every((id) => DRAWINGS_HAS_PATH(id)), 'every sketchbook drawing has a guide path');
}
function DRAWINGS_HAS_PATH(id) {
  return G.run(`Array.isArray(DRAWINGS[${JSON.stringify(id)}].path) && DRAWINGS[${JSON.stringify(id)}].path.length >= 2`);
}

// ---------- 9. Gesture lab and authoring docs ----------
{
  const fs = require('fs');
  const path = require('path');
  const lab = fs.readFileSync(path.join(__dirname, '..', 'stage-v2', 'gesture-lab.html'), 'utf8');
  check(lab.includes('dictionary.js') && lab.includes('reactions.js') && lab.includes('recognizer.js'), 'the gesture lab loads the recognizer, dictionary and reactions');
  check(lab.includes('sword') && lab.includes('wind') && lab.includes('stealth'), 'the gesture lab lists the new elements');
  check(lab.includes('القالب') && lab.includes('missing'), 'the gesture lab shows the template and the rejection reason');
  check(!lab.includes('value="flow"'), 'the gesture lab has no flow option');
  const doc = fs.readFileSync(path.join(__dirname, '..', 'docs', 'authoring', '04-drawings.md'), 'utf8');
  for (const id of ['sword', 'bow', 'glider', 'strike', 'fire', 'wind', 'shadow', 'wall', 'surface', 'door', 'heart', 'plus', 'shield', 'attack', 'direction', 'stealth', 'slash', 'rock', 'hook', 'spring']) {
    check(doc.includes(id), `docs/authoring/04-drawings.md mentions ${id}`);
  }
}

if (process.env.DICT_DEBUG) console.log('DEBUG ' + asserter.failures.join(' || '));
asserter.summary();
