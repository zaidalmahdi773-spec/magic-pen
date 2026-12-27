'use strict';

// Unified drawing dictionary for the free-draw stage. The registry is ordered:
// the first entry whose match() returns a result wins. match() reads only the
// measured stroke and the explicit context; it never reads S.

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

function gestureClosedGold(m) {
  return m.closedGap <= m.length * DRAW.tightClose;
}

function gestureLineGold(m) {
  return m.straightness >= DRAW.smoothness && m.direct >= DRAW.smoothMin;
}

function gestureInkCost(kind, info) {
  const closedShape = kind === 'rock' || kind === 'shield';
  const raw = closedShape
    ? (info.area || 0) * INK.areaRate
    : (info.perimeter || info.length || 0) * INK.lengthRate;
  return Math.round(clamp(raw, INK.costMin, INK.costMax));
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
// plain numbers and arrays only.
function buildStrokeContext(points) {
  if (typeof S === 'undefined' || !S || !S.hero) return { points, hero: { x: 0, y: 0 }, camX: 0, enemies: [], projectiles: [], ropes: [] };
  return {
    points,
    hero: { x: S.hero.x - S.camX, y: S.hero.y - 46 },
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

// Ordered dictionary. Each entry: id, label, priority, match(metrics, context), cost.
const GESTURES = Object.freeze([
  {
    id: 'shield', label: 'درع', priority: 1,
    match(m, context) {
      if (!gestureIsClosed(m)) return null;
      const hero = context.hero || { x: 0, y: 0 };
      const around = gesturePointInPolygon(hero.x, hero.y, context.points) ||
        Math.hypot(m.cx - hero.x, m.cy - hero.y) < DRAW.shieldNear;
      return around ? { gold: gestureClosedGold(m) } : null;
    },
    cost(m) { return gestureInkCost('shield', m); },
  },
  {
    id: 'rock', label: 'صخرة', priority: 2,
    match(m) {
      if (!gestureIsClosed(m)) return null;
      return { gold: gestureClosedGold(m) };
    },
    cost(m) { return gestureInkCost('rock', m); },
  },
  {
    id: 'slash', label: 'قطع', priority: 3,
    match(m, context) {
      if (m.straightness >= DRAW.cutStraight && m.speed >= DRAW.cutSpeed && m.direct >= DRAW.smoothMin) {
        if (gestureCrossesTarget(context.points, context, DRAW.cutReach)) {
          return {
            x1: m.first.x, y1: m.first.y, x2: m.last.x, y2: m.last.y,
            gold: m.straightness >= DRAW.smoothness,
          };
        }
      }
      return null;
    },
    cost(m) { return gestureInkCost('slash', m); },
  },
  {
    id: 'bridge', label: 'سطح صلب', priority: 4,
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
    id: 'wall', label: 'جدار', priority: 5,
    match(m) {
      if (classifyLine(m) !== 'wall') return null;
      return {
        x: m.cx, y1: m.minY, y2: m.maxY, h: m.height, w: 20,
        gold: gestureLineGold(m),
      };
    },
    cost(m) { return gestureInkCost('wall', m); },
  },
  {
    id: 'strike', label: 'صعقة', priority: 6,
    match(m) {
      if (classifyLine(m) !== 'strike') return null;
      return { gold: m.straightness >= 0.97 };
    },
    cost(m) { return gestureInkCost('strike', m); },
  },
]);

// Measure once, then ask the ordered dictionary. The context is passed in
// explicitly; when it is omitted, a snapshot is built from the live stage.
function classifyStroke(points, context) {
  if (!points || points.length < 3) return null;
  const m = strokeMetrics(points);
  if (m.length < DRAW.minLength) return null;
  if (m.cy < DRAW.hudBand) return null;
  const ctx = context ? { ...context, points } : buildStrokeContext(points);
  const base = { points, x: m.cx, y: m.cy, length: m.length, area: m.area, perimeter: m.length };
  for (const gesture of GESTURES) {
    const extra = gesture.match(m, ctx);
    if (extra) {
      const info = { ...base, ...extra, kind: gesture.id };
      info.cost = gesture.cost(m, info);
      return info;
    }
  }
  return null;
}
