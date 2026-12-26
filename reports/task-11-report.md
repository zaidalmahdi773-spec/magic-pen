# تقرير المهمة 11: الخصم الأحمر يفكر ويرسم (ذكاء اصطناعي) + حبر الخصم ظاهر

## 1. ملخص
- أُضيف `AiController` (يرث `PlayerController`) في `ai.js`: يقرأ `view` فقط، بلا `Math.random`/`Date`/`performance.now`، وبـ`Rng` خاص به (بذرة `seed * 2654435761 + (blue?1:2)`)، بثلاثة مستويات تُضبط من `CONFIG.ai.levels`، ويصدر أوامر `place` فقط (جدار/درع للدفاع، سيف/درع للضربة القريبة، وتجهيز افتتاحي).
- الوضع الافتراضي الآن إنسان (أزرق) ضد ذكاء اصطناعي (أحمر، `normal`)؛ و`?ai=off|easy|normal|hard` و`?blueai=easy|normal|hard` تتحكم عبر `parseModeQuery(search)`، و`?blueai=` يعطّل الرسم ولا ينشئ `HumanDrawController`.
- اللاعب يرى الآن شريط حبر الخصم (`inkEnemy` عبر `drawInkBar` و`CONFIG.ink.enemyBar` بـ x=680) وتوستات وضع الخصم الناجح (`toast:enemy` عبر `ui.enemyToast`) دون أن تلمس `ui.lastPlacement` أو `ui.toast` أو `ink.flashLow` للاعب.
- `Renderer.STAGES` صارت 20 مرحلة بالترتيب المطلوب، و`getView` صار يحمل `config = { projectileSpeed, projectileRadius }`، و`getState()` صار يحمل `mode`.
- golden (S1–S5) مطابق دون تحديث، و`screens.json` لم يتغير فيه سوى إضافة بصمة اللقطة الجديدة `reports/smoke/smoke-6-ai.png`؛ الاختبارات الكاملة: 51071 ناجحًا / 0 فاشل (مع smoke 46 تأكيدًا).

## 2. الملفات
| الملف | ما تغير |
|---|---|
| `ai.js` (جديد) | الصنف `AiController` كاملًا: البناء والبذرة، إدارة الزمن وإعادة الضبط عند جولة جديدة، `globalCooldown`، تتبّع تهديدات الشحن والقذائف، جدولة القرار مع `jitter`/`mistakeChance`، القرار الدفاعي (wall/shield مع `reserve` والطوارئ)، الردّ القريب (سيف/درع)، التجهيز الافتتاحي، و`drainCommands()`. |
| `config.js` | `players.red` صار `'ai'`؛ كتلة `CONFIG.ai` كاملة (المفاتيح المطلوبة + خمسة مفاتيح مساعدة)؛ `CONFIG.ink.enemyBar` بنفس أبعاد وألوان `ink.bar` وبـ`x = 680`. |
| `ink.js` | استخراج `drawInkBar(ctx, ink, bar)` مشتركة؛ `Ink.render` يستدعيها بـ`CONFIG.ink.bar` دون تغيير المظهر. |
| `simulation.js` | `getView(side)` يضيف `config: { projectileSpeed, projectileRadius }` من `CONFIG.combat` (وكان `itemDefs[type].slot` و`self/enemy.equipment` موجودين من المهمة 10). لا تغيير آخر. |
| `renderer.js` | `Renderer.STAGES` 20 مرحلة: أُضيفت `toast:enemy` بعد `toast` و`inkEnemy` بعد `ink`؛ `render` يقبل `frame.showEnemyInk` وحساب `enemySide`، ويرسم `drawToast(ctx, ui.enemyToast, ui.enemyToast.side)`، و`inkEnemy` تُرسم فقط عند `showEnemyInk === true` عبر `drawInkBar(ctx, sim.inks[enemySide], CONFIG.ink.enemyBar)` (بشرط `typeof drawInkBar === 'function'`). |
| `game.js` | الثابتان `ENEMY_TOAST_HEAD_OFFSET = 40` و`AI_DIFFICULTIES`؛ الدالة العامة `parseModeQuery(search)`؛ `Game.mode` و`createControllers()` (Human/Ai/Null، بذرة AI = `CONFIG.sim.seed + sim.roundNumber`)؛ `restart()` يعيد إنشاء المتحكمات؛ `resetRoundUi()` يضبط `drawing.setEnabled(mode.blue === 'human')` ويصفّر `ui.enemyToast`؛ `handleEnemyPlaceResult(event, dt)` جديد وتفويض إليه من `handlePlaceResult` لأحداث جهة الخصم؛ `showResult` يصفّر `enemyToast`؛ `frame` يقدّم عمر `enemyToast` ويمرّر `showEnemyInk: mode[enemySide] !== 'none'`؛ `getState()` يضيف `mode`. |
| `index.html` | وسم `<script src="ai.js">` بعد `controllers.js` وقبل `renderer.js`. |
| `tests/helpers/harness.js` | `location: { search: options.search === undefined ? '?ai=off' : options.search }` في sandbox الـvm. |
| `tests/helpers/headless.js` (جديد) | `runHeadless(sim, controllers, maxSeconds = 40)`: خطوة `1/60` مع `dt = 0` في أول خطوة، يعيد `{ sim, events, steps, issued, time, tick, winner, phase }`. |
| `tests/ai.test.js` (جديد) | 12 مجموعة اختبار و148 تأكيدًا (انظر القسم 8). |
| `tests/game-modes.test.js` (جديد) | 42 تأكيدًا: `parseModeQuery`، المتحكمات حسب الوضع، جولة AI كاملة عبر harness مع `ui.enemyToast`، ومراحل `Renderer` ورسم `inkEnemy` فقط عند `showEnemyInk`. |
| `tests/sim.test.js` | `expectedStages` صارت 20 مرحلة، وتأكيدات جديدة لـ`view.config` و`itemDefs[type].slot` و`self/enemy.equipment` (لم يُحذف أو يُضعف أي تأكيد). |
| `tools/smoke.js` | كل روابط `goto('index.html')` القديمة صارت `index.html?ai=off`؛ سيناريوان جديدان: `ai round` (على `?ai=normal`، 5 تأكيدات + لقطة `smoke-6-ai.png`) و`ai demo` (على `?blueai=hard&ai=normal`، 5 تأكيدات)؛ `SCREEN_NAMES.ai` وإضافة اللقطة إلى `updatedScreens`. |
| `tests/golden/screens.json` | أُضيفت بصمة واحدة: `reports/smoke/smoke-6-ai.png` = `a477abdea4a13c0f805d6f12346b971f76a2d4be`؛ بصمات اللقطات التسع القديمة لم تتغير (تحقق آلي قبل/بعد). |
| `reports/smoke/smoke-6-ai.png` (جديد) | لقطة `ai round`: الأحمر يحمل الدرع، توست «درع» فوقه، شريط حبر الخصم ظاهر أعلى اليمين (53)، والأزرق يشحن في المنتصف. |
| `docs/INTERFACES.md` | قسم `ai.js`، `parseModeQuery` والثوابت و`createControllers` و`handleEnemyPlaceResult`، تحديث `Renderer.render`/`STAGES`/`getView`/`getState`/ترتيب السكربتات وترتيب كل إطار وجدول CONFIG (`ai`، `ink.enemyBar`، `players`، `drawInkBar`). |
| `docs/ARCHITECTURE.md` | مخطط التدفق و`enemyToast` وتفاصيل المتحكمات وملف `ai.js` و`drawInkBar` و`handleEvents`. |
| `docs/CONVENTIONS.md` | ترتيب تحميل `ai.js` بعد `controllers.js`، وسلوك `location.search` الافتراضي في harness. |
| `README.md` | فكرة اللعب (الخصم الذكي وأوضاع `?ai=`/`?blueai=`)، و`ai.js`، و`drawInkBar`، والاختبارات والأدوات الجديدة. |
| `reports/task-11-report.md` (جديد) | هذا التقرير. |

لم تُحذف أي ملفات. `tests/golden/golden.json` و`tests/simulate.js` لم يُلمسا.

## 3. الواجهات العامة
### `ai.js` — `AiController extends PlayerController`
- `new AiController(side, { difficulty = CONFIG.ai.difficulty, seed = CONFIG.sim.seed, params = null } = {})`: `difficulty` غير المعروفة تصير `'normal'`؛ `params` تُدمج فوق `CONFIG.ai.levels[difficulty]` (للاختبار)؛ `rng = new Rng(seed * 2654435761 + (side === 'blue' ? 1 : 2))`؛ يحفظ `side`, `difficulty`, `params`, `rng`, `commands`.
- `update(dt, view)` -> `void`: `now = view.time`؛ إن كان `view.tick < lastTick` أو `view.time < now` يعيد الضبط الداخلي (`_resetState`)؛ إن لم تكن `view.phase === 'running'` لا يفعل شيئًا؛ إن لم يمضِ `CONFIG.ai.globalCooldown` على آخر أمر يتوقف؛ ثم يحدّث التهديدات ويجرّب بالترتيب: دفاع ← ردّ قريب ← تجهيز افتتاحي (أول أمر ناجح في الإطار يكفي).
- `drainCommands()` -> `array`: يفرّغ طابور الأوامر ويعيده. الأمر الوحيد الصادر: `{ type: 'place', side, item, x, y }`.
- دوال داخلية (غير عامة): `_resetState()` (يصفّر `now`, `lastTick`, `lastCommandTime`, `lastMeleeDecision`, `chargeThreat`, `projectileThreats`, `openingDone` ويختار `openingAt = rng.range(openingWindow[0], openingWindow[1])`)، `_scheduleThreat()` (يحدد `due = now + max(0, reaction + jitter*U(-1,1))` و`cancelled = rng.chance(mistakeChance)`)، `_updateThreats`، `_defenseCommand`، `_actOnDefense`، `_actOnMelee`، `_actOnOpening`، `_barrierBetween`، `_projectileSpeed`، `_projectileRadius`، `_cooldownReady`، `_emit`.
- الحقول العامة المكشوفة للاختبار: `side`, `difficulty`, `params`, `rng`, `commands`, `now`, `lastTick`, `lastCommandTime`, `lastMeleeDecision`, `chargeThreat`, `projectileThreats`, `openingDone`, `openingAt`.

### `game.js` — `parseModeQuery` و`Game`
- `parseModeQuery(search)` -> `{ red: 'human'|'ai'|'none', blue: 'human'|'ai'|'none', redDifficulty: 'easy'|'normal'|'hard', blueDifficulty: 'easy'|'normal'|'hard' }`: يبدأ من `CONFIG.players` و`CONFIG.ai.difficulty`، ثم يحلّل أزواج `key=value` مفصولة بـ`&` مع `decodeURIComponent` (بلا `URLSearchParams`)؛ `ai=off` ← أحمر `'none'`؛ `ai=easy|normal|hard` ← أحمر `'ai'` بذلك المستوى؛ `blueai=easy|normal|hard` ← أزرق `'ai'` بذلك المستوى (لا قيمة `off`)؛ أي قيمة أخرى أو زوج غير قابل للفك يُتجاهل.
- `Game.mode` -> `{ red, blue, redDifficulty, blueDifficulty }`: ناتج `parseModeQuery(location.search)` عند البناء (وإن غاب `location` يُمرَّر `''`).
- `Game.createControllers()` -> `void`: لكل جهة `'human'` ← `HumanDrawController` بـ`drawing`/`recognizer`/`onRecognized`، `'ai'` ← `AiController(side, { difficulty, seed: CONFIG.sim.seed + sim.roundNumber })`، غير ذلك ← `NullController`.
- `Game.handleEnemyPlaceResult(event, dt)` -> `void`: عند `event.ok` فقط ينشئ `ui.enemyToast = { text: displayName || '', x, y, age: 0, side: event.side }`؛ للتجهيز: `x = fighter.x`, `y = fighter.y - CONFIG.stick.height - ENEMY_TOAST_HEAD_OFFSET` (40)؛ للعناصر: `x = event.x`, `y = CONFIG.groundY - 130`؛ يزيد `age` بـ`dt` ويحذفه عند `toastDuration`. الفشل لا يُعرض.
- `Game.handlePlaceResult(event, dt)` -> `void`: إن كانت `event.side` غير `CONFIG.drawing.owner` يُفوَّض إلى `handleEnemyPlaceResult` فورًا (بلا لمس `ui.lastPlacement`/`ui.toast`/`ink.flashLow`)؛ وإلا فسلوك اللاعب السابق حرفيًا.
- `Game.frame(timestamp)` -> `void`: يقدّم عمر `ui.toast` و`ui.enemyToast` معًا، ويستدعي `renderer.render({ sim, ui, drawing, inkSide: CONFIG.drawing.owner, showEnemyInk: this.mode[enemySide] !== 'none' })` حيث `enemySide = CONFIG.drawing.owner === 'red' ? 'blue' : 'red'`.
- `Game.restart()` -> `void`: يقلب `firstStriker`، `sim.startRound(next)`، ثم `createControllers()` ثم `resetRoundUi()`.
- `Game.resetRoundUi()` -> `void`: `drawing.clear(); drawing.setEnabled(this.mode.blue === 'human')`، تصفير `ui.toast`/`lastRecognition`/`lastPlacement`/`enemyToast`، مسح نص الفائز وإخفاء الطبقة.
- `Game.getState()` -> object: نفس العقد السابق + `mode: { red, blue, redDifficulty, blueDifficulty }`.
- الثوابت الجديدة في `game.js`: `ENEMY_TOAST_HEAD_OFFSET = 40` (ارتفاع توست تجهيز العدو فوق رأسه)، `AI_DIFFICULTIES = ['easy', 'normal', 'hard']`.

### `ink.js`
- `drawInkBar(ctx, ink, bar)` -> `void`: يرسم خلفية الشريط وحدّه وتعبئته (بلون `fill` أو `lowColor` عند `ink.lowFlashTimer > 0`) ونص قيمته عند `bar.x/bar.y` باستخدام `bar.width/height/border/background/fill/lowColor/textFont/textColor`. `Ink.render(ctx)` صار `drawInkBar(ctx, this, CONFIG.ink.bar)`.

### `simulation.js`
- `getView(side)` -> object: صار `{ side, time, tick, phase, winner, self, enemy, items, projectiles, ink, cooldowns, itemDefs, config }`؛ `config = { projectileSpeed, projectileRadius }` من `CONFIG.combat` (نسخة جديدة كل نداء، وتعديلها لا يؤثر على المحاكاة). `itemDefs[type].slot` و`self/enemy.equipment` كما في المهمة 10.

### `renderer.js`
- `Renderer.render(frame, hooks = {})` -> `void`: `frame = { sim, ui, drawing, inkSide, showEnemyInk }`. المراحل الجديدة: `toast:enemy` (تُرسم إذا وُجد `ui.enemyToast` بـ`drawToast(ctx, ui.enemyToast, ui.enemyToast.side)`) و`inkEnemy` (إذا `frame.showEnemyInk === true` تُرسم `drawInkBar(ctx, sim.inks[enemySide], CONFIG.ink.enemyBar)`؛ `enemySide` هي الجهة الأخرى لـ`inkSide`).
- `Renderer.STAGES` -> `string[]`: 20 اسمًا: `background, healthBar:blue, healthBar:red, world, fighter:blue, fighter:red, equipment:blue, equipment:red, chargeOrb:blue, chargeOrb:red, projectiles, drawing, drawingDebug, toast, toast:enemy, recognitionDebug, placementDebug, ink, inkEnemy, chips`.

## 4. إضافات CONFIG و items.js
`items.js` لم يتغير.

| المفتاح | القيمة الحالية | المعنى |
|---|---|---|
| `players.blue` / `players.red` | `'human'` / `'ai'` | الوضع الافتراضي: إنسان ضد ذكاء اصطناعي (كان الأحمر `'none'`). القيم الصالحة `'human' \| 'ai' \| 'none'`. |
| `ai.difficulty` | `'normal'` | مستوى الأحمر الافتراضي. |
| `ai.minEta` | `0.12` | ثوانٍ؛ القذائف التي تصل أسرع من هذا تُتجاهل. |
| `ai.globalCooldown` | `0.5` | أدنى فاصل بين أوامر الذكاء الاصطناعي. |
| `ai.openingWindow` | `[0.3, 1.2]` | ثوانٍ من بداية الجولة لاختيار موعد التجهيز الافتتاحي. |
| `ai.emergencyEta` (مساعد) | `0.6` | ثوانٍ؛ قذيفة طائرة بـ`eta < 0.6` تُعد طارئة وتتجاوز `reserve`. |
| `ai.emergencyChargeWindow` (مساعد) | `1.0` | ثوانٍ؛ نافذة نهاية الشحن التي تُعد طارئة وتتجاوز `reserve`. |
| `ai.meleeDecisionCooldown` (مساعد) | `3.0` | ثوانٍ؛ أدنى فاصل بين قراري ردّ قريب. |
| `ai.wallClearance` (مساعد) | `20` | بكسل؛ شرط أن يسبق الجدار القذيفة بمقدار `radius + 20`. |
| `ai.wallYOffset` (مساعد) | `50` | بكسل؛ `y = CONFIG.groundY - 50` لأوامر الجدار/الدرع/السيف. |
| `ai.levels.easy` | `{ reaction: 0.85, jitter: 0.25, mistakeChance: 0.35, reserve: 5, openingEquipChance: 0.2, meleeAlertDistance: 150, wallOffsetMin: 70, wallOffsetMax: 110, shieldWeight: 0.3, swordChance: 0.4 }` | معاملات المستوى السهل. |
| `ai.levels.normal` | `{ reaction: 0.60, jitter: 0.20, mistakeChance: 0.15, reserve: 15, openingEquipChance: 0.5, meleeAlertDistance: 200, wallOffsetMin: 70, wallOffsetMax: 110, shieldWeight: 0.4, swordChance: 0.7 }` | معاملات المستوى العادي. |
| `ai.levels.hard` | `{ reaction: 0.40, jitter: 0.15, mistakeChance: 0.05, reserve: 25, openingEquipChance: 0.8, meleeAlertDistance: 240, wallOffsetMin: 70, wallOffsetMax: 110, shieldWeight: 0.5, swordChance: 0.9 }` | معاملات المستوى الصعب. |
| `ink.enemyBar` | `{ x: 680, y: 72, width: 200, height: 12, border: 2, background: '#000000', fill: '#38bdf8', lowColor: '#ef4444', textFont: '10px monospace', textColor: '#e2e8f0' }` | شريط حبر الخصم: نفس أبعاد وألوان `ink.bar` وبـ`x = CONFIG.canvas.width - 20 - bar.width = 680` و`y` نفسه. |

## 5. ترتيب السكربتات في index.html بعد المهمة
`config.js` ← `items.js` ← `stickman.js` ← `fighter.js` ← `drawing.js` ← `ink.js` ← `itemart.js` ← `world.js` ← `projectile.js` ← `rng.js` ← `simulation.js` ← `replay.js` ← `data/templates.js` ← `recognizer.js` ← `controllers.js` ← **`ai.js`** ← `renderer.js` ← `game.js`.

ترتيب كل إطار (`Game.frame`):
1. `dt = min((timestamp - previousTime)/1000, CONFIG.maxDeltaTime)` ثم `drawing.update(dt)`.
2. تقدّم عمر `ui.toast` و`ui.enemyToast` وحذف كل منهما عند `CONFIG.recognizer.toastDuration`.
3. لكل جهة (`blue` ثم `red`): `controller.update(dt, sim.getView(side))` ثم `drainCommands()` ← `pendingCommands`.
4. تسجيل إن كان `recorder` مفعّلًا، ثم `sim.step(dt, commands)` أو `stepper.advance(dt, commands, onStep)`.
5. `handleEvents(events, dt)`: `place_result` (لجهة اللاعب: `handlePlaceResult`؛ لجهة الخصم: `handleEnemyPlaceResult`) ثم `round_end` ← `showResult`.
6. `renderer.render({ sim, ui, drawing, inkSide: CONFIG.drawing.owner, showEnemyInk: mode[enemySide] !== 'none' })` بمراحل `Renderer.STAGES` العشرين: background، healthBar:blue، healthBar:red، world، fighter:blue، fighter:red، equipment:blue، equipment:red، chargeOrb:blue، chargeOrb:red، projectiles، drawing، drawingDebug، toast، toast:enemy، recognitionDebug، placementDebug، ink، inkEnemy، chips.
7. `requestAnimationFrame` للإطار التالي.

## 6. قرارات التصميم
1. **خمسة مفاتيح مساعدة في `CONFIG.ai`**: `emergencyEta`، `emergencyChargeWindow`، `meleeDecisionCooldown`، `wallClearance`، `wallYOffset`؛ وضعتها في CONFIG بدل أرقام مدفونة في `ai.js` التزامًا بقاعدة «كل رقم له معنى في اللعب يوضع في CONFIG»، ولأن التعليمات ذكرت قيمها صراحة (0.6، الثانية الأخيرة، 3 ثوانٍ، radius+20، groundY-50).
2. **`parseModeQuery` بلا `URLSearchParams`**: الـsandbox في harness لا يوفّرها، فحلّلت الاستعلام يدويًا (`split('&')` ثم `decodeURIComponent` مع تجاهل الأزواج غير القابلة للفك).
3. **`drawInkBar` مشتركة في `ink.js`**: بدل تكرار رسم الشريط للخصم، مع إبقاء `Ink.render` بنفس المظهر؛ و`renderer.js` يتحقق من `typeof drawInkBar === 'function'` لأن بعض صناديق الاختبار (مثل sandbox الـrenderer في `tests/sim.test.js`) لا تحمّل `ink.js`.
4. **تتبّع التهديدات**: الشحن كائن واحد (`chargeThreat`) يُنشأ عند أول رصد ويُصفَّر عند انتهاء `enemy.state === 'charge'`؛ القذائف في `Map` بمفتاح `projectile.id` وتُحدَّث `x/dir/eta` كل إطار، وتُحذف عند اختفاء القذيفة من `view.projectiles` (وهذا هو «إلغاء القرار إذا اختفى التهديد»).
5. **الطوارئ**: للقذيفة `eta < emergencyEta`؛ للشحن `chargeElapsed >= chargeDuration - emergencyChargeWindow`. بما أن `chargeDuration = 1.0` و`emergencyChargeWindow = 1.0` فإن أي ردّ على شحن يُعد طارئًا (لا يمنعه `reserve`)؛ `reserve` يؤثر فعليًا على ردود القذائف خارج نافذة الطوارئ (مُختبر).
6. **`chargeElapsed` يُقاس من لحظة أول رصد للشحن** لأن `view` لا يكشف متى بدأ الخصم الشحن، ووقت الرصد هو `now` بعد اجتياز `globalCooldown`.
7. **فحص `globalCooldown` قبل اكتشاف التهديدات** التزامًا بترتيب البنود في التعليمات (بند 2 ثم بند 3)؛ أي تهديد يظهر خلال 0.5 ثانية بعد أمر سابق لا يُسجَّل إلا بعد انتهاء التبريد.
8. **قرار الضربة القريبة**: `lastMeleeDecision` يُحدَّث عند كل محاولة قرار داخل نافذة التنبيه (كل 3 ثوانٍ) حتى لا يُستهلك الـrng كل إطار؛ ونتيجة ذلك أن فشل رمية `swordChance` يُهدر النافذة كاملة (3 ثوانٍ) قبل إعادة المحاولة.
9. **ترتيب محاولات الإطار الواحد**: دفاع ← ردّ قريب ← تجهيز افتتاحي، وأول أمر يُصدر يُنهي الإطار؛ لذلك إن وافق موعد التجهيز الافتتاحي أمرًا دفاعيًا أو تبريدًا عامًا يتأخر التجهيز إلى أول إطار مؤهل (مرة واحدة فقط ثم `openingDone = true`).
10. **بذرة المتحكم**: `seed * 2654435761 + (blue ? 1 : 2)` كما طُلب؛ و`Game` يمرّر `CONFIG.sim.seed + sim.roundNumber` ويعيد إنشاء المتحكمات في `restart()` فيتغير تسلسل كل جولة. `AiController` لا يستهلك `rng` المحاكاة.
11. **فحص وجود حاجز بين المقاتلين** (`_barrierBetween`): يعتمد على `view.items` حيث `kind === 'barrier'` و`state` إما `'falling'` أو `'resting'` وأي مالك، ويقع `x` بين موقعيهما — يمنع تكرار الجدران ويُستخدم أيضًا لتعطيل «التنبيه القريب».
12. **توست العدو**: يُبنى في `handleEnemyPlaceResult` فقط عند النجاح؛ للتجهيز فوق رأس مقاتل الخصم بفارق `ENEMY_TOAST_HEAD_OFFSET = 40`، وللعناصر عند `y = groundY - 130`؛ ولا يُلمس توست اللاعب ولا `ink.flashLow`؛ ويُصفَّر في `resetRoundUi` و`showResult`.
13. **الرسم في وضع بلا لاعب**: `showEnemyInk = mode[enemySide] !== 'none'`؛ في `?ai=off` لا يُرسم شريط الخصم (السلوك القديم)، وفي الوضع الافتراضي ووضع AI ضد AI يُرسم.
14. **لقطة `smoke-6-ai.png`**: تُلتقط عند أول لحظة يملك فيها الأحمر عنصرًا (جدار في `state.items` أو تجهيزًا فعّالًا) بعد انتظار قصير (حتى 0.5 ثانية) لالتقاط جدار إن وُجد؛ في الجولة الملتَقطة كان أول عنصر للأحمر هو الدرع فظهرت اللقطة بالدرع والتوست وشريط حبر الخصم (53).

## 7. انحرافات عن التعليمات
لا يوجد. (المفاتيح الخمسة المساعدة في CONFIG.ai إضافة مسموحة ضمن قاعدة «كل رقم في CONFIG» وهي موثقة أعلاه؛ لقطة smoke التُقطت عند تجهيز الأحمر لا عند جدار لأنه لم يضع جدارًا في تلك الجولة.)

## 8. الاختبارات
شُغّل `node tests/run-all.js --browser` (النتيجة النهائية على الشجرة النهائية):

| الاختبار | النتيجة | ناجح | فاشل | الوقت |
|---|---|---|---|---|
| `tests/ai.test.js` (جديد) | PASS | 148 | 0 | 9.56s |
| `tests/game-modes.test.js` (جديد) | PASS | 42 | 0 | 0.56s |
| `tests/sim.test.js` | PASS | 1521 | 0 | 0.89s |
| `tests/simulate.js` | PASS | 48244 | 0 | 5.32s |
| `tests/golden.js` | PASS | 10 | 0 | 6.75s |
| `tools/check-docs.js` | PASS | 53 | 0 | 0.21s |
| `tools/smoke.js` | PASS | 46 | 0 | 40.02s |
| `tests/combat.test.js` | PASS | 251 | 0 | — |
| `tests/drawing.test.js` | PASS | 110 | 0 | — |
| `tests/equipment.test.js` | PASS | 114 | 0 | — |
| `tests/recognizer.test.js` | PASS | 167 | 0 | — |
| `tests/world.test.js` | PASS | 365 | 0 | — |
| **المجموع** | **PASS** | **51071** | **0** | **74.22s** |

- المرجع السابق (أرقام تقرير المهمة 10): 50864 ناجحًا / 0 فاشل (sim 1519، check-docs 48، smoke 36). الفرق +207 تأكيدًا: 190 في ملفي الاختبار الجديدين (148 + 42)، و+10 في smoke، و+5 في check-docs، و+2 في sim.test (1521 مقابل 1519).
- `node tests/ai.test.js` منفردًا: 148/0. `node tests/game-modes.test.js`: 42/0. `node tools/check-docs.js`: 53/0. `node tests/golden.js`: S1-legacy OK (12)، S2-ranged OK (12)، S3-scripted-ranged OK (1)، S4-scripted-passOwn-false OK (1)، S5-equipment OK (1): 10/0.

### نتائج الصعوبة (من `tests/ai.test.js`، البذور 1..40، خطوة 1/60، حد 40 ثانية)
AI ضد `none` (الأزرق لا يفعل شيئًا):

| المستوى | فوز الأحمر | جولات وضع فيها عنصرًا واحدًا على الأقل | متوسط العناصر الموضوعة | place_result فاشل / الأوامر | أوامر مرفوضة invalid/unknown | جولات انتهت ≤40 ثانية |
|---|---|---|---|---|---|---|
| easy | 90% (36/40) | 39/40 (98%) | 1.73 | 0/69 | 0 | 40/40 |
| normal | 100% (40/40) | 40/40 (100%) | 2.88 | 0/115 | 0 | 40/40 |
| hard | 100% (40/40) | 40/40 (100%) | 3.48 | 0/139 | 0 | 40/40 |

AI ضد AI (100 جولة لكل اتجاه، بذور مختلفة):

| المواجهة | فوز الأزرق | فوز الأحمر | متوسط الطول | أقصى طول | جولات بلا فائز |
|---|---|---|---|---|---|
| blue hard ضد red easy | 72% (72/100) | 28% (28/100) | 12.47s | 16.85s | 0 |
| blue easy ضد red hard | 27% (27/100) | 73% (73/100) | 12.65s | 16.35s | 0 |

- نسبة فوز hard على easy في مجموع الاتجاهين: **72.5% (145/200)** ≥ 0.60 ✓.

### إعدادات `CONFIG.ai.levels` قبل/بعد
| المستوى | قبل | بعد | التعديلات وسببها |
|---|---|---|---|
| easy | `{0.85, 0.25, 0.35, 5, 0.2, 150, 70, 110, 0.3, 0.4}` | كما هو | لا تعديل؛ اجتازت العتبات من أول تشغيل (فوز 90%، عنصر في 98% من الجولات، 0 فشل). |
| normal | `{0.60, 0.20, 0.15, 15, 0.5, 200, 70, 110, 0.4, 0.7}` | كما هو | لا تعديل؛ فوز 100%، عنصر في 100%، 0 فشل. |
| hard | `{0.40, 0.15, 0.05, 25, 0.8, 240, 70, 110, 0.5, 0.9}` | كما هو | لا تعديل؛ فوز 100% ضد none، وفوز 72.5% ضد easy ≥ 0.60. |

ترتيب الحقول في الصفوف أعلاه: `reaction, jitter, mistakeChance, reserve, openingEquipChance, meleeAlertDistance, wallOffsetMin, wallOffsetMax, shieldWeight, swordChance`. لم تُجرَ أي محاولة ضبط (0 من 4 المسموحة)؛ لم يُعدّل أي مفتاح خارج `CONFIG.ai.levels` بعد بدء الاختبارات.

### تأكيدات عُدّلت
| الملف | التأكيد | قبل | بعد | السبب |
|---|---|---|---|---|
| `tests/sim.test.js` | قائمة `expectedStages` | 18 اسمًا تنتهي بـ`ink, chips` | 20 اسمًا: أُضيف `toast:enemy` بعد `toast` و`inkEnemy` بعد `ink` | المرحلتان الجديدتان مطلوبتان في المهمة 11؛ المكافئ (المقارنة الكاملة للقائمة بالترتيب) بقي كما هو وأُضيفت مرحلتان. |
| `tests/sim.test.js` | تأكيدات `getView` | لا يوجد | أُضيفت تأكيدات `itemDefs[type].slot` و`config.projectileSpeed/Radius` و`self/enemy.equipment` | تغطية الحقول الجديدة فقط؛ لا حذف ولا إضعاف. |
| `tools/smoke.js` | عناوين `goto` للسيناريوهات القديمة | `index.html` | `index.html?ai=off` | مطلوب في الجزء 5؛ لم يتغير أي تأكيد قديم (العدد ارتفع 36 ← 46). |
| `tests/helpers/harness.js` | قيمة `location.search` الافتراضية | غير معرّفة | `'?ai=off'` (أو `options.search`) | مطلوب؛ يبقي اختبارات vm القديمة وgolden بلا خصم. |

لم يُحذف أو يُضعف أي تأكيد قائم، ولم تُعدّل أي قيمة لعب قائمة في CONFIG أو `items.js` (سوى `players.red` المطلوب).

### فروقات golden وscreens
- `tests/golden/golden.json`: **لم يُحدَّث**؛ S1–S5 مطابقة (10/0).
- `tests/golden/screens.json`: **لم تتغير أي بصمة قديمة** (9 لقطات: smoke-1-charge، smoke-2-projectiles، smoke-3-end، smoke-4-wall-end، smoke-5-equipment، smoke-draw-lab، smoke-items-gallery، smoke-equipment-gallery، smoke-pose-gallery — طوبقت قبل/بعد بـNode). الفرق الوحيد: إضافة `reports/smoke/smoke-6-ai.png` = `a477abdea4a13c0f805d6f12346b971f76a2d4be` (مطلوبة في 6.3).
- `node tools/smoke.js` (بوضع التحقق دون `--update-screens`) نجح: 46/0، أي أن اللقطات القديمة ما زالت مطابقة لبصماتها.

## 9. مشاكل معروفة وأشياء تحتاج انتباه
- **`reserve` لا يقيّد الدفاع ضد الشحن**: لأن `emergencyChargeWindow = 1.0` تساوي `CONFIG.combat.chargeDuration = 1.0`، فإن `chargeElapsed >= chargeDuration - 1.0` تتحقق دائمًا؛ فكل رد على شحن يُعد طارئًا. `reserve` يؤثر فقط على القذائف التي `eta >= emergencyEta`.
- **تأخر رصد التهديد أثناء `globalCooldown`**: `update` يخرج قبل `_updateThreats` إذا لم يمضِ 0.5 ثانية على آخر أمر (التزامًا بترتيب البنود)، فشحنة أو قذيفة تظهر خلال تلك النافذة تُسجَّل متأخرة، فيتأخر الرد بمقدار `reaction + jitter` من وقت الرصد الجديد.
- **`chargeElapsed` تقديري**: يُحسب من أول رصد للشحن لا من بدايته الفعلية؛ مع تبريد عام أو رصد متأخر قد يبدو الشحن «غير طارئ» خطأً في القرار الدفاعي (يُطبَّق `reserve` عندها).
- **إهدار نافذة الضربة القريبة عند فشل رمية السيف**: `lastMeleeDecision` يُحدَّث قبل رمي النرد؛ فمع `swordChance = 0.7` (normal) تُهدر 30% من نوافذ الـ3 ثوانٍ دون سيف، وقد يبقى الأحمر بلا سيف ثوانيَ إضافية وهو يتلقى ضربات. كما أن نافذة القرار لا تُفتح إلا إذا كان الخصم حيًا والمسافة أقل من `meleeAlertDistance` وبلا حاجز.
- **لا جدار إذا وُجد أي حاجز بين المقاتلين**: حتى لو كان الحاجز ملكًا للأحمر أو على وشك الانتهاء أو بعيدًا عن مسار القذيفة، يمتنع الذكاء عن وضع جدار جديد (يعتمد على الدرع أو لا يفعل شيئًا إن كان الدرع في تبريد/الحبر لا يكفي).
- **لا فحص لإشغال موضع الجدار المستهدف**: يُفحص وجود حاجز بين المقاتلين فقط، لا وجود عنصر عالم آخر عند `wallX`؛ قد يرفض العالم الأمر بـ`blocked` في حالات نادرة (لم يظهر أي `place_result` فاشل في 40 بذرة لكل مستوى: 0/69، 0/115، 0/139).
- **التجهيز الافتتاحي محاولة واحدة**: إن صادف `openingAt` أمرًا دفاعيًا/تبريدًا عامًا يتأخر للرصد التالي؛ وإن حال الحبر/التبريد دون السيف عندها يُعلَّم `openingDone` ولا يُعاد في الجولة. النوع سيف فقط كما طُلب (لا درع افتتاحي).
- **الذكاء لا يتحرك تحايلًا ولا يتعامل مع القذائف بالهروب**: لا يراوغ ولا يمنع الضرر إلا بجدار/درع؛ ولا يضرب الحواجز عن قصد (فقط منطق `Fighter` العادي عند التصادم).
- **توست عناصر الخصم قد يتداخل بصريًا**: توست الجدار عند `groundY - 130` والتوست للتجهيز فوق رأس الأحمر؛ عند وقوف الأحمر قرب centre اللوحة قد يظهر التوست قريبًا منه. في اللقطة `smoke-6-ai.png` ظهر توست «درع» فوق الأحمر وشريط حبر الخصم أعلى اليمين (53)، ولم يظهر جدار في تلك الجولة.
- **سلوك مرصود في المتصفح**: في جولة `?ai=normal` ضد لاعب خامل (بذرة 2) فاز الأحمر 9.4 ثانية بضربة سيف/درع دون أن يضع جدارًا (استجاب لشحنات الأزرق بالدرع/الخطأ المحسوب)؛ في `ai demo` (`?blueai=hard&ai=normal`) تنتهي الجولة داخل المهلة بلا أخطاء console.
- **الفجوة بين الصعب والسهل معتدلة**: 72.5% فقط رغم أن hard يتفوق في `reaction` و`mistakeChance` و`reserve`؛ easy يفوز في 27% من الجولات.
- **`getState()` لا يعرض `enemyToast`** (فقط `ui.toast` ضمن العقد القديم)؛ الاختبارات تقرأ `game.ui.enemyToast` عبر harness، و`smoke` يعتمد على `items`/`equipment` في `getState()`. هذا إضافة مقصودة فقط (`mode`) ولم أزد حقولًا أخرى.

## 10. اقتراحات للمهمة التالية
- **توازن الصعوبة**: زيادة فجوة `hard` عن `easy` (تقليل `jitter`/`mistakeChance` أكثر، أو رفع `swordChance` إلى 1.0، أو تسريع `reaction`)، أو جعل `hard` يضع جدارًا حتى لو وُجد حاجز ضعيف/مملوك للخصم.
- **إصلاح منطق الطوارئ**: جعل `emergencyChargeWindow` أصغر من مدة الشحن (مثل 0.35) أو إضافة `enemy.chargeElapsed` إلى `view` ليقيس الذكاء الشحن من بدايته، عندها يصبح `reserve` ذا معنى ضد الشحن أيضًا.
- **تحسين قرار الضربة القريبة**: لا تُهدر نافذة الـ3 ثوانٍ عند فشل رمية السيف (أعد المحاولة كل إطار حتى تنقضي النافذة أو غيّر النافذة إلى «بعد أول تجهيز»)، وأعد التقييم فورًا عند تجهيز الخصم سيفًا.
- **تجنّب الجدران المهدورة**: فحص إشغال `wallX` عبر عرض الجدار، واعتبار الحواجز القريبة من الانتهاء/غير المملوكة للذكاء غير مانعة، ووضع جدار حتى لو وُجد حاجز بعيد عن مسار القذيفة.
- **واجهة اختيار الصعوبة**: قائمة صغيرة أو أزرار في الصفحة (easy/normal/hard + إيقاف الذكاء + وضع المشاهدة) بدل الاعتماد على الاستعلام فقط، مع عرض مستوى الخصم بجانب شريط حبره.
- **جعل `ui.enemyToast` جزءًا من `getState()`** (حقل اختياري) لتسهيل اختبارات المتصفح دون النفاذ إلى كائن `game` الداخلي.
- **قياس أداء/ملل**: تسجيل عدد الجدران والأدرع لكل جولة في تقرير قادم، ومراقبة هل يكرر الذكاء نفس الاستجابة (درع دائمًا) ضد أنماط لعب بشرية حقيقية.
