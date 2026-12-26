# تقرير المهمة 9: فصل المحاكاة عن العرض والإدخال + أوامر وأحداث وإعادة تشغيل

## 1. ملخص
- فُصلت المحاكاة في `simulation.js` (`Simulation` و`FixedStepper`) بلا أي اعتماد على DOM أو canvas أو drawing أو recognizer، وأصبحت `game.js` منسّقًا رقيقًا (`Game`) فقط.
- أُضيفت `Rng` الحتمية و`Recorder`/`Replayer` والمتحكمات (`Null`/`Scripted`/`HumanDraw`) و`Renderer` بمراحل رسم ثابتة، مع أوامر `place` وأحداث كاملة وبصمة `digest`.
- `projectile.js` يعيد الآن مصفوفة `impacts` لكل ارتطام دون تغيير سلوك.
- `golden.js` و`simulate.js` و`smoke --check-screens` نجحت كلها بلا أي تحديث للقيم المتوقعة أو البصمات؛ `tests/sim.test.js` الجديد يحمّل المحاكاة في vm بلا DOM.
- أُضيف سيناريو خطوة ثابتة في المتصفح إلى `tools/smoke.js` ووثائق `docs/ARCHITECTURE.md` وتحديثات `INTERFACES`/`CONVENTIONS`/`README`.

## 2. الملفات

| الملف | الحالة | ما تغيّر |
|---|---|---|
| `config.js` | عُدّل | إضافة `CONFIG.sim` و`CONFIG.players` فقط؛ لم تتغير أي قيمة لعب/لون حالية. |
| `projectile.js` | عُدّل | `ProjectileSystem.update` يجمع `impacts` لكل ارتطام ويعيدها؛ حفظ `broken` من `hitItem` للحواجز؛ نفس منطق الحركة والضرر. |
| `rng.js` | أُنشئ | `Rng` (mulberry32) بكل الدوال المطلوبة. |
| `simulation.js` | أُنشئ | `Simulation` (الحالة، `startRound`، `applyCommand`، `step`، `getView`، `snapshot`، `digest`) و`FixedStepper`. |
| `replay.js` | أُنشئ | `Recorder` (`record`، `toJSON`، `configHash`) و`Replayer.replay`. |
| `controllers.js` | أُنشئ | `PlayerController`، `NullController`، `ScriptedController`، `HumanDrawController`. |
| `renderer.js` | أُنشئ | نقل دوال الرسم العامة من `game.js` مع تمرير `ctx`/الحالة، وإضافة `Renderer` و`Renderer.STAGES`. |
| `game.js` | أُعيدت كتابته | أصبح `Game` فقط + الإقلاع + `window.__debug`؛ لا دوال رسم ولا منطق قتال. |
| `index.html` | عُدّل | ترتيب السكربتات الجديد فقط (17 سكربتًا) دون تغيير الهيكل أو الأنماط. |
| `tests/sim.test.js` | أُنشئ | 1661 تأكيدًا للمحاكاة النقية والأوامر/الأحداث والحتمية والتسجيل والإعادة والخطوة الثابتة و`getView` و`Rng` والمتحكمات و`Renderer` وما بعد نهاية الجولة و`impacts`. |
| `tests/helpers/harness.js` | عُدّل | `read()` فقط: يقرأ الكائنات الحية من `game.sim` و`game.ui` و`game.drawing` بدل المتغيرات العامة المحذوفة. |
| `tests/simulate.js` | عُدّل | طريقة القراءة فقط: `deadPose` يصل إلى المقاتل عبر `window.__debug.sim`، وكتلة `setupTieState` تربط `blue/red/projectiles` من `sim` بدل المتغيرات العامة. لم تتغير أي قيمة متوقعة. |
| `tools/browser.js` | عُدّل | إضافة خيار `transforms` في `startStaticServer` و`launch` (تحويل نص ملفات من الخادم)، وإصلاح قراءة `DevToolsActivePort` عند `EBUSY` أثناء كتابة Chrome للملف، وإعادة محاولة واحدة لإطلاق Chrome عند فشل البدء. |
| `tools/smoke.js` | عُدّل | فحص غياب القوالب صار `game.recognizer === null` بعد نقل المتغير، وإضافة سيناريو `fixed timestep browser round`، وإعادة محاولة واحدة لكل سيناريو عند تعطل اتصال Chrome (مع عدّ التأكيدات مرة واحدة فقط). |
| `tools/check-docs.js` | عُدّل | تحديث رسالة النجاح لتعرض عدد ملفات المصدر المفحوصة؛ الاكتشاف يقرأ كل ملفات `.js` الجذرية تلقائيًا فشمل الملفات الجديدة. |
| `docs/ARCHITECTURE.md` | أُنشئ | مخطط التدفق، مسؤولية الملفات، الأوامر والأحداث كاملة، عزل المحاكاة، إضافة AI/لاعب ثانٍ لاحقًا، مراحل `Renderer`. |
| `docs/INTERFACES.md` | عُدّل | أقسام جديدة لـ `rng/simulation/replay/controllers/renderer/game`، تحديث `ProjectileSystem.update`، `__debug`، ترتيب السكربتات/الإطار، وجدول CONFIG. |
| `docs/CONVENTIONS.md` | عُدّل | الزمن والخطوة الثابتة، ترتيب السكربتات، عزل المحاكاة/الرسم، الاختبارات الحتمية وRecorder/Replayer، قاعدة عدم تحديث golden في إعادة الهيكلة. |
| `README.md` | عُدّل | خريطة الملفات الجديدة، وصف `game.js` الجديد، اختبار المحاكاة النقية ووضع الخطوة الثابتة. |
| `docs/interfaces-ignore.txt` | عُدّل | نقل تعليق ثوابت التنسيق الداخلية من `game.js` إلى `renderer.js` (الأسماء نفسها). |
| `reports/task-9-report.md` | أُنشئ | هذا التقرير. |

لم تُحذف أي ملفات ولم تُعدَّل `tests/golden/golden.json` ولا `tests/golden/screens.json` ولا `items.js` ولا `tests/combat.test.js` أو `tests/drawing.test.js` أو `tests/recognizer.test.js` أو `tests/world.test.js` أو `tests/golden.js`.

## 3. الواجهات العامة

### 3.1 جدول «من أين إلى أين» (متغيرات/دوال `game.js` القديمة)

| القديم في `game.js` | الجديد |
|---|---|
| `canvas`, `ctx` | حقول `Game.canvas` و`Game.ctx` (يُنشآن في الإقلاع) |
| `drawing` | `Game.drawing` (و`new DrawingInput(canvas)` داخل `Game`) |
| `ink` | `sim.inks[side]` (حبر مستقل لكل جهة)؛ الواجهة تقرأ `sim.inks[CONFIG.drawing.owner]` |
| `world` | `sim.world` |
| `projectiles` | `sim.projectiles` |
| `recognizer` | `Game.recognizer` (لا يزال `null` عند غياب القوالب) |
| `overlay`, `winnerText`, `restartButton` | حقول `Game.overlay` و`Game.winnerText` و`Game.restartButton` |
| `blue`, `red` | `sim.fighters.blue` و`sim.fighters.red` |
| `winner` | `sim.winner` |
| `firstStriker` | `sim.firstStriker` |
| `lastRecognition`, `lastPlacement`, `toast` | `Game.ui.lastRecognition` و`Game.ui.lastPlacement` و`Game.ui.toast` |
| `previousTime` | `Game.previousTime` |
| `handleGesture(gesture)` | `HumanDrawController.handleGesture` → `onRecognized` في `Game.handleRecognized` ثم `place_result` في `Game.handlePlaceResult` |
| `createFighter(side)` | `Simulation._createFighter(side)` (داخلي) ويُستدعى من `Simulation.startRound` |
| `startRound()` | `Simulation.startRound(firstStriker)` + `Game.resetRoundUi()`؛ `Game.restart()` يقلب `firstStriker` |
| `endRound(side)` | `round_end` من `Simulation.step` ثم `Game.showResult(winner)` |
| `update(dt)` | تنسيق `Game.frame` (الإدخال/التوست/المتحكمات) + `Simulation.step(dt, commands)` + `Game.handleEvents` |
| `drawBackground()` | `drawBackground(ctx)` في `renderer.js` |
| `drawHealthBar(fighter)` | `drawHealthBar(ctx, fighter)` في `renderer.js` |
| `drawFighter(fighter)` | `drawFighter(ctx, fighter)` في `renderer.js` |
| `drawToast(context)` | `drawToast(ctx, toast, owner)` في `renderer.js` |
| `drawRecognitionDebug(context)` | `drawRecognitionDebug(ctx, result)` في `renderer.js` |
| `drawPlacementDebug(context)` | `drawPlacementDebug(ctx, placement, recognition, ink)` في `renderer.js` |
| `render()` | `Renderer.render({ sim, ui, drawing, inkSide })` |
| `gameLoop(timestamp)` | `Game.frame(timestamp)` و`Game.start()` |
| `window.__debug.getState()` | `Game.getState()` مبني على `sim.snapshot()`، ويعرضه `window.__debug.getState()` |

### 3.2 `rng.js`
- `Rng`: `new Rng(seed = 0)` (mulberry32)؛ الحقل `state:number` (32 بت).
- `next() -> number` في `[0,1)`؛ `int(n) -> number` في `[0,n)` (0 إن كانت n غير صالحة)؛ `range(a,b) -> number` في `[a,b)`؛ `pick(array) -> any`؛ `chance(p) -> boolean`؛ `getState() -> number`؛ `setState(n) -> void`؛ `static Rng.fromState(n) -> Rng`.

### 3.3 `simulation.js`
- حقول `Simulation`: `fighters {blue,red}`, `world`, `projectiles`, `inks {blue,red}`, `rng`, `seed`, `phase ('running'|'ended')`, `winner (null|'blue'|'red')`, `firstStriker`, `roundNumber`, `time`, `tick`, `lastEvents`.
- `new Simulation({ seed = CONFIG.sim.seed, firstStriker = 'blue' } = {})`: ينشئ الكائنات ثم `startRound(firstStriker)`.
- `startRound(firstStriker = this.firstStriker) -> void`: يعيد إنشاء المقاتلين بمواضع `CONFIG.fighter.startX` ولون/اتجاه الجهة، يفرّغ العالم والقذائف، يعيد ضبط `inks.blue` و`inks.red`، `phase='running'`, `winner=null`, `time=0`, `tick=0`, `roundNumber += 1`، يبقي `rng` متسلسلًا، ويضيف `round_start` معلّقًا لأول `step`.
- `applyCommand(cmd, events) -> void`: يطبق `place` عبر `world.tryPlace` ويضيف `place_result`، أو `command_rejected`؛ لا يرمي استثناءات.
- `step(dt, commands = []) -> Event[]`: ينفّذ الترتيب الإلزامي (الأوامر/رفض `round_over` ← env ← التقاط hp/state ← تحديث المقاتلين حتى بعد النهاية ← إن لم تكن running يعيد ← تحديث الحبرين والعالم ← `consumeShot/spawn/shot_fired` ← `projectiles.update` والأحداث ← الضربات القريبة ← `tryAttackBarrier/hitItem` ← أحداث الحالة ← فحص الموت و`round_end` ← `time += dt`, `tick += 1`). يخزن النتيجة في `lastEvents`.
- `getView(side) -> object` (نسخة JSON-آمنة للقراءة فقط): `{ side, time, tick, phase, winner, self:{x,hp,state,facing,rangedCooldown,attackCooldown}, enemy:{...}, items:[{id,type,owner,kind,x,y,width,height,durability,state}], projectiles:[{id,side,x,y,dir,state}], ink:{value,max}, cooldowns:{wall,sword,shield}, itemDefs:{wall:{cost,cooldown,kind,width,height,durability},...} }`.
- `snapshot() -> object`: JSON-آمن كامل: الحالة، `rngState`، المقاتلين (x,y,vx,hp,state,...)، العناصر، القذائف، الحبر للجهتين، التبريدات.
- `digest() -> string`: 16 خانة hex = بصمتا FNV-1a 32بت على سلسلتين مختلفتين لسلسلة الحالة المقربة 6 منازل (x,y,hp,state للمقاتلين، العناصر، القذائف، الحبر للجهتين، phase, winner, tick)؛ `Simulation._fnv1a(text, basis=0x811c9dc5)` مساعد ثابت.
- `FixedStepper`: `new FixedStepper(sim, step, maxSteps = CONFIG.sim.maxStepsPerFrame)`؛ الحقول `sim`, `step`, `maxSteps`, `accumulator` (عدد صحيح بوحدات `1/SCALE`), `pendingCommands`؛ `FixedStepper.SCALE = 1e9`؛ `advance(frameDt, commands = [], onStep = null) -> { steps, events }`. الأوامر تُطبق في أول خطوة من الدفعة فقط وتبقى معلقة إن لم تُنفَّذ خطوة؛ `onStep(step, cmds)` اختياري يُستدعى قبل كل `sim.step` (يستخدمه `Recorder` في وضع الخطوة الثابتة).

### 3.4 `replay.js`
- `new Recorder(sim)`؛ الحقل `steps`؛ `record(dt, commands = []) -> void` يحفظ نسخة JSON بدون `meta`؛ `toJSON() -> { version:1, seed, firstStriker, roundNumber, configHash, steps:[[dt,[commands]],...] }`؛ `static Recorder.configHash() -> string` (FNV-1a 8 hex لـ `JSON.stringify(CONFIG)`).
- `static Replayer.replay(recording, { onStep } = {}) -> { digest, steps, finalSnapshot }`: يتحقق من `configHash` ويرمي `Error` واضحًا عند الاختلاف، ينشئ `Simulation({seed, firstStriker})` جديدة، يشغّل الخطوات، يستدعي `onStep(i, sim, events)`. `steps` في النتيجة = عدد الخطوات المنفّذة.

### 3.5 `controllers.js`
- `PlayerController`: `new PlayerController(side)`؛ الحقل `side`؛ `update(dt, view) -> void` (لا شيء)؛ `drainCommands() -> []`.
- `NullController extends PlayerController`: `new NullController(side)`؛ لا أوامر.
- `ScriptedController extends PlayerController`: `new ScriptedController(side, script = [])` حيث `script` مصفوفة `{at:number, command:any}` (ثوانٍ من بداية الجولة `view.time`)؛ الحقول `script`, `issued`, `commands`؛ `update(dt, view)` يصدر كل أمر مرة واحدة عند أول `view.time >= at`؛ `drainCommands() -> array` يفرّغ الطابور.
- `HumanDrawController extends PlayerController`: `new HumanDrawController(side, { drawing, recognizer, onRecognized } = {})`؛ الحقول `drawing`, `recognizer`, `onRecognized`, `lastRecognition`, `commands`؛ يربط `drawing.onGesture`؛ `handleGesture(gesture)` يحسب `result = recognizer.recognize(gesture)` (أو لا شيء إن كان `recognizer` فارغًا)، يخزّن `lastRecognition`، ينادي `onRecognized(result, gesture)`، وإن قُبلت يضيف `{ type:'place', side, item: result.label, x: gesture.bounds.centerX, y: gesture.bounds.centerY, meta:{ recognition: result, bounds: gesture.bounds } }`؛ `drainCommands() -> array`.

### 3.6 `renderer.js`
- `drawBackground(ctx)`؛ `drawHealthBar(ctx, fighter)`؛ `drawFighter(ctx, fighter)`؛ `drawToast(ctx, toast, owner)`؛ `drawRecognitionDebug(ctx, result)`؛ `drawPlacementDebug(ctx, placement, recognition, ink)` — نفس مخرجات الدوال القديمة مع تمرير `ctx` والحالة المطلوبة.
- `Renderer`: `new Renderer(ctx)`؛ `render(frame, hooks = {})` حيث `frame = { sim, ui, drawing, inkSide }`؛ يستدعي `hooks.onStage(name)` قبل كل مرحلة بالترتيب `Renderer.STAGES`:
  `background`, `healthBar:blue`, `healthBar:red`, `world`, `fighter:blue`, `fighter:red`, `chargeOrb:blue`, `chargeOrb:red`, `projectiles`, `drawing`, `drawingDebug`, `toast`, `recognitionDebug`, `placementDebug`, `ink`, `chips`.

### 3.7 `projectile.js`
- `ProjectileSystem.update(dt, ctx) -> Impact[]`؛ كل عنصر: `{ projectileId:number, side:'blue'|'red', target:'fighter'|'barrier', targetId:'blue'|'red'|number, x:number, damage:number, broken:boolean }`؛ `targetId` جهة المقاتل أو id العنصر، `damage` = ضرر القذيفة للمقاتل و`0` للحاجز، `broken` من `world.hitItem` (false للمقاتل).

### 3.8 `game.js`
- `new Game({ canvas, ctx, overlay, winnerText, restartButton })`: يملك canvas/ctx وDOM و`drawing` و`recognizer` و`sim` و`renderer` و`ui = { toast, lastRecognition, lastPlacement }` و`controllers` و`pendingCommands` و`recorder` و`stepper` و`previousTime`. ينشئ `HumanDrawController` عند `CONFIG.players[side] === 'human'` و`NullController` عند `'none'`، وينشئ `FixedStepper` إذا كان `CONFIG.sim.fixedStep` عددًا موجبًا.
- `start() -> void`؛ `frame(timestamp) -> void`؛ `restart() -> void`؛ `resetRoundUi() -> void`؛ `handleRecognized(side, result, gesture) -> void`؛ `handlePlaceResult(event, dt) -> void`؛ `showResult(winner) -> void`؛ `handleEvents(events, dt) -> void`؛ `startRecording() -> Recorder`؛ `exportReplay() -> object|null`؛ `getState() -> object`.
- `window.__debug`: `getState()` بنفس عقد المهمة 8؛ `sim` مرجع `Simulation` الحي؛ `startRecording() -> Recorder`؛ `exportReplay() -> object|null`.

### 3.9 الأوامر والأحداث كاملة

**الأوامر:**
```
{ type: 'place', side: 'blue'|'red', item: 'wall'|'sword'|'shield'|string, x: number, y: number, meta?: any }
```
- `meta` اختياري؛ `HumanDrawController` يضع `{ recognition, bounds }`، ويعيده `place_result` كما هو، ولا يسجّله `Recorder`.
- الأوامر غير الصالحة: `command_rejected` بالحقول `{ type, reason:'invalid_command'|'unknown_command'|'round_over', side:'blue'|'red'|null, commandType:string|null }`.

**الأحداث:**
```
round_start      { type, roundNumber, firstStriker }
place_result     { type, side, label, ok, reason, itemId, displayName, x, y, meta }
command_rejected { type, reason, side, commandType }
charge_start     { type, side, x, y }
shot_fired       { type, side, projectileId, x, y, dir, damage }
projectile_hit   { type, projectileId, side, target:'fighter'|'barrier', targetId, x, damage, broken }
item_hit         { type, source:'projectile'|'melee', itemId, side, hit, broken }
fighter_hurt     { type, side, hp, amount, x, y }
fighter_died     { type, side, x, y }
round_end        { type, winner:'blue'|'red', reason:'ko'|'double_ko' }
```
- `place_result.reason`: `null` عند النجاح، أو `'invalid'|'unknown_item'|'cooldown'|'no_ink'|'blocked'`؛ `itemId=null` و`displayName=null` حسب الحالة.
- ترتيب الأحداث داخل الخطوة مطابق لترتيب `Simulation.step` الموثق في `docs/ARCHITECTURE.md` و`docs/INTERFACES.md`.

## 4. إضافات CONFIG
أُضيفت فقط المفاتيح التالية في `config.js` (لم تُعدّل أي قيم قائمة):
- `CONFIG.sim = { seed: 1, fixedStep: null, maxFrameTime: 0.25, maxStepsPerFrame: 10 }`
- `CONFIG.players = { blue: 'human', red: 'none' }`
- `CONFIG.drawing.owner` بقي `'blue'` كما هو. `CONFIG.combat` و`items.js` والألوان لم تتغير.

## 5. ترتيب السكربتات في index.html بعد المهمة، وترتيب الاستدعاء في كل إطار

### ترتيب السكربتات
1. `config.js`
2. `items.js`
3. `stickman.js`
4. `fighter.js`
5. `drawing.js`
6. `ink.js`
7. `itemart.js`
8. `world.js`
9. `projectile.js`
10. `rng.js`
11. `simulation.js`
12. `replay.js`
13. `data/templates.js`
14. `recognizer.js`
15. `controllers.js`
16. `renderer.js`
17. `game.js`

### ترتيب كل إطار (`Game.frame`)
1. `dt = min((timestamp - previousTime)/1000, CONFIG.maxDeltaTime)` ثم `drawing.update(dt)` (وقد يكتمل gesture فيستدعي متحكم الرسم).
2. تقدّم عمر `ui.toast` وحذفه عند `toastDuration`.
3. لكل جهة (`blue`, `red`): `controller.update(dt, sim.getView(side))` ثم `controller.drainCommands()` ← `pendingCommands`.
4. تسجيل إن كان `Recorder` مفعّلًا، ثم:
   - وضع قديم (`fixedStep === null`): `events = sim.step(dt, commands)`.
   - وضع ثابت: `stepper.advance(dt, commands, onStep).events` (يسجّل Recorder كل خطوة عبر `onStep`).
5. `handleEvents(events, dt)`: `place_result` ← آخر وضع/توست (مع زيادة عمر التوست بـ `dt`)، ثم `round_end` ← `showResult(winner)`.
6. `renderer.render({ sim, ui, drawing, inkSide: CONFIG.drawing.owner })` بمراحل `Renderer.STAGES` الست عشرة.
7. `requestAnimationFrame` للإطار التالي.

داخل `Simulation.step(dt, commands)` الترتيب مطابق لما كان في `update(dt)` القديم: الأوامر (أو رفض `round_over`) ← `env` ← التقاط hp/state ← `blue.update` ثم `red.update` ← إن لم تكن `running` توقف ← `inks.blue.update`, `inks.red.update`, `world.update` ← `consumeShot`/`spawn`/`shot_fired` ← `projectiles.update` والأحداث ← `first.tryAttack(second, env)` ثم `second.tryAttack(first, env)` ← `tryAttackBarrier`/`hitItem` ← أحداث `charge_start/fighter_hurt/fighter_died` ← فحص الموت و`round_end` ← `time += dt`, `tick += 1`.

## 6. قرارات التصميم
- **`Game.handlePlaceResult` يعيد بناء `ui.lastPlacement` ككائن `{ok, reason, item, def}`** من `place_result` والـ`world` و`ITEM_DEFS`، لأن `place_result` المطلوب في الحدث لا يحمل الكائنات الحية؛ هذا يحفظ عقد الاختبارات القديمة (`placement.item` و`placement.def`).
- **فصل توست الرفض عن توست الوضع:** `Game.handleRecognized` ينشئ توست `'?'` فور الرفض داخل `drawing.update`، بينما توست `place_result` يُنشأ بعد الخطوة ثم يزيد عمره بـ `dt` مرة واحدة، ليبقى التوقيت المرصود مطابقًا للكود القديم (golden S3/S4).
- **موضع توست الوضع:** يُستخدم `meta.bounds.minY` و`bounds.centerX` عند وجودهما (من `HumanDrawController`)، وإلا `event.x/y` للأوامر البرمجية.
- **`getState().ink`** يقرأ `snapshot.inks[CONFIG.drawing.owner]` (الافتراضي blue) لأن شريط الحبر يخص جهة `CONFIG.drawing.owner`، بينما لكل جهة حبرها المستقل في المحاكاة.
- **`handlePlaceResult` يستخدم `sim.inks[event.side].flashLow()`** عند `no_ink` بدل كائن حبر عالمي واحد.
- **أسماء أحداث وحقولها** لم تُحدَّد كلها في التعليمات؛ اخترت الأشكال الموثقة أعلاه (بما فيها `commandType`، `hit`، `amount`، `x/y`، و`broken=false` للمقاتل و`damage=0` للحاجز) ووثقتها في `INTERFACES` و`ARCHITECTURE`.
- **`FixedStepper`** استخدم ثابت صنف `SCALE = 1e9` وعدّادًا صحيحًا بوحدات `1/SCALE` من الخطوة. أضفت معاملًا اختياريًا ثالثًا `onStep` لـ `advance` كي يسجّل `Recorder` كل خطوة ثابتة فعلية قبل `sim.step` دون تغيير العقد المطلوب `(frameDt, commands)`. عند step/maxSteps غير صالحين يستخدم 1/60 و`CONFIG.sim.maxStepsPerFrame`.
- **`Recorder`** يزيل `meta` من المستوى الأعلى للأمر فقط (الأوامر مسطحة بطبيعتها) ويستنسخ الأوامر بـ JSON؛ `toJSON` يعيد نسخًا مستقلة. **`Replayer`** يعيد `steps` عددًا لا مصفوفة، ويستدعي `onStep` بعد كل خطوة.
- **`digest`:** سلسلة الحالة تستخدم `toFixed(6)` للأعداد وتشمل العناصر والقذائف والحبر للجهتين و`phase/winner/tick`؛ البصمة الثانية تُحسب على `alt|` + السلسلة نفسها لضمان اختلاف المدخلين.
- **`Renderer`** نقل الدوال العامة إلى `renderer.js` مع إضافة `ctx` كمعامل أول وتمرير الحالة المطلوبة (`toast`, `owner`, `result`, `placement`, `ink`) بدل المتغيرات العالمية؛ أسماء المراحل أعلاه هي التي يفحصها `onStage` ووثقتها.
- **`tools/browser.js`:** أضفت `transforms` للخادم الثابت لتحقيق سيناريو `fixedStep` دون تعديل `config.js` على القرص، وأصلحت سباق `EBUSY` عند قراءة `DevToolsActivePort` (كان يسبب فشل إطلاق متقطعًا في Windows؛ ظهر أثناء أول محاولة baseline).
- **اختبار tick=300 مع إطار 33.33ms:** المراكم الصحيح لـ `33.33ms` و`1/60` يصل إلى tick 299 ثم يقفز إلى 301 داخل دفعة من خطوتين (لأن 150 إطارًا = 4.9995s < 5s). لذلك يستخدم `runFixedToTick` في `tests/sim.test.js` تقدّمًا جزئيًا صغيرًا عند آخر إطار للوصول إلى tick 300 بالضبط ومقارنة البصمات؛ بقية الأطوال تصل إليه بإطارات عادية. هذا تفصيل اختبار لا تغيير في سلوك `FixedStepper`.
- **جدولة أوامر اختبار الخطوة الثابتة حسب tick:** جُدولت أوامر الاختبار على tick=1 (أول خطوة منفذة لكل أطوال الإطارات الخمسة)، لأن tick=1 هو أول خطوة مشتركة بين كل الأطوال؛ الأوامر تُسلَّم قبل أول إطار وتبقى معلقة حيث لا ينفذ الإطار الأول خطوة (مثل 6.94ms) ثم تُطبَّق في أول خطوة فعلية.
- **`tools/check-docs.js`** كان يكتشف كل ملفات `.js` الجذرية تلقائيًا فشمل الملفات الجديدة؛ حدّثت رسالته فقط لإظهار عدد الملفات المفحوصة (17) بدل تغيير غير ضروري في المنطق.
- **`tests/simulate.js`** عدّلت موضعين للقراءة/الربط فقط (`deadPose` و`setupTieState`) ليصلا إلى المقاتلين/القذائف عبر `window.__debug.sim`؛ لم أغيّر أي رقم أو تأكيد متوقع.

## 7. انحرافات عن التعليمات
لا يوجد. نُفّذت جميع الأجزاء المطلوبة كما وردت، بما فيها تعديل `tests/helpers/harness.js` (قراءة فقط) و`tests/simulate.js` (طريقة القراءة فقط) وعدم تحديث `golden.json` أو `screens.json`.

## 8. الاختبارات

### قبل التعديل (خط الأساس)
- `node tests/golden.js`: PASS، 8/0 (S1 12 جولة، S2 12، S3 1، S4 1).
- `node tests/run-all.js --browser`: المحاولة الأولى انتهت بمهلة `tools/smoke.js` (180s) دون فشل اختبارات أخرى؛ شغّلت `node tools/smoke.js` مباشرة فنجح 23/0. تبيّن لاحقًا سباق `EBUSY` في قراءة `DevToolsActivePort` عند إطلاق Chrome على Windows فأُصلح في `tools/browser.js`. (بقية الاختبارات في تلك المحاولة: combat 251، drawing 110، recognizer 167، world 334، simulate 48629، golden 8، check-docs 41، كلها 0 فشل.)

### النتائج النهائية (على الكود الحالي)
| الأمر | النتيجة | الأرقام الفعلية |
|---|---|---|
| `node tests/run-all.js --browser` | PASS، exit 0 | **TOTAL PASS، Passed 51234، Failed 0، 31.19s** |
| `tests/combat.test.js` | PASS | 251/0، 0.21s |
| `tests/drawing.test.js` | PASS | 110/0، 0.22s |
| `tests/recognizer.test.js` | PASS | 167/0، 9.31s |
| `tests/sim.test.js` | PASS | **1661/0**، 0.84s |
| `tests/world.test.js` | PASS | 334/0، 0.13s |
| `tests/simulate.js` | PASS | **48629/0**، 3.27s؛ القيم القديمة: 12.07/12.47/12.12/12.10s والفائزون blue→red→blue؛ ranged: 12.519/12.932/12.554/12.600s؛ جدار passOwn=true 14.103s (12/0)، passOwn=false 13.253s (4/0) |
| `tests/golden.js` | PASS، exit 0 | **8/0**؛ S1-legacy OK (12 rounds)، S2-ranged OK (12)، S3-scripted-ranged OK (1)، S4-scripted-passOwn-false OK (1)؛ **بلا أي تحديث** لـ `tests/golden/golden.json` ولا أول إطار منحرف |
| `tools/check-docs.js` | PASS، exit 0 | **45/0** (45 اسمًا موثقًا عبر 17 ملف مصدر، 32 معفى) |
| `tools/smoke.js --check-screens` | PASS، exit 0 | **29/0**؛ index 13/0، missing templates 3/0، galleries 6/0، fixed timestep 6/0، screens match 7 ملفات |
| تحقق يدوي عبر `harness.js` لـ `__debug` | PASS | legacy: 24 خطوة مسجلة و24 معادة، digest مطابق؛ fixedStep: 23 خطوة مسجلة و23 معادة، digest مطابق؛ `__debug.sim === game.sim` صحيح في الحالتين |
| `node --check` | PASS | على `config.js`، `projectile.js`، `rng.js`، `simulation.js`، `replay.js`، `controllers.js`، `renderer.js`، `game.js`، `tests/sim.test.js`، `tools/browser.js`، `tools/smoke.js`، `tools/check-docs.js` |

### مخرجات smoke النهائية
```
PASS index manual-clock round + wall drawing (13 passed, 0 failed)
PASS missing templates (3 passed, 0 failed)
PASS gallery pages (6 passed, 0 failed)
PASS fixed timestep browser round (6 passed, 0 failed)
PASS screens match (7 files)
Passed checks: 29
Failed checks: 0
```
- سيناريو `fixed timestep browser round` حمّل `index.html` مع تحويل خادم `config.js` من `fixedStep: null` إلى `fixedStep: 1 / 60`، تحقق أن `CONFIG.sim.fixedStep ≈ 1/60` وأن `game.stepper` موجود، ثم شغّل جولة بساعة يدوية وقارن الفائز والصحة والمدة مع S2 golden بتسامح 0.1s؛ نجحت 6 تأكيدات ولا أخطاء console.
- screenshots السبعة مطابقة تمامًا لـ `tests/golden/screens.json` (ترتيب الرسم لم يتغير).
- `tests/golden/golden.json` و`tests/golden/screens.json` لم يُكتبا ولم يُحدَّثا.

## 9. مشاكل معروفة وأشياء تحتاج انتباه
- **حدود `FixedStepper` عند 33.33ms:** كما هو موضح في القسم 6، إطارات 33.33ms مع خطوة 1/60 لا تمر بـ tick=300 على حدود الإطارات (299 ثم 301)؛ أي مراقبة لـ tick 300 تحتاج قراءة داخل الدفعة أو إطارًا جزئيًا. هذا سلوك رياضي متوقع وليس خطأ في المراكم.
- **تسجيل `Recorder` في وضع الخطوة الثابتة** يعتمد على المعامل الاختياري الثالث `onStep` في `FixedStepper.advance` (غير مذكور في التوقيع الأصلي لكنه إضافة متوافقة). `Replayer` يعيد تشغيل الخطوات المسجلة كخطوات محاكاة مباشرة ولا يحتاج `FixedStepper`.
- **`Recorder.startRecording`/`Replayer` لا يدعمان إعادة التشغيل المتعدد للجولات** بشكل خاص: التسجيل يفترض أن الخطوات تبدأ من إنشاء المحاكاة/الجولة الأولى، و`roundNumber` في التسجيل وصفي؛ بدء التسجيل بعد `restart` أو إعادة تشغيل عدة جولات يحتاج تصميمًا إضافيًا.
- **`DrawingInput` واحد:** إذا ضُبط `CONFIG.players.blue` و`red` كلاهما `'human'` فسيشتركان في `drawing` نفسه وسيفوز آخر متحكم يربط `drawing.onGesture`؛ دعم لاعبين بشريين يحتاج سطح رسم منفصلًا لكل لاعب وتعديل `Renderer` لعرض حبرين/لوحتين.
- **`Game` ما زال يحتوي منطق عرض/نصوص UI:** خرائط نصوص التوست (`جدار (تبريد)`، `حبر غير كافٍ`...) ومعالجة `place_result/round_end` موجودة في `Game` وليست في طبقة ViewModel مستقلة.
- **`Rng` غير مستخدم بعد** في أي منطق لعب أو ذكاء/عناصر؛ بذرة `CONFIG.sim.seed` لا تؤثر حاليًا على النتائج (مقصود في هذه المهمة).
- **`sim.test.js`** يعتمد على أرقام golden S1/S2 (16.67ms، الجولة 1)؛ أي تعديل لاحق في golden يجب أن يراجعه.
- **`tools/browser.js`** ما زال يتطلب Node 22+ لـ `WebSocket` العام؛ اختبار `fixedStep` في المتصفح يعتمد على Chrome مثبت (Chrome موجود على هذا الجهاز، ومسار غيابه `NO_CHROME` لم يُختبر كسيناريو smoke كامل في هذه المهمة).
- **تعطل Chrome المتقطع أثناء `smoke`:** ظهر فشل عابر `CDP connection closed` في تشغيل `run-all --browser` بعد التسليم. أضفت إعادة محاولة واحدة لبدء Chrome في `launch`، وإعادة محاولة واحدة لكل سيناريو smoke عند أخطاء اتصال CDP فقط (لا عند فشل تأكيد)، مع عدّ التأكيدات في `finish()` حتى لا تُحسب مرتين. بعد التعديل نجح `run-all --browser` ب‍51234/0 في 26.59s و`smoke` 29/0 ثلاث مرات متتالية.
- **`digest`** لا يشمل `rngState` ولا `cooldowns` ولا `pendingEvents` ولا `projectiles` الأطول من الحقول المذكورة؛ هو بصمة الحالة المطلوبة في التعليمات وليس بديلًا عن `snapshot`.

## 10. اقتراحات للمهمة التالية
- **فصل `Game` إلى Presenter/ViewModel:** استخراج نصوص التوست وقواعد `place_result/round_end` إلى طبقة عرض/أحداث مستقلة حتى لا تعرف `Game` نصوص الواجهة أو `ITEM_DEFS`.
- **متحكم AI تجريبي:** إضافة `AiController extends PlayerController` يقرأ `view` فقط (مثلًا يستخدم `view.self`, `view.enemy`, `view.cooldowns`, `view.ink` و`view.itemDefs`) ويصدر أوامر `place`؛ لا يحتاج أي تعديل في `Simulation`.
- **دعم لاعبين بشريين:** إعادة هيكلة `DrawingInput`/`Renderer` لدعم لوحة رسم أو مالك لكل جهة (حبران وشريطان، وشريط chips لكل جهة)، مع ربط `CONFIG.players` بمتحكمين بشريين.
- **إعادة تشغيل متعددة الجولات:** تسجيل إعادة التشغيل/الأحداث `restart` في `Recorder` أو تصميم `ReplaySession` يضم عدة جولات مع `roundNumber`.
- **استخدام `Rng` مستقبلًا:** توليد عناصر/ذكاء اصطناعي/تنويعات حتمية من `rng` مع إضافة حالته إلى `snapshot/digest` عند الحاجة.
- **تحسين وضع الخطوة الثابتة:** إتاحة قراءة الحالة بعد كل خطوة داخل الدفعة (مثل `advance(..., { onAfterStep })`) لتسهيل الاختبارات والتصحيح دون إطارات جزئية.
- **المكان الذي ما زال يخلط الإدخال بالمنطق:** `DrawingInput` ما زال يجمع التقاط المؤشر وإنهاء الإيماءة والتلاشي ورسم الحبر والتشخيص (`render/renderDebug`)؛ و`HumanDrawController` يعتمد مباشرة على `drawing.onGesture` و`drawing.bounds`. الخطوة التالية الطبيعية فصل `DrawingInput` إلى `PointerInput → GestureBuilder → HumanDrawController` مع إبقاء الرسم في `Renderer`.
