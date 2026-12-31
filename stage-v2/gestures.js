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

// How much a path turns, total and in its last quarter (task 12).
function gestureTurnStats(points) {
  const q = gestureResample(points);
  let total = 0, lastTotal = 0, net = 0;
  const cut = Math.floor(q.length * 0.75);
  for (let i = 1; i < q.length - 1; i++) {
    const a = Math.atan2(q[i].y - q[i - 1].y, q[i].x - q[i - 1].x);
    const b = Math.atan2(q[i + 1].y - q[i].y, q[i + 1].x - q[i].x);
    const signed = Math.atan2(Math.sin(b - a), Math.cos(b - a));
    const turn = Math.abs(signed);
    total += turn;
    net += signed;
    if (i >= cut) lastTotal += turn;
  }
  return {
    total: total * 180 / Math.PI,
    last: lastTotal * 180 / Math.PI,
    lastShare: total > 0 ? lastTotal / total : 0,
    // Signed winding: a spiral keeps turning one way, a zigzag cancels out.
    net: net * 180 / Math.PI,
  };
}

// The largest distance from the chord, relative to the chord length. A bow is
// curved; a hook is mostly straight.
function gestureBulge(points) {
  const first = points[0];
  const last = points[points.length - 1];
  const chord = Math.hypot(last.x - first.x, last.y - first.y);
  if (chord < 1) return 0;
  let max = 0;
  for (const pt of points) max = Math.max(max, gestureSegmentDist(pt.x, pt.y, first.x, first.y, last.x, last.y));
  return max / chord;
}

// The bow string: a nearly straight stroke whose two ends reach the arc ends.
function gestureIsBowString(points, arc) {
  if (!points || points.length < 3 || !arc || !arc.points || arc.points.length < 3) return false;
  const m = strokeMetrics(points);
  if (m.straightness < TOOL.stringStraight || m.length < 40) return false;
  const a0 = arc.points[0], a1 = arc.points[arc.points.length - 1];
  const reach = TOOL.stringReach;
  const sameOrder = Math.hypot(m.first.x - a0.x, m.first.y - a0.y) <= reach && Math.hypot(m.last.x - a1.x, m.last.y - a1.y) <= reach;
  const swapped = Math.hypot(m.first.x - a1.x, m.first.y - a1.y) <= reach && Math.hypot(m.last.x - a0.x, m.last.y - a0.y) <= reach;
  return sameOrder || swapped;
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
    drawable: (S.doors || []).some((d) => !d.open && d.drawable === true),
    stealth: Boolean(S.stealthOn),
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
    // Magic ink (task 20): fire is a spiral, checked before shield and rock so
    // its 540-degree coil is never taken for a closed circle.
    id: 'fire', ink: 'magic', label: 'نار', priority: 0,
    match(m, context) {
      const turn = gestureTurnStats(context.points);
      if (turn.total < TOOL.fireTurn) return null;
      if (Math.abs(turn.net) < TOOL.fireTurn) return null;
      return { gold: false };
    },
    cost(m) { return gestureInkCost('fire', m); },
  },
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
    // Command ink (task 13): a straight line that starts on the hero.
    id: 'order', ink: 'command', label: 'أمر', priority: 14,
    match(m, context) {
      if (m.straightness < COMMAND.straight || m.length < COMMAND.minLength) return null;
      const hero = context.hero;
      if (!hero) return null;
      if (Math.hypot(m.first.x - hero.x, m.first.y - hero.y) > COMMAND.startReach) return null;
      return { gold: false, x2: m.last.x, y2: m.last.y };
    },
    cost(m) { return gestureInkCost('order', m); },
  },
  {
    // Tool ink (task 12): spring, hook and finally the bow arc.
    id: 'spring', ink: 'tool', label: 'زنبرك', priority: 11,
    match(m, context) {
      if (gestureCountCorners(context.points) < TOOL.springMinCorners) return null;
      if (gestureTurnStats(context.points).total >= TOOL.fireTurn) return null;
      return { gold: true };
    },
    cost(m) { return gestureInkCost('spring', m); },
  },
  {
    id: 'hook', ink: 'tool', label: 'خطّاف', priority: 12,
    match(m, context) {
      const turn = gestureTurnStats(context.points);
      if (m.length < TOOL.hookMinLength) return null;
      if (turn.total < TOOL.hookTurnMin || turn.total > TOOL.hookTurnMax) return null;
      if (turn.lastShare < TOOL.hookLastShare) return null;
      if (gestureBulge(context.points) > TOOL.hookBulge) return null;
      return { gold: true, x2: m.last.x, y2: m.last.y };
    },
    cost(m) { return gestureInkCost('hook', m); },
  },
  {
    id: 'bow', ink: 'tool', label: 'قوس', priority: 13,
    match(m, context) {
      if (m.length < TOOL.bowMinLength || m.direct < TOOL.bowMinChord) return null;
      if (gestureBulge(context.points) < TOOL.bowBulge) return null;
      const turn = gestureTurnStats(context.points).total;
      if (turn < TOOL.bowTurnMin || turn > TOOL.bowTurnMax) return null;
      if (gestureIsClosed(m)) return null;
      return { gold: true };
    },
    cost(m) { return gestureInkCost('bow', m); },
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
// Elements that live only in the full dictionary (task 21). The legacy
// entries above keep their own behaviour and names.
const DICTIONARY_NEW_IDS_BASE = Object.freeze(['sword', 'glider', 'wind', 'shadow', 'door', 'direction', 'stealth']);
// Task 03: the demo turns on the $P templates for these seven core abilities.
const DEMO_P_DICTIONARY_IDS = Object.freeze(['shield', 'heart', 'plus', 'strike', 'fire', 'attack', 'surface']);
const DEMO_DICTIONARY_NEW_IDS = Object.freeze(DICTIONARY_NEW_IDS_BASE.concat(DEMO_P_DICTIONARY_IDS));
let DICTIONARY_NEW_IDS = DICTIONARY_NEW_IDS_BASE;

function gestureDemoMode() {
  return typeof CAMPAIGN !== 'undefined' && Boolean(CAMPAIGN) && CAMPAIGN.specMode === 'demo';
}

function refreshDictionaryIds() {
  DICTIONARY_NEW_IDS = gestureDemoMode() ? DEMO_DICTIONARY_NEW_IDS : DICTIONARY_NEW_IDS_BASE;
  return DICTIONARY_NEW_IDS;
}

function classifyStroke(points, context, ink) {
  if (!points || points.length < 3) return null;
  refreshDictionaryIds();
  const m = strokeMetrics(points);
  if (m.length < DRAW.minLength) return null;
  if (m.cy < DRAW.hudBand) return null;
  const ctx = context ? { ...context, points } : buildStrokeContext(points);
  const base = { points, x: m.cx, y: m.cy, length: m.length, area: m.area, perimeter: m.length };
  // Step 1-4 of the dictionary (task 21): new elements first, through $P.
  if (typeof dictionaryRecognize === 'function') {
    const found = dictionaryRecognize([points], ctx, ink || null, { fast: true });
    if (found.accepted && DICTIONARY_NEW_IDS.includes(found.element)) {
      return {
        ...base, ...found, kind: found.kind, element: found.element, ink: found.ink,
        label: found.label, cost: found.cost, gold: false, x2: m.last.x, y2: m.last.y,
      };
    }
  }
  const demoMode = gestureDemoMode();
  for (const gesture of GESTURES) {
    if (ink && gesture.ink !== ink) continue;
    // Demo: the shield is a Black Ink drawing only, never a magic one.
    if (demoMode && gesture.id === 'shield') continue;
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
