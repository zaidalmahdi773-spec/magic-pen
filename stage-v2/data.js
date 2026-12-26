'use strict';

// Stage data and tuning constants for the side level "وادي الحبر".
// Pure data only: no DOM, no canvas.

const VIEW = Object.freeze({ width: 960, height: 540 });
const WORLD = Object.freeze({ width: 5260, floorY: 462, gravity: 2300, maxFall: 980, killY: 680 });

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
});

// Ground segments; the gaps between them are ink pits.
const GROUND = Object.freeze([
  { x1: 0, x2: 980 },
  { x1: 1150, x2: 2020 },
  { x1: 2210, x2: 3080 },
  { x1: 3250, x2: 4080 },
  { x1: 4270, x2: 5260 },
]);

// One-way platforms: x is the left edge, y is the walkable top.
const PLATFORMS = Object.freeze([
  { x: 300, y: 382, w: 110 },
  { x: 440, y: 318, w: 96 },
  { x: 1260, y: 376, w: 104 },
  { x: 1410, y: 312, w: 100 },
  { x: 1590, y: 344, w: 96 },
  { x: 1800, y: 388, w: 112 },
  { x: 2250, y: 380, w: 92 },
  { x: 2400, y: 312, w: 92 },
  { x: 2555, y: 262, w: 100 },
  { x: 2735, y: 324, w: 92 },
  { x: 2895, y: 386, w: 104 },
  { x: 3320, y: 378, w: 100 },
  { x: 3480, y: 314, w: 100 },
  { x: 3695, y: 356, w: 110 },
  { x: 3880, y: 300, w: 100 },
  { x: 4430, y: 356, w: 104 },
  { x: 4740, y: 336, w: 104 },
]);

// Moving one-way platforms over the pits; x is the centre, motion is horizontal.
const MOVERS = Object.freeze([
  { x: 1065, y: 432, w: 88, amp: 46, speed: 1.5, phase: 0 },
  { x: 2115, y: 420, w: 88, amp: 56, speed: 1.3, phase: 1.4 },
  { x: 3165, y: 434, w: 88, amp: 48, speed: 1.65, phase: 2.6 },
  { x: 4175, y: 418, w: 88, amp: 56, speed: 1.4, phase: 0.8 },
]);

const SPIKES = Object.freeze([
  { x1: 1560, x2: 1652 },
  { x1: 2470, x2: 2552 },
  { x1: 3500, x2: 3608 },
]);

const CRATES = Object.freeze([
  { x: 240, drop: 'heart' },
  { x: 1318, drop: 'ink' },
  { x: 1716, drop: 'heart' },
  { x: 2332, drop: 'ink' },
  { x: 2996, drop: 'ink' },
  { x: 3388, drop: 'ink' },
  { x: 4022, drop: 'heart' },
  { x: 4582, drop: 'ink' },
]);

const CHECKPOINTS = Object.freeze([1178, 2228, 3268, 4296]);
const START = Object.freeze({ x: 84, y: 462 });

// Fixed pickups in the world. y is the visual centre.
const PICKUP_SPAWNS = Object.freeze([
  { x: 486, y: 430, type: 'ink' },
  { x: 1856, y: 356, type: 'ink' },
  { x: 2604, y: 230, type: 'ink' },
  { x: 3750, y: 322, type: 'ink' },
  { x: 4308, y: 430, type: 'ink' },
  { x: 4482, y: 326, type: 'heart' },
  { x: 4692, y: 302, type: 'ink' },
]);

// Enemy spawns: x, y (feet/top surface), patrol [min, max], optional hover anchor for flyers.
const ENEMY_SPAWNS = Object.freeze([
  // Zone 1 — بداية الدرب
  { type: 'crawler', x: 640, y: 462, min: 545, max: 800 },
  { type: 'crawler', x: 880, y: 462, min: 815, max: 962 },
  // Zone 2 — الجسور المعلّقة
  { type: 'crawler', x: 1330, y: 462, min: 1195, max: 1510 },
  { type: 'thrower', x: 1460, y: 312, min: 1422, max: 1498 },
  { type: 'crawler', x: 1760, y: 462, min: 1690, max: 1935 },
  { type: 'thrower', x: 1856, y: 388, min: 1814, max: 1900 },
  // Zone 3 — سلّم الحبر
  { type: 'crawler', x: 2312, y: 462, min: 2232, max: 2452 },
  { type: 'flyer', x: 2390, y: 224, min: 2250, max: 2530 },
  { type: 'thrower', x: 2605, y: 262, min: 2568, max: 2646 },
  { type: 'crawler', x: 2865, y: 462, min: 2780, max: 3056 },
  { type: 'flyer', x: 2965, y: 244, min: 2800, max: 3060 },
  // Zone 4 — معبر الأشواك
  { type: 'crawler', x: 3400, y: 462, min: 3275, max: 3480 },
  { type: 'thrower', x: 3530, y: 314, min: 3492, max: 3568 },
  { type: 'crawler', x: 3850, y: 462, min: 3700, max: 4060 },
  { type: 'flyer', x: 3945, y: 232, min: 3720, max: 4070 },
  // Zone 5 — عرين الحارس
  { type: 'crawler', x: 4530, y: 462, min: 4330, max: 4700 },
  { type: 'crawler', x: 4930, y: 462, min: 4830, max: 5060 },
  { type: 'brute', x: 4800, y: 462, min: 4340, max: 5040 },
]);

const ZONES = Object.freeze([
  { x1: 0, x2: 1150, name: 'المنطقة الأولى: بداية الدرب' },
  { x1: 1150, x2: 2210, name: 'المنطقة الثانية: الجسور المعلّقة' },
  { x1: 2210, x2: 3250, name: 'المنطقة الثالثة: سلّم الحبر' },
  { x1: 3250, x2: 4270, name: 'المنطقة الرابعة: معبر الأشواك' },
  { x1: 4270, x2: 5260, name: 'المنطقة الخامسة: عرين الحارس' },
]);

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
  minLength: 60, hudBand: 104,
  minWidth: 70, minHeight: 60, minArea: 700,
  closeGap: 16, closeRatio: 0.22, tightClose: 0.07,
  shieldNear: 120,
  smoothness: 0.9, smoothMin: 90,
  cutSpeed: 520, cutReach: 30, cutStraight: 0.78,
  slopeMax: 50, wallSlope: 72,
  settle: 0.2, slow: 0.25, dim: 0.16,
  goldBoost: 1.5,
  rockMinArea: 900, rockMaxArea: 9000,
  rockDamageMin: 15, rockDamageMax: 45,
  rockGravity: 1900, rockRadiusMin: 16, rockRadiusMax: 70,
  lineWidth: 9,
});

// Zone sky washes and mountain palettes for smooth visual transitions.
const ZONE_PALETTES = Object.freeze([
  { wash: '#e4effb', far: '#dfe8f4', near: '#c7d5e8', sun: '#f7dec8', sunRing: '#ecc3a0' },
  { wash: '#efe7fb', far: '#e5dcf5', near: '#cfc1e8', sun: '#f4d9e8', sunRing: '#e2b6cf' },
  { wash: '#e1f4ee', far: '#d6ebe4', near: '#b6d8cd', sun: '#f2e4c4', sunRing: '#dfd0a1' },
  { wash: '#faf0e0', far: '#efe0cb', near: '#dfc6a8', sun: '#fbd5ad', sunRing: '#eab381' },
  { wash: '#fae3e6', far: '#f0cfd5', near: '#ddaeb7', sun: '#f7b9b9', sunRing: '#e28888' },
]);

// Feel layer: visual-only pacing. hitStop slows the simulation briefly, so the
// golden fingerprints move only when these numbers change on purpose.
const FEEL = Object.freeze({
  drawSlow: 0.35,
  hitStop: { crate: 0.02, light: 0.032, heavy: 0.068, kill: 0.05, bossKill: 0.14, slam: 0.045 },
  shake: { light: 3.5, heavy: 6, kill: 5, bossKill: 13 },
  splatter: { light: 6, heavy: 12, kill: 18 },
});

const GATE = Object.freeze({ x: 5090, w: 26, top: 296 });
const GOAL_X = 5160;
const CRATE_SIZE = 40;
