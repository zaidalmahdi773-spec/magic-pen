'use strict';

// Room 2 of task 22: a floating temple over a void. An updraft and a glider
// carry the hero, and a drawn surface crosses the gap.

LEVELS.push(Object.freeze({
  id: 32,
  title: 'المعبد العائم',
  world: Object.freeze({ width: 1600, floorY: 462, gravity: 2300, maxFall: 980, killY: 680 }),
  ground: Object.freeze([
    { x1: 0, x2: 300 },
    { x1: 660, x2: 1600 },
  ]),
  platforms: Object.freeze([]),
  movers: Object.freeze([]),
  spikes: Object.freeze([]),
  crates: Object.freeze([]),
  checkpoints: Object.freeze([120]),
  start: Object.freeze({ x: 84, y: 462 }),
  pickupSpawns: Object.freeze([]),
  pages: Object.freeze([]),
  enemySpawns: Object.freeze([]),
  zones: Object.freeze([
    { x1: 0, x2: 1600, name: 'المعبد العائم', hint: 'ارسم طائرة وريحًا وسطحًا فوق الفراغ' },
  ]),
  zonePalettes: Object.freeze([
    { wash: '#e0f2fe', far: '#d6e8f7', near: '#b8d4ea', sun: '#f6e3cd', sunRing: '#e7c5a3' },
  ]),
  gate: Object.freeze({ x: 1480, w: 26, top: 296 }),
  goalX: 1540,
  water: Object.freeze([]),
  winds: Object.freeze([
    { id: 'updraft-1', x: 480, y: 320, r: 220, vx: 0, vy: -460 },
  ]),
  plates: Object.freeze([]),
  doors: Object.freeze([]),
  ropes: Object.freeze([]),
  elements: Object.freeze([]),
  ink: Object.freeze({ max: 100, regen: 14 }),
  next: null,
  texts: Object.freeze({
    intro: 'تيار الهواء يرفع الطائرة، والسطح المرسوم يعبر الفراغ.',
    win: 'عبرت المعبد العائم.',
    dead: 'ارسم السطح قبل الحافة، والطائرة تبطئ السقوط.',
  }),
  enemyGroups: Object.freeze({}),
  secrets: Object.freeze([]),
  events: Object.freeze([
    {
      id: 'learn-room-2',
      on: { type: 'enter', x1: 0, x2: 120 },
      do: [
        { type: 'grantPage', gesture: 'glider' },
        { type: 'grantPage', gesture: 'wind' },
        { type: 'grantPage', gesture: 'bridge' },
        { type: 'message', text: 'تعلّمت: طائرة، ريح، سطح' },
      ],
    },
  ]),
}));
