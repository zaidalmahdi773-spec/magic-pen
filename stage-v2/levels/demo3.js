'use strict';

// Chapter 3 (task 06) — «أطلال السماء»: ruins primary route with an optional
// aurora crystal shrine. Teaches wind, glider and figure-eight direction on
// calm islands, then the multi-island updraft chasm and a far bow target.
// Data only. Vertical play stays inside y 150..462. Base palettes for now;
// the layered zone art arrives in task 09.
LEVELS.push(Object.freeze({
  id: 103,
  title: 'أطلال السماء',
  world: Object.freeze({ width: 4580, floorY: 462, gravity: 2300, maxFall: 980, killY: 680 }),
  ground: Object.freeze([
    { x1: 0, x2: 600 },
    { x1: 860, x2: 1300 },
    { x1: 1360, x2: 1780 },
    { x1: 2060, x2: 2300 },
    { x1: 2560, x2: 2800 },
    { x1: 3080, x2: 4060 },
    { x1: 4060, x2: 4580 },
  ]),
  platforms: Object.freeze([
    // Lower stones: the cautious Silver surface route across the chasm.
    { x: 1880, y: 430, w: 70 },
    { x: 2360, y: 430, w: 70 },
    { x: 2860, y: 430, w: 70 },
    // Optional upper lead to the aurora observatory.
    { x: 3700, y: 310, w: 100 },
    { x: 3830, y: 270, w: 100 },
    { x: 3960, y: 310, w: 100 },
  ]),
  movers: Object.freeze([]),
  spikes: Object.freeze([]),
  crates: Object.freeze([
    { x: 920, drop: 'ink' },
    { x: 3400, drop: 'ink' },
  ]),
  checkpoints: Object.freeze([110, 900, 1400, 2100, 2600, 3160, 3420, 3740, 4160]),
  start: Object.freeze({ x: 84, y: 462 }),
  pickupSpawns: Object.freeze([
    { x: 3880, y: 230, type: 'black' },
  ]),
  pages: Object.freeze([
    { id: 'wind', gesture: 'wind', x: 250, y: 430 },
    { id: 'glider', gesture: 'glider', x: 920, y: 430 },
    { id: 'direction', gesture: 'direction', x: 1420, y: 430 },
    { id: 'bow', gesture: 'bow', x: 3180, y: 430 },
  ]),
  enemySpawns: Object.freeze([
    { type: 'flyer', x: 2150, y: 230, min: 2000, max: 2450 },
    { type: 'flyer', x: 2650, y: 230, min: 2500, max: 2950 },
    { type: 'flyer', x: 3250, y: 230, min: 3100, max: 3500 },
    { type: 'thrower', x: 2250, y: 462, min: 2210, max: 2290 },
    { type: 'thrower', x: 2740, y: 462, min: 2680, max: 2780 },
  ]),
  enemyGroups: Object.freeze({}),
  zones: Object.freeze([
    { x1: 0, x2: 700, name: 'مصطبة الريح', hint: 'ارسم ريحًا يرفع الطائرة ويدفع القذائف' },
    { x1: 700, x2: 1300, name: 'منحدر الطائرة', hint: 'مثلث الطائرة يبطئ السقوط بين الجزر' },
    { x1: 1300, x2: 1800, name: 'جزيرة الاتجاه', hint: 'رقم ثمانية يوجّه البطل: يمين، يسار، أعلى، أسفل' },
    { x1: 1800, x2: 3100, name: 'الأخدود العائم', hint: 'ارفع الطائرة بالتيارات، أو امدد سطحًا بين الحجارة' },
    { x1: 3100, x2: 3650, name: 'مصطبة القوس', hint: 'أصِب الهدف الذهبي من بعيد' },
    { x1: 3650, x2: 4080, name: 'مرصد الشفق', hint: 'سرّ: منصة عالية وحبر أسود' },
    { x1: 4080, x2: 4580, name: 'مدرج الهبوط', hint: 'الرافعة تفتح البوابة، والهدف يفتحها أيضًا' },
  ]),
  zonePalettes: Object.freeze([
    { wash: '#eef0f2', far: '#dde2e7', near: '#c2cbd3', sun: '#f8f0dc', sunRing: '#e6d3ae' },
    { wash: '#e8edf2', far: '#d4dee6', near: '#b3c4d1', sun: '#f5e9ce', sunRing: '#dfc79a' },
    { wash: '#e3e8f0', far: '#ccd6e3', near: '#a8b9cc', sun: '#f2e6d0', sunRing: '#d9c098' },
    { wash: '#dfe7f2', far: '#c4d2e2', near: '#9db1c9', sun: '#eef0e0', sunRing: '#cfd2aa' },
    { wash: '#e6e9f4', far: '#cfd6e8', near: '#a8b3d1', sun: '#f6ecd8', sunRing: '#e0cca4' },
    { wash: '#1b2242', far: '#2c3a63', near: '#3d4f84', sun: '#a7f3d0', sunRing: '#f0abfc' },
    { wash: '#f0eadf', far: '#e2d8c6', near: '#cbbca4', sun: '#fae7c4', sunRing: '#e6c691' },
  ]),
  gate: Object.freeze({ x: 4450, w: 26, top: 296 }),
  gateMode: 'event',
  goalX: 4520,
  winds: Object.freeze([
    { id: 'updraft-1', x: 1920, y: 390, r: 175, vx: 0, vy: -520 },
    { id: 'updraft-2', x: 2430, y: 390, r: 175, vx: 0, vy: -520 },
    { id: 'updraft-3', x: 2940, y: 390, r: 185, vx: 0, vy: -560 },
  ]),
  water: Object.freeze([]),
  plates: Object.freeze([]),
  doors: Object.freeze([]),
  ropes: Object.freeze([]),
  elements: Object.freeze([
    { id: 'target-sky', type: 'target', x: 3500, y: 300 },
    {
      id: 'lever-sky', type: 'lever', x: 4310, y: 462,
      do: Object.freeze([
        { type: 'openGate' },
        { type: 'message', text: 'الرافعة تفتح البوابة' },
      ]),
    },
  ]),
  ink: Object.freeze({ max: 110, regen: 13 }),
  // Task 07 sets this to 105 when demo5.js joins the campaign.
  next: 104,
  texts: Object.freeze({
    intro: 'الريح ترفع الطائرة، ورقم ثمانية يوجّه البطل بين الجزر.',
    win: 'فتحت البوابة وعبرت أطلال السماء.',
    dead: 'ارفع الطائرة بالتيار، أو امدد سطحًا بين الحجارة.',
  }),
  secrets: Object.freeze([
    { id: 'aurora-observatory', name: 'مرصد الشفق', x1: 3670, x2: 3980 },
  ]),
  inscriptions: Object.freeze([
    Object.freeze({
      id: 'inscription-sky', x: 3900, y: 250, title: 'نقش المرصد',
      text: 'في أعلى المرصد كُتب: «هو» مرّ من هنا، والريح حفظت اسمه حين توقّف الزمن حوله.',
    }),
  ]),
  events: Object.freeze([
    {
      id: 'sky-intro', on: { type: 'enter', x1: 60, x2: 120 },
      do: [{ type: 'message', text: 'ارسم ريحًا ثم طائرة، وواصل عبر التيارات' }],
    },
    {
      id: 'sky-chasm', on: { type: 'enter', x1: 1740, x2: 1780 },
      do: [{ type: 'message', text: 'ارفع الطائرة، أو امدد سطحًا بين الحجارة' }],
    },
    {
      id: 'sky-target-hit', on: { type: 'target', id: 'target-sky' },
      do: [{ type: 'openGate' }, { type: 'message', text: 'أصبت الهدف، انفتحت البوابة' }],
    },
  ]),
}));
