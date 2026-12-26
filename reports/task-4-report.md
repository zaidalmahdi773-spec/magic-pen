# تقرير المهمة 4: التعرّف على الرسم (متعرّف $P) وعرض النتيجة

## 1. ملخص

- أُضيف متعرّف `$P Point-Cloud` كاملاً في `recognizer.js` مع الدوال المساعدة و`GestureRecognizer` و`evaluateLeaveOneOut`، دون دوران أو انعكاس أو سرعة.
- أُنشئت بيانات اصطناعية حتمية (`data/templates.js` و`data/synthetic-*.json`) وأدوات `generate` و`import` و`evaluate` مع `tools/README.md`، و`data/templates.js` المسلَّم `meta.source = "synthetic"`.
- دُمج التعرّف في اللعبة: `handleGesture` و`lastRecognition` و`toast`، ونص النتيجة فوق الرسم (`wall 78%` أو `?`) وسطر تشخيص ثانٍ، دون أي تأثير على القتال.
- أُضيفت لوحة «نتيجة التعرف» وزر «تقييم العينات المحفوظة» إلى `tests/draw-lab.html`، واختبار جديد `tests/recognizer.test.js` (167 تأكيداً) وتحديث `tests/simulate.js`.
- ضُبط `maxDistance` من `0.25` إلى `0.1` لأن القيمة الابتدائية رفضت 54.5% فقط من الخربشات؛ النتيجة النهائية: دقة 100% على مجموعة التقييم ورفض 96.5% من الخربشات، وكل الاختبارات ناجحة.

## 2. الملفات

| الملف | الحالة | ما تغيّر |
|---|---|---|
| `config.js` | عُدّل | إضافة `CONFIG.recognizer` بالقيم المطلوبة، ثم ضبط `maxDistance` إلى `0.1` بعد التقييم. |
| `recognizer.js` | أُنشئ | دوال $P العامة (`flattenStrokes`, `resampleCloud`, `normalizeCloud`, `preparePoints`, `cloudDistance`, `pointCloudDistance`)، الفئة `GestureRecognizer`، الدالة `evaluateLeaveOneOut` ودالة الإحصاء الداخلية `computeStats`. |
| `data/templates.js` | أُنشئ | قوالب اللعبة بصيغة `const GESTURE_TEMPLATES = {...}` و`meta.source = "synthetic"` (30 عينة، بذرة 1001). |
| `data/synthetic-templates.json` | أُنشئ | 30 عينة تدريب/قوالب (10 لكل تسمية، بذرة 1001) بصيغة `{canvas, samples}`. |
| `data/synthetic-eval.json` | أُنشئ | 120 عينة تقييم (40 لكل تسمية، بذرة 2002) للتقييم والاختبارات. |
| `tools/synthetic.js` | أُنشئ | مولّد العينات الحتمي: `makePrng`, `makeSyntheticSample`, `makeScribble`, `generateSet` وثوابت التوليد. |
| `tools/load-scripts.js` | أُنشئ | `loadScripts(files)` لتحميل ملفات المشروع في سياق `vm` واحد، و`readTemplatesFile(filePath)` لاستخراج `GESTURE_TEMPLATES`، و`ROOT`. |
| `tools/generate-synthetic-samples.js` | أُنشئ | أمر توليد ملفات `synthetic-*.json` واختياريًا `data/templates.js` مع `--write-templates`. |
| `tools/import-samples.js` | أُنشئ | أمر استيراد ملف JSON بصيغة المختبر إلى `data/templates.js` مع تحقق كامل و`--merge`. |
| `tools/evaluate.js` | أُنشئ | أمر التقييم Leave-One-Out والخربشات والزمن مع خيارات العتبات. |
| `tools/README.md` | أُنشئ | شرح الأوامر الثلاثة وسير العمل لاستبدال القوالب بعينات المستخدم. |
| `index.html` | عُدّل | ترتيب السكربتات: إضافة `data/templates.js` و`recognizer.js` بين `drawing.js` و`game.js`. |
| `game.js` | عُدّل | إنشاء `recognizer`، ربط `drawing.onGesture = handleGesture`، إضافة `lastRecognition` و`toast` و`handleGesture` و`drawToast` و`drawRecognitionDebug`، وتحديث `update` و`render` و`startRound` و`endRound`. |
| `tests/draw-lab.html` | عُدّل | تحميل `data/templates.js` و`recognizer.js` بعد `drawing.js`، لوحة نتيجة التعرف مع جدول المسافات، وزر «تقييم العينات المحفوظة» مع `pre` للنتيجة. |
| `tests/recognizer.test.js` | أُنشئ | اختبار حتمي من 15 مجموعة تأكيدات (`node tests/recognizer.test.js`) يغطي البنود 1–15 المطلوبة. |
| `tests/simulate.js` | عُدّل | تحميل `data/templates.js` و`recognizer.js` بالترتيب الجديد، إضافة `lastRecognition` و`toast` إلى `readGame`، واختبار `testRecognitionDuringRound`، وتأكيدات بداية الجولة. |
| `reports/task-4-game.png` | أُنشئ | لقطة اللعبة أثناء ظهور نص `shield 52%` وسطر التشخيص الثاني أثناء القتال. |
| `reports/task-4-lab.png` | أُنشئ | لقطة كاملة لمختبر الرسم بعد رسم أشكال وحفظ عينات وعرض تقييم Leave-One-Out. |
| `reports/task-4-report.md` | أُنشئ | هذا التقرير. |

لم يُحذف أي ملف من ملفات المشروع. ملفات التحقق المؤقتة في `.freebuff` (سكربتات CDP) حُذفت بعد الانتهاء.

## 3. الواجهات العامة

### 3.1 دوال `recognizer.js` (كلها عامة في global)

- `flattenStrokes(strokes) -> Array<{x: number, y: number, strokeId: number}>`
  تقبل `strokes` كمصفوفة خطوط، كل خط مصفوفة نقاط إما `{x, y, t}` أو `[x, y]`. تُرجع قائمة مسطحة مع `strokeId = فهرس الخط` (الخطوط الفارغة تُتجاهل مع الحفاظ على رقم فهرسها). **ترمي `Error`** على المدخلات غير الصالحة أو أي إحداثي غير منتهٍ (اختيار متعمد؛ `preparePoints` و`recognize` يلتقطان الخطأ ويحوّلانه إلى `null` / `reason: 'invalid'`).

- `resampleCloud(points, n) -> Array<{x, y, strokeId}> | null`
  تعيد عينة $P لسحابة مسطحة إلى `n` نقطة بالضبط (مع تكرار/اقتطاع عند الحاجة)، بجمع طول المسار داخل نفس الخط فقط، ثم استيفاء النقاط كل `pathLength / (n - 1)` نقطة أولى. تُرجع `null` إن كان المسار صفريًا/أقصر من `1e-9` أو `n < 2` أو المدخل غير صالح. النقطة الأولى في الناتج هي أول نقطة أصلية.

- `normalizeCloud(points) -> Array<{x, y, strokeId}> | null`
  تقيس السحابة بعامل موحد `size = max(maxX-minX, maxY-minY)` لتصبح أكبر أبعادها 1 مع حفظ نسبة العرض/الارتفاع، ثم تطرح المركز الثقلي لتصبح إحداثياته (0, 0). تُرجع `null` إن كانت السحابة فارغة أو `size < 1e-9`.

- `preparePoints(strokes, n) -> Array<{x, y, strokeId}> | null`
  = `flattenStrokes` ثم `resampleCloud` ثم `normalizeCloud`، مع التقاط أي استثناء وإرجاع `null`. تُستخدم للقوالب والمدخلات بنفس الطريقة.

- `cloudDistance(a, b, start) -> number`
  مسافة $P$ الجشعة من `a` إلى `b` بداية من الفهرس `start`: لكل نقطة في `a` يُختار أقرب نقطة غير مطابقة في `b` (بمقارنة المربعات ثم جذر واحد)، ويُجمع `weight * minDistance` حيث `weight = 1 - k/n` و`k = (i - start + n) % n`. تعيد المجموع غير المطبّع.

- `pointCloudDistance(a, b, n, epsilon) -> number`
  تجرب بدايات `i = 0, step, 2*step, ...` حيث `step = max(1, floor(n ** (1 - epsilon)))`، وتحسب `cloudDistance(a,b,i)` و`cloudDistance(b,a,i)` لكل بداية، تأخذ الأصغر، ثم تعيد `minimum / ((n + 1) / 2)` (متوسط مسافة النقطة الواحدة بوحدة حجم الشكل). إن حُذف `n` يُستخدم `a.length`، وإن حُذف `epsilon` يُستخدم `CONFIG.recognizer.epsilon`.

- `computeStats(values) -> {min, median, p90, max}` (مساعدة داخلية لكنها عامة)
  إحصاءات لمصفوفة أرقام؛ الوسيط وp90 باستيفاء خطي `q * (length - 1)`، وكل القيم `null` للمصفوفة الفارغة.

- `evaluateLeaveOneOut(samples, options = {}) -> report`
  تقييم Leave-One-Out نقي لا يطبع شيئًا: لكل عينة تُبنى `GestureRecognizer` من الباقين (بنفس `options`) وتُستدعى `recognize`. شكل التقرير:
  ```
  {
    total: number,
    correct: number,
    wrong: number,
    rejected: number,
    rejectedByReason: { [reason: string]: number },
    perLabel: { [label]: { total, correct, wrong, rejected } },
    confusion: { [trueLabel]: { [predictedLabel | 'rejected']: number } },
    distanceStats: { [label]: {
      sameLabel: { min, median, p90, max },
      otherLabel: { min, median, p90, max }
    } },
    suggestion: {
      maxDistance: number | null,   // 1.15 * max(p90 sameLabel) مقيدة بـ min(median otherLabel)
      minMargin: number,            // القيمة الحالية/الممررة
      warning?: string              // تعارض maxDistance و/أو تسمية أقل من عينتين
    }
  }
  ```
  إن لم توجد تسمية أخرى لا يُقيَّد `maxDistance`؛ إن تعارض `1.15 * max(p90)` مع `min(median otherLabel)` يُستخدم منتصف القيمتين ويُضاف تحذير؛ أي تسمية بعدد عينات < 2 تُنتج تحذيرًا.

### 3.2 الفئة `GestureRecognizer`

- `constructor(samples = [], options = {})`
  `samples`: `Array<{label: string, strokes}>`، و`options` يتجاوز `CONFIG.recognizer` في `pointCount` و`epsilon` و`maxDistance` و`minMargin`. تجهّز كل قالب مرة واحدة بـ `preparePoints`، وتتجاهل القوالب الفاسدة (تسمية فارغة/غير نصية أو بيانات strokes فاسدة) وتسجّلها في `skipped`. لا ترمي استثناءً حتى مع `null`.

- خصائص قابلة للقراءة:
  - `templateCount: number` — عدد القوالب الصالحة حاليًا.
  - `labels: Array<string>` — التسميات الفريدة مرتبة أبجديًا.
  - `skipped: Array<{index: number, label: string|null, reason: 'invalid'}>` — القوالب المتجاهلة في الـ constructor.
  - `settings: {pointCount, epsilon, maxDistance, minMargin}` — القيم الفعلية المستخدمة (من `options` أو `CONFIG`).
  - `templates: Array<{label, points}>` — القوالب المجهزة (للقراءة والاستخدام الداخلي).

- `addSample(label, strokes) -> boolean`
  تضيف قالبًا جديدًا بعد تجهيزه؛ تعيد `false` دون تغيير الحالة إن كانت التسمية غير نصية/فارغة أو فسدت البيانات. لا تقصّ المسافات حول التسمية.

- `recognize(gesture) -> result`
  تقبل كائن gesture كاملاً (له `strokes`) أو `{strokes}`. لا ترمي استثناءً أبدًا. الخطوات: تحضير المدخل؛ إن فشل → `'invalid'`؛ إن لم توجد قوالب → `'no_templates'`؛ حساب المسافة المطبّعة لكل قالب ثم أفضل مسافة لكل تسمية؛ `best` = أقل قالب، `second` = أقل تسمية مختلفة عن `best`. `margin = second ? (second.distance - best.distance) / second.distance : 1` (وإن كان `second.distance === 0` فـ `margin = 0`). `score = max(0, 1 - best.distance / maxDistance)`. القبول: `best.distance <= maxDistance && margin >= minMargin`، وإلا فالسبب `'too_far'` إن تجاوزت المسافة `maxDistance` (له الأولوية) وإلا `'ambiguous'`.

- شكل `result` الكامل (كل الحقول موجودة دائمًا):
  ```
  {
    accepted: boolean,
    label: string | null,          // أفضل تسمية عند القبول وإلا null
    reason: null | 'too_far' | 'ambiguous' | 'invalid' | 'no_templates',
    best: { label: string, distance: number, templateIndex: number } | null,
    second: { label: string, distance: number } | null,
    distance: number | null,       // best.distance
    score: number,                 // 0..1
    margin: number | null,
    distances: { [label: string]: number }  // أفضل مسافة لكل تسمية (فارغ عند invalid/no_templates)
  }
  ```

- `emptyResult() -> result` (مساعدة) تعيد نتيجة مرفوضة فارغة (`reason: null`، `best/second/distance/margin: null`، `distances: {}`)، و`emptyResultWithReason(reason)` تعيدها مع سبب محدد (تُستخدم عند استثناء غير متوقع).

### 3.3 `tools/synthetic.js` (CommonJS)

- `makePrng(seed) -> () => number` — مولّد mulberry32 حتمي.
- `makeSyntheticSample(label, rng) -> {label, strokes}` — عينة `wall` أو `sword` أو `shield` بإحداثيات canvas 900×450، مركز عشوائي x∈[150,750]، y∈[120,330]، حجم ∈[60,200]، تباعد نقاط 3–6px، ضجيج غاوسي 2% من الحجم، كما هو موصوف في المطلوب.
- `makeScribble(rng) -> {label: 'scribble', strokes}` — 1–3 خطوط منكسرة، 5–10 رؤوس لكل خط، منطقة 60–250px، تباعد 3–6px.
- `generateSet(labels, perLabel, seed) -> Array<sample>` — يولد عينات بالتسميات المطلوبة بترتيبها بمولّد واحد.
- ثوابت مُصدَّرة: `CANVAS_WIDTH = 900`، `CANVAS_HEIGHT = 450`، `SYNTHETIC_LABELS = ['wall','sword','shield']`.

### 3.4 `tools/load-scripts.js` (CommonJS)

- `loadScripts(files) -> vm.Context` — يقرأ الملفات نسبةً إلى جذر المشروع (أو مسارات مطلقة) ويشغّلها في سياق `vm` واحد فيه `console` و`Math` و`window = sandbox`، ويعيد السياق.
- `readTemplatesFile(path) -> GESTURE_TEMPLATES` — يحمّل ملف القوالب (نسبةً للجذر أو مسارًا مطلقًا) ويستخرج `GESTURE_TEMPLATES`.
- `ROOT: string` — مسار جذر المشروع.

### 3.5 صيغة `data/templates.js`

```js
const GESTURE_TEMPLATES = {
  "meta": { "source": "synthetic" | "user", "note": "..." },
  "canvas": { "width": 900, "height": 450 },
  "samples": [
    { "label": "wall", "strokes": [ [[x,y],[x,y], ...], ... ] }
  ]
};
```
ملف سكربت عادي (ليس JSON وليس module) يُحمَّل بوسم `<script>` أو عبر `vm`. ملفات `data/synthetic-*.json` هي `{canvas, samples}` فقط بدون `meta`، ولا تعتمد الاختبارات على `data/templates.js`.

### 3.6 أوامر الأدوات

- `node tools/generate-synthetic-samples.js [--write-templates]`
  يكتب `data/synthetic-templates.json` (10 لكل تسمية، بذرة 1001) و`data/synthetic-eval.json` (40 لكل تسمية، بذرة 2002). مع `--write-templates` يكتب أيضًا `data/templates.js` بـ `meta.source = "synthetic"`؛ بدونه يترك الملف الحالي كما هو. يطبع أسماء الملفات وعدد العينات.

- `node tools/import-samples.js <file.json> [--merge]`
  يقرأ JSON بصيغة المختبر (`{canvas, samples:[{label, strokes}]}`) ويتحقق قبل الكتابة: `label` نصي غير فارغ، `strokes` مصفوفة غير فارغة، كل خط فيه نقطتان على الأقل، كل الإحداثيات أرقام منتهية بين `-1000` و`2000`. عند أي خطأ يطبع رسالة عربية إلى stderr ويخرج برمز 1 دون كتابة أي شيء. يكتب `data/templates.js` مع `meta.source = "user"` (وملاحظة `Imported from ...` أو `Merged from ...`) ويقصّ التسميات. مع `--merge` يقرأ الملف الحالي بسياق `vm` ويدمج عيناته مع الجديدة (وتصبح `meta.source = "user"`). يطبع تحذيرًا لكل تسمية أقل من 5 عينات، ثم جدولاً نصيًا بالتسمية والعدد والمجموع.

- `node tools/evaluate.js [file] [--scribbles N] [--max-distance X] [--min-margin Y]`
  المصدر ملف JSON إن مُرّر، وإلا `data/templates.js` (مع طباعة `meta.source`). يحمّل `config.js` و`recognizer.js` في `vm`. يطبع بالعربية: المصدر والإعدادات؛ ملخص Leave-One-Out (الدقة، الخطأ المقبول، الرفض وتفصيل الأسباب)؛ جدول لكل تسمية؛ مصفوفة الالتباس؛ إحصاءات المسافة (نفس التسمية/أقرب تسمية أخرى: min/median/p90/max)؛ الاقتراح مع التحذير إن وُجد؛ عدد القوالب الصالحة/المتجاهلة والتسميات؛ اختبار `N` خربشة سلبية (الافتراضي 200، بذرة 3003) مع نسبة الرفض وتوزيع التسميات المقبولة خطأ وأسباب الرفض؛ متوسط زمن `recognize` على 500 استدعاء. `--max-distance` و`--min-margin` يُمرَّران إلى كل من `evaluateLeaveOneOut` و`GestureRecognizer` دون تعديل `CONFIG`.

### 3.7 إضافات `game.js` العامة

- `recognizer: GestureRecognizer | null` — يُنشأ في المستوى الأعلى من `GESTURE_TEMPLATES.samples` إن وُجد `GestureRecognizer` و`GESTURE_TEMPLATES`، وإلا `null`.
- `lastRecognition: result | null` — متغير عام في `game.js` يحمل آخر نتيجة `recognize`؛ يُخزَّن في `let` بالمستوى الأعلى، يبدأ `null`، ويُصفَّر في `startRound()` و`endRound()`. `drawing.onGesture` لا يستدعيه أبدًا إن كان `recognizer === null`.
- `toast: { text: string, x: number, y: number, age: number, accepted: boolean } | null` — متغير عام في `game.js`؛ `text` هو `${label} ${Math.round(score*100)}%` عند القبول أو `'?'` عند الرفض؛ `x = bounds.centerX`؛ `y = bounds.minY - CONFIG.recognizer.toastOffsetY`؛ `age` بالثواني يبدأ 0؛ `accepted` منطقي. يُصفَّر في `startRound()` و`endRound()` وعند بلوغ `age >= toastDuration` في `update`.
- `handleGesture(gesture): void` — إن وُجد `recognizer`: يحسب `lastRecognition = recognizer.recognize(gesture)` ويُنشئ `toast` الجديد. إن لم يوجد `recognizer` لا يفعل شيئًا.
- `drawToast(context): void` — يرسم نص `toast` إن وُجد: شفافية `1 - age/toastDuration`، ارتفاع خطي بمقدار `toastRise * progress`، `textAlign = 'center'`، خط `toastFont`، لون `CONFIG.colors[drawing.owner]` للقبول و`toastRejectedColor` للرفض، `x` ضمن `[40, 860]` و`y >= 20`، مع `save/restore`.
- `drawRecognitionDebug(context): void` — إن كان `CONFIG.debug.showGestureInfo` و`lastRecognition` موجودًا يرسم سطرًا ثانيًا عند `y = CONFIG.drawing.debug.textPadding + 18` بنفس خط/لون تشخيص الرسم: `recognized: LABEL d=0.123 score=0.51 margin=0.40 | 2nd: LABEL2 d=0.456` للقبول، و`rejected(REASON): best LABEL d=0.456 | 2nd: LABEL2 d=0.789` للرفض (تُحذف الأجزاء غير المتوفرة). عند الرفض تكون `best`/`second` موجودتين إن أمكنت المقارنة.
- ثوابت محلية: `TOAST_MARGIN_X = 40`، `TOAST_MIN_Y = 20`، `RECOGNITION_DEBUG_LINE_HEIGHT = 18`.

### 3.8 إضافات `tests/draw-lab.html`

- متغيرات عامة: `labRecognizer = new GestureRecognizer(GESTURE_TEMPLATES.samples)` أو `null` إن غابت القوالب، `samples` (العينات المحفوظة كما هي من المهمة 3).
- `updateRecognitionPanel(gesture): void` — تُحدِّث `#recognition-summary` (التسمية/السبب، الدرجة، الهامش، المسافة) و`#recognition-distances tbody` (جدول التسمية وأفضل مسافة مرتبة تصاعديًا)، أو تعرض «لا توجد قوالب» إن غابت القوالب. تُستدعى `updateRecognitionPanel(gesture)` داخل `drawing.onGesture` بعد حفظ `lastGesture`، ثم يبقى استدعاء `updateUI()` كما كان.
- `formatEvaluationReport(report): string` — تحوّل تقرير `evaluateLeaveOneOut` إلى نص عربي/إنجليزي للعرض في `pre`.
- زر `#evaluate`: إن لم توجد تسمية فيها عينتان على الأقل يظهر تنبيه نصي في `#evaluation` دون تشغيل التقييم؛ وإلا يشغّل `evaluateLeaveOneOut(samples)` ويعرض الناتج ويكتب حالة في `#status`.
- عناصر جديدة: `section.panel` فيه `#recognition-summary` و`table#recognition-distances`، وزر `#evaluate`، و`pre#evaluation`. دوال المختبر السابقة (الحفظ، التراجع، المسح، النسخ، الرسم، `buildExport`) بقيت كما هي.

## 4. إضافات CONFIG

| المفتاح | القيمة النهائية | ملاحظات |
|---|---|---|
| `CONFIG.recognizer.pointCount` | `32` | لم يُعدّل |
| `CONFIG.recognizer.epsilon` | `0.5` | لم يُعدّل |
| `CONFIG.recognizer.maxDistance` | `0.1` | **عُدّل من `0.25`** بعد التقييم (انظر القسم 8) |
| `CONFIG.recognizer.minMargin` | `0.2` | لم يُعدّل |
| `CONFIG.recognizer.toastDuration` | `1.2` | ثوانٍ |
| `CONFIG.recognizer.toastRise` | `14` | بكسل |
| `CONFIG.recognizer.toastFont` | `'bold 16px sans-serif'` | |
| `CONFIG.recognizer.toastRejectedColor` | `'#94a3b8'` | |
| `CONFIG.recognizer.toastOffsetY` | `12` | بكسل فوق أعلى الإطار المحيط |

لم تُعدّل أي قيمة لعب أخرى (`CONFIG.debug.showGestureInfo` بقي `true` من المهمة 3).

## 5. ترتيب السكربتات في index.html وترتيب الاستدعاء

### ترتيب السكربتات في `index.html`
```html
<script src="config.js"></script>
<script src="stickman.js"></script>
<script src="fighter.js"></script>
<script src="drawing.js"></script>
<script src="data/templates.js"></script>
<script src="recognizer.js"></script>
<script src="game.js"></script>
```

### ترتيب كل إطار (`gameLoop`)
1. `update(dt)`:
   1. `drawing.update(dt)` (قد يستدعي `drawing.onGesture = handleGesture` متزامنًا عند اكتمال الـ gesture، فيُحدَّث `lastRecognition` و`toast`).
   2. إن وُجد `toast`: `toast.age += dt`، ثم يُحذف إن بلغ `toast.age >= CONFIG.recognizer.toastDuration`.
   3. `blue.update(dt, red)` ثم `red.update(dt, blue)`.
   4. إن كان `winner !== null` توقف.
   5. تحديد `first`/`second` حسب `firstStriker`، ثم `first.tryAttack(second)` ثم `second.tryAttack(first)`.
   6. إن كان `red.state === 'dead'` → `endRound('blue')`، وإلا إن كان `blue.state === 'dead'` → `endRound('red')` (وكلاهما يمسح الرسم و`lastRecognition` و`toast`).
2. `render()`:
   1. `drawBackground()`
   2. `drawHealthBar(blue)`
   3. `drawHealthBar(red)`
   4. `drawFighter(blue)`
   5. `drawFighter(red)`
   6. `drawing.render(ctx)`
   7. `drawing.renderDebug(ctx)`
   8. `drawToast(ctx)`
   9. `drawRecognitionDebug(ctx)`
3. `requestAnimationFrame(gameLoop)`.

في `tests/draw-lab.html` يُستدعى داخل إطار الرسم: `drawing.update(dt)` ثم `drawBackground()` ثم `drawLastGesture()` ثم `drawing.render(ctx)` ثم `drawing.renderDebug(ctx)`. لوحة النتيجة تُحدَّث داخل `drawing.onGesture` عند اكتمال الـ gesture.

## 6. قرارات التصميم

1. **`flattenStrokes` ترمي استثناءً على المدخلات الفاسدة**، و`preparePoints` تلتف حولها بـ try/catch وتعيد `null`، و`recognize` و`addSample` و`constructor` لا ترمي للخارج أبدًا. السبب: يفصل التحقق عن التقاط الأخطاء ويجعل الفحص المباشر للدالة المساعدة واضحًا كما طلب الاختبار.
2. **`resampleCloud` تتجاهل القطعة الصفرية** بين نقطتين متطابقتين داخل نفس الخط (بدل القسمة على صفر) وتستمر، مع بقاء ضمان الطول `n` بالضبط عبر التكرار/الاقتطاع.
3. **`cloudDistance` تُعيد المجموع الموزون الخام** (كما في نص المطلوب)، والتطبيع في `pointCloudDistance` فقط. عند حساب الأقرب تُقارن مربعات المسافات ثم يُؤخذ جذر واحد للقيمة الفائزة.
4. **`templateIndex` في `best`** هو فهرس القالب داخل مصفوفة `this.templates` (القوالب الصالحة فقط، لا الفهرس الأصلي في `samples`)، لأن `skipped` يسجل الفهرس الأصلي أصلًا.
5. **`skipped` يسجل السبب `'invalid'` فقط** لكل قالب فاسد (تسمية فارغة/فاسدة أو strokes فاسدة)، دون تفصيل أسباب فرعية.
6. **`evaluateLeaveOneOut` تحسب `otherLabel`** لكل عينة كأقل مسافة إلى أي تسمية أخرى من `result.distances`، وتُبقي `margin` المقترح مساويًا للقيمة الحالية/الممررة (كما طُلب) بدل اشتقاقه.
7. **تحذير `suggestion.warning`** قد يجمع أكثر من سبب (تسميات أقل من عينتين + تعارض `maxDistance`) في نص واحد مفصول بمسافات.
8. **أدوات التوليد/الاستيراد/التقييم** تتشارك `tools/load-scripts.js` و`tools/synthetic.js`، و`evaluate.js` يعيد استخدام `makePrng(3003)` و`makeScribble` نفسيهما المستخدمتين في الاختبار (نفس بذرة الاختبار 3003) ليتطابق الرقم المطبوع مع الاختبار.
9. **`game.js`** يستخدم ثلاثة ثوابت محلية (`TOAST_MARGIN_X = 40`، `TOAST_MIN_Y = 20`، `RECOGNITION_DEBUG_LINE_HEIGHT = 18`) لأن القيمتين الأولى والثانية نصّت عليهما التعليمات حرفيًا خارج قائمة إضافات `CONFIG`، والثالثة مشتقة من `textPadding + 18`. لم تُضف مفاتيح `CONFIG` غير مطلوبة.
10. **`handleGesture` يتجاهل الـ gesture كليًا إن كان `recognizer === null`** (لا `toast` ولا `lastRecognition`)؛ هذا هو مسار «اللعبة تعمل بدون `data/templates.js`».
11. **`draw-lab.html`** يحسب التقييم بـ `evaluateLeaveOneOut(samples)` بالإعدادات الحالية من `CONFIG` دون خيارات إضافية؛ وشرط التشغيل هو وجود تسمية واحدة على الأقل فيها عينتان، وإلا يظهر التنبيه فقط.
12. **لغة/اتجاه التقارير**: الأدوات تطبع بالعربية مع أسماء الحقول الإنجليزية كما طُلب؛ `formatEvaluationReport` في المختبر تخلط ترويسات عربية بسيطة مع الحقول الإنجليزية حفاظًا على الوضوح.
13. **توثيق الأدوات** في `tools/README.md` بالعربية مع أوامر كاملة وسير عمل المختبر → import → evaluate.

## 7. انحرافات عن التعليمات

**لا يوجد.** كل البنود المطلوبة نُفذت كما وُصفت. نقطتان للتوضيح فقط:
- عند اختبار المتصفح للعبة، المخطط الأولى انتهت جولته أثناء محاولة رسم الخربشة بسبب بطء أحداث CDP (الجولة ~12 ثانية)، فأُعيد اختبار الخربشة في صفحة جديدة بجولة جديدة ونجح (`?` وسطر `rejected(too_far)`).
- لقطة `reports/task-4-game.png` أُخذت أثناء ظهور `shield 52%` وليس أثناء `?`؛ وقد تم التحقق من ظهور `?` وسطر الرفض برمجيًا في نفس بيئة المتصفح (تفاصيل القسم 8).

## 8. الاختبارات

### الاختبارات الآلية
- `node tests/recognizer.test.js` → **167 ناجح / 0 فاشل**، رمز خروج 0.
  - المخرجات المطبوعة:
    - `Synthetic eval: correct=120/120 (100.0%), wrong=0/120 (0.00%), rejected=0/120 {}`
    - `Scribbles: rejected=193/200 (96.5%), acceptedLabels={"wall":4,"sword":3}, reasons={"too_far":193}`
    - `Timing: ... ms average recognize over 500 calls` (تتراوح القراءة بين ~8.85 و15.12 مللي ثانية حسب حمل الجهاز؛ آخر تشغيل 15.1220 مللي ثانية).
  - يغطي المجموعات 1–15 المطلوبة: resampleCloud، normalizeCloud، ثبات الإزاحة/التكبير، خصائص المسافة، ثبات ترتيب/اتجاه الخطوط، الأشكال المثالية، المدخلات الفاسدة، شكل النتيجة، الغموض، الدقة، الخربشات، Leave-One-Out، addSample، القوالب الفاسدة، والزمن (طباعة فقط).
- `node tests/drawing.test.js` → **110 ناجح / 0 فاشل**، رمز خروج 0 (لم يتغير).
- `node tests/simulate.js` → **47977 ناجح / 0 فاشل**، رمز خروج 0.
  - نتائج المحاكاة: `16.67ms: blue -> red -> blue`، `33.33ms: blue -> red -> blue`، `6.94ms: blue -> red -> blue`، `50ms: blue -> red -> blue`؛ معايير المشي كما هي: `maxFootSeparation=52.879px, maxFootLift=12.738px, maxJointMove=3.409px, minLegDifference=8.054px, crossingTolerancePhases=0`.
  - إضافات التحقق: تحميل القوالب الجديدة، بداية الجولة بـ `recognizer` موجود و`lastRecognition === null` و`toast === null`، وبعد إرسال خط عمودي وهمي: `lastRecognition` مقبول و`label='wall'` (مع القوالب الاصطناعية؛ إن كان `meta.source==='user'` يُكتفى بفحص الشكل والصحة)، نص التوست `wall NN%` وموضعه `x=centerX` و`y=minY-toastOffsetY`، اختفاء التوست بعد `toastDuration`، ظهور سطر التشخيص `recognized: wall d=...`، بقاء الفائز أزرق والصحة 4/0 والضربات 12/13، ثم `endRound` يمسح `lastRecognition` و`toast`.
  - اختبار الاستيراد اليدوي: ملف فيه خط بنقطة واحدة → خرج 1 ورسالة عربية و`data/templates.js` لم يتغير (تحقق بـ sha1)؛ ملف صغير فيه 3 عينات صالحة → خرج 0 و`meta.source="user"` وتحذيرات التسميات (<5)؛ `--merge` → خرج 0 والمجموع 6؛ ثم `node tools/generate-synthetic-samples.js --write-templates` → خرج 0 وأعاد `data/templates.js` إلى `meta.source="synthetic"` (وهذه هي الحالة المسلَّمة، وتم التحقق منها بـ `head` و`grep`).

### ضبط العتبات (الجزء 7)
- القيم الابتدائية: `maxDistance = 0.25`, `minMargin = 0.2`.
- نتيجة `node tools/evaluate.js --max-distance 0.25 --min-margin 0.2` (قبل):
  - الدقة 30/30 = 100.0%، الخطأ المقبول 0/30 = 0.0%، الرفض 0/30.
  - الخربشات: **109/200 = 54.5%** رفض فقط (أقل من 80%)؛ المقبول خطأ: `wall=12، sword=38، shield=41`؛ الأسباب: `ambiguous=108، too_far=1`.
  - الاقتراح: `maxDistance=0.0677`، `minMargin=0.2000`.
- التعديل: `maxDistance` من `0.25` إلى **`0.1`** (ضمن النطاق 0.1–0.5)؛ لم يُعدّل `minMargin` (بقي 0.2).
- نتيجة `node tools/evaluate.js` بعد (القيم الحالية، آخر تشغيل، خرج 0):
  - الدقة 30/30 = 100.0%، الخطأ المقبول 0/30 = 0.0%، الرفض 0/30.
  - الخربشات: **193/200 = 96.5%** رفض (≥80%)؛ المقبول خطأ `wall=4، sword=3`؛ الأسباب `too_far=193`.
  - لم يُخفض `maxDistance` إلى الاقتراح 0.0677 لأن 0.1 حقّق المطلوب بهامش أمان أفضل لرسومات المستخدم الحقيقية.

### مخرجات `node tools/evaluate.js` كاملة (آخر تشغيل، رمز خروج 0)
```text
المصدر: data/templates.js (meta.source=synthetic)
الإعدادات: pointCount=32, epsilon=0.5, maxDistance=0.1, minMargin=0.2

===== ملخص التقييم (Leave-One-Out) =====
عدد العينات: 30
الدقة (correct/total): 30/30 = 100.0%
الخطأ المقبول (wrong/total): 0/30 = 0.0%
نسبة الرفض (rejected/total): 0/30 = 0.0%

===== جدول لكل تسمية =====
التسمية | المجموع | صحيح | خطأ مقبول | مرفوض | الدقة 
--------+---------+------+-----------+-------+-------
wall    | 10      | 10   | 0         | 0     | 100.0%
sword   | 10      | 10   | 0         | 0     | 100.0%
shield  | 10      | 10   | 0         | 0     | 100.0%

===== مصفوفة الالتباس (الحقيقي -> المتوقع) =====
الحقيقي \ المتوقع | shield | sword | wall
------------------+--------+-------+-----
wall              | 0      | 0     | 10  
sword             | 0      | 10    | 0   
shield            | 10     | 0     | 0   

===== إحصاءات المسافة لكل تسمية =====
التسمية | النوع           | min   | median | p90   | max  
--------+-----------------+-------+--------+-------+------
wall    | نفس التسمية     | 0.025 | 0.028  | 0.030 | 0.031
wall    | أقرب تسمية أخرى | 0.154 | 0.170  | 0.185 | 0.190
sword   | نفس التسمية     | 0.030 | 0.037  | 0.042 | 0.055
sword   | أقرب تسمية أخرى | 0.154 | 0.193  | 0.212 | 0.221
shield  | نفس التسمية     | 0.039 | 0.050  | 0.059 | 0.063
shield  | أقرب تسمية أخرى | 0.197 | 0.233  | 0.256 | 0.257

===== الاقتراح =====
maxDistance المقترح: 0.0677 (الحالي: 0.1)
minMargin المقترح: 0.2000 (الحالي: 0.2)

القوالب الصالحة: 30، المتجاهلة: 0، التسميات: shield, sword, wall

===== الخربشات السلبية =====
عدد الخربشات: 200 (بذرة 3003)
نسبة الرفض: 193/200 = 96.5%
توزيع التسميات المقبولة خطأ: wall=4، sword=3
أسباب الرفض: too_far=193

===== زمن التعرف =====
متوسط زمن recognize: 11.3487 مللي ثانية على 500 استدعاء.
```

### التحقق في المتصفح (Chrome headless + CDP بأحداث ماوس حقيقية)
- **`index.html`** (خادم HTTP محلي مؤقت داخل سكربت الاختبار، جولة واحدة):
  - خط عمودي → `lastRecognition`: accepted=true، `label=wall`، `distance=0.022`، `score=0.781`، `margin=0.855`، التوست `wall 78%`، سطر التشخيص `recognized: wall d=0.022 score=0.78 margin=0.86 | 2nd: sword d=0.152`.
  - خط مائل 45° → `sword`، `distance=0.021`، `score=0.794`، `margin=0.898`، التوست `sword 79%`، السطر `recognized: sword d=0.021 score=0.79 margin=0.90 | 2nd: wall d=0.201`.
  - دائرة → `shield`، `distance=0.048`، `score=0.517`، `margin=0.819`، التوست `shield 52%`، السطر `recognized: shield d=0.048 score=0.52 margin=0.82 | 2nd: wall d=0.266`. اللقطة `reports/task-4-game.png` التُقطت في هذه اللحظة (التوست ظاهر فوق الدائرة، الإطار المحيط، سطرا التشخيص، والقتال مستمر).
  - خربشة في جولة جديدة (صفحة أُعيد تحميلها) → accepted=false، `label=null`، `reason=too_far`، `best=sword d=0.167`، التوست `?`، السطر `rejected(too_far): best sword d=0.167 | 2nd: shield d=0.185`، وكانت القيمة `winner=null` أثناء الجولة.
  - Console: **لا أخطاء ولا تحذيرات** في جميع الخطوات.
- **`tests/draw-lab.html`**:
  - رسم خط عمودي → اللوحة: «الرمز: wall — الدرجة: 78% — الهامش: 0.855 — المسافة: 0.022» والجدول `wall 0.022 / sword 0.152 / shield 0.223`.
  - خط عمودي ثانٍ → «wall — 81% — 0.853 — 0.019» والجدول `wall 0.019 / sword 0.131 / shield 0.226`.
  - خط مائل → «sword — 79% — 0.898 — 0.021» والجدول `sword 0.021 / wall 0.201 / shield 0.257`.
  - دائرة → «shield — 52% — 0.819 — 0.048» والجدول `shield 0.048 / wall 0.266 / sword 0.268`.
  - حُفظت عينات: `wall: 2`، `sword: 1` (المجموع 3). الضغط على «تقييم العينات المحفوظة» عرض:
    - الإجمالي 3، الدقة 2/3 = 66.7%، الخطأ المقبول 0/3 = 0.0%، الرفض 1/3 = 33.3% (`too_far=1`).
    - لكل تسمية: `wall: 2 / 2 / 0 / 0`، `sword: 1 / 0 / 0 / 1`.
    - مصفوفة الالتباس: `wall: wall=2`، `sword: rejected=1`.
    - الاقتراح: `maxDistance: 0.0246`، `minMargin: 0.2000`، مع تحذير أن `sword` لديها عينة واحدة فقط.
  - اللقطة الكاملة `reports/task-4-lab.png` (1247×1370) تُظهر لوحة الرسم، لوحة نتيجة التعرف والجدول، العداد، ونتيجة التقييم.
  - Console: **لا أخطاء ولا تحذيرات**.
- **اللعبة بدون `data/templates.js`**: حُجب الملف عمدًا عبر الخادم (404)؛ عند التشغيل `recognizer === null`، رسم gesture لم يُنتج `lastRecognition` ولا `toast` ولم يُرمَ أي استثناء JS، والقتال استمر وانتهى بفوز `blue`. الخطأ الوحيد في Console هو 404 المتوقع لملف السكربت المحجوب.

## 9. مشاكل معروفة وأشياء تحتاج انتباه

- **درجة القبول منخفضة للأشكال الجيدة**: لأن `score = 1 - distance / maxDistance`، ومع `maxDistance = 0.1` تعطي دائرة مثالية مسافة ~0.048 درجة 52% فقط. هذا سلوك متوقع من الصيغة المطلوبة وليس خطأً، لكنه قد يبدو للمستخدم منخفضًا رغم قبول الرسم.
- **الخربشات المقبولة**: 7 من 200 خربشة (3.5%) قُبلت كـ wall (4) أو sword (3) عند `maxDistance=0.1`؛ معظمها خطوط عشوائية تشبه قطعًا مستقيمة. لو رُفع `maxDistance` قليلًا سيرتفع الخطأ المقبول بسرعة (عند 0.25 قُبل 91/200).
- **حد الفصل بين wall وsword**: يعتمد $P على الاتجاه المطلق (ممنوع الدوران)، لذا خط قريب جدًا من العمودي (±~10°) يُصنَّف wall، وخط قريب من الأفقي قد يُرفض أو يلتبس. هذا مقصود لتمييز الرمزين لكنه حساس لدقة رسم المستخدم.
- **الزمن**: متوسط `recognize` على 30 قالبًا في `vm` تراوح بين ~8.85 و15.12 مللي ثانية على هذا الجهاز؛ في المتصفح لم يظهر تأخر ملحوظ. عند زيادة عدد القوالب (عينات مستخدم كثيرة) سيزيد الزمن خطيًا مع عدد القوالب؛ لم يُضف أي تسريع لأن المطلوب $P خام.
- **`draw-lab.html` لا يمرر خيارات للتقيم**: يستخدم `CONFIG.recognizer` الحالي فقط؛ لا توجد وسيلة في الواجهة لتجربة `maxDistance`/`minMargin` مؤقتًا (متاح عبر `tools/evaluate.js --max-distance ...`).
- **التقييم في المختبر قد يعطي اقتراحًا غير موثوق بعينات قليلة**: مثال اللقطة أعطى اقتراح `maxDistance=0.0246` من عينتين wall فقط؛ التحذير يظهر لكن الرقم يبقى معروضًا.
- **التوست يتقدم خطوة `dt` في إطار إنشائه**: لأن `handleGesture` يُستدعى داخل `drawing.update(dt)` ثم يُزاد `toast.age` فورًا في نفس الإطار؛ المدة الفعلية أقصر بإطار واحد (تحقق المحاكاة من بقائه ضمن ~1.2s). نفس الأسلوب المستخدم مع تلاشي الرسم في المهمة 3.
- **توقف الجولة أثناء الرسم**: الجولة تنتهي تلقائيًا بعد ~12 ثانية وتستدعي `endRound` الذي يمسح الرسم و`lastRecognition` و`toast` ويمنع الرسم؛ أي gesture لم يكتمل قبل النهاية يُلغى بصمت (سلوك المهمة 3، لكنه ظهر أثناء اختبار CDP البطيء).
- **`addSample` يقبل تسمية فيها مسافات فقط** (تفحص الطول فقط) بينما `import-samples` تقصّ التسميات وتتحقق من عدم فراغها بعد القص؛ تفصيل بسيط غير مؤثر حاليًا.
- **`evaluate.js` يعيد استخدام `validSamples` للزمن** حتى لو كانت القوالب هي عينات JSON؛ لا مشكلة حاليًا.
- عند حذف `data/templates.js` سيظهر خطأ تحميل مورد 404 في Console المتصفح (طبيعي لأن وسم `<script>` يشير إلى ملف غير موجود) لكن اللعبة نفسها لا تُظهر أي استثناء JS.

## 10. اقتراحات للمهمة التالية

- **قوة التمييز بين الرموز**: الفرق الأضعف هو wall مقابل sword (زاوية العمودي/المائل) والخربشات القريبة من خط مستقيم. عند إضافة عناصر أو تأثيرات، يُفضّل اختبار العتبات على رسومات بشرية حقيقية من المختبر بعد استيرادها، ومراجعة `maxDistance`/`minMargin` عبر `evaluate.js` بدل الاعتماد على العينات الاصطناعية.
- **زيادة عينات المستخدم**: استبدال القوالب عبر `tests/draw-lab.html` ثم `import-samples.js` ثم `evaluate.js`؛ الانتباه إلى أن `data/templates.js` سيصبح `meta.source = "user"` وعندها يتخطى `simulate.js` تأكيد `label === 'wall'` لكنه يظل يتحقق من الشكل.
- **إعادة النظر في `score`** لاحقًا إن أردت درجة أكثر ودية للمستخدم (مثلًا تطبيع بعيدًا عن `maxDistance`) — لكن هذا تغيير في التعريف المطلوب حاليًا ويجب أن يكون بقرار المهندس.
- **استخدم `lastRecognition`** مباشرة في المهمة التالية لربط الرمز بعنصر/حبر؛ تذكّر أن `recognized` فقط مسموح للقبول وأن `label === null` عند الرفض، وأن `result.distances` يحوي مسافة كل تسمية للتشخيص.
- **حدود الأداء**: إذا كبرت القوالب، فكّر في تقليل `templateCount` أو إضافة هامش رفض مبكر قبل حساب كل القوالب (حاليًا كل استدعاء يحسب كل القوالب)؛ القياس الحالي ~11 مللي ثانية لـ 30 قالبًا.
- **تجربة العتبات من المختبر**: يمكن إضافة حقول صغيرة لـ `maxDistance`/`minMargin` في `draw-lab.html` لاحقًا لتجربة العتبات دون سطر أوامر (غير مطلوبة في هذه المهمة ولم تُضف).
