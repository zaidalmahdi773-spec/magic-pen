'use strict';

// Chapter 5 (task 07) — «مسبك المداد»: courtyard pipes, the Gear Bridge over a
// gear chasm, and the molten foundry. Introduces Plus (the 16th core ability)
// in a calm opening shrine. The Ink Mage (task 04) guards the foundry heart.
// Data only; base palettes for now (zone art is task 09).
LEVELS.push(Object.freeze({
  id: 105,
  title: 'مسبك المداد',
  world: Object.freeze({ width: 4860, floorY: 462, gravity: 2300, maxFall: 980, killY: 680 }),
  ground: Object.freeze([
    { x1: 0, x2: 950 },
    { x1: 2050, x2: 4860 },
  ]),
  platforms: Object.freeze([
    // Lower stones of the Gear Bridge (core crossing with wind + glider or surfaces).
    { x: 1160, y: 430, w: 80 },
    { x: 1450, y: 430, w: 80 },
    { x: 1760, y: 430, w: 80 },
  ]),
  movers: Object.freeze([
    { x: 1560, y: 380, w: 100, amp: 100, speed: 0.9, phase: 0 },
  ]),
  spikes: Object.freeze([]),
  crates: Object.freeze([
    { x: 430, drop: 'ink' },
    { x: 3720, drop: 'ink' },
  ]),
  checkpoints: Object.freeze([110, 900, { x: 1200, y: 430 }, { x: 1800, y: 430 }, 2100, 2600, 3150, 3700, 4080, 4500]),
  start: Object.freeze({ x: 84, y: 462 }),
  pickupSpawns: Object.freeze([
    { x: 660, y: 430, type: 'ink' },
    // Early Black Ink vial after the Plus shrine (task 08): Plus costs 30, so
    // the first refill should not be 2900px away across the bridge.
    { x: 760, y: 430, type: 'black' },
    { x: 3200, y: 430, type: 'black' },
    { x: 4040, y: 430, type: 'black' },
  ]),
  pages: Object.freeze([
    // The engine sketchbook entry for the Plus buff is still 'power' (task 03
    // enabled the $P plus template in the demo dictionary; the book id waits).
    { id: 'power', gesture: 'power', x: 260, y: 430 },
    { id: 'strike', gesture: 'strike', x: 900, y: 430 },
    { id: 'rock', gesture: 'rock', x: 2550, y: 430 },
    { id: 'fire', gesture: 'fire', x: 3850, y: 430 },
  ]),
  enemySpawns: Object.freeze([
    { type: 'sapper', x: 2450, y: 462, min: 2350, max: 2600, tag: 'foundry' },
    { type: 'caller', x: 2750, y: 462, min: 2700, max: 2850, tag: 'foundry' },
    { type: 'inkmage', x: 3050, y: 462, min: 2950, max: 3250, tag: 'foundry' },
    { type: 'shieldBearer', x: 3450, y: 462, min: 3380, max: 3560, tag: 'foundry' },
    { type: 'ironback', x: 4310, y: 462, min: 4240, max: 4400, tag: 'crucible' },
  ]),
  enemyGroups: Object.freeze({}),
  zones: Object.freeze([
    { x1: 0, x2: 950, name: 'فناء الأنابيب', hint: 'علامة الزائد: قوة ×1.3 مؤقتة' },
    { x1: 950, x2: 2100, name: 'الجسر المسنن', hint: 'اعبر بالريح والطائرة أو بسطوح فضية' },
    { x1: 2100, x2: 3600, name: 'قلب المسبك', hint: 'الظهر الحديدي يصدّ السحر: استخدم السيف الذهبي' },
    { x1: 3600, x2: 4860, name: 'البوابة الموصدة', hint: 'أحرق الزيت أو افتح الباب وتجاوز الحارس' },
  ]),
  zonePalettes: Object.freeze([
    { wash: '#f0e4d2', far: '#e2cfb6', near: '#c9ae8b', sun: '#f6d6a6', sunRing: '#ddb077' },
    { wash: '#d9e2ea', far: '#c2d0dd', near: '#9cb1c4', sun: '#ecdfcc', sunRing: '#ccb58f' },
    { wash: '#2a1f1c', far: '#3d2b24', near: '#5a3a2b', sun: '#f59e0b', sunRing: '#dc2626' },
    { wash: '#efe0c8', far: '#dfc8a8', near: '#c4a47c', sun: '#f8d9a8', sunRing: '#dfb173' },
  ]),
  gate: Object.freeze({ x: 4760, w: 26, top: 296 }),
  gateMode: 'event',
  goalX: 4820,
  winds: Object.freeze([
    { id: 'up-foundry-1', x: 1055, y: 390, r: 160, vx: 0, vy: -540 },
    { id: 'up-foundry-2', x: 1345, y: 390, r: 160, vx: 0, vy: -540 },
    { id: 'up-foundry-3', x: 1645, y: 390, r: 160, vx: 0, vy: -540 },
    { id: 'up-foundry-4', x: 1945, y: 390, r: 160, vx: 0, vy: -540 },
  ]),
  water: Object.freeze([]),
  plates: Object.freeze([]),
  doors: Object.freeze([
    { id: 'door-crucible', x: 4160, top: 296, drawable: true },
  ]),
  ropes: Object.freeze([]),
  elements: Object.freeze([
    // Gear Bridge: the gear drives the moving platform. Rock can jam it; a
    // strike frees it again (both optional, never required to cross).
    { id: 'gear-foundry', type: 'gear', x: 1560, y: 462, on: true, index: 0 },
    { id: 'lamp-foundry', type: 'lamp', x: 3400, y: 462, on: false },
    {
      id: 'relay-foundry', type: 'generator', x: 3650, y: 462,
      do: Object.freeze([
        { type: 'element', id: 'lamp-foundry', on: true },
        { type: 'message', text: 'دار مرحّل المسبك' },
      ]),
    },
    { id: 'oil-slick-a', type: 'flammable', x: 4270, y: 462 },
    { id: 'oil-slick-b', type: 'flammable', x: 4350, y: 462 },
  ]),
  ink: Object.freeze({ max: 110, regen: 13, start: 60 }),
  next: 106,
  texts: Object.freeze({
    intro: 'الزائد يضاعف قوتك قليلًا، والجسر المسنن يحتاج ريحًا وطائرة.',
    win: 'سقط حارس البوابة وانفتحت بوابة المسبك.',
    dead: 'لا تصرف كل الحبر: احتفظ بحبر أسود للزائد والحماية.',
  }),
  secrets: Object.freeze([]),
  inscriptions: Object.freeze([
    Object.freeze({
      id: 'inscription-foundry', x: 2250, y: 404, title: 'نقش المسبك',
      text: 'حفر عامل المسبك سطرًا واحدًا: «هو» أول من صبّ حبرًا أسود، ومنه تعلّمنا أن نتوقّف قبل النهاية.',
    }),
  ]),
  events: Object.freeze([
    {
      id: 'foundry-intro', on: { type: 'enter', x1: 60, x2: 120 },
      do: [{ type: 'message', text: 'علّم الزائد في الفناء، ثم اعبر الجسر المسنن' }],
    },
    {
      id: 'foundry-bridge-hint', on: { type: 'enter', x1: 900, x2: 950 },
      do: [{ type: 'message', text: 'ارفع الطائرة بالريح، أو امدد سطحًا بين الحجارة' }],
    },
    {
      id: 'foundry-crucible-hint', on: { type: 'enter', x1: 4100, x2: 4160 },
      do: [{ type: 'message', text: 'أحرق الزيت أو ارسم الباب، ثم اكسر الظهر الحديدي بالسيف' }],
    },
    {
      id: 'foundry-crucible-down', on: { type: 'kill', group: 'crucible' },
      do: [{ type: 'openGate' }, { type: 'message', text: 'سقط حارس البوابة، انفتحت' }],
    },
  ]),
}));
