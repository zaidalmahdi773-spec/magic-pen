'use strict';

// Room 4 of task 22: a white wall blocks the thrower's orbs, then a drawn bow
// answers the guard.

LEVELS.push(Object.freeze({
  id: 34,
  title: 'الجدار والقوس',
  world: Object.freeze({ width: 1800, floorY: 462, gravity: 2300, maxFall: 980, killY: 680 }),
  ground: Object.freeze([{ x1: 0, x2: 1800 }]),
  platforms: Object.freeze([]),
  movers: Object.freeze([]),
  spikes: Object.freeze([]),
  crates: Object.freeze([]),
  checkpoints: Object.freeze([120]),
  start: Object.freeze({ x: 84, y: 462 }),
  pickupSpawns: Object.freeze([]),
  pages: Object.freeze([]),
  enemySpawns: Object.freeze([
    { type: 'thrower', x: 1300, y: 462, min: 1280, max: 1320 },
  ]),
  zones: Object.freeze([
    { x1: 0, x2: 1800, name: 'الجدار والقوس', hint: 'ارسم جدارًا يصدّ القذائف ثم قوسًا يجيب' },
  ]),
  zonePalettes: Object.freeze([
    { wash: '#faf0e0', far: '#efe0cb', near: '#dfc6a8', sun: '#fbd5ad', sunRing: '#eab381' },
  ]),
  gate: Object.freeze({ x: 1640, w: 26, top: 296 }),
  goalX: 1700,
  water: Object.freeze([]),
  plates: Object.freeze([]),
  doors: Object.freeze([]),
  ropes: Object.freeze([]),
  elements: Object.freeze([]),
  ink: Object.freeze({ max: 100, regen: 14 }),
  next: null,
  texts: Object.freeze({
    intro: 'الجدار الأبيض يصدّ القذائف، والقوس يردّ من بعيد.',
    win: 'صدّ الجدار القذائف وسكت الرامي.',
    dead: 'ارسم الجدار بينك وبين الرامي قبل أن تتقدم.',
  }),
  enemyGroups: Object.freeze({}),
  secrets: Object.freeze([]),
  events: Object.freeze([
    {
      id: 'learn-room-4',
      on: { type: 'enter', x1: 0, x2: 120 },
      do: [
        { type: 'grantPage', gesture: 'wall' },
        { type: 'grantPage', gesture: 'bow' },
        { type: 'message', text: 'تعلّمت: جدار، قوس' },
      ],
    },
  ]),
}));
