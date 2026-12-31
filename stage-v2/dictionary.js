'use strict';

// The full drawing dictionary (task 21): twenty elements. Every entry has
// {id, ink, label, strokes, templates, require, context, cost, effect}.
// Geometry/template helpers live in dictionary-core.js; recognition
// uses the $P cloud recognizer from recognizer.js and accepts only a
// clear best match.

const DICTIONARY = Object.freeze([
  // ---------- tool (golden) ----------
  {
    id: 'sword', ink: 'tool', label: 'سيف',
    maxDistance: 0.075,
    strokes: { min: 2, max: 3 },
    templates: dictTemplates([
      [[[45, 70], [45, 20], [50, 5], [55, 20], [55, 70]], [[30, 72], [70, 72]], [[50, 72], [50, 95]]],
      [[[45, 70], [45, 20], [50, 5], [55, 20], [55, 70]], [[30, 72], [70, 72]]],
    ]),
    require: dictChecks([
      [(s, f) => s.length >= 2 && s.length <= 3, 'السيف يحتاج نصلًا وواقية (وضربة مقبض اختيارية)'],
      [(s, f) => f.strokes.some((st) => st.height >= st.width * 1.2 && st.height >= 65), 'النصل يجب أن يكون طويلًا ورأسه حاد'],
      [(s, f) => f.strokes.some((st) => st.width > st.height * 1.1 && st.width >= 30), 'السيف يحتاج واقية أفقية'],
      [(s, f) => {
        const guard = f.strokes.filter((st) => st.width > st.height * 1.1 && st.width >= 30).sort((a, b) => b.width - a.width)[0];
        const blade = f.strokes.filter((st) => st.height >= st.width * 1.2 && st.height >= 65).sort((a, b) => b.height - a.height)[0];
        if (!guard || !blade) return false;
        // The guard sits at the bottom of the blade, never across its middle.
        return blade.height >= guard.width * 0.85 && guard.cy >= blade.minY + blade.height * 0.75;
      }, 'النصل أطول من الواقية والواقية عند قاعدته'],
      [(s, f) => s.length < 3 || f.strokes.some((st) => st.height > st.width), 'المقبض تحت الواقية'],
    ]),
    context: 'any',
    cost: (info) => gestureInkCost('sword', info),
    effect: 'sword',
  },
  {
    id: 'bow', ink: 'tool', label: 'قوس',
    maxDistance: 0.085,
    strokes: { min: 2, max: 3 },
    templates: dictTemplates([
      [[[35, 10], [50, 16], [65, 25], [75, 50], [65, 75], [50, 84], [35, 90]], [[35, 10], [35, 90]], [[10, 50], [90, 50]]],
      [[[35, 10], [50, 16], [65, 25], [75, 50], [65, 75], [50, 84], [35, 90]], [[35, 10], [35, 90]]],
    ]),
    require: dictChecks([
      [(s, f) => s.length >= 2, 'القوس يحتاج منحنى ووترًا'],
      [(s, f) => f.strokes.some((st) => st.straightness >= 0.4 && st.straightness < 0.92 && st.length >= 55), 'القوس يحتاج منحنى'],
      [(s, f) => f.strokes.some((st) => st.straightness >= 0.82 && st.length >= 40), 'القوس يحتاج وترًا مستقيمًا'],
      [(s, f) => {
        const curved = f.strokes.filter((st) => st.straightness >= 0.4 && st.straightness < 0.92 && st.length >= 55).sort((a, b) => b.length - a.length)[0];
        if (!curved || !curved.first || !curved.last) return false;
        return f.strokes.some((st) => {
          if (st === curved || st.straightness < 0.82 || !st.first || !st.last) return false;
          const d1 = Math.hypot(st.first.x - curved.first.x, st.first.y - curved.first.y);
          const d2 = Math.hypot(st.last.x - curved.last.x, st.last.y - curved.last.y);
          const d3 = Math.hypot(st.first.x - curved.last.x, st.first.y - curved.last.y);
          const d4 = Math.hypot(st.last.x - curved.first.x, st.last.y - curved.first.y);
          return Math.min(d1 + d2, d3 + d4) <= curved.length * 0.6;
        });
      }, 'الوتر يصل طرفي القوس'],
    ]),
    context: 'any',
    cost: (info) => gestureInkCost('bow', info),
    effect: 'bow',
  },
  {
    id: 'glider', ink: 'tool', label: 'طائرة ورقية',
    maxDistance: 0.087,
    strokes: { min: 1, max: 1 },
    templates: dictTemplates([[[[50, 28], [95, 62], [5, 62], [50, 28]]]]),
    require: dictChecks([
      [(s, f) => dictClosed(f), 'الطائرة شكل مغلق بثلاثة زوايا'],
      [(s, f) => f.corners >= 2 && f.corners <= 5 && f.sharpCorners >= 1, 'الطائرة تحتاج ثلاثة زوايا'],
      [(s, f) => f.metrics.width >= f.metrics.height * 1.05, 'عرض الطائرة يجب أن يكون أكبر من ارتفاعها'],
      [(s, f) => f.areaRatio >= 0.3 && f.areaRatio <= 0.72, 'الطائرة مثلث ممتلئ بلا تقعر'],
    ]),
    context: 'any',
    cost: (info) => gestureInkCost('glider', info),
    effect: 'glider',
  },
  // ---------- magic (coloured) ----------
  {
    id: 'strike', ink: 'magic', label: 'صعقة',
    maxDistance: 0.105,
    strokes: { min: 1, max: 1 },
    templates: dictTemplates([[[[100, 0], [7, 56], [51, 54], [0, 100], [93, 42], [51, 44], [100, 0]]]]),
    require: dictChecks([
      [(s, f) => f.gapRatio <= 0.06 && f.metrics.length > 80, 'الصعقة شكل متعرج مغلق'],
      [(s, f) => f.sharpCorners >= 4 && f.corners >= 4 && f.corners <= 8, 'الصعقة تحتاج زوايا حادة متعرجة'],
      [(s, f) => f.turn.total >= 650 && f.turn.total <= 890, 'الصعقة مسار متعرج بلفّات كثيرة'],
      [(s, f) => f.areaRatio >= 0.08 && f.areaRatio <= 0.35, 'الصعقة رفيعة متعرجة'],
      [(s, f) => f.metrics.width > 0 && f.metrics.length / f.metrics.width >= 2.5, 'طول الصعقة يجب أن يكون أكبر بكثير من عرضها'],
      [(s, f) => f.metrics.width > 55 && f.metrics.height > 55, 'الصعقة كبيرة بما يكفي'],
    ]),
    context: 'any',
    cost: (info) => gestureInkCost('strike', info),
    effect: 'strike',
  },
  {
    id: 'fire', ink: 'magic', label: 'نار',
    maxDistance: 0.085,
    strokes: { min: 1, max: 1 },
    templates: dictTemplates([[[[52, 0], [70, 30], [95, 60], [85, 90], [50, 100], [15, 90], [5, 65], [20, 25], [38, 50], [52, 0]]]]),
    require: dictChecks([
      [(s, f) => dictClosed(f), 'النار تحتاج قاعدة قوس أملس مغلقة'],
      [(s, f) => f.corners >= 1 && f.corners <= 6 && f.sharpCorners <= 4, 'النار تحتاج رؤوسًا حادة في الأعلى'],
      [(s, f) => f.turn.total >= 420 && f.turn.total <= 650, 'النار شكل ملتف حول نفسه'],
      [(s, f) => f.areaRatio >= 0.45 && f.areaRatio <= 0.78, 'النار شكل ممتلئ'],
      [(s, f) => f.metrics.width > 55 && f.metrics.height > 55, 'النار كبيرة بما يكفي'],
    ]),
    context: 'any',
    cost: (info) => gestureInkCost('fire', info),
    effect: 'fire',
  },
  {
    id: 'wind', ink: 'magic', label: 'ريح',
    maxDistance: 0.095,
    strokes: { min: 2, max: 2 },
    templates: dictTemplates([[
      [[0, 30], [60, 30], [75, 28], [80, 18], [72, 10], [63, 15]],
      [[0, 70], [60, 70], [75, 72], [80, 82], [72, 90], [63, 85]],
    ]]),
    require: dictChecks([
      [(s) => s.length >= 2, 'الريح تحتاج ضربتين'],
      [(s, f) => f.strokes.every((st) => st.length >= 90) && s.every((st) => { const t = gestureTurnStats(st); return t.total >= 70 && t.total <= 430; }), 'كل ضربة ريح مستقيم ثم انعطاف في طرفها'],
      [(s) => { const a = gestureTurnStats(s[0]), b = gestureTurnStats(s[1]); return a.net * b.net < 0; }, 'انعطافا الريح يجب أن يكونا متعاكسين'],
    ]),
    context: 'any',
    cost: (info) => gestureInkCost('wind', info),
    effect: 'wind',
  },
  {
    id: 'shadow', ink: 'magic', label: 'ظل',
    maxDistance: 0.1,
    strokes: { min: 1, max: 1 },
    templates: dictTemplates([[[[60, 0], [30, 15], [18, 50], [30, 85], [60, 100], [48, 75], [42, 50], [48, 25], [60, 0]]]]),
    require: dictChecks([
      [(s, f) => dictClosed(f), 'الظل هلال مغلق'],
      [(s, f) => f.sharpCorners >= 1 && f.sharpCorners <= 3 && f.corners <= 5, 'الظل يحتاج رأسين حادين'],
      [(s, f) => f.areaRatio < 0.62 && f.areaRatio > 0.08, 'قوسا الظل منحنيان للجهة نفسها'],
      [(s, f) => f.turn.total >= 250 && f.turn.total <= 420, 'الظل هلال منحني'],
    ]),
    context: 'any',
    cost: (info) => gestureInkCost('shadow', info),
    effect: 'shadow',
  },
  // ---------- env (silver-white) ----------
  {
    id: 'wall', ink: 'env', label: 'جدار',
    maxDistance: 0.065,
    strokes: { min: 1, max: 1 },
    templates: dictTemplates([[[[50, 0], [50, 100]]]]),
    require: dictChecks([
      [(s, f) => f.metrics.straightness >= 0.9 && f.metrics.length >= 70, 'الجدار خط مستقيم'],
      [(s, f) => f.slope >= 58, 'الجدار خط ميله 60 درجة أو أكثر'],
    ]),
    context: 'any',
    cost: (info) => gestureInkCost('wall', info),
    effect: 'wall',
  },
  {
    id: 'surface', ink: 'env', label: 'سطح صلب',
    maxDistance: 0.03,
    strokes: { min: 1, max: 1 },
    templates: dictTemplates([[[[0, 50], [100, 50]]]]),
    require: dictChecks([
      [(s, f) => f.metrics.straightness >= 0.9 && f.metrics.length >= 70, 'السطح خط مستقيم'],
      [(s, f) => f.slope < 60, 'السطح خط ميله أقل من 60 درجة'],
    ]),
    context: 'any',
    cost: (info) => gestureInkCost('bridge', info),
    effect: 'bridge',
  },
  {
    id: 'door', ink: 'env', label: 'باب',
    maxDistance: 0.105,
    strokes: { min: 1, max: 1 },
    templates: dictTemplates([[[
      [25, 100], [25, 66.67], [25, 33.33], [25, 0],
      [41.67, 0], [58.33, 0], [75, 0],
      [75, 33.33], [75, 66.67], [75, 100],
      [58.33, 100], [41.67, 100], [25, 100],
    ]]]),
    require: dictChecks([
      [(s, f) => dictClosed(f), 'الباب مستطيل مغلق'],
      [(s, f) => f.corners >= 2 && f.corners <= 6 && f.turns.every((t) => t.turn <= 165), 'الباب يحتاج زوايا قائمة تقريبًا'],
      [(s, f) => f.areaRatio >= 0.5, 'الباب مستطيل ممتلئ'],
      [(s, f) => Math.abs(f.turn.net) >= 180, 'اتجاه الباب دوران واحد حول المستطيل'],
    ]),
    context: 'drawable',
    cost: () => 15,
    effect: 'door',
  },
  // ---------- self (black), on or around the hero ----------
  {
    id: 'heart', ink: 'self', label: 'قلب',
    maxDistance: 0.085,
    strokes: { min: 1, max: 1 },
    templates: dictTemplates([[[[50, 30], [65, 10], [90, 15], [95, 40], [75, 70], [50, 95], [25, 70], [5, 40], [10, 15], [35, 10], [50, 30]]]]),
    require: dictChecks([
      [(s, f) => dictClosed(f), 'القلب شكل مغلق'],
      [(s, f) => f.areaRatio >= 0.5 && f.areaRatio <= 0.8, 'القلب ممتلئ بجناحين'],
      [(s, f) => f.corners >= 1 && f.corners <= 8, 'للقلب انخفاض في الأعلى ورأس في الأسفل'],
      [(s, f) => f.hero.near || f.hero.inside, 'ارسم القلب على البطل أو حوله'],
    ]),
    context: 'hero',
    cost: () => SELF.healCost,
    effect: 'heal',
  },
  {
    id: 'plus', ink: 'self', label: 'زائد',
    maxDistance: 0.06,
    strokes: { min: 2, max: 2 },
    templates: dictTemplates([[[[50, 10], [50, 90]], [[10, 50], [90, 50]]]]),
    require: dictChecks([
      [(s) => s.length >= 2, 'الزائد خطان متعامدان'],
      [(s, f) => f.strokes.every((st) => st.straightness >= 0.8), 'الزائد خطان مستقيمان'],
      [(s, f) => { const a = f.strokes[0], b = f.strokes[1]; return (a.width > a.height * 1.5) !== (b.width > b.height * 1.5); }, 'الزائد خط أفقي وخط عمودي'],
      [(s, f) => { const a = f.strokes[0], b = f.strokes[1]; const d = Math.hypot(a.cx - b.cx, a.cy - b.cy); return d <= Math.max(a.length, b.length) * 0.28; }, 'يتقاطع الخطان قرب منتصفيهما'],
      [(s, f) => f.hero.near || f.hero.inside, 'ارسم الزائد على البطل أو حوله'],
    ]),
    context: 'hero',
    cost: () => SELF.powerCost,
    effect: 'power',
  },
  {
    id: 'shield', ink: 'self', label: 'درع',
    maxDistance: 0.085,
    strokes: { min: 1, max: 1 },
    templates: dictTemplates([
      [[[50, 0], [78, 8], [95, 30], [95, 60], [78, 86], [50, 100], [22, 86], [5, 60], [5, 30], [22, 8], [50, 0]]],
    ]),
    require: dictChecks([
      [(s, f) => dictClosed(f), 'الدرع دائرة مغلقة حول البطل'],
      [(s, f) => f.sharpCorners < 1, 'الدرع بلا زوايا'],
      [(s, f) => f.areaRatio >= 0.55 && f.areaRatio <= 0.93, 'الدرع دائرة ممتلئة'],
      [(s, f) => f.hero.inside, 'البطل يجب أن يكون داخل الدرع'],
    ]),
    context: 'heroInside',
    cost: (info) => gestureInkCost('shield', info),
    effect: 'shield',
  },
  // ---------- command (crimson) ----------
  {
    id: 'attack', ink: 'command', label: 'هجوم',
    maxDistance: 0.03,
    strokes: { min: 1, max: 1 },
    templates: dictTemplates([[[[0, 50], [25, 50], [50, 50], [75, 50], [100, 50]]]]),
    require: dictChecks([
      [(s, f) => f.metrics.straightness >= 0.86 && f.metrics.length >= 100 && f.corners <= 1, 'الهجوم خط مستقيم من البطل'],
      [(s, f) => {
        const hero = f.hero.hero;
        if (!hero) return false;
        const reach = (typeof COMMAND !== 'undefined' ? COMMAND.startReach : 74) + 20;
        for (const st of f.raw) {
          for (let i = 1; i < st.length; i++) {
            if (gestureSegmentDist(hero.x, hero.y, st[i - 1].x, st[i - 1].y, st[i].x, st[i].y) <= reach) return true;
          }
        }
        return false;
      }, 'الهجوم يبدأ من البطل'],
    ]),
    context: 'target',
    cost: (info) => gestureInkCost('order', info),
    effect: 'order',
  },
  {
    id: 'direction', ink: 'command', label: 'اتجاه',
    maxDistance: 0.08,
    strokes: { min: 1, max: 1 },
    templates: dictTemplates([
      [[[10, 80], [50, 20], [90, 80]]],
      [[[10, 20], [50, 80], [90, 20]]],
      [[[20, 10], [80, 50], [20, 90]]],
      [[[80, 10], [20, 50], [80, 90]]],
    ]),
    require: dictChecks([
      [(s, f) => !f.closed && f.gapRatio > 0.22, 'الاتجاه زاوية مفتوحة'],
      [(s, f) => f.corners <= 2, 'الاتجاه زاوية واحدة حادة أو قائمة'],
      [(s, f) => f.turn.total >= 45 && f.turn.total <= 175 && Math.abs(f.turn.net) >= 45 && f.metrics.straightness <= 0.88, 'زاوية الاتجاه حادة أو قائمة'],
      [(s, f) => dictMaxTurn(f.all) >= 25, 'رأس الاتجاه زاوية واضحة لا قوس'],
    ]),
    context: 'any',
    cost: () => 10,
    effect: 'direction',
  },
  {
    id: 'stealth', ink: 'command', label: 'تسلل',
    maxDistance: 0.085,
    strokes: { min: 1, max: 1 },
    templates: dictTemplates([
      [[[50, 0], [78, 8], [95, 30], [95, 60], [78, 86], [50, 100], [22, 86], [5, 60], [5, 30], [22, 8], [50, 0]]],
    ]),
    require: dictChecks([
      [(s, f) => dictClosed(f), 'التسلل دائرة مغلقة'],
      [(s, f) => f.sharpCorners < 1, 'التسلل دائرة بلا زوايا'],
      [(s, f) => f.areaRatio >= 0.55 && f.areaRatio <= 0.93, 'التسلل دائرة ممتلئة'],
    ]),
    context: 'any',
    cost: () => 12,
    effect: 'stealth',
  },
  // ---------- drawings that stay ----------
  {
    id: 'slash', ink: 'magic', label: 'قطع',
    maxDistance: 0.105,
    strokes: { min: 1, max: 1 },
    templates: dictTemplates([[[[0, 100], [100, 0]]]]),
    require: dictChecks([
      [(s, f) => f.metrics.straightness >= 0.88 && f.metrics.length >= 60, 'القطع خط مستقيم'],
    ]),
    context: 'any',
    cost: (info) => gestureInkCost('slash', info),
    effect: 'slash',
  },
  {
    id: 'rock', ink: 'magic', label: 'صخرة',
    maxDistance: 0.09,
    strokes: { min: 1, max: 1 },
    templates: dictTemplates([[[[50, 4], [80, 14], [95, 42], [88, 74], [60, 96], [32, 90], [8, 68], [6, 36], [24, 12], [50, 4]]]]),
    require: dictChecks([
      [(s, f) => dictClosed(f), 'الصخرة شكل مغلق'],
      [(s, f) => f.sharpCorners < 1, 'الصخرة بلا زوايا حادة'],
      [(s, f) => f.areaRatio >= 0.62 && f.areaRatio <= 0.92, 'الصخرة دائرية بلا تقعر'],
      [(s, f) => f.turn.total >= 260 && f.turn.total <= 400, 'الصخرة دائرية كاملة'],
    ]),
    context: 'any',
    cost: (info) => gestureInkCost('rock', info),
    effect: 'rock',
  },
  {
    id: 'hook', ink: 'tool', label: 'خطّاف',
    maxDistance: 0.075,
    strokes: { min: 1, max: 1 },
    templates: dictTemplates([[[[10, 10], [60, 10], [90, 20], [95, 50], [80, 80], [50, 90]]]]),
    require: dictChecks([
      [(s, f) => f.metrics.length >= 100, 'الخطّاف طويل بما يكفي'],
      [(s, f) => f.turn.total >= 140 && f.turn.total <= 330, 'الخطّاف ينعطف في آخره'],
      [(s, f) => f.sharpCorners < 1 && f.corners <= 2, 'الخطّاف منحنى أملس بلا زوايا'],
      [(s, f) => f.gapRatio > 0.2, 'الخطّاف مفتوح وليس شكلًا مغلقًا'],
      [(s, f) => f.turn.edgeShare >= 0.2, 'انعطاف الخطّاف في أحد طرفيه'],
    ]),
    context: 'any',
    cost: (info) => gestureInkCost('hook', info),
    effect: 'hook',
  },
  {
    id: 'spring', ink: 'tool', label: 'زنبرك',
    maxDistance: 0.087,
    strokes: { min: 1, max: 1 },
    templates: dictTemplates([[[[10, 80], [30, 20], [50, 80], [70, 20], [90, 80]]]]),
    require: dictChecks([
      [(s, f) => f.gapRatio > 0.15 && f.metrics.length >= 150, 'الزنبرك مفتوح وليس شكلًا مغلقًا'],
      [(s, f) => f.corners >= 2 && f.corners <= 5 && f.sharpCorners >= 2, 'الزنبرك زاويتان أو أكثر'],
      [(s, f) => f.turn.total >= 300 && f.turn.total <= 560, 'الزنبرك ليس لولبًا كاملًا'],
      [(s, f) => Math.abs(f.turn.net) >= 80 && Math.abs(f.turn.net) <= 220, 'الزنبرك ذهاب وإياب متعاكسان'],
    ]),
    context: 'any',
    cost: (info) => gestureInkCost('spring', info),
    effect: 'spring',
  },
]);

const DICTIONARY_BY_ID = Object.freeze(Object.fromEntries(DICTIONARY.map((el) => [el.id, el])));

function dictionaryById(id) { return DICTIONARY_BY_ID[id] || null; }

function dictionaryContextOk(el, f, ctx) {
  const hero = f.hero || { near: false, inside: false, hero: null };
  if (el.context === 'hero') return hero.near || hero.inside;
  if (el.context === 'heroInside') return hero.inside;
  if (el.context === 'drawable') return Boolean(ctx && ctx.drawable);
  if (el.context === 'target') return Boolean(hero.hero);
  return true;
}

function dictionaryMissingMessage(el, f, ctx) {
  if (!dictionaryContextOk(el, f, ctx)) {
    if (el.context === 'drawable') return 'لا يمكن فتح باب هنا';
    if (el.context === 'heroInside') return 'البطل خارج الشكل';
    if (el.context === 'hero' || el.context === 'target') return 'ارسمها على البطل أو حوله';
    return 'السياق لا يسمح بهذه الرسمة';
  }
  for (const rule of el.require) {
    let ok = false;
    try { ok = Boolean(rule.check(f.raw || f.strokes, f, ctx)); } catch (e) { ok = false; }
    if (!ok) return rule.message;
  }
  return null;
}

const RECOGNIZER_CACHE = new Map();

function dictionaryTemplateClouds(el) {
  if (RECOGNIZER_CACHE.has(el.id)) return RECOGNIZER_CACHE.get(el.id);
  const n = (typeof DICT !== 'undefined' && DICT.pointCount) || 32;
  const clouds = [];
  for (const tpl of el.templates) {
    const points = typeof preparePoints === 'function' ? preparePoints(tpl, n) : null;
    if (points) clouds.push(points);
  }
  RECOGNIZER_CACHE.set(el.id, clouds);
  return clouds;
}

// Try every stroke order and both directions of each stroke (start point is
// ignored by $P itself). Small inputs only, so at most a few dozen variants.
function dictionaryInputVariants(strokes, limit) {
  const max = limit || 48;
  const out = [];
  const seen = new Set();
  const push = (list) => {
    if (out.length >= max) return;
    const key = list.map((s) => s.length + ':' + s[0].x.toFixed(1) + ',' + s[0].y.toFixed(1) + '>' + s[s.length - 1].x.toFixed(1) + ',' + s[s.length - 1].y.toFixed(1)).join('|');
    if (seen.has(key)) return;
    seen.add(key);
    out.push(list);
  };
  const orders = [];
  if (strokes.length <= 3) {
    const permute = (arr, cur) => {
      if (!arr.length) { orders.push(cur); return; }
      for (let i = 0; i < arr.length; i++) permute(arr.slice(0, i).concat(arr.slice(i + 1)), cur.concat([arr[i]]));
    };
    permute(strokes, []);
  } else orders.push(strokes);
  for (const order of orders) {
    for (let mask = 0; mask < (1 << order.length); mask++) {
      const variant = order.map((s, i) => ((mask & (1 << i)) ? s.slice().reverse() : s));
      push(variant);
    }
  }
  return out;
}

function dictionaryDistanceTo(strokes, el, options = {}) {
  const n = (typeof DICT !== 'undefined' && DICT.pointCount) || 32;
  const eps = (typeof DICT !== 'undefined' && DICT.epsilon) || 0.5;
  const templates = dictionaryTemplateClouds(el);
  if (!templates.length || typeof preparePoints !== 'function') return null;
  const variants = options.fast ? [strokes] : dictionaryInputVariants(strokes, options.limit);
  let best = Infinity;
  for (const variant of variants) {
    const input = preparePoints(variant, n);
    if (!input) continue;
    for (const tpl of templates) {
      const d = typeof pointCloudDistance === 'function' ? pointCloudDistance(input, tpl, n, eps) : null;
      if (d !== null && d < best) best = d;
    }
  }
  return best === Infinity ? null : best;
}

// The arrow is a V: the apex is the point farthest from the line between the
// two ends. Works at any start point and with rounded corners.
function dictionaryDirection(f) {
  const pts = f.all || [].concat(...(f.raw || []));
  if (pts.length < 3) return 'right';
  const a = pts[0], b = pts[pts.length - 1];
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  let apex = null, far = -1;
  for (const pt of pts) {
    const dist = gestureSegmentDist(pt.x, pt.y, a.x, a.y, b.x, b.y);
    if (dist > far) { far = dist; apex = pt; }
  }
  if (!apex) return 'right';
  const baseX = (a.x + b.x) / 2, baseY = (a.y + b.y) / 2;
  const dx = apex.x - baseX, dy = apex.y - baseY;
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? 'right' : 'left';
  return dy <= 0 ? 'up' : 'down';
}

function dictionaryCost(el, info) {
  if (typeof el.cost === 'function') {
    try { return el.cost(info); } catch (e) { return 10; }
  }
  return Number(el.cost) || 10;
}

// Task 03: demo campaign extras. The legacy arrow stays a V in main; the
// demo uses a figure-eight (two opposite loops + a tail that gives the heading).
function dictionaryDemoMode() {
  return typeof CAMPAIGN !== 'undefined' && Boolean(CAMPAIGN) && CAMPAIGN.specMode === 'demo';
}

function dictionarySegmentCross(a, b, c, d) {
  const rx = b.x - a.x, ry = b.y - a.y;
  const sx = d.x - c.x, sy = d.y - c.y;
  const denom = rx * sy - ry * sx;
  if (Math.abs(denom) < 1e-9) return null;
  const t = ((c.x - a.x) * sy - (c.y - a.y) * sx) / denom;
  const u = ((c.x - a.x) * ry - (c.y - a.y) * rx) / denom;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return { x: a.x + rx * t, y: a.y + ry * t };
}

function dictionaryFigureEight(strokes) {
  if (!Array.isArray(strokes) || strokes.length !== 1) return null;
  const raw = strokes[0];
  if (!raw || raw.length < 12) return null;
  const tol = typeof DEMO_TUNING !== 'undefined' && Number.isFinite(DEMO_TUNING.fig8Tolerance)
    ? DEMO_TUNING.fig8Tolerance : 0.22;
  const q = gestureResample(raw, 5);
  const n = q.length;
  if (n < 16) return null;
  const m = strokeMetrics(q);
  if (m.length < 150 || m.width < 70 || m.height < 40) return null;
  const turn = gestureTurnStats(q);
  if (turn.total < 540 || turn.total > 1250) return null;
  if (Math.abs(turn.net) > turn.total * tol) return null;
  const scale = Math.min(m.width, m.height);
  const reach = tol * scale;
  const gap = Math.max(3, Math.floor(n * 0.18));
  let cross = null;
  for (let i = 0; i + 1 < n && !cross; i++) {
    for (let j = i + gap; j + 1 < n; j++) {
      let point = dictionarySegmentCross(q[i], q[i + 1], q[j], q[j + 1]);
      if (!point) {
        const d = Math.min(
          gestureSegmentDist(q[i].x, q[i].y, q[j].x, q[j].y, q[j + 1].x, q[j + 1].y),
          gestureSegmentDist(q[i + 1].x, q[i + 1].y, q[j].x, q[j].y, q[j + 1].x, q[j + 1].y),
          gestureSegmentDist(q[j].x, q[j].y, q[i].x, q[i].y, q[i + 1].x, q[i + 1].y),
          gestureSegmentDist(q[j + 1].x, q[j + 1].y, q[i].x, q[i].y, q[i + 1].x, q[i + 1].y));
        if (d <= reach) {
          point = { x: (q[i].x + q[i + 1].x + q[j].x + q[j + 1].x) / 4, y: (q[i].y + q[i + 1].y + q[j].y + q[j + 1].y) / 4 };
        }
      }
      if (point) cross = point;
    }
  }
  if (!cross) return null;
  // Heading: tail vector from the crossing to the last point; when the tail
  // is tiny, use the heavier side (stroke asymmetry) instead.
  const last = q[n - 1];
  let dx = last.x - cross.x, dy = last.y - cross.y;
  if (Math.hypot(dx, dy) < reach * 0.5) {
    let cx = 0, cy = 0;
    for (const pt of q) { cx += pt.x; cy += pt.y; }
    dx = cx / n - cross.x; dy = cy / n - cross.y;
    if (Math.hypot(dx, dy) < 1) return null;
  }
  const dir = Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 'right' : 'left') : (dy >= 0 ? 'down' : 'up');
  return { dir };
}

// Steps: (1) candidates of the chosen ink only, (2) drop by stroke count,
// require and context, (3) rank the rest with $P, (4) accept the best only if
// it is under the distance limit and ahead of the second by the margin.
function dictionaryRecognize(strokesInput, context, ink, options = {}) {
  const strokes = dictStrokes(strokesInput);
  const ctx = context || {};
  const inkFilter = ink === undefined ? null : ink;
  if (!strokes.length || !strokes.some((s) => s.length >= 2)) {
    return { accepted: false, element: null, id: null, reason: 'too_short', missing: 'الرسمة قصيرة جدًا', rejected: [], cost: 0 };
  }
  const all = [].concat(...strokes);
  const metrics = strokeMetrics(all);
  const base = {
    points: all, strokes, x: metrics.cx, y: metrics.cy, length: metrics.length,
    perimeter: metrics.length, area: metrics.area, ink: inkFilter || 'magic',
  };
  const f = dictMetrics(strokes);
  f.all = all;
  f.hero = dictHeroInfo(f, ctx);
  const demoMode = dictionaryDemoMode();
  if (demoMode && (!inkFilter || inkFilter === 'command') && strokes.length === 1) {
    const fig = dictionaryFigureEight(strokes);
    if (fig) {
      const dirEl = DICTIONARY_BY_ID.direction;
      const info = {
        ...base, kind: 'direction', element: 'direction', id: 'direction', ink: 'command',
        label: dirEl ? dirEl.label : 'اتجاه', accepted: true, distance: 0, margin: 1,
        suggestedId: 'direction', suggestedLabel: dirEl ? dirEl.label : 'اتجاه',
        best: { id: 'direction', label: dirEl ? dirEl.label : 'اتجاه', distance: 0 },
        second: null, reason: null, missing: null, rejected: [], dir: fig.dir, previewArrow: true,
      };
      info.cost = dirEl ? dictionaryCost(dirEl, info) : 10;
      return info;
    }
  }
  const rejected = [];
  const survivors = [];
  for (const el of DICTIONARY) {
    if (inkFilter && el.ink !== inkFilter) continue;
    if (demoMode && el.id === 'direction') continue;
    if (strokes.length < el.strokes.min || strokes.length > el.strokes.max) {
      rejected.push({ id: el.id, label: el.label, message: `يحتاج ${el.strokes.min === el.strokes.max ? el.strokes.min : `${el.strokes.min}-${el.strokes.max}`} ضربات`, reason: 'strokes' });
      continue;
    }
    const missing = dictionaryMissingMessage(el, f, ctx);
    if (missing) {
      rejected.push({ id: el.id, label: el.label, message: missing, reason: 'require' });
      continue;
    }
    survivors.push(el);
  }
  if (!survivors.length) {
    // Pick the rejected candidate whose shape is closest, so the ghost names
    // the part that the player almost drew (for example a door that needs a
    // drawable surface, not a wall).
    let best = rejected[0] || null;
    let bestDist = Infinity;
    for (const r of rejected) {
      const rel = DICTIONARY_BY_ID[r.id];
      if (!rel) continue;
      const d = dictionaryDistanceTo(strokes, rel, { fast: true });
      if (d !== null && d < bestDist) { bestDist = d; best = r; }
    }
    return {
      accepted: false, element: null, id: null, reason: 'require',
      missing: best ? best.message : 'غير مفهوم', missingFor: best ? best.label : null,
      suggestedId: best ? best.id : null, suggestedLabel: best ? best.label : null,
      cost: 0, rejected, ...base,
    };
  }
  const scored = [];
  for (const el of survivors) {
    const distance = dictionaryDistanceTo(strokes, el, { fast: Boolean(options.fast), limit: options.limit });
    if (distance === null) continue;
    scored.push({ el, distance });
  }
  scored.sort((a, b) => a.distance - b.distance);
  if (!scored.length) {
    return { accepted: false, element: null, id: null, reason: 'invalid', missing: 'تعذر قياس الرسمة', rejected, cost: 0, ...base };
  }
  const best = scored[0];
  const second = scored.length > 1 ? scored[1] : null;
  const margin = !second ? 1 : (second.distance - best.distance) / Math.max(1e-9, second.distance);
  const maxDistance = (typeof DICT !== 'undefined' && DICT.maxDistance) || 0.38;
  const minMargin = (typeof DICT !== 'undefined' && DICT.minMargin) || 0.06;
  const el = best.el;
  // A shape may set its own tighter distance limit (task 22), never a looser one.
  const limit = Number.isFinite(el.maxDistance) ? Math.min(maxDistance, el.maxDistance) : maxDistance;
  const accepted = best.distance <= limit && margin >= minMargin;
  const info = {
    ...base, kind: el.effect, element: el.id, id: el.id, ink: el.ink, label: el.label,
    accepted, distance: best.distance, margin, suggestedId: el.id, suggestedLabel: el.label,
    best: { id: el.id, label: el.label, distance: best.distance },
    second: second ? { id: second.el.id, label: second.el.label, distance: second.distance } : null,
    reason: accepted ? null : (best.distance > limit ? 'too_far' : 'ambiguous'),
    missing: accepted ? null : (best.distance > limit ? `شكل ${el.label} غير واضح` : `الشكل يشبه ${el.label} و${second ? second.el.label : 'غيره'}`),
    rejected,
  };
  info.cost = accepted ? dictionaryCost(el, info) : 0;
  if (accepted && el.id === 'direction') info.dir = dictionaryDirection(dictMetrics(strokes));
  if (!accepted) { info.id = null; info.element = null; info.kind = null; info.label = null; }
  return info;
}

// The template guide shown by the gesture lab for one element.
function dictionaryGuide(id) {
  const el = dictionaryById(id);
  if (!el) return null;
  return el.templates[0].map((stroke) => stroke.map((p) => ({ x: p[0], y: p[1] })));
}

if (typeof window !== 'undefined') {
  window.__dictionary = {
    list: () => DICTIONARY,
    byId: dictionaryById,
    recognize: dictionaryRecognize,
    guide: dictionaryGuide,
  };
}
