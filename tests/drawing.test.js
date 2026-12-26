'use strict';

// Headless checks for DrawingInput (pointer capture, strokes, gesture format, fading).
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const RECT = { left: 100, top: 50, width: 450, height: 225 }; // Canvas is 900x450 -> scale 2.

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

function near(a, b, tolerance, message) {
  return check(Math.abs(a - b) <= tolerance, `${message} (got ${a}, expected ${b} +/- ${tolerance})`);
}

function createCanvas() {
  const listeners = new Map();
  const canvas = {
    width: 900,
    height: 450,
    style: {},
    captureCalls: [],
    releaseCalls: [],
    addEventListener(type, handler) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(handler);
    },
    removeEventListener(type, handler) {
      const list = listeners.get(type) || [];
      const index = list.indexOf(handler);
      if (index >= 0) list.splice(index, 1);
    },
    dispatch(type, event) {
      const list = (listeners.get(type) || []).slice();
      for (const handler of list) handler(event);
    },
    listenerCount(type) {
      return (listeners.get(type) || []).length;
    },
    setPointerCapture(id) {
      canvas.captureCalls.push(id);
    },
    releasePointerCapture(id) {
      canvas.releaseCalls.push(id);
    },
    getBoundingClientRect() {
      return { ...RECT };
    },
  };
  return canvas;
}

function createCtx() {
  const ctx = {
    fillStyle: '#000000',
    strokeStyle: '#000000',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    globalAlpha: 1,
    font: '',
    textAlign: 'start',
    textBaseline: 'alphabetic',
    calls: [],
  };
  for (const name of ['save', 'restore', 'beginPath', 'moveTo', 'lineTo', 'stroke', 'fillText', 'strokeRect', 'setLineDash', 'fill', 'arc', 'fillRect']) {
    ctx[name] = (...args) => {
      ctx.calls.push({
        name,
        args,
        alpha: ctx.globalAlpha,
        strokeStyle: ctx.strokeStyle,
        lineWidth: ctx.lineWidth,
      });
    };
  }
  return ctx;
}

function load() {
  const sandbox = { Math, console };
  vm.createContext(sandbox);
  for (const file of ['config.js', 'drawing.js']) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), sandbox, { filename: file });
  }
  const config = vm.runInContext('CONFIG', sandbox);
  const DrawingInput = vm.runInContext('DrawingInput', sandbox);
  return { config, DrawingInput };
}

function setup() {
  const { config, DrawingInput } = load();
  const canvas = createCanvas();
  const ctx = createCtx();
  const drawing = new DrawingInput(canvas);
  const received = [];
  drawing.onGesture = (gesture) => received.push(gesture);
  return { drawing, canvas, ctx, config, received };
}

function makeEvent({ id = 1, x = 0, y = 0, pointerType = 'mouse', button = 0 } = {}) {
  return {
    pointerId: id,
    pointerType,
    button,
    clientX: RECT.left + x / 2,
    clientY: RECT.top + y / 2,
    defaultPrevented: false,
    preventDefault() {
      this.defaultPrevented = true;
    },
  };
}

function eventAt(type, env, opts) {
  const event = makeEvent(opts);
  env.canvas.dispatch(type, event);
  return event;
}

function advance(env, seconds, step = 0.05) {
  let remaining = seconds;
  while (remaining > 1e-9) {
    const dt = Math.min(step, remaining);
    env.drawing.update(dt);
    remaining -= dt;
  }
}

function drawLine(env, points, opts = {}) {
  const id = opts.id === undefined ? 1 : opts.id;
  const pointerType = opts.pointerType || 'mouse';
  const button = opts.button === undefined ? 0 : opts.button;
  const events = [];
  events.push(eventAt('pointerdown', env, { id, pointerType, button, x: points[0].x, y: points[0].y }));
  for (let i = 1; i < points.length; i++) {
    const event = eventAt('pointermove', env, { id, pointerType, button, x: points[i].x, y: points[i].y });
    events.push(event);
  }
  const last = points[points.length - 1];
  events.push(eventAt('pointerup', env, { id, pointerType, button, x: last.x, y: last.y }));
  return events;
}

function straight(points) {
  return points;
}

function testCoordinates() {
  const env = setup();
  const center = env.drawing.toCanvasPoint(makeEvent({ x: 450, y: 225 }));
  near(center.x, 450, 1e-9, 'toCanvasPoint: center x');
  near(center.y, 225, 1e-9, 'toCanvasPoint: center y');

  const leftTop = env.drawing.toCanvasPoint({ clientX: 0, clientY: 0 });
  check(leftTop.x === 0 && leftTop.y === 0, 'toCanvasPoint: negative client coordinates clamp to 0');

  const rightBottom = env.drawing.toCanvasPoint({ clientX: 10000, clientY: 10000 });
  check(rightBottom.x === 900 && rightBottom.y === 450, 'toCanvasPoint: large client coordinates clamp to canvas size');
}

function testVerticalStroke() {
  const env = setup();
  const points = [{ x: 100, y: 100 }];
  for (let i = 1; i <= 20; i++) points.push({ x: 100, y: 100 + i * 5 });
  drawLine(env, points);
  advance(env, 0.4, 0.05);

  check(env.received.length === 1, `vertical stroke: onGesture called once (got ${env.received.length})`);
  const gesture = env.received[0];
  if (!gesture) return;
  check(env.drawing.lastGesture === gesture, 'vertical stroke: lastGesture points to the completed gesture');
  check(gesture.id === 1 && gesture.owner === 'blue', 'vertical stroke: id=1 owner=blue');
  check(gesture.strokeCount === 1 && gesture.strokes.length === 1, 'vertical stroke: one stroke');
  check(gesture.bounds.width === 0, `vertical stroke: bounds.width is 0 (got ${gesture.bounds.width})`);
  near(gesture.bounds.height, 100, 1, 'vertical stroke: bounds.height');
  check(gesture.bounds.minX === 100 && gesture.bounds.maxX === 100, 'vertical stroke: minX/maxX are 100');
  check(gesture.bounds.minY === 100 && gesture.bounds.maxY === 200, 'vertical stroke: minY/maxY are 100/200');
  near(gesture.bounds.centerX, 100, 1e-9, 'vertical stroke: centerX');
  near(gesture.bounds.centerY, 150, 1e-9, 'vertical stroke: centerY');

  const stroke = gesture.strokes[0];
  check(gesture.pointCount === stroke.length, 'vertical stroke: pointCount equals total stroke points');
  check(gesture.pointCount === 21, `vertical stroke: pointCount is 21 (got ${gesture.pointCount})`);
  check(stroke[0].t === 0, `vertical stroke: first point t=0 (got ${stroke[0].t})`);
  check(stroke.every((point) => Number.isFinite(point.x) && Number.isFinite(point.y) && Number.isFinite(point.t)), 'vertical stroke: all points finite');
  let nonDecreasing = true;
  for (let i = 1; i < stroke.length; i++) {
    if (stroke[i].t < stroke[i - 1].t) nonDecreasing = false;
  }
  check(nonDecreasing, 'vertical stroke: times are non-decreasing');
  near(gesture.duration, stroke[stroke.length - 1].t, 1e-9, 'vertical stroke: duration equals last point t');
  check(env.drawing.gestureCount === 1, 'vertical stroke: gestureCount is 1');
  check(env.drawing.lastRejected === null, 'vertical stroke: lastRejected is null');
  check(env.drawing.current.strokes.length === 0 && env.drawing.activeStroke === null, 'vertical stroke: current strokes cleared');
}

function testMinPointDistance() {
  const env = setup();
  const points = [];
  for (let i = 0; i < 50; i++) points.push({ x: 10 + i, y: 100 });
  drawLine(env, points);
  advance(env, 0.4, 0.05);

  check(env.received.length === 1, 'minPointDistance: one gesture produced');
  const stroke = env.received[0] && env.received[0].strokes[0];
  if (!stroke) return;
  let violated = 0;
  for (let i = 1; i < stroke.length - 1; i++) {
    const d = Math.hypot(stroke[i].x - stroke[i - 1].x, stroke[i].y - stroke[i - 1].y);
    if (d < 3) violated++;
  }
  check(violated === 0, `minPointDistance: no consecutive points closer than 3px (violations=${violated})`);
  check(stroke.length < 50, `minPointDistance: dense moves are thinned (${stroke.length} points from 50 moves)`);
}

function testMaxPointsPerStroke() {
  const env = setup();
  const points = [{ x: 100, y: 100 }];
  for (let i = 1; i <= 2000; i++) {
    points.push({ x: 100 + (i % 200) * 4, y: 100 + (Math.floor(i / 200) % 2) * 10 });
  }
  drawLine(env, points);
  advance(env, 0.4, 0.05);

  check(env.received.length === 1, 'maxPointsPerStroke: one gesture produced');
  const gesture = env.received[0];
  if (!gesture) return;
  const stroke = gesture.strokes[0];
  check(stroke.length <= 800, `maxPointsPerStroke: stroke length ${stroke.length} <= 800`);
  check(stroke.length === 800, `maxPointsPerStroke: stroke is capped at 800 (got ${stroke.length})`);
  check(gesture.pointCount === stroke.length, 'maxPointsPerStroke: pointCount matches the stroke');
}

function testTapRejected() {
  const env = setup();
  eventAt('pointerdown', env, { x: 200, y: 200 });
  eventAt('pointerup', env, { x: 200, y: 200 });
  advance(env, 0.5, 0.05);

  check(env.received.length === 0, 'tap: onGesture is not called');
  check(env.drawing.lastGesture === null, 'tap: lastGesture stays null');
  check(env.drawing.current.strokes.length === 0, 'tap: no strokes in current');
  check(env.drawing.fading.length === 0, 'tap: no fading strokes for a tap');
  check(env.drawing.gestureCount === 0 && env.drawing.lastRejected === null, 'tap: no gesture counted or rejected');
}

function testTwoStrokesTiming() {
  const close = setup();
  drawLine(close, [{ x: 50, y: 100 }, { x: 90, y: 100 }]);
  advance(close, 0.2, 0.05);
  drawLine(close, [{ x: 50, y: 150 }, { x: 90, y: 150 }]);
  check(close.received.length === 0, 'two strokes 0.2s apart: gesture not complete before timeout');
  advance(close, 0.4, 0.05);

  check(close.received.length === 1, `two strokes 0.2s apart: one gesture (got ${close.received.length})`);
  const combined = close.received[0];
  if (combined) {
    check(combined.strokeCount === 2 && combined.strokes.length === 2, 'two strokes 0.2s apart: strokeCount is 2');
    const firstLast = combined.strokes[0][combined.strokes[0].length - 1].t;
    const secondFirst = combined.strokes[1][0].t;
    check(secondFirst > firstLast, `two strokes 0.2s apart: second stroke times are later (${secondFirst} > ${firstLast})`);
    check(secondFirst >= 0.2 - 1e-9, 'two strokes 0.2s apart: second stroke t reflects elapsed time');
  }

  const far = setup();
  drawLine(far, [{ x: 50, y: 100 }, { x: 90, y: 100 }]);
  advance(far, 0.5, 0.05);
  drawLine(far, [{ x: 50, y: 150 }, { x: 90, y: 150 }]);
  advance(far, 0.4, 0.05);

  check(far.received.length === 2, `two strokes 0.5s apart: two gestures (got ${far.received.length})`);
  if (far.received.length === 2) {
    check(far.received[0].strokeCount === 1 && far.received[1].strokeCount === 1, 'two strokes 0.5s apart: each gesture has one stroke');
    check(far.received[0].id === 1 && far.received[1].id === 2, 'two strokes 0.5s apart: ids are 1 then 2');
    check(far.received[1].strokes[0][0].t === 0, 'two strokes 0.5s apart: second gesture starts at t=0');
  }
}

function testMaxStrokes() {
  const env = setup();
  for (let i = 0; i < 6; i++) {
    const x = 40 + i * 50;
    drawLine(env, [{ x, y: 100 }, { x: x + 20, y: 100 }]);
  }
  check(env.received.length === 1, `maxStrokesPerGesture: gesture completes on the 6th pointerup (got ${env.received.length})`);
  const gesture = env.received[0];
  check(gesture && gesture.strokeCount === 6, 'maxStrokesPerGesture: gesture has 6 strokes');
  check(env.drawing.gestureTimer === null, 'maxStrokesPerGesture: timer is cleared after immediate completion');
  check(env.drawing.current.strokes.length === 0, 'maxStrokesPerGesture: current strokes cleared');
}

function testTooSmallRejected() {
  const env = setup();
  drawLine(env, [{ x: 100, y: 100 }, { x: 110, y: 100 }]);
  advance(env, 0.4, 0.05);

  check(env.received.length === 0, 'too_small: onGesture is not called');
  check(env.drawing.lastGesture === null, 'too_small: lastGesture is null');
  check(env.drawing.lastRejected !== null && env.drawing.lastRejected.reason === 'too_small', 'too_small: lastRejected.reason is too_small');
  if (env.drawing.lastRejected) {
    check(env.drawing.lastRejected.bounds.width === 10, 'too_small: rejected bounds width is 10');
    check(env.drawing.lastRejected.bounds.height === 0, 'too_small: rejected bounds height is 0');
  }
  check(env.drawing.fading.length === 1, 'too_small: rejected strokes still fade for visual feedback');
  check(env.drawing.gestureCount === 0, 'too_small: gestureCount is unchanged');
}

function testEnabled() {
  const env = setup();
  env.drawing.setEnabled(false);
  check(env.drawing.enabled === false, 'setEnabled(false): enabled is false');
  drawLine(env, [{ x: 50, y: 100 }, { x: 90, y: 100 }]);
  advance(env, 0.5, 0.05);
  check(env.received.length === 0, 'disabled: events are ignored');
  check(env.drawing.current.strokes.length === 0 && env.drawing.activeStroke === null, 'disabled: no strokes recorded');

  env.drawing.setEnabled(true);
  eventAt('pointerdown', env, { x: 100, y: 100 });
  eventAt('pointermove', env, { x: 140, y: 100 });
  check(env.drawing.activePointerId === 1, 'enabled again: stroke started');
  env.drawing.setEnabled(false);
  check(env.drawing.activePointerId === null && env.drawing.activeStroke === null, 'setEnabled(false) mid-stroke cancels the active stroke');
  check(env.drawing.current.strokes.length === 0, 'setEnabled(false) mid-stroke clears the current gesture');
  eventAt('pointermove', env, { x: 180, y: 100 });
  eventAt('pointerup', env, { x: 180, y: 100 });
  advance(env, 0.5, 0.05);
  check(env.received.length === 0 && env.drawing.fading.length === 0, 'cancelled stroke produces no gesture or fading');
}

function testSecondPointerIgnored() {
  const env = setup();
  eventAt('pointerdown', env, { id: 1, x: 50, y: 50 });
  eventAt('pointermove', env, { id: 1, x: 80, y: 50 });
  eventAt('pointerdown', env, { id: 2, x: 300, y: 300 });
  check(env.drawing.activePointerId === 1, 'second pointer: activePointerId stays 1');
  eventAt('pointermove', env, { id: 2, x: 340, y: 300 });
  eventAt('pointerup', env, { id: 2, x: 340, y: 300 });
  check(env.drawing.activePointerId === 1, 'second pointer: up from pointer 2 does not end pointer 1');
  check(env.drawing.activeStroke && env.drawing.activeStroke.length === 2, 'second pointer: active stroke has only pointer 1 points');
  eventAt('pointerup', env, { id: 1, x: 80, y: 50 });
  advance(env, 0.4, 0.05);

  check(env.received.length === 1, 'second pointer: one gesture produced');
  const stroke = env.received[0] && env.received[0].strokes[0];
  check(stroke && stroke.every((point) => point.x <= 100 && point.y <= 100), 'second pointer: no points from the ignored pointer');
}

function testMouseButtonAndTouch() {
  const env = setup();
  eventAt('pointerdown', env, { id: 1, x: 100, y: 100, pointerType: 'mouse', button: 2 });
  check(env.drawing.activePointerId === null, 'mouse button=2: pointerdown ignored');
  advance(env, 0.4, 0.05);
  check(env.received.length === 0, 'mouse button=2: no gesture');

  drawLine(env, [{ x: 100, y: 100 }, { x: 140, y: 100 }], { id: 2, pointerType: 'touch', button: 0 });
  advance(env, 0.4, 0.05);
  check(env.received.length === 1, 'touch button=0: gesture accepted');

  drawLine(env, [{ x: 200, y: 100 }, { x: 240, y: 100 }], { id: 3, pointerType: 'touch', button: -1 });
  advance(env, 0.4, 0.05);
  check(env.received.length === 2, 'touch button=-1: gesture accepted');
}

function testPointerCancel() {
  const env = setup();
  eventAt('pointerdown', env, { id: 1, x: 100, y: 100 });
  eventAt('pointermove', env, { id: 1, x: 150, y: 100 });
  eventAt('pointercancel', env, { id: 1, x: 150, y: 100 });
  check(env.drawing.activePointerId === null && env.drawing.activeStroke === null, 'pointercancel: active stroke removed and pointer released');
  check(env.drawing.current.strokes.length === 0, 'pointercancel: no completed strokes kept');
  advance(env, 0.5, 0.05);
  check(env.received.length === 0 && env.drawing.fading.length === 0, 'pointercancel alone: no gesture');

  drawLine(env, [{ x: 100, y: 200 }, { x: 140, y: 200 }]);
  eventAt('pointerdown', env, { id: 1, x: 100, y: 300 });
  eventAt('pointermove', env, { id: 1, x: 150, y: 300 });
  eventAt('pointercancel', env, { id: 1, x: 150, y: 300 });
  check(env.drawing.current.strokes.length === 1, 'pointercancel: previous completed strokes are kept');
  advance(env, 0.4, 0.05);
  check(env.received.length === 1, 'pointercancel with prior stroke: gesture still completes');
  const gesture = env.received[0];
  check(gesture && gesture.strokeCount === 1 && gesture.strokes[0].every((point) => point.y === 200), 'pointercancel: cancelled stroke is not part of the gesture');
}

function testFade() {
  const env = setup();
  drawLine(env, [{ x: 100, y: 100 }, { x: 200, y: 100 }]);
  advance(env, 0.4, 0.05);

  check(env.received.length === 1, 'fade: gesture completed');
  check(env.drawing.fading.length === 1, `fade: fading.length is 1 after completion (got ${env.drawing.fading.length})`);
  check(env.drawing.fading[0].age > 0, 'fade: fading age has advanced past zero');

  env.ctx.calls.length = 0;
  env.drawing.render(env.ctx);
  const fadingStrokes = env.ctx.calls.filter((call) => call.name === 'stroke');
  check(fadingStrokes.length >= 1, 'fade: render draws the fading stroke');
  const alpha = fadingStrokes[0] ? fadingStrokes[0].alpha : NaN;
  check(alpha < 0.9 && alpha > 0, `fade: fading alpha is between 0 and strokeAlpha (got ${alpha})`);
  const saveCall = env.ctx.calls.find((call) => call.name === 'save');
  check(Boolean(saveCall), 'fade: render uses save/restore');

  advance(env, 0.5, 0.05);
  check(env.drawing.fading.length === 0, `fade: fading is empty after fadeDuration (got ${env.drawing.fading.length})`);
}

function testClear() {
  const env = setup();
  drawLine(env, [{ x: 100, y: 100 }, { x: 200, y: 100 }]);
  advance(env, 0.4, 0.05);
  check(env.drawing.gestureCount === 1 && env.drawing.fading.length === 1, 'clear setup: one completed gesture fading');

  eventAt('pointerdown', env, { id: 4, x: 50, y: 300 });
  eventAt('pointermove', env, { id: 4, x: 90, y: 300 });
  env.drawing.clear();

  check(env.drawing.current.strokes.length === 0 && env.drawing.activeStroke === null, 'clear: current strokes cleared');
  check(env.drawing.fading.length === 0, 'clear: fading strokes cleared');
  check(env.drawing.activePointerId === null, 'clear: active pointer released');
  check(env.drawing.gestureTimer === null, 'clear: completion timer cleared');
  check(env.drawing.gestureCount === 1, 'clear: gesture id counter is not reset');

  eventAt('pointermove', env, { id: 4, x: 130, y: 300 });
  eventAt('pointerup', env, { id: 4, x: 130, y: 300 });
  advance(env, 0.5, 0.05);
  check(env.received.length === 1 && env.drawing.current.strokes.length === 0, 'clear: later move/up do not add strokes');
}

function testPointerDownDefaults() {
  const env = setup();
  const down = eventAt('pointerdown', env, { id: 5, x: 100, y: 100 });
  check(down.defaultPrevented === true, 'pointerdown: preventDefault was called');
  check(env.canvas.captureCalls.includes(5), 'pointerdown: setPointerCapture was called with the pointer id');
  check(env.canvas.style.touchAction === 'none', 'constructor: canvas.style.touchAction is none');

  eventAt('pointermove', env, { id: 5, x: 140, y: 100 });
  eventAt('pointerup', env, { id: 5, x: 140, y: 100 });
  check(env.canvas.releaseCalls.includes(5), 'pointerup: releasePointerCapture was called with the pointer id');
}

function testRenderNeverThrows() {
  const env = setup();
  const ctx = env.ctx;

  function safe(label, fn) {
    let error = null;
    try {
      fn();
    } catch (caught) {
      error = caught;
    }
    check(!error, `render never throws: ${label}${error ? ` (${error.message})` : ''}`);
  }

  safe('nothing drawn', () => {
    env.drawing.render(ctx);
    env.drawing.renderDebug(ctx);
  });
  check(
    ctx.calls.some((call) => call.name === 'fillText' && call.args[0] === 'draw to test'),
    'renderDebug: shows "draw to test" before any gesture',
  );

  eventAt('pointerdown', env, { x: 100, y: 100 });
  eventAt('pointermove', env, { x: 120, y: 100 });
  eventAt('pointermove', env, { x: 140, y: 100 });
  safe('during active drawing', () => {
    env.drawing.render(ctx);
    env.drawing.renderDebug(ctx);
  });

  eventAt('pointerup', env, { x: 140, y: 100 });
  advance(env, 0.4, 0.05);
  ctx.calls.length = 0;
  safe('during fading', () => {
    env.drawing.render(ctx);
    env.drawing.renderDebug(ctx);
  });
  const infoCall = ctx.calls.find((call) => call.name === 'fillText' && String(call.args[0]).startsWith('gesture #1'));
  check(Boolean(infoCall), 'renderDebug: shows gesture #1 summary after completion');
  check(
    infoCall && /^gesture #1 strokes=1 points=\d+ size=40x0 dur=0\.00s$/.test(infoCall.args[0]),
    `renderDebug: summary format is exact (got ${infoCall ? infoCall.args[0] : 'none'})`,
  );
  check(ctx.calls.some((call) => call.name === 'strokeRect'), 'renderDebug: draws bounds rectangle when showGestureBounds is true');

  const rejected = setup();
  drawLine(rejected, [{ x: 100, y: 100 }, { x: 110, y: 100 }]);
  advance(rejected, 0.4, 0.05);
  rejected.ctx.calls.length = 0;
  safe('after rejection', () => {
    rejected.drawing.render(rejected.ctx);
    rejected.drawing.renderDebug(rejected.ctx);
  });
  const rejectedCall = rejected.ctx.calls.find((call) => call.name === 'fillText');
  check(rejectedCall && rejectedCall.args[0] === 'rejected: too_small', `renderDebug: rejection text (got ${rejectedCall ? rejectedCall.args[0] : 'none'})`);

  env.config.debug.showGestureInfo = false;
  env.config.debug.showGestureBounds = false;
  ctx.calls.length = 0;
  safe('debug flags off', () => {
    env.drawing.render(ctx);
    env.drawing.renderDebug(ctx);
  });
  check(!ctx.calls.some((call) => call.name === 'fillText'), 'renderDebug: no text when showGestureInfo is false');
  env.config.debug.showGestureInfo = true;
  env.config.debug.showGestureBounds = true;
}

function testDestroy() {
  const env = setup();
  env.drawing.destroy();
  check(env.canvas.listenerCount('pointerdown') === 0, 'destroy: pointerdown listener removed');
  check(env.canvas.listenerCount('pointermove') === 0, 'destroy: pointermove listener removed');
  check(env.canvas.listenerCount('pointerup') === 0, 'destroy: pointerup listener removed');
  check(env.canvas.listenerCount('pointercancel') === 0, 'destroy: pointercancel listener removed');
}

function main() {
  testCoordinates();
  testVerticalStroke();
  testMinPointDistance();
  testMaxPointsPerStroke();
  testTapRejected();
  testTwoStrokesTiming();
  testMaxStrokes();
  testTooSmallRejected();
  testEnabled();
  testSecondPointerIgnored();
  testMouseButtonAndTouch();
  testPointerCancel();
  testFade();
  testClear();
  testPointerDownDefaults();
  testRenderNeverThrows();
  testDestroy();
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
