'use strict';

// Deterministic stroke point builders: 21 points means pointerdown + 20 pointermove + pointerup.
const STROKE_POINTS = 21;

function line(x1, y1, x2, y2, count = STROKE_POINTS) {
  const points = [];
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0 : i / (count - 1);
    points.push([x1 + (x2 - x1) * t, y1 + (y2 - y1) * t]);
  }
  return points;
}

function verticalLine(x, y1, y2, count = STROKE_POINTS) {
  return line(x, y1, x, y2, count);
}

function diagonalLine(centerX, centerY, length, angleDeg, count = STROKE_POINTS) {
  const angle = (angleDeg * Math.PI) / 180;
  const dx = (Math.cos(angle) * length) / 2;
  const dy = (Math.sin(angle) * length) / 2;
  return line(centerX - dx, centerY - dy, centerX + dx, centerY + dy, count);
}

function circle(cx, cy, radius, count = STROKE_POINTS) {
  const points = [];
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0 : i / (count - 1);
    const angle = t * Math.PI * 2;
    points.push([cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)]);
  }
  return points;
}

// Fixed deterministic LCG scribble (seed 12345), 21 points inside the canvas.
const SCRIBBLE_POINTS = Object.freeze([
  [206, 68], [136, 196], [316, 268], [276, 328], [208, 88],
  [344, 208], [248, 160], [204, 288], [380, 308], [188, 240],
  [356, 300], [252, 68], [348, 216], [264, 328], [148, 248],
  [116, 220], [180, 128], [196, 268], [200, 244], [156, 144], [144, 124],
].map(([x, y]) => Object.freeze([x, y])));

function scribble() {
  return SCRIBBLE_POINTS.map(([x, y]) => [x, y]);
}

module.exports = { STROKE_POINTS, line, verticalLine, diagonalLine, circle, scribble, SCRIBBLE_POINTS };
