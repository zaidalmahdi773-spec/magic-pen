'use strict';

// Stage data and tuning constants for the side level "وادي الحبر".
// Pure data only: no DOM, no canvas.

const VIEW = Object.freeze({ width: 960, height: 540 });

// Player tuning.
const HERO = Object.freeze({
  maxHp: 92,
  maxFocus: 100,
  speed: 275,
  accel: 2800,
  airAccel: 1700,
  friction: 3600,
  jumpVel: 770,
  doubleJumpVel: 730,
  coyote: 0.1,
  jumpBuffer: 0.13,
  halfW: 11,
  bodyTop: 82,
  dashSpeed: 680,
  dashTime: 0.17,
  dashCooldown: 0.42,
  dashIFrames: 0.26,
  specialCost: 50,
  specialCooldown: 1.5,
  specialTime: 0.56,
  specialRadius: 90,
  specialDamage: 26,
  invuln: 0.68,
  hurtTime: 0.26,
  comboWindow: 0.34,
  pickupRadius: 34,
});

// Attack list: 3 ground combo hits + one air dive. Times are seconds.
const ATTACKS = Object.freeze([
  { name: 'شقّ أفقي', dur: 0.30, windup: 0.26, strike: 0.58, damage: 8, lunge: 155, knockback: 250, launch: 0, box: { x: 54, y: -42, rx: 54, ry: 40 } },
  { name: 'ضربة صاعدة', dur: 0.33, windup: 0.26, strike: 0.60, damage: 9, lunge: 105, knockback: 220, launch: 240, box: { x: 46, y: -54, rx: 46, ry: 54 } },
  { name: 'دورة الحبر', dur: 0.46, windup: 0.16, strike: 0.82, damage: 14, lunge: 70, knockback: 380, launch: 290, spin: true, radius: 88 },
  { name: 'هبوط حادّ', dur: 0.36, windup: 0.26, strike: 0.62, damage: 10, lunge: 30, knockback: 210, launch: 130, air: true, box: { x: 34, y: -30, rx: 52, ry: 42 } },
]);

// Enemy archetypes.
const ENEMY_TYPES = Object.freeze({
  crawler: {
    name: 'زاحف', hp: 42, patrolSpeed: 58, chaseSpeed: 168, aggroRange: 460, dropAggro: 620,
    attackRange: 58, lunge: 205, damage: 15, windup: 0.3, attackTime: 0.18, recover: 0.3,
    cooldown: 0.4, height: 76, focusGain: 6, poise: 0, color: '#dc2626',
  },
  thrower: {
    name: 'رامي', hp: 34, patrolSpeed: 0, aggroRange: 640, keepAway: 150, fleeSpeed: 72,
    attackRange: 560, damage: 13, windup: 0.42, recover: 0.3,     cooldown: 1.35,
    projectileSpeed: 330, height: 90, focusGain: 6, poise: 0, color: '#7c3aed',
  },
  flyer: {
    name: 'طائر', hp: 28, aggroRange: 540, damage: 14, windup: 0.3, swoopSpeed: 350,
    attackTime: 0.62, recover: 0.75, cooldown: 1.25, height: 64, focusGain: 7, poise: 0, color: '#0d9488',
  },
  brute: {
    name: 'الحارس', hp: 210, patrolSpeed: 0, chaseSpeed: 92, aggroRange: 600, attackRange: 104,
    damage: 25, waveDamage: 19, windup: 0.62, recover: 0.8, cooldown: 0.55, waveSpeed: 400,
    height: 136, focusGain: 4, poise: 1, color: '#991b1b',
  },
  shieldBearer: {
    name: 'حامل الدرع', hp: 60, patrolSpeed: 35, chaseSpeed: 70, aggroRange: 520, dropAggro: 700,
    attackRange: 76, damage: 16, windup: 0.5, attackTime: 0.22, recover: 0.45,
    cooldown: 0.7, height: 90, focusGain: 8, poise: 1, shieldHits: 2, color: '#b45309',
  },
});

// ---------- active level ----------
// Levels live in stage-v2/levels/levelN.js and register themselves in LEVELS.
// ?level=N picks one; the default stays level 1 with the same public names.
function pickLevel(search) {
  const match = /[?&]level=(\d+)/.exec(String(search || ''));
  const wanted = match ? Number(match[1]) : 1;
  for (const lv of LEVELS) if (lv.id === wanted) return lv;
  return LEVELS[0];
}

const LEVEL = pickLevel(typeof location !== 'undefined' ? location.search : '');
const LEVEL_ID = LEVEL.id;
const LEVEL_NAME = LEVEL.title;
const WORLD = LEVEL.world;
const GROUND = LEVEL.ground;
const PLATFORMS = LEVEL.platforms;
const MOVERS = LEVEL.movers;
const SPIKES = LEVEL.spikes;
const CRATES = LEVEL.crates;
const CHECKPOINTS = LEVEL.checkpoints;
const START = LEVEL.start;
const PICKUP_SPAWNS = LEVEL.pickupSpawns;
const ENEMY_SPAWNS = LEVEL.enemySpawns;
const ZONES = LEVEL.zones;
const ZONE_PALETTES = LEVEL.zonePalettes;
const GATE = LEVEL.gate;
const GOAL_X = LEVEL.goalX;
const WATER = LEVEL.water || [];
const WINDS = LEVEL.winds || [];
const PLATES = LEVEL.plates || [];
const DOORS = LEVEL.doors || [];
const ROPES = LEVEL.ropes || [];
// Sketchbook pages: { id, gesture, x, y } in the level file (task 09).
const PAGES = LEVEL.pages || [];
// Data-driven parts of the level (task 11). See docs/LEVEL_FORMAT.md.
const EVENTS = LEVEL.events || [];
const ENEMY_GROUPS = LEVEL.enemyGroups || {};
const SECRETS = LEVEL.secrets || [];
const LEVEL_TEXTS = LEVEL.texts || {};
// World elements (task 15) and the level ink economy.
const ELEMENTS = LEVEL.elements || [];
const LEVEL_INK = LEVEL.ink || {};
const INK_GRANTS = LEVEL.inkGrants || [];
const LEVEL_IDS = LEVELS.map((lv) => lv.id);

// Four inks (task 07): magic, env, tool and command. Each ink has its own
// counter and a capacity of 100. tool and command are locked for now.
const INKS = Object.freeze({
  magic: { id: 'magic', label: 'سحر', name: 'حبر السحر', color: '#7c3aed', glow: '#c4b5fd', border: '#0f172a', key: '1', locked: false },
  // Silver-white and shiny, with a dark border so it stays readable on paper.
  env: { id: 'env', label: 'بيئة', name: 'حبر البيئة', color: '#e2e8f0', glow: '#ffffff', border: '#0f172a', key: '2', locked: false },
  // Tool ink unlocked in task 12.
  tool: { id: 'tool', label: 'أدوات', name: 'حبر الأدوات', color: '#b45309', glow: '#fcd34d', border: '#0f172a', key: '3', locked: false },
  // Command ink (task 13): red, a line from the hero to a target.
  command: { id: 'command', label: 'أمر', name: 'حبر الأمر', color: '#b91c1c', glow: '#fca5a5', border: '#0f172a', key: '4', locked: false },
  // Black ink: capacity 100, starts at 40 and never refills with time.
  self: { id: 'self', label: 'أسود', name: 'الحبر الأسود', color: '#0f172a', glow: '#94a3b8', border: '#000000', key: '5', locked: false, refill: false, start: 40 },
});
const INK_ORDER = Object.freeze(['magic', 'env', 'tool', 'command', 'self']);

// Black ink gains (task 08). It comes only from kills and black droplets.
const SELF_INK = Object.freeze({ killGain: 8, dropGain: 25 });

// Black ink effects (task 08). The costs are fixed, not measured from the
// drawing. A black drawing must start on the hero or surround him.
const SELF = Object.freeze({
  healCost: 40, healShare: 0.25,
  powerCost: 30, powerMul: 1.3, powerTime: 30,
  reach: 56,
  bankKey: 'magicpen.stageV2.bank',
});

// What each drawn element spends.
const INK_BY_KIND = Object.freeze({
  shield: 'magic', rock: 'magic', slash: 'magic', strike: 'magic', fire: 'magic',
  bridge: 'env', wall: 'env', surface: 'env', door: 'env',
  heal: 'self', power: 'self', heart: 'self', plus: 'self',
  bow: 'tool', bowStorm: 'tool', bowBurn: 'tool', bowCoil: 'tool', hook: 'tool', spring: 'tool',
  sword: 'tool', glider: 'tool',
  wind: 'magic', shadow: 'magic',
  order: 'command', attack: 'command', direction: 'command', stealth: 'command',
});

// Full dictionary tuning (task 21).
const DICT = Object.freeze({
  pointCount: 32, epsilon: 0.5, maxDistance: 0.24, minMargin: 0.08,
  swordBase: 1.25, swordLife: 14, swordChargeTime: 8,
  gliderLife: 12, gliderFall: 0.42,
  windRadius: 140, windLife: 1.6, windPush: 460, windLift: 520,
  shadowTime: 3.2, stealthSpeed: 0.8,
  directionReach: 80,
});

// Signature mechanics tuning (task 22).
const SIG = Object.freeze({
  visionRange: 330, visionNear: 46, visionHalf: 0.72, visionHeight: 0.75, alertTime: 1.5,
  breathMax: 7, breathDrain: 1, breathRefill: 2.2, drownDamage: 12, drownTick: 1.0,
  swimSpeed: 190, swimUp: 300, diveSpeed: 420, sinkSpeed: 110, waterGravity: 0.22, waterDrag: 0.12,
  swordWaterMul: 2, liftShare: 0.85,
});

// Demo campaign tuning (task 01). Starting hypotheses only, not fixed rules;
// task 08 adjusts these values from playtest findings.
const DEMO_TUNING = Object.freeze({
  underwaterShieldDuration: 10,
  underwaterShieldDrain: 0,
  waterElectricMultiplier: 2.0,
  silverMaxActive: 3,
  doorProximityPx: 180,
  fig8Tolerance: 0.22,
  plusMultiplier: 1.3,
  plusDuration: 30,
  blackInkKillGain: 8,
  blackInkVialGain: 25,
  bossMagicLockSec: 6,
});

// Reaction rules (task 21). Tags and materials are plain names; the table maps
// a cause to a tag or an effect. Every value lives here, not in the rules code.
const REACTIONS = Object.freeze({
  tags: Object.freeze(['burning', 'electrified', 'wet', 'hidden']),
  materials: Object.freeze(['flammable', 'conductive', 'breakable']),
  rules: Object.freeze([
    Object.freeze({ when: { weapon: 'sword', spell: 'strike' }, then: 'electrified' }),
    Object.freeze({ when: { weapon: 'sword', spell: 'fire' }, then: 'burning' }),
    Object.freeze({ when: { weapon: 'bow', spell: 'fire' }, then: 'burning' }),
    Object.freeze({ when: { weapon: 'bow', spell: 'strike' }, then: 'electrified' }),
    Object.freeze({ when: { material: 'flammable', tag: 'burning' }, then: 'spread' }),
    Object.freeze({ when: { material: 'conductive', tag: 'electrified' }, then: 'shock' }),
    Object.freeze({ when: { material: 'breakable', tag: 'electrified' }, then: 'break' }),
    Object.freeze({ when: { tag: 'electrified', on: 'wet' }, then: 'shock' }),
    Object.freeze({ when: { tag: 'burning', on: 'wet' }, then: 'extinguish' }),
    Object.freeze({ when: { spell: 'wind', tag: 'burning' }, then: 'spread' }),
  ]),
});

// Every drawing and HUD colour comes from the ink table above (task 20).
function inkFor(kindOrId) {
  const id = INKS[kindOrId] ? kindOrId : (INK_BY_KIND[kindOrId] || 'magic');
  return INKS[id] || INKS.magic;
}

function inkRgba(kindOrId, alpha) {
  const ink = inkFor(kindOrId);
  if (typeof hexToRgba === 'function') return hexToRgba(ink.color, alpha);
  return ink.color;
}

function inkGlowRgba(kindOrId, alpha) {
  const ink = inkFor(kindOrId);
  if (typeof hexToRgba === 'function') return hexToRgba(ink.glow, alpha);
  return ink.glow;
}

// Command ink (task 13). A line from the hero marks a target: an enemy first,
// then an element, then a point the hero walks to. The three buttons stay.
const COMMAND = Object.freeze({
  minLength: 70, straight: 0.75, startReach: 74, reach: 46, arrive: 26,
  life: 6, markRadius: 16,
});

// Tool ink drawings (task 12). All numbers live here.
const TOOL = Object.freeze({
  // bow: an arc, then a string whose ends reach the arc ends.
  bowMinLength: 90, bowMinChord: 60, bowBulge: 0.12, bowTurnMin: 50, bowTurnMax: 320,
  stringReach: 26, stringStraight: 0.82,
  bowShots: 3, bowInterval: 0.4, bowLife: 2.4,
  arrowSpeed: 640, arrowDamage: 18, arrowLife: 1.6, arrowPierce: 1, arrowRadius: 26,
  // hook: a line that turns 120 degrees in its last quarter.
  hookMinLength: 100, hookTurnMin: 90, hookTurnMax: 320, hookLastShare: 0.34, hookBulge: 0.24,
  hookPullSpeed: 900, hookDamage: 14, hookRadius: 34, hookLine: 0.35,
  // spring: two corners or more. It launches the hero.
  springMinCorners: 2, springRadius: 30, springLaunch: 980, springLife: 14,
  // fire: 540 degrees of turn or more. It burns where it lands.
  fireTurn: 540, fireRadius: 56, fireLife: 4.5, fireDps: 14, fireTick: 0.4,
});

// Combinations from a {base, modifier, result} table (task 12). The base is a
// pending bow; a second stroke in the same ink with that kind completes it.
const COMBOS = Object.freeze([
  { base: 'bow', modifier: 'strike', result: 'bowStorm', label: 'قوس الصاعقة', chain: 1, chainDamage: 12 },
  { base: 'bow', modifier: 'fire', result: 'bowBurn', label: 'قوس ناري', burn: true },
  { base: 'bow', modifier: 'spring', result: 'bowCoil', label: 'قوس لولبي', damageMul: 1.5, pierce: 3 },
]);

// Fill tuning: an ink fills at 40% of the current rate, but while it is below
// the cheapest element cost it fills at the full current rate.
const INK_FILL = Object.freeze({ share: 0.4 });

// Ink tuning. Cost is measured from the drawing: line length or shape area,
// kept between costMin and costMax (task 15).
const INK = Object.freeze({
  max: 100, regen: 10.5,
  costMin: 10, costMax: 40,
  lengthRate: 0.066, areaRate: 0.0035,
  bridgeLife: 11, wallLife: 10, wallHits: 3, shieldLife: 8, shieldHits: 2,
  slashDamage: 22, strikeDamage: 24, chainDamage: 16,
  killBonus: 7, bridgeCrossBonus: 6, reflectBonus: 8, parryBonus: 4,
  pickupInk: 22,
});

// Drawing model (task 15): shape classification, settle timing, gold ink and
// the rock. All numbers for the drawing live here.
const DRAW = Object.freeze({
  minLength: 60, hudBand: 146,
  minWidth: 70, minHeight: 60, minArea: 700,
  closeGap: 16, closeRatio: 0.22, tightClose: 0.07,
  smoothness: 0.9, smoothMin: 90,
  cutReach: 30, cutStraight: 0.78,
  settle: 0.2, dim: 0.16,
  goldBoost: 1.5,
  rockMinArea: 900, rockMaxArea: 9000,
  rockDamageMin: 15, rockDamageMax: 45,
  rockGravity: 1900, rockRadiusMin: 16, rockRadiusMax: 70,
  lineWidth: 9,
});


// Pending confirmation: a tap (under 12px and 300ms) casts the drawing, the
// X box or Esc cancels it, and a new drawing replaces it.
const PENDING_UI = Object.freeze({
  x: VIEW.width - 48, y: 16, w: 34, h: 34,
  move: 12, time: 300,
});

// Slow breath (task 07). While a drawing is live or held, real time starts at
// 0.15x, holds for 1.5 seconds, then climbs back to 1x at 4 seconds. Those four
// seconds are the breath: it refills only while nothing is drawn or held, and
// a full refill takes 6 seconds.
const SLOW = Object.freeze({
  min: 0.15, hold: 1.5, ramp: 2.5, breath: 4, refill: 6,
});

// Feel layer: visual-only pacing. hitStop slows the simulation briefly, so the
// golden fingerprints move only when these numbers change on purpose.
const FEEL = Object.freeze({
  drawSlow: 0.35,
  hitStop: { crate: 0.02, light: 0.032, heavy: 0.068, kill: 0.05, bossKill: 0.14, slam: 0.045 },
  shake: { light: 3.5, heavy: 6, kill: 5, bossKill: 13 },
  splatter: { light: 6, heavy: 12, kill: 18 },
});

const CRATE_SIZE = 40;

// ---------- engine loop (task 10) ----------
// The world always advances in steps of exactly 1/60 s, whatever the frame
// rate is. Rendering still happens once per frame.
const SIM_STEP = 1 / 60;
const SIM_MAX_STEPS = 5;

// ---------- camera and ambience ----------
const CAMERA = Object.freeze({
  lead: 75, anchor: 0.42, follow: 6.2,
  zoneBlend: 0.9,
});

const AMBIENT = Object.freeze({
  shakeDecay: 28, shakeMax: 16, shakeFreqX: 173, shakeFreqY: 211, shakeY: 0.6,
  hurtFlash: 1.7, impactFlash: 2.4,
  toastTime: 1.85, bannerTime: 2.6,
});

// ---------- automatic hero brain (task 10) ----------
// Ranges, ranges of danger, priority weights and jump holds for heroBrain().
const AI = Object.freeze({
  dodgeX: 135, dodgeY: 54,
  meleeX: 92, meleeY: 110,
  waveX: 150,
  projX: 145, projY: 56, projDash: 95, projJump: 115, projHold: 0.28,
  crowdX: 135, crowdY: 105, backKeep: 140,
  prioFlyer: -90, prioThrower: -40, prioHurt: -35,
  nearX: 340, nearY: 125, nearScoreY: 0.7,
  huntScoreY: 1.15, huntBehindX: 120, huntBehind: 180, huntMax: 880, gateLook: 240,
  lookX: 1.4, lookY: 1.2, lookIdleX: 0.6,
  spinBrute: 120, spinCrowd: 2,
  pickupClear: 150, pickupHp: 0.85, pickupNeed: 0.85, pickupReach: 220, pickupDy: 160,
  windupX: 118, windupY: 90, attackX: 98, attackY: 88, attackKeep: 68,
  aboveY: -42, aboveX: 160, climbX: 420,
  airAttackX: 110, airAttackY: 75,
  gapDashMin: 130, gapDashMax: 290, gapDashY: 55,
  riseMin: 26, riseMax: 195, stepGap: 240,
  stepGapW: 1.1, stepTargetW: 0.45, stepHeightW: 0.6,
  stepAlign: 22, underRange: 78, stepJump: 155,
  fallJumpVy: 10, fallJumpClear: 8, fallJumpX: 130, fallJumpHold: 0.3,
  waitHint: 2.6,
  dropY: 52, dropFloor: 60,
  edgeLook: 18, spikeAhead: 30, spikeBehind: 10, spikeLow: 26,
  crateY: 12, crateLook: 36, crateHit: 18,
  rescueVy: 20, rescueFloor: 205, rescueRight: 26, rescueLeft: 20,
  stuckVx: 12, stuckTime: 0.48,
  jumpHold: 0.34, climbHold: 0.36, stuckHold: 0.34,
});
