'use strict';

// Level 2 — «المكتبة الغارقة»: connected ground with water pools, a heavy
// door, hanging weights and a final test. Enemy and prop numbers come from task 04.

var LEVELS = typeof LEVELS !== 'undefined' ? LEVELS : [];

LEVELS.push(Object.freeze({
  id: 2,
  title: 'المكتبة الغارقة',
  world: Object.freeze({ width: 4200, floorY: 462, gravity: 2300, maxFall: 980, killY: 680 }),
  ground: Object.freeze([
    { x1: 0, x2: 4200 },
  ]),
  platforms: Object.freeze([]),
  movers: Object.freeze([]),
  spikes: Object.freeze([]),
  crates: Object.freeze([
    { x: 300, drop: 'ink' },
  ]),
  checkpoints: Object.freeze([1050, 2050, 3150]),
  start: Object.freeze({ x: 84, y: 462 }),
  pickupSpawns: Object.freeze([
    { x: 320, y: 430, type: 'black' },
    { x: 2320, y: 430, type: 'black' },
  ]),
  // Sketchbook pages (task 09).
  pages: Object.freeze([
    { id: 'wall', gesture: 'wall', x: 1250, y: 430 },
    { id: 'heal', gesture: 'heal', x: 2250, y: 430 },
    { id: 'power', gesture: 'power', x: 3050, y: 430 },
    { id: 'hook', gesture: 'hook', x: 1450, y: 430 },
    { id: 'fire', gesture: 'fire', x: 3300, y: 430 },
    { id: 'order', gesture: 'order', x: 2700, y: 430 },
  ]),
  enemySpawns: Object.freeze([
    // Zone 1 — قاعة الماء
    { type: 'crawler', x: 520, y: 462, min: 445, max: 700 },
    { type: 'crawler', x: 650, y: 462, min: 445, max: 700 },
    // Zone 2 — الباب الثقيل
    { type: 'crawler', x: 1350, y: 462, min: 1200, max: 1500 },
    { type: 'thrower', x: 1700, y: 462, min: 1680, max: 1740 },
    // Zone 3 — الأثقال
    { type: 'shieldBearer', x: 2450, y: 462, min: 2420, max: 2500 },
    { type: 'shieldBearer', x: 2900, y: 462, min: 2820, max: 2980 },
    // Zone 4 — الامتحان. `tag` groups them for a kill event.
    { type: 'crawler', x: 3380, y: 462, min: 3300, max: 3600, tag: 'exam' },
    { type: 'crawler', x: 3660, y: 462, min: 3550, max: 3730, tag: 'exam' },
    { type: 'shieldBearer', x: 3600, y: 462, min: 3540, max: 3660, tag: 'exam' },
    { type: 'flyer', x: 3500, y: 232, min: 3350, max: 3700, tag: 'exam' },
  ]),
  zones: Object.freeze([
    { x1: 0, x2: 1000, name: 'المنطقة الأولى: قاعة الماء', hint: 'الماء يوصل الصعقة إلى كل من فيه' },
    { x1: 1000, x2: 2000, name: 'المنطقة الثانية: الباب الثقيل', hint: 'ما لا تفتحه يدك يفتحه ثقل' },
    { x1: 2000, x2: 3150, name: 'المنطقة الثالثة: الأثقال', hint: 'من فوق يأتي ما لا يخترق الدرع' },
    { x1: 3150, x2: 4200, name: 'المنطقة الرابعة: الامتحان', hint: 'كل ما تعلمته يحتاجه هذا الطريق' },
  ]),
  zonePalettes: Object.freeze([
    { wash: '#e0f2fe', far: '#d6e8f7', near: '#b8d4ea', sun: '#f6e3cd', sunRing: '#e7c5a3' },
    { wash: '#efe7fb', far: '#e5dcf5', near: '#cfc1e8', sun: '#f4d9e8', sunRing: '#e2b6cf' },
    { wash: '#faf0e0', far: '#efe0cb', near: '#dfc6a8', sun: '#fbd5ad', sunRing: '#eab381' },
    { wash: '#fae3e6', far: '#f0cfd5', near: '#ddaeb7', sun: '#f7b9b9', sunRing: '#e28888' },
  ]),
  gate: Object.freeze({ x: 4060, w: 26, top: 296 }),
  goalX: 4120,
  water: Object.freeze([
    { x1: 420, x2: 720 },
    { x1: 3250, x2: 3750 },
  ]),
  plates: Object.freeze([
    { x: 1580, w: 90, door: 'door-2' },
    { x: 3850, w: 90, door: 'door-4' },
  ]),
  doors: Object.freeze([
    { id: 'door-2', x: 1800, top: 296, drawable: true },
    { id: 'door-4', x: 3980, top: 296, drawable: true },
  ]),
  ropes: Object.freeze([
    { x: 2450, ropeTop: 120, y: 230, r: 30, damage: 60 },
    { x: 3600, ropeTop: 120, y: 230, r: 30, damage: 60 },
  ]),
  // ---------- world elements (task 15) ----------
  elements: Object.freeze([
    { id: 'lamp-a', type: 'lamp', x: 1150, y: 462, on: true },
    { id: 'gen-a', type: 'generator', x: 1350, y: 462, do: [{ type: 'message', text: 'المولد يضخ الضوء في المصباح' }] },
    { id: 'lever-a', type: 'lever', x: 1250, y: 462, do: [{ type: 'message', text: 'الرافعة تفتح طريقًا خفيًا' }] },
    { id: 'hang-a', type: 'hang', x: 1980, y: 170, damage: 45 },
    { id: 'pitch-a', type: 'flammable', x: 2140, y: 462 },
    { id: 'gear-a', type: 'gear', x: 2650, y: 462 },
    { id: 'target-a', type: 'target', x: 2050, y: 300, target: 'door-2' },
    { id: 'bridge-a', type: 'bridge', x: 3050, y: 430, w: 180 },
    { id: 'dark-a', type: 'dark', x: 900, y: 462, w: 200 },
  ]),
  // The ink economy of this level (task 15): capacity and regen from the file.
  ink: Object.freeze({ max: 120, regen: 12 }),
  // ---------- data-driven parts (task 11) ----------
  next: null,
  texts: Object.freeze({
    intro: 'الماء يحمل الصعقة، والباب الثقيل لا تفتحه يد.',
    win: 'أغلق الكتاب على آخر صفحة.',
    dead: 'الماء أسرع من القفز؛ ارسم جدارًا أو اقطع الحبل.',
  }),
  secrets: Object.freeze([
    { id: 'sunken-shelf', name: 'الرف الغارق', x1: 3080, x2: 3150 },
  ]),
  // Named spawn lists for the `spawn` event action. Nothing calls this one by
  // default; it documents the shape and backs the format tests.
  enemyGroups: Object.freeze({
    ambush: Object.freeze([
      { type: 'crawler', x: 1000, y: 462, min: 960, max: 1080 },
    ]),
    // Data-file enemies (task 14) example; no event spawns this group yet.
    kinds: Object.freeze([
      { type: 'sapper', x: 1400, y: 462 },
      { type: 'wraith', x: 1500, y: 462 },
    ]),
  }),
  events: Object.freeze([
    { id: 'water-warning', on: { type: 'enter', x1: 400, x2: 430 }, do: [{ type: 'message', text: 'الماء يضرر من يقف فيه، والصعقة تعبره إلى أعدائه' }] },
    { id: 'exam-clear', on: { type: 'kill', group: 'exam' }, do: [{ type: 'message', text: 'نجحت الامتحان: البوابة قريبة' }] },
  ]),
}));
