'use strict';

// Enemy data files (task 14). Every enemy is a plain record
// { hp, speed, behaviors, anim }. Behaviors stack: the code in
// enemy-behaviors.js reads the list and adds each part.
// anim picks the existing drawing: crawler, thrower, flyer or brute.
const ENEMY_KINDS = Object.freeze([
  {
    id: 'sapper', name: 'غارس', anim: 'crawler', hp: 46, height: 80, color: '#a16207',
    speed: { patrol: 46, chase: 120 },
    behaviors: ['crawl', 'plant'],
    plant: { cooldown: 3.4, fuse: 0.9, damage: 20, radius: 46 },
    attack: { range: 54, damage: 12, windup: 0.3, cooldown: 0.6 },
    anims: { idle: 'idle', walk: 'walk', attack: 'windup', hurt: 'hurt', death: 'dead' },
  },
  {
    id: 'wraith', name: 'شفّاف الحبر', anim: 'crawler', hp: 32, height: 74, color: '#6d28d9',
    speed: { patrol: 38, chase: 148 },
    behaviors: ['crawl', 'inkDrain'],
    inkDrain: { rate: 9, touch: 34 },
    attack: { range: 46, damage: 8, windup: 0.26, cooldown: 0.7 },
    anims: { idle: 'idle', walk: 'walk', attack: 'windup', hurt: 'hurt', death: 'dead' },
  },
  {
    id: 'glowmoth', name: 'عثة الظلام', anim: 'flyer', hp: 26, height: 64, color: '#334155',
    speed: { fly: 128 },
    behaviors: ['fly', 'hideInLight'],
    attack: { range: 40, damage: 10, windup: 0.24, cooldown: 0.9 },
    anims: { idle: 'idle', walk: 'walk', attack: 'windup', hurt: 'hurt', death: 'dead' },
  },
  {
    id: 'ironback', name: 'الظهر الحديدي', anim: 'brute', hp: 150, height: 118, color: '#475569',
    speed: { chase: 74 },
    behaviors: ['crawl', 'melee', 'immune:magic'],
    attack: { range: 96, damage: 22, windup: 0.55, cooldown: 0.9 },
    anims: { idle: 'idle', walk: 'walk', attack: 'windup', hurt: 'hurt', death: 'dead' },
  },
  {
    id: 'caller', name: 'المستدعي', anim: 'thrower', hp: 54, height: 90, color: '#7e22ce',
    speed: { chase: 62 },
    behaviors: ['walk', 'summon'],
    summon: { cooldown: 4.6, kind: 'wisp', count: 1 },
    anims: { idle: 'idle', walk: 'walk', attack: 'windup', hurt: 'hurt', death: 'dead' },
  },
  {
    id: 'wisp', name: 'شبح صغير', anim: 'flyer', hp: 16, height: 52, color: '#a78bfa',
    speed: { fly: 168 },
    behaviors: ['fly'],
    attack: { range: 36, damage: 7, windup: 0.2, cooldown: 0.8 },
    anims: { idle: 'idle', walk: 'walk', attack: 'windup', hurt: 'hurt', death: 'dead' },
  },
  {
    // Ink Mage (task 04): floats a little above the floor and cycles a
    // telegraphed orb volley, a fragile ink barrier and one capped spark.
    id: 'inkmage', name: 'ساحر الحبر', anim: 'thrower', hp: 68, height: 90, color: '#4338ca',
    speed: { patrol: 26, chase: 62, flee: 64 },
    behaviors: ['inkMage'],
    inkMage: {
      hover: 18, bob: 4, bobSpeed: 2.6,
      aggroRange: 620, keepRange: 250, keepAway: 150,
      startCooldown: 0.45, cooldown: 0.9, recover: 0.35,
      channelDamageMul: 1.5,
      cycle: ['volley', 'barrier', 'summon'],
      volley: {
        telegraph: 0.62, recover: 0.32, cooldown: 2.2,
        count: 3, interval: 0.14, speed: 290, damage: 8, r: 9, spread: 0.28, life: 3.2,
      },
      barrier: { telegraph: 0.55, recover: 0.35, cooldown: 3.2, hits: 3, duration: 8 },
      summon: {
        telegraph: 0.65, recover: 0.35, cooldown: 5.5,
        kind: 'inkspark', count: 1, cap: 1,
      },
    },
    anims: { idle: 'idle', walk: 'walk', attack: 'windup', hurt: 'hurt', death: 'dead' },
  },
  {
    // Ink spark raised by an Ink Mage (task 04). It is a fragile flying add.
    id: 'inkspark', name: 'شرارة الحبر', anim: 'flyer', hp: 16, height: 52, color: '#c084fc',
    speed: { fly: 156 },
    behaviors: ['fly', 'spark'],
    attack: { range: 44, damage: 6, windup: 0.2, cooldown: 1.2 },
    anims: { idle: 'idle', walk: 'walk', attack: 'windup', hurt: 'hurt', death: 'dead' },
  },
  {
    // Boss frame: phases move on hp thresholds, each phase runs actions.
    // Warden is the Keeper of the Margin (task 04): three distinct phases,
    // each with its own attack cycle and Arabic phase text.
    id: 'warden', name: 'حارس الهامش', anim: 'brute', hp: 380, height: 150, color: '#4c1d95',
    speed: { chase: 72 },
    behaviors: ['crawl', 'melee', 'summon', 'keeper'],
    summon: { cooldown: 8, kind: 'wisp', count: 2, cap: 2 },
    attack: { range: 104, damage: 24, windup: 0.58, cooldown: 0.8 },
    boss: true,
    // Crown weak point: elevated hits deal 1.5x; front/floor hits 0.3x.
    weak: { above: 1.5, elsewhere: 0.3 },
    keeper: {
      aggroRange: 1100, keepRange: 150, speed: 72, startCooldown: 0.55,
      slam: { telegraph: 0.62, recover: 0.5, cooldown: 1.0, damage: 20, range: 150, waveDamage: 14, waveSpeed: 340, waveLife: 1.35, color: '#f97316' },
      sweep: { telegraph: 0.5, recover: 0.42, cooldown: 0.9, damage: 15, speed: 365, life: 1.4, color: '#fb923c' },
      stoneBarrage: { telegraph: 0.62, recover: 0.48, cooldown: 1.3, count: 5, interval: 0.16, speed: 260, damage: 10, r: 11, spread: 0.36, life: 3.4, color: '#94a3b8' },
      twinWave: { telegraph: 0.55, recover: 0.48, cooldown: 1.0, damage: 17, speed: 360, life: 1.45, color: '#a78bfa' },
      orbVolley: { telegraph: 0.5, recover: 0.42, cooldown: 0.9, count: 4, interval: 0.13, speed: 280, damage: 10, r: 9, spread: 0.24, life: 3.2, color: '#c084fc' },
      cycles: [
        ['slam', 'stoneBarrage', 'sweep'],
        ['stoneBarrage', 'slam', 'sweep'],
        ['twinWave', 'orbVolley'],
      ],
      crown: { glow: '#fbbf24', color: '#c4b5fd' },
    },
    phases: [
      {
        at: 0.66,
        text: 'سأمحو كل ما رسمته! لن يبقى سوى الهامش.',
        do: ['eraseDrawings', 'inkLock:magic', 'summon', 'message'],
      },
      {
        at: 0.33,
        text: 'تاجي يهبط... انحنِ أمام الهامش!',
        do: ['inkLock:magic', 'crown', 'message'],
      },
    ],
    anims: { idle: 'idle', walk: 'walk', attack: 'windup', hurt: 'hurt', death: 'dead' },
  },
]);

const ENEMY_KIND_BY_ID = Object.freeze(ENEMY_KINDS.reduce((map, kind) => {
  map[kind.id] = kind;
  return map;
}, {}));

// Every behavior name the code understands (task 04 added inkMage and keeper).
const ENEMY_BEHAVIORS = Object.freeze([
  'crawl', 'walk', 'fly', 'melee', 'throw', 'shield', 'inkDrain', 'hideInLight',
  'immune', 'plant', 'summon', 'inkMage', 'keeper', 'spark',
]);

// Boss tuning: how long an ink stays locked, and the weak-point rule.
const BOSS = Object.freeze({
  inkLockTime: 6,
  eraseToast: 'حارس الوادي محا رسوماتك!',
  lockToast: 'قفل الحبر السحري مؤقتًا',
  weakToast: 'نقطة الضعف من الأعلى!',
});
