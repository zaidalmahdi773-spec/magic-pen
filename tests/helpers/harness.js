'use strict';

// Shared headless harness: loads the real game scripts in a vm context with DOM mocks.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..', '..');
const CANVAS_RECT = Object.freeze({ left: 100, top: 50, width: 450, height: 225 });

// Returns the project-relative script order exactly as index.html loads it.
function scriptsFromIndexHtml(page = 'index.html') {
  const html = fs.readFileSync(path.join(ROOT, page), 'utf8');
  const scripts = [];
  const pattern = /<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["'][^>]*>/gi;
  let match;
  while ((match = pattern.exec(html)) !== null) {
    scripts.push(match[1].replace(/^\.\//, ''));
  }
  return scripts;
}

function readProjectFile(file) {
  return fs.readFileSync(path.join(ROOT, file), 'utf8');
}

function makeCtxMock(options = {}) {
  const record = options.record !== false;
  const ctx = {
    fillStyle: '#000000',
    strokeStyle: '#000000',
    globalAlpha: 1,
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    font: '',
    textAlign: 'start',
    textBaseline: 'alphabetic',
    direction: 'ltr',
    lineDashOffset: 0,
    shadowBlur: 0,
    shadowColor: '#000000',
    shadowOffsetX: 0,
    shadowOffsetY: 0,
    miterLimit: 10,
    calls: [],
    totalCalls: 0,
  };
  const methods = [
    'save', 'restore', 'beginPath', 'closePath', 'moveTo', 'lineTo', 'arc',
    'stroke', 'fill', 'fillRect', 'strokeRect', 'clearRect', 'translate',
    'rotate', 'scale', 'fillText', 'setLineDash', 'ellipse', 'arcTo',
    'quadraticCurveTo', 'bezierCurveTo', 'clip', 'rect', 'drawImage',
    'setTransform', 'resetTransform', 'transform', 'strokeText', 'roundRect',
  ];
  for (const name of methods) {
    ctx[name] = (...args) => {
      if (!record) return;
      ctx.calls.push({ name, args });
      ctx.totalCalls++;
    };
  }
  // Canvas features used by the side stage; harmless extras for the main game.
  ctx.measureText = (text) => ({ width: String(text).length * 6, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2 });
  const gradient = { addColorStop() {}, setTransform() {} };
  ctx.createLinearGradient = () => gradient;
  ctx.createRadialGradient = () => gradient;
  ctx.createPattern = () => ({ setTransform() {} });
  ctx.getImageData = (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(0, w * h * 4)) });
  ctx.putImageData = () => {};
  ctx.createImageData = (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(0, w * h * 4)) });
  return ctx;
}

function makeCanvasMock(options = {}) {
  const ctx = options.ctx || makeCtxMock(options);
  const canvasListeners = {};
  const captureCalls = [];
  const releaseCalls = [];

  const canvas = {
    width: 0,
    height: 0,
    style: {},
    _ctx: ctx,
    _canvasListeners: canvasListeners,
    _captureCalls: captureCalls,
    _releaseCalls: releaseCalls,
    getContext: () => ctx,
    addEventListener(type, handler) {
      if (!canvasListeners[type]) canvasListeners[type] = [];
      canvasListeners[type].push(handler);
    },
    removeEventListener(type, handler) {
      const list = canvasListeners[type] || [];
      const index = list.indexOf(handler);
      if (index >= 0) list.splice(index, 1);
    },
    getBoundingClientRect: () => ({ ...CANVAS_RECT }),
    setPointerCapture: (id) => captureCalls.push(id),
    releasePointerCapture: (id) => releaseCalls.push(id),
    dispatch(type, event) {
      const list = (canvasListeners[type] || []).slice();
      if (list.length === 0) throw new Error(`no listener for ${type}`);
      for (const handler of list) handler(event);
    },
  };
  return canvas;
}

function makeTemplatesCode(mode) {
  if (mode === 'synthetic') {
    const json = JSON.parse(readProjectFile('data/synthetic-templates.json'));
    const doc = { meta: { source: 'synthetic' }, ...json };
    return 'const GESTURE_TEMPLATES = ' + JSON.stringify(doc) + ';\n';
  }
  return null;
}

// Older tests keep the behavior before effects and focus slowdown: fx=off unless the test opts in.
function withDefaultFxOff(search) {
  if (search === undefined) return '?ai=off&fx=off';
  const text = typeof search === 'string' ? search : '';
  if (/(^|[?&])fx=/.test(text)) return text;
  return text + (text ? '&' : '?') + 'fx=off';
}

function loadGame(options = {}) {
  const scripts = Array.isArray(options.scripts) ? options.scripts.slice() : scriptsFromIndexHtml();
  const templateMode = options.templates || 'project';
  if (!['project', 'synthetic', 'none'].includes(templateMode)) {
    throw new Error(`Unknown templates mode: ${templateMode}`);
  }
  if (options.configTransform !== undefined && typeof options.configTransform !== 'function') {
    throw new Error('configTransform must be a function');
  }

  const record = options.record !== false;
  const ctx = makeCtxMock({ record });
  const canvas = makeCanvasMock({ ctx, record });
  const restartListeners = {};
  const elements = {
    game: canvas,
    overlay: { hidden: true },
    'winner-text': { textContent: '' },
    restart: {
      focused: 0,
      addEventListener(type, handler) {
        restartListeners[type] = handler;
      },
      focus() {
        this.focused++;
      },
    },
  };

  let rafCallback = null;
  let timeMs = 0;
  const sandbox = {
    document: { getElementById: (id) => elements[id] },
    location: { search: withDefaultFxOff(options.search) },
    requestAnimationFrame(callback) {
      rafCallback = callback;
      return 1;
    },
    cancelAnimationFrame() {},
    Math,
    console,
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  vm.createContext(sandbox);

  const syntheticTemplatesCode = makeTemplatesCode(templateMode);
  let configReplaced = false;
  for (const file of scripts) {
    if (file === 'data/templates.js') {
      if (templateMode === 'none') continue;
      if (templateMode === 'synthetic') {
        vm.runInContext(syntheticTemplatesCode, sandbox, { filename: file });
        continue;
      }
    }
    let code = readProjectFile(file);
    if (file === 'config.js' && typeof options.configTransform === 'function') {
      const original = code;
      code = options.configTransform(code);
      if (code === original) {
        throw new Error('configTransform made no replacement in config.js');
      }
      configReplaced = true;
    }
    vm.runInContext(code, sandbox, { filename: file });
  }

  function frame(deltaMs) {
    timeMs += deltaMs;
    const callback = rafCallback;
    if (typeof callback !== 'function') {
      throw new Error('requestAnimationFrame callback was not scheduled');
    }
    rafCallback = null;
    if (record) ctx.calls.length = 0;
    callback(timeMs);
  }

  function frames(count, deltaMs) {
    for (let i = 0; i < count; i++) frame(deltaMs);
  }

  function clickRestart() {
    if (typeof restartListeners.click !== 'function') {
      throw new Error('restart click listener is missing');
    }
    restartListeners.click();
  }

  function pointer(type, x, y, pointerOptions = {}) {
    const id = pointerOptions.id !== undefined ? pointerOptions.id : 1;
    const pointerType = pointerOptions.pointerType || 'mouse';
    const button = pointerOptions.button !== undefined ? pointerOptions.button : 0;
    const width = canvas.width || 900;
    const height = canvas.height || 450;
    const scaleX = CANVAS_RECT.width / width;
    const scaleY = CANVAS_RECT.height / height;
    const event = {
      pointerId: id,
      pointerType,
      button,
      clientX: CANVAS_RECT.left + x * scaleX,
      clientY: CANVAS_RECT.top + y * scaleY,
      defaultPrevented: false,
      preventDefault() {
        this.defaultPrevented = true;
      },
    };
    canvas.dispatch(type, event);
    return event;
  }

  function drawStroke(points, strokeOptions = {}) {
    if (!Array.isArray(points) || points.length === 0) throw new Error('drawStroke needs at least one point');
    const id = strokeOptions.id !== undefined ? strokeOptions.id : 1;
    const coord = (p) => (Array.isArray(p) ? { x: p[0], y: p[1] } : { x: p.x, y: p.y });
    const first = coord(points[0]);
    pointer('pointerdown', first.x, first.y, { id });
    for (let i = 1; i < points.length; i++) {
      const p = coord(points[i]);
      pointer('pointermove', p.x, p.y, { id });
    }
    const last = coord(points[points.length - 1]);
    pointer('pointerup', last.x, last.y, { id });
  }

  function read() {
    return vm.runInContext(`(() => {
      const sim = game.sim;
      const inkSide = CONFIG.drawing.owner === 'red' ? 'red' : 'blue';
      return {
        blue: sim.fighters.blue,
        red: sim.fighters.red,
        winner: sim.winner,
        firstStriker: sim.firstStriker,
        CONFIG,
        drawing: game.drawing,
        recognizer: game.recognizer,
        lastRecognition: game.ui.lastRecognition,
        lastPlacement: game.ui.lastPlacement,
        toast: game.ui.toast,
        ink: sim.inks[inkSide],
        world: sim.world,
        projectiles: sim.projectiles,
      };
    })()`, sandbox);
  }

  function state() {
    return vm.runInContext('window.__debug.getState()', sandbox);
  }

  const G = {
    context: sandbox,
    sandbox,
    canvas,
    elements,
    ctx,
    ctxCalls: ctx.calls,
    captureCalls: canvas._captureCalls,
    releaseCalls: canvas._releaseCalls,
    canvasListeners: canvas._canvasListeners,
    scripts,
    templates: templateMode,
    configReplaced,
    frame,
    frames,
    clickRestart,
    pointer,
    drawStroke,
    read,
    state,
    run(code, filename = 'inline') {
      return vm.runInContext(code, sandbox, { filename });
    },
  };
  Object.defineProperty(G, 'timeMs', { get: () => timeMs });
  return G;
}

module.exports = {
  ROOT,
  CANVAS_RECT,
  scriptsFromIndexHtml,
  loadGame,
  makeCtxMock,
  makeCanvasMock,
};
