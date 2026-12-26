# تقرير المهمة 13: أداة التوازن، الإبطاء أثناء الرسم، ومؤثرات الضربات

## 1. ملخص

- أُضيفت أداة `tools/balance.js`: تشغّل `Simulation` في Node بلا DOM، بخطوة ثابتة `1/60`، والأزرق لا يرسم (`NullController`)، والأحمر `AiController` بالمستويات `easy`/`normal`/`hard`، 100 بذرة لكل مستوى مع تبديل أولوية الضربة، وحد جولة 180 ثانية.
- أُضيف الإبطاء أثناء الرسم: `simDt = dt * 0.35` ما دامت الإيماءة قيد الرسم أو تنتظر الاكتمال، مع رصيد تركيز 1.5 ثانية حقيقية ينقص أثناء الإبطاء ويتعبأ `0.5` ثانية لكل ثانية خارجه. الأرقام في `CONFIG.focus`، ويظهر شريط تركيز صغير تحت شريط الحبر.
- أُضيف `fx.js` كما هو، ويُحمّل قبل `game.js`. `Game` ينشئ `createFx(1, { groundY: CONFIG.groundY })`، ويستدعي `fx.update(dt)` ثم `fx.consumeHitStop(simDt)`. عند `simDt === 0` لا تُستدعى المتحكمات ولا `sim.step` ولا `handleEvents` ويستمر الرسم.
- رُبطت المؤثرات بالأحداث: لكمة = `light`، قذيفة على مقاتل = `heavy`، موت = `kill`، `item_hit` = `light`، بلا `impact` مكرر للضربة نفسها. الموضع صدر المقاتل من `fighter.pose`، والاتجاه من المهاجم إلى المصاب. بعد العرض: `fx.draw(ctx)` ثم `canvas.style.transform` من `shakeOffset()` (صفر أثناء الرسم). `fx.reset()` مع كل جولة.
- `?fx=off` يعطّل المؤثرات والإبطاء معًا. الاختبارات القديمة تستخدمه تلقائيًا (`tests/helpers/harness.js`) فبقيت بصمات golden كما هي.
- النتيجة النهائية: **TOTAL 51366 ناجحًا / 0 فاشل** في 127.92 ث (قبل العمل: 51331 / 0 في 112.04 ث).

## 2. الملفات

| الملف | ما تغير |
|---|---|
| `fx.js` (جديد) | نسخة حرفية من الملف المرفق: `FX_CONFIG`، `createFxRandom`، `drawBrushStroke`، `createFx`. |
| `config.js` | إضافة `focus` فقط (`slowFactor`, `max`, `drainPerSecond`, `refillPerSecond`, `bar`). لا تغيير في أي رقم توازن قائم. |
| `drawing.js` | `DrawingInput.isGestureActive()`: ضربة قيد الرسم أو ضربات تنتظر الاكتمال. |
| `renderer.js` | `drawFocusBar(ctx, focus, bar)`، ويُستدعى داخل مرحلة `ink` فقط عند `active` أو `credit < max` (بلا مرحلة جديدة في `Renderer.STAGES`). |
| `game.js` | `parseModeQuery` يدعم `?fx=off`؛ `fx`/`fxEnabled`/`focusCredit`/`focusSlow` في الباني وفي `resetRoundUi`؛ `updateFocus`، `chestPoint`، `fxImpact`، `blowDirection`؛ `handleEvents` يربط المؤثرات؛ `frame` يمرّر `simDt` للمتحكمات والتسجيل والخطوة ويعرض المؤثرات والاهتزاز؛ `getState` يضيف `focus` و`fx`. |
| `index.html` | `<script src="fx.js"></script>` بعد `renderer.js` وقبل `game.js`. |
| `tests/helpers/harness.js` | `withDefaultFxOff(search)`: يضيف `fx=off` لأي استعلام لا يذكر `fx` (الافتراضي `?ai=off&fx=off`). |
| `tests/fx.test.js` (جديد) | 25 تأكيدًا: رصيد التركيز والإبطاء والتعبئة، تجمّد `tick` أثناء التوقف اللحظي، منع `impact` المكرر، `?fx=off`، وإعادة تشغيل تسجيل فيه خطوات مُبطأة. |
| `tools/balance.js` (جديد) | أداة التوازن (جدولها في القسم 8). |
| `tools/smoke.js` | كل زيارات `index.html` صارت `&fx=off` كي تبقى اللقطات القديمة كما هي؛ سيناريو جديد `fx hit moments` (5 تأكيدات ولقطتان للضربة + لقطة شريط التركيز). |
| `tests/golden/screens.json` | إضافة `smoke-fx-hit-1.png`, `smoke-fx-hit-2.png`, `smoke-fx-focus.png` (15 ملفًا). |
| `package.json` | سكربت `balance`. |
| `docs/INTERFACES.md` | قسم 25 لـ`fx.js`؛ `isGestureActive`، `drawFocusBar`، `parseModeQuery` (`fx`)، أعضاء `Game` الجديدة، `getState`، جدول `CONFIG.focus`، ترتيب السكربتات والاستدعاء. |
| `docs/ARCHITECTURE.md` | `fx.js` في جدول الملفات، وخطوات الإطار الجديدة (التركيز/التوقف/المؤثرات). |
| `docs/CONVENTIONS.md` | `fx.js` في ترتيب السكربتات؛ `FX_CONFIG` خارج `CONFIG`؛ `simDt` للتحكم/التسجيل؛ `?fx=off` في الاختبارات القديمة. |
| `README.md` | قسم «الإبطاء والمؤثرات»، `fx.js` و`tools/balance.js` في خريطة الملفات، وأمر التقرير. |
| `reports/smoke/smoke-fx-hit-1.png`, `-2.png`, `smoke-fx-focus.png` (جديدة) | لقطات المؤثرات وشريط التركيز. |

## 3. الواجهات العامة

| الاسم | التوقيع | الوصف |
|---|---|---|
| `FX_CONFIG` | `const FX_CONFIG = Object.freeze({...})` | أرقام المؤثرات: `hitStop {light:0.05, heavy:0.09, kill:0.25}`، `trauma`، `drops`، `maxShake 10`، `shakeDecay 2.2`، `gravity 900`، `burstLife 0.16`، `stainLife 5`، `maxDrops 300`، `maxStains 80`، `ink '#14110f'`. |
| `createFxRandom` | `createFxRandom(seed)` → `() => number` | mulberry32 حتمي للجزيئات. |
| `drawBrushStroke` | `drawBrushStroke(ctx, points, width, color)` → void | خط حبر رفيع الطرفين سميك الوسط. |
| `createFx` | `createFx(seed, { groundY })` → `{ impact, consumeHitStop, update, shakeOffset, draw, reset, counts }` | `impact(x, y, dir, kind)` مع `kind: 'light'|'heavy'|'kill'`؛ `consumeHitStop(dt)` يعيد `0` أثناء التوقف وإلا `dt`. |
| `DrawingInput.isGestureActive` | `()` → boolean | ضربة قيد الرسم أو ضربات تنتظر اكتمال الإيماءة، وبشرط `enabled`. |
| `drawFocusBar` | `(ctx, focus, bar)` → void | شريط رصيد التركيز؛ `focus = { credit, max }`. |
| `Game.updateFocus` | `(dt)` → boolean | يستهلك/يعيد رصيد التركيز ويعيد `true` عند الإبطاء. |
| `Game.chestPoint` | `(fighter)` → `{x, y}` | صدر المقاتل من `pose.neck` و`pose.hip`. |
| `Game.fxImpact` | `(x, y, dir, kind)` → void | تمرير التأثير إلى `fx` إن وُجد. |
| `Game.blowDirection` | `(attacker, victim)` → number | `-1` إن كان المهاجم يمين المصاب، وإلا `1`. |
| `parseModeQuery` | `(search)` → `{ red, blue, redDifficulty, blueDifficulty, fx }` | `?fx=off` يجعل `fx=false`؛ أي قيمة أخرى تُتجاهل. |
| `getState` | `()` → object | يضيف `focus {credit, max, slow}` و`fx {enabled}`. |

`tools/check-docs.js`: **58 ناجحًا / 0 فاشل** (19 ملف مصدر، 32 معفى) — بعد أن كان 53.

## 4. إضافات CONFIG

| المفتاح | القيمة | المعنى |
|---|---:|---|
| `focus.slowFactor` | `0.35` | `simDt = dt * slowFactor` أثناء الإبطاء. |
| `focus.max` | `1.5` | رصيد التركيز بالثواني الحقيقية. |
| `focus.drainPerSecond` | `1` | استهلاك الرصيد أثناء الإبطاء. |
| `focus.refillPerSecond` | `0.5` | إعادة التعبئة خارج الرسم (0.5 ث رصيد لكل ثانية). |
| `focus.bar` | `{x:20, y:90, width:200, height:4, background:'#000000', fill:'#38bdf8'}` | شريط التركيز تحت شريط الحبر. |

لم يُعدّل أي رقم توازن قائم في `CONFIG` أو `items.js` أو `stage/`.

## 5. ترتيب السكربتات والاستدعاء

`index.html`: ... `ai.js` ← `renderer.js` ← **`fx.js`** ← `game.js`.

الاستدعاء في الإطار:

1. `dt = min((timestamp - previousTime)/1000, CONFIG.maxDeltaTime)`.
2. `drawing.update(dt)` (زمن حقيقي) ← `ui.toast`/`ui.enemyToast` بـ`dt` الحقيقي.
3. `updateFocus(dt)` ← `simDt = slow ? dt * CONFIG.focus.slowFactor : dt`.
4. `fx.update(dt)` ← `simDt = fx.consumeHitStop(simDt)`؛ `hitStop = (advanced === 0 && simDt > 0)`.
5. إن لم يكن `hitStop`: المتحكمات `update(simDt, view)` ← `drainCommands` ← تسجيل/`sim.step(simDt)` أو `stepper.advance(simDt)` ← `handleEvents(events, dt)`.
6. `renderer.render({ ..., focus })` (شريط التركيز في مرحلة `ink`).
7. `fx.draw(ctx)` ← `canvas.style.transform = translate(...)` من `fx.shakeOffset()`، أو إزاحة صفرية أثناء الرسم.
8. `requestAnimationFrame`.

## 6. قرارات التصميم

- **`?fx=off` يعطّل الإبطاء أيضًا**: لازمة للتوافق، وإلا تغيّرت بصمات golden لأن اختبارات قديمة ترسم جدرانًا وأسهمًا. لذلك `updateFocus` يتطلب `fxEnabled`.
- **`hitStop` لا يوقف الإطار الأول (`dt=0`)**: التخطي يحدث فقط عندما كان `simDt > 0` ثم صار `0` بسبب التوقف اللحظي؛ بهذا يبقى `sim.step(0)` في الإطار الأول كما كان فلا تتغير golden.
- **لا مرحلة عرض جديدة**: `drawFocusBar` داخل مرحلة `ink` الشرطية (تُرسم فقط عند الإبطاء أو نقص الرصيد)، فبقيت `Renderer.STAGES` 20 مرحلة دون تغيير.
- **الاهتزاز عبر `canvas.style.transform`** لا داخل `ctx`: يزيح اللوحة كلها. أثناء الرسم تُصفّر الإزاحة (الرسم يحتاج ثباتًا بصريًا).
- **`impact` واحد لكل ضربة**: `projectile_hit` على مقاتل تنتج `heavy` وتُستهلك معها `fighter_hurt` التالية لنفس الجهة (عدّاد لكل جهة)؛ و`fighter_died` تكتم `light` لأن ضربة الموت تأخذ `kill`.
- **موضع `item_hit`**: الحدث لا يحمل إحداثيات، لذا الموضع مركز العنصر من `sim.world.items` (`y - height / 2`)؛ إن لم يوجد العنصر لا يُرسم تأثير.
- **`createFx(1, ...)` ببذرة ثابتة 1** كما طُلب؛ العشوائية البصرية حتمية لكل سلسلة إطارات.
- **`FX_CONFIG` خارج `CONFIG`** (وهو ملف مرفق كما هو) حتى لا يتغير `configHash` بسبب أرقام بصرية.

## 7. انحرافات عن التعليمات

- **تفسير `?fx=off`**: «يعطّل المؤثرات والإبطاء معًا» فُهم أنه يشمل إبطاء التركيز (القسم ب) لا التوقف اللحظي فقط؛ وإلا لم يمكن إبقاء golden بلا تغيير. لو كان المقصود التوقف اللحظي وحده فهذا يحتاج تصحيحًا.
- **إضافة `fx=off` إلى زيارات `tools/smoke.js` القديمة**: ضرورية لأن لقطاتها كانت ستتغير بظهور قطرات الحبر. أُضيفت لقطات جديدة بدل تغيير القديمة.
- **`tests/helpers/harness.js` يضيف `fx=off` تلقائيًا**: التعليمات طلبت أن تستخدم الاختبارات القديمة الرابط؛ بدل تعديل كل نداء `loadGame` أضفت الافتراضي في الـharness (والاختبارات الجديدة تمرر `fx=on` صراحة).
- **اختبار «تطابق digest بعد إعادة تسجيل فيه إبطاء»** يستخدم `Replayer.replay` على تسجيل حقيقي من `window.__debug.exportReplay()` بخطوات مُبطأة (0.35×)، لا على محاكاة منفصلة.
- **أضفت سكربت `balance` في `package.json`** وسطرين في README/الوثائق لم يكونا مطلوبين صراحة لكنهما توثيق للأداة الجديدة.
- **لم أضف اختبارًا لشريط التركيز البصري**: تحققت منه بلقطة `smoke-fx-focus.png` وبتأكيدات smoke على `focus.slow` و`credit`، لا بمقارنة رسم.

## 8. الاختبارات

| الأمر | النتيجة |
|---|---|
| `node tests/run-all.js --browser` (قبل العمل) | 51331 ناجحًا / 0 فاشل، 112.04 ث |
| `node tests/fx.test.js` | **25 / 0** |
| `node tests/golden.js` | 10 / 0 (S1–S5 كلها OK، بلا تحديث) |
| `node tests/game-modes.test.js` | 42 / 0 |
| `node tests/sim.test.js` | 1521 / 0 |
| `node tests/simulate.js` | 48244 / 0 |
| `node tools/check-docs.js` | 58 / 0 |
| `node tools/smoke.js --update-screens` | 67 / 0 (15 لقطة) |
| `node tools/smoke.js --check-screens` | 67 / 0، 15 ملفًا مطابقًا |
| `node tests/run-all.js --browser` (بعد العمل) | **51366 / 0**، 127.92 ث |

| Test | Passed | Failed |
|---|---|---|
| ai / combat / drawing / equipment | 148 / 251 / 110 / 114 | 0 |
| fx / game-modes / recognizer / sim | 25 / 42 / 167 / 1521 | 0 |
| stage / world / simulate | 70 / 365 / 48244 | 0 |
| golden / stage-golden | 10 / 174 | 0 |
| check-docs / smoke | 58 / 67 | 0 |
| **TOTAL** | **51366** | **0** |

### 8.1 جدول `node tools/balance.js` الكامل

الأزرق لا يرسم (`NullController`)، الأحمر `AiController`، خطوة `1/60`، 100 بذرة لكل مستوى (بذور 1..100، أولوية الضربة تتبدل: blue للبذور الزوجية وred للفردية)، حد 180 ث.

| Level | Blue wins | Red wins | Timeouts | Avg duration | Avg winner HP |
|---|---:|---:|---:|---:|---:|
| easy | 2 (2.0%) | 98 (98.0%) | 0 (0.0%) | 10.98s | 30.3 |
| normal | 0 (0.0%) | 100 (100.0%) | 0 (0.0%) | 9.80s | 54.1 |
| hard | 0 (0.0%) | 100 (100.0%) | 0 (0.0%) | 10.17s | 62.8 |

متوسط صحة الفائز لكل جهة:

| Level | Blue winner HP | Red winner HP |
|---|---:|---:|
| easy | 2.0 | 30.9 |
| normal | — (بلا فوز) | 54.1 |
| hard | — (بلا فوز) | 62.8 |

ملاحظة: كل الجولات تنتهي قبل الحد (لا تعادل ولا انتهاء وقت). الأزرق التلقائي يخسر تقريبًا دائمًا أمام ذكاء الأحمر، والفارق بين المستويات يظهر في صحة الأحمر عند الفوز (30.9 مقابل 62.8).

### 8.2 golden
لم يُحدَّث `tests/golden/golden.json`. كل الاختبارات القديمة تحمّل بـ`?fx=off`، فالبصمات مطابقة حرفيًا. `screens.json` أُضيفت له ثلاث لقطات فقط (`smoke-fx-hit-1`, `smoke-fx-hit-2`, `smoke-fx-focus`) وبقيت اللقطات الـ12 القديمة نفسها (تحققت `--check-screens`).

### 8.3 اللقطات
- `reports/smoke/smoke-fx-hit-1.png`: أول لحظة ضرر (ضربتان متزامنتان، انفجارا حبر على الصدرين).
- `reports/smoke/smoke-fx-hit-2.png`: لحظة الضربة التالية، مع بقع حبر على الأرض.
- `reports/smoke/smoke-fx-focus.png`: أثناء الرسم، شريط التركيز تحت شريط الحبر وقد نقص.
رأيتها بنفسي بعد التوليد.

## 9. مشاكل معروفة وأشياء تحتاج انتباه

- **الأزرق بلا رسم يخسر دائمًا تقريبًا** (2% في easy، 0% في normal/hard). هذا قياس لا تغيير توازن؛ الأداة لا تعالج السبب.
- **`configHash` تغيّر** بإضافة `CONFIG.focus`، لذا أي تسجيل قديم حُفظ قبل المهمة سيُرفض في `Replayer`. لا يوجد تسجيل محفوظ في المشروع.
- **التوقف اللحظي يجمّد كل شيء** بما فيه `recorder`: لا تُسجَّل خطوات أثناءه، وهذا مطلوب لأن المحاكاة لم تتقدم.
- **الاهتزاز يستخدم `canvas.style.transform`**، فإن أضاف CSS خارجي `transform` على canvas لاحقًا فسيتعارض.
- **`fx.shakeOffset()` يستهلك عشوائية في كل إطار** (حتى بصفر اهتزاز تُرجع `{0,0}` بلا استهلاك). ليس له أثر على المحاكاة.
- **اللقطات القديمة الـ12 لم تُراجع بصريًا في هذه المهمة**؛ الاعتماد على `--check-screens` وعلى أن مسار `fx=off` لا يرسم شيئًا إضافيًا.
- **جزء «لا تستدعِ impact مرتين»** مختبر بحالتَي قذيفة+`fighter_hurt` وموت، لكن ليس بحالة قذيفتين على المقاتل نفسه في الخطوة نفسها (العدّاد يتعامل معها نظريًا).

## 10. اقتراحات للمهمة التالية

1. إضافة عمود لكثافة الضربات/الأخطاء في `balance.js` (عدد الأوامر المرفوضة وأسبابها) لتفسير الفارق بين المستويات.
2. جعل رصيد التركيز قابلًا للضبط من الواجهة (مثلاً `?focus=2`) لتجربة إحساس الإبطاء بسرعة.
3. مراجعة أرقام `FX_CONFIG` بصريًا في متصفح حقيقي (شدة الاهتزاز وعدد القطرات على 60Hz و144Hz).
4. توحيد `createFxRandom` مع `Rng` في `rng.js` بدل مولّدين متشابهين.
5. إضافة اختبار متصفح لتحقق أن `canvas.style.transform` يعود إلى `''` بعد انتهاء الاهتزاز.
