'use strict';

// Stage globals: DOM handles, seed, state S and the ink pools.
// Split from stage.js (task 10). Plain script: globals are shared.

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
  // Data-driven events and their effects (task 11).
  stageEvents: [],
  eventKeys: [],
  visibility: {},
  secretsFound: [],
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
  buffs: { power: 0 },
  // Task 21: equipped weapon, glider, wind zones and stealth/shadow.
  weapon: null,
  glider: null,
  winds: [],
  windCurrents: [],
  shadowT: 0,
  stealthOn: false,
  heroSpotted: false,
  alert: false,
  swimAir: 0,
  diving: false,
  drownTick: 0,
  direction: null,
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
  // Tool ink (task 12): a pending bow arc, arrows, spring pads and fire zones.
  pendingBow: null,
  arrows: [],
  bows: [],
  springs: [],
  fires: [],
  hookLine: null,
  // Command ink (task 13): the live order and its mark.
  order: null,
  // Data-file enemies (task 14): planted mines and a temporary ink lock.
  mines: [],
  inkLock: null,
  // World elements (task 15) and the level ink economy.
  elements: [],
  inkCap: 100,
  inkRegen: 10.5,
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
    S.inks[S.inkSelected] = clamp(Number(value) || 0, 0, S.inkCap || INK.max);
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
  S.inks[id] = clamp(S.inks[id] + amount, 0, S.inkCap || INK.max);
  return S.inks[id];
}

// An ink fills at 40% of the current rate. Below the cheapest element cost it
// fills at the full current rate, so the player is never stuck near empty.
function inkFillRate(amount) {
  const regen = S.inkRegen || INK.regen;
  return amount < INK.costMin ? regen : regen * INK_FILL.share;
}

function heroHidden() {
  return Boolean(S.hero && ((S.shadowT || 0) > 0 || (S.stealthOn && !S.heroSpotted)));
}

function inkIsUnlocked(id) {
  return Boolean(INKS[id]) && !INKS[id].locked;
}

function selectInk(id) {
  if (!inkIsUnlocked(id) || S.inkSelected === id) return S.inkSelected;
  if (S.inkLock && S.inkLock.ink === id) return S.inkSelected;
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

