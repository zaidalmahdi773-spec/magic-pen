'use strict';

// Dependency-free Chrome headless automation over CDP: static server, browser lifecycle, pages, manual clock.
const fs = require('fs');
const http = require('http');
const net = require('net');
const os = require('os');
const path = require('path');
const { spawn, spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
};

const MANUAL_CLOCK_SOURCE = `(() => {
  const state = {
    now: 0,
    callbacks: new Map(),
    nextId: 1,
    epoch: 1700000000000,
    steps: 0,
  };
  Object.defineProperty(performance, 'now', {
    value: () => state.now,
    configurable: true,
    writable: true,
  });
  Date.now = () => state.epoch + state.now;
  window.requestAnimationFrame = (callback) => {
    if (typeof callback !== 'function') throw new TypeError('requestAnimationFrame callback must be a function');
    const id = state.nextId++;
    state.callbacks.set(id, callback);
    return id;
  };
  window.cancelAnimationFrame = (id) => {
    state.callbacks.delete(id);
  };
  window.__manualClock = state;
  window.__manualClockAdvance = (totalMs, stepMs) => {
    let remaining = Number(totalMs);
    if (!Number.isFinite(remaining) || remaining <= 0) return state.now;
    const step = Number(stepMs) > 0 ? Number(stepMs) : 16.67;
    let guard = 0;
    while (remaining > 1e-9 && guard < 1000000) {
      guard++;
      const delta = Math.min(step, remaining);
      remaining -= delta;
      state.now += delta;
      state.steps++;
      const batch = Array.from(state.callbacks.entries());
      state.callbacks.clear();
      for (const entry of batch) {
        entry[1](state.now);
      }
    }
    return state.now;
  };
})();`;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function findChrome() {
  const candidates = [];
  if (process.env.CHROME_PATH) candidates.push(process.env.CHROME_PATH);
  if (process.platform === 'win32') {
    const roots = [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA].filter(Boolean);
    for (const root of roots) {
      candidates.push(path.join(root, 'Google', 'Chrome', 'Application', 'chrome.exe'));
      candidates.push(path.join(root, 'Google', 'Chrome Beta', 'Application', 'chrome.exe'));
      candidates.push(path.join(root, 'Chromium', 'Application', 'chrome.exe'));
    }
  } else if (process.platform === 'darwin') {
    candidates.push('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome');
    candidates.push('/Applications/Chromium.app/Contents/MacOS/Chromium');
    candidates.push('/Applications/Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary');
  } else {
    for (const command of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) {
      const result = spawnSync('which', [command], { encoding: 'utf8' });
      if (result.status === 0 && result.stdout) {
        const found = result.stdout.trim().split(/\r?\n/)[0];
        if (found) candidates.push(found);
      }
    }
  }
  for (const candidate of candidates) {
    try {
      if (candidate && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
    } catch (error) {
      // Keep looking.
    }
  }
  const message = 'لم يتم العثور على Google Chrome. ثبّت Chrome أو اضبط متغير البيئة CHROME_PATH على مسار تنفيذ Chrome.';
  console.error(message);
  const error = new Error(message);
  error.code = 'NO_CHROME';
  throw error;
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      server.close(() => resolve(port));
    });
  });
}

function startStaticServer(options = {}) {
  const root = path.resolve(options.root || ROOT);
  const blockPaths = new Set((options.blockPaths || []).map((item) => String(item).replace(/^\/+/, '').replace(/\\/g, '/')));
  const transforms = options.transforms && typeof options.transforms === 'object' ? options.transforms : {};
  const server = http.createServer((req, res) => {
    const send = (status, type, body) => {
      res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
      res.end(body);
    };
    try {
      const requestedPath = decodeURIComponent((req.url || '/').split('?')[0]);
      const relative = requestedPath === '/' ? 'index.html' : requestedPath.replace(/^\/+/, '');
      const normalized = path.posix.normalize(relative);
      if (normalized.startsWith('..') || normalized.includes('/../')) {
        send(404, MIME_TYPES['.txt'], 'Not found');
        return;
      }
      if (blockPaths.has(normalized)) {
        send(404, MIME_TYPES['.txt'], 'Not found');
        return;
      }
      const fullPath = path.resolve(root, normalized);
      if (fullPath !== root && !fullPath.startsWith(root + path.sep)) {
        send(404, MIME_TYPES['.txt'], 'Not found');
        return;
      }
      fs.readFile(fullPath, (error, data) => {
        if (error) {
          send(404, MIME_TYPES['.txt'], 'Not found');
          return;
        }
        const type = MIME_TYPES[path.extname(fullPath).toLowerCase()] || 'application/octet-stream';
        const transform = transforms[normalized];
        if (typeof transform === 'function') {
          try {
            const transformed = transform(data.toString('utf8'));
            send(200, type, Buffer.from(String(transformed), 'utf8'));
          } catch (transformError) {
            send(500, MIME_TYPES['.txt'], `Transform failed for ${normalized}`);
          }
          return;
        }
        send(200, type, data);
      });
    } catch (error) {
      send(400, MIME_TYPES['.txt'], 'Bad request');
    }
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    const port = options.port === undefined ? 0 : Number(options.port);
    server.listen(port, '127.0.0.1', () => {
      const actualPort = server.address().port;
      resolve({
        server,
        port: actualPort,
        url: `http://127.0.0.1:${actualPort}`,
        close() {
          return new Promise((done) => {
            try {
              server.close(() => done());
              server.closeAllConnections?.();
            } catch (error) {
              done();
            }
          });
        },
      });
    });
  });
}

class CdpConnection {
  constructor(url) {
    this.url = url;
    this.ws = null;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
    this.closed = false;
  }

  open() {
    if (typeof WebSocket === 'undefined') {
      return Promise.reject(new Error('WebSocket global is unavailable; Node.js 22+ is required for browser tools.'));
    }
    return new Promise((resolve, reject) => {
      let settled = false;
      const ws = new WebSocket(this.url);
      this.ws = ws;
      ws.addEventListener('open', () => {
        if (settled) return;
        settled = true;
        resolve(this);
      });
      ws.addEventListener('error', (event) => {
        if (!settled) {
          settled = true;
          reject(new Error(`CDP WebSocket error: ${event && event.message ? event.message : 'connection failed'}`));
        }
      });
      ws.addEventListener('close', () => {
        this.closed = true;
        for (const pending of this.pending.values()) {
          pending.reject(new Error('CDP connection closed'));
        }
        this.pending.clear();
        if (!settled) {
          settled = true;
          reject(new Error('CDP WebSocket closed before open'));
        }
      });
      ws.addEventListener('message', (event) => {
        let message;
        try {
          message = JSON.parse(typeof event.data === 'string' ? event.data : String(event.data));
        } catch (error) {
          return;
        }
        if (message.id !== undefined) {
          const pending = this.pending.get(message.id);
          if (!pending) return;
          this.pending.delete(message.id);
          if (message.error) {
            const error = new Error(`${pending.method}: ${message.error.message || JSON.stringify(message.error)}`);
            error.code = message.error.code;
            pending.reject(error);
          } else {
            pending.resolve(message.result || {});
          }
          return;
        }
        if (message.method) {
          const handlers = this.listeners.get(message.method);
          if (handlers) {
            for (const handler of handlers.slice()) handler(message.params || {}, message.sessionId);
          }
        }
      });
    });
  }

  send(method, params = {}, sessionId = undefined) {
    if (this.closed || !this.ws) return Promise.reject(new Error('CDP connection is not open'));
    const id = this.nextId++;
    const payload = { id, method, params };
    if (sessionId) payload.sessionId = sessionId;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject, method });
      try {
        this.ws.send(JSON.stringify(payload));
      } catch (error) {
        this.pending.delete(id);
        reject(error);
      }
    });
  }

  on(method, handler) {
    if (!this.listeners.has(method)) this.listeners.set(method, []);
    this.listeners.get(method).push(handler);
    return () => {
      const handlers = this.listeners.get(method);
      if (!handlers) return;
      const index = handlers.indexOf(handler);
      if (index >= 0) handlers.splice(index, 1);
    };
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    try {
      if (this.ws) this.ws.close();
    } catch (error) {
      // Ignore close failures.
    }
  }
}

function remoteObjectText(object) {
  if (!object) return '';
  if ('value' in object) {
    return typeof object.value === 'string' ? object.value : JSON.stringify(object.value);
  }
  if (object.unserializableValue !== undefined) return String(object.unserializableValue);
  if (object.description !== undefined) return String(object.description);
  return object.type || '';
}

function matchesPattern(text, pattern) {
  if (pattern instanceof RegExp) {
    pattern.lastIndex = 0;
    return pattern.test(text);
  }
  return text.includes(String(pattern));
}

class Page {
  constructor(browser, sessionId, targetId) {
    this.browser = browser;
    this.sessionId = sessionId;
    this.targetId = targetId;
    this.conn = browser.conn;
    this.width = browser.width;
    this.height = browser.height;
    this.rawErrors = [];
    this.ignoredPatterns = [];
    this.unsubscribers = [];
    this.eventWaiters = new Map();
    this.mouseButtons = 0;
    this.closed = false;
    this.manualClockUsed = false;
    this.hasGoto = false;
    this.manualClockScriptId = null;
    this.mouse = {
      move: (x, y) => this.mouseMove(x, y),
      down: (x, y) => this.mouseDown(x, y),
      up: (x, y) => this.mouseUp(x, y),
      click: (x, y) => this.mouseClick(x, y),
      drag: (points, options) => this.mouseDrag(points, options),
    };
  }

  async init() {
    const on = (method, handler) => {
      const off = this.conn.on(method, (params, sessionId) => {
        if (sessionId === this.sessionId) handler(params || {});
      });
      this.unsubscribers.push(off);
    };
    on('Runtime.exceptionThrown', (params) => {
      const details = params.exceptionDetails || {};
      let text = details.text || 'Uncaught exception';
      if (details.exception) {
        text = details.exception.description || remoteObjectText(details.exception) || text;
      }
      if (details.url || details.lineNumber !== undefined) {
        text += ` [${details.url || ''}:${details.lineNumber !== undefined ? details.lineNumber + 1 : '?'}]`;
      }
      this.rawErrors.push(text);
    });
    on('Runtime.consoleAPICalled', (params) => {
      if (params.type !== 'error') return;
      const text = (params.args || []).map(remoteObjectText).join(' ');
      this.rawErrors.push(text || 'console.error');
    });
    on('Log.entryAdded', (params) => {
      const entry = params.entry || {};
      if (entry.level !== 'error') return;
      const text = `${entry.text || 'Log error'}${entry.url ? ` [${entry.url}]` : ''}`;
      this.rawErrors.push(text);
    });
    on('Page.loadEventFired', () => this.emitEvent('Page.loadEventFired', {}));
    await this.send('Page.enable');
    await this.send('Runtime.enable');
    await this.send('Log.enable');
    await this.send('Emulation.setDeviceMetricsOverride', {
      width: this.width,
      height: this.height,
      deviceScaleFactor: 1,
      mobile: false,
    });
  }

  send(method, params = {}) {
    if (this.closed) return Promise.reject(new Error('Page is closed'));
    return this.conn.send(method, params, this.sessionId);
  }

  async useManualClock() {
    if (this.hasGoto) throw new Error('useManualClock() must be called before goto()');
    this.manualClockUsed = true;
    const result = await this.send('Page.addScriptToEvaluateOnNewDocument', { source: MANUAL_CLOCK_SOURCE });
    this.manualClockScriptId = result.identifier || null;
  }

  async advance(ms, stepMs = 16.67) {
    if (!this.manualClockUsed) throw new Error('advance() requires useManualClock() before goto()');
    return this.evaluate(`window.__manualClockAdvance(${Number(ms)}, ${Number(stepMs)})`);
  }

  emitEvent(method, params) {
    const waiters = this.eventWaiters.get(method);
    if (!waiters || waiters.length === 0) return;
    this.eventWaiters.delete(method);
    for (const waiter of waiters) waiter.resolve(params);
  }

  waitForEvent(method, timeoutMs = 15000) {
    return new Promise((resolve, reject) => {
      const waiter = {
        resolve: (params) => {
          clearTimeout(timer);
          resolve(params);
        },
        reject: (error) => {
          clearTimeout(timer);
          reject(error);
        },
      };
      const timer = setTimeout(() => {
        const waiters = this.eventWaiters.get(method) || [];
        const index = waiters.indexOf(waiter);
        if (index >= 0) waiters.splice(index, 1);
        reject(new Error(`Timed out after ${timeoutMs}ms waiting for ${method}`));
      }, timeoutMs);
      if (!this.eventWaiters.has(method)) this.eventWaiters.set(method, []);
      this.eventWaiters.get(method).push(waiter);
    });
  }

  async goto(relativePath) {
    const target = /^https?:\/\//i.test(relativePath)
      ? relativePath
      : `${this.browser.baseUrl}/${String(relativePath).replace(/^\/+/, '')}`;
    const loadPromise = this.waitForEvent('Page.loadEventFired', 15000);
    await this.send('Page.navigate', { url: target });
    await loadPromise;
    this.hasGoto = true;
    return target;
  }

  async evaluate(expressionOrFunction, ...args) {
    let expression;
    if (typeof expressionOrFunction === 'function') {
      const argText = args.map((arg) => {
        const text = JSON.stringify(arg);
        return text === undefined ? 'undefined' : text;
      }).join(',');
      expression = `(${expressionOrFunction.toString()})(${argText})`;
    } else {
      expression = String(expressionOrFunction);
    }
    const result = await this.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
      userGesture: true,
    });
    if (result.exceptionDetails) {
      const details = result.exceptionDetails;
      const message = (details.exception && (details.exception.description || details.exception.value)) ||
        details.text || 'evaluation failed';
      throw new Error(`Page.evaluate failed: ${message}`);
    }
    const remote = result.result || {};
    if ('value' in remote) return remote.value;
    if (remote.type === 'undefined') return undefined;
    if (remote.unserializableValue === 'NaN') return NaN;
    if (remote.unserializableValue === 'Infinity') return Infinity;
    if (remote.unserializableValue === '-Infinity') return -Infinity;
    if (remote.unserializableValue === '-0') return -0;
    return remote.value;
  }

  async waitFor(predicateExpr, timeoutMs = 5000) {
    const expression = typeof predicateExpr === 'function'
      ? `(${predicateExpr.toString()})()`
      : predicateExpr;
    const started = Date.now();
    let lastError = null;
    while (Date.now() - started <= timeoutMs) {
      try {
        const value = await this.evaluate(`Boolean(${expression})`);
        if (value) return true;
      } catch (error) {
        lastError = error;
      }
      await sleep(25);
    }
    const suffix = lastError ? ` (${lastError.message})` : '';
    throw new Error(`waitFor timed out after ${timeoutMs}ms: ${expression}${suffix}`);
  }

  async screenshot(filePath, options = {}) {
    const params = { format: 'png', fromSurface: true, captureBeyondViewport: false };
    if (options.clip) {
      params.clip = {
        x: options.clip.x,
        y: options.clip.y,
        width: options.clip.width,
        height: options.clip.height,
        scale: options.clip.scale === undefined ? 1 : options.clip.scale,
      };
    }
    await sleep(10);
    const result = await this.send('Page.captureScreenshot', params);
    const buffer = Buffer.from(result.data || '', 'base64');
    if (filePath) {
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      fs.writeFileSync(filePath, buffer);
      return filePath;
    }
    return buffer;
  }

  ignore(patterns) {
    const list = Array.isArray(patterns) ? patterns : [patterns];
    for (const pattern of list) {
      if (pattern !== undefined && pattern !== null) this.ignoredPatterns.push(pattern);
    }
    return this;
  }

  consoleErrors(extraPatterns = []) {
    const patterns = this.ignoredPatterns.concat(Array.isArray(extraPatterns) ? extraPatterns : [extraPatterns]);
    return this.rawErrors.filter((text) => !patterns.some((pattern) => matchesPattern(text, pattern)));
  }

  async canvasToPage(x, y, selector = '#game') {
    return this.evaluate((sel, cx, cy) => {
      const el = document.querySelector(sel);
      if (!el) throw new Error(`canvas not found: ${sel}`);
      const rect = el.getBoundingClientRect();
      const width = el.width || rect.width;
      const height = el.height || rect.height;
      return {
        x: rect.left + (cx * rect.width) / width,
        y: rect.top + (cy * rect.height) / height,
      };
    }, selector, x, y);
  }

  async dispatchMouse(type, x, y, extra = {}) {
    const params = {
      type,
      x,
      y,
      button: extra.button || 'none',
      buttons: extra.buttons !== undefined ? extra.buttons : this.mouseButtons,
      clickCount: extra.clickCount !== undefined ? extra.clickCount : 0,
      pointerType: 'mouse',
    };
    await this.send('Input.dispatchMouseEvent', params);
  }

  async mouseMove(x, y) {
    await this.dispatchMouse('mouseMoved', x, y, { button: 'none', buttons: this.mouseButtons, clickCount: 0 });
  }

  async mouseDown(x, y) {
    await this.mouseMove(x, y);
    this.mouseButtons = 1;
    await this.dispatchMouse('mousePressed', x, y, { button: 'left', buttons: 1, clickCount: 1 });
  }

  async mouseUp(x, y) {
    this.mouseButtons = 0;
    await this.dispatchMouse('mouseReleased', x, y, { button: 'left', buttons: 0, clickCount: 1 });
  }

  async mouseClick(x, y) {
    await this.mouseDown(x, y);
    await this.mouseUp(x, y);
  }

  async mouseDrag(points, options = {}) {
    if (!Array.isArray(points) || points.length === 0) throw new Error('mouse.drag needs at least one point');
    const coord = (p) => (Array.isArray(p) ? { x: p[0], y: p[1] } : { x: p.x, y: p.y });
    const stepsPerSegment = options.stepsPerSegment === undefined ? 1 : Math.max(1, Number(options.stepsPerSegment));
    const delayMs = options.delayMs === undefined ? 0 : Number(options.delayMs);
    const first = coord(points[0]);
    await this.mouseMove(first.x, first.y);
    await this.mouseDown(first.x, first.y);
    for (let i = 1; i < points.length; i++) {
      const a = coord(points[i - 1]);
      const b = coord(points[i]);
      for (let step = 1; step <= stepsPerSegment; step++) {
        const t = step / stepsPerSegment;
        await this.mouseMove(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
        if (delayMs > 0) await sleep(delayMs);
      }
    }
    const last = coord(points[points.length - 1]);
    await this.mouseUp(last.x, last.y);
  }

  async close() {
    if (this.closed) return;
    this.closed = true;
    for (const off of this.unsubscribers) {
      try { off(); } catch (error) { /* ignore */ }
    }
    this.unsubscribers = [];
    for (const waiters of this.eventWaiters.values()) {
      for (const waiter of waiters) waiter.reject(new Error('Page closed'));
    }
    this.eventWaiters.clear();
    try {
      await this.browser.conn.send('Target.closeTarget', { targetId: this.targetId });
    } catch (error) {
      // Target may already be gone.
    }
    this.browser.pages.delete(this);
  }
}

class Browser {
  constructor(options) {
    this.width = options.width;
    this.height = options.height;
    this.baseUrl = options.baseUrl;
    this.server = options.server;
    this.child = options.child;
    this.conn = options.conn;
    this.userDataDir = options.userDataDir;
    this.pages = new Set();
    this.closed = false;
  }

  async newPage() {
    if (this.closed) throw new Error('Browser is closed');
    const created = await this.conn.send('Target.createTarget', { url: 'about:blank' });
    const attached = await this.conn.send('Target.attachToTarget', { targetId: created.targetId, flatten: true });
    const page = new Page(this, attached.sessionId, created.targetId);
    this.pages.add(page);
    try {
      await page.init();
    } catch (error) {
      await page.close();
      throw error;
    }
    return page;
  }

  async close() {
    if (this.closed) return;
    this.closed = true;
    for (const page of Array.from(this.pages)) {
      try { await page.close(); } catch (error) { /* ignore */ }
    }
    try { this.conn.close(); } catch (error) { /* ignore */ }
    if (this.child && this.child.pid) {
      await stopProcess(this.child);
    }
    try { await this.server.close(); } catch (error) { /* ignore */ }
    if (this.userDataDir) {
      await sleep(120);
      for (let attempt = 0; attempt < 5; attempt++) {
        try {
          fs.rmSync(this.userDataDir, { recursive: true, force: true, maxRetries: 2, retryDelay: 100 });
          break;
        } catch (error) {
          await sleep(150);
        }
      }
    }
  }
}

function stopProcess(child) {
  return new Promise((resolve) => {
    if (!child || child.exitCode !== null || !child.pid) {
      resolve();
      return;
    }
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(finish, 4000);
    child.once('exit', finish);
    if (process.platform === 'win32') {
      try {
        spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
      } catch (error) {
        try { child.kill(); } catch (killError) { /* ignore */ }
      }
    } else {
      try { child.kill('SIGTERM'); } catch (error) { /* ignore */ }
      setTimeout(() => {
        if (!done) {
          try { child.kill('SIGKILL'); } catch (error) { /* ignore */ }
        }
      }, 1500);
    }
  });
}

async function launch(options = {}) {
  // Chrome occasionally fails to start on busy Windows machines; retry the spawn once.
  let lastError = null;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      return await launchOnce(options);
    } catch (error) {
      lastError = error;
      if (error && error.code === 'NO_CHROME') throw error;
      if (attempt === 1) await sleep(300);
    }
  }
  throw lastError;
}

async function launchOnce(options = {}) {
  const chromePath = findChrome();
  const width = options.width === undefined ? 1000 : Number(options.width);
  const height = options.height === undefined ? 600 : Number(options.height);
  const blockPaths = options.blockPaths || [];
  const transforms = options.transforms || {};
  const server = await startStaticServer({ root: ROOT, blockPaths, transforms });
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fb-chrome-'));
  const args = [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    '--mute-audio',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--disable-background-networking',
    '--disable-sync',
    '--force-device-scale-factor=1',
    `--window-size=${width},${height}`,
    `--user-data-dir=${userDataDir}`,
    '--remote-debugging-port=0',
    'about:blank',
  ];
  if (process.platform === 'linux') {
    args.unshift('--disable-dev-shm-usage');
    if (typeof process.getuid === 'function' && process.getuid() === 0) args.unshift('--no-sandbox');
  }
  let stderrTail = '';
  const child = spawn(chromePath, args, { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
  child.stderr.on('data', (chunk) => {
    stderrTail = (stderrTail + String(chunk)).slice(-20000);
  });
  let conn = null;
  try {
    const portFile = path.join(userDataDir, 'DevToolsActivePort');
    const started = Date.now();
    let wsUrl = null;
    while (Date.now() - started < 15000) {
      if (child.exitCode !== null) {
        throw new Error(`Chrome exited early with code ${child.exitCode}: ${stderrTail.slice(-500)}`);
      }
      if (fs.existsSync(portFile)) {
        let portText = null;
        try {
          portText = fs.readFileSync(portFile, 'utf8');
        } catch (readError) {
          portText = null; // Chrome may still be writing the file on Windows.
        }
        if (portText) {
          const lines = portText.trim().split(/\r?\n/);
          if (lines.length >= 2 && lines[0] && lines[1]) {
            const port = Number(lines[0]);
            const wsPath = lines[1].startsWith('/') ? lines[1] : `/${lines[1]}`;
            wsUrl = `ws://127.0.0.1:${port}${wsPath}`;
            break;
          }
        }
      }
      await sleep(50);
    }
    if (!wsUrl) throw new Error(`Timed out waiting for Chrome DevTools port: ${stderrTail.slice(-500)}`);
    conn = new CdpConnection(wsUrl);
    await conn.open();
    return new Browser({
      width,
      height,
      baseUrl: server.url,
      server,
      child,
      conn,
      userDataDir,
    });
  } catch (error) {
    try { if (conn) conn.close(); } catch (closeError) { /* ignore */ }
    await stopProcess(child);
    try { await server.close(); } catch (closeError) { /* ignore */ }
    try { fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 }); } catch (rmError) { /* ignore */ }
    throw error;
  }
}

module.exports = {
  ROOT,
  findChrome,
  startStaticServer,
  launch,
  Page,
  Browser,
  CANVAS_MANUAL_CLOCK_SOURCE: MANUAL_CLOCK_SOURCE,
};
