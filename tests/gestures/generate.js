'use strict';

// Deterministic sample generator for tests/gestures/*.json. No Math.random and
// no libraries. Run: node tests/gestures/generate.js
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

function makeSlash(i) {
  const length = 120 + (i % 6) * 18;
  const angle = (-18 + (i % 7) * 6) * Math.PI / 180;
  const dx = Math.cos(angle) * length / 2;
  const dy = Math.sin(angle) * length / 2;
  return jitter(line(760 - dx, 420 - dy, 760 + dx, 420 + dy, 17), 1.3);
}

function makeStrike(i) {
  return jitter(zigzag(290 + (i % 4) * 20, 330 + (i % 3) * 8, 12), 1.7);
}

const LABELS = ['shield', 'rock', 'slash', 'bridge', 'wall', 'strike'];
const BUILDERS = { shield: makeShield, rock: makeRock, slash: makeSlash, bridge: makeBridge, wall: makeWall, strike: makeStrike };

const pools = {};
for (const label of LABELS) {
  pools[label] = Array.from({ length: 20 }, (_, i) => BUILDERS[label](i));
}

const dir = __dirname;
for (const label of LABELS) {
  const wrong = [];
  let index = 0;
  for (const other of LABELS) {
    if (other === label) continue;
    for (let k = 0; k < 4; k++) {
      wrong.push({ expected: other, points: pools[other][(index + k * 3) % 20] });
    }
    index += 1;
  }
  const file = {
    id: label,
    correct: pools[label].map((points) => ({ points })),
    wrong,
  };
  fs.writeFileSync(path.join(dir, `${label}.json`), JSON.stringify(file, null, 2) + '\n');
  console.log(`${label}: ${file.correct.length} correct, ${file.wrong.length} wrong`);
}
