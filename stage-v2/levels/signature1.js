'use strict';

// Room 1 of task 22: stealth past a guard, open the marked white door, then a
// burning arrow on the dry plant beside the guard.

LEVELS.push(Object.freeze({
  id: 31,
  title: 'غرفة التسلل',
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
    { type: 'crawler', x: 1300, y: 462, min: 1240, max: 1380 },
  ]),
  zones: Object.freeze([
    { x1: 0, x2: 1800, name: 'غرفة التسلل', hint: 'تسلل خلف العدو، افتح الباب، وارمِ النبتة بسهم ناري' },
  ]),
  zonePalettes: Object.freeze([
    { wash: '#efe7fb', far: '#e5dcf5', near: '#cfc1e8', sun: '#f4d9e8', sunRing: '#e2b6cf' },
  ]),
  gate: Object.freeze({ x: 1640, w: 26, top: 296 }),
  goalX: 1720,
  water: Object.freeze([]),
  plates: Object.freeze([]),
  doors: Object.freeze([
    { id: 'door-sig-1', x: 1000, top: 296, drawable: true },
  ]),
  ropes: Object.freeze([]),
  elements: Object.freeze([
    { id: 'plant-sig-1', type: 'flammable', x: 1220, y: 462 },
  ]),
  ink: Object.freeze({ max: 100, regen: 14 }),
  next: null,
  texts: Object.freeze({
    intro: 'دائرة حمراء للتسلل، مستطيل أبيض للباب، وقوس بنار للسهْم الحارق.',
    win: 'مررت خلف الحارس وأحرقت النبتة.',
    dead: 'أعد المحاولة: التسلل يخفي، والباب يحتاج سطحًا معلّمًا.',
  }),
  enemyGroups: Object.freeze({}),
  secrets: Object.freeze([]),
  events: Object.freeze([
    {
      id: 'learn-room-1',
      on: { type: 'enter', x1: 0, x2: 120 },
      do: [
        { type: 'grantPage', gesture: 'stealth' },
        { type: 'grantPage', gesture: 'door' },
        { type: 'grantPage', gesture: 'bow' },
        { type: 'grantPage', gesture: 'fire' },
        { type: 'message', text: 'تعلّمت: تسلل، باب، قوس، نار' },
      ],
    },
  ]),
}));
