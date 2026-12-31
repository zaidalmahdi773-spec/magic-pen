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
    // Boss frame: phases move on hp thresholds, each phase runs actions.
    id: 'warden', name: 'حارس الوادي', anim: 'brute', hp: 380, height: 150, color: '#7f1d1d',
    speed: { chase: 72 },
    behaviors: ['crawl', 'melee', 'summon'],
    summon: { cooldown: 6, kind: 'wisp', count: 2 },
    attack: { range: 104, damage: 24, windup: 0.58, cooldown: 0.8 },
    boss: true,
    weak: { above: 1.5, elsewhere: 0.3 },
    phases: [
      { at: 0.66, do: ['message', 'eraseDrawings'] },
      { at: 0.33, do: ['inkLock:magic:6', 'summon', 'message'] },
    ],
    anims: { idle: 'idle', walk: 'walk', attack: 'windup', hurt: 'hurt', death: 'dead' },
  },
]);

const ENEMY_KIND_BY_ID = Object.freeze(ENEMY_KINDS.reduce((map, kind) => {
  map[kind.id] = kind;
  return map;
}, {}));

// Every behavior name the code understands (task 14).
const ENEMY_BEHAVIORS = Object.freeze([
  'crawl', 'walk', 'fly', 'melee', 'throw', 'shield', 'inkDrain', 'hideInLight',
  'immune', 'plant', 'summon',
]);

// Boss tuning: how long an ink stays locked, and the weak-point rule.
const BOSS = Object.freeze({
  inkLockTime: 6,
  eraseToast: 'حارس الوادي محا رسوماتك!',
  lockToast: 'قفل الحبر السحري مؤقتًا',
  weakToast: 'نقطة الضعف من الأعلى!',
});
