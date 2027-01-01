'use strict';

// Chapter 4 (task 06) — «الأرشيف الغارق»: coral dome. A calm shallow pool
// teaches the Black Ink shield air dome, a dry brass relay teaches Lightning
// (strike), then the submerged corridor and the flooded battle chamber combine
// shield, strike, sword and bow. No rock, slash, hook or spring is required.
// Data only. Base palettes for now; the layered zone art arrives in task 09.
LEVELS.push(Object.freeze({
  id: 104,
  title: 'الأرشيف الغارق',
  world: Object.freeze({ width: 4220, floorY: 462, gravity: 2300, maxFall: 980, killY: 700 }),
  ground: Object.freeze([
    { x1: 0, x2: 4220 },
  ]),
  platforms: Object.freeze([
    // Dry coral lip inside the flooded chamber: a safe place to cast Lightning.
    { x: 3020, y: 430, w: 100 },
  ]),
  movers: Object.freeze([]),
  spikes: Object.freeze([]),
  crates: Object.freeze([
    { x: 740, drop: 'ink' },
    { x: 2350, drop: 'heart' },
  ]),
  // No checkpoint inside a flooded pool (task 08): respawns stay on dry ground,
  // so a death never locks the Black Ink reserve to an empty underwater value.
  checkpoints: Object.freeze([110, 660, 1240, 2090, 2300, 2510, { x: 3070, y: 430 }, 3750, 4030]),
  start: Object.freeze({ x: 84, y: 462 }),
  pickupSpawns: Object.freeze([
    // Generous Black Ink before every dive pool (zero softlock risk).
    { x: 330, y: 430, type: 'black' },
    { x: 1250, y: 430, type: 'black' },
    { x: 1280, y: 430, type: 'black' },
    { x: 2495, y: 430, type: 'black' },
    { x: 2525, y: 430, type: 'black' },
    { x: 2555, y: 430, type: 'black' },
    { x: 700, y: 430, type: 'ink' },
    { x: 2160, y: 430, type: 'ink' },
    { x: 3720, y: 430, type: 'ink' },
  ]),
  pages: Object.freeze([
    { id: 'shield', gesture: 'shield', x: 170, y: 430 },
    { id: 'strike', gesture: 'strike', x: 290, y: 430 },
  ]),
  enemySpawns: Object.freeze([
    { type: 'wraith', x: 1720, y: 462, min: 1420, max: 2000, tag: 'leeches' },
    { type: 'crawler', x: 2800, y: 462, min: 2650, max: 2980, tag: 'reef' },
    { type: 'crawler', x: 3220, y: 462, min: 3100, max: 3450, tag: 'reef' },
    { type: 'wraith', x: 3050, y: 462, min: 2900, max: 3200, tag: 'reef' },
    { type: 'glowmoth', x: 3100, y: 290, tag: 'reef' },
  ]),
  enemyGroups: Object.freeze({}),
  zones: Object.freeze([
    { x1: 0, x2: 700, name: 'الحوض الضحل', hint: 'درع الحبر الأسود يحبس النفس تحت الماء' },
    { x1: 700, x2: 1300, name: 'المولد النحاسي', hint: 'الصعقة تشغّل المولد وتجري في الماء' },
    { x1: 1300, x2: 2100, name: 'قناة المولدات المغمورة', hint: 'خذ الحبر الأسود قبل الغوص' },
    { x1: 2100, x2: 2580, name: 'جيب الهواء', hint: 'نقطة حفظ وصفحة تعبئة' },
    { x1: 2580, x2: 3580, name: 'حجرة المعركة المغمورة', hint: 'أضئ المصباح لتظهر العثة' },
    { x1: 3580, x2: 4220, name: 'باب الطوارئ', hint: 'شغّل المولدين لتفتح البوابة' },
  ]),
  zonePalettes: Object.freeze([
    { wash: '#d6f3ee', far: '#c2e7e0', near: '#9dd3c9', sun: '#f4e0c2', sunRing: '#dcbd90' },
    { wash: '#cdeeea', far: '#b6e0da', near: '#8ecbc2', sun: '#f2dfc6', sunRing: '#d6b88c' },
    { wash: '#bfe8e6', far: '#a5d9d8', near: '#7cc2c4', sun: '#ecdfcc', sunRing: '#cbb590' },
    { wash: '#d8f2ee', far: '#c4e5e0', near: '#a2d2ca', sun: '#f6e6ca', sunRing: '#dfc295' },
    { wash: '#b5e3e4', far: '#98d2d6', near: '#6fb8c2', sun: '#e9dfd2', sunRing: '#c8b293' },
    { wash: '#d2efe9', far: '#bbe1db', near: '#95ccc3', sun: '#f5e8d0', sunRing: '#ddc59c' },
  ]),
  gate: Object.freeze({ x: 4110, w: 26, top: 296 }),
  gateMode: 'event',
  goalX: 4180,
  water: Object.freeze([
    { x1: 360, x2: 620, top: 462, depth: 70 },
    { x1: 1330, x2: 2060, top: 462, depth: 150 },
    { x1: 2580, x2: 3580, top: 462, depth: 160 },
  ]),
  plates: Object.freeze([]),
  doors: Object.freeze([]),
  ropes: Object.freeze([]),
  elements: Object.freeze([
    { id: 'lamp-coral', type: 'lamp', x: 3100, y: 462, on: false },
    {
      id: 'gen-a', type: 'generator', x: 2940, y: 462,
      do: Object.freeze([
        { type: 'element', id: 'lamp-coral', on: true },
        { type: 'message', text: 'أضاء المصباح المرجاني' },
      ]),
    },
    {
      id: 'gen-b', type: 'generator', x: 3320, y: 462,
      do: [{ type: 'message', text: 'دار المولد الثاني' }],
    },
    {
      id: 'lever-sub', type: 'lever', x: 1950, y: 462,
      do: Object.freeze([
        { type: 'element', id: 'lamp-coral', on: true },
        { type: 'message', text: 'أضاء المصباح المرجاني' },
      ]),
    },
    { id: 'dark-coral', type: 'dark', x: 2960, y: 462, w: 300 },
  ]),
  ink: Object.freeze({ max: 110, regen: 13 }),
  next: 105,
  texts: Object.freeze({
    intro: 'درع أسود يحبس النفس، وصعقة تجري في الماء وتضيء المصباح.',
    win: 'انفتح باب الطوارئ وخرجت من الأرشيف الغارق.',
    dead: 'ارسم الدرع قبل الغوص، وخذ حبرًا أسود من القطرات.',
  }),
  secrets: Object.freeze([]),
  inscriptions: Object.freeze([
    Object.freeze({
      id: 'inscription-archive', x: 1100, y: 404, title: 'نقش الأرشيف',
      text: 'على جدار الغارق أثر إصبع: «ذاك الذي توقّف» لم يكن يخاف الغرق، بل كان يخشى أن يُنسى اسمه.',
    }),
  ]),
  events: Object.freeze([
    {
      id: 'coral-intro', on: { type: 'enter', x1: 60, x2: 110 },
      do: [{ type: 'message', text: 'علّم صفحتي الدرع والصعقة قبل أول حوض' }],
    },
    {
      id: 'coral-shield-hint', on: { type: 'enter', x1: 335, x2: 360 },
      do: [{ type: 'message', text: 'ارسم الدرع قبل الغوص: يحبس النفس ويصد الصعق' }],
    },
    {
      id: 'coral-relay-hint', on: { type: 'enter', x1: 820, x2: 860 },
      do: [{ type: 'message', text: 'الصعقة تشغّل المولد وتضرب كل من في الماء' }],
    },
    {
      id: 'coral-dive-hint', on: { type: 'enter', x1: 1215, x2: 1250 },
      do: [{ type: 'message', text: 'خذ الحبر الأسود قبل الغوص في القناة' }],
    },
    {
      id: 'coral-chamber-hint', on: { type: 'enter', x1: 2505, x2: 2560 },
      do: [{ type: 'message', text: 'أضئ المصباح بالصعقة أو الرافعة لتظهر العثة' }],
    },
    {
      id: 'coral-moth-light', on: { type: 'element', id: 'lamp-coral' },
      do: [{ type: 'message', text: 'الضوء يكشف العثة!' }],
    },
    {
      id: 'coral-floodgate', on: { type: 'element', id: 'gen-b' },
      do: [{ type: 'openGate' }, { type: 'message', text: 'دارت المولدات، انفتح باب الطوارئ' }],
    },
  ]),
}));
