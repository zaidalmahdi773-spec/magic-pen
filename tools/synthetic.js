'use strict';

// Deterministic synthetic gesture generator for the $P recognizer tests and tools.
const CANVAS_WIDTH = 900;
const CANVAS_HEIGHT = 450;
const TWO_PI = Math.PI * 2;
const DEG = Math.PI / 180;
const SPACING_MIN = 3;
const SPACING_MAX = 6;
const JITTER_FRACTION = 0.02;
const SYNTHETIC_LABELS = ['wall', 'sword', 'shield'];

function makePrng(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomRange(rng, min, max) {
  return min + rng() * (max - min);
}

function gaussian(rng) {
  const u1 = Math.max(rng(), 1e-12);
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(TWO_PI * u2);
}

function clonePoints(points) {
  return points.map((p) => [p[0], p[1]]);
}

function reverse(points) {
  return points.slice().reverse();
}

function jitter(points, size, rng) {
  const sigma = JITTER_FRACTION * size;
  return points.map((p) => [p[0] + gaussian(rng) * sigma, p[1] + gaussian(rng) * sigma]);
}

// Walks a polyline emitting points at random 3-6 px spacing.
function samplePolyline(vertices, rng) {
  const out = [[vertices[0][0], vertices[0][1]]];
  let seg = 0;
  let segPos = 0;
  let remaining = randomRange(rng, SPACING_MIN, SPACING_MAX);
  while (seg < vertices.length - 1) {
    const a = vertices[seg];
    const b = vertices[seg + 1];
    const segLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (segLen <= 0) {
      seg++;
      segPos = 0;
      continue;
    }
    if (segPos + remaining <= segLen) {
      segPos += remaining;
      const t = segPos / segLen;
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      remaining = randomRange(rng, SPACING_MIN, SPACING_MAX);
    } else {
      remaining -= segLen - segPos;
      seg++;
      segPos = 0;
    }
  }
  const end = vertices[vertices.length - 1];
  const last = out[out.length - 1];
  if (Math.hypot(end[0] - last[0], end[1] - last[1]) > 0.5) out.push([end[0], end[1]]);
  return out;
}

function makeWall(rng, center, size) {
  const angle = randomRange(rng, -8, 8) * DEG;
  const bow = randomRange(rng, -0.05, 0.05) * size;
  const dir = [Math.sin(angle), Math.cos(angle)];
  const perp = [Math.cos(angle), -Math.sin(angle)];
  const start = [center[0] - (dir[0] * size) / 2, center[1] - (dir[1] * size) / 2];
  const curveVertices = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const along = t * size;
    const offset = bow * 4 * t * (1 - t);
    curveVertices.push([
      start[0] + dir[0] * along + perp[0] * offset,
      start[1] + dir[1] * along + perp[1] * offset,
    ]);
  }
  let points = samplePolyline(curveVertices, rng);
  points = jitter(points, size, rng);
  if (rng() < 0.5) points = reverse(points);
  return points;
}

function makeSword(rng, center, size) {
  const theta = randomRange(rng, 35, 55) * DEG; // 45 +/- 10 degrees above horizontal
  const dir = [Math.cos(theta), -Math.sin(theta)];
  const half = size / 2;
  const start = [center[0] - dir[0] * half, center[1] - dir[1] * half];
  const end = [center[0] + dir[0] * half, center[1] + dir[1] * half];
  let points = samplePolyline([start, end], rng);
  points = jitter(points, size, rng);
  if (rng() < 0.5) points = reverse(points);
  return points;
}

function makeShield(rng, center, size) {
  const aspect = randomRange(rng, 0.8, 1.25); // width / height
  const rx = (size / 2) * Math.sqrt(aspect);
  const ry = (size / 2) / Math.sqrt(aspect);
  const startAngle = rng() * TWO_PI;
  const direction = rng() < 0.5 ? 1 : -1;
  const gapFraction = randomRange(rng, -0.12, 0.12); // positive = gap, negative = overshoot
  const sweep = TWO_PI * (1 - gapFraction);
  const totalArc = sweep * ((rx + ry) / 2);
  const points = [];
  let theta = startAngle;
  let traveled = 0;
  let spacing = randomRange(rng, SPACING_MIN, SPACING_MAX);
  while (traveled < totalArc) {
    points.push([center[0] + rx * Math.cos(theta), center[1] + ry * Math.sin(theta)]);
    const speed = Math.hypot(rx * Math.sin(theta), ry * Math.cos(theta));
    if (speed <= 0) break;
    theta += (direction * spacing) / speed;
    traveled += spacing;
    spacing = randomRange(rng, SPACING_MIN, SPACING_MAX);
  }
  if (points.length < 2) points.push([center[0] + rx * Math.cos(theta), center[1] + ry * Math.sin(theta)]);
  return jitter(points, size, rng);
}

function makeSyntheticSample(label, rng) {
  const center = [randomRange(rng, 150, 750), randomRange(rng, 120, 330)];
  const size = randomRange(rng, 60, 200);
  let strokes;
  if (label === 'wall') {
    strokes = [makeWall(rng, center, size)];
  } else if (label === 'sword') {
    strokes = [makeSword(rng, center, size)];
  } else if (label === 'shield') {
    strokes = [makeShield(rng, center, size)];
  } else {
    throw new Error(`Unknown synthetic label: ${label}`);
  }
  return { label, strokes };
}

function makeScribble(rng) {
  const strokeCount = 1 + Math.floor(rng() * 3);
  const strokes = [];
  for (let s = 0; s < strokeCount; s++) {
    const region = randomRange(rng, 60, 250);
    const half = region / 2;
    const cx = randomRange(rng, 20 + half, CANVAS_WIDTH - 20 - half);
    const cy = randomRange(rng, 20 + half, CANVAS_HEIGHT - 20 - half);
    const vertexCount = 5 + Math.floor(rng() * 6);
    const vertices = [];
    let previous = null;
    for (let i = 0; i < vertexCount; i++) {
      let candidate = null;
      for (let attempt = 0; attempt < 20; attempt++) {
        const p = [cx + randomRange(rng, -half, half), cy + randomRange(rng, -half, half)];
        if (!previous || Math.hypot(p[0] - previous[0], p[1] - previous[1]) >= region * 0.15) {
          candidate = p;
          break;
        }
      }
      if (!candidate) candidate = [cx, cy];
      vertices.push(candidate);
      previous = candidate;
    }
    strokes.push(samplePolyline(vertices, rng));
  }
  return { label: 'scribble', strokes };
}

function generateSet(labels, perLabel, seed) {
  const rng = makePrng(seed);
  const samples = [];
  for (const label of labels) {
    for (let i = 0; i < perLabel; i++) {
      samples.push(makeSyntheticSample(label, rng));
    }
  }
  return samples;
}

module.exports = {
  CANVAS_WIDTH,
  CANVAS_HEIGHT,
  SYNTHETIC_LABELS,
  makePrng,
  makeSyntheticSample,
  makeScribble,
  generateSet,
};
