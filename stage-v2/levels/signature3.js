'use strict';

// Room 3 of task 22: a sunken reef. The hero dives with a self shield, then
// charges the sword with lightning and strikes the guard in the water.

LEVELS.push(Object.freeze({
  id: 33,
  title: 'المرجان الغارق',
  world: Object.freeze({ width: 1900, floorY: 462, gravity: 2300, maxFall: 980, killY: 700 }),
  ground: Object.freeze([
    { x1: 0, x2: 420 },
    { x1: 1000, x2: 1900 },
  ]),
  platforms: Object.freeze([
    { x: 930, y: 462, w: 110 },
  ]),
  movers: Object.freeze([]),
  spikes: Object.freeze([]),
  crates: Object.freeze([]),
  checkpoints: Object.freeze([120]),
  start: Object.freeze({ x: 84, y: 462 }),
  pickupSpawns: Object.freeze([]),
  pages: Object.freeze([]),
  enemySpawns: Object.freeze([
    { type: 'crawler', x: 760, y: 462, min: 700, max: 860 },
  ]),
  zones: Object.freeze([
    { x1: 0, x2: 1900, name: 'المرجان الغارق', hint: 'درع ثم غوص، وسيف مشحون بالبرق في الماء' },
  ]),
  zonePalettes: Object.freeze([
    { wash: '#d8f3ee', far: '#cce7e1', near: '#a9d6cd', sun: '#f4e0c2', sunRing: '#ddbe92' },
  ]),
  gate: Object.freeze({ x: 1740, w: 26, top: 296 }),
  goalX: 1800,
  water: Object.freeze([
    { x1: 420, x2: 1000, top: 462, depth: 80 },
  ]),
  plates: Object.freeze([]),
  doors: Object.freeze([]),
  ropes: Object.freeze([]),
  elements: Object.freeze([]),
  ink: Object.freeze({ max: 100, regen: 14 }),
  next: null,
  texts: Object.freeze({
    intro: 'الدرع يحفظ النفس من الغرق، والسيف المشحون يضاعف أثره في الماء.',
    win: 'أُطفئ المرجان الغارق.',
    dead: 'ارسم الدرع قبل الغوص، واشحن السيف بصعقة.',
  }),
  enemyGroups: Object.freeze({}),
  secrets: Object.freeze([]),
  events: Object.freeze([
    {
      id: 'learn-room-3',
      on: { type: 'enter', x1: 0, x2: 120 },
      do: [
        { type: 'grantPage', gesture: 'shield' },
        { type: 'grantPage', gesture: 'sword' },
        { type: 'grantPage', gesture: 'strike' },
        { type: 'grantPage', gesture: 'direction' },
        { type: 'message', text: 'تعلّمت: درع، سيف، صعقة، اتجاه' },
      ],
    },
  ]),
}));
