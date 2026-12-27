'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const src = fs.readFileSync(path.join(__dirname, '../stage-v2/shapes.js'), 'utf8');
const classifyLine = vm.runInNewContext(src + '\nclassifyLine');

const line = (deg, length) => {
  const width = length * Math.cos(deg * Math.PI / 180);
  const height = length * Math.sin(deg * Math.PI / 180);
  return { slope: Math.atan2(height, Math.max(1, width)) * 180 / Math.PI, width, height, length, straightness: 1 };
};

for (let deg = 0; deg <= 90; deg += 1) {
  for (let length = 60; length <= 400; length += 10) {
    assert.notStrictEqual(classifyLine(line(deg, length)), 'strike', `straight ${deg}deg len ${length}`);
  }
}
assert.strictEqual(classifyLine(line(0, 200)), 'bridge');
assert.strictEqual(classifyLine(line(55, 200)), 'bridge');
assert.strictEqual(classifyLine(line(65, 200)), 'wall');
assert.strictEqual(classifyLine(line(90, 200)), 'wall');
assert.strictEqual(classifyLine({ slope: 40, width: 80, height: 70, length: 300, straightness: 0.2 }), 'strike');
console.log('shapes: PASS');
