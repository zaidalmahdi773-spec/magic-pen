# تقرير المهمة 8: البنية التحتية للتطوير

## 1. ملخص
- أصبح تحميل اللعبة في اختبارات vm مركزيًا عبر `tests/helpers/harness.js` مع `assert.js` و`strokes.js`، وأُعيد بناء `tests/simulate.js` فوقه دون تغيير أي رقم أو تأكيد (48629 تأكيدًا).
- أُضيف خطاف التشخيص `window.__debug.getState()` في نهاية `game.js` فقط دون أي تغيير في منطق اللعبة.
- أصبح `tests/run-all.js` مشغّلًا موحدًا يكتشف الاختبارات ويشغّلها منفصلة بمهلة، مع `package.json` أدنى وخيارات `--only/--list/--verbose/--browser`.
- أصبح `tests/golden.js` حزام أمان ببصمات SHA-1 لكل إطار لسيناريوهات S1–S4 مع تحقق حتمية مزدوج وتحديث مقصود فقط عبر `--update`.
- أُضيفت أدوات متصفح دائمة (`tools/browser.js`، `serve.js`، `smoke.js`) بساعة يدوية وماوس حقيقي، ووثائق `README.md` و`docs/CONVENTIONS.md` و`docs/INTERFACES.md` مع فاحص `tools/check-docs.js`.

## 2. الملفات

| الملف | الحالة | ما تغيّر |
|---|---|---|
| `game.js` | عُدّل | إضافة كتلة `window.__debug.getState()` في نهاية الملف فقط، بالشكل الثابت المطلوب وبلا تغيير منطق. |
| `tests/simulate.js` | عُدّل | إزالة نسخ تحميل اللعبة/المحاكيات المحلية واستخدام `harness.js` و`assert.js` و`makeCtxMock`، مع الحفاظ على القيم والطباعة و48629 تأكيدًا. |
| `tests/helpers/harness.js` | أُنشئ | `scriptsFromIndexHtml`، `loadGame`، `makeCtxMock`، `makeCanvasMock`، سياق vm وهياكل DOM وهمية وساعة إطارات ومدخلات pointer/drawStroke و`read()` و`state()` و`ctxCalls`. |
| `tests/helpers/assert.js` | أُنشئ | `makeAsserter(name)` مع `ok/eq/near/summary` وطباعة سطري `Passed checks`/`Failed checks` وإرجاع رمز الخروج. |
| `tests/helpers/strokes.js` | أُنشئ | مولّدات نقاط ثابتة: `line`، `verticalLine`، `diagonalLine`، `circle`، و`scribble` بنقاط LCG ثابتة (بذرة 12345). |
| `tests/run-all.js` | أُنشئ | مشغّل موحد: اكتشاف تلقائي، عمليات node منفصلة، مهلة 180s، جدول ومجاميع، خيارات `--only/--list/--verbose/--browser`، وطبع آخر 30 سطرًا عند الفشل. |
| `tests/golden.js` | أُنشئ | سيناريوهات S1–S4، بصمة إطار SHA-1 متسلسلة، نقاط تفتيش كل 30 إطارًا، مقارنة بتسامح 1e-6، تحقق حتمية مزدوج، وأوضاع `--update/--scenario/--verbose`. |
| `tests/golden/golden.json` | أُنشئ | ملخصات 26 جولة (S1: 12، S2: 12، S3: 1، S4: 1) مع البصمات ونقاط التفتيش. |
| `tests/golden/screens.json` | أُنشئ | بصمات SHA-1 للقطات `reports/smoke/` السبع. |
| `package.json` | أُنشئ | `private: true` بلا اعتماديات، وسكربتات `test` و`smoke` و`golden`. |
| `tools/browser.js` | أُنشئ | إيجاد Chrome، خادم ملفات ثابت مدمج على منفذ حر مع `blockPaths`، إدارة Chrome headless/CDP، `Browser`، `Page` كاملًا، ساعة يدوية، ماوس حقيقي، ولقطات. |
| `tools/serve.js` | أُنشئ | خادم ملفات بسيط لتجربة اللعبة يدويًا: `node tools/serve.js [port]`. |
| `tools/smoke.js` | أُنشئ | ثلاث فحوص متصفح (جولة بساعة يدوية + جدار بماوس حقيقي + تكافؤ S2، غياب القوالب، المعارض الثلاثة) ولقطات وبصمات مع `--update-screens/--check-screens`. |
| `tools/check-docs.js` | أُنشئ | جمع كل `class`/`function`/`const` كبيرة في ملفات JS الجذرية + `data/templates.js` والتحقق من ظهورها بين backticks في `docs/INTERFACES.md` أو إعفائها. |
| `docs/INTERFACES.md` | أُنشئ | فهرس الواجهات العامة من الكود، ترتيب السكربتات والاستدعاء، أشكال `__debug`/gesture/نتيجة المتعرّف/نتيجة tryPlace/env، وجدول CONFIG. |
| `docs/CONVENTIONS.md` | أُنشئ | اتفاقيات الإحداثيات والزمن وCONFIG والسكربتات وعزل الرسم والعناصر والاختبارات الحتمية وقواعد golden والتقارير. |
| `docs/interfaces-ignore.txt` | أُنشئ | 32 اسمًا داخليًا معفى (مساعدات stick* وثوابت تنسيق داخلية ومساعدات صغيرة) مع سبب لكل سطر. |
| `README.md` | أُنشئ | تعريف اللعبة وطريقة التشغيل وخريطة الملفات والأوامر ومتى يُحدَّث golden. |
| `reports/smoke/*.png` | أُنشئت | 7 لقطات ثابتة الأسماء: `smoke-1-charge.png`، `smoke-2-projectiles.png`، `smoke-3-end.png`، `smoke-4-wall-end.png`، `smoke-draw-lab.png`، `smoke-items-gallery.png`، `smoke-pose-gallery.png`. |
| `reports/task-8-report.md` | أُنشئ | هذا التقرير. |

لم تُحذف أي ملفات ولم تُعدّل `config.js` أو `items.js` أو الألوان أو الاختبارات الأخرى (`combat/world/drawing/recognizer`).

## 3. الواجهات العامة

### 3.1 `game.js` — `window.__debug`
- `window.__debug.getState()` -> كائن JSON-آمن بالشكل:
  `{ winner, firstStriker, fighters: { blue: {x,y,hp,state,facing,rangedCooldown,attackCooldown}, red: {...} }, items: [{id,type,owner,x,y,state,durability}], projectiles: [{id,side,x,y,state,impactTarget}], ink, lastRecognition: null|{accepted,label,reason}, lastPlacement: null|{ok,reason}, toast: null|{text,accepted,age}, drawing: { enabled, gestureCount } }`.
- يعمل بنفس الكود في المتصفح وفي سياق vm؛ الأرقام خام بلا تقريب.

### 3.2 `tests/helpers/harness.js` (CommonJS)
- `ROOT`: مسار جذر المشروع.
- `CANVAS_RECT`: `{ left:100, top:50, width:450, height:225 }` مستطيل canvas الوهمي (تحويل النقاط إلى client coords بمعامل 2).
- `scriptsFromIndexHtml()` -> `string[]`: ترتيب وسوم `<script src>` من `index.html` بدون `./`.
- `makeCtxMock({ record = true } = {})` -> كائن ctx وهمي: خصائص الأنماط + `calls: [{name,args}]` + `totalCalls` + كل دوال الرسم (`save/restore/beginPath/closePath/moveTo/lineTo/arc/stroke/fill/fillRect/strokeRect/clearRect/translate/rotate/scale/fillText/setLineDash`). عند `record:false` لا تُسجّل الاستدعاءات.
- `makeCanvasMock({ ctx?, record? } = {})` -> canvas وهمي: `width,height,style`, `_ctx`, `_canvasListeners`, `_captureCalls`, `_releaseCalls`, `getContext()`, `addEventListener/removeEventListener` بقوائم، `getBoundingClientRect()`, `setPointerCapture(id)`, `releasePointerCapture(id)`, `dispatch(type,event)`.
- `loadGame(options = {})` -> `G`:
  - `options.configTransform`: `(code: string) => string` يُطبّق على نص `config.js`؛ يرمي `loadGame` خطأ إن لم يتغير النص.
  - `options.templates`: `'project'` (الافتراضي، `data/templates.js` كما هو) أو `'synthetic'` (يستبدل الملف بـ `const GESTURE_TEMPLATES = {meta:{source:'synthetic'}, ...data/synthetic-templates.json}`) أو `'none'` (يتجاوز تحميل القوالب).
  - `options.scripts`: `string[]` اختياري لاستبدال ترتيب `index.html`.
  - `options.record`: boolean اختياري (افتراضي true) لتسجيل استدعاءات ctx.
  - خصائص `G`: `context`/`sandbox` (سياق vm)، `canvas` (عنصر اللعبة)، `elements` (`{game, overlay, 'winner-text', restart}`)، `ctx`، `ctxCalls` (مصفوفة استدعاءات ctx)، `captureCalls`، `releaseCalls`، `canvasListeners`، `scripts`، `templates`، `configReplaced` (boolean)، و`timeMs` (getter).
  - دوال `G`: `frame(ms)` (يزيد الزمن وينفذ نداء rAF المعلّق بعد تصفير سجل ctx)، `frames(n, ms)`، `clickRestart()`، `pointer(type, x, y, {id=1, pointerType='mouse', button=0}={}) -> event` (يرسل حدث pointer للcanvas بعد تحويل الإحداثيات الداخلية إلى client)، `drawStroke(points, {id=1}={}) -> void` (`pointerdown` ثم `pointermove` لكل نقطة تالية ثم `pointerup`؛ مع 21 نقطة = 20 حركة)، `read()` (يعيد خامًا `{blue,red,winner,firstStriker,CONFIG,drawing,recognizer,lastRecognition,lastPlacement,toast,ink,world,projectiles}`)، `state()` (يعيد `window.__debug.getState()`)، و`run(code, filename)` لتقييم نص في السياق.
- `module.exports`: `{ ROOT, CANVAS_RECT, scriptsFromIndexHtml, loadGame, makeCtxMock, makeCanvasMock }`.

### 3.3 `tests/helpers/assert.js` (CommonJS)
- `makeAsserter(name = 'test')` -> `{ name, ok(condition, message) -> boolean, eq(a, b, message) -> boolean, near(a, b, tolerance, message) -> boolean, summary() -> 0|1, passed (getter), failures (getter) }`.
- `summary()` يطبع `Passed checks: N` ثم `Failed checks: M` (وعند الفشل أول 50 فشل)، يضبط `process.exitCode`، ويرجع رمز الخروج.
- `deepEqual(a, b) -> boolean` للمقارنة البنيوية في `eq`.

### 3.4 `tests/helpers/strokes.js` (CommonJS)
- `STROKE_POINTS = 21`؛ `line(x1,y1,x2,y2,count)` -> `[[x,y],...]`؛ `verticalLine(x,y1,y2,count)`؛ `diagonalLine(centerX,centerY,length,angleDeg,count)`؛ `circle(cx,cy,radius,count)`؛ `SCRIBBLE_POINTS` (مجمّدة) و`scribble()` -> نسخة نقاط ثابتة.

### 3.5 `tests/run-all.js` (CLI)
- `node tests/run-all.js [--only <جزء>] [--list] [--verbose] [--browser]`.
- يكتشف `tests/*.test.js` مرتبة ثم `tests/simulate.js` ثم `tests/golden.js` ثم `tools/check-docs.js`، ويضيف `tools/smoke.js` مع `--browser`.
- لكل ملف: `spawnSync(process.execPath, [file])` بمهلة 180000ms و`maxBuffer 64MB`، الحالة `PASS` (رمز 0) أو `SKIP` (رمز 2) أو `FAIL`، ويستخرج الناجح/الفاشل من `Passed checks: N`/`Failed checks: M` أو صيغة مرنة، ويعتمد رمز الخروج كمرجع. يطبع جدولًا ومجاميع، وعند الفشل آخر 30 سطرًا (ما لم يكن `--verbose` فاطبع الخرج الكامل).

### 3.6 `tests/golden.js` (CLI)
- `node tests/golden.js [--update] [--scenario <اسم/جزء>] [--verbose]`.
- السيناريوهات: `S1-legacy` (rangedEnabled=false، 4 خطوات×3 جولات)، `S2-ranged` (الافتراضي، 4×3)، `S3-scripted-ranged` (16.67، جولة واحدة مع إدخال مبرمج)، `S4-scripted-passOwn-false` (مثل S3 مع `ownProjectilesPassOwnBarriers:false`).
- كل سيناريو يُشغَّل مرتين داخل نفس التشغيل ويُقارن `JSON.stringify` نتيجة كاملة (فحص حتمية).
- صيغة `golden.json`:
  ```
  { version: 1, note, numberTolerance: 1e-6, checkpointEvery: 30,
    scenarios: { [name]: { scenario, steps: [ { stepMs, rounds: [ {
      winner, durationSec, hp:{blue,red}, projectileHits:{blue,red},
      firstCharge:{blue,red}, firstProjectile:{blue,red}, firstHit:{blue,red},
      itemsCreated, placementFailures:[string], placements:[{frame,gesture,accepted,label,recognitionReason,placementOk,placementReason}],
      gestureCount, fingerprint, checkpoints: { "30": "8hex", ... }
    } ] } ] } } }
  ```
  `fingerprint` هو آخر سلسلة SHA-1 من `sha1(prev + "\n" + frameLine)`، و`frameLine` بالشكل `f|frame|b:x,hp,state|r:x,hp,state|i:id:type:x:y:durability:state;...|p:id:x,state;...|k:ink` وكل الأعداد `toFixed(5)`.
- المقارنة: أعداد بتسامح 1e-6، ونصوص/بصمات تطابقًا تامًا. `--update` يكتب الملف ويطبع الفروقات عن القديم ويحافظ على السيناريوهات غير المحددة عند استخدام `--scenario`. `--verbose` يطبع أول نقطة تفتيش منحرفة مع سطر الإطار والبصمة.

### 3.7 `tools/browser.js` (CommonJS)
- `ROOT`: جذر المشروع؛ `findChrome() -> string`: يفحص `CHROME_PATH` ثم مسارات Windows/macOS/Linux الشائعة (`which` لـ google-chrome/chromium)؛ يطبع رسالة عربية واضحة ويرمي `Error` بخاصية `code='NO_CHROME'` إن لم يجد.
- `startStaticServer({ root = ROOT, port = 0, blockPaths = [] } = {})` -> Promise لـ `{ server, port, url, close() -> Promise }`: خادم HTTP على 127.0.0.1 يعطي 404 للمسارات المحجوبة ويمنع الخروج خارج الجذر وأنواع MIME مناسبة.
- `launch({ width = 1000, height = 600, blockPaths = [] } = {})` -> Promise لـ `Browser`: يبدأ الخادم، ينشئ مجلد مستخدم مؤقتًا، يطلق Chrome headless مع `--remote-debugging-port=0`، ينتظر `DevToolsActivePort`، يفتح WebSocket CDP (يتطلب WebSocket العام في Node 22+). عند فشل الإطلاق ينظف العملية والخادم والمجلد ثم يعيد رمي الخطأ.
- `class Browser`:
  - `width:number`, `height:number`, `baseUrl:string`, `pages:Set<Page>`, `closed:boolean`, `conn`, `child`, `server`, `userDataDir`.
  - `newPage() -> Promise<Page>`: ينشئ target، يربطه flatten، يفعّل Page/Runtime/Log، يضبط مقاييس الجهاز 1000×600.
  - `close() -> Promise<void>`: يغلق الصفحات وWebSocket وعملية Chrome (على Windows `taskkill /PID <pid> /T /F` للعملية التي أطلقها فقط) والخادم ويحذف المجلد المؤقت.
- `class Page` — كل الطرق التالية async وتعيد Promise:
  - `goto(relativePath) -> url`: يبني عنوانًا من `baseUrl` (أو يستخدم عنوانًا كاملًا إن بدأ بـ http) وينتقل وينتظر `Page.loadEventFired` (مهلة 15s).
  - `evaluate(expressionOrFunction, ...args) -> any`: ينفّذ تعبيرًا نصيًا أو دالة مع وسائط JSON مع `returnByValue` و`awaitPromise`، ويرمي خطأ عند exception.
  - `waitFor(predicateExpr, timeoutMs = 5000) -> Promise<true>`: يفحص التعبير/الدالة كل 25ms ويرمي مهلة عند الفشل.
  - `screenshot(path, { clip } = {}) -> path|Buffer`: يلتقط PNG بالكامل أو مع `clip:{x,y,width,height,scale?}` ويكتب الملف (ينشئ المجلدات) أو يعيد Buffer إن لم يُعطَ مسار.
  - `consoleErrors(extraPatterns = []) -> string[]`: أخطاء الصفحة من `Runtime.exceptionThrown` و`Runtime.consoleAPICalled(type=error)` و`Log.entryAdded(level=error)` بعد استبعاد الأنماط. `ignore(patterns) -> Page`: يضيف نصًا أو RegExp (أو مصفوفة) لقائمة التجاهل.
  - `mouse`: `{ move(x,y), down(x,y), up(x,y), click(x,y), drag(points, {stepsPerSegment=1, delayMs=0}={}) }` عبر `Input.dispatchMouseEvent` بإحداثيات صفحة، مع تتبع زر الفأرة الأيسر؛ `drag` يتحرك للنقطة الأولى ثم يضغط ثم يستوفي كل قطعة بعدد خطوات ويمرّر ثم يرفع.
  - `canvasToPage(x, y, selector = '#game') -> Promise<{x,y}>`: يحوّل إحداثيات canvas الداخلية إلى إحداثيات صفحة باستخدام `getBoundingClientRect()` و`canvas.width/height`.
  - `useManualClock() -> Promise<void>`: يجب استدعاؤها قبل `goto`؛ تحقن `Page.addScriptToEvaluateOnNewDocument` سكربتًا يستبدل `requestAnimationFrame` و`cancelAnimationFrame` و`performance.now` و`Date.now` (بأساس 1700000000000) بساعة يدوية تبدأ من 0. يرمي خطأ إن استُدعيت بعد `goto`.
  - `advance(ms, stepMs = 16.67) -> Promise<number>`: ينفّذ داخل الصفحة `window.__manualClockAdvance(totalMs, stepMs)`: حلقة تقدم الساعة بخطوات `stepMs`، تأخذ لقطة من طابور rAF وتمسحه ثم تستدعي كل نداء بالطابع الزمني الجديد، وتعيد الزمن النهائي.
  - `close() -> Promise<void>`: يزيل المستمعين، يرفض المنتظرين، يغلق target، ويزيل الصفحة من `Browser.pages`.
  - خصائص جديدة: `sessionId`, `targetId`, `rawErrors` (كل الأخطاء الخام), `ignoredPatterns`, `manualClockUsed`, `hasGoto`.
- تصدير إضافي: `Page`, `Browser`, `CANVAS_MANUAL_CLOCK_SOURCE`.

### 3.8 `tools/serve.js` (CLI)
- `node tools/serve.js [port]` (الافتراضي 8080) -> يشغّل `startStaticServer({port})` ويطبع `The game is served at http://127.0.0.1:<port>/`، ويغلق عند SIGINT/SIGTERM.

### 3.9 `tools/smoke.js` (CLI)
- `node tools/smoke.js [--update-screens | --check-screens]`.
- يطبع PASS/FAIL لكل سيناريو و`Passed checks: N`/`Failed checks: M`، ويرمز 0 للنجاح و1 للفشل و2 إن لم يوجد Chrome.
- `screens.json` صيغة:
  ```
  { version: 1, algorithm: "sha1", note, screens: { "reports/smoke/<name>.png": "<sha1hex>", ... } }
  ```
  `--update-screens` يكتب الملف، `--check-screens` يفشل عند أي اختلاف/نقص/جديد، والافتراضي يطبع تحذيرًا فقط.

### 3.10 `tools/check-docs.js` (CLI)
- `node tools/check-docs.js`: يجمع `class`/`function` و`const` بالاسم الكبير من كل ملفات `.js` الجذرية ومن `data/templates.js` (regex ^class/^function/^const NAME=)، ويعتبر الاسم موثقًا إن وجد بين backticks في `docs/INTERFACES.md` أو في `docs/interfaces-ignore.txt` (الاسم قبل `#`). يطبع غير الموثق ويطبع `Passed checks`/`Failed checks` ويخرج 1 عند النقص.

## 4. إضافات CONFIG
لا يوجد. لم يُضف أو يُعدّل أي مفتاح في `CONFIG` أو `ITEM_DEFS`، ولم تُغيّر أي قيمة لعب أو لون. التعديل الوحيد في كود اللعبة هو `window.__debug` في `game.js`.

## 5. ترتيب السكربتات في index.html بعد المهمة، وترتيب الاستدعاء في كل إطار
ترتيب السكربتات لم يتغير:
1. `config.js`
2. `items.js`
3. `stickman.js`
4. `fighter.js`
5. `drawing.js`
6. `ink.js`
7. `itemart.js`
8. `world.js`
9. `projectile.js`
10. `data/templates.js`
11. `recognizer.js`
12. `game.js`

ترتيب كل إطار (`gameLoop(timestamp)` -> `update(dt)` ثم `render()`):
1. `update(dt)`: `drawing.update(dt)` → تحديث `toast.age` → `env = { barriers: world.getBarrierBounds() }` → `blue.update(dt, red, env)` → `red.update(dt, blue, env)` → إن كان `winner !== null` توقف → `ink.update(dt)` → `world.update(dt)` → `consumeShot/spawn` لكل مقاتل → `projectiles.update(dt, { fighters:[blue,red], world })` → `first.tryAttack(second, env)` ثم `second.tryAttack(first, env)` (first = `firstStriker`) → لكل مقاتل `tryAttackBarrier` ثم `world.hitItem(id)` → فحص الموت و`endRound`.
2. `render()`: `drawBackground` → `drawHealthBar(blue)` → `drawHealthBar(red)` → `world.render(ctx)` → `drawFighter(blue)` → `drawFighter(red)` → `drawChargeOrb(blue)` → `drawChargeOrb(red)` → `projectiles.render(ctx)` → `drawing.render(ctx)` → `drawing.renderDebug(ctx)` → `drawToast(ctx)` → `drawRecognitionDebug(ctx)` → `drawPlacementDebug(ctx)` → `ink.render(ctx)` → `world.renderChips(ctx, ink, CONFIG.drawing.owner)`.

`tests/helpers/harness.js` يقرأ ترتيب السكربتات من `index.html` عبر `scriptsFromIndexHtml()` بدل تكرار القائمة.

## 6. قرارات التصميم
- أُضيفت إلى `G` في harness حقول مساعدة لم تكن مطلوبة حرفيًا لكن يحتاجها `simulate.js`: `ctx`, `sandbox`, `timeMs`, `captureCalls`, `releaseCalls`, `canvasListeners`, `configReplaced`, و`run`؛ و`read()` يعيد أيضًا `drawing` و`recognizer` (إضافة على القائمة المطلوبة) لأن الاختبارات الحالية تقرؤهما. لم يُحذف أي حقل مطلوب.
- `G.ctxCalls` هو نفس مصفوفة `ctx.calls` وتُصفّر في بداية كل `frame` مثل سلوك `simulate.js` السابق؛ عند `record:false` تبقى فارغة.
- `makeCtxMock` يحاكي الـ mock القديم (بلا `createLinearGradient`)، لذا يستمر مسار itemart الاحتياطي في اختبارات vm؛ مسار التدرج الحقيقي مغطى في smoke بالمتصفح.
- قالب `templates:'synthetic'` يُبنى من `data/synthetic-templates.json` مع `meta.source='synthetic'` في نص واحد، دون تعديل أي ملف بيانات على القرص.
- سلسلة SHA-1 تبدأ من نص فارغ ثم `sha1(prev + "\n" + line)`؛ نقاط التفتيش كائن `{ "30": "8hex", ... }` لتسهيل تحديد أول إطار منحرف ومقارنته. `durationSec` يحسب مثل `runRangedRound` (أول إطار dt=0) ليطابق تقارير S1/S2.
- ملخص golden يحتوي حقولًا إضافية مفيدة (`placements`، `gestureCount`) فوق الحقول المطلوبة؛ `placementFailures` يسجّل `lastPlacement.reason` عند الفشل فقط بالترتيب، بينما الإيماءة المرفوضة قبل الوضع تظهر في `placements` بلا `lastPlacement`.
- السيناريو S3/S4 يرسل الضربات بعد الإطار المحدد وقبل التالي (نفس توقيت "بين إطارين") عبر `G.drawStroke`، والجدار السادس يُرسل ديناميكيًا عند إطار 339 عندما يقترب المقاتلان وتكون المسافة ≤ مدى الضربة والحبر ≥ 30 ولا يوجد جدار، ثم يفشل بـ `blocked` عند اكتمال الإيماءة في الإطار 360.
- smoke يستخدم صفحة جديدة للجولة ذات الجدار بدل النقر على زر إعادة اللعب، لأن الصفحة الجديدة تعيد الساعة اليدوية إلى 0 وتضمن "جولة جديدة" نظيفة. أُضيفت لقطة `smoke-4-wall-end.png` إضافية لتغطية نهاية جولة الجدار إضافة إلى اللقطات المطلوبة.
- قياس زمن التكافؤ في smoke = `(clockAtWinner - STEP_MS) / 1000` لأن أول إطار في اللعبة له dt=0؛ هذا يعطي فرقًا ≤ ~0.003s عن golden ضمن تسامح 0.02s.
- إنشاء target في CDP تم بدون `width/height` (Chrome رفض `Target.createTarget` بهما على تبويب جديد) ثم ضُبط المقاس عبر `Emulation.setDeviceMetricsOverride(1000×600)`.
- `browser.close()` يغلق العملية التي أطلقها فقط (وعلى Windows عبر `taskkill /T /F` لشجرة PID الخاصة بها) ولا يستخدم أوامر واسعة مثل pkill؛ مجلد المستخدم المؤقت يُحذف بعد إغلاق Chrome مع إعادة محاولة.
- `run-all` يعتبر رمز الخروج 2 من أداة المتصفح `SKIP` لا `FAIL`، لذا يبقى `--browser` ناجحًا برمز 0 عند غياب Chrome مع طباعة سبب التخطي.
- `check-docs` يفحص أيضًا `data/templates.js` لأن `GESTURE_TEMPLATES` (المذكور في التعليمات) يعيش هناك وليس في ملف جذري؛ الأسماء الداخلية فقط أُعفيت في `docs/interfaces-ignore.txt`.
- `README.md` و`docs/*` بُنيت من الكود الفعلي؛ لم يظهر تعارض جوهري مع تقارير المهام السابقة عند مراجعة التواقيع المستخدمة.

## 7. انحرافات عن التعليمات
1. **توقيت إدخال S3/S4:** نُقل الجدار الثاني من الإطار 140 إلى الإطار 152، والخربشة من 170 إلى 174. السبب أن `DrawingInput.gestureTimeout = 0.35s` أي ~21 إطارًا عند 16.67ms؛ ضربة الدرع المرسلة عند 130 لا تكتمل إلا في الإطار 151، فأي إدخال عند 140 يندمج معها في إيماءة واحدة متعددة الضربات فتُرفض الدرعُ وتضيع تجربة التبريد، وكذلك الخربشة عند 170 كانت ستندمج مع جدار 152. النتيجة المحققة للنية: الدرع يُقبل ويوضع في الإطار 151، الجدار الثاني يُرفض بـ `cooldown` في 173، والخربشة تُرفض بـ `too_far` في 195، والجدار السادس يُرفض بـ `blocked` في 360 (في S3 وS4).
2. لا انحرافات أخرى. (لم تُنفّذ أي ميزة لعب إضافية، ولم تُغيَّر أي قيمة CONFIG أو ألوان.)

## 8. الاختبارات

### الحالة الابتدائية (قبل أي تعديل)
شُغّلت الاختبارات الحالية واحدًا واحدًا قبل كتابة أي كود؛ لا فشل ولا حاجة لتعديل أي لون حرفي في الاختبارات:
- `tests/world.test.js`: Passed 334، Failed 0، exit 0.
- `tests/combat.test.js`: Passed 251، Failed 0، exit 0.
- `tests/drawing.test.js`: Passed 110، Failed 0، exit 0.
- `tests/recognizer.test.js`: Passed 167، Failed 0، exit 0.
- `tests/simulate.js`: Passed 48629، Failed 0، exit 0؛ الوضع القديم 12.07/12.47/12.12/12.10s والفائزون blue→red→blue؛ الوضع الجديد 12.519/12.932/12.554/12.600s؛ سيناريو الجدار passOwn=true فوز blue 12/0 عند 14.103s وpassOwn=false فوز blue 4/0 عند 13.253s.

### النتائج النهائية (آخر التشغيلات على الكود الحالي)
| الأمر | النتيجة | التفاصيل |
|---|---|---|
| `node tests/run-all.js` | exit 0 | TOTAL PASS، Passed 49540، Failed 0، 18.36s |
| `node tests/run-all.js --browser` | exit 0 | TOTAL PASS، Passed 49563، Failed 0، 40.58s |
| `tests/combat.test.js` | PASS | 251/0، 0.21–0.23s |
| `tests/drawing.test.js` | PASS | 110/0، 0.18–0.19s |
| `tests/recognizer.test.js` | PASS | 167/0، 8.77–15.13s |
| `tests/world.test.js` | PASS | 334/0، 0.15–0.20s |
| `tests/simulate.js` | PASS | 48629/0، 3.11–4.45s؛ `diff` الخرج مع تشغيل الحالة الابتدائية: مطابق حرفيًا |
| `tests/golden.js` | PASS | 8/0 (4 حتمية + 4 مقارنة)، 5.78–7.81s؛ شُغّل مرتين متتاليتين وخرج التشغيلان متطابقين حرفيًا |
| `tools/check-docs.js` | PASS | 41/0 (41 اسمًا موثقًا، 32 معفى) |
| `tools/smoke.js` (داخل run-all --browser) | PASS | 23/0، 12.42s |
| `node tools/smoke.js --check-screens` | exit 0 | 23/0؛ 7 لقطات مطابقة لـ screens.json |
| `node tests/golden.js --scenario S3 --verbose` | exit 0 | S3 OK، 2/0 |
| `node tests/golden.js --update --scenario S1` | exit 0 | S1 no changes، 1/0 |
| `node tools/serve.js 8099` | HTTP 200 | طبع الرابط ثم أُوقف الخادم بنجاح |

مسار Chrome الذي وُجد: `C:\Program Files\Google\Chrome\Application\chrome.exe` (Node v24.20.0). اختُبر مسار عدم وجود Chrome بجعل `fs.existsSync` يعيد false لمسارات Chrome فطُبعت الرسالة العربية ورُمي خطأ `code='NO_CHROME'`؛ لم يُشغَّل سيناريو smoke الكامل برمز 2 لأن Chrome مثبت على هذا الجهاز.

مخرجات smoke الأخيرة:
```
PASS index manual-clock round + wall drawing (13 passed, 0 failed)
PASS missing templates (3 passed, 0 failed)
PASS gallery pages (6 passed, 0 failed)
PASS screens match (7 files)
Passed checks: 23
Failed checks: 0
```
تفاصيل فحص index: في 1.000s المقاتلان في `charge`؛ عند ~2.000s القذيفتان `flying`؛ الجولة بلا إدخال انتهت بـ `blue` وصحة `2/0` ومدة مطابقة لـ S2 golden ضمن 0.02s؛ جولة الجدار الجديدة عند 1.2s: إيماءة ماوس حقيقية (21 نقطة عبر `canvasToPage`) قُبلت `wall` و`lastPlacement.ok=true` وظهر عنصر wall للتأكيد في `__debug`؛ لا أخطاء Console في الصفحات الثلاث للمعارض ولا في الصفحة الرئيسية، وملف غياب القوالب تجاوز 404 الخاص بـ `data/templates.js` فقط وكان `recognizer === null` مع استمرار حلقة اللعبة.

### جدول ملخصات golden الكامل
كل صف هو جولة؛ نقاط التفتيش الكاملة (أول 8 حروف كل 30 إطارًا) محفوظة في `tests/golden/golden.json`، والعمود الأخير يعرض عددها فقط. الأزمنة مقربة لثلاث خانات للعرض؛ المقارنة الفعلية بتسامح 1e-6.

| السيناريو | الخطوة | الجولة | الفائز | المدة (s) | الصحة b/r | إصابات القذائف b/r | أول شحن b/r | أول قذيفة b/r | أول إصابة b/r | عناصر أُنشئت | أسباب فشل الوضع | البصمة | نقاط التفتيش |
|---|---:|---:|---|---:|---|---|---|---|---|---:|---|---|---|---:|
| S1-legacy | 16.67 | 1 | blue | 12.069 | 4/0 | 0/0 | -/- | -/- | 2.701/2.467 | 0 | - | `d9af3baf0f9cd261f7f8ebe9f615d055d6c3b79c` | 24 |
| S1-legacy | 16.67 | 2 | red | 12.069 | 0/4 | 0/0 | -/- | -/- | 2.467/2.701 | 0 | - | `877328e43800639d7b2a3658d72a9ce33d8df894` | 24 |
| S1-legacy | 16.67 | 3 | blue | 12.069 | 4/0 | 0/0 | -/- | -/- | 2.701/2.467 | 0 | - | `718121c58d9179f068997eb643ab6e3436d920bb` | 24 |
| S1-legacy | 33.33 | 1 | blue | 12.465 | 4/0 | 0/0 | -/- | -/- | 2.700/2.466 | 0 | - | `baf17a2fe3121b3e778bebcd27b18d9b1918533d` | 12 |
| S1-legacy | 33.33 | 2 | red | 12.465 | 0/4 | 0/0 | -/- | -/- | 2.466/2.700 | 0 | - | `2ed54c43e6b2cf7f20395deed969b70c93a2da42` | 12 |
| S1-legacy | 33.33 | 3 | blue | 12.465 | 4/0 | 0/0 | -/- | -/- | 2.700/2.466 | 0 | - | `ecfaa74afa8365b71dd22ee93f930fe4d8da7ea5` | 12 |
| S1-legacy | 6.94 | 1 | blue | 12.124 | 4/0 | 0/0 | -/- | -/- | 2.686/2.464 | 0 | - | `0f703cc822787a619916c5d388ab82a6d3afdf4b` | 58 |
| S1-legacy | 6.94 | 2 | red | 12.124 | 0/4 | 0/0 | -/- | -/- | 2.464/2.686 | 0 | - | `727d36e65a2cdb471b83d33dec6e622ab09c8974` | 58 |
| S1-legacy | 6.94 | 3 | blue | 12.124 | 4/0 | 0/0 | -/- | -/- | 2.686/2.464 | 0 | - | `383758e5fa3b95d075cad742ac72d22b08a1fa4f` | 58 |
| S1-legacy | 50 | 1 | blue | 12.100 | 4/0 | 0/0 | -/- | -/- | 2.750/2.500 | 0 | - | `5cde075f4a09ece7e056bcbb2b0b1a074977165d` | 8 |
| S1-legacy | 50 | 2 | red | 12.100 | 0/4 | 0/0 | -/- | -/- | 2.500/2.750 | 0 | - | `512ed462f33d791c193847611a2e4e726dbb8cce` | 8 |
| S1-legacy | 50 | 3 | blue | 12.100 | 4/0 | 0/0 | -/- | -/- | 2.750/2.500 | 0 | - | `0866bb40ead987815e2c8bfab40807ade447f5e6` | 8 |
| S2-ranged | 16.67 | 1 | blue | 12.519 | 2/0 | 1/1 | 0.800/0.800 | 1.800/1.800 | 2.517/2.517 | 0 | - | `13b5faaf6628f02f00ee9bdaa132cb8e39c3fc18` | 25 |
| S2-ranged | 16.67 | 2 | red | 12.519 | 0/2 | 1/1 | 0.800/0.800 | 1.800/1.800 | 2.517/2.517 | 0 | - | `015654e5f2361d8cdb544d4717c6b58e585dea90` | 25 |
| S2-ranged | 16.67 | 3 | blue | 12.519 | 2/0 | 1/1 | 0.800/0.800 | 1.800/1.800 | 2.517/2.517 | 0 | - | `66968d6398658a0a357ff4f72ee564acdb66be7f` | 25 |
| S2-ranged | 33.33 | 1 | blue | 12.932 | 2/0 | 1/1 | 0.833/0.833 | 1.866/1.866 | 2.566/2.566 | 0 | - | `eb9697eec329f74ece0126b1f6e947301c13e2c1` | 12 |
| S2-ranged | 33.33 | 2 | red | 12.932 | 0/2 | 1/1 | 0.833/0.833 | 1.866/1.866 | 2.566/2.566 | 0 | - | `0c20cfe8847648491f61ad7f1faf6db026c4c615` | 12 |
| S2-ranged | 33.33 | 3 | blue | 12.932 | 2/0 | 1/1 | 0.833/0.833 | 1.866/1.866 | 2.566/2.566 | 0 | - | `c252500dd32117308fe18177af77eb9d93f00a7e` | 12 |
| S2-ranged | 6.94 | 1 | blue | 12.554 | 2/0 | 1/1 | 0.805/0.805 | 1.811/1.811 | 2.533/2.533 | 0 | - | `658532e518bc810f15c458e0bba0c6bf7553cc38` | 60 |
| S2-ranged | 6.94 | 2 | red | 12.554 | 0/2 | 1/1 | 0.805/0.805 | 1.811/1.811 | 2.533/2.533 | 0 | - | `b1149ad710759768c735b951c718eadd6bf8a158` | 60 |
| S2-ranged | 6.94 | 3 | blue | 12.554 | 2/0 | 1/1 | 0.805/0.805 | 1.811/1.811 | 2.533/2.533 | 0 | - | `6de205bb447ea47fa678ed0ca612484923283fbd` | 60 |
| S2-ranged | 50 | 1 | blue | 12.600 | 2/0 | 1/1 | 0.800/0.800 | 1.800/1.800 | 2.550/2.550 | 0 | - | `f214b7678d4be8eefef675ff38cff466a35b3c3c` | 8 |
| S2-ranged | 50 | 2 | red | 12.600 | 0/2 | 1/1 | 0.800/0.800 | 1.800/1.800 | 2.550/2.550 | 0 | - | `89639a44b3a331e66e4e02f1845854215b1ff8a7` | 8 |
| S2-ranged | 50 | 3 | blue | 12.600 | 2/0 | 1/1 | 0.800/0.800 | 1.800/1.800 | 2.550/2.550 | 0 | - | `213ad153523c4cc92bd5c041fbe2c892731f0235` | 8 |
| S3-scripted-ranged | 16.67 | 1 | blue | 14.086 | 12/0 | 1/0 | 0.800/0.800 | 1.800/1.800 | 5.851/2.517 | 3 | cooldown, blocked | `82c62ee5e244a76fb57bc054221f98a5fc357b8c` | 28 |
| S4-scripted-passOwn-false | 16.67 | 1 | blue | 13.236 | 4/0 | 0/0 | 0.800/0.800 | 1.800/1.800 | 3.867/3.634 | 3 | cooldown, blocked | `a6936bb26d51cae49ac07e038a741d82a879e1bc` | 26 |

في S3 وS4 سجل الإيماءات متطابق في الإطارات والنتائج: الإيماءة 1 (جدار) مقبولة ووُضعت في الإطار 94؛ 2 (سيف) مقبولة ووُضعت في 121؛ 3 (درع) مقبولة ووُضعت في 151؛ 4 (جدار ثانٍ) مقبولة ورفض الوضع بـ `cooldown` في 173؛ 5 (خربشة ثابتة) مرفوضة بـ `too_far` في 195؛ 6 (جدار فوق المقاتل) مقبولة ورفض الوضع بـ `blocked` في 360.

مطابقة تقارير سابقة: S1 يعطي `12.069/12.465/12.124/12.100s` أي `12.07/12.47/12.12/12.10`، الفائزون blue/red/blue، الصحة 4/0 و0/4، وإصابات القذائف 0. S2 يطابق جدول تقرير المهمة 6: 16.67→12.519s (2/0، أول شحن 0.800، أول قذيفة 1.800، أول إصابة 2.517)، 33.33→12.932s (0.833/1.866/2.566)، 6.94→12.554s (0.805/1.811/2.533)، 50→12.600s (0.800/1.800/2.550)، والفائزون blue/red/blue.

## 9. مشاكل معروفة وأشياء تحتاج انتباه
- انزياح إطاري S3/S4 من 140→152 و170→174 موثق أعلاه؛ أي تعديل مستقبلي لـ `gestureTimeout` أو `minPointDistance` سيغيّر جدولة الإيماءات وقد يتطلب مراجعة `SCRIPTED_STROKES`.
- اعتماديات golden: S1/S2 لا يعتمدان على القوالب أو الألوان (البصمة تقرأ `__debug` فقط)، لكن S3/S4 يعتمدان على `data/synthetic-templates.json`؛ تغيير هذا الملف أو عتبات المتعرّف سيغيّر بصماتهما المقصودة ويستوجب `--update` مع تبرير.
- `screens.json` يعتمد على Chrome/الخطوط/نظام التشغيل؛ قد تختلف بصمات PNG على جهاز آخر. الافتراضي يطبع تحذيرًا فقط، بينما `--check-screens` يفشل؛ يُحدَّث فقط بتغيير بصري مقصود.
- `tools/browser.js` يتطلب Node 22+ لتوفر `WebSocket` العام؛ على Linux/macOS لم يُختبر فعليًا في هذه البيئة (طُبّق هنا Windows/Chrome).
- `makeCtxMock` لا ينفّذ تدرجات canvas الحقيقية، لذا اختبارات vm/golden تستخدم مسار itemart الاحتياطي؛ smoke في المتصفح يغطي المسار الحقيقي.
- `run-all --browser` عند غياب Chrome يعرض `SKIP` لـ smoke ويخرج 0 وليس 2؛ الأدوات نفسها (`smoke`) تخرج 2. إن أردت اعتبار غياب Chrome فشلًا في CI فيلزم خيار إضافي/تعديل سلوك.
- `run-all` يطبع آخر 30 سطرًا تلقائيًا عند الفشل إلا مع `--verbose` (حيث يطبع الخرج الكامل أصلًا).
- `tests/golden.js --update` يعيد كتابة الملف كاملًا من النتيجة الحالية للسيناريوهات المحددة مع الحفاظ على البقية؛ راجع الفروقات المطبوعة دائمًا قبل الالتزام بالملف.

## 10. اقتراحات للمهمة التالية
- استخدم `node tests/golden.js --verbose` قبل وبعد إعادة الهيكلة الكبيرة القادمة؛ أي انحراف سيُظهر أول نقطة تفتيش والإطار المقابل مباشرة، فيكفي إصلاح السبب بدل تحديث golden.
- أضف خطوة CI تشغّل `node tests/run-all.js --browser` وتفشل إذا لم يُحدَّث golden/ screens دون تبرير، مع تخزين لقطات الفشل.
- وسّع الاختبارات الأخرى تدريجيًا لتستخدم `harness.js` و`assert.js` عند الحاجة لتحميل `game.js` (مثل اختبارات تكامل الرسم/الوضع)، مع إبقاء اختبارات الوحدات كما هي.
- أضف اختبارًا لواجهة `tools/browser.js` نفسها (صفحة HTML بسيطة تختبر `mouse` و`waitFor` و`useManualClock` و`--check-screens`)، بما فيه اختبار خروج رمز 2 عند غياب Chrome.
- أضف خيارًا في `run-all` لرفض `SKIP` (مثل `--strict-browser`) إن أردت أن يفشل CI عند غياب Chrome.
- فكّر في توسيع golden بسيناريوهات فيزيائية إضافية (ارتداد/تعدد قذائف/عناصر متعددة) قبل تغييرات التوازن الكبيرة، مع إبقاء S1/S2 مرجعًا ثابتًا للسلوك الأساسي.
