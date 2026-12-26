# بنية اللعبة (ARCHITECTURE)

## 1. المخطط العام

```
إدخال المستخدم (pointer على canvas)
        │
        ▼
DrawingInput (drawing.js) ── gesture مكتملة ──► HumanDrawController
        │                                               │
        │                                               ▼
        │                                      Command { type:'place', ... }
        │                                               │
        │                                               ▼
        │                          Simulation.step(dt, commands)  ◄── HumanDrawController / AiController / NullController
        │                                               │
        │                                               ├──► Events (مصفوفة)
        │                                               │
        ▼                                               ▼
Renderer.render(frame)  ◄──────────── Game (game.js) ──► UI: toast / enemyToast / lastRecognition / lastPlacement / overlay
ستائر الرسم: canvas + DOM النتيجة
```

التدفق في كل إطار (`game.js`):

1. `drawing.update(dt)` قد يكمل إيماءة، فيصل الحدث إلى `HumanDrawController`.
2. يتقدم عمر التوست الحالي و`ui.enemyToast` ويُحذف كل منهما عند `CONFIG.recognizer.toastDuration`.
3. `updateFocus(dt)` يعطي `simDt` (×`CONFIG.focus.slowFactor` أثناء الرسم)، ثم `fx.update(dt)` و`fx.consumeHitStop(simDt)`؛ عند `simDt === 0` تُتخطى المتحكمات والمحاكاة والأحداث (توقف لحظي).
4. كل متحكم (`controllers[side]`) يستدعي `update(simDt, sim.getView(side))` ثم `drainCommands()`، وتُجمع الأوامر في `game.pendingCommands`. المتحكم يُختار حسب `game.mode` الناتج من `parseModeQuery(location.search)`.
5. إن كان `Recorder` مفعّلًا يُسجّل الخطوة بـ`simDt`، ثم:
   - الوضع القديم (`CONFIG.sim.fixedStep === null`): `sim.step(simDt, commands)` مباشرة.
   - وضع الخطوة الثابتة: `FixedStepper.advance(simDt, commands)` الذي يستدعي `sim.step(step, cmds)` بعدد الخطوات المستحقة.
6. تُعالج الأحداث في `Game.handleEvents`: `projectile_hit` على مقاتل ← مؤثر `heavy`، `item_hit` ← `light`، `fighter_hurt` (بلا قذيفة وبلا موت) ← `light`، `fighter_died` ← `kill`؛ ثم `place_result` ← آخر وضع/توست لجهة اللاعب، أو `enemyToast` عند وضع الخصم الناجح (بلا لمس `lastPlacement`/`toast`/`ink.flashLow` للاعب)، و`round_end` ← `showResult`.
7. `Renderer.render({ sim, ui, drawing, inkSide: CONFIG.drawing.owner, showEnemyInk: mode[enemySide] !== 'none', focus })` يرسم بالترتيب الثابت، بما فيه `toast:enemy` وشريط حبر الخصم `inkEnemy` وشريط التركيز الصغير في مرحلة `ink`.
8. بعد العرض: `fx.draw(ctx)` ثم `canvas.style.transform` من `fx.shakeOffset()` (صفر أثناء الرسم).
9. `requestAnimationFrame` يجدول الإطار التالي.

## 2. مسؤولية كل ملف

| الملف | المسؤولية |
|---|---|
| `config.js` | `CONFIG` المجمّد: اللعب واللون والرسم و`sim` و`players`. لا سلوك فيه. |
| `items.js` | `ITEM_DEFS` المجمّد (جدار/سيف/درع) كبيانات. |
| `rng.js` | `Rng`: مولّد أرقام عشوائية حتمي (mulberry32) ببذرة وحالة قابلة للحفظ. غير مستخدم بعد في منطق اللعب. |
| `fighter.js` | `Fighter`: الحركة، الهجوم القريب، الشحن، القذيفة، التصادم مع الحواجز، الضرر، والتجهيزات (سيف/درع) ومتانتها وأحداثها. |
| `ink.js` | `Ink`: الحبر، التجدّد، الخصم، وميض النقص، ورسم شريطه؛ و`drawInkBar` المشتركة لشريط اللاعب (`ink.bar`) وشريط الخصم (`ink.enemyBar`). |
| `world.js` | `WorldItem` و`ItemWorld`: وضع العناصر، السقوط، العمر، التلاشي، الضرب، التبريد، الحواجز. |
| `projectile.js` | `Projectile` و`ProjectileSystem`: إنشاء القذائف وتصادمها الكاسح وإرجاع `impacts`. |
| `simulation.js` | `Simulation`: الحالة كاملة والمنطق والأوامر والأحداث والعرض للقراءة `getView` و`snapshot` و`digest`. و`FixedStepper`: مراكم الخطوة الثابتة. لا يعرف DOM/رسم. |
| `replay.js` | `Recorder`: تسجيل الأوامر لكل خطوة بدون `meta`. و`Replayer`: إعادة التشغيل والتحقق من `configHash`. |
| `controllers.js` | `PlayerController` وفئاته: `NullController`، `ScriptedController`، `HumanDrawController`. الإدخال → أوامر فقط. |
| `ai.js` | `AiController extends PlayerController`: خصم آلي حتمي بثلاثة مستويات من `CONFIG.ai.levels`؛ يقرأ `view` فقط ويصدر أوامر `place` (جدار/درع للدفاع، سيف/درع للضربة القريبة والتجهيز الافتتاحي). لا يعرف DOM ولا `Simulation` مباشرة. |
| `stickman.js` | `computeStickPose` و`drawStickFigure`: رسم الشخصيات. |
| `itemart.js` | رسم العناصر والقذائف وكرات الشحن والأيقونات والتجهيزات (سيف في اليد، درع، وصف المتانة/العمر) فقط. |
| `drawing.js` | `DrawingInput`: التقاط المؤشر، بناء الإيماءة، التلاشي، التشخيص، والرسم. |
| `recognizer.js` | `GestureRecognizer` ($P) ومساعدات التطبيع والمسافات والتقييم. |
| `data/templates.js` | `GESTURE_TEMPLATES` (قوالب المتعرّف). |
| `renderer.js` | `Renderer` ودوال الرسم العامة (`drawBackground`، `drawHealthBar`، `drawFighter`، `drawToast`، `drawRecognitionDebug`، `drawPlacementDebug`) بترتيب مراحل ثابت من 20 مرحلة تشمل `toast:enemy` و`inkEnemy` (شريط حبر الخصم عند `showEnemyInk`). |
| `fx.js` | مؤثرات عرض فقط: `FX_CONFIG`، `createFxRandom`، `drawBrushStroke`، `createFx` (قطرات/بقع/انفجارات/اهتزاز/توقف لحظي). لا يقرأ ولا يكتب المحاكاة. |
| `game.js` | `Game`: يملك canvas/ctx وDOM و`sim` و`renderer` و`drawing` و`recognizer` و`controllers` و`ui` و`fx`؛ منسّق رقيق وحلقة الإطارات و`window.__debug` ورصيد التركيز. يعرّف أيضًا `parseModeQuery(search)` (`?ai=` و`?blueai=` و`?fx=off`) التي تحدد `mode` والمتحكمين والمؤثرات. |
| `index.html` | هيكل الصفحة وترتيب السكربتات. |
| `tests/sim.test.js` | اختبار المحاكاة في vm بلا DOM + Rng + Replay + Controllers + Renderer + الخطوة الثابتة. |

## 3. قاعدة عزل المحاكاة

- `Simulation` (في `simulation.js`) لا يلمس `document` ولا `window` ولا `canvas` ولا `ctx` ولا `DrawingInput` ولا `GestureRecognizer`، ولا يستدعي أي دالة رسم أو `render`.
- يعتمد فقط على: `CONFIG`، `ITEM_DEFS`، `Fighter`، `Ink`، `ItemWorld`، `ProjectileSystem`، `Rng`.
- يمكن تحميل الملفات `config.js, items.js, fighter.js, ink.js, world.js, projectile.js, rng.js, simulation.js, replay.js` في سياق vm لا يحتوي إلا `console` و`Math` (كما يفعل `tests/sim.test.js`).
- الرسم معزول في `renderer.js` و`itemart.js` و`stickman.js` و`drawing.js` وواجهات `render`/`renderChips`/`renderDebug` داخل الكائنات؛ `Renderer` هو من يستدعيها.
- `Game` فقط هو من يربط DOM والإدخال والمحاكاة والعرض.

## 4. الأوامر (Commands)

كل أمر كائن بسيط JSON-آمن (ما عدا `meta` التي قد تحمل نتيجة التعرّف):

```
{ type: 'place', side: 'blue' | 'red', item: 'wall' | 'sword' | 'shield' | string, x: number, y: number, meta?: any }
```

- `side`: الجهة المالكة؛ `x/y`: مركز العنصر المطلوب (للحواجز يُثبّت `y` على الأرض داخل `ItemWorld`).
- `meta`: اختياري؛ `HumanDrawController` يضع `{ recognition: result, bounds: gesture.bounds }`، ويعيده `place_result` كما هو، ولا يسجّله `Recorder`.
- الأوامر غير الصالحة لا ترمي استثناءات أبدًا.

### الرفض (`command_rejected`)

```
{ type: 'command_rejected', reason: 'invalid_command' | 'unknown_command' | 'round_over', side: 'blue'|'red'|null, commandType: string|null }
```

- `invalid_command`: الأمر ليس كائنًا، أو `side` غير معروف، أو `x/y` غير منتهيين، أو `item` غير نصي/فارغ.
- `unknown_command`: `type` غير معروف (أو غير موجود).
- `round_over`: أي أمر يُرسل بعد `phase === 'ended'`.

## 5. الأحداث (Events)

`Simulation.step(dt, commands)` يعيد مصفوفة أحداث بهذا الترتيب الزمني داخل الخطوة:

1. أحداث `round_start` المعلّقة من `startRound` (في أول `step` فقط).
2. `place_result` (ومعه فورًا `equipment_equip` إن كان الأمر تجهيزًا) أو `command_rejected` لكل أمر بالترتيب.
3. `shot_fired` لكل جهة أطلقت قذيفة (ترتيب blue ثم red).
4. `projectile_hit` لكل ارتطام (ترتيب القذائف)، ويتبعها `item_hit` عند ارتطام حاجز.
5. `item_hit` من الضربات القريبة بالترتيب `[first, second]`.
6. `charge_start` ثم `fighter_hurt` ثم `fighter_died` (كل نوع بترتيب blue ثم red).
7. أحداث `equipment_absorb/equipment_use/equipment_end` المتراكمة، بترتيب blue ثم red ثم بترتيب تراكمها.
8. `round_end` عند نهاية الجولة.

الأشكال الكاملة:

```
round_start    { type, roundNumber, firstStriker }
place_result   { type, side, label, ok, reason, itemId, equipped, displayName, x, y, meta }
               // reason: null | 'invalid' | 'unknown_item' | 'cooldown' | 'no_ink' | 'no_target' | 'blocked'
               // equipment: itemId=null و equipped=true
command_rejected { type, reason, side, commandType }
charge_start   { type, side, x, y }
shot_fired     { type, side, projectileId, x, y, dir, damage }
projectile_hit { type, projectileId, side, target:'fighter'|'barrier', targetId, x, damage, broken, absorbed }
               // targetId: 'blue'|'red' للمقاتل، أو id العنصر للحاجز؛ damage=0 للحاجز؛ absorbed=true إن امتص درع
equipment_equip  { type, side, slot:'weapon'|'offhand', itemType, durability, refreshed }
equipment_absorb { type, side, slot:'offhand', itemType, durability, broken, source:'melee'|'projectile'|null }
equipment_use    { type, side, slot:'weapon', itemType, durability, broken }
equipment_end    { type, side, slot, itemType, reason:'expired'|'broken' }
item_hit       { type, source:'projectile'|'melee', itemId, side, hit, broken }
fighter_hurt   { type, side, hp, amount, x, y }
fighter_died   { type, side, x, y }
round_end      { type, winner:'blue'|'red', reason:'ko'|'double_ko' }
```

- `round_start` يُضاف في `startRound` إلى قائمة معلّقة وتُعاد ضمن أول `step`؛ لا تُفقد إن كانت `dt=0`.
- `round_end` يأتي مرة واحدة؛ بعدها تستمر الخطوات في تحديث المقاتلين (الوقوف/السقوط) دون تغيير `time` أو `tick`.

## 6. الخطوة الثابتة والتسجيل

- `FixedStepper` يراكم `frameDt` مقصوصًا بـ `CONFIG.sim.maxFrameTime` بعدّاد صحيح بوحدات `1/SCALE` من الخطوة (`FixedStepper.SCALE = 1e9`). ينفّذ حتى `maxStepsPerFrame` خطوة، وتُطبّق الأوامر في أول خطوة من الدفعة فقط؛ إن لم تُنفَّذ خطوة تبقى معلّقة.
- `Recorder.record(dt, commands)` يجب أن يُستدعى قبل كل `sim.step`؛ يحفظ نسخة JSON من الأوامر بدون `meta`. `toJSON()` يعيد `{ version:1, seed, firstStriker, roundNumber, configHash, steps:[[dt, [commands]], ...] }` حيث `configHash` بصمة FNV-1a لـ `JSON.stringify(CONFIG)`.
- `Replayer.replay(recording, { onStep })` يتحقق من `configHash` أولًا ويرمي خطأ واضحًا عند الاختلاف، ثم ينشئ `Simulation` جديدة بنفس `seed` و`firstStriker` ويعيد `{ digest, steps, finalSnapshot }`.
- في وضع الخطوة الثابتة يمرّر `Game` إلى `FixedStepper.advance` دالة `onStep` تسجّل كل خطوة فعلية قبل تنفيذها.

## 7. كيف يُضاف متحكم ذكاء اصطناعي أو لاعب ثانٍ لاحقًا (غير منفّذ الآن)

1. أنشئ صنفًا يرث `PlayerController` في `controllers.js` (أو ملف جديد يُحمّل بعده) مع `constructor(side)` و`update(dt, view)`.
2. اقرأ `view` فقط (نسخة JSON-آمنة لا تؤثر على المحاكاة)، وادفع الأوامر إلى طابور داخلي، ثم أعدها من `drainCommands()`.
3. اربط المتحكم في `CONFIG.players[side]` أو في `Game`؛ لا يحتاج الذكاء الاصطناعي إلى لمس DOM أو canvas أو `Simulation` مباشرة.
4. للاعب ثانٍ:
   - الحبر مستقل أصلًا لكل جهة (`sim.inks.blue` و`sim.inks.red`) والتبريدات داخل `ItemWorld` لكل مالك.
   - يلزم مصدر إدخال رسم منفصل لكل لاعب (أو تعيين `DrawingInput.owner`) لأن `DrawingInput` الحالي واحد؛ ثم إنشاء `HumanDrawController` للجهة الثانية بـ `side` الصحيح و`drawing` الخاص بها.
   - `Renderer` يستقبل `inkSide` واحدًا لشريط الحبر الحالي؛ لتعدد اللوحات يلزم توسيع واجهة العرض لاحقًا.
   - اختبر أي متحكم جديد بـ `tests/sim.test.js` وبـ `ScriptedController` للأوامر المجدولة حسب `view.time` أو حسب `view.tick` في وضع الخطوة الثابتة.

## 8. مراحل العرض (`Renderer.STAGES`)

بالترتيب الإلزامي، مع استدعاء `hooks.onStage(name)` قبل كل مرحلة:

```
background
healthBar:blue
healthBar:red
world
fighter:blue
fighter:red
chargeOrb:blue
chargeOrb:red
projectiles
drawing
drawingDebug
toast
recognitionDebug
placementDebug
ink
chips
```
