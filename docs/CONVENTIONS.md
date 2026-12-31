# اتفاقيات المشروع (CONVENTIONS)

## 1. الإحداثيات
- `x` هو المركز الأفقي للكائن (المقاتل، العنصر، القذيفة) بالبكسل داخل اللوحة.
- `y` هو الحافة السفلية للكائن/المقاتل (موضع القدم أو قاعدة العنصر) بالبكسل.
- في canvas يزيد `y` للأسفل؛ خط الأرض عند `CONFIG.groundY = 380`، والأعلى `y = 0`.
- في وضعيات العصا المحلية (`computeStickPose`) يكون `x` موجبًا باتجاه `facing` و`y` موجبًا للأعلى، ثم يحوّلها `drawStickFigure` إلى إحداثيات canvas.

## 2. الزمن
- كل الأزمنة والسرعات في المنطق تُعامل بالثواني.
- `dt` هو الفرق بين طابعَي إطار بالثواني، ويُقصّ دائمًا بـ `CONFIG.maxDeltaTime` (0.05s) في `Game.frame`.
- الوضع الافتراضي (`CONFIG.sim.fixedStep === null`) ينفّذ خطوة متغيرة واحدة لكل إطار بـ `dt`. وضع الخطوة الثابتة (`fixedStep` عدد بالثواني) يمرّر `dt` المقصوص بـ `CONFIG.sim.maxFrameTime` (0.25s) إلى `FixedStepper` الذي يراكمه بعدّاد صحيح وينفّذ `sim.step(step, cmds)` حتى `maxStepsPerFrame` (10)؛ الأوامر تُطبَّق في أول خطوة من الدفعة فقط.
- `Simulation.time` و`tick` يزيدان فقط في الخطوات المنفّذة أثناء `phase === 'running'`؛ بعد النهاية تستمر تحديثات المقاتلين (السقوط/الوقوف) دون تغييرهما.
- المدد والتبريدات في `CONFIG` و`ITEM_DEFS` بالثواني؛ السرعات بالبكسل/الثانية؛ الجاذبية بالبكسل/الثانية².

## 3. CONFIG
- `CONFIG` في `config.js` مجمّد بـ `Object.freeze` ولا يُعدّل وقت التشغيل.
- أي رقم له معنى في اللعب يوضع في `CONFIG` (أو `ITEM_DEFS` للعناصر) بدل كتابته داخل المنطق.
- الاختبارات التي تحتاج إعدادًا مختلفًا تستخدم `configTransform` على نص `config.js` عبر harness بدل تعديل الملف.
- أرقام المؤثرات البصرية في `FX_CONFIG` داخل `fx.js` لا في `CONFIG`، حتى يبقى `configHash` وبصمات golden كما هي.
- `ITEM_DEFS` في `items.js` مجمّد أيضًا، والعناصر بيانات فقط لا سلوك.

## 4. ترتيب السكربتات
`index.html` يحمّل السكربتات الكلاسيكية بهذا الترتيب (لا modules/import/export):

`config.js` ← `items.js` ← `stickman.js` ← `fighter.js` ← `drawing.js` ← `ink.js` ← `itemart.js` ← `world.js` ← `projectile.js` ← `rng.js` ← `simulation.js` ← `replay.js` ← `data/templates.js` ← `recognizer.js` ← `controllers.js` ← `ai.js` ← `renderer.js` ← `fx.js` ← `game.js`

- أي اختبار يحمّل اللعبة يقرأ هذا الترتيب من `index.html` عبر `scriptsFromIndexHtml()` في `tests/helpers/harness.js` حتى لا يتباعد.
- `data/templates.js` يعرّف `GESTURE_TEMPLATES` عالميًا؛ عند غيابه يعمل `game.js` مع `recognizer = null`.

## 5. عزل الرسم والمحاكاة
- `simulation.js` لا يعرف DOM ولا canvas ولا `drawing` ولا `recognizer` ولا أي دالة رسم؛ يُختبر في vm بلا DOM.
- التدفق: الإدخال (`DrawingInput`) أو `AiController` (`ai.js`) ← أمر ← `Simulation.step` ← أحداث ← `Game` (UI) و`Renderer`.
- رسم العناصر (الجدار، السيف، الدرع، أيقوناتها، نقاط المتانة، كرات الشحن، القذائف) معزول كله في `itemart.js` ولا يوجد فيه منطق لعب.
- `game.js` منسّق رقيق بلا دوال رسم أو منطق قتال؛ دوال الرسم العامة في `renderer.js` بترتيب `Renderer.STAGES`؛ `drawing.js` يرسم الحبر والتشخيص؛ `stickman.js` يرسم الشخصيات.

## 6. العناصر كبيانات
- تعريفات العناصر في `items.js` (`ITEM_DEFS`) فقط: النوع، الاسم المعروض، kind، التكلفة، التبريد، العمر، maxActive، الأبعاد، المتانة.
- `WorldItem` يحمل حالة نسخة حية من العنصر؛ `ItemWorld` يدير الوضع والضرب والتبريد، والرسم يقرأ الحقول فقط.

## 7. الاختبارات الحتمية
- ممنوع استخدام `Date.now()` أو `Math.random()` داخل منطق اللعبة؛ السلوك يعتمد على `dt` والأوامر فقط، والعشوائية المستقبلية عبر `Rng` ببذرة.
- اختبارات `vm` تستخدم `tests/helpers/harness.js` (سياق vm + canvas/document وهميان + ساعة إطارات يدوية عبر `frame(ms)`). `loadGame()` يضبط `location.search = '?ai=off'` افتراضيًا كي تبقى الاختبارات القديمة بلا ذكاء اصطناعي؛ مرّر `search: ''` أو `search: '?ai=normal'` لتفعيل الافتراضي أو وضع معيّن. `G.read()` يقرأ الكائنات الحية من `game.sim` و`game.ui` و`game.drawing` لأن `game.js` لم يعد يعرّف متغيرات عامة للقتال.
- `tests/sim.test.js` يحمّل ملفات المحاكاة فقط في سياق vm لا يحتوي إلا `console` و`Math`؛ أي اعتماد على DOM/رسم يفشل هناك.
- `Recorder`/`Replayer` يعيدان تشغيل نفس `dt` والأوامر بعد إزالة `meta` ويعيدان نفس `digest`؛ يحوي التسجيل `configHash` (FNV-1a لـ `JSON.stringify(CONFIG)`) ويُرفض إن اختلف.
- زمن المحاكاة في الإطار هو `simDt` = `dt` × `CONFIG.focus.slowFactor` أثناء الرسم، أو `0` أثناء التوقف اللحظي (`fx.consumeHitStop`). المتحكمات والتسجيل و`sim.step` تأخذ `simDt`؛ `drawing.update` والتوستات تأخذ `dt` الحقيقي.
- الاختبارات القديمة تحمّل اللعبة بـ`?fx=off` (يضيفه `tests/helpers/harness.js` تلقائيًا) فيبقى سلوك golden كما هو؛ الاختبارات الجديدة تمرر `fx=on` صراحة.
- `FixedStepper` يختبر بأطوال إطارات مختلفة: نفس `tick` يعطي نفس `digest` لأن كل خطوة `sim.step(step, cmds)` هي نفسها دائمًا.
- `tests/helpers/assert.js` يوفّر `makeAsserter(name)` ويطبع السطرين `Passed checks: N` و`Failed checks: M` (أو الصيغة المدمجة) التي يقرأها `tests/run-all.js`.
- `tests/helpers/strokes.js` يوفّر نقاطًا ثابتة (خط/دائرة/خربشة ثابتة) لسيناريوهات الرسم.
- اختبارات المتصفح تستخدم `tools/browser.js` مع ساعة يدوية (`useManualClock()` قبل `goto`) ولا تعتمد على انتظار حقيقي إلا للتحميل/التقاط الصور.

## 8. حتمية المرحلة الجانبية (`stage/`)
- لا `Math.random` ولا `Date.now`/`new Date`/`performance.now` في `stage/*.js` إلا سطر توليد البذرة المعلَّم `// SEED-SOURCE` في `getSeed`.
- بذرة الجلسة من `?seed=N` أو عشوائية عند الإقلاع فقط. المجريان `S.rng` (لعب) و`S.fxRng` (تجميلي، بذرة `seed ^ 0x9E3779B9`)؛ عشوائية الرسم الصافي تستخدم `visualRng` ببذرة ثابتة.
- لا تُقرأ `S.rng` من أي دالة `draw*`/`render*`. الزمن المنطقي `S.time`، والحلقة تستخدم `timestamp` لحساب dt فقط.
- أي عشوائية جديدة في `stage.js` تمر عبر `fxRand()` ما لم تكن تؤثر على المحاكاة؛ عند الشك فهي لعب وتذهب إلى `S.rng`.
- ترتيب سكربتات `stage/index.html`: `../rng.js` ← `data.js` ← `audio.js` ← `ink-rig.js` ← `art.js` ← `brush.js` ← `stage.js`. `ink-rig.js` رسم صرف ولا يقرأ حالة اللعب؛ يستقبل `ctx` وموضع القدم و`scale` والاتجاه.
- `stage/data.js` يحوي `FEEL` (توقف لحظي، اهتزاز، تناثر، معامل إبطاء الرسم). أي رقم إحساس جديد يذهب إليه لا إلى `stage.js`.
- الحالة قابلة للفحص عبر `window.__stage`: `step(dt, input)`, `render()`, `stroke(points)`, `getState()`, `digest()`, `reset(seed)`. التفاصيل في `docs/STAGE.md`.

## 8.1 نسخة الرسم الحر (`stage-v2/`)
- اللعب مقسم على ملفات صغيرة (لا ملف فوق 600 سطر): `stage-core`, `stage-ui`, `stage-cast`, `stage-brain`, `stage-setup`, `stage-combat`, `stage-enemies`, `stage-main`. الرسم في `art-core`, `art-hero`, `art-enemies`, `art-background`, `art-world`, `art-stroke`, `art-hud`. لا modules: المتغيرات عامة، لذا ترتيب السكربتات في `stage-v2/index.html` جزء من العقد (الملفات تحوي دوال فقط، و`stage-main.js` هو الذي يقلع).
- أرقام اللعب والذكاء والإحساس في `stage-v2/data.js` (`AI`, `CAMERA`, `AMBIENT`, `SIM_STEP`, `SIM_MAX_STEPS`). أرقام الرسم البحت تبقى عند دالة الرسم في `art-*.js`.
- الحلقة تتقدم بخطوة ثابتة `SIM_STEP = 1/60`: الإطار يجمع زمنه الحقيقي وينفذ خطوات كاملة ثم يرسم مرة واحدة. لا تُمرر `dt` متغيرة إلى `update`.

## 9. قواعد golden
- golden لا يُحدَّث في إعادة الهيكلة (المهمة 9): أي انحراف في البصمة يعني خللًا في المحاكاة/الترتيب يجب إصلاحه لا تحديث golden.
- `tests/golden.js` يشغّل السيناريوهات دائمًا بـ `templates: 'synthetic'` حتى لا تتأثر بعينات المستخدم أو بألوان اللعبة أو بتغيير `data/templates.js`.
- لكل إطار تُبنى بصمة نصية من `window.__debug.getState()` بالشكل:
  `f|<frame>|b:<x>,<hp>,<state>|r:<x>,<hp>,<state>|i:<id>:<type>:<x>:<y>:<durability>:<state>;...|p:<id>:<x>,<state>;...|k:<ink>`
  مع `toFixed(5)` لكل عدد، ثم تُسلسل البصمة مع السابقة بـ SHA-1.
- البصمة النهائية للجولة = آخر سلسلة، وتُحفظ نقاط تفتيش كل 30 إطارًا (أول 8 حروف).
- تُقارن الأعداد بتسامح `1e-6` والبصمات وبصمات نقاط التفتيش تطابقًا تامًا.
- كل سيناريو يُشغَّل مرتين في نفس الاستدعاء للتحقق من الحتمية.
- **لا يُحدَّث `golden.json` إلا عند تغيير سلوك اللعبة المقصود**، وبعد شرح سبب التغيير في تقرير المهمة، وبعد مراجعة الفروقات. التحديث يتم بـ `node tests/golden.js --update` (أو `--scenario ... --update`).
- لقطات `tools/smoke.js` تُحفظ في `reports/smoke/` وبصمات SHA-1 في `tests/golden/screens.json`؛ تُحدَّث فقط بـ `--update-screens` عند تغيير بصري مقصود.

## 9. تنسيق التقارير
- تقرير كل مهمة في `reports/task-N-report.md` بالأقسام العشرة بهذا الترتيب: الملخص، الملفات، الواجهات العامة، إضافات CONFIG، ترتيب السكربتات والاستدعاء، قرارات التصميم، الانحرافات، الاختبارات، مشاكل معروفة، اقتراحات للمهمة التالية.
- تُذكر الأرقام الفعلية للتشغيلات، وتُوثّق أي انحرافات أو اختبارات لم تُشغَّل أو فشلت بصدق.
- التوثيق المرجعي للواجهات في `docs/INTERFACES.md`؛ أي اسم عام جديد يجب أن يظهر فيه بين backticks (أو يُعفى بسبب في `docs/interfaces-ignore.txt`) ويفحص ذلك `tools/check-docs.js`.
