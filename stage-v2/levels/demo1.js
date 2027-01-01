'use strict';

// Chapter 1 (task 05) — «الرف المستيقظ»: a calm library shelf that teaches
// Surface (starter), Sword, Wall and Heart, then two pits and a small gallery
// with two lone crawlers and one thrower. An optional upper route reaches the
// desert alcove secret. Data only; base palettes for now (zone art is task 09).
LEVELS.push(Object.freeze({
  id: 101,
  title: 'الرف المستيقظ',
  world: Object.freeze({ width: 3600, floorY: 462, gravity: 2300, maxFall: 980, killY: 680 }),
  ground: Object.freeze([
    { x1: 0, x2: 880 },
    { x1: 1060, x2: 2130 },
    { x1: 2310, x2: 3600 },
  ]),
  platforms: Object.freeze([
    // Optional desert alcove: three one-way ledges above the last shelf.
    { x: 3040, y: 370, w: 90 },
    { x: 3160, y: 320, w: 90 },
    { x: 3280, y: 270, w: 130 },
  ]),
  movers: Object.freeze([]),
  spikes: Object.freeze([]),
  crates: Object.freeze([
    { x: 2620, drop: 'ink' },
  ]),
  checkpoints: Object.freeze([110, 760, 1430, 2050, 2350, 3020, 3320]),
  start: Object.freeze({ x: 84, y: 462 }),
  pickupSpawns: Object.freeze([
    { x: 620, y: 430, type: 'ink' },
    { x: 1180, y: 430, type: 'ink' },
    { x: 1650, y: 430, type: 'ink' },
    { x: 2540, y: 430, type: 'ink' },
    { x: 3180, y: 430, type: 'ink' },
    { x: 3370, y: 228, type: 'black' },
  ]),
  // Surface is the campaign starter (bridge). The three pages teach the
  // sword, the wall and the heart (engine book id heal).
  pages: Object.freeze([
    { id: 'sword', gesture: 'sword', x: 280, y: 430 },
    { id: 'wall', gesture: 'wall', x: 540, y: 430 },
    { id: 'heal', gesture: 'heal', x: 790, y: 430 },
  ]),
  enemySpawns: Object.freeze([
    { type: 'crawler', x: 1280, y: 462, min: 1200, max: 1380, tag: 'crawler-a' },
    { type: 'crawler', x: 2440, y: 462, min: 2360, max: 2520, tag: 'crawler-b' },
    { type: 'thrower', x: 2840, y: 462, min: 2820, max: 2860, tag: 'gallery' },
  ]),
  enemyGroups: Object.freeze({}),
  zones: Object.freeze([
    { x1: 0, x2: 880, name: 'الرف المستيقظ', hint: 'علّم السيف والجدار والقلب، والسطح الفضي جاهز' },
    { x1: 880, x2: 2130, name: 'الممر الفاصل', hint: 'ارسم سطحًا أفقيًا يعبر الحفرة' },
    { x1: 2130, x2: 3050, name: 'المعرض الفاصل', hint: 'جدار رأسي يصد قذائف الرامي ثم سيف' },
    { x1: 3050, x2: 3600, name: 'خلوة الصحراء', hint: 'سرّ: منصات عالية تؤدي إلى خلوة الصحراء' },
  ]),
  zonePalettes: Object.freeze([
    { wash: '#f5ead7', far: '#e7d4b8', near: '#cfb08a', sun: '#f6d8a6', sunRing: '#d9a76c' },
    { wash: '#efe4d0', far: '#dfcbb0', near: '#c4a27d', sun: '#f2d3a1', sunRing: '#d29f66' },
    { wash: '#e8dfd0', far: '#d6c6ae', near: '#b99c7a', sun: '#eed0a2', sunRing: '#cc9b65' },
    { wash: '#f6dfc2', far: '#e8c39a', near: '#cf9c6e', sun: '#f8d18e', sunRing: '#dc9d52' },
  ]),
  gate: Object.freeze({ x: 3440, w: 26, top: 296 }),
  gateMode: 'event',
  goalX: 3500,
  water: Object.freeze([]),
  winds: Object.freeze([]),
  plates: Object.freeze([]),
  doors: Object.freeze([]),
  ropes: Object.freeze([]),
  elements: Object.freeze([]),
  ink: Object.freeze({ max: 105, regen: 13 }),
  next: 102,
  texts: Object.freeze({
    intro: 'علّم السيف والجدار والقلب، ثم اعبر الحفرتين بسطح فضي.',
    win: 'انفتح الرف وخرجت إلى السور المقمر.',
    dead: 'السطح الفضي يعبر الحفرة، والجدار يصد القذائف.',
  }),
  secrets: Object.freeze([
    { id: 'desert-alcove', name: 'خلوة الصحراء', x1: 3030, x2: 3500 },
  ]),
  inscriptions: Object.freeze([
    Object.freeze({
      id: 'inscription-library', x: 1680, y: 404, title: 'نقش المكتبة',
      text: 'على رفٍّ مهجور كُتب: «هو» كان يقرأ الصفحات قبل أن ينام الزمن، وترك قلمه هنا.',
    }),
  ]),
  events: Object.freeze([
    {
      id: 'library-intro', on: { type: 'enter', x1: 60, x2: 110 },
      do: [{ type: 'message', text: 'علّم السيف والجدار والقلب من الصفحات المعلّقة' }],
    },
    {
      id: 'library-pit-hint', on: { type: 'enter', x1: 810, x2: 850 },
      do: [{ type: 'message', text: 'ارسم سطحًا أفقيًا يعبر الحفرة، أو اقفز قفزة مزدوجة' }],
    },
    {
      id: 'library-pit2-hint', on: { type: 'enter', x1: 2010, x2: 2050 },
      do: [{ type: 'message', text: 'سطح آخر يعبر الحفرة الثانية' }],
    },
    {
      id: 'library-gallery-hint', on: { type: 'enter', x1: 2560, x2: 2600 },
      do: [{ type: 'message', text: 'جدار أمام الرامي يصد قذائفه، ثم اقترب بالسيف' }],
    },
    {
      id: 'library-secret-hint', on: { type: 'enter', x1: 3050, x2: 3090 },
      do: [{ type: 'message', text: 'سرّ: المنصات العالية تؤدي إلى خلوة الصحراء' }],
    },
    {
      id: 'library-exit-open', on: { type: 'enter', x1: 3300, x2: 3350 },
      do: [{ type: 'openGate' }, { type: 'message', text: 'انفتحت بوابة المكتبة، تابع إلى السور المقمر' }],
    },
  ]),
}));
