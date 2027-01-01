'use strict';

// Chapter 6 (task 07) — «ضريح الممحاة»: a quiet preparation anteroom, the
// 1050px Keeper of the Margin boss arena with crown-level side balconies and
// conductive wall relays, then a tranquil aurora epilogue terrace.
// Zero new abilities. Data only; base palettes for now (zone art is task 09).
// NOTE: the Keeper currently uses the task-02 warden frame (three hp phases);
// the task-04 Ink Mage and refined crown mechanics land separately.
LEVELS.push(Object.freeze({
  id: 106,
  title: 'ضريح الممحاة',
  world: Object.freeze({ width: 2440, floorY: 462, gravity: 2300, maxFall: 980, killY: 680 }),
  ground: Object.freeze([
    { x1: 0, x2: 2440 },
  ]),
  platforms: Object.freeze([
    // Elevated crown-level side balconies in the arena (650..1700).
    { x: 680, y: 300, w: 180 },
    { x: 1400, y: 300, w: 180 },
  ]),
  movers: Object.freeze([]),
  spikes: Object.freeze([]),
  crates: Object.freeze([]),
  checkpoints: Object.freeze([110, 600, 900, 1620, 1900, 2250]),
  start: Object.freeze({ x: 84, y: 462 }),
  pickupSpawns: Object.freeze([
    // Quiet anteroom: full refill drops and Black Ink vials.
    { x: 280, y: 430, type: 'ink' },
    { x: 380, y: 430, type: 'black' },
    { x: 440, y: 430, type: 'black' },
    { x: 520, y: 430, type: 'black' },
  ]),
  pages: Object.freeze([]),
  enemySpawns: Object.freeze([
    { type: 'warden', x: 1200, y: 462, min: 1050, max: 1350, tag: 'keeper' },
  ]),
  enemyGroups: Object.freeze({}),
  zones: Object.freeze([
    { x1: 0, x2: 650, name: 'الردهة الهادئة', hint: 'املأ الحبر وخُذ الحبر الأسود قبل الضريح' },
    { x1: 650, x2: 1700, name: 'ضريح الممحاة', hint: 'نقطة ضعف حارس الهامش من الأعلى: المنصتان الجانبيتان' },
    { x1: 1700, x2: 2440, name: 'شرفة الشفق', hint: 'ما وراء آخر سطر تنتظر صفحة جديدة' },
  ]),
  zonePalettes: Object.freeze([
    { wash: '#2b211b', far: '#3c2c22', near: '#573c2a', sun: '#f59e0b', sunRing: '#b45309' },
    { wash: '#1c1730', far: '#2c2350', near: '#43346f', sun: '#c4b5fd', sunRing: '#e879f9' },
    { wash: '#0a1124', far: '#12233a', near: '#1e3a52', sun: '#4ade80', sunRing: '#e879f9' },
  ]),
  gate: Object.freeze({ x: 2320, w: 26, top: 296 }),
  gateMode: 'event',
  goalX: 2380,
  water: Object.freeze([]),
  plates: Object.freeze([]),
  doors: Object.freeze([]),
  ropes: Object.freeze([]),
  elements: Object.freeze([
    // Conductive wall relays: the arena lights used to read the crown balconies.
    { id: 'relay-boss-left', type: 'lamp', x: 770, y: 462, on: true },
    { id: 'relay-boss-right', type: 'lamp', x: 1580, y: 462, on: true },
  ]),
  ink: Object.freeze({ max: 120, regen: 14, start: 100 }),
  next: null,
  texts: Object.freeze({
    intro: 'الردهة هادئة: املأ الحبر، ثم واجه حارس الهامش.',
    win: 'سقط حارس الهامش. اكتملت النسخة التجريبية — الصفحة التالية تنتظر.',
    dead: 'نقطة ضعف الحارس من الأعلى، والدرع يحمي من الموجات.',
  }),
  secrets: Object.freeze([]),
  inscriptions: Object.freeze([
    Object.freeze({
      id: 'inscription-sanctum', x: 2050, y: 404, title: 'نقش الشفق',
      text: 'في شرفة الشفق كُتب: «ذاك الذي توقّف» ما زال ينتظر من يكمل الصفحة من بعده.',
    }),
  ]),
  events: Object.freeze([
    {
      id: 'sanctum-intro', on: { type: 'enter', x1: 60, x2: 120 },
      do: [{ type: 'message', text: 'املأ الحبر وخُذ الحبر الأسود قبل الضريح' }],
    },
    {
      id: 'sanctum-arena', on: { type: 'enter', x1: 660, x2: 700 },
      do: [{ type: 'message', text: 'حارس الهامش: نقطه ضعفه من الأعلى' }],
    },
    {
      id: 'sanctum-fallen', on: { type: 'kill', group: 'keeper' },
      do: [{ type: 'openGate' }, { type: 'message', text: 'سقط حارس الهامش، انفتح طريق الشفق' }],
    },
    {
      id: 'demo-epilogue', on: { type: 'enter', x1: 1710, x2: 1760 },
      do: [{ type: 'message', text: 'اكتملت النسخة التجريبية: الصفحة التالية تنتظر' }],
    },
  ]),
}));
