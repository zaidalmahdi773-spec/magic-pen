'use strict';

// Deterministic samples for the tool ink drawings (task 12): bow, hook, spring
// and fire. 20 correct and 20 wrong samples per element, fixed jitter.
// Run: node tests/gestures/generate-tool.js
const fs = require('fs');
const path = require('path');

let state = 0x51ed270b;

function rand() {
  state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
  return state / 4294967296;
}

function noise(amount) {
  return (rand() * 2 - 1) * amount;
}

function jitter(points, amount = 1.6) {
  return points.map(([x, y]) => [Math.round((x + noise(amount)) * 100) / 100, Math.round((y + noise(amount)) * 100) / 100]);
}

// A vertical bow arc: the string would join its two ends.
function makeBow(i) {
  const cx = 300 + (i % 5) * 46;
  const cy = 300 + (i % 4) * 26;
  const radius = 74 + (i % 5) * 5;
  const points = [];
  for (let k = 0; k < 21; k++) {
    const a = -0.9 + (k / 20) * 1.8;
    points.push([cx + Math.cos(a) * radius, cy + Math.sin(a) * radius]);
  }
  return jitter(points, 0.8);
}

// A straight run, then a 120 degree turn in the last quarter.
function makeHook(i) {
  const x0 = 260 + (i % 5) * 40;
  const y0 = 250 + (i % 4) * 22;
  const points = [];
  for (let k = 0; k < 14; k++) points.push([x0 + (k / 13) * 150, y0]);
  const cxc = x0 + 150;
  const cyc = y0 - 32;
  for (let k = 1; k <= 8; k++) {
    const a = Math.PI / 2 - (k / 8) * (Math.PI * 2 / 3);
    points.push([cxc + Math.cos(a) * 32, cyc + Math.sin(a) * 32]);
  }
  return jitter(points, 1.2);
}

// A tight zigzag: three corners, less than a full coil.
function makeSpring(i) {
  const cx = 300 + (i % 5) * 40;
  const y = 250 + (i % 4) * 20;
  const wide = 24 + (i % 3) * 3;
  const tall = 30 + (i % 4) * 4;
  const raw = [
    [cx - wide * 2, y], [cx - wide, y + tall], [cx, y],
    [cx + wide, y + tall], [cx + wide * 2, y],
  ];
  const points = [];
  for (let k = 0; k < raw.length - 1; k++) {
    for (let s = 0; s < 5; s++) {
      const t = s / 5;
      points.push([raw[k][0] + (raw[k + 1][0] - raw[k][0]) * t, raw[k][1] + (raw[k + 1][1] - raw[k][1]) * t]);
    }
  }
  points.push(raw[raw.length - 1]);
  return jitter(points, 0.9);
}

// A spiral with more than 540 degrees of turn.
function makeFire(i) {
  const cx = 320 + (i % 5) * 40;
  const cy = 300 + (i % 4) * 20;
  const turns = 2.5;
  const points = [];
  for (let k = 0; k < 48; k++) {
    const t = k / 47;
    const a = t * Math.PI * 2 * turns;
    const r = 68 - 46 * t;
    points.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return jitter(points, 1.2);
}

const MAKERS = { bow: makeBow, hook: makeHook, spring: makeSpring, fire: makeFire };
const NAMES = Object.keys(MAKERS);

for (const name of NAMES) {
  const correct = [];
  for (let i = 0; i < 20; i++) correct.push({ points: MAKERS[name](i) });
  const wrong = [];
  for (const other of NAMES) {
    if (other === name) continue;
    for (let i = 0; i < 20; i++) {
      if (wrong.length % 3 === 0) wrong.push({ expected: other, points: MAKERS[other](i + 40) });
      else wrong.push({ expected: other, points: MAKERS[other](i) });
    }
  }
  const file = { id: name, ink: 'tool', correct, wrong: wrong.slice(0, 20) };
  fs.writeFileSync(path.join(__dirname, `${name}.json`), JSON.stringify(file, null, 2) + '\n');
  console.log(`${name}: 20 correct, ${file.wrong.length} wrong`);
}
