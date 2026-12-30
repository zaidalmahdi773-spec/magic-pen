'use strict';

// Shared geometry and template helpers for the full drawing dictionary (task 21).
// Loaded before dictionary.js; plain script, globals are shared.

function dictStroke(points) {
  return Array.isArray(points) ? points.map((p) => (Array.isArray(p) ? { x: p[0], y: p[1] } : { x: p.x, y: p.y })) : [];
}

function dictStrokes(strokes) {
  if (!Array.isArray(strokes) || strokes.length === 0) return [];
  const first = strokes[0];
  if (first && !Array.isArray(first) && typeof first.x === 'number') return [dictStroke(strokes)];
  return strokes.map(dictStroke).filter((s) => s.length > 0);
}

// Three variants of one template: wide/narrow, tall/short and a sheared one.
function dictVariants(template) {
  const maps = [
    (p) => [50 + (p[0] - 50) * 1.15, 50 + (p[1] - 50) * 0.85],
    (p) => [50 + (p[0] - 50) * 0.85, 50 + (p[1] - 50) * 1.2],
    (p) => [50 + (p[0] - 50) + 0.12 * (p[1] - 50), 50 + (p[1] - 50) * 0.95],
  ];
  const round = (v) => Math.round(Math.max(0, Math.min(100, v)) * 100) / 100;
  const out = [];
  for (const map of maps) {
    out.push(template.map((stroke) => stroke.map((p) => { const q = map(p); return [round(q[0]), round(q[1])]; })));
  }
  return out;
}

function dictTemplates(base) {
  const out = base.map((tpl) => tpl.map((stroke) => stroke.slice()));
  for (const tpl of base) out.push(...dictVariants(tpl));
  return out;
}

function dictChecks(checks) {
  return checks.map(([check, message]) => ({ check, message }));
}

function dictClosed(f) {
  return f.gapRatio <= 0.2 && f.metrics.length > 80;
}

function dictRightAngle(turn) {
  return turn >= 60 && turn <= 120;
}

// The sharpest single bend on a resampled path. A V has one big bend; a
// rounded arc spreads its turn over many small ones.
function dictMaxTurn(points) {
  const q = gestureResample(points);
  let best = 0;
  for (let i = 1; i < q.length - 1; i++) {
    const a = Math.atan2(q[i].y - q[i - 1].y, q[i].x - q[i - 1].x);
    const b = Math.atan2(q[i + 1].y - q[i].y, q[i + 1].x - q[i].x);
    const turn = Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))) * 180 / Math.PI;
    if (turn > best) best = turn;
  }
  return best;
}

// One turn per corner. A closed shape is sampled around the whole loop so the
// corner at the start of the stroke is counted too (a triangle has 3 corners).
function dictTurns(points, closed, minTurn = 50) {
  let q = gestureResample(points);
  if (closed && q.length > 3) {
    const a = q[0], b = q[q.length - 1];
    if (Math.hypot(a.x - b.x, a.y - b.y) <= 12) q = q.slice(0, -1);
  }
  const reach = 2;
  const n = q.length;
  if (n < reach * 2 + 1) return [];
  const found = [];
  const at = (i) => (closed ? q[(i % n + n) % n] : q[i]);
  const start = closed ? 0 : reach;
  const end = closed ? n : n - reach;
  for (let i = start; i < end; i++) {
    const p0 = at(i - reach), p1 = at(i), p2 = at(i + reach);
    const a = Math.atan2(p1.y - p0.y, p1.x - p0.x);
    const b = Math.atan2(p2.y - p1.y, p2.x - p1.x);
    const turn = Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))) * 180 / Math.PI;
    if (turn >= minTurn) found.push({ i, turn, x: p1.x, y: p1.y });
  }
  if (!found.length) return [];
  // Group neighbouring samples of the same corner and keep its sharpest point.
  const clusters = [];
  let cur = [found[0]];
  for (let k = 1; k < found.length; k++) {
    const gap = found[k].i - found[k - 1].i;
    if (gap <= reach * 2 + 1) cur.push(found[k]);
    else { clusters.push(cur); cur = [found[k]]; }
  }
  clusters.push(cur);
  if (closed && clusters.length > 1) {
    const first = clusters[0], last = clusters[clusters.length - 1];
    const wrapGap = (first[0].i + n) - last[last.length - 1].i;
    if (wrapGap <= reach * 2 + 1) {
      clusters[0] = last.concat(first);
      clusters.pop();
    }
  }
  return clusters.map((group) => group.reduce((best, t) => (t.turn > best.turn ? t : best)));
}

function dictMetrics(strokes) {
  const list = strokes.map((s) => strokeMetrics(s));
  const all = [].concat(...strokes);
  const m = strokeMetrics(all);
  const gap = Math.hypot(all[all.length - 1].x - all[0].x, all[all.length - 1].y - all[0].y);
  const gapRatio = m.length > 0 ? gap / m.length : 1;
  const area = gestureArea(all);
  const boxArea = Math.max(1, m.width * m.height);
  const closed = gapRatio <= 0.32 && m.length > 80;
  const turns = dictTurns(all, closed, 50);
  const sharp = dictTurns(all, closed, 80);
  const turn = gestureTurnStats(all);
  const backTurn = gestureTurnStats(all.slice().reverse());
  // The sharper end of the stroke: direction does not matter.
  turn.edgeShare = Math.max(turn.lastShare, backTurn.lastShare);
  return {
    raw: strokes, strokes: list, metrics: m, corners: turns.length, turns,
    sharpCorners: sharp.length, sharpTurns: sharp,
    turn, gap, gapRatio, areaRatio: area / boxArea,
    closed,
    slope: Math.atan2(Math.abs(m.height), Math.max(1, m.width)) * 180 / Math.PI,
  };
}

function dictHeroInfo(f, ctx) {
  const hero = ctx && ctx.hero ? ctx.hero : null;
  const points = f.all || [];
  const reach = typeof SELF !== 'undefined' ? SELF.reach : 56;
  let near = false;
  if (hero && points.length) {
    if (Math.hypot(f.metrics.first.x - hero.x, f.metrics.first.y - hero.y) <= reach) near = true;
    // A cross or a shape drawn over the hero can pass through him with no
    // endpoint close by: check every segment of every stroke too.
    for (const s of f.raw || []) {
      for (let i = 1; i < s.length && !near; i++) {
        if (gestureSegmentDist(hero.x, hero.y, s[i - 1].x, s[i - 1].y, s[i].x, s[i].y) <= reach) near = true;
      }
    }
  }
  return {
    hero,
    inside: Boolean(hero && points.length > 2 && gesturePointInPolygon(hero.x, hero.y, points)),
    near,
  };
}

// A small helper to write the checks: first(ink) picks strokes of an ink.
function dictInfo(strokes, context) {
  const ctx = context || {};
  const f = dictMetrics(strokes);
  f.all = [].concat(...strokes);
  f.hero = dictHeroInfo(f, ctx);
  f.strokeTurn = f.strokes.map((s) => 0);
  const res = { strokes, f, ctx };
  res.check = (fn) => Boolean(fn(strokes, f, ctx));
  return res;
}
