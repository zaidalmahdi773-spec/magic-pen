'use strict';

// Headless harness for the side stage in stage/. Loads its real scripts in a vm
// context with canvas/document mocks and no AudioContext.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const {
  ROOT,
  scriptsFromIndexHtml,
  makeCtxMock,
  makeCanvasMock,
} = require('./harness.js');

function resolveStageScript(name) {
  if (name.startsWith('../')) return name.slice(3);
  return `stage/${name.replace(/^\.\//, '')}`;
}

function makeElementStub() {
  return {
    hidden: true,
    textContent: '',
    className: '',
    listeners: {},
    attributes: {},
    focused: 0,
    style: {
      setProperty(name, value) { this[name] = String(value); },
      removeProperty(name) { delete this[name]; },
    },
    addEventListener(type, handler) {
      this.listeners[type] = handler;
    },
    setAttribute(name, value) {
      this.attributes[name] = String(value);
    },
    getAttribute(name) {
      return this.attributes[name];
    },
    focus() {
      this.focused += 1;
    },
    click() {
      if (typeof this.listeners.click === 'function') this.listeners.click({});
    },
  };
}

function loadStage(options = {}) {
  const seed = options.seed === undefined ? 1 : options.seed;
  const search = options.search === undefined ? `?seed=${seed}` : options.search;
  const dir = options.dir || 'stage';
  const rawScripts = Array.isArray(options.scripts) ? options.scripts : scriptsFromIndexHtml(`${options.dir || 'stage'}/index.html`);
  const scripts = rawScripts.map((name) => (dir === 'stage' ? resolveStageScript(name) : name.replace(/^\.\//, '')));

  const record = options.record === false;
  const ctx = makeCtxMock({ record: !record });
  const canvas = makeCanvasMock({ ctx, record: !record });
  const elements = {};
  const getElement = (id) => {
    if (id === 'stage') return canvas;
    if (!elements[id]) elements[id] = makeElementStub();
    return elements[id];
  };

  const listeners = {};
  let rafCallback = null;
  const sandbox = {
    document: {
      getElementById: getElement,
      createElement(tag) {
        if (String(tag).toLowerCase() === 'canvas') return makeCanvasMock({ record: !record });
        return makeElementStub();
      },
      addEventListener(type, handler) {
        listeners[type] = handler;
      },
    },
    location: { search },
    devicePixelRatio: 1,
    Math,
    console,
    requestAnimationFrame(callback) {
      rafCallback = callback;
      return 1;
    },
    cancelAnimationFrame() {},
    addEventListener(type, handler) {
      listeners[type] = handler;
    },
    removeEventListener() {},
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  vm.createContext(sandbox);

  const baseDir = path.isAbsolute(dir) ? dir : path.join(ROOT, dir);
  for (let index = 0; index < scripts.length; index++) {
    const file = scripts[index];
    const full = file.startsWith('../')
      ? path.join(ROOT, file.slice(3))
      : dir === 'stage'
        ? path.join(ROOT, file)
        : path.join(baseDir, file.replace(/^stage\//, ''));
    const code = fs.readFileSync(full, 'utf8');
    vm.runInContext(code, sandbox, { filename: full });
    // The manifest loads the campaign's level files in the browser; headless
    // runs expand the same list here so a new level needs no test change.
    if (file === 'levels/manifest.js' && Array.isArray(sandbox.CAMPAIGN_FILES)) {
      const files = sandbox.CAMPAIGN_FILES
        .map((name) => String(name).replace(/^\.\//, ''))
        .filter((name) => !scripts.includes(name));
      scripts.splice(index + 1, 0, ...files);
    }
  }

  const stage = sandbox.window.__stage;
  if (!stage) throw new Error('__stage is missing after loading the stage scripts');

  function step(n, dt = 1 / 60, input = null) {
    const count = Number(n);
    for (let i = 0; i < count; i++) stage.step(dt, input);
    return stage.getState();
  }

  return {
    sandbox,
    context: sandbox,
    stage,
    seed,
    scripts,
    canvas,
    ctx,
    elements,
    state: () => stage.getState(),
    digest: () => stage.digest(),
    stroke: (points, strokeOptions) => stage.stroke(points, strokeOptions),
    render: () => stage.render(),
    step,
    reset: (nextSeed) => stage.reset(nextSeed === undefined ? seed : nextSeed),
    run(code, filename = 'stage-inline') {
      return vm.runInContext(code, sandbox, { filename });
    },
    get rafCallback() {
      return rafCallback;
    },
  };
}

module.exports = { loadStage, resolveStageScript };
