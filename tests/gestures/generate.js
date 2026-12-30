'use strict';

// Deterministic sample generator for tests/gestures/*.json. Each element has an
// ink, 20 correct samples and 20 wrong samples from the other elements of that
// ink. Fixed seed, no Math.random and no libraries.
// Run: node tests/gestures/generate.js
const fs = require('fs');
const path = require('path');

let state = 0x7f4a7c15;

function rand() {
  state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
  return state / 4294967296;
}

function noise(amount) {
  return (rand() * 2 - 1) * amount;
}

function round2(value) {
  return Math.round(value * 100) / 100;
}

function jitter(points, amount = 1.8) {
  return points.map(([x, y]) => [round2(x + noise(amount)), round2(y + noise(amount))]);
}

function line(x1, y1, x2, y2, count) {
  const points = [];
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0 : i / (count - 1);
    points.push([x1 + (x2 - x1) * t, y1 + (y2 - y1) * t]);
  }
  return points;
}

function circle(cx, cy, radius, count = 25) {
  const points = [];
  for (let i = 0; i < count; i++) {
    const angle = (i / (count - 1)) * Math.PI * 2;
    points.push([cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius]);
  }
  points[points.length - 1] = points[0];
  return points;
}

function zigzag(cx, cy, count = 12) {
  const points = [];
  for (let i = 0; i < count; i++) points.push([cx + (i % 2 ? 38 : -38), cy - 60 + i * 12]);
  return points;
}

function makeShield(i) {
  const radius = 44 + (i % 6) * 2;
  return jitter(circle(84, 416, radius, 25), 1.2);
}

function makeRock(i) {
  const cx = 260 + (i % 5) * 95;
  const cy = 250 + (i % 4) * 35;
  return jitter(circle(cx, cy, 44 + (i % 5) * 2, 25), 1.5);
}

function makeBridge(i) {
  const y = 278 + (i % 4) * 14;
  const x = 180 + (i % 5) * 40;
  const length = 120 + (i % 6) * 28;
  return jitter(line(x, y, x + length, y + (i % 5) - 2, 21), 1.6);
}

function makeWall(i) {
  const x = 260 + (i % 6) * 65;
  const y = 210 + (i % 5) * 22;
  const height = 92 + (i % 5) * 16;
  return jitter(line(x, y, x + (i % 3) - 1, y + height, 19), 1.5);
}

// The dummies live at x=760, y=462 with height 76, so the line crosses one.
function makeSlash(i) {
  const length = 120 + (i % 6) * 18;
  const angle = (-18 + (i % 7) * 6) * Math.PI / 180;
  const dx = Math.cos(angle) * length / 2;
  const dy = Math.sin(angle) * length / 2;
  return jitter(line(760 - dx, 420 - dy, 760 + dx, 420 + dy, 17), 1.3);
}

// A straight line of the same shape, drawn far from every target.
function makeNoTarget(i) {
  const length = 120 + (i % 6) * 18;
  const x = 200 + (i % 5) * 40;
  const y = 250 + (i % 4) * 22;
  return jitter(line(x, y, x + length, y + (i % 3) - 1, 17), 1.3);
}

function makeStrike(i) {
  return jitter(zigzag(290 + (i % 4) * 20, 330 + (i % 3) * 8, 12), 1.7);
}

// Fire (task 20): a spiral with more than 540 degrees of turn (magic ink).
function makeFire(i) {
  const cx = 320 + (i % 5) * 40;
  const cy = 300 + (i % 4) * 20;
  const points = [];
  for (let k = 0; k < 48; k++) {
    const t = k / 47;
    const a = t * Math.PI * 2 * 2.5;
    const r = 68 - 46 * t;
    points.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return jitter(points, 1.2);
}

// Black ink samples (task 08). Every one starts on the hero at (84, 416).
function makeHeal(i) {
  const radius = 44 + (i % 6) * 2;
  return jitter(circle(84, 416, radius, 25), 1.0);
}

function makePower(i) {
  const top = 300 + (i % 4) * 8;
  const right = 176 + (i % 5) * 6;
  const points = line(84, 414, 84, top, 9).concat(line(84, top, right, 412, 9).slice(1));
  return jitter(points, 1.0);
}

function makeFlow(i) {
  const points = [];
  for (let k = 0; k < 12; k++) points.push([84 + (k % 2 ? 34 : -24), 372 + (i % 3) * 6 + k * 11]);
  return jitter(points, 1.4);
}

const ELEMENTS = [
  { id: 'shield', ink: 'magic', build: makeShield },
  { id: 'rock', ink: 'magic', build: makeRock },
  { id: 'slash', ink: 'magic', build: makeSlash },
  { id: 'strike', ink: 'magic', build: makeStrike },
  { id: 'fire', ink: 'magic', build: makeFire },
  { id: 'bridge', ink: 'env', build: makeBridge },
  { id: 'wall', ink: 'env', build: makeWall },
  { id: 'heal', ink: 'self', build: makeHeal },
  { id: 'power', ink: 'self', build: makePower },
  { id: 'flow', ink: 'self', build: makeFlow },
];

const pools = {};
for (const element of ELEMENTS) {
  pools[element.id] = Array.from({ length: 20 }, (_, i) => element.build(i));
}

const dir = __dirname;
for (const element of ELEMENTS) {
  const others = ELEMENTS.filter((other) => other.ink === element.ink && other.id !== element.id);
  const wrong = [];
  let index = 0;
  while (wrong.length < 20) {
    const other = others[index % others.length];
    const sample = pools[other.id][(index * 3 + Math.floor(index / others.length)) % 20];
    wrong.push({ expected: other.id, points: sample });
    index += 1;
  }
  const file = {
    id: element.id,
    ink: element.ink,
    correct: pools[element.id].map((points) => ({ points })),
    wrong,
  };
  if (element.id === 'slash') {
    file.noTarget = Array.from({ length: 20 }, (_, i) => ({ points: makeNoTarget(i) }));
  }
  fs.writeFileSync(path.join(dir, `${element.id}.json`), JSON.stringify(file, null, 2) + '\n');
  console.log(`${element.id} (${element.ink}): ${file.correct.length} correct, ${file.wrong.length} wrong, ${(file.noTarget || []).length} no-target`);
}
