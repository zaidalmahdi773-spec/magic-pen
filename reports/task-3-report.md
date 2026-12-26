# تقرير المهمة 3: التقاط الرسم من الماوس/اللمس + إصلاح حركة المشي

## 1. ملخص

- أصبح اللاعب الأزرق يرسم على اللوحة بالماوس أو اللمس أو القلم، ويُلتقط كل رسم كـ gesture بصيغة بيانات ثابتة (`DrawingInput` في `drawing.js`) دون أي تأثير على القتال.
- الخط يظهر أثناء الرسم بشفافية كاملة ثم يتلاشى بعد اكتمال الـ gesture (بعد مهلة أو عند رفع الإصبع السادس)، مع إطار محيط وسطر تشخيص اختياريين.
- أُصلحت حركة المشي في `stickman.js` وفق الصيغة المقترحة: فخذ يتأرجح جيبياً، وركبة تنثني فقط أثناء تقدم الساق، وأُضيف صف مشي رابع في المعرض.
- حُذف المفتاحان الميتان `CONFIG.fighter.attackLunge` و`CONFIG.fighter.hurtRecoil`، وأُضيف `CONFIG.drawing` ومفتاحا عرض التشخيص.
- أُنشئ اختبار الرسم `tests/drawing.test.js` ومختبر جمع العينات `tests/draw-lab.html`، ونجحت كل الاختبارات والمتصفح بلا أخطاء.

## 2. الملفات

| الملف | الحالة | ما تغيّر |
|---|---|---|
| `config.js` | عُدّل | حذف `fighter.attackLunge` و`fighter.hurtRecoil`، تعديل `stick.pose.walk`، إضافة `drawing` و`drawing.debug` و`debug.showGestureInfo` و`debug.showGestureBounds`. |
| `stickman.js` | عُدّل | إعادة كتابة `stickWalkParams` بمنطق الفخذ/الركبة الجديد (الطور للرجل الخلفية `walkPhase + π`، الانثناء `kneeBend * max(0, cos φ)`). |
| `drawing.js` | أُنشئ | فئة `DrawingInput` كاملة: التقاط المؤشرات، بناء الـ gesture، التلاشي، الرسم والتشخيص. |
| `game.js` | عُدّل | إنشاء `drawing` بعد الـ canvas، استدعاء `drawing.update` أول `update`، `drawing.render` و`renderDebug` آخر `render`، `clear`/`setEnabled` في `startRound` و`endRound`. لا تغيير في منطق القتال. |
| `index.html` | عُدّل | `touch-action: none` و`user-select: none` على الـ canvas، وإضافة `<script src="drawing.js">` بين `fighter.js` و`game.js`. |
| `tests/simulate.js` | عُدّل | تحميل `drawing.js` مع canvas وهمي موسّع (addEventListener/removeEventListener/style/setPointerCapture/getBoundingClientRect)، تأكيدات معايير المشي أ–و، اختبار أحداث رسم أثناء الجولة وعدم تأثيرها على النتيجة. |
| `tests/drawing.test.js` | أُنشئ | اختبار حتمي بـ vm وmock للـ canvas والـ ctx، يغطي 16 بنداً من متطلبات الـ gesture. |
| `tests/draw-lab.html` | أُنشئ | صفحة مختبر جمع العينات: لوحة رسم، تسمية مع datalist، حفظ/تراجع/مسح/نسخ JSON، عدّاد عينات وtextarea للتصدير. |
| `tests/pose-gallery.html` | عُدّل | صف رابع بعنوان walk بثمانية أطوار `k*π/4`، وارتفاع الـ canvas أصبح 600. |
| `.freebuff/preview-server.js` | عُدّل | خادم معاينة تطويري فقط (ليس جزءاً من اللعبة): أُضيفت أسماء `drawing.js` و`tests/draw-lab.html` و`tests/drawing.test.js` إلى قائمة الملفات المسموحة. |
| `reports/task-3-drawing.png` | أُنشئ | لقطة خط أزرق أثناء الرسم داخل اللعبة. |
| `reports/task-3-lab.png` | أُنشئ | لقطة مختبر الرسم بعد رسم gesture وحفظها. |
| `reports/task-3-gallery.png` | أُنشئ | لقطة المعرض بعد إضافة صف المشي. |
| `reports/task-3-report.md` | أُنشئ | هذا التقرير. |

لم يُحذف أي ملف.

## 3. الواجهات العامة

### صيغة الـ gesture (تُمرَّر إلى `onGesture(gesture)`)

```
gesture = {
  id: number,            // معرّف متزايد يبدأ من 1 لكل gesture مقبولة (لا يُصفَّر بـ clear)
  owner: string,         // 'blue' (من options.owner أو CONFIG.drawing.owner)
  strokes: Array<Array<{ x: number, y: number, t: number }>>,
                         // x,y: إحداثيات canvas الداخلية بالبكسل (0..900, 0..450)
                         // t: ثوانٍ منذ بداية الـ gesture؛ أول نقطة في أول خط t = 0
  bounds: {
    minX: number, minY: number, maxX: number, maxY: number,   // بكسل (إحداثيات canvas)
    width: number, height: number,                            // بكسل (maxX-minX, maxY-minY)
    centerX: number, centerY: number                          // بكسل
  },
  pointCount: number,    // مجموع نقاط كل الخطوط
  strokeCount: number,   // عدد الخطوط
  duration: number       // ثوانٍ: أكبر t بين كل النقاط
}
```

### `DrawingInput`

- `constructor(canvas, options = {})` — `options.owner` اختياري (الافتراضي `CONFIG.drawing.owner = 'blue'`). يضبط `canvas.style.touchAction = 'none'` ويسجّل مستمعي `pointerdown` و`pointermove` و`pointerup` و`pointercancel` على الـ canvas. `enabled` يبدأ `true`.
- `onGesture: ((gesture) => void) | null` — خاصية عامة، الافتراضي `null` في اللعبة وفي المختبر تُعيَّن دالة.
- `enabled: boolean` — خاصية عامة.
- `setEnabled(value): void` — يحوّل `value` إلى boolean. عند `false`: يلغي الخط الجاري (ويحرر capture)، يفرغ `current` ويصفّر مؤقت الاكتمال. لا يمس `fading` ولا عدّاد الـ id.
- `update(dt: number): void` — يزيد `clock` بمقدار `dt` (بالثواني). إن لم يكن هناك مؤشر نشط و`current.strokes` غير فارغة والمؤقت يعمل: يزيد المؤقت بـ `dt` وعند بلوغ `gestureTimeout` يستدعي داخلياً `completeGesture()` (وبالتالي `onGesture` تُستدعى **متزامنة داخل `update`** عند بلوغ المهلة، أو **داخل معالج `pointerup`** فوراً عند بلوغ `maxStrokesPerGesture`). ثم يزيد `age` لكل عنصر في `fading` بـ `dt` ويحذف ما بلغ `age >= fadeDuration`.
- `render(ctx): void` — يرسم الخطوط بترتيب: المتلاشية (`fading`) ثم خطوط `current` المكتملة ثم الخط النشط `activeStroke`. اللون `CONFIG.colors[owner]`، `lineWidth = CONFIG.drawing.lineWidth`، `lineCap`/`lineJoin = 'round'`. الشفافية: `strokeAlpha * (1 - age/fadeDuration)` للمتلاشي، و`strokeAlpha` للجاري/النشط. كل خط `beginPath` ثم `moveTo` ثم `lineTo`... ثم `stroke` (الخط ذو النقطة الواحدة لا يُرسم). يحيط بكل شيء `save/restore`.
- `renderDebug(ctx): void` — إن كان `CONFIG.debug.showGestureInfo` صحيحاً يرسم نصاً واحداً بخط `12px monospace` ولون `#94a3b8` في أعلى اليسار (padding 10): `gesture #ID strokes=S points=P size=WxH dur=Ds` (W,H مقربة لصحيح، D بمنزلتين) لآخر gesture، أو `rejected: REASON` لآخر رفض، أو `draw to test` إن لم يحدث شيء. إن كان `CONFIG.debug.showGestureBounds` صحيحاً أيضاً يرسم `strokeRect` حول `bounds` لآخر gesture أو آخر رفض بخط 1px متقطع (4,4) وشفافية 0.5 ولون `#94a3b8`.
- `clear(): void` — يلغي الخط النشط (ويحرر capture)، يفرغ `current` و`fading`، ويوقف المؤقت. لا يصفّر `gestureCount` ولا `lastGesture`/`lastRejected`/`clock`.
- `destroy(): void` — يزيل المستمعين الأربعة من الـ canvas.
- `toCanvasPoint(event): { x: number, y: number }` — `x = (clientX - rect.left) * (canvas.width / rect.width)` و`y` بالمثل، ثم تثبيت ضمن `[0, canvas.width]` و`[0, canvas.height]`.
- خصائص قابلة للقراءة: `current` (`{ strokes }` الخطوط الجارية المكتملة للـ gesture الحالية)، `activeStroke` (مصفوفة نقاط الخط الجاري أو `null`)، `activePointerId` (number أو null)، `fading` (`Array<{ strokes, age }>`، `age` بالثواني)، `lastGesture` (gesture أو null)، `lastRejected` (`{ reason: 'too_small', bounds }` أو null)، `gestureCount` (number)، `clock` (ثوانٍ)، `config` (مرجع `CONFIG.drawing`)، `owner` (string).

### ترتيب الأحداث

- عند `pointerdown` مؤهل: `preventDefault()` ثم `setPointerCapture(pointerId)` داخل try/catch، حفظ `activePointerId`، إيقاف المؤقت، تسجيل `gestureStartClock = clock` إن كانت `current.strokes` فارغة، وبدء `activeStroke` بالنقطة الأولى (t = 0).
- `pointermove` للمؤشر النشط فقط: تُضاف النقطة إن كانت المسافة من الأخيرة `>= minPointDistance` وعدد نقاط الخط `< maxPointsPerStroke`.
- `pointerup`: تُضاف نقطة أخيرة إن اختلفت عن السابقة وعدد النقاط `< maxPointsPerStroke`؛ يُحسب طول المسار، فإن كان `< minStrokeLength` يُهمل الخط، وإلا يُضاف إلى `current.strokes`. يتحرر capture ويُصفَّر `activePointerId`. إن بلغ عدد الخطوط `maxStrokesPerGesture` → `completeGesture()` فوراً في نفس المعالج؛ وإلا إن كانت هناك خطوط → `gestureTimer = 0`.
- `completeGesture()`: يحسب `bounds`/`pointCount`/`duration`، ينقل الخطوط إلى `fading` بعمر 0 (حتى المرفوضة)، يفرّغ `current`. إن كان `max(width, height) < minGestureSize` يسجل `lastRejected = { reason: 'too_small', bounds }` ولا يستدعي `onGesture`. وإلا `gestureCount++`، يبني الـ gesture بـ `id = gestureCount`، يضبط `lastGesture` و`lastRejected = null`، ثم `onGesture(gesture)`.
- `pointercancel`: يحذف `activeStroke` فقط ويحرر المؤشر، مع الإبقاء على الخطوط السابقة في `current` (وإعادة تشغيل المؤقت إن وُجدت).
- لا يُستخدم `setTimeout`/`Date`/`performance.now` إطلاقاً داخل `drawing.js`؛ كل الزمن من `update(dt)`.

### صيغة JSON في المختبر

```json
{
  "canvas": { "width": 900, "height": 450 },
  "samples": [
    { "label": "shield", "strokes": [ [[x,y],[x,y], ...], ... ] }
  ]
}
```
الإحداثيات مقربة لمنزلة عشرية واحدة، بلا `t` وبلا `bounds`.

### تعديلات `tests/simulate.js`

- `loadScripts` أصبح يحمّل `['config.js','stickman.js','fighter.js','drawing.js','game.js']`.
- canvas الوهمي يملك `addEventListener`/`removeEventListener` (تخزين المعالجين) و`setPointerCapture`/`releasePointerCapture` (تسجيل الاستدعاءات) و`style` و`getBoundingClientRect` (900x450 ⇒ 1:1).
- `readGame` يعيد `{ blue, red, winner, firstStriker, CONFIG, drawing }`.
- اختبار `drawing during round` يرسل أحداث مؤشر وهمية أثناء جولة حقيقية.

## 4. إضافات CONFIG

| المفتاح | القيمة | ملاحظة |
|---|---|---|
| `fighter.attackLunge` | — | **حُذف** |
| `fighter.hurtRecoil` | — | **حُذف** |
| `stick.pose.walk.legSwing` | `0.8` | كان 0.55 سابقاً (داخل النطاق المقترح 0.7–0.9) |
| `stick.pose.walk.kneeBend` | `1.1` | كان 0.7 سابقاً (داخل النطاق المقترح 0.9–1.2) |
| `drawing.owner` | `'blue'` | |
| `drawing.lineWidth` | `5` | |
| `drawing.strokeAlpha` | `0.9` | |
| `drawing.minPointDistance` | `3` | |
| `drawing.maxPointsPerStroke` | `800` | |
| `drawing.minStrokeLength` | `8` | |
| `drawing.minGestureSize` | `20` | |
| `drawing.gestureTimeout` | `0.35` | |
| `drawing.maxStrokesPerGesture` | `6` | |
| `drawing.fadeDuration` | `0.5` | |
| `drawing.debug.font` | `'12px monospace'` | إضافة تصميمية لتجميع أرقام التشخيص في CONFIG |
| `drawing.debug.color` | `'#94a3b8'` | |
| `drawing.debug.boundsAlpha` | `0.5` | |
| `drawing.debug.boundsLineWidth` | `1` | |
| `drawing.debug.boundsDash` | `[4, 4]` | |
| `drawing.debug.textPadding` | `10` | |
| `debug.showGestureInfo` | `true` | |
| `debug.showGestureBounds` | `true` | |

`CONFIG.debug.showSkeleton` بقي `false`، `CONFIG.debug` القديمة (`pointRadius`, `lineWidth`, `color`) لم تتغير.

## 5. ترتيب السكربتات والاستدعاءات

### `index.html`

`config.js` → `stickman.js` → `fighter.js` → `drawing.js` → `game.js`

### كل إطار (`gameLoop`)

`dt = min((timestamp - previousTime)/1000, CONFIG.maxDeltaTime)` ثم:

**`update(dt)`**
1. `drawing.update(dt)` (أول شيء، قبل فحص الفائز)
2. `blue.update(dt, red)`
3. `red.update(dt, blue)`
4. إن كان `winner !== null` → خروج
5. `first.tryAttack(second)` ثم `second.tryAttack(first)` (الأولوية بالتبادل حسب `firstStriker`)
6. إن كان `red.state === 'dead'` → `endRound('blue')`، وإلا إن كان `blue.state === 'dead'` → `endRound('red')`

**`render()`**
1. `drawBackground()` (خلفية، أرض، خط أرض)
2. `drawHealthBar(blue)` ثم `drawHealthBar(red)`
3. `drawFighter(blue)` ثم `drawFighter(red)` (داخل كلٍ `drawStickFigure`)
4. `drawing.render(ctx)`
5. `drawing.renderDebug(ctx)`

`startRound()`: `drawing.clear()` ثم `drawing.setEnabled(true)` ثم إنشاء المقاتلين وإعادة ضبط الحالة.  
`endRound(side)`: `drawing.setEnabled(false)` ثم `drawing.clear()` ثم إظهار البطاقة وتركيز زر الإعادة.

## 6. قرارات التصميم

- أُضيفت مفاتيح `CONFIG.drawing.debug` (font/color/alpha/lineWidth/dash/textPadding) التزاماً بقاعدة "كل رقم له معنى في CONFIG" بدل كتباتها داخل الدوال.
- في `renderDebug` يُعرض `strokeRect` أيضاً لآخر gesture مرفوضة (لا فقط المقبولة)، لأن ذلك يفيد التغذية البصرية الراجعة عند الرفض؛ ويبقى الإطار مرئياً حتى بعد انتهاء تلاشي الخطوط التابع لـ `DrawingInput` (المتطلب ذكر "فوق الـ gesture المتلاشية").
- عند `pointercancel` مع وجود خطوط مكتملة سابقة في `current`، يُعاد تشغيل `gestureTimer = 0` حتى لا تبقى الـ gesture الجارية معلّقة بلا اكتمال بعد إلغاء الخط الجاري.
- `setEnabled(false)` يفرغ `current` والخط النشط والمؤقت فقط ولا يمس الخطوط المتلاشية ولا `lastGesture` (المتطلب: "يُلغى الخط الجاري وتُمسح الـ gesture الجارية").
- `traceStroke` لا ينفذ `stroke()` لخط من نقطة واحدة، فلا تظهر نقطة مفردة قبل أول حركة (وهذا متسق مع اعتبار الخط القصير نقرة مهملة).
- `completeGesture` تُستدعى متزامنة من `update` أو من `pointerup`؛ لا مؤقتات خارجية.

## 7. انحرافات عن التعليمات

لا يوجد. كل البنود نُفذت كما طُلبت، مع الإضافات التوضيحية المذكورة في "قرارات التصميم".

## 8. الاختبارات

### `node --check`

نجح على: `config.js`, `stickman.js`, `fighter.js`, `drawing.js`, `game.js`, `tests/simulate.js`, `tests/drawing.test.js`.

### `node tests/drawing.test.js` — خرج بالرمز 0

- **Passed checks: 110، Failed checks: 0.**
- يغطي البنود الـ16 كلها: تحويل الإحداثيات وتثبيتها (4 تأكيدات)، خط عمودي 100→200 مع مهلة 0.4s (عدد الـ gestures، strokeCount، bounds، pointCount، تزايد t وأول t=0)، minPointDistance، maxPointsPerStroke (800)، النقرة، فصل الخطوط بمهلة 0.2/0.5s، maxStrokesPerGesture=6 الفوري، رفض `too_small`، enabled/setEnabled، المؤشر الثاني، زر الماوس غير الأيسر واللمس، pointercancel، التلاشي وشفافية render، clear، preventDefault وcapture، وعدم رمي استثناءات من render/renderDebug.

### `node tests/simulate.js` — خرج بالرمز 0

- **Passed checks: 44894، Failed checks: 0.**
- معايير المشي الرقمية على 16 طوراً `k*π/8` ولـ `facing = 1` و`-1`:
  - أ. **أقصى فصل أفقي بين القدمين: 52.879 بكسل** (المطلوب ≥ 24).
  - ب. **أقصى ارتفاع للقدم الأعلى: 12.738 بكسل** (المطلوب ≥ 6).
  - ج. الدورية عند `φ + 2π` بخطأ < 1e-6: ناجحة.
  - د. **أقصى إزاحة لأي مفصل بين طورين يفصل بينهما 0.1 راديان: 3.409 بكسل** (المطلوب ≤ 5).
  - هـ. أطوال العظام ثابتة، وأخفض قدم بين 0 و0.01 في كل الأطوار.
  - و. **أصغر فرق بين القدمين: 8.054 بكسل** (المطلوب > 2)، ولم تُحتج أي أطوار لتسامح التقاطع (crossingTolerancePhases = 0).
- الجولة بلقطات زمنية مختلفة: 16.67ms → 12.07s، 33.33ms → 12.47s، 6.94ms → 12.12s، 50ms → 12.10s؛ الفائزون أزرق → أحمر → أزرق؛ الصحة 4/0؛ الضربات 12/13 حسب الفائز (كلها ضمن النطاق 11.5–13.0s).
- اختبار «الرسم أثناء الجولة»: أُرسلت أحداث pointerdown/move/up وهمية أثناء جولة كاملة، واكتملت gesture واحدة (id=1، owner='blue'، خط واحد، نقاط ≥ 10)، ولم تتغير النتيجة (الفائز، الصحة 4/0، الضربات) عن الجولة المرجعية، وبعد `endRound` صار `enabled=false` و`current` و`fading` فارغين.
- تأكيدات `drawing` في بداية الجولة: `enabled === true`، نص التشخيص يبدأ `draw to test`.

### التحقق في المتصفح

- أداة المعاينة المدمجة تعذّر التقاط إطار بعد استئناف الجلسة (webview لا يُركَّب: "produced no frames")، لذا تم التحقق عبر **Google Chrome headless** مع **CDP** وإرسال أحداث ماوس حقيقية (`Input.dispatchMouseEvent`: mousePressed/mouseMoved/mouseReleased) وليس أحداث PointerEvent اصطناعية بـ JavaScript؛ الصفحات قُدمت عبر الخادم المحلي `http://127.0.0.1:8765`.
- `tests/pose-gallery.html`: canvas 900×600، أربعة صفوف؛ صف walk الرابع يُظهر خطوة واضحة (ساق للأمام وأخرى للخلف، وركبة مثنية في أطوار العبور)؛ Console بلا أخطاء/تحذيرات.
- `tests/draw-lab.html`: رُسمت gesture من خطين (144 نقطة، الإطار 120×150)، بعد 0.8s كُتبت التسمية `shield` وضُغط «حفظ العينة»: `counts = "العينات المحفوظة: 1 — shield: 1"`، والـ JSON يحتوي `canvas {900,450}` وعينة `shield`؛ Console بلا أخطاء.
- `index.html`: أُمسك زر الماوس وسُحب فوق الـ canvas أثناء القتال ثم أُخذت اللقطة قبل رفع الزر (الخط الأزرق ظاهر، النص `draw to test`، شخصيتان تتقاتلان)؛ `winner === null` و`drawing` موجود؛ Console بلا أخطاء. (تؤكد المحاكاة كذلك عدم تأثر نتيجة الجولة.)
- اللقطات: [task-3-drawing.png](task-3-drawing.png)، [task-3-lab.png](task-3-lab.png)، [task-3-gallery.png](task-3-gallery.png).

## 9. مشاكل معروفة وأشياء تحتاج انتباه

- **بيئة المعاينة**: أداة `preview_screenshot` المدمجة فشلت مؤقتاً بأخطاء "preview webview is not being composited"؛ التحقق البصري أُجري عبر Chrome headless/CDP كما ذُكر. هذا خلل بيئة وليس في الكود.
- `drawing.js` يرسم الخط النشط فقط بعد وجود نقطتين على الأقل (النقطة المفردة لا تُرسم)، وهو سلوك متوقع لكنه قد يبدو كتأخر بسيط في ظهور أول بكسل.
- نص التشخيص أثناء وجود خط نشط يعرض معلومات آخر gesture مكتملة (وليس مسودة الرسم الحالية)؛ عند عدم وجود أي gesture سابق يظل `draw to test` أثناء الرسم — مطابق للقواعد لكنه قد يربك المستخدم.
- `renderDebug` يعرض الإطار المحيط لآخر gesture أو آخر رفض **حتى بعد انتهاء تلاشي الخطوط** (الإطار هنا لا يتلاشى)، وهذا مقصود للتجربة مع `showGestureBounds: true`؛ يجب إطفاء مفتاحي التشخيص لاحقاً عند الإنتاج.
- في `update(dt)` الذي يكتمل فيه gesture، يُطبَّق `dt` نفسه على `age` للعنصر المضاف حديثاً إلى `fading` في الإطار نفسه، فيبدأ عمر التلاشي من `dt` بدلاً من 0 (فرق إطار واحد أقصاه 0.05s). غير مؤثر على الاختبارات (فترة التلاشي الكلية لا تزال ≥ fadeDuration).
- `clear()` لا يصفّر `lastGesture`/`lastRejected`، لذا يبقى آخر ملخص ظاهراً في التشخيص بعد `startRound()` حتى أول gesture جديدة أو أول رفض؛ ومطلوب فقط ألا تبقى خطوط مرئية، وهذا محقق.
- الخطوط المرسومة في المختبر تُحفظ بمرجع مصفوفة `strokes` نفسه؛ لا يوجد تعديل لاحق على الـ gesture فالمشاركة آمنة حالياً، لكن أي مهمة قادمة تعدّل العينات يجب أن تنسخها.
- `.freebuff/preview-server.js` خادم تطوير محلي فقط ولم يُعتبر جزءاً من تسليم اللعبة.

## 10. اقتراحات للمهمة التالية

- مهمة التعرف ستستهلك `gesture.strokes`؛ اعتمد على عينة `tests/draw-lab.html` (wall/sword/shield) كقوالب أولية، ويفضل تطبيع الرسم (إزاحة مركز `bounds.centerX/centerY` وتقسيم على `max(width,height)` أو قطر واعٍ) ثم إعادة أخذ عينات ثابتة العدد (resampling) قبل المقارنة، لأن سرعة ونمط الرسم يختلفان بين الماوس واللمس.
- انتبه إلى أن المسافة بين النقاط 3px تحدّ من دقة الأشكال الصغيرة، وأن `minGestureSize = 20` يرفض الرموز الصغيرة؛ قد تحتاج لضبطهما عند اختبار القوالب.
- الـ gesture قد يحتوي حتى 6 خطوط و800 نقطة لكل خط؛ خوارزمية المقارنة يجب أن تتعامل مع تعدد الخطوط وترتيبها واتجاه رسمها (ويمكن اعتبار الانعكاس/إعادة الترتيب حسب الحاجة للمهمة).
- وقت كل نقطة `t` بالثواني متوفر في الـ gesture لكن غير مُصدَّر في JSON المختبر؛ إن احتاجت المهمة القادمة ميزات زمنية (اتجاه/سرعة الرسم) فيجب إضافة `t` إلى التصدير.
- راقب تراكم `fading` عند الرسم السريع (كل gesture يبقى 0.5s)؛ الأداء حالياً ممتاز لكن مع عدة gestures متتالية تزيد كلفة الرسم قليلاً.
- المفتاحان `CONFIG.debug.showGestureInfo` و`showGestureBounds` مفعّلان حالياً؛ ضعهما في حسبان اختبارات المهمة القادمة إن اعتمدت على نص التشخيص، واقترح إطفاؤهما في مرحلة الإنتاج.
