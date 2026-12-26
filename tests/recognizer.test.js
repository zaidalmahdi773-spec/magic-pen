'use strict';

// Deterministic tests for the $P recognizer helpers, class, and leave-one-out evaluation.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { loadScripts } = require('../tools/load-scripts.js');
const { makePrng, makeScribble } = require('../tools/synthetic.js');

const ROOT = path.resolve(__dirname, '..');
const context = loadScripts(['config.js', 'recognizer.js']);
const get = (name) => vm.runInContext(name, context);

const CONFIG = get('CONFIG');
const flattenStrokes = get('flattenStrokes');
const resampleCloud = get('resampleCloud');
const normalizeCloud = get('normalizeCloud');
const preparePoints = get('preparePoints');
const cloudDistance = get('cloudDistance');
const pointCloudDistance = get('pointCloudDistance');
const GestureRecognizer = get('GestureRecognizer');
const evaluateLeaveOneOut = get('evaluateLeaveOneOut');

const templatesDoc = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'synthetic-templates.json'), 'utf8'));
const evalDoc = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'synthetic-eval.json'), 'utf8'));
const templateSamples = templatesDoc.samples;
const evalSamples = evalDoc.samples;

let passed = 0;
const failures = [];

function check(condition, message) {
  if (condition) {
    passed++;
    return true;
  }
  failures.push(message);
  return false;
}

function near(a, b, tolerance) {
  return Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= tolerance;
}

function polygonLine(x1, y1, x2, y2, segments) {
  const points = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    points.push([x1 + (x2 - x1) * t, y1 + (y2 - y1) * t]);
  }
  return points;
}

function circlePoints(cx, cy, rx, ry, segments) {
  const points = [];
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    points.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]);
  }
  return points;
}

function prepare(strokes) {
  return preparePoints(strokes, CONFIG.recognizer.pointCount);
}

function shapeStats(points) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  return { width: maxX - minX, height: maxY - minY };
}

function centroid(points) {
  let sx = 0;
  let sy = 0;
  for (const p of points) {
    sx += p.x;
    sy += p.y;
  }
  return { x: sx / points.length, y: sy / points.length };
}

function testResample() {
  const n = CONFIG.recognizer.pointCount;
  const cases = [
    ['two-point line', [[[0, 0], [100, 0]]]],
    ['500-point line', [polygonLine(0, 0, 200, 120, 499)]],
    ['three strokes', [
      polygonLine(0, 0, 50, 50, 10),
      polygonLine(100, 20, 120, 160, 20),
      circlePoints(300, 200, 40, 40, 60),
    ]],
    ['very short strokes', [
      [[0, 0], [0.1, 0], [0, 0.1]],
      [[5, 5], [5.05, 5], [5.05, 5.05]],
    ]],
  ];
  for (const [name, strokes] of cases) {
    const flat = flattenStrokes(strokes);
    const resampled = resampleCloud(flat, n);
    check(Array.isArray(resampled) && resampled.length === n, `resampleCloud ${name}: returns exactly ${n} points (got ${resampled && resampled.length})`);
    if (!resampled || resampled.length === 0) continue;
    check(
      resampled.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isInteger(p.strokeId)),
      `resampleCloud ${name}: all points finite with integer strokeId`,
    );
    check(
      resampled[0].x === flat[0].x && resampled[0].y === flat[0].y,
      `resampleCloud ${name}: first point is the original first point`,
    );
  }

  check(resampleCloud([{ x: 10, y: 10, strokeId: 0 }, { x: 10, y: 10, strokeId: 0 }], n) === null, 'resampleCloud zero-length path returns null');
  check(resampleCloud([{ x: 10, y: 10, strokeId: 0 }], n) === null, 'resampleCloud single point returns null');
  check(resampleCloud([], n) === null, 'resampleCloud empty points returns null');

  const flatPair = flattenStrokes([[{ x: 1, y: 2, t: 0 }], [[3, 4]]]);
  check(flatPair.length === 2 && flatPair[0].strokeId === 0 && flatPair[1].strokeId === 1, 'flattenStrokes accepts objects and pairs with strokeId per stroke');
  const flatEmpty = flattenStrokes([[], [[1, 1], [2, 2]]]);
  check(flatEmpty.length === 2 && flatEmpty[0].strokeId === 1, 'flattenStrokes ignores empty strokes but keeps stroke index');

  let threw = false;
  try {
    flattenStrokes([[[NaN, 1], [2, 2]]]);
  } catch (error) {
    threw = true;
  }
  check(threw, 'flattenStrokes throws on non-finite coordinates');
  let threwBadType = false;
  try {
    flattenStrokes('nope');
  } catch (error) {
    threwBadType = true;
  }
  check(threwBadType, 'flattenStrokes throws on malformed strokes');
}

function testNormalize() {
  const cases = [
    ['vertical line', [{ x: 5, y: 100, strokeId: 0 }, { x: 5, y: 300, strokeId: 0 }]],
    ['diagonal line', polygonLine(0, 0, 120, 60, 12).map((p) => ({ x: p[0], y: p[1], strokeId: 0 }))],
    ['three strokes', flattenStrokes([
      polygonLine(10, 10, 80, 10, 8),
      polygonLine(50, 40, 50, 160, 12),
      circlePoints(300, 200, 50, 30, 30),
    ])],
    ['square cloud', flattenStrokes([
      polygonLine(0, 0, 100, 0, 10),
      polygonLine(100, 0, 100, 100, 10),
    ])],
  ];
  for (const [name, points] of cases) {
    const normalized = normalizeCloud(points);
    check(Array.isArray(normalized) && normalized.length === points.length, `normalizeCloud ${name}: keeps point count`);
    if (!normalized) continue;
    const c = centroid(normalized);
    check(Math.abs(c.x) < 1e-9 && Math.abs(c.y) < 1e-9, `normalizeCloud ${name}: centroid is (0,0) within 1e-9 (got ${c.x}, ${c.y})`);
    const stats = shapeStats(normalized);
    check(near(Math.max(stats.width, stats.height), 1, 1e-9), `normalizeCloud ${name}: max(width,height)=1 within 1e-9 (got ${Math.max(stats.width, stats.height)})`);
  }

  const vertical = normalizeCloud([{ x: 7, y: 0, strokeId: 0 }, { x: 7, y: 150, strokeId: 0 }]);
  const verticalStats = shapeStats(vertical);
  check(near(verticalStats.width, 0, 1e-9) && near(verticalStats.height, 1, 1e-9), `normalizeCloud vertical line: width 0 and height 1 (got ${verticalStats.width}, ${verticalStats.height})`);

  const rectRaw = flattenStrokes([polygonLine(0, 0, 200, 0, 10), polygonLine(200, 0, 200, 100, 6)]);
  const rectNormalized = normalizeCloud(rectRaw);
  const rectStats = shapeStats(rectNormalized);
  check(near(rectStats.width / rectStats.height, 2, 1e-9), `normalizeCloud preserves aspect ratio 2:1 (got ${rectStats.width / rectStats.height})`);

  check(normalizeCloud([]) === null, 'normalizeCloud empty returns null');
  check(normalizeCloud([{ x: 3, y: 3, strokeId: 0 }, { x: 3, y: 3, strokeId: 0 }]) === null, 'normalizeCloud zero size returns null');
}

function testShiftScaleInvariance() {
  const shape = [circlePoints(200, 150, 70, 70, 48)];
  const transformed = shape.map((stroke) => stroke.map(([x, y]) => [x * 2.5 + 300, y * 2.5 + 100]));
  const a = prepare(shape);
  const b = prepare(transformed);
  check(Boolean(a) && Boolean(b), 'shift/scale: both shapes prepare successfully');
  if (!a || !b) return;
  const d = pointCloudDistance(a, b, CONFIG.recognizer.pointCount, CONFIG.recognizer.epsilon);
  check(d < 1e-6, `shift/scale: distance to translated+scaled copy is ${d} (< 1e-6)`);
}

function testDistanceProperties() {
  const n = CONFIG.recognizer.pointCount;
  const eps = CONFIG.recognizer.epsilon;
  const a = prepare(templateSamples.find((s) => s.label === 'wall').strokes);
  const b = prepare(templateSamples.find((s) => s.label === 'shield').strokes);
  const self = pointCloudDistance(a, a, n, eps);
  check(self < 1e-9, `distance to self is ${self} (< 1e-9)`);
  const ab = pointCloudDistance(a, b, n, eps);
  const ba = pointCloudDistance(b, a, n, eps);
  check(ab > 0, `distance between wall and shield is positive (${ab})`);
  check(Math.abs(ab - ba) < 1e-9, `distance is symmetric: ${ab} vs ${ba} (< 1e-9)`);

  const weighted = cloudDistance(a, b, 0);
  check(Number.isFinite(weighted) && weighted >= 0, `cloudDistance returns a finite non-negative sum (${weighted})`);
}

function testOrderAndDirectionInvariance() {
  const n = CONFIG.recognizer.pointCount;
  const verticalTop = polygonLine(300, 100, 300, 180, 12);
  const verticalBottom = polygonLine(300, 180, 300, 260, 12);
  const original = [verticalTop, verticalBottom];
  const reversedAndSwapped = [
    verticalBottom.slice().reverse(),
    verticalTop.slice().reverse(),
  ];
  const reversedOnly = [verticalTop.slice().reverse(), verticalBottom.slice().reverse()];
  const swappedOnly = [verticalBottom, verticalTop];

  const cloudOriginal = prepare(original);
  const cloudReversed = prepare(reversedAndSwapped);
  check(Boolean(cloudOriginal) && Boolean(cloudReversed), 'stroke invariance: clouds prepare');
  if (cloudOriginal && cloudReversed) {
    const d = pointCloudDistance(cloudOriginal, cloudReversed, n, CONFIG.recognizer.epsilon);
    check(d < 0.05, `reversed strokes + reversed order distance is ${d.toFixed(5)} (< 0.05)`);
  }

  const recognizer = new GestureRecognizer(templateSamples);
  const rOriginal = recognizer.recognize({ strokes: original });
  const rReversed = recognizer.recognize({ strokes: reversedOnly });
  const rSwapped = recognizer.recognize({ strokes: swappedOnly });
  const rBoth = recognizer.recognize({ strokes: reversedAndSwapped });
  check(rOriginal.accepted && rOriginal.label === 'wall', `original vertical strokes recognized as wall (got ${rOriginal.label}/${rOriginal.reason})`);
  check(
    rReversed.accepted && rReversed.label === rOriginal.label,
    `reversing stroke direction keeps label ${rOriginal.label} (got ${rReversed.label}/${rReversed.reason})`,
  );
  check(
    rSwapped.accepted && rSwapped.label === rOriginal.label,
    `swapping stroke order keeps label ${rOriginal.label} (got ${rSwapped.label}/${rSwapped.reason})`,
  );
  check(
    rBoth.accepted && rBoth.label === rOriginal.label,
    `reversing direction + order keeps label ${rOriginal.label} (got ${rBoth.label}/${rBoth.reason})`,
  );
}

function testIdealShapes() {
  const recognizer = new GestureRecognizer(templateSamples);
  const wall = recognizer.recognize({ strokes: [polygonLine(450, 100, 450, 300, 40)] });
  const sword = recognizer.recognize({ strokes: [polygonLine(350, 300, 550, 100, 40)] });
  const shield = recognizer.recognize({ strokes: [circlePoints(450, 225, 80, 80, 64)] });

  check(wall.accepted && wall.label === 'wall', `ideal vertical line -> wall (got ${wall.label}/${wall.reason}, d=${wall.distance})`);
  check(sword.accepted && sword.label === 'sword', `ideal 45-degree line -> sword (got ${sword.label}/${sword.reason}, d=${sword.distance})`);
  check(shield.accepted && shield.label === 'shield', `ideal circle -> shield (got ${shield.label}/${shield.reason}, d=${shield.distance})`);
}

function testInvalidInputs() {
  const recognizer = new GestureRecognizer(templateSamples);
  const invalidInputs = [
    ['empty strokes', { strokes: [] }],
    ['null gesture', null],
    ['undefined gesture', undefined],
    ['single-point stroke', { strokes: [[{ x: 10, y: 10, t: 0 }]] }],
    ['two identical points', { strokes: [[{ x: 10, y: 10 }, { x: 10, y: 10 }]] }],
    ['NaN coordinate', { strokes: [[{ x: 0, y: 0 }, { x: NaN, y: 50 }]] }],
    ['Infinity coordinate', { strokes: [[{ x: 0, y: 0 }, { x: Infinity, y: 50 }]] }],
    ['all identical points', { strokes: [[{ x: 5, y: 5 }, { x: 5, y: 5 }, { x: 5, y: 5 }]] }],
    ['non-array strokes', { strokes: 'nope' }],
    ['stroke not array', { strokes: [5] }],
    ['null point', { strokes: [[null, [1, 1]]] }],
  ];
  for (const [name, gesture] of invalidInputs) {
    let result;
    let error = null;
    try {
      result = recognizer.recognize(gesture);
    } catch (thrown) {
      error = thrown;
    }
    check(!error, `invalid (${name}): recognize does not throw${error ? ` (${error.message})` : ''}`);
    if (error) continue;
    check(result.accepted === false && result.reason === 'invalid', `invalid (${name}): reason is 'invalid' (got ${result.reason})`);
  }

  const empty = new GestureRecognizer([]);
  const noTemplates = empty.recognize({ strokes: [polygonLine(450, 100, 450, 300, 20)] });
  check(noTemplates.accepted === false && noTemplates.reason === 'no_templates', `no templates: reason is 'no_templates' (got ${noTemplates.reason})`);
  const invalidNoTemplates = empty.recognize({ strokes: [] });
  check(invalidNoTemplates.reason === 'invalid', `no templates with invalid input: reason is 'invalid' (got ${invalidNoTemplates.reason})`);
  let badCtor = false;
  try {
    new GestureRecognizer(null, null);
  } catch (error) {
    badCtor = true;
  }
  check(!badCtor, 'constructor tolerates null samples/options');
}

const RESULT_KEYS = ['accepted', 'label', 'reason', 'best', 'second', 'distance', 'score', 'margin', 'distances'];
const ALLOWED_REASONS = new Set([null, 'too_far', 'ambiguous', 'invalid', 'no_templates']);

function checkResultShape(result, name, recognizer, expectedAccepted) {
  check(result && typeof result === 'object', `${name}: result is an object`);
  if (!result) return;
  check(RESULT_KEYS.every((key) => key in result), `${name}: result has all required fields`);
  check(typeof result.accepted === 'boolean', `${name}: accepted is boolean`);
  check(result.accepted === expectedAccepted, `${name}: accepted is ${expectedAccepted} (got ${result.accepted})`);
  check(result.label === null || typeof result.label === 'string', `${name}: label is string or null`);
  check(ALLOWED_REASONS.has(result.reason), `${name}: reason is allowed (got ${result.reason})`);
  if (result.accepted) {
    check(typeof result.label === 'string' && result.label.length > 0 && result.reason === null, `${name}: accepted result has label and null reason`);
  } else {
    check(result.label === null, `${name}: rejected result has null label`);
  }
  if (result.best !== null) {
    check(
      typeof result.best.label === 'string' &&
        Number.isFinite(result.best.distance) &&
        Number.isInteger(result.best.templateIndex) &&
        result.best.templateIndex >= 0 &&
        result.best.templateIndex < recognizer.templateCount,
      `${name}: best has label, finite distance, and valid templateIndex`,
    );
  }
  if (result.second !== null) {
    check(
      typeof result.second.label === 'string' && result.second.label !== (result.best && result.best.label) && Number.isFinite(result.second.distance),
      `${name}: second has a different label and finite distance`,
    );
  }
  check(result.distance === null || Number.isFinite(result.distance), `${name}: distance is finite number or null`);
  check(typeof result.score === 'number' && result.score >= 0 && result.score <= 1, `${name}: score is within [0,1] (got ${result.score})`);
  check(result.margin === null || Number.isFinite(result.margin), `${name}: margin is finite number or null`);
  check(result.distances && typeof result.distances === 'object', `${name}: distances is an object`);
  const distanceKeys = Object.keys(result.distances || {}).sort();
  if (result.best !== null) {
    check(
      distanceKeys.length === recognizer.labels.length && distanceKeys.every((key, i) => key === recognizer.labels[i]),
      `${name}: distances has one entry per template label (${distanceKeys.join(',')} vs ${recognizer.labels.join(',')})`,
    );
  } else {
    check(distanceKeys.length === 0, `${name}: distances is empty when no comparison ran (got ${distanceKeys.join(',')})`);
  }
  check(Object.values(result.distances || {}).every((v) => Number.isFinite(v)), `${name}: every distance value is finite`);
}

function testResultShape() {
  const recognizer = new GestureRecognizer(templateSamples);
  const accepted = recognizer.recognize({ strokes: [polygonLine(450, 100, 450, 300, 30)] });
  checkResultShape(accepted, 'shape accepted', recognizer, true);
  check(accepted.best !== null && accepted.second !== null && accepted.distance === accepted.best.distance, 'shape accepted: best/second/distance populated');
  check(accepted.distances.wall <= accepted.distances.sword && accepted.distances.wall <= accepted.distances.shield, 'shape accepted: wall has the lowest distance');

  const far = recognizer.recognize({ strokes: [[[50, 50], [850, 60], [80, 400], [820, 390]]] });
  checkResultShape(far, 'shape too_far', recognizer, false);
  check(far.reason === 'too_far' && far.best !== null && far.distance === far.best.distance, `shape too_far: reason/diagnostics present (got ${far.reason})`);

  const invalid = recognizer.recognize({ strokes: [] });
  checkResultShape(invalid, 'shape invalid', recognizer, false);
  check(invalid.best === null && invalid.second === null && invalid.distance === null && invalid.margin === null && invalid.score === 0, 'shape invalid: diagnostic fields are null/zero');
  check(Object.keys(invalid.distances).length === 0, 'shape invalid: distances is empty');
}

function testAmbiguity() {
  const line = polygonLine(200, 100, 200, 260, 20);
  const samples = [
    { label: 'alpha', strokes: [line] },
    { label: 'beta', strokes: [line] },
  ];
  const recognizer = new GestureRecognizer(samples);
  const result = recognizer.recognize({ strokes: [line] });
  check(result.accepted === false && result.reason === 'ambiguous', `ambiguous input: reason is 'ambiguous' (got ${result.reason}, accepted=${result.accepted})`);
  check(result.best !== null && result.second !== null, 'ambiguous input: best and second are populated');
  check(result.margin === 0, `ambiguous input: margin is 0 (got ${result.margin})`);
  check(result.best.distance <= CONFIG.recognizer.maxDistance, `ambiguous input: best distance is within maxDistance (${result.best.distance})`);
}

function testAccuracy() {
  const recognizer = new GestureRecognizer(templateSamples);
  let correct = 0;
  let wrong = 0;
  let rejected = 0;
  const rejectedReasons = {};
  for (const sample of evalSamples) {
    const result = recognizer.recognize(sample);
    if (result.accepted) {
      if (result.label === sample.label) correct++;
      else wrong++;
    } else {
      rejected++;
      const reason = result.reason || 'invalid';
      rejectedReasons[reason] = (rejectedReasons[reason] || 0) + 1;
    }
  }
  const total = evalSamples.length;
  const correctRatio = correct / total;
  const wrongRatio = wrong / total;
  console.log(`Synthetic eval: correct=${correct}/${total} (${(correctRatio * 100).toFixed(1)}%), wrong=${wrong}/${total} (${(wrongRatio * 100).toFixed(2)}%), rejected=${rejected}/${total} ${JSON.stringify(rejectedReasons)}`);
  check(total === 120, `eval set has 120 samples (got ${total})`);
  check(correctRatio >= 0.95, `eval accuracy ${(correctRatio * 100).toFixed(1)}% >= 95%`);
  check(wrongRatio <= 0.02, `eval wrong-accepted ratio ${(wrongRatio * 100).toFixed(2)}% <= 2%`);
}

function testScribbles() {
  const recognizer = new GestureRecognizer(templateSamples);
  const rng = makePrng(3003);
  const count = 200;
  let rejected = 0;
  const acceptedLabels = {};
  const rejectedReasons = {};
  for (let i = 0; i < count; i++) {
    const scribble = makeScribble(rng);
    const result = recognizer.recognize(scribble);
    if (result.accepted) {
      acceptedLabels[result.label] = (acceptedLabels[result.label] || 0) + 1;
    } else {
      rejected++;
      const reason = result.reason || 'invalid';
      rejectedReasons[reason] = (rejectedReasons[reason] || 0) + 1;
    }
  }
  const ratio = rejected / count;
  console.log(`Scribbles: rejected=${rejected}/${count} (${(ratio * 100).toFixed(1)}%), acceptedLabels=${JSON.stringify(acceptedLabels)}, reasons=${JSON.stringify(rejectedReasons)}`);
  check(ratio >= 0.8, `scribble rejection ratio ${(ratio * 100).toFixed(1)}% >= 80%`);
}

function testLeaveOneOut() {
  const report = evaluateLeaveOneOut(templateSamples);
  check(report.total === templateSamples.length, `LOO total ${report.total} equals sample count ${templateSamples.length}`);
  check(report.correct + report.wrong + report.rejected === report.total, 'LOO correct+wrong+rejected equals total');
  check(report.total === 30, 'LOO total is 30');
  check(report.correct === 30 && report.wrong === 0 && report.rejected === 0, `LOO on synthetic templates: 30 correct / 0 wrong / 0 rejected (got ${report.correct}/${report.wrong}/${report.rejected})`);

  let confusionSum = 0;
  for (const trueLabel of Object.keys(report.confusion)) {
    for (const predicted of Object.keys(report.confusion[trueLabel])) confusionSum += report.confusion[trueLabel][predicted];
  }
  check(confusionSum === report.total, `LOO confusion matrix sums to total (${confusionSum} vs ${report.total})`);

  const rejectedSum = Object.values(report.rejectedByReason).reduce((sum, v) => sum + v, 0);
  check(rejectedSum === report.rejected, `LOO rejectedByReason sums to rejected (${rejectedSum} vs ${report.rejected})`);

  for (const label of Object.keys(report.perLabel)) {
    const entry = report.perLabel[label];
    check(entry.correct + entry.wrong + entry.rejected === entry.total, `LOO perLabel ${label} counts sum to its total`);
    check(entry.total === 10, `LOO perLabel ${label} total is 10`);
  }
  check(
    ['wall', 'sword', 'shield'].every((label) => {
      const stats = report.distanceStats[label];
      return stats && stats.sameLabel && stats.otherLabel &&
        Number.isFinite(stats.sameLabel.min) && Number.isFinite(stats.sameLabel.median) &&
        Number.isFinite(stats.sameLabel.p90) && Number.isFinite(stats.sameLabel.max) &&
        Number.isFinite(stats.otherLabel.p90);
    }),
    'LOO distanceStats has sameLabel/otherLabel stats for every label',
  );
  check(
    report.suggestion && (report.suggestion.maxDistance === null || Number.isFinite(report.suggestion.maxDistance)) &&
      Number.isFinite(report.suggestion.minMargin),
    'LOO suggestion has maxDistance and minMargin',
  );

  const small = evaluateLeaveOneOut([{ label: 'only', strokes: [polygonLine(0, 0, 0, 100, 10)] }]);
  check(typeof small.suggestion.warning === 'string' && small.suggestion.warning.length > 0, 'LOO warns when a label has fewer than 2 samples');
}

function testAddSample() {
  const recognizer = new GestureRecognizer(templateSamples);
  const beforeCount = recognizer.templateCount;
  const beforeLabels = recognizer.labels.slice();
  const crossStrokes = [
    polygonLine(400, 225, 500, 225, 10),
    polygonLine(450, 175, 450, 275, 10),
  ];
  const added = recognizer.addSample('cross', crossStrokes);
  check(added === true, 'addSample returns true for valid cross');
  check(recognizer.templateCount === beforeCount + 1, `addSample increments templateCount (${beforeCount} -> ${recognizer.templateCount})`);
  check(recognizer.labels.includes('cross'), 'addSample adds cross to labels');
  check(
    recognizer.labels.every((label, i, arr) => i === 0 || arr[i - 1] <= label),
    'labels stay sorted alphabetically',
  );
  check(recognizer.labels.length === new Set(recognizer.labels).size, 'labels stay unique');
  check(beforeLabels.length === 3, 'original labels had 3 entries before addSample');

  const crossResult = recognizer.recognize({ strokes: crossStrokes });
  check(crossResult.accepted && crossResult.label === 'cross', `ideal cross recognized as cross (got ${crossResult.label}/${crossResult.reason}, d=${crossResult.distance})`);

  const countAfter = recognizer.templateCount;
  const invalidAdds = [
    ['empty label', '', crossStrokes],
    ['null label', null, crossStrokes],
    ['empty strokes', 'bad', []],
    ['NaN point', 'bad', [[[0, 0], [NaN, 1]]]],
    ['single point', 'bad', [[[0, 0]]]],
    ['zero length', 'bad', [[[5, 5], [5, 5]]]],
    ['non-array strokes', 'bad', 'nope'],
  ];
  for (const [name, label, strokes] of invalidAdds) {
    let result;
    let error = null;
    try {
      result = recognizer.addSample(label, strokes);
    } catch (thrown) {
      error = thrown;
    }
    check(!error && result === false, `addSample invalid (${name}): returns false without throwing (got ${result}${error ? `, ${error.message}` : ''})`);
  }
  check(recognizer.templateCount === countAfter, 'invalid addSample calls do not change templateCount');
}

function testInvalidTemplates() {
  const validLine = polygonLine(300, 100, 300, 260, 15);
  const samples = [
    { label: 'wall', strokes: [validLine] },
    null,
    { label: 'no-strokes' },
    { label: 'empty', strokes: [] },
    { label: 'one-point', strokes: [[[0, 0]]] },
    { label: 'nan', strokes: [[[0, 0], [NaN, 1]]] },
    { label: '', strokes: [validLine] },
  ];
  let recognizer;
  let error = null;
  try {
    recognizer = new GestureRecognizer(samples);
  } catch (thrown) {
    error = thrown;
  }
  check(!error, `constructor with invalid templates does not throw${error ? ` (${error.message})` : ''}`);
  if (error) return;
  check(recognizer.templateCount === 1, `constructor keeps only valid templates (got ${recognizer.templateCount})`);
  check(recognizer.labels.length === 1 && recognizer.labels[0] === 'wall', `constructor labels only valid templates (got ${recognizer.labels.join(',')})`);
  check(recognizer.skipped.length === 6, `constructor records 6 skipped templates (got ${recognizer.skipped.length})`);
  check(
    recognizer.skipped.every((entry, i) => Number.isInteger(entry.index) && entry.index === samples.indexOf(samples[entry.index]) && entry.index !== 0 && entry.reason === 'invalid' && 'label' in entry),
    'skipped entries carry index, label, and reason invalid',
  );
  const indices = recognizer.skipped.map((entry) => entry.index).sort((a, b) => a - b);
  check(JSON.stringify(indices) === JSON.stringify([1, 2, 3, 4, 5, 6]), `skipped indices are 1..6 (got ${indices.join(',')})`);
}

function testTiming() {
  const recognizer = new GestureRecognizer(templateSamples);
  const inputs = evalSamples.length > 0 ? evalSamples : templateSamples;
  const calls = 500;
  const start = process.hrtime.bigint();
  for (let i = 0; i < calls; i++) recognizer.recognize(inputs[i % inputs.length]);
  const elapsedMs = Number(process.hrtime.bigint() - start) / 1e6;
  console.log(`Timing: ${(elapsedMs / calls).toFixed(4)} ms average recognize over ${calls} calls`);
}

function main() {
  testResample();
  testNormalize();
  testShiftScaleInvariance();
  testDistanceProperties();
  testOrderAndDirectionInvariance();
  testIdealShapes();
  testInvalidInputs();
  testResultShape();
  testAmbiguity();
  testAccuracy();
  testScribbles();
  testLeaveOneOut();
  testAddSample();
  testInvalidTemplates();
  testTiming();
}

try {
  main();
} catch (error) {
  failures.push(`fatal: ${error.stack || error}`);
}

console.log(`Passed checks: ${passed}`);
console.log(`Failed checks: ${failures.length}`);
if (failures.length > 0) {
  console.log('Failures:');
  for (const failure of failures.slice(0, 50)) console.log(`  - ${failure}`);
  if (failures.length > 50) console.log(`  ... and ${failures.length - 50} more`);
  process.exitCode = 1;
} else {
  process.exitCode = 0;
}
