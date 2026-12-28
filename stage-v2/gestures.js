'use strict';

// Unified drawing dictionary for the free-draw stage. Every entry says which
// ink it needs. The classifier looks only at the entries of the selected ink,
// in order: the first entry whose match() returns a result wins. match() reads
// only the measured stroke and the explicit context; it never reads S.

// Resample a path at a fixed step so every element sees the same spacing.
function gestureResample(p, step = 8) {
  const out = [p[0]];
  let need = step;
  for (let i = 1; i < p.length; i++) {
    let a = p[i - 1];
    const b = p[i];
    let d = Math.hypot(b.x - a.x, b.y - a.y);
    while (d >= need) {
      const t = need / d;
      a = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
      out.push(a);
      d -= need;
      need = step;
    }
    need -= d;
  }
  return out;
}

// Count sharp turns on the resampled path. A scribble has two or more corners.
function gestureCountCorners(points, minTurn = 80, reach = 3) {
  const q = gestureResample(points);
  let count = 0;
  let last = -Infinity;
  for (let i = reach; i < q.length - reach; i++) {
    const a = Math.atan2(q[i].y - q[i - reach].y, q[i].x - q[i - reach].x);
    const b = Math.atan2(q[i + reach].y - q[i].y, q[i + reach].x - q[i].x);
    const turn = Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))) * 180 / Math.PI;
    if (turn >= minTurn) {
      if (i - last > reach) count++;
      last = i;
    }
  }
  return count;
}

function gestureArea(points) {
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    area += a.x * b.y - b.x * a.y;
  }
  return Math.abs(area) * 0.5;
}

function gesturePointInPolygon(x, y, points) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[i];
    const b = points[j];
    const cross = (a.y > y) !== (b.y > y) &&
      x < ((b.x - a.x) * (y - a.y)) / ((b.y - a.y) || 1e-6) + a.x;
    if (cross) inside = !inside;
  }
  return inside;
}

function gestureSegmentDist(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const l2 = dx * dx + dy * dy;
  if (l2 === 0) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * dx + (py - y1) * dy) / l2;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

// The first live target the line passes near: enemy, enemy projectile or rope.
function gestureCrossesTarget(points, context, reach) {
  const near = (x, y) => {
    for (let i = 1; i < points.length; i++) {
      if (gestureSegmentDist(x, y, points[i - 1].x, points[i - 1].y, points[i].x, points[i].y) <= reach) return true;
    }
    return false;
  };
  for (const e of context.enemies || []) {
    if (e.gone || e.state === 'dead') continue;
    if (near(e.x - context.camX, e.y - e.height * 0.55)) return e;
  }
  for (const pr of context.projectiles || []) {
    if (!pr.dead && !pr.fromHero && near(pr.x - context.camX, pr.y)) return pr;
  }
  for (const rope of context.ropes || []) {
    if (!rope || rope.falling || rope.landed) continue;
    const bottom = rope.y - rope.r;
    for (let y = rope.ropeTop; y <= bottom + 2; y += 14) {
      if (near(rope.x - context.camX, y)) return rope;
    }
    if (near(rope.x - context.camX, bottom)) return rope;
  }
  return null;
}

function gestureIsClosed(m) {
  return m.width > DRAW.minWidth && m.height > DRAW.minHeight && m.area >= DRAW.minArea &&
    m.closedGap <= Math.max(DRAW.closeGap, m.length * DRAW.closeRatio) && m.straightness < 0.72;
}

function gestureTightClose(m) {
  return m.closedGap <= m.length * DRAW.tightClose;
}

function gestureLineGold(m) {
  return m.straightness >= DRAW.smoothness && m.direct >= DRAW.smoothMin;
}

// A black drawing acts on the hero only when it starts on him or surrounds him.
function gestureOnHero(m, context) {
  const hero = context.hero;
  if (!hero) return false;
  if (gesturePointInPolygon(hero.x, hero.y, context.points)) return true;
  return Math.hypot(m.first.x - hero.x, m.first.y - hero.y) <= SELF.reach;
}

function gestureInkCost(kind, info) {
  const closedShape = kind === 'rock' || kind === 'shield';
  const raw = closedShape
    ? (info.area || 0) * INK.areaRate
    : (info.perimeter || info.length || 0) * INK.lengthRate;
  return Math.round(Math.max(INK.costMin, Math.min(INK.costMax, raw)));
}

function strokeMetrics(points) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, length = 0;
  for (let i = 0; i < points.length; i++) {
    const pt = points[i];
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.y > maxY) maxY = pt.y;
    if (i > 0) length += Math.hypot(pt.x - points[i - 1].x, pt.y - points[i - 1].y);
  }
  const first = points[0];
  const last = points[points.length - 1];
  const direct = Math.hypot(last.x - first.x, last.y - first.y);
  const width = maxX - minX;
  const height = maxY - minY;
  const dur = first.t !== undefined && last.t !== undefined ? last.t - first.t : 0;
  return {
    minX, maxX, minY, maxY, length, direct,
    straightness: length > 0 ? direct / length : 0,
    width, height,
    area: gestureArea(points),
    closedGap: direct,
    speed: dur > 1e-4 ? length / dur : Infinity,
    slope: Math.atan2(height, Math.max(1, width)) * 180 / Math.PI,
    cx: (minX + maxX) / 2, cy: (minY + maxY) / 2,
    first, last,
  };
}

// Snapshot the live positions for the registry. The registry itself receives
// plain numbers and arrays only, so it never reads S.
function buildStrokeContext(points) {
  if (typeof S === 'undefined' || !S || !S.hero) {
    return { points, hero: { x: 0, y: 0 }, camX: 0, enemies: [], projectiles: [], ropes: [] };
  }
  return {
    points,
    hero: { x: S.hero.x - S.camX, y: S.hero.y - 46 },
    heroHp: S.hero.hp, heroMaxHp: HERO.maxHp,
    camX: S.camX,
    enemies: (S.enemies || []).map((e) => ({
      x: e.x, y: e.y, height: ENEMY_TYPES[e.type] ? ENEMY_TYPES[e.type].height : 70,
      state: e.state, gone: e.gone,
    })),
    projectiles: (S.projectiles || []).map((pr) => ({ x: pr.x, y: pr.y, dead: pr.dead, fromHero: pr.fromHero })),
    ropes: (S.ropes || []).map((rope) => ({
      x: rope.x, y: rope.y, r: rope.r, ropeTop: rope.ropeTop,
      falling: rope.falling, landed: rope.landed,
    })),
  };
}

// Ordered dictionary. Each entry: {id, ink, label, priority, match, cost}.
const GESTURES = Object.freeze([
  {
    id: 'shield', ink: 'magic', label: 'درع', priority: 1,
    match(m, context) {
      if (!gestureIsClosed(m)) return null;
      const hero = context.hero || { x: 0, y: 0 };
      if (!gesturePointInPolygon(hero.x, hero.y, context.points)) return null;
      return { gold: gestureTightClose(m) };
    },
    cost(m) { return gestureInkCost('shield', m); },
  },
  {
    id: 'rock', ink: 'magic', label: 'صخرة', priority: 2,
    match(m) {
      if (!gestureIsClosed(m)) return null;
      return { gold: gestureTightClose(m) };
    },
    cost(m) { return gestureInkCost('rock', m); },
  },
  {
    id: 'slash', ink: 'magic', label: 'قطع', priority: 3,
    match(m, context) {
      if (m.straightness < DRAW.cutStraight || m.direct < DRAW.smoothMin) return null;
      if (!gestureCrossesTarget(context.points, context, DRAW.cutReach)) {
        // The shape is right but nothing is in the way: a gray "no target"
        // ghost that costs no ink and never casts.
        return { noTarget: true, x1: m.first.x, y1: m.first.y, x2: m.last.x, y2: m.last.y };
      }
      return {
        x1: m.first.x, y1: m.first.y, x2: m.last.x, y2: m.last.y,
        gold: m.straightness >= DRAW.smoothness,
      };
    },
    cost(m) { return gestureInkCost('slash', m); },
  },
  {
    id: 'strike', ink: 'magic', label: 'صعقة', priority: 4,
    match(m, context) {
      if (gestureCountCorners(context.points) < 2 || m.length <= 86) return null;
      return { gold: m.straightness >= 0.97 };
    },
    cost(m) { return gestureInkCost('strike', m); },
  },
  {
    id: 'bridge', ink: 'env', label: 'سطح صلب', priority: 5,
    match(m) {
      if (classifyLine(m) !== 'bridge') return null;
      return {
        x: m.minX, y: m.minY, x0: m.minX, x1: m.maxX, w: m.width,
        gold: gestureLineGold(m),
      };
    },
    cost(m) { return gestureInkCost('bridge', m); },
  },
  {
    id: 'heal', ink: 'self', label: 'علاج', priority: 7,
    match(m, context) {
      if (!gestureIsClosed(m)) return null;
      const hero = context.hero;
      if (!hero || !gesturePointInPolygon(hero.x, hero.y, context.points)) return null;
      // A full health bar makes the same drawing a free "لا حاجة".
      if ((context.heroHp || 0) >= (context.heroMaxHp || Infinity)) return { noNeed: true };
      return {};
    },
    cost() { return SELF.healCost; },
  },
  {
    id: 'power', ink: 'self', label: 'قوة', priority: 8,
    match(m, context) {
      if (gestureIsClosed(m)) return null;
      if (gestureCountCorners(context.points) !== 1) return null;
      if (!gestureOnHero(m, context)) return null;
      return {};
    },
    cost() { return SELF.powerCost; },
  },
  {
    id: 'flow', ink: 'self', label: 'انسياب', priority: 9,
    match(m, context) {
      if (gestureCountCorners(context.points) < 2) return null;
      if (!gestureOnHero(m, context)) return null;
      return {};
    },
    cost() { return SELF.flowCost; },
  },
  {
    id: 'wall', ink: 'env', label: 'جدار', priority: 6,
    match(m) {
      if (classifyLine(m) !== 'wall') return null;
      return {
        x: m.cx, y1: m.minY, y2: m.maxY, h: m.height, w: 20,
        gold: gestureLineGold(m),
      };
    },
    cost(m) { return gestureInkCost('wall', m); },
  },
]);

// Measure once, then ask the entries of one ink. `ink` undefined searches every
// ink, which the lab and the tests use; the live stage always passes its ink.
function classifyStroke(points, context, ink) {
  if (!points || points.length < 3) return null;
  const m = strokeMetrics(points);
  if (m.length < DRAW.minLength) return null;
  if (m.cy < DRAW.hudBand) return null;
  const ctx = context ? { ...context, points } : buildStrokeContext(points);
  const base = { points, x: m.cx, y: m.cy, length: m.length, area: m.area, perimeter: m.length };
  for (const gesture of GESTURES) {
    if (ink && gesture.ink !== ink) continue;
    const extra = gesture.match(m, ctx);
    if (!extra) continue;
    if (extra.noTarget || extra.noNeed) {
      return { ...base, ...extra, kind: gesture.id, ink: gesture.ink, label: extra.noNeed ? 'لا حاجة' : 'لا هدف', cost: 0 };
    }
    const info = { ...base, ...extra, kind: gesture.id, ink: gesture.ink, label: gesture.label };
    info.cost = gesture.cost(m, info);
    return info;
  }
  return null;
}
