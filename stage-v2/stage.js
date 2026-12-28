'use strict';

// Gameplay, smart hero AI, gesture recognition, physics, and synergy loop for "وادي الحبر".
// Plain script, zero external dependencies.

const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d');
const overlayEl = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlaySub = document.getElementById('overlay-sub');
const overlayBtn = document.getElementById('overlay-btn');

const DPR = Math.min(window.devicePixelRatio || 1, 2);
canvas.width = VIEW.width * DPR;
canvas.height = VIEW.height * DPR;

function sfx(name, param) {
  if (typeof AudioFx !== 'undefined' && AudioFx && typeof AudioFx.play === 'function') {
    AudioFx.play(name, param);
  }
}

// Read ?seed=N; otherwise draw one random seed at boot only.
function getSeed(search) {
  const match = /[?&]seed=(-?\d+)/.exec(String(search || ''));
  if (match) return Number(match[1]) >>> 0;
  return Math.floor(Math.random() * 4294967296) >>> 0; // SEED-SOURCE
}

// Third stream: visual-only effects. It must never reach the simulation.
const visualRng = new Rng(0x5eed);

const S = {
  status: 'playing', // 'playing' | 'paused' | 'dead' | 'won'
  seed: 0,
  rng: null,
  fxRng: null,
  tick: 0,
  deaths: 0,
  checkpoint: 0,
  time: 0,
  elapsed: 0,
  camX: 0,
  shake: 0,
  shakeX: 0,
  shakeY: 0,
  zoneIndex: 0,
  prevZoneIndex: 0,
  zoneBlend: 1,
  banner: null,
  toast: null,
  hurtFlash: 0,
  impactFlash: 0,
  hitStop: 0,
  drawDt: 0,
  casts: [],
  rocks: [],
  plates: [],
  doors: [],
  ropes: [],
  hints: {},
  inkSpent: 0,
  gateOpen: false,
  gateOpenTime: -10,
  enemiesTotal: 0,
  enemiesAlive: 0,
  kills: 0,
  hero: null,
  enemies: [],
  crates: [],
  pickups: [],
  // Sketchbook pages on the level and the live tracing session (task 09).
  pages: [],
  trace: null,
  checkpoints: [],
  projectiles: [],
  waves: [],
  particles: [],
  stains: [],
  moversPos: [],
  ink: INK.max,
  inks: null,
  inkSelected: 'magic',
  inkBarSide: 'left',
  breath: 4,
  command: 'forward', // 'forward' | 'back' | 'stop'
  // Timed black ink buffs. A new drawing refreshes the time, it never stacks.
  buffs: { power: 0, flow: 0 },
  // Saved black ink across stages. It never feeds the simulation.
  bank: 0,
  selfAtCheckpoint: INKS.self.start,
  bridges: [],
  walls: [],
  slashes: [],
  bolts: [],
  stroke: null,
  strokePreview: null,
  pending: null,
  pointerStart: null,
  combo: 0,
  maxCombo: 0,
  comboTimer: 0,
  comboPop: 0,
  powerHits: 0,
  nextId: 1,
  respawn: { x: START.x, y: START.y },
  overlayOpen: null,
  deadOverlayShown: false,
};

// ---------- ink pools (task 07) ----------
// S.ink always reads and writes the selected ink, so old call sites keep one
// number while every ink has its own counter.
Object.defineProperty(S, 'ink', {
  configurable: true,
  get() { return S.inks ? S.inks[S.inkSelected] : 0; },
  set(value) {
    if (!S.inks || S.inks[S.inkSelected] === undefined) return;
    S.inks[S.inkSelected] = clamp(Number(value) || 0, 0, INK.max);
  },
});

function makeInkPool() {
  const pool = {};
  for (const id of INK_ORDER) {
    const def = INKS[id];
    pool[id] = def && def.start !== undefined ? def.start : INK.max;
  }
  return pool;
}

function resetInks() {
  S.inks = makeInkPool();
  S.inkSelected = 'magic';
}

function inkAmount(id) {
  return S.inks && S.inks[id] !== undefined ? S.inks[id] : 0;
}

function addInk(id, amount) {
  if (!S.inks || S.inks[id] === undefined) return 0;
  S.inks[id] = clamp(S.inks[id] + amount, 0, INK.max);
  return S.inks[id];
}

// An ink fills at 40% of the current rate. Below the cheapest element cost it
// fills at the full current rate, so the player is never stuck near empty.
function inkFillRate(amount) {
  return amount < INK.costMin ? INK.regen : INK.regen * INK_FILL.share;
}

function inkIsUnlocked(id) {
  return Boolean(INKS[id]) && !INKS[id].locked;
}

function selectInk(id) {
  if (!inkIsUnlocked(id) || S.inkSelected === id) return S.inkSelected;
  S.inkSelected = id;
  // A pending drawing belongs to the ink it was drawn with.
  if (S.pending && typeof cancelPending === 'function') cancelPending();
  if (typeof updateInkUi === 'function') updateInkUi();
  return S.inkSelected;
}

// Cosmetic randomness goes through fxRng so gameplay stays seed-stable.
function fxRand() {
  return S.fxRng ? S.fxRng.next() : 0.5;
}

function createRngs(seed) {
  S.seed = Number(seed) >>> 0;
  S.rng = new Rng(S.seed);
  S.fxRng = new Rng((S.seed ^ 0x9e3779b9) >>> 0);
}

// ---------- input ----------
const keys = new Set();
window.addEventListener('keydown', (event) => {
  if (event.code === 'Space' || event.code.startsWith('Arrow')) event.preventDefault();
  if (event.repeat) return;
  keys.add(event.code);
  handleMetaKey(event.code);
});

window.addEventListener('keyup', (event) => keys.delete(event.code));
window.addEventListener('blur', () => keys.clear());

function handleMetaKey(code) {
  if (typeof AudioFx !== 'undefined') AudioFx.unlock();
  if (code === 'KeyR') {
    hideOverlay();
    resetLevel();
    return;
  }
  if (code === 'Escape' && S.pending) {
    cancelPending();
    return;
  }
  if (code === 'Escape' && devMenuEl && devMenuEl.hidden === false) {
    closeDevMenu();
    return;
  }
  if (code === 'Escape' && sketchbookEl && sketchbookEl.hidden === false) {
    closeSketchbook();
    return;
  }
  if (code === 'KeyP' || code === 'Escape') {
    if (S.status === 'playing') pauseGame();
    else if (S.status === 'paused') resumeGame();
    return;
  }
  if (code === 'KeyM') {
    toggleAudioMute();
    return;
  }
  const inkKey = /^Digit([1-5])$/.exec(code);
  if (inkKey) {
    const id = INK_ORDER[Number(inkKey[1]) - 1];
    if (inkIsUnlocked(id)) { selectInk(id); updateInkUi(); }
    else S.toast = { text: `${INKS[id].name} مقفل الآن`, t: 0 };
    return;
  }
  if (code === 'ArrowRight' || code === 'KeyD') { setCommand('forward'); return; }
  if (code === 'ArrowLeft' || code === 'KeyA') { setCommand('back'); return; }
  if (code === 'ArrowDown' || code === 'KeyS') { setCommand('stop'); return; }
  if ((code === 'Enter' || code === 'Space') && S.overlayOpen === 'pause') resumeGame();
}

function pauseGame() {
  if (S.status !== 'playing') return;
  S.status = 'paused';
  showOverlay('pause');
}

function resumeGame() {
  if (S.status !== 'paused') return;
  hideOverlay();
  if (devMenuEl) devMenuEl.hidden = true;
  S.status = 'playing';
}

// Next level in LEVELS order, or null on the last level.
function nextLevelInfo() {
  const index = LEVELS.findIndex((lv) => lv.id === LEVEL_ID);
  return index >= 0 && index + 1 < LEVELS.length ? LEVELS[index + 1] : null;
}

function goToLevel(id) {
  const url = `?level=${id}`;
  if (typeof location === 'undefined' || !location) return;
  try {
    if (typeof location.assign === 'function') location.assign(url);
    else location.href = url;
  } catch (e) { /* headless */ }
}

function computeRank() {
  let score = 0;
  if (S.hero.damageTaken <= 45) score += 3;
  else if (S.hero.damageTaken <= 95) score += 2;
  else if (S.hero.damageTaken <= 160) score += 1;
  if (S.elapsed <= 95) score += 3;
  else if (S.elapsed <= 145) score += 2;
  else if (S.elapsed <= 210) score += 1;
  if (S.maxCombo >= 10) score += 2;
  else if (S.maxCombo >= 5) score += 1;
  if (S.powerHits >= 5) score += 2;
  else if (S.powerHits >= 2) score += 1;
  if (score >= 9) return 'S';
  if (score >= 7) return 'A';
  if (score >= 4) return 'B';
  return 'C';
}

function computeStars() {
  if (S.status !== 'won') return 0;
  let stars = 1;
  if (S.deaths === 0) stars += 1;
  if ((S.inkSpent || 0) < 600) stars += 1;
  return stars;
}

function showOverlay(kind) {
  S.overlayOpen = kind;
  if (!overlayEl) return; // headless / vm: no DOM writes
  overlayEl.hidden = false;
  overlayTitle.className = kind === 'won' ? 'win' : '';
  if (kind === 'pause') {
    overlayTitle.textContent = 'توقف مؤقت';
    overlaySub.textContent = 'اضغط P أو Esc للمتابعة • M لكتم الصوت.';
    overlayBtn.textContent = 'متابعة';
  } else if (kind === 'dead') {
    overlayTitle.textContent = 'لقد هُزمت!';
    overlaySub.textContent = `وصلت إلى ${Math.round(clamp(S.hero.x / WORLD.width, 0, 1) * 100)}% من المرحلة. أعد المحاولة من آخر نقطة حفظ.`;
    overlayBtn.textContent = 'المحاولة من جديد';
  } else if (kind === 'won') {
    const rank = computeRank();
    const stars = computeStars();
    overlayTitle.textContent = `أكملت المرحلة! — ${stars} من 3 نجوم`;
    overlaySub.textContent = `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)} • التقييم ${rank} • الزمن ${formatTime(S.elapsed)} • الضرر ${Math.round(S.hero.damageTaken)} • أعلى كومبو ${S.maxCombo}x • حبر مستهلك ${S.inkSpent || 0}`;
    overlayBtn.textContent = nextLevelInfo() ? 'المرحلة التالية' : 'إعادة المرحلة';
  }
  if (typeof overlayBtn.focus === 'function') overlayBtn.focus();
}

function hideOverlay() {
  S.overlayOpen = null;
  if (overlayEl) overlayEl.hidden = true;
}

overlayBtn.addEventListener('click', () => {
  if (typeof AudioFx !== 'undefined') AudioFx.unlock();
  const kind = S.overlayOpen;
  if (kind === 'pause') resumeGame();
  else if (kind === 'dead') {
    hideOverlay();
    respawnHero();
  } else if (kind === 'won') {
    const next = nextLevelInfo();
    hideOverlay();
    if (next) goToLevel(next.id);
    else resetLevel();
  }
});

// ---------- player command & audio button ----------
const btnForward = document.getElementById('btn-forward');
const btnBack = document.getElementById('btn-back');
const btnStop = document.getElementById('btn-stop');
const btnMute = document.getElementById('btn-mute');

function setCommand(command) {
  if (command === 'advance') command = 'forward';
  if (command !== 'forward' && command !== 'back' && command !== 'stop') return;
  if (S.command === command) return;
  S.command = command;
  const labels = {
    forward: 'الأمر: تقدّم إلى الأمام',
    back: 'الأمر: تراجع إلى الخلف',
    stop: 'الأمر: توقّف — ارسم لمساعدته',
  };
  S.toast = { text: labels[command], t: 0 };
  updateCommandUi();
}

function updateCommandUi() {
  if (btnForward) btnForward.setAttribute('aria-pressed', String(S.command === 'forward'));
  if (btnBack) btnBack.setAttribute('aria-pressed', String(S.command === 'back'));
  if (btnStop) btnStop.setAttribute('aria-pressed', String(S.command === 'stop'));
}

function toggleAudioMute() {
  if (typeof AudioFx === 'undefined') return;
  const muted = AudioFx.toggleMute();
  if (btnMute) {
    btnMute.setAttribute('aria-pressed', String(muted));
    btnMute.textContent = muted ? '🔇 الصوت مغلق' : '🔊 الصوت';
  }
}

if (btnForward) btnForward.addEventListener('click', () => { if (typeof AudioFx !== 'undefined') AudioFx.unlock(); setCommand('forward'); });
if (btnBack) btnBack.addEventListener('click', () => { if (typeof AudioFx !== 'undefined') AudioFx.unlock(); setCommand('back'); });
if (btnStop) btnStop.addEventListener('click', () => { if (typeof AudioFx !== 'undefined') AudioFx.unlock(); setCommand('stop'); });
if (btnMute) btnMute.addEventListener('click', toggleAudioMute);

// ---------- saved black ink (task 08) ----------
// localStorage may be missing or blocked (file://, headless vm, private mode).
// Every read and write stays inside try/catch, and the bank never feeds the sim.
function readBank() {
  // The bank now lives in progress.js. Keep the memory copy in S for old code.
  if (typeof progressBank === 'function') {
    S.bank = progressBank();
    return S.bank;
  }
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(SELF.bankKey) : null;
    const value = raw === null || raw === '' ? 0 : Number(raw);
    S.bank = Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0;
  } catch (e) {
    S.bank = Number.isFinite(S.bank) && S.bank >= 0 ? Math.floor(S.bank) : 0;
  }
  return S.bank;
}

function saveBank() {
  if (typeof progressSetBank === 'function') {
    S.bank = progressSetBank(S.bank);
    return;
  }
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(SELF.bankKey, String(S.bank));
  } catch (e) { /* storage may be blocked */ }
}

// ---------- ink buttons, keys 1-4 and the empty dev menu ----------
const inkBarEl = document.getElementById('inkbar');
const btnInkSide = document.getElementById('btn-ink-side');
const btnPause = document.getElementById('btn-pause');
const devMenuEl = document.getElementById('devmenu');
const devCloseEl = document.getElementById('dev-close');
const devListEl = document.getElementById('dev-list');
const INK_BUTTONS = {};
for (const id of INK_ORDER) {
  INK_BUTTONS[id] = {
    button: document.getElementById('ink-' + id),
    count: document.getElementById('ink-count-' + id),
  };
}

function updateInkUi() {
  if (inkBarEl) inkBarEl.setAttribute('data-side', S.inkBarSide);
  for (const id of INK_ORDER) {
    const slot = INK_BUTTONS[id];
    if (!slot) continue;
    const value = Math.floor(inkAmount(id));
    if (slot.count && slot.count.textContent !== String(value)) slot.count.textContent = String(value);
    if (slot.button) {
      slot.button.setAttribute('aria-pressed', String(S.inkSelected === id));
      slot.button.setAttribute('aria-disabled', String(!inkIsUnlocked(id)));
      // An ink button appears at its first drawing, or when it holds a learned one.
      const visible = typeof progressInkVisible !== 'function' ||
        progressInkVisible(id) || S.inkSelected === id;
      slot.button.hidden = !visible;
    }
  }
}

for (const id of INK_ORDER) {
  const slot = INK_BUTTONS[id];
  if (!slot || !slot.button) continue;
  slot.button.addEventListener('click', () => {
    if (!inkIsUnlocked(id)) { S.toast = { text: `${INKS[id].name} مقفل الآن`, t: 0 }; return; }
    selectInk(id);
    updateInkUi();
  });
}

if (btnInkSide) {
  btnInkSide.addEventListener('click', () => {
    S.inkBarSide = S.inkBarSide === 'right' ? 'left' : 'right';
    updateInkUi();
  });
}

// The pause button stops the game and opens the dev menu with the saved ink.
function renderDevMenu() {
  if (!devListEl) return;
  const text = `الحبر المدّخر: ${S.bank}`;
  if (typeof devListEl.appendChild !== 'function' || typeof document.createElement !== 'function') {
    devListEl.textContent = text;
    return;
  }
  devListEl.textContent = '';
  const item = document.createElement('li');
  item.textContent = text;
  devListEl.appendChild(item);
}

function openDevMenu() {
  S.status = 'paused';
  S.overlayOpen = null;
  if (overlayEl) overlayEl.hidden = true;
  renderDevMenu();
  if (devMenuEl) devMenuEl.hidden = false;
}

function closeDevMenu() {
  if (devMenuEl) devMenuEl.hidden = true;
  if (S.status === 'paused') { S.status = 'playing'; S.overlayOpen = null; }
}

if (btnPause) btnPause.addEventListener('click', openDevMenu);
if (devCloseEl) devCloseEl.addEventListener('click', closeDevMenu);

// ---------- progress, sketchbook and pages (task 09) ----------
function drawingLabel(id) {
  return typeof DRAWINGS !== 'undefined' && DRAWINGS[id] ? DRAWINGS[id].label : id;
}

// Achievements pay into the progress bank; S keeps a copy for the HUD.
function announceAchievements(list) {
  if (!Array.isArray(list) || list.length === 0) return;
  const last = list[list.length - 1];
  S.toast = { text: `إنجاز: ${last.label}`, t: 0 };
  S.bank = typeof progressBank === 'function' ? progressBank() : S.bank;
}

// A drawing that is not learned yet stays a grey ghost: no cost and no cast.
function gateUnlearned(info) {
  if (!info || info.noTarget || info.noNeed) return info;
  if (typeof progressMarkInk === 'function' && info.ink) progressMarkInk(info.ink);
  if (typeof progressMarkSeen === 'function') progressMarkSeen(info.kind);
  if (typeof progressIsLearned !== 'function' || progressIsLearned(info.kind)) return info;
  return { ...info, cost: 0, label: 'لم تتعلمها بعد', unlearned: true };
}

const devBookEl = document.getElementById('dev-book');
const sketchbookEl = document.getElementById('sketchbook');
const sketchCloseEl = document.getElementById('sketch-close');
const sketchListEl = document.getElementById('sketch-list');

function sketchbookRows() {
  if (typeof DRAWINGS === 'undefined' || typeof DRAWING_ORDER === 'undefined') return [];
  return DRAWING_ORDER.map((id) => {
    const def = DRAWINGS[id];
    const state = typeof progressDrawingState === 'function' ? progressDrawingState(id) : 'learned';
    const stateLabel = state === 'learned' ? 'متعلمة' : state === 'seen' ? 'رأيتها ولم تتعلمها' : 'مجهولة';
    const inkName = INKS[def.ink] ? INKS[def.ink].label : def.ink;
    return {
      id, label: def.label, state, stateLabel, ink: def.ink, inkName,
      effect: def.effect, motion: def.motion,
    };
  });
}

function renderSketchbook() {
  const rows = sketchbookRows();
  const text = rows.map((row) =>
    `${row.label} — ${row.stateLabel} — حبر ${row.inkName} — ${row.motion} — ${row.effect}`).join('\n');
  if (!sketchListEl) return rows;
  sketchListEl.setAttribute('data-states', JSON.stringify(rows));
  if (typeof sketchListEl.appendChild !== 'function' || typeof document.createElement !== 'function') {
    sketchListEl.textContent = text;
    return rows;
  }
  sketchListEl.textContent = '';
  for (const row of rows) {
    const item = document.createElement('li');
    item.setAttribute('data-state', row.state);
    item.setAttribute('data-drawing', row.id);
    item.textContent = `${row.label} — ${row.stateLabel} — حبر ${row.inkName} — حركة: ${row.motion} — أثر: ${row.effect}`;
    sketchListEl.appendChild(item);
  }
  return rows;
}

function openSketchbook() {
  S.status = 'paused';
  S.overlayOpen = null;
  if (overlayEl) overlayEl.hidden = true;
  if (devMenuEl) devMenuEl.hidden = true;
  renderSketchbook();
  if (sketchbookEl) sketchbookEl.hidden = false;
}

function closeSketchbook() {
  if (sketchbookEl) sketchbookEl.hidden = true;
}

if (devBookEl) devBookEl.addEventListener('click', openSketchbook);
if (sketchCloseEl) sketchCloseEl.addEventListener('click', closeSketchbook);

// ---------- page tracing: a page stops the game and asks for 3 traces ----------
function startTrace(page) {
  S.trace = { id: page.id, gesture: page.gesture, reps: 0, need: 3, misses: 0 };
  S.status = 'tracing';
  S.stroke = null;
  S.strokePreview = null;
  S.pending = null;
  S.pointerStart = null;
  hideOverlay();
  S.toast = { text: `صفحة ${drawingLabel(page.gesture)} — تتبع الشكل ٣ مرات`, t: 0 };
  spawnRing(page.x, page.y, '#fbbf24', 16, 90);
  spawnBurst(page.x, page.y, '#fbbf24', 16, 220);
  sfx('pickup');
}

function traceStroke(points) {
  const trace = S.trace;
  if (!trace || !points || points.length < 3) return false;
  const info = classifyStroke(points, buildStrokeContext(points), null);
  if (!info || info.kind !== trace.gesture || info.noTarget) {
    trace.misses += 1;
    S.toast = { text: 'ليس هذا الشكل — أعد المحاولة', t: 0 };
    sfx('lowInk');
    return false;
  }
  trace.reps += 1;
  spawnRing(S.hero.x, S.hero.y - 46, '#fbbf24', 12, 70);
  if (trace.reps < trace.need) {
    S.toast = { text: `أحسنت — ${trace.reps} من ${trace.need}`, t: 0 };
    sfx('gold');
    return true;
  }
  if (typeof progressLearnPage === 'function') progressLearnPage(trace.id);
  const learnedCount = typeof progressSnapshot === 'function' ? progressSnapshot().learned.length : 0;
  const unlocked = typeof progressEvent === 'function' ? progressEvent('page', { id: trace.id, learned: learnedCount }) : [];
  S.trace = null;
  S.status = 'playing';
  S.toast = { text: `تعلمت: ${drawingLabel(trace.id)}`, t: 0 };
  spawnBurst(S.hero.x, S.hero.y - 46, '#fbbf24', 22, 300);
  spawnRing(S.hero.x, S.hero.y - 46, '#fbbf24', 18, 120);
  sfx('win');
  announceAchievements(unlocked);
  updateInkUi();
  return true;
}

// ---------- combo & ground ink stains ----------
function registerCombo(amount = 1) {
  S.combo += amount;
  S.comboTimer = 3.2;
  S.comboPop = 0.2;
  if (S.combo > S.maxCombo) S.maxCombo = S.combo;
}

function addInkBonus(amount, x, y, text) {
  addInk('magic', amount);
  if (text) spawnDamageText(x, y, text, '#c4b5fd', 0.65, 12.5);
}

function spawnStain(x, y, color, r = 22) {
  const dots = [];
  const count = 4 + Math.floor(fxRand() * 4);
  for (let i = 0; i < count; i++) {
    dots.push({
      dx: (fxRand() - 0.5) * r * 2.2,
      dy: (fxRand() - 0.5) * 6,
      r: 3 + fxRand() * 5,
    });
  }
  S.stains.push({ x, y, color, r, dots, life: 16, maxLife: 16 });
  if (S.stains.length > 28) S.stains.shift();
}

// ---------- drawing on the canvas ----------
function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / Math.max(1, rect.width)) * VIEW.width,
    y: ((event.clientY - rect.top) / Math.max(1, rect.height)) * VIEW.height,
  };
}

function addStrokePoint(pt) {
  const stroke = S.stroke;
  if (!stroke) return;
  const last = stroke.points[stroke.points.length - 1];
  const dist = last ? Math.hypot(pt.x - last.x, pt.y - last.y) : 99;
  if (last && dist < 3.5) return;
  stroke.points.push({ x: pt.x, y: pt.y, t: S.time });
  if (last && dist > 14 && fxRand() < 0.45) {
    // Ink flick droplets while drawing fast strokes!
    spawnParticle({
      type: 'dot', x: pt.x + S.camX, y: pt.y,
      vx: (pt.x - last.x) * 4 + (fxRand() - 0.5) * 70,
      vy: (pt.y - last.y) * 4 + (fxRand() - 0.5) * 70,
      life: 0.24, maxLife: 0.24, size: 2 + fxRand() * 1.8, color: '#1e293b', grav: 400,
    });
  }
  sfx('brush', dist / 12);
  S.strokePreview = gateUnlearned(classifyStroke(stroke.points, null, S.inkSelected));
}

function nowMs() {
  return typeof performance !== 'undefined' && performance && typeof performance.now === 'function'
    ? performance.now() : Date.now();
}

function isPendingCancel(pt) {
  return Boolean(pt) && pt.x >= PENDING_UI.x && pt.x <= PENDING_UI.x + PENDING_UI.w &&
    pt.y >= PENDING_UI.y && pt.y <= PENDING_UI.y + PENDING_UI.h;
}

function cancelPending() {
  S.pending = null;
  S.pointerStart = null;
  S.stroke = null;
  S.strokePreview = null;
}

canvas.addEventListener('pointerdown', (event) => {
  if ((S.status !== 'playing' && S.status !== 'tracing') || event.button > 0) return;
  if (typeof AudioFx !== 'undefined') AudioFx.unlock();
  event.preventDefault();
  const pt = canvasPoint(event);
  if (S.pending) {
    if (isPendingCancel(pt)) { cancelPending(); return; }
    // A tap confirms the pending drawing; a drag replaces it below.
    S.pointerStart = { x: pt.x, y: pt.y, t: nowMs() };
    return;
  }
  if (typeof canvas.setPointerCapture === 'function') {
    try { canvas.setPointerCapture(event.pointerId); } catch (e) { /* ignore */ }
  }
  S.pointerStart = null;
  S.stroke = { points: [pt] };
  S.strokePreview = null;
});

canvas.addEventListener('pointermove', (event) => {
  if (!S.stroke && S.pending && S.pointerStart) {
    const pt = canvasPoint(event);
    if (Math.hypot(pt.x - S.pointerStart.x, pt.y - S.pointerStart.y) >= PENDING_UI.move) {
      const start = S.pointerStart;
      S.pending = null;
      S.pointerStart = null;
      if (typeof canvas.setPointerCapture === 'function') {
        try { canvas.setPointerCapture(event.pointerId); } catch (e) { /* ignore */ }
      }
      S.stroke = { points: [{ x: start.x, y: start.y, t: S.time }] };
      S.strokePreview = null;
      addStrokePoint(pt);
    }
    return;
  }
  if (!S.stroke) return;
  event.preventDefault();
  addStrokePoint(canvasPoint(event));
});

// Releasing the finger keeps the drawing pending with its type already fixed.
function endStroke() {
  const stroke = S.stroke;
  S.stroke = null;
  S.strokePreview = null;
  S.pointerStart = null;
  if (!stroke) return;
  if (S.status === 'tracing') { traceStroke(stroke.points); return; }
  if (S.status !== 'playing') return;
  if (stroke.points.length < 2) return;
  const power = gateUnlearned(classifyStroke(stroke.points, buildStrokeContext(stroke.points), S.inkSelected));
  // The first drawing of an ink makes its button appear.
  updateInkUi();
  S.pending = {
    points: stroke.points,
    power,
    kind: power ? power.kind : null,
    cost: power ? power.cost : 0,
    age: 0,
  };
}

function confirmPending() {
  if (!S.pending) return false;
  const pending = S.pending;
  if (pending.power && pending.power.unlearned) {
    S.pending = null;
    S.toast = { text: 'لم تتعلمها بعد — ابحث عن صفحتها في المرحلة', t: 0 };
    return false;
  }
  if (pending.power && pending.power.noNeed) {
    S.pending = null;
    S.toast = { text: 'لا حاجة — الصحة كاملة', t: 0 };
    return false;
  }
  if (!pending.power || pending.power.noTarget) {
    S.pending = null;
    S.toast = {
      text: pending.power && pending.power.noTarget ? 'لا هدف — أعد الرسم' : 'غير مفهوم — أعد الرسم',
      t: 0,
    };
    return false;
  }
  const accepted = castPower(pending.power.kind, pending.power);
  if (accepted) S.pending = null;
  return accepted;
}

canvas.addEventListener('pointerup', (event) => {
  const start = S.pointerStart;
  S.pointerStart = null;
  if (S.stroke) { endStroke(); return; }
  if (!S.pending || !start) return;
  const pt = canvasPoint(event);
  const moved = Math.hypot(pt.x - start.x, pt.y - start.y);
  if (moved < PENDING_UI.move && nowMs() - start.t < PENDING_UI.time) confirmPending();
});
canvas.addEventListener('pointercancel', () => {
  S.stroke = null;
  S.strokePreview = null;
  S.pointerStart = null;
});
canvas.addEventListener('pointerleave', () => { if (S.stroke && S.stroke.points.length > 1) endStroke(); });

function pointToSegmentDist(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1;
  const l2 = dx * dx + dy * dy;
  if (l2 === 0) return Math.hypot(px - x1, py - y1);
  const t = clamp01(((px - x1) * dx + (py - y1) * dy) / l2);
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

// Ink cost from the drawn size: line length or closed-shape area, clamped.
function strokeInkCost(kind, info) {
  const closedShape = kind === 'rock' || kind === 'shield';
  const raw = closedShape
    ? (info.area || 0) * INK.areaRate
    : (info.perimeter || info.length || 0) * INK.lengthRate;
  return Math.round(clamp(raw, INK.costMin, INK.costMax));
}

const CAST_LABEL = Object.freeze({
  bridge: 'سطح حبر صلب! اعبر عليه', wall: 'جدار حبر! يصدّ القذائف',
  shield: 'درع بمحيط رسمتك!', slash: 'قطع!', rock: 'صخرة حبر!', strike: 'صعقة متسلسلة!',
  heal: 'علاج! صحة +25%', power: 'قوة! ضرر ×1.3 لـ30ث', flow: 'انسياب! سحر ×1.5 لـ20ث',
});

function castPower(kind, info) {
  if (S.status !== 'playing') return false;
  const p = S.hero;
  if (p.state === 'dead') return false;
  // Debug/API calls may pass only a point; make a minimal drawn path.
  if (!Array.isArray(info.points) || info.points.length < 2) {
    const cx = info.x, cy = info.y;
    const path = kind === 'wall'
      ? [{ x: cx, y: cy + 60 }, { x: cx, y: cy - 60 }]
      : kind === 'shield' || kind === 'rock'
        ? Array.from({ length: 12 }, (_, i) => ({ x: cx + Math.cos((i / 12) * Math.PI * 2) * 45, y: cy + Math.sin((i / 12) * Math.PI * 2) * 45 }))
        : [{ x: cx - 70, y: cy }, { x: cx + 70, y: cy }];
    info = {
      ...info, points: path,
      length: info.length || 160, perimeter: info.perimeter || 300,
      area: info.area || (kind === 'rock' || kind === 'shield' ? 6000 : 0),
    };
  }
  if (info.unlearned) {
    S.toast = { text: 'لم تتعلمها بعد — ابحث عن صفحتها في المرحلة', t: 0 };
    return false;
  }
  if (info.noNeed) {
    S.toast = { text: 'لا حاجة — الصحة كاملة', t: 0 };
    return false;
  }
  if (info.noTarget) {
    S.toast = { text: 'لا هدف — لا حبر ولا قوة', t: 0 };
    return false;
  }
  // Black ink effects have fixed costs, not a cost measured from the drawing.
  const fixedCost = { heal: SELF.healCost, power: SELF.powerCost, flow: SELF.flowCost }[kind];
  const cost = fixedCost !== undefined ? fixedCost : strokeInkCost(kind, info);
  const inkId = info.ink || INK_BY_KIND[kind] || 'magic';
  if (inkAmount(inkId) < cost) {
    const inkName = INKS[inkId] ? INKS[inkId].name : 'حبر';
    S.toast = { text: `${inkName} لا يكفي — انتظر قليلًا أو اضرب الأعداء`, t: 0 };
    spawnDamageText(p.x, p.y - 104, 'الحبر قليل', '#fca5a5', 0.65, 13);
    sfx('lowInk');
    return false;
  }
  addInk(inkId, -cost);
  S.inkSpent = (S.inkSpent || 0) + cost;
  // The ink runs along the line first; the shape becomes real after settle.
  S.casts.push({ kind, info, gold: Boolean(info.gold), cost, age: 0, settle: DRAW.settle });
  if (typeof progressEvent === 'function') announceAchievements(progressEvent('draw', { kind, gold: Boolean(info.gold) }));
  const label = CAST_LABEL[kind] || 'حبر!';
  S.toast = { text: info.gold ? `رسم متقن! ${label}` : label, t: 0 };
  if (info.gold) {
    // Quality shows as a white shimmer, never as a gold colour (task 07).
    sfx('gold');
    spawnBurst(info.x + S.camX, info.y, '#f8fafc', 14, 240);
    spawnRing(info.x + S.camX, info.y, '#e2e8f0', 10, 64);
  }
  return true;
}

function activateCast(cast) {
  const kind = cast.kind, info = cast.info, p = S.hero;
  const boost = cast.gold ? DRAW.goldBoost : 1;
  if (kind === 'bridge') {
    const pts = info.points
      .map((pt) => ({ x: clamp(pt.x + S.camX, 8, WORLD.width - 8), y: clamp(pt.y, 150, WORLD.floorY) }))
      .sort((a, b) => a.x - b.x);
    const x0 = pts[0].x, x1 = pts[pts.length - 1].x;
    let top = Infinity;
    for (const pt of pts) top = Math.min(top, pt.y);
    S.bridges.push({
      x: x0, w: Math.max(8, x1 - x0), y: top, pts,
      life: INK.bridgeLife * boost, maxLife: INK.bridgeLife * boost,
      age: 0, crossed: false, gold: cast.gold,
    });
    const cx = (x0 + x1) / 2;
    spawnRing(cx, top, cast.gold ? '#f8fafc' : '#67e8f9', 14, 72);
    spawnBurst(cx, top, cast.gold ? '#e2e8f0' : '#0e7490', 12, 170);
    addShake(2.2);
    sfx('bridge');
  } else if (kind === 'wall') {
    const pts = info.points.map((pt) => ({ x: clamp(pt.x + S.camX, 6, WORLD.width - 6), y: clamp(pt.y, 150, WORLD.floorY) }));
    let minY = Infinity, maxY = -Infinity, midX = 0;
    for (const pt of pts) {
      minY = Math.min(minY, pt.y);
      maxY = Math.max(maxY, pt.y);
      midX += pt.x;
    }
    midX /= pts.length;
    S.walls.push({
      id: S.nextId++, x: midX, y1: minY, y2: maxY, h: maxY - minY, w: 20, pts,
      hits: INK.wallHits, life: INK.wallLife * boost, maxLife: INK.wallLife * boost,
      age: 0, hitFlash: 0, gold: cast.gold,
    });
    spawnRing(midX, (minY + maxY) / 2, cast.gold ? '#f8fafc' : '#67e8f9', 16, 78);
    spawnBurst(midX, (minY + maxY) / 2, '#334155', 10, 160);
    addShake(2.4);
    sfx('wall');
  } else if (kind === 'shield') {
    const cx = p.x - S.camX, cy = p.y - 46;
    p.shieldT = INK.shieldLife * boost;
    p.shieldHits = INK.shieldHits;
    p.shieldShape = info.points.map((pt) => ({ dx: pt.x - cx, dy: pt.y - cy }));
    p.shieldGold = cast.gold;
    spawnRing(p.x, p.y - 46, cast.gold ? '#f8fafc' : '#a78bfa', 18, 92);
    spawnBurst(p.x, p.y - 46, '#ddd6fe', 12, 180);
    sfx('shield');
  } else if (kind === 'heal') {
    const before = p.hp;
    p.hp = Math.min(HERO.maxHp, p.hp + HERO.maxHp * SELF.healShare);
    spawnDamageText(p.x, p.y - 96, `+${Math.round(p.hp - before)} صحة`, '#86efac');
    spawnRing(p.x, p.y - 46, '#86efac', 14, 70);
    spawnBurst(p.x, p.y - 46, '#22c55e', 12, 170);
    sfx('pickup');
  } else if (kind === 'power') {
    // Refresh the time; a second drawing never adds a second stack.
    S.buffs.power = SELF.powerTime;
    spawnDamageText(p.x, p.y - 96, `قوة ${SELF.powerTime}ث`, '#fca5a5');
    spawnRing(p.x, p.y - 46, '#ef4444', 14, 70);
    spawnBurst(p.x, p.y - 46, '#7f1d1d', 12, 170);
    sfx('slash');
  } else if (kind === 'flow') {
    S.buffs.flow = SELF.flowTime;
    spawnDamageText(p.x, p.y - 96, `انسياب ${SELF.flowTime}ث`, '#93c5fd');
    spawnRing(p.x, p.y - 46, '#3b82f6', 14, 70);
    spawnBurst(p.x, p.y - 46, '#1e3a8a', 12, 170);
    sfx('shield');
  } else if (kind === 'slash') {
    const x1 = (info.x1 !== undefined ? info.x1 : info.x - 70) + S.camX;
    const y1 = info.y1 !== undefined ? info.y1 : info.y + 50;
    const x2 = (info.x2 !== undefined ? info.x2 : info.x + 70) + S.camX;
    const y2 = info.y2 !== undefined ? info.y2 : info.y - 50;
    const damage = Math.round(INK.slashDamage * boost);
    S.slashes.push({ x1, y1, x2, y2, life: 0.34, maxLife: 0.34, gold: cast.gold });
    let hits = 0;
    for (const e of S.enemies) {
      if (e.state === 'dead' || e.gone) continue;
      const type = ENEMY_TYPES[e.type];
      if (pointToSegmentDist(e.x, e.y - type.height * 0.55, x1, y1, x2, y2) <= 44) {
        damageEnemy(e, damage, x2 >= x1 ? 1 : -1, { special: true, knockback: 290, launch: 200, sourceX: p.x });
        hits++;
      }
    }
    for (const c of S.crates) {
      if (!c.dead && pointToSegmentDist(c.x, c.y - CRATE_SIZE / 2, x1, y1, x2, y2) <= 36) {
        damageCrate(c, x2 >= x1 ? 1 : -1);
        hits++;
      }
    }
    for (const pr of S.projectiles) {
      if (!pr.dead && !pr.fromHero && pointToSegmentDist(pr.x, pr.y, x1, y1, x2, y2) <= 28) {
        destroyProjectile(pr, true);
        hits++;
      }
    }
    for (const w of S.waves) {
      if (!w.dead && pointToSegmentDist(w.x, WORLD.floorY - 20, x1, y1, x2, y2) <= 36) {
        w.dead = true;
        spawnBurst(w.x, WORLD.floorY - 20, '#38bdf8', 10, 240);
        hits++;
      }
    }
    for (const rope of S.ropes) {
      if (!rope || rope.falling || rope.landed) continue;
      if (slashCutsRope(x1, y1, x2, y2, rope) && cutRope(rope)) hits++;
    }
    if (hits > 0) {
      S.powerHits += hits;
      addFocus(5);
      registerCombo(hits);
      S.impactFlash = Math.max(S.impactFlash, 0.25);
    }
    addShake(hits > 0 ? 5.5 : 2.5);
    sfx('slash');
  } else if (kind === 'rock') {
    const areaT = clamp01((info.area - DRAW.rockMinArea) / Math.max(1, DRAW.rockMaxArea - DRAW.rockMinArea));
    const baseDamage = DRAW.rockDamageMin + (DRAW.rockDamageMax - DRAW.rockDamageMin) * areaT;
    const r = clamp(info.perimeter / (Math.PI * 2), DRAW.rockRadiusMin, DRAW.rockRadiusMax);
    S.rocks.push({
      x: info.x + S.camX, y: Math.max(40, info.y - 170), vy: 0, r,
      damage: Math.round(baseDamage * boost), gold: cast.gold, spin: 0, hitSet: [], dead: false,
    });
    spawnRing(info.x + S.camX, info.y, cast.gold ? '#f8fafc' : '#a78bfa', 12, 60);
    addShake(2);
    sfx('rock');
  } else {
    const wx = info.x + S.camX;
    const damage = Math.round(INK.strikeDamage * boost);
    const chain = Math.round(INK.chainDamage * boost);
    const bolt = { x: wx, y: info.y, life: 0.52, maxLife: 0.52, seed: fxRand() * 10, chains: [] };
    const hitList = [];
    for (const e of S.enemies) {
      if (e.state === 'dead' || e.gone) continue;
      const type = ENEMY_TYPES[e.type];
      if (Math.hypot(e.x - wx, e.y - type.height * 0.55 - info.y) <= 138) {
        damageEnemy(e, damage, e.x >= p.x ? 1 : -1, { special: true, knockback: 320, launch: 230 });
        hitList.push(e);
      }
    }
    const waterHits = applyWaterShock(wx, info.y, damage, hitList);
    if (waterHits > 0) {
      S.powerHits += waterHits;
      registerCombo(waterHits);
      S.impactFlash = Math.max(S.impactFlash, 0.3);
    }
    if (hitList.length > 0) {
      const origin = hitList[0];
      const originY = origin.y - ENEMY_TYPES[origin.type].height * 0.55;
      let chained = 0;
      for (const other of S.enemies) {
        if (chained >= 2 || other.state === 'dead' || other.gone || hitList.includes(other)) continue;
        const oy = other.y - ENEMY_TYPES[other.type].height * 0.55;
        if (Math.hypot(other.x - origin.x, oy - originY) <= 220) {
          bolt.chains.push({ x1: origin.x, y1: originY, x2: other.x, y2: oy, seed: fxRand() * 10 });
          damageEnemy(other, chain, other.x >= origin.x ? 1 : -1, { special: true, knockback: 260, launch: 180 });
          hitList.push(other);
          chained++;
        }
      }
    }
    S.bolts.push(bolt);
    for (const c of S.crates) {
      if (!c.dead && Math.hypot(c.x - wx, c.y - CRATE_SIZE / 2 - info.y) <= 95) damageCrate(c, c.x >= p.x ? 1 : -1);
    }
    for (const pr of S.projectiles) {
      if (!pr.dead && !pr.fromHero && Math.hypot(pr.x - wx, pr.y - info.y) <= 120) destroyProjectile(pr, true);
    }
    for (const w of S.waves) if (!w.dead && Math.abs(w.x - wx) <= 128) w.dead = true;
    if (hitList.length > 0) {
      addFocus(6);
      S.powerHits += hitList.length;
      registerCombo(hitList.length);
      S.impactFlash = Math.max(S.impactFlash, 0.3);
      spawnStain(wx, WORLD.floorY, 'rgba(76,29,149,0.55)', 24);
    }
    spawnBurst(wx, info.y, '#a78bfa', 16, 280);
    spawnRing(wx, info.y, cast.gold ? '#f8fafc' : '#c4b5fd', 14, 98);
    addShake(hitList.length > 0 ? 6 : 3.5);
    sfx('strike');
  }
}

// Height of a drawn surface at x, interpolated between the drawn points.
function bridgeYAt(b, x) {
  const pts = b.pts;
  if (!pts || pts.length < 2) return b.y;
  const first = pts[0], last = pts[pts.length - 1];
  if (x <= first.x) return first.y;
  if (x >= last.x) return last.y;
  for (let i = 1; i < pts.length; i++) {
    if (x <= pts[i].x) {
      const a = pts[i - 1], c = pts[i];
      const dx = c.x - a.x;
      const t = dx === 0 ? 0 : (x - a.x) / dx;
      return a.y + (c.y - a.y) * t;
    }
  }
  return last.y;
}

function polylineDist(pts, x, y) {
  let best = Infinity;
  if (!pts) return best;
  for (let i = 1; i < pts.length; i++) {
    best = Math.min(best, pointToSegmentDist(x, y, pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y));
  }
  return best;
}

function updateRocks(dt) {
  for (const r of S.rocks) {
    if (r.dead) continue;
    r.vy += DRAW.rockGravity * dt;
    r.y += r.vy * dt;
    r.spin += dt * 4.2;
    for (const c of S.crates) {
      if (c.dead) continue;
      if (Math.abs(c.x - r.x) < r.r + 18 && Math.abs((c.y - CRATE_SIZE / 2) - r.y) < r.r + 18) {
        damageCrate(c, r.x >= c.x ? 1 : -1);
        if (!c.dead) damageCrate(c, r.x >= c.x ? 1 : -1);
        r.vy *= 0.45;
      }
    }
    for (const e of S.enemies) {
      if (e.gone || e.state === 'dead' || r.hitSet.includes(e.id)) continue;
      const ey = e.y - ENEMY_TYPES[e.type].height * 0.5;
      if (Math.hypot(e.x - r.x, ey - r.y) < r.r + 22) {
        damageEnemy(e, r.damage, r.x >= e.x ? 1 : -1, { special: true, knockback: 280, launch: 200, fromRock: true, gold: r.gold, sourceX: r.x });
        r.hitSet.push(e.id);
      }
    }
    if (isOverGround(r.x) && r.y >= WORLD.floorY - r.r) {
      r.y = WORLD.floorY - r.r;
      r.dead = true;
      onRockLanded(r);
      addShake(FEEL.shake.heavy);
      S.hitStop = Math.max(S.hitStop, FEEL.hitStop.heavy);
      spawnBurst(r.x, r.y, r.gold ? '#f8fafc' : '#3b0764', 16, 260);
      spawnBurst(r.x, r.y, '#1c1917', 8, 180);
      spawnRing(r.x, WORLD.floorY, r.gold ? '#e2e8f0' : '#a78bfa', 12, 84);
      spawnStain(r.x, WORLD.floorY, 'rgba(28,25,23,0.5)', 28);
    } else if (r.y > WORLD.killY) {
      r.dead = true;
    }
  }
  S.rocks = S.rocks.filter((r) => !r.dead);
}

function updateDraws(dt) {
  // Each ink fills on its own counter. Locked inks and the black ink never
  // refill with time.
  for (const id of INK_ORDER) {
    if (!inkIsUnlocked(id) || INKS[id].refill === false) continue;
    const flow = id === 'magic' && S.buffs.flow > 0 ? SELF.flowMul : 1;
    addInk(id, inkFillRate(inkAmount(id)) * flow * dt);
  }
  // The ink runs along the line, then the shape becomes real.
  for (const cast of S.casts) cast.age += dt;
  const ready = S.casts.filter((c) => c.age >= c.settle);
  S.casts = S.casts.filter((c) => c.age < c.settle);
  for (const cast of ready) activateCast(cast);
  for (const b of S.bridges) { b.life -= dt; b.age = (b.age || 0) + dt; }
  S.bridges = S.bridges.filter((b) => b.life > 0);
  for (const wl of S.walls) {
    wl.life -= dt;
    wl.age = (wl.age || 0) + dt;
    if (wl.hitFlash > 0) wl.hitFlash = Math.max(0, wl.hitFlash - dt);
  }
  S.walls = S.walls.filter((wl) => wl.life > 0 && wl.hits > 0);
  for (const sl of S.slashes) sl.life -= dt;
  S.slashes = S.slashes.filter((sl) => sl.life > 0);
  for (const bolt of S.bolts) bolt.life -= dt;
  S.bolts = S.bolts.filter((bolt) => bolt.life > 0);
  updateRocks(dt);
  const p = S.hero;
  if (p && p.state !== 'dead') {
    p.shieldT = Math.max(0, p.shieldT - dt);
    if (p.shieldT <= 0) p.shieldHits = 0;
    p.jumpHoldT = Math.max(0, p.jumpHoldT - dt);
  }
}

// ---------- surface helpers for AI & physics ----------
function hasSupportAt(x, feetY) {
  if (Math.abs(feetY - WORLD.floorY) < 5) {
    for (const seg of GROUND) if (x >= seg.x1 && x <= seg.x2) return true;
  }
  for (const pl of PLATFORMS) if (x >= pl.x && x <= pl.x + pl.w && Math.abs(feetY - pl.y) < 5) return true;
  for (const mv of S.moversPos) if (x >= mv.x1 && x <= mv.x2 && Math.abs(feetY - mv.y) < 5) return true;
  for (const b of S.bridges) if (x >= b.x && x <= b.x + b.w && Math.abs(feetY - bridgeYAt(b, x)) < 5) return true;
  return false;
}

function getAllSurfaces() {
  const list = [];
  for (const pl of PLATFORMS) list.push({ x1: pl.x, x2: pl.x + pl.w, y: pl.y, type: 'plat' });
  for (const mv of S.moversPos) list.push({ x1: mv.x1, x2: mv.x2, y: mv.y, type: 'mover' });
  for (const b of S.bridges) list.push({ x1: b.x, x2: b.x + b.w, y: bridgeYAt(b, (b.x + b.x + b.w) / 2), type: 'bridge' });
  return list;
}

function setHeroIntent(p, mode, icon) {
  if (p.aiMode !== mode) {
    p.aiMode = mode;
    if (icon) {
      p.intentIcon = icon;
      p.intentIconT = 0.95;
    }
  }
}

// ---------- UPGRADED SMART HERO BRAIN ----------
function heroBrain(dt) {
  const p = S.hero;
  const intent = { moveDir: 0, jump: false, drop: false, attack: false, spin: false, dash: false, dashDir: p.facing };
  if (!p || p.state === 'dead') return intent;
  p.aiT += dt;
  if (p.intentIconT > 0) p.intentIconT = Math.max(0, p.intentIconT - dt);

  const cmdDir = S.command === 'back' ? -1 : 1;
  const freeState = p.state === 'idle' || p.state === 'run' || p.state === 'air';

  if (S.command === 'stop') {
    p.stuckT = 0;
    p.waitHintT = 0;
    setHeroIntent(p, 'stop', null);
    // Still defensively dodge incoming projectiles/waves even when holding position!
    for (const pr of S.projectiles) {
      if (pr.dead || pr.fromHero) continue;
      const dx = pr.x - p.x;
      const incoming = (pr.vx > 0 && dx < 0 && dx > -135) || (pr.vx < 0 && dx > 0 && dx < 135);
      if (incoming && Math.abs(pr.y - (p.y - 44)) < 54 && p.dashCooldown <= 0 && freeState) {
        intent.dash = true;
        intent.dashDir = pr.vx >= 0 ? -1 : 1;
        setHeroIntent(p, 'dodge', 'dodge');
        return intent;
      }
    }
    for (const e of S.enemies) {
      if (e.state === 'dead' || e.gone) continue;
      if (Math.abs(e.x - p.x) <= 92 && Math.abs(e.y - p.y) < 110 && freeState) {
        p.facing = e.x >= p.x ? 1 : -1;
        intent.attack = true;
      }
    }
    return intent;
  }

  // --- 1. Threat / Projectile / Shockwave Proactive Dodge ---
  for (const w of S.waves) {
    if (w.dead) continue;
    const dx = w.x - p.x;
    const approaching = (w.dir > 0 && dx < 0 && dx > -150) || (w.dir < 0 && dx > 0 && dx < 150);
    if (approaching && p.onGround && Math.abs(p.y - WORLD.floorY) < 12) {
      intent.jump = true;
      p.jumpHoldT = 0.34;
      setHeroIntent(p, 'dodge', 'dodge');
      return intent;
    }
  }
  for (const pr of S.projectiles) {
    if (pr.dead || pr.fromHero) continue;
    const dx = pr.x - p.x;
    const approaching = (pr.vx > 0 && dx < 0 && dx > -145) || (pr.vx < 0 && dx > 0 && dx < 145);
    if (approaching && Math.abs(pr.y - (p.y - 44)) < 56) {
      // If hero has shield, let it reflect OR dash through if shield expired!
      if (p.shieldHits <= 0) {
        if (p.dashCooldown <= 0 && freeState && Math.abs(dx) < 95) {
          intent.dash = true;
          intent.dashDir = pr.vx >= 0 ? 1 : -1; // Dash THROUGH projectile with i-frames!
          setHeroIntent(p, 'dodge', 'dodge');
          return intent;
        }
        if (p.onGround && Math.abs(dx) < 115 && pr.y > p.y - 54) {
          intent.jump = true;
          p.jumpHoldT = 0.28;
          setHeroIntent(p, 'dodge', 'dodge');
        }
      }
    }
  }

  // --- 2. Smart Priority Target Selection ---
  let near = null, nearScore = Infinity;
  let hunt = null, huntScore = Infinity;
  let crowd = 0;

  for (const e of S.enemies) {
    if (e.state === 'dead' || e.gone) continue;
    const dx = e.x - p.x;
    const dy = e.y - p.y;
    const adx = Math.abs(dx);
    const ady = Math.abs(dy);
    if (adx < 135 && ady < 105) crowd++;
    if (S.command === 'back' && dx > 140) continue;

    // Prioritize swooping flyers, ranged throwers, and hurt/stunned enemies!
    let prio = 0;
    if (e.type === 'flyer' && (e.state === 'attack' || e.state === 'windup')) prio -= 90;
    else if (e.type === 'thrower') prio -= 40;
    else if (e.state === 'hurt') prio -= 35;

    if (adx <= 340 && ady <= 125) {
      const score = adx + ady * 0.7 + prio;
      if (score < nearScore) { nearScore = score; near = e; }
    }
    const hScore = adx + ady * 1.15 + prio + (S.command === 'forward' && dx < -120 ? 180 : 0);
    const maxHunt = (!S.gateOpen && p.x > GATE.x - 240) ? WORLD.width : 880;
    if (adx < maxHunt && hScore < huntScore) { huntScore = hScore; hunt = e; }
  }

  // Look-target for expressive head/eye tracking!
  const lookTarget = near || hunt;
  if (lookTarget) {
    const ldx = lookTarget.x - p.x;
    const ldy = (lookTarget.y - 45) - (p.y - 68);
    const llen = Math.hypot(ldx, ldy) || 1;
    p.lookX = (ldx / llen) * p.facing * 1.4;
    p.lookY = (ldy / llen) * 1.2;
  } else {
    p.lookX = 0.6; p.lookY = 0;
  }

  // Spin special when surrounded OR facing brute windup with full focus.
  if (p.focus >= HERO.specialCost && p.specialCooldown <= 0) {
    const bruteDanger = near && near.type === 'brute' && near.state === 'windup' && Math.abs(near.x - p.x) < 120;
    if (crowd >= 2 || bruteDanger) {
      intent.spin = true;
      setHeroIntent(p, 'attack', 'attack');
    }
  }

  // --- 3. Useful Pickup Seeking (when safe) ---
  let wantPickup = null;
  if (!near || Math.abs(near.x - p.x) > 150) {
    for (const pk of S.pickups) {
      if (pk.taken) continue;
      const needHeart = pk.type === 'heart' && p.hp < HERO.maxHp * 0.85;
      const needInk = (pk.type === 'ink' && (p.focus < HERO.maxFocus * 0.85 || S.ink < INK.max * 0.85)) ||
        (pk.type === 'black' && inkAmount('self') < INK.max * 0.85);
      if (!needHeart && !needInk) continue;
      const d = Math.hypot(pk.x - p.x, pk.y - (p.y - 42));
      if (d < 220 && Math.abs(pk.y - (p.y - 42)) < 160) {
        wantPickup = pk;
        break;
      }
    }
  }

  // --- 4. Close Combat Engagement ---
  if (near) {
    const dx = near.x - p.x;
    const adx = Math.abs(dx);
    const dy = near.y - p.y;
    p.facing = dx >= 0 ? 1 : -1;

    const dodgingWindup = adx < 118 && Math.abs(dy) < 90 && (near.state === 'windup' || near.state === 'attack');
    if (dodgingWindup && p.onGround && freeState) {
      if (p.dashCooldown <= 0 && near.type === 'brute') {
        intent.dash = true;
        intent.dashDir = dx >= 0 ? -1 : 1;
        setHeroIntent(p, 'dodge', 'dodge');
        return intent;
      }
      intent.moveDir = dx >= 0 ? -1 : 1;
      setHeroIntent(p, 'dodge', 'dodge');
    } else if (adx <= 98 && Math.abs(dy) < 88) {
      intent.attack = true;
      intent.moveDir = adx < 68 ? 0 : p.facing;
      setHeroIntent(p, 'attack', 'attack');
    } else if (dy < -42 && adx < 160) {
      // Enemy is just above us (flyer swooping or thrower on low ledge) -> jump slash!
      intent.moveDir = p.facing;
      if (p.onGround) {
        intent.jump = true;
        p.jumpHoldT = 0.34;
        setHeroIntent(p, 'climb', 'climb');
      } else if (adx < 110 && Math.abs(dy) < 75 && !p.airAttackUsed) {
        intent.attack = true;
        setHeroIntent(p, 'attack', 'attack');
      }
    } else if (near.type === 'thrower' && adx > 130 && adx < 290 && p.dashCooldown <= 0 && freeState && Math.abs(dy) < 55) {
      // Aggressive gap-closing dash toward ranged wizard!
      intent.dash = true;
      intent.dashDir = p.facing;
      setHeroIntent(p, 'dash', 'dodge');
    } else {
      intent.moveDir = p.facing;
      setHeroIntent(p, 'attack', null);
    }
  } else if (wantPickup) {
    intent.moveDir = wantPickup.x >= p.x ? 1 : -1;
    p.facing = intent.moveDir;
    setHeroIntent(p, 'pickup', wantPickup.type === 'heart' ? 'heal' : 'pickup');
    if (wantPickup.y < p.y - 68 && Math.abs(wantPickup.x - p.x) < 120 && p.onGround) {
      intent.jump = true;
      p.jumpHoldT = 0.34;
    }
  } else if (hunt) {
    const dx = hunt.x - p.x;
    const adx = Math.abs(dx);
    const dy = hunt.y - p.y;
    const targetDir = dx >= 0 ? 1 : -1;
    p.facing = targetDir;

    // --- 5. REAL VERTICAL NAVIGATION (Fixes Zone 2 stuck bug!) ---
    if (dy < -42 && adx < 420) {
      const surfaces = getAllSurfaces();
      // Find best reachable step-up platform/mover/bridge!
      let bestSurf = null, bestDist = Infinity;
      for (const s of surfaces) {
        const rise = p.y - s.y;
        if (rise < 26 || rise > 195) continue;
        // Prefer platforms that get us closer in height AND x to the target.
        const sx = clamp(p.x, s.x1 + 12, s.x2 - 12);
        const horizontalGap = Math.abs(sx - p.x);
        if (horizontalGap > 240) continue;
        const targetClose = Math.abs((s.x1 + s.x2) / 2 - hunt.x);
        const score = horizontalGap * 1.1 + targetClose * 0.45 + Math.abs(s.y - hunt.y) * 0.6;
        if (score < bestDist) { bestDist = score; bestSurf = s; }
      }
      if (bestSurf) {
        const targetX = clamp(hunt.x, bestSurf.x1 + 16, bestSurf.x2 - 16);
        const gap = targetX - p.x;
        // Move directly under/beside the platform edge, then jump!
        if (Math.abs(gap) > 22) {
          intent.moveDir = gap >= 0 ? 1 : -1;
        }
        const underRange = p.x >= bestSurf.x1 - 78 && p.x <= bestSurf.x2 + 78;
        if (p.onGround && underRange && (p.y - bestSurf.y) < 155) {
          intent.jump = true;
          p.jumpHoldT = 0.36;
          intent.moveDir = ((bestSurf.x1 + bestSurf.x2) / 2) >= p.x ? 1 : -1;
        } else if (!p.onGround && p.vy > 10 && p.airJumps > 0 && p.y > bestSurf.y + 8 && Math.abs(p.x - ((bestSurf.x1 + bestSurf.x2) / 2)) < 130) {
          intent.jump = true;
          p.jumpHoldT = 0.3;
        }
        setHeroIntent(p, 'climb', 'climb');
      } else {
        // Unreachable high enemy without nearby platform: move beneath and gently hint player!
        intent.moveDir = adx > 40 ? targetDir : 0;
        setHeroIntent(p, 'climb', 'climb');
        p.waitHintT += dt;
        if (p.waitHintT > 2.6) {
          p.waitHintT = 0;
          S.toast = { text: 'ارسم شفرة مائلة أو صعقة أو جسرًا للوصول للعدو!', t: 0 };
        }
      }
    } else if (dy > 52 && p.groundOneWay && !p.groundMover && p.onGround) {
      // Target is BELOW our one-way platform -> drop through cleanly!
      intent.drop = true;
      setHeroIntent(p, 'drop', 'drop');
    } else {
      p.waitHintT = 0;
      intent.moveDir = targetDir;
      setHeroIntent(p, targetDir < 0 ? 'back' : 'forward', null);
    }
  } else {
    p.waitHintT = 0;
    // Drop down from elevated one-way platform when path ahead is clear below.
    if (p.onGround && p.groundOneWay && !p.groundMover && p.y < WORLD.floorY - 60) {
      intent.drop = true;
      setHeroIntent(p, 'drop', 'drop');
    } else {
      intent.moveDir = cmdDir;
      setHeroIntent(p, S.command === 'back' ? 'back' : 'forward', null);
    }
  }

  // --- 6. Floor Hazard Avoidance (Pits, Spikes, Crates) ---
  const moveDir = intent.moveDir || cmdDir;
  if (p.onGround && p.state !== 'attack' && p.state !== 'spin') {
    const ahead = p.x + moveDir * (HERO.halfW + 18);
    if (Math.abs(p.y - WORLD.floorY) < 4 && !hasSupportAt(ahead, WORLD.floorY)) {
      intent.jump = true;
      p.jumpHoldT = 0.36;
    }
    for (const sp of SPIKES) {
      if (ahead > sp.x1 - 30 && ahead < sp.x2 + 10 && p.y > WORLD.floorY - 26) {
        intent.jump = true;
        p.jumpHoldT = 0.36;
      }
    }
    for (const c of S.crates) {
      if (c.dead) continue;
      if (Math.abs(c.y - p.y) < 12 && Math.abs(p.x + moveDir * 36 - c.x) < CRATE_SIZE / 2 + 18) {
        intent.attack = true;
      }
    }
  }

  // Double jump rescue over ink pits!
  if (!p.onGround && p.airJumps > 0 && p.vy > 20 && p.y > WORLD.floorY - 205 &&
      p.state !== 'attack' && p.state !== 'hurt' && p.state !== 'dash' && p.state !== 'spin' &&
      !hasSupportAt(p.x + 26, WORLD.floorY) && !hasSupportAt(p.x - 20, WORLD.floorY)) {
    intent.jump = true;
    p.jumpHoldT = 0.36;
  }

  // Stuck recovery (tries jump if horizontal movement is blocked).
  if (p.onGround && Math.abs(p.vx) < 12 && intent.moveDir !== 0 && p.state !== 'attack') {
    p.stuckT += dt;
    if (p.stuckT > 0.48) {
      intent.jump = true;
      p.jumpHoldT = 0.34;
      p.stuckT = 0;
    }
  } else {
    p.stuckT = 0;
  }

  if (intent.jump) p.jumpHoldT = Math.max(p.jumpHoldT, 0.34);
  return intent;
}

// ---------- level setup ----------
function addShake(amount) {
  S.shake = Math.min(16, Math.max(S.shake, amount));
}

function makeScarfChain(x, y, count = 8) {
  const nodes = [];
  for (let i = 0; i < count; i++) nodes.push({ x: x - i * 6, y: y + i * 1.5, ox: x - i * 6, oy: y + i * 1.5 });
  return nodes;
}

function createHero() {
  return {
    x: START.x, y: START.y, vx: 0, vy: 0, facing: 1, prevFacing: 1,
    hp: HERO.maxHp, focus: HERO.maxFocus, damageTaken: 0,
    state: 'idle', stateTime: 0, animTime: 0, runPhase: 0,
    onGround: true, groundMover: null, groundOneWay: null, dropTimer: 0,
    coyote: 0, jumpBuffer: 0, airJumps: 1, flipTime: 0, flipDur: 0.42,
    attackIndex: 0, attackBuffer: false, attackTime: 0,
    attackHitSet: null, attackCrateSet: null, attackProjSet: null,
    comboTimer: 0, comboNext: 0, airAttackUsed: false,
    dashCooldown: 0, dashDir: 1, dashGhostTimer: 0, airDashLeft: 1,
    specialCooldown: 0, spinHitSet: null, spinCrateSet: null, spinProjSet: null,
    invuln: 0, landTimer: 0, landDur: 0.14, landStrength: 0.5, ghosts: [],
    shieldT: 0, shieldHits: 0, jumpHoldT: 0, aiT: 0, stuckT: 0, waitHintT: 0,
    // Creative animation & AI fields:
    aiMode: 'forward', intentIcon: null, intentIconT: 0,
    displayPose: poseIdle(0, false),
    squashX: 1, squashY: 1, turnTimer: 0,
    blinkTimer: 2.5, lookX: 0.6, lookY: 0,
    scarfA: makeScarfChain(START.x, START.y - 68, 8),
    scarfB: makeScarfChain(START.x, START.y - 68, 7),
  };
}

function spawnEnemies() {
  return ENEMY_SPAWNS.map((sp, i) => {
    const type = ENEMY_TYPES[sp.type];
    return {
      id: i + 1, type: sp.type, label: type.name,
      x: sp.x, y: sp.y, baseY: sp.y, anchorX: sp.x, anchorY: sp.y,
      min: sp.min, max: sp.max,
      vx: 0, vy: 0, facing: -1, hp: type.hp, maxHp: type.hp,
      state: 'idle', stateTime: 0, walkPhase: i * 1.3,
      cooldown: 0.35 + (i % 4) * 0.14, shootCooldown: 1.1 + (i % 3) * 0.45,
      hitFlash: 0, hpBarTimer: 0, deadTime: 0, gone: false,
      hitDone: false, aggro: false, phase: i * 1.7, patrolDir: i % 2 === 0 ? -1 : 1,
      enraged: false, shieldHits: type.shieldHits || 0,
    };
  });
}

function spawnPickup(x, y, type, fixed, vx = 0) {
  S.pickups.push({
    id: S.nextId++, x, y, vx, vy: fixed ? 0 : -330,
    type, fixed, taken: false, landed: false, t: 0,
  });
}

function resetLevel() {
  S.time = 0;
  S.tick = 0;
  S.deaths = 0;
  S.checkpoint = 0;
  S.nextId = 1;
  S.hero = createHero();
  S.enemies = spawnEnemies();
  S.enemiesTotal = S.enemies.length;
  S.enemiesAlive = S.enemies.length;
  S.kills = 0;
  S.crates = CRATES.map((c, i) => ({ id: i + 1, x: c.x, y: WORLD.floorY, drop: c.drop, hp: 2, hitFlash: 0, dead: false }));
  S.checkpoints = CHECKPOINTS.map((x, i) => ({ id: i + 1, x, active: false, flash: 0 }));
  S.pickups = [];
  for (const pk of PICKUP_SPAWNS) spawnPickup(pk.x, pk.y, pk.type, true);
  // A page is only in the world while its drawing is still unknown.
  S.pages = PAGES
    .filter((pg) => typeof progressHasPage !== 'function' || !progressHasPage(pg.gesture))
    .map((pg) => ({ id: pg.id, gesture: pg.gesture, x: pg.x, y: pg.y, taken: false, t: 0 }));
  S.trace = null;
  S.projectiles = [];
  S.waves = [];
  S.particles = [];
  S.stains = [];
  S.respawn = { x: START.x, y: START.y };
  S.elapsed = 0;
  S.gateOpen = false;
  S.gateOpenTime = -10;
  S.hurtFlash = 0;
  S.impactFlash = 0;
  S.hitStop = 0;
  S.shake = 0;
  S.deadOverlayShown = false;
  S.status = 'playing';
  S.camX = 0;
  S.zoneIndex = 0;
  S.prevZoneIndex = 0;
  S.zoneBlend = 1;
  S.banner = null;
  S.toast = null;
  resetInks();
  S.selfAtCheckpoint = INKS.self.start;
  updateInkUi();
  S.command = 'forward';
  S.buffs.power = 0;
  S.buffs.flow = 0;
  S.bridges = [];
  S.walls = [];
  S.slashes = [];
  S.bolts = [];
  S.casts = [];
  S.rocks = [];
  S.plates = spawnPlates();
  S.doors = spawnDoors();
  S.ropes = spawnRopes();
  S.hints = {};
  S.inkSpent = 0;
  S.stroke = null;
  S.strokePreview = null;
  S.pending = null;
  S.pointerStart = null;
  S.breath = SLOW.breath;
  S.combo = 0;
  S.maxCombo = 0;
  S.comboTimer = 0;
  S.comboPop = 0;
  S.powerHits = 0;
  updateCommandUi();
  updateMovers();
  updateZone(0, true);
}

function placeHeroAtRespawn() {
  const p = S.hero;
  p.x = S.respawn.x; p.y = S.respawn.y;
  p.vx = 0; p.vy = 0;
  p.state = 'idle'; p.stateTime = 0;
  p.onGround = true; p.groundMover = null; p.groundOneWay = null;
  p.dropTimer = 0; p.coyote = 0; p.jumpBuffer = 0; p.flipTime = 0;
  p.attackBuffer = false; p.comboTimer = 0; p.ghosts = [];
  p.scarfA = makeScarfChain(p.x, p.y - 68, 8);
  p.scarfB = makeScarfChain(p.x, p.y - 68, 7);
  p.invuln = 1.3;
  S.camX = clamp(p.x - VIEW.width * 0.38, 0, WORLD.width - VIEW.width);
}

function respawnHero() {
  resetRopes();
  S.hero = createHero();
  placeHeroAtRespawn();
  // Death sends the black ink back to its value at the last checkpoint.
  if (S.inks) S.inks.self = S.selfAtCheckpoint;
  updateInkUi();
  S.status = 'playing';
  S.hurtFlash = 0; S.impactFlash = 0; S.hitStop = 0;
  S.deadOverlayShown = false;
  S.projectiles = []; S.waves = [];
}

// ---------- particles & juice ----------
function spawnParticle(pt) {
  if (S.particles.length > 760) return;
  S.particles.push(pt);
}

function spawnBurst(x, y, color, count, speed) {
  for (let i = 0; i < count; i++) {
    const a = fxRand() * Math.PI * 2;
    const v = speed * (0.35 + fxRand() * 0.75);
    spawnParticle({ type: 'dot', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, life: 0.3 + fxRand() * 0.35, maxLife: 0.65, size: 2 + fxRand() * 3.2, color, grav: 950 });
  }
}

function spawnSparks(x, y, color, count, dir) {
  for (let i = 0; i < count; i++) {
    const spread = (fxRand() - 0.5) * 2.4;
    const v = 180 + fxRand() * 260;
    spawnParticle({ type: 'spark', x, y, vx: Math.cos(spread) * v * dir, vy: Math.sin(spread) * v - 30, life: 0.14 + fxRand() * 0.12, maxLife: 0.26, size: 2.5, color, grav: 500 });
  }
}

function spawnDust(x, y, count, dir) {
  for (let i = 0; i < count; i++) {
    const a = (fxRand() - 0.5) * Math.PI * 0.9 - Math.PI / 2;
    const v = 40 + fxRand() * 80;
    spawnParticle({ type: 'dust', x: x + (fxRand() - 0.5) * 14, y: y - fxRand() * 4, vx: Math.cos(a) * v + dir * 50, vy: Math.sin(a) * v * 0.5 - 10, life: 0.3 + fxRand() * 0.2, maxLife: 0.5, size: 3 + fxRand() * 3, color: '#c9c3b6', grav: -20 });
  }
}

function spawnRing(x, y, color, size, grow) {
  spawnParticle({ type: 'ring', x, y, vx: 0, vy: 0, life: 0.32, maxLife: 0.32, size, grow: grow || 40, color, grav: 0 });
}

function spawnStar(x, y, color, size) {
  spawnParticle({ type: 'star', x, y, vx: (fxRand() - 0.5) * 120, vy: -60 - fxRand() * 90, life: 0.5, maxLife: 0.5, size, color, grav: 250, rot: fxRand() * 3 });
}

function spawnDamageText(x, y, text, color, life = 0.75, size = 16) {
  spawnParticle({ type: 'text', x, y, vx: 0, vy: -58, life, maxLife: life, text, color, size, grav: 0 });
}

// Ink splatter droplets for hits. Visual only, driven by fxRng.
function spawnInkSplatter(x, y, dir, count) {
  for (let i = 0; i < count; i++) {
    const v = 90 + fxRand() * 260;
    spawnParticle({
      type: 'dot', x, y, vx: dir * v * (0.35 + fxRand()) * (i % 2 ? 1 : -0.35),
      vy: -70 - fxRand() * 250, life: 0.45 + fxRand() * 0.5, maxLife: 0.95,
      size: 1.6 + fxRand() * 3.4, color: '#1c1917', grav: 1150,
    });
  }
  if (isOverGround(x)) spawnStain(x, WORLD.floorY, 'rgba(28,25,23,0.42)', 10 + count);
}

function spawnSlashSpark(x, y, dir) {
  spawnSparks(x, y, '#fde68a', 5, dir);
  spawnSparks(x, y, '#ffffff', 3, dir);
}

function updateParticles(dt) {
  for (const pt of S.particles) {
    pt.life -= dt;
    if (pt.type === 'ring' || pt.type === 'text') {
      pt.x += (pt.vx || 0) * dt; pt.y += (pt.vy || 0) * dt;
      continue;
    }
    pt.vy += (pt.grav || 0) * dt;
    pt.x += pt.vx * dt; pt.y += pt.vy * dt;
    if (pt.type === 'dust') {
      pt.vx *= Math.pow(0.1, dt); pt.vy *= Math.pow(0.1, dt);
    }
  }
  S.particles = S.particles.filter((pt) => pt.life > 0);
  for (const st of S.stains) st.life -= dt;
  S.stains = S.stains.filter((st) => st.life > 0);
}

function addFocus(n) {
  if (S.hero) S.hero.focus = Math.min(HERO.maxFocus, S.hero.focus + n);
}

function pushGhost(p, color) {
  if (p.ghosts.length > 14) p.ghosts.shift();
  p.ghosts.push({ x: p.x, y: p.y, facing: p.facing, pose: clonePose(heroPose(p, S)), color: color || '#60a5fa', life: 0.24, maxLife: 0.24 });
}

function triggerSquash(p, sx, sy) {
  p.squashX = sx;
  p.squashY = sy;
}

// ---------- Verlet physics scarf update ----------
function updateScarfChain(nodes, ax, ay, segLen, drag, windX, windY, grav, dt) {
  if (!nodes || !nodes.length) return;
  nodes[0].x = ax; nodes[0].y = ay;
  for (let i = 1; i < nodes.length; i++) {
    const n = nodes[i];
    const vx = (n.x - n.ox) * drag;
    const vy = (n.y - n.oy) * drag;
    n.ox = n.x; n.oy = n.y;
    n.x += vx + windX * dt;
    n.y += vy + (grav + windY * Math.sin(S.time * 9 + i * 0.9)) * dt;
  }
  for (let iter = 0; iter < 4; iter++) {
    nodes[0].x = ax; nodes[0].y = ay;
    for (let i = 0; i < nodes.length - 1; i++) {
      const a = nodes[i], b = nodes[i + 1];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 0.001;
      const diff = (d - segLen) / d;
      if (i === 0) {
        b.x -= dx * diff; b.y -= dy * diff;
      } else {
        a.x += dx * diff * 0.5; a.y += dy * diff * 0.5;
        b.x -= dx * diff * 0.5; b.y -= dy * diff * 0.5;
      }
    }
  }
}

function updateHeroAnimation(p, dt) {
  // Smooth pose blending.
  const target = computeTargetHeroPose(p, S);
  const blendRate = (p.state === 'dash' || p.state === 'hurt') ? 26 : (p.state === 'air' ? 14 : 16);
  const t = 1 - Math.exp(-blendRate * dt);
  if (!p.displayPose) p.displayPose = clonePose(target);
  else p.displayPose = mixPose(p.displayPose, target, t);

  // Spring squash & stretch back to (1, 1).
  const sqK = 1 - Math.exp(-14 * dt);
  p.squashX = lerp(p.squashX || 1, 1, sqK);
  p.squashY = lerp(p.squashY || 1, 1, sqK);

  // Blink cycle.
  p.blinkTimer -= dt;
  if (p.blinkTimer <= 0) p.blinkTimer = 2.6 + fxRand() * 2.8;

  // Turn skid detection when flipping run direction on ground!
  if (p.prevFacing !== p.facing) {
    if (p.onGround && Math.abs(p.vx) > 95) {
      p.turnTimer = 0.14;
      spawnDust(p.x, p.y - 2, 4, -p.facing);
    }
    p.prevFacing = p.facing;
  }
  if (p.turnTimer > 0) p.turnTimer = Math.max(0, p.turnTimer - dt);

  // Update Verlet dual-tail scarf attached to hero's neck joint!
  const sk = toCanvasJoints(buildSkeleton(heroPose(p, S), DIMS.hero), p.x, p.y, p.facing);
  const wind = -p.facing * 26 - p.vx * 0.28 + Math.sin(S.time * 2.8) * 14;
  updateScarfChain(p.scarfA, sk.neck.x, sk.neck.y + 1, 7.2, 0.88, wind, 24, 18, dt);
  updateScarfChain(p.scarfB, sk.neck.x - p.facing * 2, sk.neck.y + 3, 6.4, 0.86, wind * 0.82, 30, 26, dt);
}

// ---------- movers, crates, pickups, checkpoints ----------
function updateMovers() {
  if (S.moversPos.length !== MOVERS.length) {
    S.moversPos = MOVERS.map(() => ({ cx: 0, x1: 0, x2: 0, y: 0, dx: 0, prevCx: undefined }));
  }
  for (let i = 0; i < MOVERS.length; i++) {
    const m = MOVERS[i], pos = S.moversPos[i];
    const cx = m.x + Math.sin(S.time * m.speed + m.phase) * m.amp;
    pos.cx = cx; pos.x1 = cx - m.w / 2; pos.x2 = cx + m.w / 2; pos.y = m.y;
    pos.dx = pos.prevCx === undefined ? 0 : cx - pos.prevCx;
    pos.prevCx = cx;
  }
}

function updateCrates(dt) {
  for (const c of S.crates) {
    if (c.hitFlash > 0) c.hitFlash = Math.max(0, c.hitFlash - dt);
  }
}

function isOverGround(x) {
  for (const seg of GROUND) if (x >= seg.x1 && x <= seg.x2) return true;
  return false;
}

function updatePickups(dt) {
  const p = S.hero;
  for (const pk of S.pickups) {
    if (pk.taken) continue;
    pk.t += dt;
    if (!pk.fixed && !pk.landed) {
      pk.vy += 1500 * dt; pk.x += pk.vx * dt; pk.y += pk.vy * dt;
      if (pk.vy > 0 && pk.y >= WORLD.floorY - 14 && isOverGround(pk.x)) {
        pk.y = WORLD.floorY - 14; pk.vy = 0; pk.vx = 0; pk.landed = true;
        spawnDust(pk.x, pk.y + 8, 3, 0);
      } else if (pk.y > 650) pk.taken = true;
    }
    if (p.state === 'dead') continue;
    const dx = p.x - pk.x, dy = (p.y - 42) - pk.y;
    if (dx * dx + dy * dy < HERO.pickupRadius * HERO.pickupRadius) {
      if (pk.type === 'heart' && p.hp < HERO.maxHp) {
        p.hp = Math.min(HERO.maxHp, p.hp + 26);
        pk.taken = true;
        spawnDamageText(p.x, p.y - 98, '+26', '#86efac');
        spawnRing(pk.x, pk.y, '#22c55e', 8, 52);
        spawnBurst(pk.x, pk.y, '#ef4444', 9, 165);
        sfx('pickup');
      } else if (pk.type === 'black') {
        addInk('self', SELF_INK.dropGain);
        pk.taken = true;
        spawnDamageText(p.x, p.y - 98, `+${SELF_INK.dropGain} أسود`, '#cbd5e1');
        spawnRing(pk.x, pk.y, '#94a3b8', 10, 56);
        spawnBurst(pk.x, pk.y, '#0f172a', 12, 170);
        sfx('pickup');
      } else if (pk.type === 'ink' && (p.focus < HERO.maxFocus || S.ink < INK.max)) {
        p.focus = Math.min(HERO.maxFocus, p.focus + 28);
        for (const id of INK_ORDER) if (inkIsUnlocked(id) && INKS[id].refill !== false) addInk(id, INK.pickupInk);
        pk.taken = true;
        spawnDamageText(p.x, p.y - 98, `+${INK.pickupInk} حبر`, '#d8b4fe');
        spawnRing(pk.x, pk.y, '#a78bfa', 10, 56);
        spawnBurst(pk.x, pk.y, '#8b5cf6', 10, 170);
        sfx('pickup');
      }
    }
  }
  S.pickups = S.pickups.filter((pk) => !pk.taken);

  // Sketchbook pages: touching one stops the game and starts the tracing.
  if (S.status === 'playing' && !S.trace) {
    for (const pg of S.pages) {
      if (pg.taken) continue;
      const dx = p.x - pg.x, dy = (p.y - 42) - pg.y;
      if (dx * dx + dy * dy < HERO.pickupRadius * HERO.pickupRadius) {
        pg.taken = true;
        startTrace(pg);
        break;
      }
    }
  }
}

function updateCheckpoints(dt) {
  const p = S.hero;
  for (const cp of S.checkpoints) {
    if (cp.flash > 0) cp.flash = Math.max(0, cp.flash - dt);
    if (!cp.active && p.state !== 'dead' && Math.abs(p.x - cp.x) < 38 && Math.abs(p.y - WORLD.floorY) < 32) {
      cp.active = true; cp.flash = 0.6;
      S.respawn = { x: cp.x, y: WORLD.floorY };
      S.checkpoint = cp.id;
      S.selfAtCheckpoint = inkAmount('self');
      S.toast = { text: 'نقطة حفظ! +15 حبر', t: 0 };
      addInk('magic', 15);
      spawnRing(cp.x, 400, '#3b82f6', 14, 96);
      spawnStar(cp.x, 380, '#fbbf24', 10);
      spawnStar(cp.x - 16, 392, '#60a5fa', 7);
      sfx('checkpoint');
    }
  }
}

// ---------- hero combat helpers ----------
function startAttack(p, index) {
  const def = ATTACKS[index];
  p.state = 'attack'; p.attackIndex = index; p.stateTime = 0;
  p.attackBuffer = false; p.comboTimer = 0;
  p.attackHitSet = new Set(); p.attackCrateSet = new Set(); p.attackProjSet = new Set();
  if (def.air) { p.airAttackUsed = true; p.vy = Math.max(p.vy, 75); }
  else if (p.onGround) p.vx = p.facing * def.lunge;
  else p.vx += p.facing * def.lunge * 0.45;
  p.flipTime = 0;
  triggerSquash(p, 1.12, 0.91);
  sfx('swing', index);
}

function startDash(p, dir) {
  p.state = 'dash'; p.stateTime = 0;
  p.dashDir = dir || p.facing;
  p.facing = p.dashDir;
  p.dashCooldown = HERO.dashCooldown;
  p.dashGhostTimer = 0;
  p.invuln = Math.max(p.invuln, HERO.dashIFrames);
  p.attackBuffer = false; p.flipTime = 0;
  p.vy = 0;
  triggerSquash(p, 1.24, 0.82);
  spawnDust(p.x, p.y - 4, 6, -p.dashDir);
  spawnRing(p.x, p.y - 38, '#38bdf8', 10, 56);
  sfx('dash');
}

function onHeroLand(p, fallSpeed) {
  p.airJumps = 1; p.airDashLeft = 1; p.airAttackUsed = false;
  p.flipTime = 0; p.dropTimer = 0;
  if (p.state === 'attack' && ATTACKS[p.attackIndex].air) {
    p.state = 'idle'; p.stateTime = 0; p.comboNext = 0; p.comboTimer = 0;
  } else if (p.state === 'air') {
    p.state = 'idle'; p.stateTime = 0;
  }
  const str = clamp01((fallSpeed - 220) / 680);
  p.landStrength = str;
  p.landTimer = p.landDur;
  triggerSquash(p, 1 + 0.18 * str, 1 - 0.16 * str);
  spawnDust(p.x, p.y - 3, fallSpeed > 520 ? 10 : 5, 0);
  if (fallSpeed > 680) addShake(2.6);
  sfx('land', str);
  // Reward drawing a bridge when the hero actually lands on it!
  if (p.groundOneWay && p.groundOneWay.maxLife !== undefined && !p.groundOneWay.crossed) {
    p.groundOneWay.crossed = true;
    S.powerHits += 1;
    addInkBonus(INK.bridgeCrossBonus, p.x, p.y - 96, `+${INK.bridgeCrossBonus} حبر`);
  }
}

function hurtHero(amount, dir, opts = {}) {
  const p = S.hero;
  if (S.status !== 'playing' || p.state === 'dead') return false;
  if (p.invuln > 0) return false;
  if (p.shieldHits > 0) {
    p.shieldHits -= 1; p.invuln = 0.75;
    spawnRing(p.x, p.y - 46, '#38bdf8', 20, 102);
    spawnBurst(p.x, p.y - 46, '#bae6fd', 12, 230);
    spawnDamageText(p.x, p.y - 96, 'صدّ الدرع!', '#bae6fd', 0.7, 13);
    addShake(3);
    sfx('parry');
    if (p.shieldHits <= 0) p.shieldT = 0;
    return false;
  }
  p.hp = Math.max(0, p.hp - amount);
  p.damageTaken += amount;
  p.invuln = HERO.invuln;
  p.vx = dir * (opts.knock !== undefined ? opts.knock : 290);
  p.vy = opts.up !== undefined ? opts.up : -280;
  p.onGround = false; p.groundMover = null; p.groundOneWay = null;
  p.attackBuffer = false; p.flipTime = 0;
  p.state = 'hurt'; p.stateTime = 0;
  triggerSquash(p, 0.84, 1.18);
  S.hurtFlash = 0.42; S.combo = 0; S.comboTimer = 0;
  addShake(opts.shake !== undefined ? opts.shake : 7);
  spawnBurst(p.x, p.y - 44, '#ef4444', 9, 200);
  spawnDamageText(p.x, p.y - 96, `-${amount}`, '#fca5a5');
  sfx('hurt');
  if (p.hp <= 0) killHero(dir);
  return true;
}

function killHero(dir) {
  const p = S.hero;
  if (p.state === 'dead') return;
  S.deaths += 1;
  // Death sends the black ink back to its value at the last checkpoint.
  if (S.inks) S.inks.self = S.selfAtCheckpoint;
  updateInkUi();
  p.state = 'dead'; p.stateTime = 0;
  p.vx = dir * 190; p.vy = -380;
  p.onGround = false; p.groundMover = null; p.groundOneWay = null;
  S.status = 'dead'; S.deadOverlayShown = false;
  resetRopes();
  addShake(11);
  spawnBurst(p.x, p.y - 44, '#3b82f6', 22, 310);
  spawnBurst(p.x, p.y - 44, '#1c1917', 12, 230);
  spawnRing(p.x, p.y - 44, '#60a5fa', 16, 95);
  spawnStain(p.x, WORLD.floorY, 'rgba(29,78,216,0.5)', 28);
}

function handlePitFall() {
  const p = S.hero;
  p.hp = Math.max(0, p.hp - 20);
  p.damageTaken += 20;
  S.hurtFlash = 0.45;
  addShake(7);
  sfx('hurt');
  if (p.hp <= 0) {
    placeHeroAtRespawn();
    p.hp = 0; p.invuln = 0; p.state = 'dead'; p.stateTime = 0;
    S.status = 'dead'; S.deadOverlayShown = true;
    S.deaths += 1;
    resetRopes();
    S.toast = { text: 'سقطت في الحبر!', t: 0 };
    showOverlay('dead');
    return;
  }
  placeHeroAtRespawn();
  S.toast = { text: 'سقطت في الحبر! −20', t: 0 };
  spawnBurst(p.x, p.y - 40, '#1c1917', 12, 220);
}

function updateDeadHero(dt) {
  const p = S.hero;
  if (p && p.state === 'dead') {
    p.stateTime += dt; p.vy += WORLD.gravity * dt;
    p.x += p.vx * dt; p.vx *= Math.pow(0.05, dt);
    p.y += p.vy * dt;
    if (p.y >= WORLD.floorY) { p.y = WORLD.floorY; p.vy = 0; }
    p.x = clamp(p.x, 14, WORLD.width - 14);
    updateHeroAnimation(p, dt);
  }
  updateParticles(dt);
  if (S.status === 'dead' && !S.deadOverlayShown && p && p.state === 'dead' && p.stateTime > 0.9) {
    S.deadOverlayShown = true;
    showOverlay('dead');
  }
}

// ---------- hit shapes & damage ----------
function enemyRect(e) {
  const h = ENEMY_TYPES[e.type].height;
  const halfW = e.type === 'brute' ? 28 : (e.type === 'flyer' ? 20 : 16);
  return { x: e.x - halfW, y: e.y - h, w: halfW * 2, h };
}

function shapeHitsRect(shape, r) {
  if (shape.circle) {
    const cx = clamp(shape.x, r.x, r.x + r.w);
    const cy = clamp(shape.y, r.y, r.y + r.h);
    const dx = shape.x - cx, dy = shape.y - cy;
    return dx * dx + dy * dy <= shape.r * shape.r;
  }
  return Math.abs(shape.x - (r.x + r.w / 2)) <= shape.rx + r.w / 2 &&
    Math.abs(shape.y - (r.y + r.h / 2)) <= shape.ry + r.h / 2;
}

function shapeHitsCircle(shape, x, y, r) {
  if (shape.circle) return Math.hypot(shape.x - x, shape.y - y) <= shape.r + r;
  const cx = clamp(x, shape.x - shape.rx, shape.x + shape.rx);
  const cy = clamp(y, shape.y - shape.ry, shape.y + shape.ry);
  const dx = x - cx, dy = y - cy;
  return dx * dx + dy * dy <= r * r;
}

function playerHitsRect(x, y, w, h) {
  const p = S.hero;
  if (p.state === 'dead') return false;
  const px = p.x - HERO.halfW + 2, py = p.y - 78;
  return px < x + w && px + HERO.halfW * 2 - 4 > x && py < y + h && py + 76 > y;
}

function attackShape() {
  const p = S.hero;
  const def = ATTACKS[p.attackIndex];
  if (def.spin) return { circle: true, x: p.x, y: p.y - 42, r: def.radius };
  return { circle: false, x: p.x + p.facing * def.box.x, y: p.y + def.box.y, rx: def.box.rx, ry: def.box.ry };
}

function applyAttackHits(hitSet, crateSet, projSet) {
  const p = S.hero;
  const def = ATTACKS[p.attackIndex];
  const damage = Math.round(def.damage * (S.buffs.power > 0 ? SELF.powerMul : 1));
  applyShapeHits(attackShape(), damage, hitSet, crateSet, projSet, { knockback: def.knockback, launch: def.launch, heavy: def.spin });
}

function applySpinHits() {
  const p = S.hero;
  const shape = { circle: true, x: p.x, y: p.y - 42, r: HERO.specialRadius };
  applyShapeHits(shape, HERO.specialDamage, p.spinHitSet, p.spinCrateSet, p.spinProjSet, { knockback: 380, launch: 290, special: true, heavy: true });
}

function applyShapeHits(shape, damage, hitSet, crateSet, projSet, opts = {}) {
  const p = S.hero;
  let hits = 0;
  for (const e of S.enemies) {
    if (e.gone || e.state === 'dead' || hitSet.has(e.id)) continue;
    if (shapeHitsRect(shape, enemyRect(e))) {
      hitSet.add(e.id);
      damageEnemy(e, damage, p.facing, opts);
      hits++;
    }
  }
  for (const c of S.crates) {
    if (c.dead || crateSet.has(c.id)) continue;
    if (shapeHitsRect(shape, { x: c.x - CRATE_SIZE / 2, y: c.y - CRATE_SIZE, w: CRATE_SIZE, h: CRATE_SIZE })) {
      crateSet.add(c.id); damageCrate(c, p.facing); hits++;
    }
  }
  for (const pr of S.projectiles) {
    if (pr.dead || pr.fromHero || projSet.has(pr.id)) continue;
    if (shapeHitsCircle(shape, pr.x, pr.y, pr.r + 10)) {
      projSet.add(pr.id); destroyProjectile(pr, true); hits++;
    }
  }
  for (const w of S.waves) {
    if (w.dead || projSet.has(w.id)) continue;
    if (shapeHitsRect(shape, { x: w.x - 22, y: WORLD.floorY - 40, w: 44, h: 40 })) {
      projSet.add(w.id); w.dead = true;
      spawnBurst(w.x, WORLD.floorY - 20, '#f97316', 9, 230);
      spawnRing(w.x, WORLD.floorY - 12, '#fbbf24', 9, 44);
      addFocus(3); addInkBonus(INK.parryBonus, w.x, WORLD.floorY - 38, `+${INK.parryBonus} حبر`);
      sfx('parry');
      hits++;
    }
  }
  return hits;
}

function destroyProjectile(pr, byPlayer) {
  if (pr.dead) return;
  pr.dead = true;
  spawnBurst(pr.x, pr.y, pr.fromHero ? '#38bdf8' : '#e879f9', 8, 190);
  spawnRing(pr.x, pr.y, pr.fromHero ? '#0284c7' : '#c084fc', 6, 30);
  if (byPlayer) {
    addFocus(3);
    addInkBonus(INK.parryBonus, pr.x, pr.y - 16, 'صدّ!');
    addShake(1.8);
    sfx('parry');
  }
}

function damageCrate(c, dir) {
  c.hp -= 1; c.hitFlash = 0.15;
  addFocus(3);
  spawnBurst(c.x, c.y - 22, '#d6c9a8', 6, 180);
  spawnSlashSpark(c.x, c.y - 22, dir);
  addShake(2);
  S.hitStop = Math.max(S.hitStop, FEEL.hitStop.crate);
  sfx('crate');
  if (c.hp <= 0) {
    c.dead = true;
    spawnBurst(c.x, c.y - 20, '#e7dcc2', 14, 260);
    spawnBurst(c.x, c.y - 20, '#1c1917', 8, 200);
    spawnRing(c.x, c.y - 20, '#d6c9a8', 8, 44);
    spawnPickup(c.x, c.y - 26, c.drop, false, dir * 60);
  }
}

function damageEnemy(e, damage, dir, opts = {}) {
  if (e.state === 'dead' || e.gone) return;
  if (e.type === 'shieldBearer' && handleShieldBearerHit(e, damage, dir, opts)) return;
  const type = ENEMY_TYPES[e.type];
  e.hp -= damage; e.hitFlash = 0.14; e.hpBarTimer = 3.2;
  registerCombo(1);
  spawnDamageText(e.x, e.y - type.height - 12, String(damage), opts.special ? '#fbbf24' : '#fde68a', 0.72, opts.special ? 19 : 16);
  const hx = e.x - dir * 12, hy = e.y - type.height * 0.55;
  spawnBurst(hx, hy, type.color, 7, opts.special ? 300 : 230);
  spawnSlashSpark(hx, hy, dir);
  addShake(opts.special ? FEEL.shake.heavy : FEEL.shake.light);
  S.hitStop = Math.max(S.hitStop, opts.special ? FEEL.hitStop.heavy : FEEL.hitStop.light);
  spawnInkSplatter(hx, hy, dir, opts.special ? FEEL.splatter.heavy : FEEL.splatter.light);
  sfx(opts.heavy || opts.special ? 'hitHeavy' : 'hit');
  if (e.type === 'brute') {
    e.vx += dir * (opts.special ? 120 : 42);
    // Boss Phase 2 Enrage trigger under 50% HP!
    if (!e.enraged && e.hp > 0 && e.hp <= e.maxHp * 0.5) {
      e.enraged = true;
      S.toast = { text: 'غضب الحارس! احذر الموجتين', t: 0 };
      S.impactFlash = 0.35;
      addShake(10);
      spawnRing(e.x, e.y - 70, '#ef4444', 24, 150);
      spawnBurst(e.x, e.y - 70, '#f97316', 22, 340);
      sfx('enrage');
    }
  } else {
    e.vx = dir * (opts.knockback !== undefined ? opts.knockback : 240);
    e.vy = -(opts.launch !== undefined ? opts.launch : 140) * 0.85;
    e.state = 'hurt'; e.stateTime = 0; e.hitDone = true;
    e.cooldown = Math.max(e.cooldown, 0.35);
  }
  if (opts.special && e.type !== 'brute') e.vy = Math.min(e.vy, -250);
  if (type.focusGain > 0) addFocus(type.focusGain);
  if (e.hp <= 0) killEnemy(e, dir);
}

function killEnemy(e, dir) {
  if (e.state === 'dead') return;
  const type = ENEMY_TYPES[e.type];
  e.state = 'dead'; e.stateTime = 0; e.deadTime = 0; e.hp = 0;
  e.vx = dir * (e.type === 'brute' ? 60 : 190);
  e.vy = e.type === 'flyer' ? 60 : -240;
  S.enemiesAlive = Math.max(0, S.enemiesAlive - 1);
  S.kills += 1;
  S.hitStop = Math.max(S.hitStop, e.type === 'brute' ? FEEL.hitStop.bossKill : FEEL.hitStop.kill);
  addShake(e.type === 'brute' ? FEEL.shake.bossKill : FEEL.shake.kill);
  const cx = e.x, cy = e.y - type.height * 0.5;
  spawnInkSplatter(cx, cy, dir, e.type === 'brute' ? FEEL.splatter.kill : FEEL.splatter.heavy);
  spawnBurst(cx, cy, type.color, e.type === 'brute' ? 28 : 14, e.type === 'brute' ? 400 : 280);
  spawnBurst(cx, cy, '#1c1917', e.type === 'brute' ? 18 : 8, 260);
  spawnRing(cx, cy, type.color, 16, e.type === 'brute' ? 150 : 72);
  // Persistent ground ink splatter!
  if (isOverGround(e.x)) spawnStain(e.x, WORLD.floorY, hexToRgba(type.color, 0.55), e.type === 'brute' ? 44 : 22);
  addInkBonus(e.type === 'brute' ? 25 : INK.killBonus, cx, cy - 26, e.type === 'brute' ? '+25 حبر!' : `+${INK.killBonus} حبر`);
  // Achievements listen to every kill (task 09).
  if (typeof progressEvent === 'function') announceAchievements(progressEvent('kill', { kills: S.kills }));
  // Every kill feeds the black ink (task 08).
  addInk('self', SELF_INK.killGain);
  spawnDamageText(cx + 20, cy - 26, `+${SELF_INK.killGain} أسود`, '#cbd5e1', 0.65, 11.5);
  sfx('kill');
  if (e.type === 'brute') {
    S.impactFlash = 0.42;
    spawnDamageText(cx, cy - 38, 'هُزم الحارس!', '#fbbf24', 1.6, 23);
    spawnStar(cx - 22, cy - 20, '#fbbf24', 12);
    spawnStar(cx + 20, cy - 32, '#fbbf24', 9);
  }
  addFocus(e.type === 'crawler' ? 4 : 6);
  if (S.enemiesAlive === 0 && !S.gateOpen) openGate();
}

function openGate() {
  S.gateOpen = true; S.gateOpenTime = S.time;
  const gx = GATE.x, gy = 380;
  spawnBurst(gx, gy, '#a78bfa', 26, 360);
  spawnBurst(gx, gy, '#fbbf24', 14, 260);
  spawnRing(gx, gy, '#fbbf24', 20, 170);
  spawnRing(gx, gy, '#a78bfa', 10, 110);
  addShake(8); S.impactFlash = 0.3;
  S.toast = { text: 'فُتحت البوابة! الطريق إلى النهاية', t: 0 };
  sfx('gate');
}

// ---------- hero update ----------
function updateHero(dt) {
  const p = S.hero;
  p.animTime += dt;
  p.invuln = Math.max(0, p.invuln - dt);
  p.dashCooldown = Math.max(0, p.dashCooldown - dt);
  p.specialCooldown = Math.max(0, p.specialCooldown - dt);
  p.comboTimer = Math.max(0, p.comboTimer - dt);
  p.coyote = Math.max(0, p.coyote - dt);
  p.jumpBuffer = Math.max(0, p.jumpBuffer - dt);
  p.dropTimer = Math.max(0, p.dropTimer - dt);
  p.landTimer = Math.max(0, p.landTimer - dt);
  p.flipTime = Math.max(0, p.flipTime - dt);
  for (const g of p.ghosts) g.life -= dt;
  p.ghosts = p.ghosts.filter((g) => g.life > 0);

  const intent = heroBrain(dt);
  if (S.inputOverride) {
    const input = S.inputOverride;
    S.inputOverride = null;
    const dir = (input.right ? 1 : 0) + (input.left ? -1 : 0);
    intent.moveDir = dir;
    intent.jump = Boolean(input.jump);
    intent.attack = Boolean(input.attack);
    intent.dash = Boolean(input.dash);
    intent.drop = Boolean(input.drop);
    intent.spin = false;
  }
  const moveDir = intent.moveDir;
  if (intent.jump) p.jumpBuffer = HERO.jumpBuffer;
  if (intent.attack) p.attackBuffer = true;

  if (intent.drop && p.onGround && p.groundOneWay && !p.groundMover) {
    p.dropTimer = 0.28; p.onGround = false; p.groundOneWay = null; p.groundMover = null;
    p.y += 4; p.vy = 95;
  }

  if (intent.dash && p.state !== 'hurt' && p.state !== 'dash' && p.state !== 'spin' && p.dashCooldown <= 0) {
    startDash(p, intent.dashDir);
  }

  if (intent.spin && p.state !== 'hurt' && p.state !== 'dash' && p.state !== 'spin') {
    if (p.focus >= HERO.specialCost && p.specialCooldown <= 0) {
      p.focus -= HERO.specialCost; p.specialCooldown = HERO.specialCooldown;
      p.state = 'spin'; p.stateTime = 0;
      p.spinHitSet = new Set(); p.spinCrateSet = new Set(); p.spinProjSet = new Set();
      p.attackBuffer = false; p.comboTimer = 0; p.flipTime = 0;
      p.invuln = Math.max(p.invuln, HERO.specialTime + 0.06);
      p.vx *= 0.25;
      if (!p.onGround) p.vy = Math.min(p.vy, -40);
      spawnRing(p.x, p.y - 44, '#fbbf24', 20, 104);
      addShake(3.5); sfx('spin');
    }
  }

  if (p.state === 'hurt') {
    p.stateTime += dt; p.vx *= Math.pow(0.02, dt);
    if (p.stateTime >= HERO.hurtTime) { p.state = p.onGround ? 'idle' : 'air'; p.stateTime = 0; }
  } else if (p.state === 'dash') {
    p.stateTime += dt;
    p.vx = p.dashDir * HERO.dashSpeed; p.vy = 0;
    p.dashGhostTimer -= dt;
    if (p.dashGhostTimer <= 0) { p.dashGhostTimer = 0.022; pushGhost(p, '#38bdf8'); }
    if (p.stateTime >= HERO.dashTime) { p.state = p.onGround ? 'idle' : 'air'; p.stateTime = 0; p.vx = p.dashDir * HERO.speed; }
  } else if (p.state === 'spin') {
    p.stateTime += dt; p.vx *= Math.pow(0.002, dt);
    p.dashGhostTimer -= dt;
    if (p.dashGhostTimer <= 0) { p.dashGhostTimer = 0.04; pushGhost(p, '#fbbf24'); }
    applySpinHits();
    if (p.stateTime >= HERO.specialTime) { p.state = p.onGround ? 'idle' : 'air'; p.stateTime = 0; }
  } else if (p.state === 'attack') {
    const def = ATTACKS[p.attackIndex];
    p.stateTime += dt; p.vx *= Math.pow(0.0006, dt);
    const k = p.stateTime / def.dur;
    if (k >= def.windup * 0.78 && k <= def.strike + 0.12) applyAttackHits(p.attackHitSet, p.attackCrateSet, p.attackProjSet);
    if (p.attackBuffer && k >= 0.62 && p.onGround && p.attackIndex < 2) startAttack(p, p.attackIndex + 1);
    else if (p.stateTime >= def.dur) {
      const finished = p.attackIndex;
      p.comboNext = finished < 2 ? finished + 1 : 0;
      p.comboTimer = HERO.comboWindow;
      p.state = p.onGround ? 'idle' : 'air'; p.stateTime = 0;
      if (p.attackBuffer && p.onGround) startAttack(p, p.comboNext);
      else if (p.attackBuffer && !p.onGround && !p.airAttackUsed) startAttack(p, 3);
    }
  } else {
    const accel = p.onGround ? HERO.accel : HERO.airAccel;
    if (moveDir !== 0) {
      p.vx += moveDir * accel * dt;
      p.vx = clamp(p.vx, -HERO.speed, HERO.speed);
      p.facing = moveDir;
    } else {
      const fr = (p.onGround ? HERO.friction : HERO.airAccel * 0.5) * dt;
      if (Math.abs(p.vx) <= fr) p.vx = 0; else p.vx -= Math.sign(p.vx) * fr;
    }
    if (p.jumpBuffer > 0) {
      if (p.onGround || p.coyote > 0) {
        p.vy = -HERO.jumpVel;
        p.onGround = false; p.groundMover = null; p.groundOneWay = null;
        p.coyote = 0; p.jumpBuffer = 0;
        triggerSquash(p, 0.86, 1.18);
        spawnDust(p.x, p.y - 3, 5, 0);
        spawnRing(p.x, p.y - 3, '#93c5fd', 6, 28);
        sfx('jump');
      } else if (p.airJumps > 0) {
        p.airJumps -= 1; p.vy = -HERO.doubleJumpVel;
        p.jumpBuffer = 0; p.flipTime = p.flipDur; p.airAttackUsed = false;
        triggerSquash(p, 0.88, 1.16);
        spawnRing(p.x, p.y - 8, '#38bdf8', 9, 48);
        spawnDust(p.x, p.y - 6, 4, 0);
        sfx('doubleJump');
      }
    }
    if (p.attackBuffer) {
      if (p.onGround) startAttack(p, p.comboTimer > 0 ? p.comboNext : 0);
      else if (!p.airAttackUsed) startAttack(p, 3);
      else p.attackBuffer = false;
    }
  }

  moveHero(dt);

  if (p.state === 'idle' || p.state === 'run' || p.state === 'air') {
    if (!p.onGround) {
      if (p.state !== 'air') { p.state = 'air'; p.stateTime = 0; }
    } else if (Math.abs(p.vx) > 24) {
      if (p.state !== 'run') { p.state = 'run'; p.stateTime = 0; }
      p.runPhase += dt * (7.2 + Math.abs(p.vx) * 0.042);
    } else if (p.state !== 'idle') {
      p.state = 'idle'; p.stateTime = 0;
    }
  }

  updateHeroAnimation(p, dt);

  if (p.y > WORLD.killY) { handlePitFall(); return; }

  if (p.state !== 'dead') {
    for (const sp of SPIKES) {
      if (p.x > sp.x1 - 6 && p.x < sp.x2 + 6 && p.y > WORLD.floorY - 12) {
        const mid = (sp.x1 + sp.x2) / 2;
        if (hurtHero(14, p.x < mid ? -1 : 1, { up: -430, knock: 240 })) break;
      }
    }
  }
}

function getSolids() {
  const out = [];
  if (!S.gateOpen) out.push({ x: GATE.x - GATE.w / 2 + 6, y: GATE.top, w: GATE.w - 12, h: WORLD.floorY - GATE.top });
  for (const c of S.crates) if (!c.dead) out.push({ x: c.x - CRATE_SIZE / 2, y: c.y - CRATE_SIZE, w: CRATE_SIZE, h: CRATE_SIZE });
  for (const d of getDoorSolids()) out.push(d);
  return out;
}

function moveHero(dt) {
  const p = S.hero;
  if (p.state === 'dead') return;
  const dashing = p.state === 'dash';
  const prevY = p.y;

  if (p.onGround && p.groundMover) p.x += p.groundMover.dx;
  if (dashing) p.vy = 0;
  else {
    const gScale = p.state === 'spin' ? (p.onGround ? 0 : 0.35) : 1;
    p.vy += WORLD.gravity * dt * gScale;
    if (p.vy > WORLD.maxFall) p.vy = WORLD.maxFall;
    if (p.state === 'air' && !(p.jumpHoldT > 0) && p.vy < -330) p.vy = -330;
  }

  p.x += p.vx * dt;
  for (const r of getSolids()) {
    if (p.y > r.y + 5 && p.y - HERO.bodyTop < r.y + r.h) {
      const half = HERO.halfW;
      if (p.vx > 0 && p.x + half > r.x && p.x - half < r.x) { p.x = r.x - half; p.vx = 0; }
      else if (p.vx < 0 && p.x - half < r.x + r.w && p.x + half > r.x + r.w) { p.x = r.x + r.w + half; p.vx = 0; }
    }
  }
  p.x = clamp(p.x, 14, WORLD.width - 14);

  // Walk on the drawn path itself: the feet follow the interpolated height.
  if (p.onGround && p.groundOneWay && p.groundOneWay.pts) {
    const sy = bridgeYAt(p.groundOneWay, p.x);
    if (Math.abs(p.y - sy) < 30) p.y = sy;
    else { p.onGround = false; p.groundOneWay = null; }
  }

  const wasGround = p.onGround, fallSpeed = p.vy;
  p.y += p.vy * dt;

  let landed = false, landMover = null, landOneWay = null, landY = Infinity;
  if (p.vy >= 0) {
    for (const seg of GROUND) {
      if (p.x >= seg.x1 - 8 && p.x <= seg.x2 + 8 && prevY <= WORLD.floorY + 2 && p.y >= WORLD.floorY) {
        if (WORLD.floorY < landY) { landY = WORLD.floorY; landed = true; landMover = null; landOneWay = null; }
      }
    }
    if (p.dropTimer <= 0) {
      for (const pl of PLATFORMS) {
        if (p.x >= pl.x - 6 && p.x <= pl.x + pl.w + 6 && prevY <= pl.y + 2 && p.y >= pl.y) {
          if (pl.y < landY) { landY = pl.y; landed = true; landMover = null; landOneWay = pl; }
        }
      }
      for (const mv of S.moversPos) {
        if (p.x >= mv.x1 - 6 && p.x <= mv.x2 + 6 && prevY <= mv.y + 2 && p.y >= mv.y) {
          if (mv.y < landY) { landY = mv.y; landed = true; landMover = mv; landOneWay = null; }
        }
      }
      for (const b of S.bridges) {
        const by = bridgeYAt(b, p.x);
        if (p.x >= b.x - 6 && p.x <= b.x + b.w + 6 && prevY <= by + 2 && p.y >= by) {
          if (by < landY) { landY = by; landed = true; landMover = null; landOneWay = b; }
        }
      }
    }
  }
  if (landed) {
    p.y = landY; p.vy = 0; p.onGround = true; p.groundMover = landMover; p.groundOneWay = landOneWay;
    if (!wasGround) onHeroLand(p, fallSpeed);
  } else if (p.onGround) {
    p.onGround = false; p.groundMover = null; p.groundOneWay = null;
    if (p.vy >= 0) p.coyote = HERO.coyote;
  }
}

// ---------- enemy AI updates ----------
function applyEnemyKnock(e, dt) {
  if (e.type === 'flyer') {
    e.x += e.vx * dt; e.y += e.vy * dt;
    e.vx *= Math.pow(0.05, dt); e.vy *= Math.pow(0.05, dt);
    e.x = clamp(e.x, 20, WORLD.width - 20);
    e.y = clamp(e.y, 40, WORLD.floorY - 24);
    return;
  }
  e.x += e.vx * dt; e.vx *= Math.pow(0.03, dt);
  if (e.type === 'brute') { e.y = e.baseY; e.vy = 0; e.x = clamp(e.x, e.min - 10, e.max + 10); return; }
  e.vy += WORLD.gravity * dt; e.y += e.vy * dt;
  if (e.y >= e.baseY) { e.y = e.baseY; e.vy = 0; }
  e.x = clamp(e.x, e.min - 24, e.max + 24);
}

function blockEnemyByWall(e, dt) {
  for (const wl of S.walls) {
    if (wl.hits <= 0) continue;
    if (e.y > wl.y1 - 20 && e.y - 40 < wl.y2) {
      if (polylineDist(wl.pts, e.x, e.y - 30) < wl.w / 2 + 16) {
        e.x = e.x < wl.x ? wl.x - wl.w / 2 - 16 : wl.x + wl.w / 2 + 16;
        if (e.type === 'crawler') e.patrolDir *= -1;
      }
    }
  }
}

function updateCrawler(e, type, dt, p) {
  if (e.state === 'hurt') { applyEnemyKnock(e, dt); if (e.stateTime >= 0.24) { e.state = 'idle'; e.stateTime = 0; } return; }
  if (e.state === 'windup') {
    applyEnemyKnock(e, dt);
    if (e.stateTime >= type.windup) { e.state = 'attack'; e.stateTime = 0; e.hitDone = false; e.vx = e.facing * type.lunge; }
    return;
  }
  if (e.state === 'attack') {
    applyEnemyKnock(e, dt);
    if (!e.hitDone && e.stateTime <= type.attackTime + 0.05) {
      const hx = e.x + e.facing * 32, hy = e.y - 36;
      if (playerHitsRect(hx - 30, hy - 28, 60, 56)) {
        if (hurtHero(type.damage, e.facing, { shake: 6 })) e.hitDone = true;
      }
    }
    if (e.stateTime >= type.attackTime) { e.state = 'recover'; e.stateTime = 0; e.cooldown = Math.max(e.cooldown, type.cooldown); }
    return;
  }
  if (e.state === 'recover') { applyEnemyKnock(e, dt); if (e.stateTime >= type.recover) { e.state = 'idle'; e.stateTime = 0; } return; }
  applyEnemyKnock(e, dt);
  const dx = p.x - e.x, adx = Math.abs(dx), dir = dx >= 0 ? 1 : -1;
  const target = p.state !== 'dead';
  if (target && adx < type.aggroRange && Math.abs(e.y - p.y) < 110) e.aggro = true;
  if (!target || adx > type.dropAggro) e.aggro = false;
  if (e.aggro && target) {
    e.facing = dir;
    if (adx > type.attackRange * 0.8) {
      e.x = clamp(e.x + dir * type.chaseSpeed * dt, e.min - 24, e.max + 24);
      e.state = 'walk'; e.walkPhase += dt * (5 + type.chaseSpeed * 0.05);
    } else {
      e.state = 'idle';
      if (e.cooldown <= 0) { e.state = 'windup'; e.stateTime = 0; }
    }
  } else {
    if (e.x <= e.min) e.patrolDir = 1; else if (e.x >= e.max) e.patrolDir = -1;
    e.facing = e.patrolDir;
    e.x = clamp(e.x + e.patrolDir * type.patrolSpeed * dt, e.min, e.max);
    e.state = 'walk'; e.walkPhase += dt * (4 + type.patrolSpeed * 0.06);
  }
  blockEnemyByWall(e, dt);
}

function fireOrb(e, type) {
  const p = S.hero;
  const ox = e.x + e.facing * 16, oy = e.y - 62;
  const tx = p.x, ty = p.y - 42;
  const d = Math.hypot(tx - ox, ty - oy) || 1;
  S.projectiles.push({
    id: S.nextId++, x: ox, y: oy,
    vx: (tx - ox) / d * type.projectileSpeed, vy: (ty - oy) / d * type.projectileSpeed,
    r: 9, damage: type.damage, life: 3.2, dead: false, trail: 0, fromHero: false,
  });
  spawnRing(ox, oy, '#c084fc', 10, 26);
  spawnBurst(ox, oy, '#e879f9', 5, 120);
}

function updateThrower(e, type, dt, p) {
  if (e.shootCooldown > 0) e.shootCooldown -= dt;
  if (e.state === 'hurt') { applyEnemyKnock(e, dt); if (e.stateTime >= 0.22) { e.state = 'idle'; e.stateTime = 0; } return; }
  if (e.state === 'windup') {
    applyEnemyKnock(e, dt);
    if (e.stateTime >= type.windup) { fireOrb(e, type); e.state = 'recover'; e.stateTime = 0; e.shootCooldown = type.cooldown; }
    return;
  }
  if (e.state === 'recover') { applyEnemyKnock(e, dt); if (e.stateTime >= type.recover) { e.state = 'idle'; e.stateTime = 0; } return; }
  applyEnemyKnock(e, dt);
  const dx = p.x - e.x, adx = Math.abs(dx), dir = dx >= 0 ? 1 : -1;
  const inRange = p.state !== 'dead' && adx < type.aggroRange && Math.abs((p.y - 44) - (e.y - 45)) < 250;
  if (inRange) {
    e.aggro = true; e.facing = dir;
    if (adx < type.keepAway) {
      const nx = clamp(e.x - dir * type.fleeSpeed * dt, e.min, e.max);
      if (nx !== e.x) { e.x = nx; e.state = 'walk'; e.walkPhase += dt * 5; } else e.state = 'idle';
    } else e.state = 'idle';
    if (e.shootCooldown <= 0 && adx > 34) { e.state = 'windup'; e.stateTime = 0; }
  } else { e.aggro = false; e.state = 'idle'; }
}

function updateFlyer(e, type, dt, p) {
  const dx = p.x - e.x, adx = Math.abs(dx), dir = dx >= 0 ? 1 : -1;
  if (e.state === 'hurt') { applyEnemyKnock(e, dt); if (e.stateTime >= 0.26) { e.state = 'recover'; e.stateTime = 0.4; } return; }
  if (e.state === 'windup') {
    e.facing = dir; e.vx *= Math.pow(0.02, dt); e.vy *= Math.pow(0.02, dt);
    if (e.stateTime >= type.windup) {
      const tx = p.x, ty = p.y - 42, d = Math.hypot(tx - e.x, ty - e.y) || 1;
      e.vx = (tx - e.x) / d * type.swoopSpeed; e.vy = (ty - e.y) / d * type.swoopSpeed;
      e.state = 'attack'; e.stateTime = 0; e.hitDone = false;
    }
    return;
  }
  if (e.state === 'attack') {
    e.x += e.vx * dt; e.y += e.vy * dt;
    if (!e.hitDone && playerHitsRect(e.x - 22, e.y - 46, 44, 44)) {
      if (hurtHero(type.damage, e.vx >= 0 ? 1 : -1, { shake: 6 })) e.hitDone = true;
    }
    const outX = e.x < 30 || e.x > WORLD.width - 30, outY = e.y > WORLD.floorY - 30 || e.y < 40;
    if (e.stateTime >= type.attackTime || outX || outY) { e.state = 'recover'; e.stateTime = 0; e.cooldown = Math.max(e.cooldown, type.cooldown); }
    return;
  }
  if (e.state === 'recover') {
    const hx = e.anchorX + Math.sin(S.time * 0.9 + e.phase) * 34;
    const hy = e.anchorY + Math.sin(S.time * 2 + e.phase) * 12;
    const k = Math.min(1, dt * 2.4);
    e.x += (hx - e.x) * k; e.y += (hy - e.y) * k; e.vx = 0; e.vy = 0; e.facing = dir;
    if (e.stateTime >= type.recover || (Math.abs(hx - e.x) < 6 && Math.abs(hy - e.y) < 6 && e.stateTime > 0.35)) { e.state = 'idle'; e.stateTime = 0; }
    return;
  }
  const hx = e.anchorX + Math.sin(S.time * 0.9 + e.phase) * 34;
  const hy = e.anchorY + Math.sin(S.time * 2 + e.phase) * 12;
  const k = Math.min(1, dt * 3);
  e.x += (hx - e.x) * k; e.y += (hy - e.y) * k; e.facing = dir;
  if (p.state !== 'dead' && adx < type.aggroRange && Math.abs((p.y - 42) - e.y) < 300 && e.cooldown <= 0) {
    e.state = 'windup'; e.stateTime = 0;
  }
}

function bruteSlam(e, type) {
  const p = S.hero;
  const impactX = e.x + e.facing * 78;
  if (p.onGround && Math.abs(p.x - impactX) < 92 && Math.abs(p.y - e.baseY) < 40) {
    hurtHero(type.damage, e.facing, { up: -330, knock: 330, shake: 10 });
  }
  const waveSpeed = e.enraged ? type.waveSpeed * 1.18 : type.waveSpeed;
  S.waves.push({ id: S.nextId++, x: impactX, dir: e.facing, life: 1.35, dead: false, speed: waveSpeed, damage: type.waveDamage });
  if (e.enraged) {
    // Phase 2 sends a twin shockwave outward in BOTH directions!
    S.waves.push({ id: S.nextId++, x: impactX - e.facing * 24, dir: -e.facing, life: 1.15, dead: false, speed: waveSpeed * 0.9, damage: type.waveDamage });
  }
  addShake(e.enraged ? 13 : 10);
  S.impactFlash = Math.max(S.impactFlash, 0.22);
  spawnRing(impactX, WORLD.floorY - 6, e.enraged ? '#ef4444' : '#f97316', 16, 92);
  spawnDust(impactX, WORLD.floorY - 4, 16, e.facing);
  spawnSparks(impactX, WORLD.floorY - 12, '#fbbf24', 12, e.facing);
  spawnBurst(impactX, WORLD.floorY - 10, '#7f1d1d', 10, 260);
  spawnStain(impactX, WORLD.floorY, 'rgba(28,25,23,0.45)', 30);
  S.hitStop = Math.max(S.hitStop, FEEL.hitStop.slam);
  sfx('slam');
}

function updateBrute(e, type, dt, p) {
  const dx = p.x - e.x, adx = Math.abs(dx), dir = dx >= 0 ? 1 : -1;
  const target = p.state !== 'dead';
  const windupDur = e.enraged ? 0.54 : type.windup;
  const speed = e.enraged ? type.chaseSpeed * 1.3 : type.chaseSpeed;
  if (e.state === 'windup') {
    e.vx *= Math.pow(0.02, dt);
    if (e.stateTime >= windupDur) { e.state = 'attack'; e.stateTime = 0; bruteSlam(e, type); }
    return;
  }
  if (e.state === 'attack') {
    e.vx *= Math.pow(0.02, dt);
    if (e.stateTime >= 0.14) { e.state = 'recover'; e.stateTime = 0; e.cooldown = Math.max(e.cooldown, e.enraged ? 0.55 : type.cooldown); }
    return;
  }
  if (e.state === 'recover') {
    e.vx *= Math.pow(0.02, dt);
    if (e.stateTime >= (e.enraged ? 0.72 : type.recover)) { e.state = 'idle'; e.stateTime = 0; }
    return;
  }
  e.x += e.vx * dt; e.vx *= Math.pow(0.02, dt); e.y = e.baseY; e.vy = 0;
  e.x = clamp(e.x, e.min, e.max);
  if (target && adx < type.aggroRange && Math.abs(p.y - e.y) < 170) e.aggro = true;
  if (e.aggro && target) {
    e.facing = dir;
    if (adx > type.attackRange * 0.9) {
      e.x = clamp(e.x + dir * speed * dt, e.min, e.max);
      e.state = 'walk'; e.walkPhase += dt * (e.enraged ? 5.6 : 4.2);
    } else {
      e.state = 'idle';
      if (e.cooldown <= 0) { e.state = 'windup'; e.stateTime = 0; }
    }
  } else e.state = 'idle';
  blockEnemyByWall(e, dt);
}

function updateEnemies(dt) {
  const p = S.hero;
  for (const e of S.enemies) {
    if (e.gone) continue;
    const type = ENEMY_TYPES[e.type];
    const prevX = e.x;
    e.stateTime += dt;
    if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
    if (e.hpBarTimer > 0) e.hpBarTimer = Math.max(0, e.hpBarTimer - dt);
    if (e.cooldown > 0) e.cooldown -= dt;
    if (e.state === 'dead') {
      e.deadTime += dt;
      if (e.type === 'flyer') {
        e.x += e.vx * dt; e.y += Math.min(170, e.deadTime * 220) * dt; e.x = clamp(e.x, 20, WORLD.width - 20);
      } else {
        e.vy += WORLD.gravity * dt * 0.8; e.y += e.vy * dt; e.x += e.vx * dt;
        e.vx *= Math.pow(0.02, dt);
        if (e.y >= e.baseY) { e.y = e.baseY; e.vy = 0; }
        e.x = clamp(e.x, 16, WORLD.width - 16);
      }
      if (e.deadTime > 0.95) e.gone = true;
      continue;
    }
    if (e.type === 'crawler') updateCrawler(e, type, dt, p);
    else if (e.type === 'thrower') updateThrower(e, type, dt, p);
    else if (e.type === 'flyer') updateFlyer(e, type, dt, p);
    else if (e.type === 'shieldBearer') updateShieldBearer(e, type, dt, p);
    else updateBrute(e, type, dt, p);
    blockEnemyByDoors(e, prevX);
  }
  for (let i = 0; i < S.enemies.length; i++) {
    const a = S.enemies[i];
    if (a.gone || a.state === 'dead' || a.type !== 'crawler') continue;
    for (let j = i + 1; j < S.enemies.length; j++) {
      const b = S.enemies[j];
      if (b.gone || b.state === 'dead' || b.type !== 'crawler' || Math.abs(a.y - b.y) > 40) continue;
      const d = b.x - a.x, minD = 34;
      if (Math.abs(d) < minD) {
        const push = (minD - Math.abs(d)) * 0.5;
        const s = d === 0 ? (a.id < b.id ? 1 : -1) : Math.sign(d);
        a.x = clamp(a.x - s * push, a.min - 24, a.max + 24);
        b.x = clamp(b.x + s * push, b.min - 24, b.max + 24);
      }
    }
  }
}

// ---------- projectiles (with wall blocking & shield reflection!) ----------
function updateProjectiles(dt) {
  const p = S.hero;
  for (const pr of S.projectiles) {
    if (pr.dead) continue;
    pr.x += pr.vx * dt; pr.y += pr.vy * dt; pr.life -= dt; pr.trail -= dt;
    if (pr.trail <= 0) {
      pr.trail = 0.036;
      spawnParticle({
        type: 'dot', x: pr.x, y: pr.y, vx: -pr.vx * 0.08, vy: -pr.vy * 0.08,
        life: 0.22, maxLife: 0.22, size: pr.fromHero ? 4.4 : 4,
        color: pr.fromHero ? '#38bdf8' : '#c084fc', grav: 0,
      });
    }
    if (pr.life <= 0) { pr.dead = true; continue; }
    if (!S.gateOpen && pr.x > GATE.x - 22 && pr.x < GATE.x + 22 && pr.y > GATE.top) { destroyProjectile(pr, false); continue; }
    if (projectileHitsDoor(pr.x, pr.y, pr.r)) { destroyProjectile(pr, false); continue; }
    if (pr.y > WORLD.floorY && isOverGround(pr.x)) { pr.dead = true; spawnBurst(pr.x, WORLD.floorY - 4, pr.fromHero ? '#38bdf8' : '#c084fc', 5, 120); continue; }
    if (pr.y > 620 || pr.x < -40 || pr.x > WORLD.width + 40) { pr.dead = true; continue; }

    // Ink Wall blocks enemy projectiles; a gold wall reflects them back!
    if (!pr.fromHero) {
      let hitWall = null;
      for (const wl of S.walls) {
        if (wl.hits <= 0) continue;
        if (polylineDist(wl.pts, pr.x, pr.y) < wl.w / 2 + pr.r && pr.y > wl.y1 && pr.y < wl.y2) {
          wl.hits -= 1; wl.hitFlash = 0.16;
          hitWall = wl;
          S.powerHits += 1;
          break;
        }
      }
      if (hitWall) {
        if (hitWall.gold) {
          pr.fromHero = true; pr.life = 2.6;
          let target = null, bestD = Infinity;
          for (const e of S.enemies) {
            if (e.gone || e.state === 'dead') continue;
            const d = Math.hypot(e.x - pr.x, (e.y - ENEMY_TYPES[e.type].height * 0.55) - pr.y);
            if (d < bestD) { bestD = d; target = e; }
          }
          const sp = 540;
          if (target) {
            const dx = target.x - pr.x, dy = (target.y - ENEMY_TYPES[target.type].height * 0.55) - pr.y;
            const len = Math.hypot(dx, dy) || 1;
            pr.vx = (dx / len) * sp; pr.vy = (dy / len) * sp;
          } else {
            pr.vx = -pr.vx * 1.2; pr.vy = -pr.vy;
          }
          addInkBonus(INK.reflectBonus, pr.x, pr.y - 18, 'انعكاس!');
          spawnRing(pr.x, pr.y, '#fbbf24', 16, 86);
          spawnBurst(pr.x, pr.y, '#fde68a', 10, 220);
          addShake(3); sfx('reflect');
        } else {
          pr.dead = true;
          spawnBurst(pr.x, pr.y, '#60a5fa', 10, 210);
          spawnDamageText(hitWall.x, hitWall.y2 - hitWall.h - 14, 'صدّ الجدار!', '#93c5fd', 0.6, 12);
          addShake(2.2); sfx('wall');
        }
        continue;
      }
    }

    if (pr.fromHero) {
      // Reflected projectile strikes enemies!
      for (const e of S.enemies) {
        if (e.gone || e.state === 'dead') continue;
        if (shapeHitsCircle({ circle: true, x: pr.x, y: pr.y, r: pr.r + 6 }, e.x, e.y - ENEMY_TYPES[e.type].height * 0.55, 22)) {
          damageEnemy(e, 26, pr.vx >= 0 ? 1 : -1, { special: true, knockback: 310, launch: 200 });
          pr.dead = true;
          break;
        }
      }
    } else if (p.state !== 'dead' && Math.abs(p.x - pr.x) < 22 && Math.abs((p.y - 44) - pr.y) < 42) {
      // SHIELD REFLECTS enemy orb right back at nearest enemy!
      if (p.shieldHits > 0 && p.invuln <= 0) {
        p.shieldHits -= 1; p.invuln = 0.35;
        pr.fromHero = true; pr.life = 2.6;
        let target = null, bestD = Infinity;
        for (const e of S.enemies) {
          if (e.gone || e.state === 'dead') continue;
          const d = Math.hypot(e.x - p.x, (e.y - 45) - pr.y);
          if (d < bestD) { bestD = d; target = e; }
        }
        const sp = 540;
        if (target) {
          const dx = target.x - pr.x, dy = (target.y - ENEMY_TYPES[target.type].height * 0.55) - pr.y;
          const len = Math.hypot(dx, dy) || 1;
          pr.vx = (dx / len) * sp; pr.vy = (dy / len) * sp;
        } else {
          pr.vx = -pr.vx * 1.4; pr.vy = -pr.vy * 1.4;
        }
        S.powerHits += 1;
        addInkBonus(INK.reflectBonus, p.x, p.y - 98, 'انعكاس!');
        spawnRing(p.x, p.y - 46, '#38bdf8', 22, 110);
        spawnBurst(pr.x, pr.y, '#bae6fd', 12, 240);
        addShake(4); sfx('reflect');
        if (p.shieldHits <= 0) p.shieldT = 0;
      } else if (hurtHero(pr.damage, pr.vx >= 0 ? 1 : -1, { shake: 5 })) {
        destroyProjectile(pr, false);
      }
    }
  }
  S.projectiles = S.projectiles.filter((pr) => !pr.dead);
}

function updateWaves(dt) {
  const p = S.hero;
  for (const w of S.waves) {
    if (w.dead) continue;
    w.x += w.dir * w.speed * dt; w.life -= dt;
    if (w.life <= 0 || w.x < -60 || w.x > WORLD.width + 60) { w.dead = true; continue; }
    if (fxRand() < dt * 24) spawnDust(w.x - w.dir * 8, WORLD.floorY - 4, 1, -w.dir);
    // Ink Wall stops brute shockwaves too!
    let blocked = false;
    for (const wl of S.walls) {
      if (wl.hits <= 0) continue;
      if (polylineDist(wl.pts, w.x, WORLD.floorY - 20) < wl.w / 2 + 16 && wl.y2 >= WORLD.floorY - 40) {
        wl.hits -= 1; wl.hitFlash = 0.18; w.dead = true; blocked = true;
        S.powerHits += 1;
        spawnBurst(wl.x, WORLD.floorY - 22, '#60a5fa', 12, 250);
        spawnDamageText(wl.x, wl.y2 - wl.h - 16, 'صدّ الموجة!', '#93c5fd', 0.65, 12);
        addShake(4); sfx('wall');
        break;
      }
    }
    if (blocked) continue;
    if (p.state !== 'dead' && p.onGround && Math.abs(p.y - WORLD.floorY) < 8 && Math.abs(p.x - w.x) < 24) {
      hurtHero(w.damage, w.dir, { shake: 7 });
      w.dead = true;
    }
  }
  S.waves = S.waves.filter((w) => !w.dead);
}

// ---------- camera, smooth zone transitions, goal ----------
function updateZone(dt, force) {
  const p = S.hero;
  if (!p) return;
  let idx = 0;
  for (let i = 0; i < ZONES.length; i++) if (p.x >= ZONES[i].x1) idx = i;
  if (idx !== S.zoneIndex || force) {
    S.prevZoneIndex = force ? idx : S.zoneIndex;
    S.zoneIndex = idx;
    S.zoneBlend = force ? 1 : 0;
    S.banner = { text: ZONES[idx].name, t: 0 };
    if (ZONES[idx].hint) S.toast = { text: ZONES[idx].hint, t: 0 };
  }
  if (S.zoneBlend < 1) S.zoneBlend = Math.min(1, S.zoneBlend + dt * 0.9);
}

function updateCamera(dt) {
  const p = S.hero;
  const target = clamp(p.x + p.facing * 75 - VIEW.width * 0.42, 0, WORLD.width - VIEW.width);
  const k = 1 - Math.exp(-dt * 6.2);
  S.camX += (target - S.camX) * k;
  S.camX = clamp(S.camX, 0, WORLD.width - VIEW.width);
}

function updateAmbient(dt) {
  S.shake = Math.max(0, S.shake - dt * 28);
  S.shakeX = S.shake > 0.05 ? Math.sin(S.time * 173) * S.shake : 0;
  S.shakeY = S.shake > 0.05 ? Math.cos(S.time * 211) * S.shake * 0.6 : 0;
  S.hurtFlash = Math.max(0, S.hurtFlash - dt * 1.7);
  S.impactFlash = Math.max(0, S.impactFlash - dt * 2.4);
  if (S.comboTimer > 0) {
    S.comboTimer -= dt;
    if (S.comboTimer <= 0) S.combo = 0;
  }
  if (S.comboPop > 0) S.comboPop = Math.max(0, S.comboPop - dt);
  if (S.toast) { S.toast.t += dt; if (S.toast.t > 1.85) S.toast = null; }
  if (S.banner) { S.banner.t += dt; if (S.banner.t > 2.6) S.banner = null; }
}

function checkGoal() {
  const p = S.hero;
  if (S.gateOpen && p.x >= GOAL_X - 10) {
    S.status = 'won';
    // The black ink left at the end of the stage goes into the saved bank.
    S.bank += Math.floor(inkAmount('self'));
    saveBank();
    if (typeof progressEvent === 'function') announceAchievements(progressEvent('win', { stars: computeStars() }));
    spawnRing(p.x, p.y - 44, '#fbbf24', 22, 170);
    spawnBurst(p.x, p.y - 44, '#fbbf24', 32, 390);
    spawnStar(p.x, p.y - 80, '#fbbf24', 13);
    spawnStar(p.x - 24, p.y - 60, '#60a5fa', 10);
    addShake(7); S.impactFlash = 0.4;
    S.stroke = null; S.strokePreview = null;
    sfx('win');
    showOverlay('won');
  }
}

function updateBuffs(dt) {
  if (S.buffs.power > 0) S.buffs.power = Math.max(0, S.buffs.power - dt);
  if (S.buffs.flow > 0) S.buffs.flow = Math.max(0, S.buffs.flow - dt);
}

function updatePlaying(dt) {
  S.elapsed += dt;
  updateBuffs(dt);
  updateMovers();
  updateMechanics(dt);
  updateHero(dt);
  if (S.hero.state !== 'dead') {
    updateEnemies(dt);
    updateProjectiles(dt);
    updateWaves(dt);
    updateCrates(dt);
    updatePickups(dt);
    updateCheckpoints(dt);
    updateCamera(dt);
    updateZone(dt, false);
    if (S.status === 'playing') checkGoal();
  } else {
    updateCamera(dt);
  }
  updateParticles(dt);
}

function slowScale(breath) {
  const used = SLOW.breath - breath;
  if (used < SLOW.hold) return SLOW.min;
  const t = Math.min(1, (used - SLOW.hold) / SLOW.ramp);
  return SLOW.min + (1 - SLOW.min) * t;
}

function update(dt) {
  // While a drawing is live or held, the world starts at 0.15x and climbs back
  // to normal at the end of the four-second breath. Nothing else changes.
  const holding = S.status === 'playing' && Boolean(S.stroke || S.pending);
  let scale = 1;
  if (holding && S.breath > 0) {
    scale = slowScale(S.breath);
    S.breath = Math.max(0, S.breath - dt);
  } else if (!holding) {
    S.breath = Math.min(SLOW.breath, S.breath + (SLOW.breath / SLOW.refill) * dt);
  }
  const simDt = dt * scale;
  S.drawDt = dt;
  S.time += simDt;
  S.tick += 1;
  updateAmbient(dt);
  if (S.status === 'paused') return;
  // A page tracing holds the world still until the shape is traced 3 times.
  if (S.status === 'tracing') return;
  updateDraws(simDt);
  if (S.status === 'dead') { updateDeadHero(simDt); updateCamera(simDt); return; }
  if (S.status === 'won') { updateParticles(simDt); return; }
  if (S.hitStop > 0) { S.hitStop = Math.max(0, S.hitStop - dt); updateParticles(dt); return; }
  updatePlaying(simDt);
}

// ---------- rendering ----------
function render() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.clearRect(0, 0, VIEW.width, VIEW.height);
  drawBackground(ctx, S.camX, S.time, S);
  // A light dim while the player draws, so the ink stands out.
  if (S.stroke) {
    ctx.save();
    ctx.fillStyle = `rgba(15,23,42,${DRAW.dim})`;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.restore();
  }
  ctx.save();
  ctx.translate(-S.camX + S.shakeX, S.shakeY);
  drawWorld(ctx, S, S.camX);
  for (const pool of WATER) {
    if (pool.x2 < S.camX - 60 || pool.x1 > S.camX + VIEW.width + 60) continue;
    drawWater(ctx, pool, S.time);
  }
  for (const plate of S.plates) {
    if (plate.x < S.camX - 80 || plate.x > S.camX + VIEW.width + 80) continue;
    drawPlate(ctx, plate, S.time);
  }
  for (const door of S.doors) {
    if (door.x < S.camX - 80 || door.x > S.camX + VIEW.width + 80) continue;
    drawDoor(ctx, door, S.time);
  }
  for (const rope of S.ropes) {
    if (rope.x < S.camX - 80 || rope.x > S.camX + VIEW.width + 80) continue;
    drawRopeWeight(ctx, rope, S.time);
  }
  for (const pk of S.pickups) {
    if (pk.x < S.camX - 40 || pk.x > S.camX + VIEW.width + 40) continue;
    drawPickup(ctx, pk, S.time);
  }
  for (const pg of S.pages) {
    if (pg.taken) continue;
    if (pg.x < S.camX - 40 || pg.x > S.camX + VIEW.width + 40) continue;
    drawPage(ctx, pg, S.time);
  }
  for (const e of S.enemies) {
    if (e.x < S.camX - 140 || e.x > S.camX + VIEW.width + 140) continue;
    if (e.type === 'shieldBearer') drawShieldBearerEnemy(ctx, e, S);
    else drawEnemy(ctx, e, S);
  }
  drawHero(ctx, S.hero, S);
  drawShieldBubble(ctx, S);
  for (const pr of S.projectiles) drawOrb(ctx, pr);
  for (const w of S.waves) drawShockwave(ctx, w, S.time);
  drawParticles(ctx, S.particles);
  ctx.restore();
  drawSpeedLines(ctx, S);
  drawStroke(ctx, S);
  drawOffscreenIndicators(ctx, S);
  drawVignettes(ctx, S);
  drawHud(ctx, S);
}

function frame(timestamp) {
  requestAnimationFrame(frame);
  const dt = lastTimestamp ? Math.min(0.033, Math.max(0, (timestamp - lastTimestamp) / 1000)) : 1 / 60;
  lastTimestamp = timestamp;
  update(dt);
  render();
  updateInkUi();
}

let lastTimestamp = 0;

// FNV-1a over the rounded state string, twice, for a 16-hex digest.
function fnv1a(text, seed) {
  let hash = seed >>> 0;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

function hex8(value) {
  return (value >>> 0).toString(16).padStart(8, '0');
}

function rounded(value) {
  return Number.isFinite(value) ? value.toFixed(6) : '0.000000';
}

function stageStateString() {
  const p = S.hero;
  const parts = [
    `seed:${S.seed}`, `t:${rounded(S.time)}`, `tick:${S.tick}`, S.status,
    `hero:${rounded(p.x)},${rounded(p.y)},${rounded(p.vx)},${rounded(p.vy)},${rounded(p.hp)},${rounded(S.ink)},${p.state},${p.facing},${p.focus}`,
    `ink:${INK_ORDER.map((id) => `${id}=${rounded(inkAmount(id))}`).join(',')}:${S.inkSelected}`,
    `e:${S.enemiesAlive}/${S.enemiesTotal}`, `k:${S.kills}`, `d:${S.deaths}`, `z:${S.zoneIndex}`, `g:${S.gateOpen ? 1 : 0}`,
  ];
  for (const e of S.enemies) {
    if (e.gone) continue;
    parts.push(`en:${e.id}:${e.type}:${rounded(e.x)}:${rounded(e.y)}:${rounded(e.hp)}:${e.state}`);
  }
  for (const b of S.bridges) {
    parts.push(`br:${rounded(b.x)}:${rounded(b.y)}:${rounded(b.w)}:${rounded(b.life)}:${(b.pts || []).map((pt) => `${rounded(pt.x)}/${rounded(pt.y)}`).join(',')}`);
  }
  for (const wl of S.walls) {
    parts.push(`wa:${rounded(wl.x)}:${rounded(wl.y2)}:${rounded(wl.h)}:${wl.hits}:${rounded(wl.life)}:${(wl.pts || []).length}`);
  }
  for (const r of S.rocks) parts.push(`rk:${rounded(r.x)}:${rounded(r.y)}:${rounded(r.r)}:${r.damage}`);
  for (const c of S.casts) parts.push(`cs:${c.kind}:${rounded(c.age)}`);
  for (const sl of S.slashes) parts.push(`sl:${rounded(sl.x1)}:${rounded(sl.y1)}:${rounded(sl.life)}`);
  for (const pr of S.projectiles) parts.push(`pr:${pr.id}:${rounded(pr.x)}:${rounded(pr.y)}:${pr.fromHero ? 1 : 0}`);
  for (const w of S.waves) parts.push(`wv:${w.id}:${rounded(w.x)}:${w.dir}`);
  if (LEVEL_ID !== 1) {
    for (const pl of S.plates) parts.push(`pl:${pl.id}:${pl.pressed ? 1 : 0}`);
    for (const d of S.doors) parts.push(`dr:${d.id}:${d.open ? 1 : 0}`);
    for (const rope of S.ropes) parts.push(`rp:${rope.id}:${rounded(rope.y)}:${rope.falling ? 1 : 0}:${rope.landed ? 1 : 0}`);
  }
  parts.push(`rng:${S.rng ? S.rng.getState() : 0}:${S.fxRng ? S.fxRng.getState() : 0}`);
  return parts.join('|');
}

function stageDigest() {
  const base = stageStateString();
  const a = fnv1a(base, 0x811c9dc5);
  const b = fnv1a(base, (0x811c9dc5 ^ 0x9e3779b9) >>> 0);
  return hex8(a) + hex8(b);
}

// Debug & testing API (JSON-safe, full precision).
window.__stage = {
  getState() {
    const p = S.hero;
    const bossEntity = S.enemies.find((e) => e.type === 'brute');
    return {
      status: S.status, seed: S.seed, time: S.time, elapsed: S.elapsed, tick: S.tick,
      zone: S.zoneIndex, camX: S.camX, gateOpen: S.gateOpen,
      enemiesAlive: S.enemiesAlive, enemiesTotal: S.enemiesTotal, kills: S.kills, deaths: S.deaths,
      checkpoint: S.checkpoint,
      finished: S.status === 'won',
      hero: {
        x: p.x, y: p.y, vx: p.vx, vy: p.vy, hp: p.hp, focus: p.focus, ink: S.ink,
        state: p.state, aiMode: p.aiMode, onGround: p.onGround, facing: p.facing,
        shieldHits: p.shieldHits, shield: p.shieldT, combo: S.combo,
      },
      enemies: S.enemies.filter((e) => e.state !== 'dead' && !e.gone).map((e) => ({
        id: e.id, type: e.type, x: e.x, y: e.y, hp: e.hp, state: e.state, enraged: e.enraged,
      })),
      boss: bossEntity && bossEntity.state !== 'dead' && !bossEntity.gone
        ? { hp: bossEntity.hp, phase: bossEntity.enraged ? 2 : 1, enraged: bossEntity.enraged }
        : null,
      powers: {
        bridges: S.bridges.map((b) => ({ x: b.x, y: b.y, w: b.w, life: b.life, maxLife: b.maxLife, crossed: b.crossed, gold: b.gold })),
        walls: S.walls.map((w) => ({ id: w.id, x: w.x, y2: w.y2, h: w.h, hits: w.hits, life: w.life })),
        rocks: S.rocks.map((r) => ({ x: r.x, y: r.y, r: r.r, damage: r.damage })),
        casts: S.casts.map((c) => ({ kind: c.kind, age: c.age, gold: c.gold })),
        shields: p.shieldT > 0 ? [{ hits: p.shieldHits, life: p.shieldT }] : [],
        slashes: S.slashes.map((s) => ({ x1: s.x1, y1: s.y1, x2: s.x2, y2: s.y2, life: s.life })),
        bolts: S.bolts.map((b) => ({ x: b.x, y: b.y, chains: b.chains.length, life: b.life })),
      },
      stars: computeStars(),
      stats: {
        damageTaken: p.damageTaken, maxCombo: S.maxCombo, powerHits: S.powerHits,
        inkSpent: S.inkSpent || 0, time: S.elapsed, rank: computeRank(),
      },
      pending: S.pending ? {
        kind: S.pending.kind,
        label: S.pending.power ? S.pending.power.label : 'غير مفهوم',
        noNeed: Boolean(S.pending.power && S.pending.power.noNeed),
        ink: S.pending.power ? S.pending.power.ink : S.inkSelected,
        cost: S.pending.cost,
        noTarget: Boolean(S.pending.power && S.pending.power.noTarget),
      } : null,
      pickups: S.pickups.length, crates: S.crates.filter((c) => !c.dead).length,
      ink: S.ink, inks: { ...S.inks }, inkSelected: S.inkSelected, command: S.command,
      buffs: { power: S.buffs.power, flow: S.buffs.flow }, bank: S.bank, selfAtCheckpoint: S.selfAtCheckpoint,
      progress: typeof progressSnapshot === 'function' ? progressSnapshot() : null,
      trace: S.trace ? { id: S.trace.id, gesture: S.trace.gesture, reps: S.trace.reps, need: S.trace.need, misses: S.trace.misses } : null,
      pages: S.pages.filter((pg) => !pg.taken).length,
      bridges: S.bridges.length, walls: S.walls.length, slashes: S.slashes.length,
      combo: S.combo, maxCombo: S.maxCombo, powerHits: S.powerHits,
      shield: p.shieldT, rng: S.rng ? S.rng.getState() : 0, fxRng: S.fxRng ? S.fxRng.getState() : 0,
    };
  },
  step(dt, input = null) {
    S.inputOverride = input || null;
    update(Number.isFinite(Number(dt)) ? Number(dt) : 0);
    return this.getState();
  },
  render() {
    render();
  },
  digest() {
    return stageDigest();
  },
  trace(points) {
    if (!Array.isArray(points)) return false;
    const clean = points
      .filter((pt) => pt && Number.isFinite(Number(pt.x)) && Number.isFinite(Number(pt.y)))
      .map((pt) => ({ x: Number(pt.x), y: Number(pt.y) }));
    return traceStroke(clean);
  },
  stroke(points, options = {}) {
    if (!Array.isArray(points) || points.length === 0) return { power: null, accepted: false, reason: 'empty' };
    const clean = [];
    for (const pt of points) {
      if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) continue;
      clean.push({ x: pt.x, y: pt.y });
    }
    if (clean.length < 3) return { power: null, accepted: false, reason: 'too_short' };
    const ink = options.ink || S.inkSelected;
    S.stroke = { points: [] };
    for (const pt of clean) addStrokePoint(pt);
    const stroke = S.stroke;
    S.stroke = null;
    S.strokePreview = null;
    const power = gateUnlearned(classifyStroke(stroke.points, buildStrokeContext(stroke.points), ink));
    updateInkUi();
    if (!power) return { power: null, ink, accepted: false, reason: 'unrecognized' };
    if (power.noTarget) return { power: power.kind, ink: power.ink, cost: 0, accepted: false, reason: 'no_target' };
    if (power.noNeed) return { power: power.kind, ink: power.ink, cost: 0, accepted: false, reason: 'no_need' };
    if (power.unlearned) return { power: power.kind, ink: power.ink, cost: 0, accepted: false, reason: 'unlearned' };
    const affordable = inkAmount(power.ink) >= power.cost;
    let accepted = false;
    if (options.commit !== false) accepted = castPower(power.kind, power) === true;
    return {
      power: power.kind, ink: power.ink, cost: power.cost, accepted,
      reason: accepted || options.commit === false ? null : (affordable ? 'no_target' : 'no_ink'),
    };
  },
  reset(seed) {
    createRngs(seed === undefined ? S.seed : seed);
    S.inputOverride = null;
    resetLevel();
    return S.seed;
  },
  teleport(x, y) {
    const p = S.hero;
    p.x = clamp(x, 20, WORLD.width - 20);
    p.y = y !== undefined ? y : WORLD.floorY;
    p.vx = 0; p.vy = 0; p.onGround = true; p.state = 'idle'; p.stateTime = 0;
    p.scarfA = makeScarfChain(p.x, p.y - 68, 8);
    p.scarfB = makeScarfChain(p.x, p.y - 68, 7);
    S.camX = clamp(p.x - VIEW.width * 0.42, 0, WORLD.width - VIEW.width);
  },
  command(name) {
    if (name === 'advance') name = 'forward';
    if (name === 'dir') return S.command;
    setCommand(name);
    return S.command;
  },
  drawPower(kind, x, y) {
    const p = S.hero;
    if (kind === 'shield') return castPower('shield', { x: p.x - S.camX, y: p.y - 46 });
    const worldX = x === undefined ? p.x + 80 : x;
    const sy = y === undefined ? WORLD.floorY - 20 : y;
    if (kind === 'wall') return castPower('wall', { x: worldX - S.camX, y1: sy - 110, y2: WORLD.floorY, h: 120 });
    if (kind === 'slash') return castPower('slash', { x: worldX - S.camX, y: sy, x1: worldX - S.camX - 75, y1: sy + 55, x2: worldX - S.camX + 75, y2: sy - 55 });
    return castPower(kind, { x: worldX - S.camX, y: sy, w: 150 });
  },
  // Debug helper: fill every ink to the same value.
  setInk(value) {
    const amount = clamp(Number(value) || 0, 0, INK.max);
    for (const id of INK_ORDER) S.inks[id] = amount;
    return S.ink;
  },
  selectInk(id) { return selectInk(id); },
  inks() { return { ...S.inks }; },
  killAll() { for (const e of S.enemies) if (e.state !== 'dead' && !e.gone) killEnemy(e, 1); },
  openGate() { if (!S.gateOpen) openGate(); },
};

createRngs(getSeed(typeof location !== 'undefined' ? location.search : ''));
resetLevel();
readBank();
requestAnimationFrame(frame);
