'use strict';

// Level 1 data — «وادي الحبر». The numbers are the same as the original stage.
// Add new levels as stage-v2/levels/levelN.js files that push to LEVELS.
var LEVELS = typeof LEVELS !== 'undefined' ? LEVELS : [];

LEVELS.push(Object.freeze({
  id: 1,
  title: 'وادي الحبر',
  world: Object.freeze({ width: 5260, floorY: 462, gravity: 2300, maxFall: 980, killY: 680 }),
  // Ground segments; the gaps between them are ink pits.
  ground: Object.freeze([
    { x1: 0, x2: 980 },
    { x1: 1150, x2: 2020 },
    { x1: 2210, x2: 3080 },
    { x1: 3250, x2: 4080 },
    { x1: 4270, x2: 5260 },
  ]),
  // One-way platforms: x is the left edge, y is the walkable top.
  platforms: Object.freeze([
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
  ]),
  // Moving one-way platforms over the pits; x is the centre, motion is horizontal.
  movers: Object.freeze([
    { x: 1065, y: 432, w: 88, amp: 46, speed: 1.5, phase: 0 },
    { x: 2115, y: 420, w: 88, amp: 56, speed: 1.3, phase: 1.4 },
    { x: 3165, y: 434, w: 88, amp: 48, speed: 1.65, phase: 2.6 },
    { x: 4175, y: 418, w: 88, amp: 56, speed: 1.4, phase: 0.8 },
  ]),
  spikes: Object.freeze([
    { x1: 1560, x2: 1652 },
    { x1: 2470, x2: 2552 },
    { x1: 3500, x2: 3608 },
  ]),
  crates: Object.freeze([
    { x: 240, drop: 'heart' },
    { x: 1318, drop: 'ink' },
    { x: 1716, drop: 'heart' },
    { x: 2332, drop: 'ink' },
    { x: 2996, drop: 'ink' },
    { x: 3388, drop: 'ink' },
    { x: 4022, drop: 'heart' },
    { x: 4582, drop: 'ink' },
  ]),
  checkpoints: Object.freeze([1178, 2228, 3268, 4296]),
  start: Object.freeze({ x: 84, y: 462 }),
  // Fixed pickups in the world. y is the visual centre.
  pickupSpawns: Object.freeze([
    { x: 486, y: 430, type: 'ink' },
    { x: 1160, y: 430, type: 'black' },
    { x: 1856, y: 356, type: 'ink' },
    { x: 2604, y: 230, type: 'ink' },
    { x: 3300, y: 430, type: 'black' },
    { x: 3750, y: 322, type: 'ink' },
    { x: 4308, y: 430, type: 'ink' },
    { x: 4482, y: 326, type: 'heart' },
    { x: 4692, y: 302, type: 'ink' },
  ]),
  // Sketchbook pages (task 09): the drawing they teach and its pickup spot.
  pages: Object.freeze([
    { id: 'rock', gesture: 'rock', x: 1240, y: 430 },
    { id: 'shield', gesture: 'shield', x: 2740, y: 430 },
    { id: 'strike', gesture: 'strike', x: 3690, y: 430 },
    { id: 'spring', gesture: 'spring', x: 1980, y: 430 },
    { id: 'bow', gesture: 'bow', x: 4380, y: 430 },
    { id: 'order', gesture: 'order', x: 2900, y: 430 },
  ]),
  // Enemy spawns: x, y (feet/top surface), patrol [min, max], optional hover anchor for flyers.
  enemySpawns: Object.freeze([
    // Zone 1 — بداية الدرب. `tag` groups enemies for a kill event.
    { type: 'crawler', x: 640, y: 462, min: 545, max: 800, tag: 'guards' },
    { type: 'crawler', x: 880, y: 462, min: 815, max: 962, tag: 'guards' },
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
  ]),
  zones: Object.freeze([
    { x1: 0, x2: 1150, name: 'المنطقة الأولى: بداية الدرب' },
    { x1: 1150, x2: 2210, name: 'المنطقة الثانية: الجسور المعلّقة' },
    { x1: 2210, x2: 3250, name: 'المنطقة الثالثة: سلّم الحبر' },
    { x1: 3250, x2: 4270, name: 'المنطقة الرابعة: معبر الأشواك' },
    { x1: 4270, x2: 5260, name: 'المنطقة الخامسة: عرين الحارس' },
  ]),
  // Zone sky washes and mountain palettes for smooth visual transitions.
  zonePalettes: Object.freeze([
    { wash: '#e4effb', far: '#dfe8f4', near: '#c7d5e8', sun: '#f7dec8', sunRing: '#ecc3a0' },
    { wash: '#efe7fb', far: '#e5dcf5', near: '#cfc1e8', sun: '#f4d9e8', sunRing: '#e2b6cf' },
    { wash: '#e1f4ee', far: '#d6ebe4', near: '#b6d8cd', sun: '#f2e4c4', sunRing: '#dfd0a1' },
    { wash: '#faf0e0', far: '#efe0cb', near: '#dfc6a8', sun: '#fbd5ad', sunRing: '#eab381' },
    { wash: '#fae3e6', far: '#f0cfd5', near: '#ddaeb7', sun: '#f7b9b9', sunRing: '#e28888' },
  ]),
  gate: Object.freeze({ x: 5090, w: 26, top: 296 }),
  goalX: 5160,
  // Interactive props (mechanics.js). Empty in level 1.
  water: Object.freeze([]),
  plates: Object.freeze([]),
  doors: Object.freeze([]),
  ropes: Object.freeze([]),
  // ---------- data-driven parts (task 11) ----------
  next: 2,
  texts: Object.freeze({
    intro: 'الطريق مقطوع بحُفَر حبر. ارسم سطحًا أفقيًا أو اقفز عند الحافة.',
    win: 'انتهى الوادي، والطريق التالي أغرق.',
    dead: 'الحُفَر لا ترحم: ارسم سطحًا قبل أن تقفز.',
  }),
  secrets: Object.freeze([
    { id: 'valley-roof', name: 'سقف الوادي', x1: 2520, x2: 2620 },
  ]),
  enemyGroups: Object.freeze({}),
  events: Object.freeze([
    { id: 'first-pit', on: { type: 'enter', x1: 880, x2: 1010 }, do: [{ type: 'message', text: 'حفرة حبر: سطح أفقي يعبر بك، والقفز يكفي عند الحافة' }] },
    { id: 'guards-down', on: { type: 'kill', group: 'guards' }, do: [{ type: 'message', text: 'سقط الحراس الأولون' }] },
  ]),
}));
