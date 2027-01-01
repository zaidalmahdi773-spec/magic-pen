'use strict';

// Chapter 2 (task 05) — «السور المقمر»: forest approach to the moonlit
// courtyard. Beat A is safe stealth (Stealth, Shadow, Door on a chalked wall),
// a calm mid-chapter checkpoint follows, then Beat B teaches Bow, Fire and
// Attack on dry vines and a far target. The guardhouse supports three routes:
// Ghost combo (stealth + shadow + door), Direct Siege (attack command + fight),
// and Ranged Fire-Bow Sabotage (burning arrow on dry vines and target).
// Data only; base palettes for now (zone art is task 09).
LEVELS.push(Object.freeze({
  id: 102,
  title: 'السور المقمر',
  world: Object.freeze({ width: 4400, floorY: 462, gravity: 2300, maxFall: 980, killY: 680 }),
  ground: Object.freeze([
    { x1: 0, x2: 4400 },
  ]),
  platforms: Object.freeze([
    // Optional side ledge for the spare rock page; no route needs it.
    { x: 2840, y: 370, w: 110 },
  ]),
  movers: Object.freeze([]),
  spikes: Object.freeze([]),
  crates: Object.freeze([
    { x: 2700, drop: 'ink' },
  ]),
  checkpoints: Object.freeze([110, 760, 1400, 2050, 2700, 3350, 3950]),
  start: Object.freeze({ x: 84, y: 462 }),
  pickupSpawns: Object.freeze([
    { x: 420, y: 430, type: 'ink' },
    { x: 1220, y: 430, type: 'ink' },
    { x: 1990, y: 430, type: 'black' },
    { x: 2090, y: 430, type: 'ink' },
    { x: 2980, y: 430, type: 'ink' },
    { x: 3190, y: 430, type: 'ink' },
  ]),
  // Beat A: stealth, shadow, door (chalked drawable wall). Beat B: bow, fire,
  // attack (engine book id order). The rock page is a spare off-path page.
  pages: Object.freeze([
    { id: 'stealth', gesture: 'stealth', x: 220, y: 430 },
    { id: 'shadow', gesture: 'shadow', x: 620, y: 430 },
    { id: 'door', gesture: 'door', x: 1000, y: 430 },
    { id: 'bow', gesture: 'bow', x: 2160, y: 430 },
    { id: 'fire', gesture: 'fire', x: 2380, y: 430 },
    { id: 'order', gesture: 'order', x: 2580, y: 430 },
    { id: 'rock', gesture: 'rock', x: 2885, y: 340 },
  ]),
  enemySpawns: Object.freeze([
    { type: 'shieldBearer', x: 3560, y: 462, min: 3500, max: 3650, tag: 'guardhouse' },
    { type: 'inkmage', x: 3750, y: 462, min: 3680, max: 3820, tag: 'guardhouse' },
  ]),
  enemyGroups: Object.freeze({}),
  zones: Object.freeze([
    { x1: 0, x2: 1000, name: 'أطراف الغابة', hint: 'دائرة التسلل تخفيك داخل مخروط الحراس' },
    { x1: 1000, x2: 1900, name: 'السور الخشبي', hint: 'الظل يخفيك تمامًا، والباب يفتح الجدار المعلّم' },
    { x1: 1900, x2: 2500, name: 'فجوة الهدوء', hint: 'نقطة حفظ هادئة قبل القوس والنار والهجوم' },
    { x1: 2500, x2: 3050, name: 'أشجار السور', hint: 'القوس والنار يحرقان الأغصان اليابسة عن بعد' },
    { x1: 3050, x2: 3900, name: 'بيت الحراسة', hint: 'ثلاثة حلول: تسلل وباب، هجوم مباشر، أو قوس ناري' },
    { x1: 3900, x2: 4400, name: 'الفناء المقمر', hint: 'البوابة تنتظر من يعبر بيت الحراسة' },
  ]),
  zonePalettes: Object.freeze([
    { wash: '#e6efe8', far: '#cdded4', near: '#a3bfae', sun: '#f4e8c8', sunRing: '#d8c394' },
    { wash: '#ddeae2', far: '#c2d8cb', near: '#92b5a0', sun: '#f1e5c6', sunRing: '#d2bc8d' },
    { wash: '#e8e4dc', far: '#d7cfc0', near: '#b8ab94', sun: '#f5deb6', sunRing: '#d8b67f' },
    { wash: '#dfe6e8', far: '#c8d6db', near: '#9bb2bd', sun: '#f3e3c4', sunRing: '#d5bd90' },
    { wash: '#e3dfe8', far: '#cfc7dd', near: '#a99dc0', sun: '#f4dbbe', sunRing: '#d5b185' },
    { wash: '#d9d7e8', far: '#bfb9d8', near: '#9389b8', sun: '#f2dcc4', sunRing: '#cfb08e' },
  ]),
  gate: Object.freeze({ x: 4300, w: 26, top: 296 }),
  gateMode: 'event',
  goalX: 4350,
  water: Object.freeze([]),
  winds: Object.freeze([]),
  plates: Object.freeze([]),
  doors: Object.freeze([
    { id: 'door-guardhouse', x: 3420, top: 296, drawable: true },
  ]),
  ropes: Object.freeze([]),
  elements: Object.freeze([
    { id: 'vine-guard-a', type: 'flammable', x: 3070, y: 462 },
    { id: 'vine-guard-b', type: 'flammable', x: 3150, y: 462 },
    { id: 'vine-guard-c', type: 'flammable', x: 3220, y: 462 },
    {
      id: 'target-guardhouse', type: 'target', x: 3270, y: 430,
      target: 'door-guardhouse',
      do: Object.freeze([{ type: 'message', text: 'أشعل القوس الناري الأغصان اليابسة' }]),
    },
  ]),
  ink: Object.freeze({ max: 110, regen: 13 }),
  next: 103,
  texts: Object.freeze({
    intro: 'تسلل في الغابة، ثم اعبر بيت الحراسة بالتسلل أو الهجوم أو القوس الناري.',
    win: 'انفتحت بوابة الفناء وخرجت إلى السور المقمر.',
    dead: 'استخدم التسلل والظل، أو أحرق الأغصان اليابسة بقوس ناري.',
  }),
  secrets: Object.freeze([]),
  inscriptions: Object.freeze([
    Object.freeze({
      id: 'inscription-rampart', x: 1960, y: 404, title: 'نقش السور',
      text: 'على حجر السور نقشت يدٌ متعبة: «ذاك الذي توقّف» لم يعبر البوابة، بل علّمها أن تنتظر.',
    }),
  ]),
  events: Object.freeze([
    {
      id: 'rampart-intro', on: { type: 'enter', x1: 60, x2: 110 },
      do: [{ type: 'message', text: 'التسلل يخفيك داخل مخروط الحراس، والظل إخفاء قصير' }],
    },
    {
      id: 'rampart-stealth-hint', on: { type: 'enter', x1: 180, x2: 220 },
      do: [{ type: 'message', text: 'ارسم دائرة التسلل قبل مخروط الرؤية' }],
    },
    {
      id: 'rampart-shadow-hint', on: { type: 'enter', x1: 580, x2: 620 },
      do: [{ type: 'message', text: 'الظل هلال يخفيك تمامًا لثلاث ثوانٍ' }],
    },
    {
      id: 'rampart-door-hint', on: { type: 'enter', x1: 960, x2: 1000 },
      do: [{ type: 'message', text: 'ارسم بابًا قرب الجدار المعلّم لفتحه' }],
    },
    {
      id: 'rampart-calm-hint', on: { type: 'enter', x1: 2000, x2: 2040 },
      do: [{ type: 'message', text: 'نقطة هدوء: املأ الحبر وتعلّم القوس والنار والهجوم' }],
    },
    {
      id: 'rampart-bow-hint', on: { type: 'enter', x1: 2120, x2: 2160 },
      do: [{ type: 'message', text: 'القوس يرمي ثلاثة أسهم، والوتر يكمّله' }],
    },
    {
      id: 'rampart-fire-hint', on: { type: 'enter', x1: 2340, x2: 2380 },
      do: [{ type: 'message', text: 'النار تشعل الأغصان اليابسة عن بعد' }],
    },
    {
      id: 'rampart-attack-hint', on: { type: 'enter', x1: 2540, x2: 2580 },
      do: [{ type: 'message', text: 'خط الهجوم من البطل يأمره بضرب الهدف' }],
    },
    {
      id: 'rampart-guardhouse-hint', on: { type: 'enter', x1: 3000, x2: 3040 },
      do: [{ type: 'message', text: 'ثلاثة حلول: تسلل وباب، هجوم مباشر، أو قوس ناري' }],
    },
    {
      id: 'guardhouse-burned', on: { type: 'target', id: 'target-guardhouse' },
      do: [
        { type: 'openGate' },
        { type: 'message', text: 'أحرق القوس الناري الأغصان وفتح البوابة' },
      ],
    },
    {
      id: 'guardhouse-down', on: { type: 'kill', group: 'guardhouse' },
      do: [
        { type: 'openGate' },
        { type: 'message', text: 'سقط حراس بيت الحراسة، انفتحت البوابة' },
      ],
    },
    {
      id: 'courtyard-exit', on: { type: 'enter', x1: 4040, x2: 4080 },
      do: [
        { type: 'openGate' },
        { type: 'message', text: 'عبرت بيت الحراسة، انفتحت بوابة الفناء' },
      ],
    },
  ]),
}));
