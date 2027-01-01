'use strict';

// Progress (task 09): learned drawings, page secrets, achievements, bank and
// upgrades. This file lives outside the simulation: stage-*.js calls it, and it
// never reads or writes S. Every storage call is inside try/catch.

// A campaign brings its own starting drawings and its own save slot (task 20).
const ACTIVE_CAMPAIGN = typeof CAMPAIGN !== 'undefined' && CAMPAIGN ? CAMPAIGN : null;
const PROGRESS_KEY = ACTIVE_CAMPAIGN && ACTIVE_CAMPAIGN.saveKey
  ? ACTIVE_CAMPAIGN.saveKey
  : 'magicpen.stageV2.progress.v1';
// The save format version (task 17). Old saves load and upgrade in place.
const PROGRESS_VERSION = 2;
let PROGRESS_MIGRATED = false;

// Permanent upgrades (task 17). They cost the saved black ink.
const UPGRADES = Object.freeze([
  { id: 'ink', label: 'حبر أوسع', cost: 40, max: 3, effect: '+10 سعة لكل حبر' },
  { id: 'regen', label: 'تعبئة أسرع', cost: 35, max: 3, effect: '+0.8 تعبئة في الثانية' },
  { id: 'selfStart', label: 'أسود أبدأ', cost: 25, max: 3, effect: '+5 حبر أسود عند البداية' },
]);

// The drawings the player starts with. A campaign defines its own starters.
const STARTER_DRAWINGS = Object.freeze(
  ACTIVE_CAMPAIGN && Array.isArray(ACTIVE_CAMPAIGN.starters)
    ? ACTIVE_CAMPAIGN.starters.slice()
    : ['bridge', 'slash'],
);

// The sketchbook catalog. `motion` is shown in the book and drawn as the guide
// during a page tracing. `gesture` is the classifier id for the same drawing.
const DRAWINGS = Object.freeze({
  bridge: {
    id: 'bridge', gesture: 'bridge', label: 'سطح صلب', ink: 'env',
    effect: 'سطح حبر تسير عليه 11 ثانية',
    motion: 'خط أفقي منخفض', path: [[0.12, 0.72], [0.88, 0.72]],
  },
  slash: {
    id: 'slash', gesture: 'slash', label: 'قطع', ink: 'magic',
    effect: 'قطع يضرر كل ما على الخط',
    motion: 'خط مستقيم', path: [[0.18, 0.78], [0.82, 0.22]],
  },
  rock: {
    id: 'rock', gesture: 'rock', label: 'صخرة', ink: 'magic',
    effect: 'صخرة تسقط من مكان مغلق بعيد عن البطل',
    motion: 'دائرة في مكان آخر', path: [[0.5, 0.2], [0.75, 0.35], [0.8, 0.62], [0.5, 0.8], [0.2, 0.62], [0.25, 0.35], [0.5, 0.2]],
  },
  shield: {
    id: 'shield', gesture: 'shield', label: 'درع', ink: 'magic',
    effect: 'درع بمحيط الرسمة نفسها',
    motion: 'دائرة حول البطل', path: [[0.5, 0.2], [0.75, 0.35], [0.8, 0.62], [0.5, 0.8], [0.2, 0.62], [0.25, 0.35], [0.5, 0.2]],
  },
  strike: {
    id: 'strike', gesture: 'strike', label: 'صعقة', ink: 'magic',
    effect: 'صعقة متسلسلة على الأعداء القريبين',
    motion: 'خربشة متعرجة', path: [[0.2, 0.65], [0.38, 0.35], [0.5, 0.6], [0.62, 0.35], [0.8, 0.65]],
  },
  wall: {
    id: 'wall', gesture: 'wall', label: 'جدار', ink: 'env',
    effect: 'جدار يصد القذائف والأعداء',
    motion: 'خط شبه عمودي', path: [[0.5, 0.78], [0.5, 0.22]],
  },
  heal: {
    id: 'heal', gesture: 'heal', label: 'علاج', ink: 'self',
    effect: 'صحة +25% بتكلفة 40',
    motion: 'دائرة حول البطل', path: [[0.5, 0.2], [0.75, 0.35], [0.8, 0.62], [0.5, 0.8], [0.2, 0.62], [0.25, 0.35], [0.5, 0.2]],
  },
  power: {
    id: 'power', gesture: 'power', label: 'قوة', ink: 'self',
    effect: 'ضرر الضربات ×1.3 لمدة 30 ثانية',
    motion: 'خط فيه زاوية واحدة يبدأ على البطل', path: [[0.35, 0.8], [0.35, 0.25], [0.75, 0.75]],
  },
  // Tool ink (task 12).
  bow: {
    id: 'bow', gesture: 'bow', label: 'قوس', ink: 'tool',
    effect: 'قوس يرمي ثلاثة أسهم، والوتر يكمّله',
    motion: 'قوس ثم وتر يصل طرفيه', path: [[0.2, 0.7], [0.3, 0.4], [0.5, 0.3], [0.7, 0.4], [0.8, 0.7]],
  },
  hook: {
    id: 'hook', gesture: 'hook', label: 'خطّاف', ink: 'tool',
    effect: 'يسحب البطل إلى نهاية الخط ويضرر ما عندها',
    motion: 'خط ينعطف 120 درجة في ربعه الأخير', path: [[0.15, 0.8], [0.5, 0.75], [0.75, 0.72], [0.8, 0.35]],
  },
  spring: {
    id: 'spring', gesture: 'spring', label: 'زنبرك', ink: 'tool',
    effect: 'منصة تقذف البطل عاليًا عند لمسها',
    motion: 'خربشة فيها زاويتان', path: [[0.3, 0.72], [0.42, 0.55], [0.5, 0.74], [0.6, 0.55], [0.7, 0.72]],
  },
  order: {
    id: 'order', gesture: 'order', label: 'أمر', ink: 'command',
    effect: 'علامة على عدو أو عنصر أو نقطة يقصدها البطل',
    motion: 'خط من البطل إلى الهدف', path: [[0.2, 0.7], [0.45, 0.6], [0.7, 0.5], [0.85, 0.45]],
  },
  fire: {
    id: 'fire', gesture: 'fire', label: 'نار', ink: 'magic',
    effect: 'بقعة نار تحرق من يمر بها',
    motion: 'لولب يلفّ 540 درجة أو أكثر', path: [[0.5, 0.5], [0.6, 0.45], [0.62, 0.58], [0.48, 0.62], [0.4, 0.5], [0.5, 0.4], [0.66, 0.48], [0.6, 0.66]],
  },
  // Dictionary elements (task 21).
  sword: {
    id: 'sword', gesture: 'sword', label: 'سيف', ink: 'tool',
    effect: 'سلاح قريب مجهز لمدة، وتشحنه أي تعويذة',
    motion: 'نصل ثم واقية ثم مقبض', path: [[0.5, 0.85], [0.5, 0.15], [0.3, 0.15], [0.7, 0.15]],
  },
  glider: {
    id: 'glider', gesture: 'glider', label: 'طائرة ورقية', ink: 'tool',
    effect: 'يبطئ السقوط ويحمله تيار الريح',
    motion: 'مثلث عريض', path: [[0.5, 0.25], [0.85, 0.7], [0.15, 0.7], [0.5, 0.25]],
  },
  wind: {
    id: 'wind', gesture: 'wind', label: 'ريح', ink: 'magic',
    effect: 'تيار يدفع القذائف ويرفع الطائرة وينشر النار',
    motion: 'ضربتان تنعطفان في اتجاهين متعاكسين', path: [[0.1, 0.3], [0.6, 0.3], [0.8, 0.2], [0.7, 0.1]],
  },
  shadow: {
    id: 'shadow', gesture: 'shadow', label: 'ظل', ink: 'magic',
    effect: 'اختفاء قصير عن أعين الأعداء',
    motion: 'هلال برأسين حادين', path: [[0.6, 0.1], [0.25, 0.35], [0.25, 0.65], [0.6, 0.9], [0.45, 0.5], [0.6, 0.1]],
  },
  door: {
    id: 'door', gesture: 'door', label: 'باب', ink: 'env',
    effect: 'يفتح بابًا على سطح معلم drawable',
    motion: 'مستطيل قائم بأربع زوايا', path: [[0.3, 0.8], [0.3, 0.2], [0.7, 0.2], [0.7, 0.8], [0.3, 0.8]],
  },
  direction: {
    id: 'direction', gesture: 'direction', label: 'اتجاه', ink: 'command',
    effect: 'زاوية واحدة ورأسها هو اتجاه البطل',
    motion: 'زاوية حادة أو قائمة', path: [[0.15, 0.75], [0.5, 0.25], [0.85, 0.75]],
  },
  stealth: {
    id: 'stealth', gesture: 'stealth', label: 'تسلل', ink: 'command',
    effect: 'تشغيل التسلل وإيقافه',
    motion: 'دائرة في أي مكان', path: [[0.5, 0.2], [0.78, 0.35], [0.78, 0.65], [0.5, 0.8], [0.22, 0.65], [0.22, 0.35], [0.5, 0.2]],
  },
});

const DRAWING_ORDER = Object.freeze(Object.keys(DRAWINGS));

// Achievement rules: data only. `condition(payload, progress)` must be pure.
const ACHIEVEMENTS = Object.freeze([
  {
    id: 'first-blood', event: 'kill', label: 'أول ضربة',
    condition(payload) { return (payload.kills || 0) >= 1; },
    reward: { bank: 10 },
  },
  {
    id: 'bookworm', event: 'page', label: 'قارئ الدفتر',
    condition(payload) { return (payload.learned || 0) > STARTER_DRAWINGS.length; },
    reward: { bank: 5 },
  },
  {
    id: 'clean-line', event: 'draw', label: 'رسم متقن',
    condition(payload) { return Boolean(payload.gold); },
    reward: { bank: 3 },
  },
  {
    id: 'finisher', event: 'win', label: 'إنهاء المرحلة',
    condition() { return true; },
    reward: { bank: 25 },
  },
]);

const ACHIEVEMENT_BY_ID = Object.freeze(ACHIEVEMENTS.reduce((map, rule) => {
  map[rule.id] = rule;
  return map;
}, {}));

function emptyProgress() {
  return {
    learned: STARTER_DRAWINGS.slice(),
    seen: [],
    secrets: [],
    achievements: [],
    bank: 0,
    upgrades: {},
    inksSeen: [],
    pages: [],
    inscriptions: [],
    completed: [],
    lastLevel: 1,
    settings: { muted: false, inkSide: 'left' },
    results: null,
  };
}

function normalizeProgress(data) {
  const base = emptyProgress();
  if (!data || typeof data !== 'object') return base;
  const uniqueFrom = (list, allowed) => {
    const out = [];
    for (const id of Array.isArray(list) ? list : []) {
      if (allowed && !allowed.includes(id)) continue;
      if (!out.includes(id)) out.push(id);
    }
    return out;
  };
  base.learned = uniqueFrom([...base.learned, ...(Array.isArray(data.learned) ? data.learned : [])], DRAWING_ORDER);
  base.seen = uniqueFrom(data.seen, DRAWING_ORDER);
  base.secrets = uniqueFrom(data.secrets, DRAWING_ORDER);
  base.pages = uniqueFrom(data.pages, DRAWING_ORDER);
  base.inscriptions = uniqueFrom((Array.isArray(data.inscriptions) ? data.inscriptions : [])
    .filter((v) => typeof v === 'string' && v.length > 0));
  base.inksSeen = uniqueFrom(data.inksSeen);
  base.achievements = uniqueFrom(data.achievements, Object.keys(ACHIEVEMENT_BY_ID));
  base.bank = Number.isFinite(Number(data.bank)) && Number(data.bank) >= 0 ? Math.floor(Number(data.bank)) : 0;
  base.completed = Array.isArray(data.completed)
    ? data.completed.map((v) => Number(v)).filter((v) => Number.isFinite(v) && v >= 1)
    : [];
  base.lastLevel = Number.isFinite(Number(data.lastLevel)) && Number(data.lastLevel) >= 1 ? Math.floor(Number(data.lastLevel)) : 1;
  if (data.settings && typeof data.settings === 'object') {
    base.settings.muted = data.settings.muted === true;
    base.settings.inkSide = data.settings.inkSide === 'right' ? 'right' : 'left';
  }
  if (data.results && typeof data.results === 'object') {
    base.results = {
      level: Number(data.results.level) || 1,
      stars: Math.max(0, Math.min(3, Number(data.results.stars) || 0)),
      rank: typeof data.results.rank === 'string' ? data.results.rank : '',
      time: Number(data.results.time) || 0,
      damage: Number(data.results.damage) || 0,
      combo: Number(data.results.combo) || 0,
    };
  }
  if (data.upgrades && typeof data.upgrades === 'object') {
    for (const key of Object.keys(data.upgrades)) {
      if (Number.isFinite(Number(data.upgrades[key]))) base.upgrades[key] = Math.floor(Number(data.upgrades[key]));
    }
  }
  return base;
}

function loadProgress() {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(PROGRESS_KEY) : null;
    if (!raw) return emptyProgress();
    const data = JSON.parse(raw);
    const version = data && Number.isFinite(Number(data.version)) ? Number(data.version) : 1;
    PROGRESS_MIGRATED = PROGRESS_MIGRATED || version !== PROGRESS_VERSION;
    return normalizeProgress(data);
  } catch (e) {
    return emptyProgress();
  }
}

let PROGRESS = loadProgress();

function saveProgress() {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(PROGRESS_KEY, JSON.stringify({ version: PROGRESS_VERSION, ...PROGRESS }));
    }
  } catch (e) { /* storage may be blocked: keep the memory copy */ }
  return PROGRESS;
}

function progressIsLearned(id) {
  return PROGRESS.learned.includes(id);
}

function progressLearnDrawing(id) {
  if (!DRAWINGS[id] || progressIsLearned(id)) return false;
  PROGRESS.learned.push(id);
  saveProgress();
  return true;
}

function progressMarkSeen(id) {
  if (!DRAWINGS[id] || PROGRESS.seen.includes(id)) return;
  PROGRESS.seen.push(id);
  saveProgress();
}

function progressDrawingState(id) {
  if (progressIsLearned(id)) return 'learned';
  return PROGRESS.seen.includes(id) ? 'seen' : 'unknown';
}

function progressMarkInk(id) {
  if (!id || PROGRESS.inksSeen.includes(id)) return;
  PROGRESS.inksSeen.push(id);
  saveProgress();
}

function progressInkSeen(id) {
  return PROGRESS.inksSeen.includes(id);
}

function progressInkVisible(id) {
  if (progressInkSeen(id)) return true;
  return DRAWING_ORDER.some((key) => DRAWINGS[key].ink === id && progressIsLearned(key));
}

function progressHasPage(id) {
  return PROGRESS.pages.includes(id);
}

// Lore inscriptions (task 10): discovered ids live in the campaign save slot.
function progressHasInscription(id) {
  return PROGRESS.inscriptions.includes(id);
}

function progressInscriptions() {
  return PROGRESS.inscriptions.slice();
}

function progressDiscoverInscription(id) {
  if (typeof id !== 'string' || !id || PROGRESS.inscriptions.includes(id)) return false;
  PROGRESS.inscriptions.push(id);
  saveProgress();
  return true;
}

// Learning a page: records the secret, learns the drawing and keeps the ledger.
function progressLearnPage(id) {
  if (!DRAWINGS[id]) return false;
  if (!PROGRESS.pages.includes(id)) PROGRESS.pages.push(id);
  if (!PROGRESS.secrets.includes(id)) PROGRESS.secrets.push(id);
  if (!progressIsLearned(id)) PROGRESS.learned.push(id);
  saveProgress();
  return true;
}

function progressBank() {
  return PROGRESS.bank;
}

function progressSetBank(value) {
  PROGRESS.bank = Number.isFinite(Number(value)) && Number(value) >= 0 ? Math.floor(Number(value)) : 0;
  saveProgress();
  return PROGRESS.bank;
}

function progressAddBank(value) {
  const amount = Number.isFinite(Number(value)) ? Math.floor(Number(value)) : 0;
  PROGRESS.bank = Math.max(0, PROGRESS.bank + amount);
  saveProgress();
  return PROGRESS.bank;
}

function progressUpgrade(id) {
  return PROGRESS.upgrades[id] || 0;
}

function progressSetUpgrade(id, value) {
  PROGRESS.upgrades[id] = Math.max(0, Math.floor(Number(value) || 0));
  saveProgress();
  return PROGRESS.upgrades[id];
}

// Listen to one game event. Every matching rule fires at most once, and its
// reward is applied once. Returns the rules that just unlocked.
function progressEvent(event, payload) {
  const fresh = [];
  const data = payload && typeof payload === 'object' ? payload : {};
  for (const rule of ACHIEVEMENTS) {
    if (rule.event !== event || PROGRESS.achievements.includes(rule.id)) continue;
    let ok = false;
    try {
      ok = Boolean(rule.condition(data, PROGRESS));
    } catch (e) {
      ok = false;
    }
    if (!ok) continue;
    PROGRESS.achievements.push(rule.id);
    if (rule.reward) {
      if (Number.isFinite(Number(rule.reward.bank))) PROGRESS.bank = Math.max(0, PROGRESS.bank + Math.floor(Number(rule.reward.bank)));
      if (rule.reward.learn) progressLearnDrawing(rule.reward.learn);
    }
    fresh.push(rule);
  }
  if (fresh.length) saveProgress();
  return fresh;
}

// ?unlock=all: learn every drawing, find every page and show every ink.
function progressUnlockAll() {
  for (const id of DRAWING_ORDER) {
    if (!PROGRESS.learned.includes(id)) PROGRESS.learned.push(id);
    if (!PROGRESS.seen.includes(id)) PROGRESS.seen.push(id);
    if (!PROGRESS.pages.includes(id)) PROGRESS.pages.push(id);
    if (!PROGRESS.secrets.includes(id)) PROGRESS.secrets.push(id);
    const ink = DRAWINGS[id].ink;
    if (!PROGRESS.inksSeen.includes(ink)) PROGRESS.inksSeen.push(ink);
  }
  saveProgress();
  return PROGRESS;
}

function progressSaveVersion() {
  return PROGRESS_VERSION;
}

function progressWasMigrated() {
  return PROGRESS_MIGRATED;
}

function progressReset() {
  PROGRESS = emptyProgress();
  PROGRESS_MIGRATED = false;
  saveProgress();
  return PROGRESS;
}

function progressCompleted() {
  return PROGRESS.completed.slice();
}

function progressLastLevel() {
  return PROGRESS.lastLevel;
}

function progressCompleteLevel(id, results) {
  const level = Math.max(1, Math.floor(Number(id) || 1));
  if (!PROGRESS.completed.includes(level)) PROGRESS.completed.push(level);
  const next = typeof levelAfter === 'function'
    ? levelAfter(level, LEVELS || [])
    : (() => {
      const current = (LEVELS || []).find((lv) => lv.id === level);
      if (!current || current.next === undefined || current.next === null) return null;
      return (LEVELS || []).find((lv) => lv.id === current.next) || null;
    })();
  PROGRESS.lastLevel = next ? next.id : level;
  if (results && typeof results === 'object') {
    PROGRESS.results = {
      level, stars: Math.max(0, Math.min(3, Number(results.stars) || 0)),
      rank: typeof results.rank === 'string' ? results.rank : '',
      time: Number(results.time) || 0, damage: Number(results.damage) || 0,
      combo: Number(results.combo) || 0,
    };
  }
  saveProgress();
  return PROGRESS.completed.slice();
}

function progressSettings() {
  return { ...PROGRESS.settings };
}

function progressSetSetting(id, value) {
  if (id !== 'muted' && id !== 'inkSide') return progressSettings();
  PROGRESS.settings[id] = id === 'muted' ? Boolean(value) : (value === 'right' ? 'right' : 'left');
  saveProgress();
  return progressSettings();
}

// Permanent upgrades (task 17). Returns { ok, reason?, level?, cost?, bank? }.
function progressBuyUpgrade(id) {
  const def = UPGRADES.find((u) => u.id === id);
  if (!def) return { ok: false, reason: 'unknown' };
  const level = progressUpgrade(id);
  if (level >= def.max) return { ok: false, reason: 'max', level, bank: PROGRESS.bank };
  const cost = def.cost * (level + 1);
  if (PROGRESS.bank < cost) return { ok: false, reason: 'bank', level, cost, bank: PROGRESS.bank };
  PROGRESS.bank -= cost;
  PROGRESS.upgrades[id] = level + 1;
  saveProgress();
  return { ok: true, level: level + 1, cost, bank: PROGRESS.bank };
}

function progressUpgradeList() {
  return UPGRADES.map((def) => ({
    id: def.id, label: def.label, effect: def.effect,
    level: progressUpgrade(def.id), max: def.max, cost: def.cost * (progressUpgrade(def.id) + 1),
  }));
}

function progressSnapshot() {
  return {
    learned: PROGRESS.learned.slice(),
    seen: PROGRESS.seen.slice(),
    secrets: PROGRESS.secrets.slice(),
    pages: PROGRESS.pages.slice(),
    achievements: PROGRESS.achievements.slice(),
    bank: PROGRESS.bank,
    upgrades: { ...PROGRESS.upgrades },
    inksSeen: PROGRESS.inksSeen.slice(),
    inscriptions: PROGRESS.inscriptions.slice(),
    completed: PROGRESS.completed.slice(),
    lastLevel: PROGRESS.lastLevel,
    settings: { ...PROGRESS.settings },
    results: PROGRESS.results ? { ...PROGRESS.results } : null,
    version: PROGRESS_VERSION,
    drawings: DRAWING_ORDER.map((id) => ({ id, state: progressDrawingState(id) })),
  };
}

if (typeof location !== 'undefined' && /[?&]unlock=all(?:&|$)/.test(String(location.search || ''))) {
  progressUnlockAll();
}
