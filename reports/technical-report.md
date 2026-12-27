# التقرير التقني الشامل: معركة العصي (Stick Battle)

| البند | القيمة |
|---|---|
| آخر تحديث | 27 ديسمبر 2026 (بعد المهمة 15) |
| نوع المشروع | لعبة HTML5 Canvas ثنائية الأبعاد، منظور جانبي، لاعب واحد ضد ذكاء اصطناعي |
| التقنيات | HTML، CSS، JavaScript صرف (ES6+، سكربتات كلاسيكية، بلا modules) |
| المكتبات أو الأصول الخارجية | لا شيء: لا npm install، لا صور، لا خطوط شبكية، لا أصوات مسجلة |
| التشغيل | فتح `index.html` مباشرة من `file://` أو عبر خادم ملفات ثابت |
| الحالة | كل الاختبارات تنجح: **52439 ناجحًا / 0 فاشل** (`npm test`) |

هذا التقرير بديل شامل للتقرير التقني القديم الخاص بمرحلة «المربعات». يشرح اللعبة الحالية كما هي في الكود، ويكفي قارئًا جديدًا ليفهمها ويشغّلها ويعدّلها بأمان.

---

## 1. الملخص التنفيذي

«معركة العصي» لعبة قتال تلقائي: مقاتلان عصويان (أزرق وأحمر) يتقدم كل منهما نحو الآخر، يتبادلان اللكمات، ويشحنان قذائف حبر عن بُعد. المقاتلان يتحركان ويقاتلان وحدهما؛ دور الإنسان هو **الرسم** على اللوحة: يرسم رمزًا، يتعرف النظام عليه، ثم ينشئ عنصرًا في العالم أو يجهّز المقاتل.

- **خط عمودي** ← جدار حبر (`wall`) يقف في العالم ويحجب المقاتلين والقذائف.
- **خط مائل** ← سيف (`sword`) يُلبس للمقاتل: +6 ضرر و+16 مدى، متانة 4 ضربات، عمر 10 ث.
- **دائرة** ← درع (`shield`) يُلبس: يمتص 3 ضربات، عمر 10 ث.

كل رمز يكلّف حبرًا يتجدد تلقائيًا. اللاعب يرى شريط حبره وشريط حبر الخصم، وشرائح العناصر وتكلفتها وتبريدها. الخصم الأحمر ذكاء اصطناعي بثلاثة مستويات يرسم أيضًا (جدران/أدرع دفاعية، وسيف/درع للضربة القريبة).

بالإضافة إلى ذلك توجد مرحلة جانبية مستقلة تمامًا في `stage/` اسمها «وادي الحبر»: بطل بذكاء اصطناعي يقطع مرحلة طويلة، واللاعب يرسم خمس قدرات (جسر، جدار، درع، شفرة، صعقة) ويتحكم بجهة التقدم. تفاصيلها في `docs/STAGE.md` وتدقيقها في `docs/STAGE_AUDIT.md`، والقسم 14 هنا يلخصها.

والاتجاه الحالي للمشروع هو نسخة الرسم الحر في `stage-v2/`: لا رموز ثابتة ولا خمس قدرات مسمّاة، بل الرسمة نفسها تصبح العنصر — شكل مغلق حول البطل درع، وشكل مغلق بعيد صخرة تسقط، وخط سريع عبر عدو قطع، وخط منخفض الميل سطح صلب، وخط شبه عمودي جدار، وخربشة صعقة. الرسمة الأملسة أو المغلقة بإحكام تصير حبرًا ذهبيًا أقوی. القسم 14-أ يلخصها.

---

## 2. التشغيل السريع

1. **اللعبة الأساسية:** افتح `index.html` في المتصفح. تبدأ الجولة فورًا: أزرق (أنت) ضد أحمر (ذكاء اصطناعي `normal`).
2. **المرحلة الجانبية:** افتح `stage/index.html`، أو `stage/index.html?seed=7` لبذرة معروفة.
3. **خادم محلي اختياري:** `node tools/serve.js [port]` (الافتراضي 8080).
4. **اختبارات:** `node tests/run-all.js`، ومع المتصفح: `node tests/run-all.js --browser`.
5. **متصفح آلي فقط:** `npm run smoke` (يتطلب Google Chrome).

أوضاع اللعبة عبر الاستعلام:

| الرابط | المعنى |
|---|---|
| `index.html` | إنسان أزرق ضد AI أحمر `normal` (الافتراضي). |
| `index.html?ai=off` | الأحمر لا يفعل شيئًا (يُستخدم في كل اختبارات golden وsmoke القديمة). |
| `index.html?ai=easy` / `normal` / `hard` | مستوى الخصم. |
| `index.html?blueai=hard&ai=normal` | عرض آلي: الأزرق AI أيضًا، والرسم معطّل. |
| `?seed=N` (للمرحلة) | بذرة عشوائية اللعب في `stage/`. |

ملاحظة: `data/templates.js` يجب أن يُحمّل قبل `recognizer.js`؛ إن غاب يعمل `game.js` بـ`recognizer = null` والرسم لا ينشئ عناصر (يُختبر ذلك في smoke).

---

## 3. تحكم اللاعب

| الإجراء | النتيجة |
|---|---|
| رسم خط عمودي | جدار (تكلفة 25 حبرًا، متانة 2، عمر حسب `ITEM_DEFS`) |
| رسم خط مائل | سيف للمقاتل الأزرق (تكلفة 30، متانة 4، عمر 10 ث) |
| رسم دائرة | درع للمقاتل الأزرق (تكلفة 30، متانة 3، عمر 10 ث) |
| زر «إعادة اللعب» / Enter بعد الفوز | جولة جديدة مع تبادل أولوية الضربة |
| المرحلة الجانبية | أزرار «أمام/خلف/توقّف»، و`P` إيقاف، `R` إعادة، `M` صوت |

الإيماءة تُجمع من ضربة واحدة أو حتى 6 ضربات (`maxStrokesPerGesture`)، وتكتمل بعد `gestureTimeout = 0.35` ث من رفع المؤشر أو فورًا عند الضربة السادسة. الرسم يظهر أثناءه ثم يتلاشى (`fadeDuration = 0.5`).

---

## 4. بنية المشروع

```text
MagicPen/
├── index.html            صفحة اللعبة، الـ canvas، طبقة النتيجة، ترتيب السكربتات
├── config.js             CONFIG المجمّد: كل قيم اللعب والرسم والتوقيت
├── items.js              ITEM_DEFS: wall/sword/shield كبيانات
├── stickman.js           computeStickPose + drawStickFigure (رسم الشخصيات)
├── fighter.js            Fighter: حركة، لكمة، شحن، ضرر، تجهيزات
├── drawing.js            DrawingInput: التقاط المؤشر وبناء الإيماءات
├── ink.js                Ink + drawInkBar
├── itemart.js            رسم العناصر والقذائف والتجهيزات (بلا منطق)
├── world.js              WorldItem + ItemWorld: وضع/سقوط/عمر/ضرب/حواجز
├── projectile.js         Projectile + ProjectileSystem: تصادم كاسح
├── rng.js                Rng: mulberry32 حتمي
├── simulation.js         Simulation + FixedStepper: المنطق كاملًا بلا DOM
├── replay.js             Recorder + Replayer: تسجيل وإعادة بثبات
├── controllers.js        PlayerController/Null/Scripted/HumanDraw
├── ai.js                 AiController: الخصم الآلي الحتمي
├── renderer.js           Renderer بمراحل رسم ثابتة + دوال رسم عامة
├── game.js               Game: المنسّق والحلقة وwindow.__debug
├── data/
│   ├── templates.js      GESTURE_TEMPLATES (قوالب المتعرف)
│   └── synthetic-*.json  بيانات اصطناعية للتقييم
├── stage/                مرحلة «وادي الحبر» المستقلة (5 ملفات)
├── stage-v2/             نسخة الرسم الحر من «وادي الحبر» (7 ملفات)
├── tests/                وحدات + simulate + golden + harness + معارض HTML
├── tools/                browser/serve/smoke/check-docs وأدوات العينات
├── docs/                 INTERFACES, ARCHITECTURE, CONVENTIONS, STAGE, STAGE_AUDIT
└── reports/              تقارير المهام واللقطات
```

**قاعدة ذهبية:** كل ملف في الجذر مسؤول عن طبقة واحدة. `simulation.js` لا يعرف DOM ولا canvas. `game.js` لا يحتوي منطق قتال. `itemart.js` و`stickman.js` و`renderer.js` لا تغيّر الحالة. `stage/` مستقل ولا يعتمد على أي ملف جذري إلا `rng.js`.

### ترتيب تحميل السكربتات في `index.html`

`config.js` ← `items.js` ← `stickman.js` ← `fighter.js` ← `drawing.js` ← `ink.js` ← `itemart.js` ← `world.js` ← `projectile.js` ← `rng.js` ← `simulation.js` ← `replay.js` ← `data/templates.js` ← `recognizer.js` ← `controllers.js` ← `ai.js` ← `renderer.js` ← `game.js`.

الترتيب ليس تجميليًا: `fighter.js` يقرأ `CONFIG` عند إنشاء الكائن (بعد تعريفه)، و`simulation.js` يحتاج `Fighter`/`Ink`/`ItemWorld`/`ProjectileSystem`/`Rng`، و`game.js` يحتاج كل ما قبله. أي اختبار يقرأ هذا الترتيب من `index.html` عبر `scriptsFromIndexHtml()` حتى لا يتباعد.

---

## 5. المعمارية وتدفق البيانات

```text
المؤشر (ماوس/لمس/قلم)
   │ pointerdown/move/up
   ▼
DrawingInput ── gesture ──▶ HumanDrawController
                                  │ command {type:'place', item, x, y, meta}
AiController ─────────────────────┤
                                  ▼
                        Simulation.step(dt, commands)
                                  │ events[]
                                  ▼
                    Game.handleEvents (toast / نتيجة)
                                  │
                                  ▼
        Renderer.render({sim, ui, drawing, inkSide, showEnemyInk})
                                  │
                                  ▼
                            canvas 900×450
```

### دورة الإطار في `game.js`

1. `dt = min((timestamp − previousTime)/1000, CONFIG.maxDeltaTime = 0.05)`.
2. `drawing.update(dt)` — قد يكتمل الـgesture ويصل إلى المتحكم.
3. تقدّم عمر توست اللاعب وتوست الخصم وحذفهما عند `CONFIG.recognizer.toastDuration`.
4. لكل جهة: `controller.update(dt, sim.getView(side))` ثم `drainCommands()`.
5. تسجيل الخطوة إن كان `Recorder` مفعّلًا.
6. `sim.step(dt, commands)` (أو `FixedStepper.advance` عند `CONFIG.sim.fixedStep`).
7. `handleEvents`: `place_result` (توست/تشخيص) و`round_end` (طبقة الفائز).
8. `renderer.render(...)` بمراحل `Renderer.STAGES`.
9. `requestAnimationFrame` للإطار التالي.

### عزل المحاكاة

- `Simulation` يقرأ `CONFIG`, `ITEM_DEFS`, `Fighter`, `Ink`, `ItemWorld`, `ProjectileSystem`, `Rng` فقط.
- لا `document`/`window`/`canvas`/`ctx`/`DrawingInput`/`recognizer` داخله.
- يُختبر في vm لا يحتوي إلا `console` و`Math` (انظر `tests/sim.test.js`).
- كل ما يخص العرض في `renderer.js` و`itemart.js` و`stickman.js`.

### الحالة والأوامر والأحداث

`Simulation` يحمل: `fighters {blue, red}`، `world`، `projectiles`، `inks {blue, red}`، `rng`, `seed`، `phase` (`running|ended`), `winner`، `firstStriker`، `roundNumber`، `time`, `tick`, `lastEvents`.

الأمر الوحيد حاليًا:

```
{ type:'place', side:'blue'|'red', item:'wall'|'sword'|'shield', x, y, meta? }
```

الأحداث المهمة: `round_start`, `place_result`, `command_rejected`, `charge_start`, `shot_fired`, `projectile_hit`, `item_hit`, `fighter_hurt`, `fighter_died`, `equipment_equip`, `equipment_absorb`, `equipment_use`, `equipment_end`, `round_end`. الأشكال الكاملة في `docs/INTERFACES.md` و`docs/ARCHITECTURE.md`.

### ترتيب `Simulation.step`

الأوامر (أو رفض `round_over`) ← بناء `env.barriers` ← التقاط hp/state ← Blue ثم Red `update` ← إن لم تكن الجولة جارية توقف (الوقت لا يزيد) ← الحبران ← العالم ← الشحن/القذائف ← تصادم القذائف ← ضربات المقاتلين القريبة (بترتيب أولوية الضربة) ← ضرب الحواجز ← الأحداث ← التجهيزات ← فحص الموت و`round_end` ← `time += dt`, `tick += 1`.

---

## 6. الأنظمة الأساسية

### 6.1 الدمج الفيزيائي والقتال (`fighter.js`)

- الحركة: خطوة `min(speed*dt, distance − stopDistance)` فلا يتجاوز المقاتل خصمه.
- مدى اللكمة 60 بكسل بين المراكز، ضرر 8، تبريد 0.8 ث، مدة الحالة 0.22 ث.
- الشحن: يبدأ عند مسافة 220..560، يستمر 1.0 ث، ثم قذيفة بسرعة 480 وضرر 10. التبريد 4 ث من بداية الشحن.
- حالات المقاتل: `idle`, `walk`, `attack`, `hurt`, `charge`, `dead`.
- الفصل بين مرحلة الحركة ومرحلة القتال يجعل النتيجة مستقلة عن طول الإطار.

### 6.2 الجدران والعناصر (`world.js`)

- الجدار `kind:'barrier'` يُوضع على الأرض، يمنع العبور، ويُضرب بالقذائف أو اللكمات.
- المتانة عدد الضربات، لكل عنصر `maxActive` وعمر وتلاشٍ وتنبيه قبل الانتهاء.
- تبريد لكل مالك ونوع (`cooldownRemaining`). قذائف صاحب الجدار تعبر جداره (`ownProjectilesPassOwnBarriers`).
- السيف والدرع `kind:'equipment'` لا يصيران WorldItem: يُلبسان فورًا.

### 6.3 التجهيزات (`fighter.js` + `items.js`)

| العنصر | التأثير | المتانة | العمر |
|---|---|---|---|
| `sword` | `+6` ضرر، `+16` مدى لكمة | 4 | 10 ث |
| `shield` | يمتص الضربة بلا ضرر ولا مقاطعة | 3 | 10 ث |

التجهيز له خانة `weapon` أو `offhand`، ويظهر في يد المقاتل وأيقوناته ونقاط متانته فوق شريط الصحة. أحداث `equipment_*` تحمل السبب `expired|broken`.

### 6.4 الحبر (`ink.js`)

- الحد 100، يبدأ 60، يتجدد 8/ث، ولوميض عند النقص (`lowFlashDuration`).
- الحبر مستقل لكل جهة (`sim.inks.blue`, `sim.inks.red`).
- واجهة الحبر: `drawInkBar` مشتركة؛ شريط اللاعب في `ink.bar` (x=20)، والخصم في `ink.enemyBar` (x=680).

### 6.5 الرسم والتعرف

- `DrawingInput` (في `drawing.js`) يحوّل إحداثيات المؤشر إلى إحداثيات اللوحة، يرشّح النقاط القريبة (< 3 بكسل)، ويبني `gesture` فيه `strokes`, `bounds`, `pointCount`, `duration`.
- `recognizer.js` تطبيق **$P Point-Cloud**: إعادة عينة 32 نقطة، تطبيع، مسافة سحابية مع أوزان، اختيار أفضل قالب. القبول بشرطين: `distance <= maxDistance (0.1)` و`margin >= minMargin (0.2)`.
- النتيجة `{accepted, label, reason, best, second, distance, margin}`؛ أسباب الرفض: `invalid`, `no_templates`, `too_far`, `ambiguous`.
- على الشاشة: نص فوق الرسم (`wall 78%` أو `?`) وتشخيص اختياري.

### 6.6 الرسم العصوي (`stickman.js`)

`computeStickPose(fighter)` يحسب 13 مفصلًا في فضاء محلي (x موجب باتجاه facing، y موجب للأعلى، القدم على 0)، ثم `drawStickFigure` يحوّلها إلى إحداثيات canvas ويحفظها في `fighter.pose`. لكل حالة وضعية في `CONFIG.stick.pose` (idle/walk/attack/charge/hurt/dead)، مع خطوط بسماكة 4 ورأس نصف قطر 9. `CONFIG.stick.height = 83` بكسل.

---

## 7. الخصم الذكي (`ai.js`)

- يرث `PlayerController`، يقرأ `view` فقط (نسخة JSON آمنة)، ويصدر أوامر `place`.
- مولّده الخاص: `Rng(seed * 2654435761 + (blue?1:2))`؛ لا `Math.random` ولا وقت حقيقي.
- ثلاث شخصيات في `CONFIG.ai.levels`: `easy` (reaction 0.85، mistake 0.35، reserve 5)، `normal` (0.60، 0.15، 15)، `hard` (0.40، 0.05، 25).
- القرارات بالترتيب: تجهيز افتتاحي (عشوائي ضمن نافذة 0.3–1.2 ث) ← دفاع عند تهديد قذيفة (جدار/درع حسب الوزن والتبريد والحبر) ← ردّ على ضربة قريبة وشيكة (سيف/درع).
- الجدار يوضَع بارتفاع `wallYOffset = 50` وبفاصل `wallClearance = 20` أمام القذيفة.
- الخصم لا يرى إلا ما في `view`، ولا يستطيع الغش بحالة اللاعب الداخلية.

---

## 8. الحتمية وإعادة التشغيل

- `Rng` مولّد mulberry32 ببذرة وحالة قابلة للحفظ (`getState`/`setState`).
- `Recorder.record(dt, commands)` قبل كل خطوة؛ `toJSON` يحفظ `seed`, `firstStriker`, `roundNumber`, `configHash`, و`steps:[[dt, commands]]` بدون `meta`.
- `Replayer.replay` يرفض التسجيل إذا اختلف `configHash` (FNV-1a لـ`JSON.stringify(CONFIG)`)، ثم يعيد البصمة.
- `Simulation.digest()` = 16 hex (FNV-1a مزدوجة) على حالة مقربة: المقاتلان وhp/state، التجهيزات، العناصر، القذائف، الحبر، `phase`, `winner`, `tick`.
- `FixedStepper` يراكم الوقت بعدّاد صحيح (1e9) ويسمح بخطوة ثابتة؛ نفس `tick` يعطي نفس `digest` مهما كانت أطوال الإطارات.
- القاعدة العامة: لا `Math.random`/`Date`/`performance.now` في منطق اللعبة. يُختبر ذلك نصيًا في `tests/sim.test.js` و`tests/stage.test.js`.

---

## 9. الواجهة والعرض

- `renderer.js`: `Renderer.STAGES` عشرون مرحلة مرتبة: خلفية، شرائط صحة، عالم، مقاتلان، تجهيزات، كرات شحن، قذائف، رسم المستخدم، توست، تشخيص، حبر، حبر العدو، شرائح العناصر. كل مرحلة تستدعي `hooks.onStage(name)`.
- `index.html`: canvas بالبكسل 900×450 (CSS يتكيف بنسبة 2:1)، طبقة نتيجة `role="status" aria-live="polite"`، زر إعادة اللعب، `lang="ar" dir="rtl"`.
- `game.js`: `parseModeQuery(search)` يقرأ `?ai=` و`?blueai=` يدويًا (بلا `URLSearchParams`)، ينشئ المتحكمات (`human`/`ai`/`none`)، ويعرض `window.__debug`.
- `window.__debug.getState()` يعيد: `winner`, `firstStriker`, المقاتلين (x, y, hp, state, facing, cooldowns, equipment)، العناصر، القذائف، الحبر، آخر تعرف/وضع، التوستات، حالة الرسم، والوضع.
- بعد نهاية الجولة تتجمد المحاكاة، تظهر طبقة الفائز، وينتقل التركيز إلى زر الإعادة.

---

## 10. بيانات الضبط (`CONFIG` و`ITEM_DEFS`)

كل الأرقام ذات المعنى في `config.js` (مجمّد)، وتعريفات العناصر في `items.js`. أهم المجموعات:

| الكتلة | أبرز القيم |
|---|---|
| `canvas` / `groundY` / `maxDeltaTime` | 900×450، أرضية 380، سقف dt 0.05 ث |
| `sim` | `seed=1`، `fixedStep=null`، `maxFrameTime=0.25`، `maxStepsPerFrame=10` |
| `players` | `blue:'human'`، `red:'ai'` |
| `ai` | `difficulty:'normal'` وثلاثة مستويات كل واحد بـ10 معاملات |
| `fighter` | `maxHp=100`, `speed=130`, `attackRange=60`, `attackDamage=8`, `attackCooldown=0.8` |
| `combat` | قذيفة 480 px/s، نصف قطر 8، ضرر 10، شحن 1.0 ث، تبريد 4 ث |
| `stick` | سماكة 4، رأس 9، طول 83، وضعيات لكل حالة |
| `drawing` | 6 ضربات كحد أقصى، مهلة 0.35، تلاشٍ 0.5، حد أدنى للطول 8 |
| `recognizer` | 32 نقطة، `maxDistance=0.1`, `minMargin=0.2` |
| `equipment` | رسم السيف/الدرع وألوانهما وHUD |
| `ink` | 100/60، تجدد 8/ث، شريطان (لاعب وخصم) |
| `world` | جاذبية 1500، عمر وتلاشٍ، متانة، نقاط، شرائح |
| `debug` | إظهار الهيكل/الإيماءة (مفيد أثناء التطوير) |

`ITEM_DEFS`:

| النوع | kind | cost | cooldown | lifetime | maxActive | durability | الأبعاد/الآثار |
|---|---|---|---|---|---|---|---|
| `wall` | barrier | 25 | 0.8 | 6 | 2 | 2 | 20×120 |
| `sword` | equipment | 30 | 0.8 | 10 | 1 | 4 | `meleeDamageBonus:6`, `meleeRangeBonus:16` |
| `shield` | equipment | 30 | 0.8 | 10 | 1 | 3 | `absorbHits:true` |

---

## 11. الاختبارات والتحقق

| الملف | ما يغطيه |
|---|---|
| `tests/world.test.js` | العناصر، العمر، المتانة، الحواجز، التبريد، `tryPlace` |
| `tests/combat.test.js` | الشحن، القذائف، التصادم، الجدران، الأوضاع القديمة/الجديدة |
| `tests/drawing.test.js` | `DrawingInput`، الإيماءات، التلاشي، التشخيص |
| `tests/recognizer.test.js` | $P، التطبيع، القبول/الرفض، leave-one-out |
| `tests/equipment.test.js` | السيف/الدرع، المتانة، الأحداث، HUD |
| `tests/ai.test.js` | AiController، الحتمية، الدفاع، الحبر، المستويات |
| `tests/game-modes.test.js` | parseModeQuery، المتحكمات، توستات الخصم، مراحل Renderer |
| `tests/sim.test.js` | Simulation في vm بلا DOM، Rng، Replay، Stepper |
| `tests/stage.test.js` | مرحلة «وادي الحبر» (70 تأكيدًا) |
| `tests/simulate.js` | محاكاة كاملة لأربعة أطوال إطار (48244 تأكيدًا) |
| `tests/golden.js` | S1–S5: بصمات SHA-1 لكل إطار |
| `tests/stage-golden.js` | A1 autoplay، A2 خمس قدرات، A3 عشر بذور |
| `tools/check-docs.js` | كل اسم عام جذري موثق في `INTERFACES.md` |
| `tools/smoke.js` | 62 تأكيدًا في متصفح حقيقي: جولات، رسم، AI، المرحلة، المعارض، screens |

`tests/helpers/harness.js` يحمّل اللعبة في vm بمحاكيات canvas/document، ساعة إطارات يدوية `frame(ms)`، مؤشر `pointer`, `drawStroke`, و`state()`. `tests/helpers/stage-harness.js` يفعل ذلك لـ`stage/` بلا `AudioContext`. `tests/helpers/strokes.js` يوفّر نقاط خط/دائرة/خربشة ثابتة.

أوامر شائعة:

```
node tests/run-all.js                 # كل الاختبارات
node tests/run-all.js --browser       # + smoke
node tests/run-all.js --only world    # ملف واحد
node tests/golden.js --scenario S2 --verbose
node tests/stage-golden.js --update   # فقط لتغيير سلوك مقصود
node tools/smoke.js --check-screens
```

**قواعد golden:** لا تحدّث `golden.json` أو `stage-golden.json` إلا لتغيير سلوك مقصود مع شرح الفروقات. `screens.json` لا يُحدّث إلا لتغيير بصري مقصود. أي فشل غير متوقع = خلل يُصلح لا يُخفى.

---

## 12. أدوات التطوير

| الأداة | الفائدة |
|---|---|
| `tools/browser.js` | Chrome headless عبر CDP، خادم ثابت مدمج، ساعة يدوية `useManualClock`, `advance(ms, step)`, ماوس حقيقي `mouse.drag`, لقطات، `consoleErrors`, `canvasToPage`, `transforms` |
| `tools/serve.js` | خادم ملفات بسيط للتجربة اليدوية |
| `tools/smoke.js` | فحص متصفح كامل + لقطات في `reports/smoke/` |
| `tools/check-docs.js` | فحص توثيق الأسماء العامة |
| `tests/draw-lab.html` | جمع عينات ومقارنة تعرف |
| `tests/items-gallery.html`, `pose-gallery.html`, `equipment-gallery.html` | معارض بصرية للعناصر والوضعيات والتجهيزات |
| `tools/synthetic.js` / `evaluate.js` / `import-samples.js` / `generate-synthetic-samples.js` | توليد/تقييم/استيراد قوالب المتعرف |

---

## 13. دليل المساهمة والتعديل

1. **اقرأ أولًا:** `docs/ARCHITECTURE.md` للتدفق، `docs/INTERFACES.md` للتوقيعات، `docs/CONVENTIONS.md` للقواعد. هذه الوثائق مبنية من الكود، والكود هو المرجع عند أي اختلاف.
2. **قبل أي تعديل:** `node tests/run-all.js --browser` وسجّل النتيجة.
3. **لا تخلط الطبقات:** لا DOM في `simulation.js`، ولا منطق في `renderer.js`/`itemart.js`/`stickman.js`، ولا قتال في `game.js`.
4. **أي رقم ذي معنى في اللعب** يوضع في `CONFIG` أو `ITEM_DEFS`، لا داخل المنطق.
5. **أي اسم عام جديد** (class/function/const كبير) يجب أن يظهر بين backticks في `docs/INTERFACES.md` أو يُعفى في `docs/interfaces-ignore.txt`؛ ثم شغّل `node tools/check-docs.js`.
6. **بعد التعديل:** `node --check` للملفات المعدلة، ثم الاختبار ذو الصلة، ثم الكل.
7. **إذا تغيّر السلوك المقصود:** حدّث golden فقط بعد مراجعة الفروقات وشرحها في تقرير المهمة.
8. **الملفات المؤقتة** في مجلد النظام المؤقت لا داخل المشروع، وتُحذف قبل التسليم.
9. **تعليقات الكود بالإنجليزية وقصيرة.**
10. **لا تلمس `stage/`** في مهام اللعبة الأساسية، ولا العكس، إلا إذا نصّت المهمة.

### فخّان شائعان

- **إنشاء العناصر لا يحدث:** تحقق من `data/templates.js` محمّلًا قبل `recognizer.js`، ومن `CONFIG.recognizer.maxDistance` (0.1 صارم)، ومن أن الإيماءة أكبر من `minGestureSize = 20` بكسل.
- **ذهب golden دون تغيير مقصود:** ابحث عن تغيير في ترتيب `Simulation.step` أو `Renderer.STAGES` أو قيم `CONFIG` (بما فيها `configHash`).

---

## 14. المرحلة الجانبية `stage/` (ملخص)

- خمسة ملفات: `index.html`, `data.js`, `audio.js`, `art.js`, `stage.js`، تعمل من `file://` بلا اعتماد على ملفات اللعبة الأساسية إلا `rng.js`.
- بطل بدماغ كامل (`heroBrain`): يتقدم/يتراجع/يتوقف حسب أمر اللاعب، يقاتل ويقفز ويتفادى ويصعد المنصات تلقائيًا.
- خمس قدرات بالرسم: جسر (خط أفقي)، جدار (عمودي)، درع (دائرة)، شفرة (مائل)، صعقة (خربشة)، بتكلفة حبر وتجدد 10.5/ث.
- 5 مناطق، 18 عدوًا (زاحف/رامٍ/طائر/حارس)، فجوات، أشواك، صناديق، نقاط حفظ، بوابة، نهاية.
- حتمية كاملة: `S.seed` من `?seed=N`، `S.rng` للعب، `S.fxRng` للتجميل، `visualRng` للرسم، و`__stage.step/render/stroke/getState/digest/reset`.
- نتائج قياس: 20/20 بذرة تُنهي المرحلة بلا رسم، 66.7 ث، 0 ميتات، 18/18 قتيلًا، صحة 130/130. جميع القدرات تعمل (A2) وأزمنة المناطق: 7.22، 16.67، 45.38، 55.38 ث.
- التفاصيل الكاملة: `docs/STAGE.md`، والتدقيق بعشرة أقسام: `docs/STAGE_AUDIT.md`.

### 14-أ. نسخة الرسم الحر `stage-v2/`

- مجلد منفصل نسخ من `stage/` في المهمة 15؛ `stage/` لم تُمس. تعمل من `file://`، وبذرة معروفة عبر `?seed=7`.
- سبعة ملفات: `index.html`, `data.js`, `audio.js`, `ink-rig.js`, `art.js`, `brush.js`, `stage.js`، وترتيب السكربتات بهذا الترتيب، ولا اعتماد جذري إلا `../rng.js`.
- التصنيف في `classifyStroke` بالترتيب: المغلق ← القطع السريع ← السطح ← الجدار ← الخربشة. لذلك الخط المائل 45° صار منحدرًا لا شفرة، والقطع يحتاج مرورًا فعليًا على هدف. الأرقام في `DRAW` داخل `data.js`.
- الحبر من حجم الرسمة: الطول × `INK.lengthRate` للخط، والمساحة × `INK.areaRate` للمغلق، محصورًا بين 10 و40.
- الحبر الذهبي: خط أملس (≥ 0.9 وطوله ≥ 90px) أو مغلق محكم (فراغ ≤ الطول × 0.07)؛ عمره أطول وضرره ×1.5.
- أثناء الرسم: سرعة 0.25 وتعتيم 0.16، ثم 0.2 ثانية يجري فيها الحبر في الشكل قبل أن يصبح صلبًا.
- التحكم مثل `stage/`: أزرار أمام/خلف/توقّف أو `D` `A` `S`، و`P`/`Esc` و`R` و`M`.
- التحقق: `tests/stage-v2.test.js` (40 فحصًا) و`tests/stage-v2-golden.js` (637 بصمة)، وكلاهما ضمن `npm test`. فحص الدخان `tools/smoke.js` يغطي `stage/` فقط.

---

## 15. تاريخ التطوير (ملخص المهام)

| المهمة | النتيجة |
|---|---|
| 1 | لعبة مربعين تلقائية (نموذج أولي) |
| 2 | شخصيات عصوية مرسومة بالكود + `config.js` و`stickman.js` |
| 3 | التقاط الرسم (`DrawingInput`) + إصلاح المشي |
| 4 | متعرّف $P + قوالب اصطناعية + معارض |
| 5 | الحبر وعالم العناصر (جدار/سيف/درع) |
| 6 | القتال عن بُعد والقذائف والجدران الحاجزة |
| 7 | متانة العناصر + مهاجمة الجدران |
| 8 | بنية تحتية: harness، run-all، golden، browser/smoke، وثائق |
| 9 | فصل المحاكاة + أوامر وأحداث + Recorder/Replayer + Renderer |
| 10 | التجهيزات الحقيقية: السيف والدرع |
| 11 | الخصم الأحمر الذكي بثلاثة مستويات + حبره وتوستاته |
| 12 | إدخال `stage/` تحت شبكة الأمان: تدقيق، حتمية، اختبارات، golden، smoke، وثائق |
| 13 | أداة التوازن، الإبطاء أثناء الرسم مع رصيد تركيز، ومؤثرات الضربات |
| 14 | هيكل الفرشاة `ink-rig` في المرحلة، طبقة إحساس (`FEEL`)، وإعادة ضبط التوازن بأداة `stage-balance` |
| 15 | `stage-v2/`: رسم حر يحدد العنصر بنفسه، حبر ذهبي، صخور، أسطح بمسار الرسمة، واختبارات وgolden خاصة |

---

## 16. القيود والملاحظات

- اللعبة لا تُحفظ ولا تُنقل عبر localStorage؛ كل جولة تُعاد من البداية.
- لا توجد إعدادات داخل الواجهة ولا تحكم بالحركة؛ فقط الرسم وزر الإعادة. المستوى يُختار من الرابط.
- لا صوت في اللعبة الأساسية (المرحلة الجانبية وحدها بها صوت إجرائي).
- `Rng` في اللعبة الأساسية يُنشئه `Simulation` من `CONFIG.sim.seed` ويستخدمه الذكاء الاصطناعي؛ القتال نفسه بلا عشوائية.
- `CONFIG` مجمّد سطحيًا فقط: الكائنات المتداخلة يمكن تعديلها نظريًا، والاتفاقية عدم تعديلها.
- المرحلة الجانبية أقصر عمرًا في التحقق: لا تدعم المراحل المتعددة، ولا الحفظ، والذكاء التلقائي فيها قادر على إكمالها بلا رسم.
- أرقام `stage-golden` في التشغيل الكامل تتراوح بين ~21 و~203 ثانية حسب حرارة الجهاز (المشغّل يمنح 300 ث).
- `docs/INTERFACES.md` يغطي الجذر فقط؛ واجهات `stage/` في `docs/STAGE.md`.

---

## 17. خريطة قراءة للمبتدئ

1. `README.md` — ما اللعبة وكيف تعمل.
2. `config.js` — كل الأرقام.
3. `index.html` — ترتيب السكربتات.
4. `game.js` — الحلقة والربط.
5. `simulation.js` ثم `fighter.js` — المنطق.
6. `drawing.js` ثم `recognizer.js` ثم `world.js` — الرسم والعناصر.
7. `ai.js` — الخصم.
8. `renderer.js` و`stickman.js` و`itemart.js` — العرض.
9. `docs/ARCHITECTURE.md` و`docs/INTERFACES.md` — المرجع السريع.
10. `tests/sim.test.js` و`tests/golden.js` — كيف نتحقق.
11. `stage/` — مشروع فرعي مستقل: ابدأ من `docs/STAGE.md`.
12. `stage-v2/` — النسخة الحالية من الفكرة: `stage.js` ثم `data.js` (أرقام `DRAW` و`INK`) ثم `art.js`.
