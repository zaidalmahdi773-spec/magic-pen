'use strict';

// Acceptance level for the authoring handoff (task 19).
// Data only: it uses a drawing page, an enemy, a puzzle (rock on a plate opens
// a door), an event, and world elements. It stays as a worked example for the
// content agent. It is NOT loaded by index.html: open it with a level 99 entry
// or add it in a test that appends this file after level2.js.
//   node tools/validate-level.js stage-v2/levels/example.js
//   tools/play-example.js  (see docs/authoring/06-verify.md)

LEVELS.push(Object.freeze({
  id: 99,
  title: 'الغرفة الصغيرة (مثال)',
  world: Object.freeze({ width: 1700, floorY: 462, gravity: 2300, maxFall: 980, killY: 680 }),
  ground: Object.freeze([
    { x1: 0, x2: 1700 },
  ]),
  platforms: Object.freeze([
    { x: 380, y: 360, w: 120 },
  ]),
  movers: Object.freeze([]),
  spikes: Object.freeze([]),
  crates: Object.freeze([]),
  checkpoints: Object.freeze([120, 900]),
  start: Object.freeze({ x: 84, y: 462 }),
  pickupSpawns: Object.freeze([
    { x: 700, y: 430, type: 'ink' },
  ]),
  // The page teaches the rock; the rock is the key of the puzzle.
  pages: Object.freeze([
    { id: 'rock-page', gesture: 'rock', x: 300, y: 430 },
  ]),
  // `tag` groups both enemies for the kill event.
  enemySpawns: Object.freeze([
    { type: 'crawler', x: 620, y: 462, min: 560, max: 760, tag: 'guards' },
    { type: 'sapper', x: 840, y: 462, min: 800, max: 900, tag: 'guards' },
  ]),
  zones: Object.freeze([
    { x1: 0, x2: 1700, name: 'الغرفة الصغيرة', hint: 'صفحة أولًا، ثم صخرة على البلاطة' },
  ]),
  zonePalettes: Object.freeze([
    { wash: '#efe7fb', far: '#e5dcf5', near: '#cfc1e8', sun: '#f4d9e8', sunRing: '#e2b6cf' },
  ]),
  gate: Object.freeze({ x: 1540, w: 26, top: 296 }),
  goalX: 1600,
  // Puzzle: a rock that lands on the plate opens door-ex for good.
  plates: Object.freeze([
    { x: 1080, w: 90, door: 'door-ex' },
  ]),
  doors: Object.freeze([
    { id: 'door-ex', x: 1250, top: 296 },
  ]),
  // Two world elements: a lamp to see the page, and a gear as scenery.
  elements: Object.freeze([
    { id: 'lamp-ex', type: 'lamp', x: 260, y: 462, on: true },
    { id: 'gear-ex', type: 'gear', x: 1440, y: 462 },
  ]),
  ink: Object.freeze({ max: 100, regen: 14 }),
  next: null,
  texts: Object.freeze({
    intro: 'صفحة الصخرة أمامك. تعلّمها، ثم ألقِ صخرة على البلاطة.',
    win: 'انتهى المثال: رسمة، عدو، لغز، حدث، وصفحة.',
    dead: 'أعد المحاولة من نقطة الحفظ.',
  }),
  enemyGroups: Object.freeze({}),
  secrets: Object.freeze([]),
  events: Object.freeze([
    {
      id: 'page-hint',
      on: { type: 'enter', x1: 240, x2: 280 },
      do: [{ type: 'message', text: 'الصفحة المعلّقة تعلّم رسمة الصخرة' }],
    },
    {
      id: 'guards-down',
      on: { type: 'kill', group: 'guards' },
      do: [{ type: 'message', text: 'سقط الحراس؛ البوابة تنتظر' }],
    },
  ]),
}));
