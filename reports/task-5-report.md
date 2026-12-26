# تقرير المهمة 5: نظام الحبر وعالم العناصر (ظهور الجدار والسيف والدرع)

## 1. ملخص

- أصبح الرمز المتعرَّف عليه يُنشئ عنصرًا حقيقيًا في العالم: `wall` جدار قائم على الأرض، و`sword` و`shield` يسقطان ويستقران على الأرض، مع تكلفة حبر وتبريد ومدة بقاء لكل نوع عبر `ITEM_DEFS` و`ItemWorld.tryPlace`.
- أُضيف نظام الحبر `Ink` (60/100 يبدأ، يتجدد 8/ثانية) وشريط حبر ومربعات عناصر سفلية تخفت عند نقص الحبر وتعرض طبقة تبريد.
- أُضيف رسم العناصر المعزول في `itemart.js` (أشكال مبسطة + أيقونات)، ومعرض بصري `tests/items-gallery.html` لكل الحالات.
- دُمج كل ذلك في `game.js`: النص العائم يعرض الآن اسم العنصر العربي أو سبب الفشل (`جدار (تبريد)`، `حبر غير كافٍ`، `المكان مشغول`، `?`)، وسطر تشخيص ثالث للموضع، والعناصر والحبر يتجمدان بعد نهاية الجولة ويُمسحان عند بداية الجولة التالية.
- القتال لم يتغير إطلاقًا: الفائزون أزرق ← أحمر ← أزرق، صحة 4/0، ضربات 13/12، والمدد 12.07/12.47/12.12/12.10 ثانية. كل الاختبارات ناجحة (world 281، simulate 48037، drawing 110، recognizer 167).

## 2. الملفات

| الملف | الحالة | ما تغيّر |
|---|---|---|
| `items.js` | أُنشئ | تعريف `ITEM_DEFS` المجمّد بعمق للعناصر الثلاثة (`wall`، `sword`، `shield`) مع كل خصائصها. |
| `ink.js` | أُنشئ | فئة `Ink`: القيمة، التجديد، الصرف، وميض النقص، إعادة الضبط، ورسم شريط الحبر. |
| `itemart.js` | أُنشئ | دالتا الرسم العامتان فقط: `drawItemArt(ctx, item, scale, alpha)` و`drawItemIcon(ctx, type, x, y, size)`. |
| `world.js` | أُنشئ | فئة `WorldItem` (الموضع، السقوط، العمر، الوميض، التلاشي) وفئة `ItemWorld` (التبريدات، الحدود، `tryPlace`، الحذف، رسم العناصر والمربعات). |
| `config.js` | عُدّل | إضافة `CONFIG.ink` و`CONFIG.world` كاملين كما طُلب؛ لم تُعدّل أي قيمة سابقة. |
| `recognizer.js` | عُدّل | `addSample` تقصّ التسمية بـ `trim` قبل التحقق ومنع الفارغ بعد القص والتخزين باسم مقصوص. |
| `index.html` | عُدّل | ترتيب السكربتات الجديد الحادي عشر: إضافة `items.js` و`ink.js` و`itemart.js` و`world.js`. |
| `game.js` | عُدّل | إنشاء `ink` و`world` و`lastPlacement`، تحديث `handleGesture` (الاستبدال والأسباب والنصوص)، تحديث `update` (تجديد الحبر والعناصر بعد فحص الفائز)، تحديث `render` (عالم، تشخيص الموضع، حبر، مربعات)، إضافة `drawPlacementDebug`، وتحديث `startRound`/`endRound`. |
| `tests/world.test.js` | أُنشئ | اختبار حتمي بـ `vm` وctx وهمي، 20 مجموعة تأكيداً (281 تأكيداً) تغطي كل بنود المهمة. |
| `tests/items-gallery.html` | أُنشئ | معرض بصري لكل نوع بلونين وحالات ظهور/ثبات/وميض/تلاشي، مع أيقونات ومربعات بحالات عادية/حبر قليل/تبريد 50%. |
| `tests/simulate.js` | عُدّل | تحميل الملفات الجديدة بالترتيب الجديد، إضافة `world` و`ink` و`lastPlacement` إلى `readGame`، تحديث تأكيدات بداية الجولة والتوست، وإعادة كتابة `testRecognitionDuringRound` للتأكيدات الجديدة (جدار، سيف، تبريد، تجمد بعد النهاية، مسح عند إعادة البدء). |
| `reports/task-5-game.png` | أُنشئ | لقطة اللعبة أثناء وجود جدار وسيف ودرع مستقرين مع شريط الحبر والمربعات والنص العائم «درع». |
| `reports/task-5-gallery.png` | أُنشئ | لقطة صفحة معرض العناصر. |
| `reports/task-5-report.md` | أُنشئ | هذا التقرير. |

لم يُحذف أي ملف. لم تُعدّل `fighter.js` ولا `stickman.js` ولا `drawing.js` ولا `tests/items-gallery.html` بعد إنشائه. ملفات CDP المؤقتة في `.freebuff` حُذفت بعد الانتهاء.

## 3. الواجهات العامة

### 3.1 `ITEM_DEFS` (في `items.js`، عام ومجمّد)
`ITEM_DEFS` كائن مجمّد (`Object.freeze`) وكل تعريف داخله مجمّد. المفاتيح هي نفسها تسميات القوالب في المتعرّف:
```
wall:   { type:'wall',   displayName:'جدار', kind:'barrier', cost:30, cooldown:2.0, lifetime:8,  maxActive:2, width:16, height:100, hp:60 }
sword:  { type:'sword',  displayName:'سيف',  kind:'pickup',  cost:20, cooldown:1.5, lifetime:10, maxActive:1, width:44, height:10,  hp:1  }
shield: { type:'shield', displayName:'درع',  kind:'pickup',  cost:25, cooldown:2.5, lifetime:10, maxActive:1, width:32, height:32,  hp:1  }
```
`cost`: حبر. `cooldown` و`lifetime`: ثوان. `width` و`height`: بكسل. `maxActive`: أقصى عدد نشط من النوع لكل مالك. `hp`: نقاط الصمود (غير مستخدمة في هذه المهمة).

### 3.2 الفئة `Ink` (في `ink.js`)
- `constructor()` — يضبط `value = CONFIG.ink.startValue` (60)، `max = CONFIG.ink.max` (100)، `lowFlashTimer = 0`.
- خصائص قابلة للقراءة: `value: number` (الحبر الحالي)، `max: number` (السقف)، `lowFlashTimer: number` (ثوان متبقية لوميض النقص)، و`get fraction(): number` = `value / max` (مثبّتة ضمن 0..1، وتساوي 0 إن كان max غير موجب).
- `update(dt: number): void` — `value = min(max, value + regenPerSecond * dt)` ثم `lowFlashTimer = max(0, lowFlashTimer - dt)`.
- `canSpend(cost: number): boolean` — `value >= cost`.
- `spend(cost: number): boolean` — إن كانت `canSpend(cost)` خطأ يعيد `false` دون أي تغيير؛ وإلا ينقص `value` بمقدار `cost` ويعيد `true`.
- `flashLow(): void` — يضبط `lowFlashTimer = CONFIG.ink.lowFlashDuration` (0.4).
- `reset(): void` — `value = startValue` و`lowFlashTimer = 0`.
- `render(ctx): void` — يرسم شريط الحبر: خلفية/إطار بسماكة `border` حول مستطيل `(x,y,width,height)` بلون `lowColor` إن كان `lowFlashTimer > 0` وإلا `background`، ثم تعبئة `width * fraction` باللون `fill`، ثم نص `${Math.floor(value)}` بخط `textFont` ولون `textColor` داخل الشريط (محاذاة يمين، منتصف رأسي). `save/restore` ولا يغيّر `globalAlpha` عن 1.

### 3.3 `itemart.js`
- `drawItemArt(ctx, item, scale: number, alpha: number): void`
  ترسم العنصر عند `item.x` (مركز أفقي) و`item.y` (الحافة السفلية) بحجم `item.width × item.height`. `scale` (0..1) مقياس رأسي من الحافة السفلية، و`alpha` (0..1) الشفافية الكلية. اللون من `CONFIG.colors[item.owner]`:
  - `wall`: مستطيل ممتلئ بلون المالك بشفافية `0.85 * alpha` مع إطار فاتح 2px (#e2e8f0) و3 خطوط أفقية خفيفة.
  - `sword`: مستقيم أفقي، نصل بطول `width * 0.8` بلون `#e2e8f0` وسماكة 3، حارس عمودي عند طرفه بلون المالك، ومقبض قصير.
  - `shield`: دائرة قطرها `width` قائمة على الأرض (مركزها على ارتفاع `height/2`)، ممتلئة بلون المالك بشفافية 0.85 مع دائرة داخلية أصغر بإطار فاتح.
  - نوع غير معروف: مستطيل رمادي `#64748b` بحجم العنصر.
  تحيط بكل شيء `save/restore`؛ لا منطق ولا تغيير حالة خارجها.
- `drawItemIcon(ctx, type, x, y, size): void`
  أيقونة داخل مربع `size × size` زاويته العليا اليسرى `(x, y)` بلون `#e2e8f0`: خط عمودي سميك للجدار، خط مائل مع حارس للسيف، دائرة للدرع؛ النوع غير المعروف مربع رمادي صغير. `save/restore`.

### 3.4 الفئة `WorldItem` (في `world.js`)
- `constructor(id, def, owner, x, y, state)` (داخلي يستخدمه `ItemWorld`؛ يمكن إنشاؤه مباشرة عند الحاجة).
- الخصائص (كلها عامة):
  - `id: number` — معرّف تسلسلي يبدأ من 1 ويتصاعد داخل `ItemWorld`.
  - `type: string` — مفتاح العنصر (`wall`/`sword`/`shield`).
  - `owner: string` — مالك العنصر (`'blue'` أو `'red'`).
  - `kind: 'barrier' | 'pickup'`.
  - `x: number` — مركز أفقي بإحداثيات canvas (بكسل).
  - `y: number` — الحافة السفلية بإحداثيات canvas (بكسل، نفس مفهوم `fighter.y`).
  - `vy: number` — السرعة الرأسية (بكسل/ثانية)، موجبة نحو الأسفل.
  - `width: number`، `height: number` — الأبعاد (بكسل).
  - `hp: number`، `maxHp: number` — الصمود الحالي والأقصى (من `def.hp`؛ غير مستخدمين الآن).
  - `age: number` — الثواني منذ الإنشاء.
  - `lifetime: number` — مدة البقاء الكلية (ثوان).
  - `state: 'falling' | 'resting' | 'despawning' | 'dead'`.
  - `spawnProgress: number` — 0..1 تقدم حركة الظهور.
  - `despawnTimer: number` — الثواني منذ بدء التلاشي.
- `getBounds() -> { left, right, top, bottom, centerX, centerY }`
  بإحداثيات canvas بالبكسل: `left = x - width/2`، `right = x + width/2`، `bottom = y`، `top = y - height`، `centerX = x`، `centerY = y - height/2`. (هذه هي القيم التي ستبني عليها المهمة 6 التصادم.)
- `isActive(): boolean` — `state === 'falling' || state === 'resting'`.
- `remainingLife(): number` — `max(0, lifetime - age)` بالثواني.
- `despawn(): void` — إن كان العنصر نشطًا (`isActive()`) ينقل الحالة إلى `'despawning'` ويصفّر `despawnTimer`؛ وإلا لا يفعل شيئًا (آمن على `despawning` و`dead`).
- `update(dt: number): void` — يزيد `age += dt` و`spawnProgress = min(1, spawnProgress + dt / spawnDuration)`؛ إن كان `falling`: `vy += gravity * dt` ثم `y += vy * dt`، وإن بلغ `y >= CONFIG.groundY` يُثبَّت `y = groundY` و`vy = 0` والحالة `resting`؛ ثم إن كان نشطًا و`age >= lifetime` يستدعي `despawn()`؛ ثم إن كانت الحالة `despawning`: `despawnTimer += dt` وعند بلوغ `despawnTimer >= despawnFadeDuration` تصبح الحالة `dead`.
- `getAlpha(): number` — ضمن 0..1: `0` لحالة `dead`؛ `1 - despawnTimer / despawnFadeDuration` عند `despawning`؛ إن كان نشطًا و`remainingLife() < fadeWarnTime` فيومض `0.5 + 0.5 * |sin(age * 12)|`؛ وإلا `1`.
- `getScale(): number` — `1 - (1 - p)²` حيث `p = spawnProgress` (ضمن 0..1).

### 3.5 الفئة `ItemWorld` (في `world.js`)
- `constructor()` — `items = []`، `cooldowns = {}`، `nextId = 1`.
- خصائص عامة: `items: Array<WorldItem>` (بترتيب الإنشاء)، `cooldowns: { [owner: string]: { [type: string]: number } }` (ثوان متبقية)، `nextId: number`.
- `update(dt: number): void` — يستدعي `item.update(dt)` لكل عنصر، ثم ينقص كل التبريدات بمقدار `dt` بحد أدنى 0، ثم يحذف العناصر التي حالتها `'dead'` من `items` (في المكان).
- `render(ctx): void` — لكل عنصر بترتيب `items` يستدعي `drawItemArt(ctx, item, item.getScale(), item.getAlpha())` فقط (لا رسم عناصر آخر هنا).
- `renderChips(ctx, ink, owner): void` — ثلاثة مربعات بترتيب مفاتيح `ITEM_DEFS` (`wall`، `sword`، `shield`) عند `chips.x + i * (chips.width + chips.gap)` و`chips.y`، خلفية وإطار، أيقونة `drawItemIcon` بحجم 24 على يسار المربع (x+6)، اسم العنصر `displayName` بخط `font`، والتكلفة `${cost}` بخط `costFont`. إن كان `ink.canSpend(def.cost)` خطأ أو التبريد جارٍ يرسم المربع كله بشفافية `dimAlpha`. إن كان التبريد جارٍ يرسم فوق المربع طبقة بلون `cooldownColor` بارتفاع `chips.height * clamp(remaining / def.cooldown, 0, 1)` من الأعلى. `save/restore` حول كل مربع والطبقة.
- `getActive(type = null, owner = null): Array<WorldItem>` — العناصر التي `isActive()` مع تصفية اختيارية بالنوع والمالك.
- `cooldownRemaining(owner, type): number` — الثواني المتبقية (0 إن لم يوجد).
- `clear(): void` — يفرّغ `items` و`cooldowns`؛ لا يصفّر `nextId`.
- `tryPlace(request) -> result`
  - `request = { label, gesture, owner, ink, fighters }`؛ `fighters` مصفوفة مقاتلين (قد تكون فارغة)، و`gesture` كائن له `bounds` بأرقام منتهية (`centerX` و`centerY` على الأقل).
  - شكل `result` (دائمًا):
    ```
    {
      ok: boolean,
      reason: null | 'unknown_item' | 'cooldown' | 'no_ink' | 'blocked' | 'invalid',
      item: WorldItem | null,
      def: object | null
    }
    ```
    `def` يكون `null` عند `invalid` و`unknown_item`، ويكون تعريف العنصر عند `cooldown` و`no_ink` و`blocked` (للاستفادة من `displayName` في الرسائل). `item` يكون `null` في كل الفشل.
  - ترتيب الفحص الدقيق (يتوقف عند أول فشل بلا أي أثر جانبي — لا خصم حبر ولا تبريد ولا عنصر ولا استهلاك `nextId`):
    1. `invalid`: `request` غير صالح، أو `gesture.bounds` غير موجود/`centerX`/`centerY` غير منتهيين، أو `ink` بلا دالتي `canSpend` و`spend` (أو غير كائن)، أو `owner` غير نص/فارغ. لا يرمي استثناء أبدًا (يوجد `try/catch` احتياطي يعيد `invalid`).
    2. `unknown_item`: `label` غير نصي أو ليس مفتاحًا خاصًا في `ITEM_DEFS` (يُستخدم `Object.prototype.hasOwnProperty.call`، لذا `'toString'` و`'__proto__'` و`'constructor'` مرفوضة).
    3. `cooldown`: `cooldownRemaining(owner, type) > 0`.
    4. `no_ink`: `!ink.canSpend(def.cost)`.
    5. حساب الموضع: `x = clamp(bounds.centerX, spawnMarginX, canvas.width - spawnMarginX)`؛ `barrier`: `y = CONFIG.groundY`؛ `pickup`: `y = clamp(bounds.centerY, 40, CONFIG.groundY)`.
    6. `blocked` — للـ `barrier` فقط: لكل مقاتل حيّ (`state !== 'dead'`) في `fighters`، إن كان `|fighter.x - x| < def.width/2 + fighterHalfWidth + blockedPadding` (أي 8+14+10=32 للجدار) يفشل. الميت لا يحجب، والـ pickup لا يُفحص أصلًا.
    7. النجاح: إن كان عدد النشط من النوع نفسه للمالك نفسه `>= def.maxActive` يستدعي `despawn()` على الأقدم (الأصغر `id`)؛ ثم إن كان `items.length >= maxItemsTotal` يستدعي `despawn()` على أقدم عنصر نشط في العالم (الأصغر `id` بين النشطين)؛ ثم `ink.spend(def.cost)`؛ ثم `cooldowns[owner][def.type] = def.cooldown`؛ ثم ينشئ `WorldItem` بحالة `'resting'` للـ barrier و`'falling'` للـ pickup (`id = nextId++`، `age=0`، `spawnProgress=0`، `hp=maxHp=def.hp`) ويضيفه ويعيد `{ ok: true, reason: null, item, def }`.
  - الدالة حتمية (لا عشوائية ولا `Date`).

### 3.6 إضافات `game.js`
- `ink: Ink` — كائن الحبر العام، يُنشأ عند تحميل `game.js` ويُصفَّر في `startRound` ويُحدَّث في `update` بعد فحص الفائز.
- `world: ItemWorld` — عالم العناصر العام، يُفرَّغ في `startRound` ولا يُمس في `endRound`.
- `lastPlacement: result | null` — آخر نتيجة `world.tryPlace` (أو `null` عند رفض التعرّف)؛ يبدأ `null`، يُمسح في `startRound` و`endRound` وعند رفض التعرّف.
- `handleGesture(gesture): void` — عند عدم وجود `recognizer` لا يفعل شيئًا. وإلا:
  - `lastRecognition = recognizer.recognize(gesture)`.
  - عند الرفض: `lastPlacement = null`، والتوست `text = '?'`، `accepted = false`.
  - عند القبول: `lastPlacement = world.tryPlace({ label: lastRecognition.label, gesture, owner: CONFIG.drawing.owner, ink, fighters: [blue, red] })`.
    - `ok` → النص `def.displayName` و`accepted = true` (يُرسم بلون المالك).
    - `cooldown` → `${displayName} (تبريد)` (أو التسمية إن غاب التعريف)، `no_ink` → `'حبر غير كافٍ'` مع `ink.flashLow()`، `blocked` → `'المكان مشغول'`، `unknown_item` → `${label} (غير معرّف)`، وإلا `'?'` — كلها `accepted = false` (لون الرفض).
  - موضع التوست كما هو: `x = gesture.bounds.centerX`، `y = gesture.bounds.minY - CONFIG.recognizer.toastOffsetY`، `age = 0`، `accepted` حسب الحالة.
- `drawPlacementDebug(context): void` — إن كان `CONFIG.debug.showGestureInfo` و`lastPlacement` موجودًا يرسم سطرًا ثالثًا عند `y = CONFIG.drawing.debug.textPadding + 36` (46) بنفس خط/لون تشخيص الرسم: `place: ok wall id=3 ink=42.0` أو `place: FAILED(reason) wall ink=42.0` (التسمية من `lastRecognition.label`). `ink` هنا `ink.value.toFixed(1)`.
- `drawToast(context)` — لم يتغير شكله/استدعاؤه، لكن نصه الآن من `toast.text` الذي يحدده `handleGesture` أعلاه.
- `startRound(): void` — إضافةً إلى السابق: `world.clear()`، `ink.reset()`، `lastPlacement = null`.
- `endRound(side): void` — إضافةً إلى السابق: `lastPlacement = null`؛ لا يمسح `world` ولا `ink` (ويبقى `drawing.clear()` و`drawing.setEnabled(false)` ومسح `lastRecognition` و`toast`).
- `tests/items-gallery.html` يحمّل `config.js` و`items.js` و`ink.js` و`itemart.js` و`world.js` ويرسم معرضًا ثابتًا 900×450 (لا يحتاج خادمًا، يفتح من `file://`).

### 3.7 تعديل `addSample` في `recognizer.js`
- `addSample(label: string, strokes) -> boolean` — الآن: إن لم يكن `label` نصًا يعيد `false`؛ يقصّ `label.trim()`؛ إن كان الناتج فارغًا يعيد `false`؛ يجهّز النقاط ويعيد `false` إن فسدت؛ وإلا يخزن القالب بالتسمية المقصوصة ويعيد `true`. التسميات المخزنة سابقًا لا تُعاد قصّها (لم يكن هناك لزوم)، والاختبارات اليدوية أكدت `addSample('  cross  ', ...)` تعطي `labels=['cross']` و`addSample('   ', ...)` تعيد `false`.

## 4. إضافات CONFIG

`CONFIG` بقي مجمّدًا (`Object.freeze` في المستوى الأعلى كما كان). أُضيف مفتاحان جديدان فقط (لم تُعدّل أي قيمة قديمة):

### `CONFIG.ink`
| المفتاح | القيمة |
|---|---|
| `max` | `100` |
| `startValue` | `60` |
| `regenPerSecond` | `8` |
| `lowFlashDuration` | `0.4` |
| `bar.x` | `20` |
| `bar.y` | `52` |
| `bar.width` | `200` |
| `bar.height` | `12` |
| `bar.border` | `2` |
| `bar.background` | `'#0b1220'` |
| `bar.fill` | `'#38bdf8'` |
| `bar.lowColor` | `'#ef4444'` |
| `bar.textFont` | `'10px monospace'` |
| `bar.textColor` | `'#e2e8f0'` |

### `CONFIG.world`
| المفتاح | القيمة |
|---|---|
| `gravity` | `1500` (بكسل/ث²) |
| `spawnMarginX` | `40` |
| `spawnDuration` | `0.2` (ثوان) |
| `fadeWarnTime` | `1.0` (ثوان) |
| `despawnFadeDuration` | `0.3` (ثوان) |
| `fighterHalfWidth` | `14` |
| `blockedPadding` | `10` |
| `maxItemsTotal` | `12` |
| `chips.x` | `20` |
| `chips.y` | `398` |
| `chips.width` | `120` |
| `chips.height` | `36` |
| `chips.gap` | `10` |
| `chips.background` | `'#0b1220'` |
| `chips.border` | `'#334155'` |
| `chips.textColor` | `'#e2e8f0'` |
| `chips.font` | `'12px sans-serif'` |
| `chips.costFont` | `'11px monospace'` |
| `chips.dimAlpha` | `0.45` |
| `chips.cooldownColor` | `'rgba(15,23,42,0.75)'` |

## 5. ترتيب السكربتات وترتيب الاستدعاء

### ترتيب السكربتات في `index.html`
```html
<script src="config.js"></script>
<script src="items.js"></script>
<script src="stickman.js"></script>
<script src="fighter.js"></script>
<script src="drawing.js"></script>
<script src="ink.js"></script>
<script src="itemart.js"></script>
<script src="world.js"></script>
<script src="data/templates.js"></script>
<script src="recognizer.js"></script>
<script src="game.js"></script>
```

### ترتيب كل إطار في `game.js`
1. `update(dt)`:
   1. `drawing.update(dt)` (قد يستدعي `onGesture = handleGesture` فيكتمل التعرّف والموضع/التوست).
   2. تحديث عمر `toast` وحذفه عند بلوغ `toastDuration`.
   3. `blue.update(dt, red)` ثم `red.update(dt, blue)`.
   4. إن كان `winner !== null` → `return` (لذا لا يتحدث الحبر ولا العالم بعد نهاية الجولة).
   5. `ink.update(dt)` ثم `world.update(dt)`.
   6. `first.tryAttack(second)` ثم `second.tryAttack(first)` حسب `firstStriker`.
   7. فحص الموت: `endRound('blue')` أو `endRound('red')` عند الحاجة.
2. `render()`:
   1. `drawBackground()`
   2. `drawHealthBar(blue)`
   3. `drawHealthBar(red)`
   4. `world.render(ctx)` (خلف الشخصيتين)
   5. `drawFighter(blue)`
   6. `drawFighter(red)`
   7. `drawing.render(ctx)`
   8. `drawing.renderDebug(ctx)`
   9. `drawToast(ctx)`
   10. `drawRecognitionDebug(ctx)`
   11. `drawPlacementDebug(ctx)`
   12. `ink.render(ctx)`
   13. `world.renderChips(ctx, ink, CONFIG.drawing.owner)`
3. `requestAnimationFrame(gameLoop)`.

`startRound()` يستدعي بالترتيب: `drawing.clear()`، `drawing.setEnabled(true)`، `world.clear()`، `ink.reset()`، تصفير `lastRecognition`/`lastPlacement`/`toast`، إنشاء المقاتلين، تصفير `winner` والنص وإخفاء الطبقة. `endRound()` يعطل الرسم ويمسحه ويمسح `lastRecognition`/`lastPlacement`/`toast` ويعرض النتيجة، دون مسح العالم أو الحبر.

## 6. قرارات التصميم

1. **`PICKUP_SPAWN_MIN_Y = 40` ثابت في `world.js`** بدل إضافة مفتاح إلى `CONFIG.world`، لأن المهمة حددت قائمة مفاتيح `CONFIG.world` حرفيًا وذكرت القيمة 40 داخل خطوة حساب `y` فقط؛ التزمت بالقائمة دون إضافة مفاتيح غير مطلوبة.
2. **`tryPlace` يحتوي `try/catch` احتياطيًا** يعيد `{ok:false, reason:'invalid', item:null, def:null}` لضمان «لا ترمي استثناء أبدًا» حتى لو مُرّر كائن غريب الأطوار.
3. **`def` يُعاد مع حالات الفشل بعد البحث عنه** (`cooldown`، `no_ink`، `blocked`) و`null` مع `invalid` و`unknown_item`، لأن `game.js` يحتاج `displayName` لرسالة التبريد/العرض.
4. **`owner` يجب أن يكون نصًا غير فارغ** (وليس مجرد نص) في `tryPlace`؛ اعتُبرت السلسلة الفارغة مدخلًا غير صالح.
5. **`getAlpha()` للعنصر `dead` تساوي 0** (المطلوب لم يحددها صراحة)، وهي الحالة التي لا تُرسم عادة لأن العنصر يُحذف في نفس تحديث العالم.
6. **`spawnProgress` في `update` يحمي من `spawnDuration = 0`** بجعل التقدم 1 مباشرة، رغم أن القيمة الحالية 0.2.
7. **`despawnTimer` يتقدم في نفس إطار `update` الذي يكتشف فيه `age >= lifetime`** لأن نص الخطوات متسلسل؛ النتيجة أن التلاشي يبدأ بإطار واحد مطروح منه، والاختبارات راعت ذلك.
8. **`maxItemsTotal` يُفحص بـ `items.length` كما نصّت التعليمات** ثم يُختار أقدم عنصر *نشط* لإخراجه؛ إن لم يوجد نشط (كلها `despawning` مثلًا) يُضاف العنصر الجديد دون إخراج شيء، لأن الشرط المطلوب هو ألا يتجاوز عدد النشطين الحد.
9. **رسم المربعات:** `renderChips` يرسم المستطيلات والنصوص في `world.js` (كما نصّت التعليمات صراحة)، بينما كل رسم *عنصر* محصور في `itemart.js`؛ `world.render` لا يفعل سوى استدعاء `drawItemArt`، و`renderChips` يستدعي `drawItemIcon` للأيقونات.
10. **الطبقة فوق شريحة التبريد** تُرسم بشفافية 1 فوق المحتوى المخفّت (لونها نفسه `rgba(...)` شبه شفاف)، أما الشفافية `dimAlpha` فتُطبَّق على كامل محتوى الشريحة بما فيه الأيقونة والنص.
11. **`drawPlacementDebug`** يستخدم `lastRecognition.label` في سطر الفشل (لأن `result` لا يحمل الحقل `label`) ويعرض `def.type` عند النجاح؛ الصيغة كما وردت حرفيًا.
12. **`endRound` يمسح `lastPlacement`** إضافةً إلى `lastRecognition` و`toast` (المطلوب نصّ على متابعة المسح كما كان مع إضافة `lastPlacement` ضمنيًا في المهمة)؛ وبما أن `update` يخرج قبل `ink.update`/`world.update` عند وجود فائز، يتجمد المشهد تلقائيًا خلف بطاقة النتيجة.
13. **اختبار المحاكاة `simulate.js`:** أُبقيت محاكاة القتال الأساسية كما هي (نفس الخطوات والمدد). في `testRecognitionDuringRound` نُقلت الإيماءات إلى إطارات متأخرة (380–522) كي تبقى العناصر (عمر الجدار 8 ثوانٍ) موجودة فعلًا عند `endRound` (~12 ثانية)، ووُضع الجدار عند `x=300` لتفادي حجبه من المقاتلين قرب المركز. وحُسب الحبر في الاختبار بنموذج دقيق يراعي سقف `max` (لأن الحبر يبلغ 100 قبل الإيماءات المتأخرة)، مع تحقق أن الفارق عن النموذج < 0.5؛ وبهذا لا يتعارض مع مخطط `startValue + regen*elapsed - cost` الذي يفترض عدم بلوغ السقف.
14. **نصوص التوست** أصبحت أسماء عربية (`جدار`، `سيف`، `درع`) بدل `label NN%` حسب المطلوب؛ النسبة المئوية بقيت في سطر التشخيص فقط.
15. **`tests/items-gallery.html`**: استُخدم `ctx.translate` حول `renderChips` لرسم صفوف المربعات في مواضع مختلفة من المعرض مع بقاء `renderChips` يعتمد إحداثيات `CONFIG.world.chips` كما هو مطلوب؛ المعرض صفحة تحقق بصري فقط وليست جزءًا من اللعبة.
16. **اختبار `tests/world.test.js`** يضيف فحوصات إضافية مفيدة خارج الحد الأدنى (مثل رفض `hasOwnProperty`/`constructor` و`owner` الفارغ وفحص ألوان `Ink.render`) دون تعديل أي ملف اختبار قائم.

## 7. انحرافات عن التعليمات

**لا يوجد** انحراف جوهري عن المطلوب. ملاحظتان شفافيتان:
- حُسبت تأكيدات الحبر في `simulate.js` بنموذج يراعي سقف `max` لأن الإيماءات المتأخرة (اللازمة لبقاء العناصر حتى نهاية الجولة) تجعل الحبر يصل إلى 100 قبل أول خصم؛ سلوك اللعبة نفسه مطابق للمواصفة (سقف 100 وتجديد 8/ثانية وخصم التكلفة).
- لقطة `reports/task-5-game.png` أُخذت عند نحو 4.65 ثانية من الجولة لتُظهر العناصر الثلاثة قبل انتهاء عمر الجدار (8 ثوانٍ) وقبل نهاية الجولة (~12 ثانية)؛ ولم يُنتظر في المتصفح حتى اختفاء الوميض/التلاشي الفعلي لأن ذلك يخرج عن مدة الجولة. هذا السلوك (الوميض ثم التلاشي والحذف) مغطى كاملًا في `tests/world.test.js` (المجموعتان 11 و15) وفي حالات معرض العناصر.

## 8. الاختبارات

### الاختبارات الآلية (آخر تشغيل بعد اكتمال جميع الملفات)
- `node tests/world.test.js` → **281 ناجح / 0 فاشل**، رمز خروج 0. يغطي المجموعات 1–20 المطلوبة:
  1. Ink (القيمة، التجديد، السقف، الصرف، canSpend، reset، flashLow، fraction، render).
  2. تجميد `ITEM_DEFS` والتحقق من الخصائص والأنواع.
  3. نجاح جدار (x=300، y=groundY، resting، الحبر -30، cooldown 2.0، getActive).
  4. التبريد (رفض فوري بلا آثار، ثم نجاح بعد 2.01 ثانية).
  5. no_ink.
  6. ترتيب الفحص (cooldown قبل no_ink/blocked، unknown_item قبل الكل، blocked بعد no_ink).
  7. blocked (قريب/بعيد، ميت لا يحجب، pickup غير مفحوص).
  8. unknown_item (`cross`, `toString`, `__proto__`, `hasOwnProperty`, `constructor`, `''`).
  9. تثبيت x (5→40، 895→860).
  10. سقوط السيف (الزمن مقابل `sqrt(2h/g)` بفارق ≤0.1، عدم تجاوز groundY، vy=0، الاستقرار، centerY=1000 يثبَّت ويستقر).
  11. مدة البقاء (7.9 حيّ، 8.01 despawning، +0.31 يُحذف، وميض 0.5..1، تلاشي خطي).
  12. maxActive (الجدار الثالث يخرج الأقدم؛ السيف الثاني يستبدل الأول).
  13. maxItemsTotal (12 نشطًا ثم الاستبدال الأقدم دون تجاوز الحد).
  14. استقلال المالكين blue/red (تبريد وحدود منفصلة).
  15. despawn اليدوي والتلاشي ثم الحذف، وعدم تأثير الاستدعاء على غير النشط.
  16. getBounds (292/308/280/380 وcenter 300/330).
  17. clear (تفريغ items/cooldowns مع استمرار ترقيم ids).
  18. 11 حالة مدخلات فاسدة → invalid بلا استثناء وبلا أثر جانبي.
  19. الرسم في كل الحالات (فارغ، كل الأنواع، spawning، وميض، despawning، حبر قليل، تبريد) وكل قيم globalAlpha ضمن 0..1، مع فحص بديل النوع المجهول.
  20. الحتمية (تسلسل ثابت مرتان يعطي JSON متطابقًا).
- `node tests/simulate.js` → **48037 ناجح / 0 فاشل**، رمز خروج 0.
  - نتائج المحاكاة الأساسية كما هي: `16.67ms: blue -> red -> blue; durations 12.07s, 12.07s, 12.07s`؛ `33.33ms: blue -> red -> blue; durations 12.47s...`؛ `6.94ms: blue -> red -> blue; durations 12.12s...`؛ `50ms: blue -> red -> blue; durations 12.10s...`؛ ومعايير المشي `maxFootSeparation=52.879px, maxFootLift=12.738px, maxJointMove=3.409px, minLegDifference=8.054px, crossingTolerancePhases=0`.
  - تأكيدات القتال (4/0، الضربات 12/13، المدة 11.5–13، الفائزون بالتبادل) بقيت كلها ناجحة.
  - `testRecognitionDuringRound` (قوالب اصطناعية): 3 إيماءات في جولة واحدة: جدار (ok، عنصر wall، عنصر واحد في العالم، التوست «جدار»، الحبر = 70.13 بعد السقف والخصم)، ثم سيف (ok، عنصر sword، عنصران wall+sword، التوست «سيف»)، ثم جدار ثالث قبل انتهاء التبريد (`reason='cooldown'`، التوست «جدار (تبريد)»، لا عنصر جديد ولا خصم حبر)؛ سطرا التشخيص `place: ok wall id=1 ink=...` و`place: FAILED(cooldown) wall ink=...` ظهرا؛ مدد التوست ~1.18 ثانية؛ عند نهاية الجولة `lastRecognition/lastPlacement/toast = null` والعناصر (wall+sword) ما زالت موجودة، ثم 20 إطارًا إضافيًا لم تغيّر العناصر ولا الحبر (تجمّد)؛ وبعد `startRound` أصبح `world.items` فارغًا و`ink.value = 60`. تم أيضًا فحص بداية الجولة (عناصر فارغة، حبر 60، lastPlacement null) في `checkInitialState`.
  - مسار `meta.source === 'user'` محمي: تُتجاوز التأكيدات المعتمدة على `wall`/`sword` المحددين ويُفحص شكل `lastPlacement` والتوست العام فقط.
  - تحقق إضافي يدوي لتعديل `addSample`: `addSample('  cross  ', ...)` أعاد `true` والتسمية المخزنة `"cross"`، و`addSample('   ', ...)` و`addSample('', ...)` و`addSample(null, ...)` أعادت `false` دون زيادة العدد.
- `node tests/drawing.test.js` → **110 ناجح / 0 فاشل**، رمز خروج 0 (لم يتغير الملف).
- `node tests/recognizer.test.js` → **167 ناجح / 0 فاشل**، رمز خروج 0؛ الدقة 120/120 = 100%، رفض الخربشات 193/200 = 96.5%، الزمن ~10.2 مللي ثانية/استدعاء (متغير حسب الجهاز).
- `node --check` نُفذ على كل ملفات JS المعدلة/الجديدة بعد كل مرحلة ونجح.

### التحقق في المتصفح (Chrome headless + CDP بأحداث ماوس حقيقية)
- **`index.html`** (جولة واحدة، لقطة 1000×600):
  - خط عمودي في الوسط عند x≈300 → التعرّف wall (score 78%، d=0.022، margin 0.855)، التوست **«جدار»**، العنصر `id=1 wall` عند `x=300, y=380, state=resting`، الحبر 38.0 (بعد خصم 30)، `cooldown('blue','wall') = 1.97`.
  - جدار ثانٍ فورًا → accepted wall لكن `lastPlacement.ok=false, reason='cooldown'`، لا عنصر جديد، التوست **«جدار (تبريد)»**، الحبر ارتفع إلى 43.06 بالتجديد فقط (لم يُخصم شيء).
  - خط مائل في الأعلى (530,160)→(670,20) → `sword` (score 79%)، العنصر `id=2 sword` يبدأ `falling` عند y≈91 ثم استقر عند `y=380`؛ التوست **«سيف»**، الحبر 31.6 بعد خصم 20؛ تبريد السيف 1.47 (لا تبريد مشترك).
  - دائرة عند (700,175) → `shield` (score 50%)، العنصر `id=3 shield` بدأ `falling` عند y≈177.5 ثم استقر عند `y=380`؛ التوست **«درع»**، الحبر 15.13 بعد خصم 25؛ تبريد الدرع 2.45.
  - قبل اللقطة بقليل: العناصر الثلاثة `resting` عند y=380، الحبر 20.06، الحبر يتجدد؛ سجلات `fillText` تُظهر رسم `جدار/سيف/درع` وتكاليفها `30/20/25` وقيمة الحبر (`20`)؛ المربعات: الجدار مخفّت (20<30) والدرع مخفّت مع طبقة تبريد (remaining=1.83) والسيف عادي (20≥20). **اللقطة `reports/task-5-game.png`** تُظهر الجدار والسيف والدرع وشريط الحبر والمربعات والنص العائم «درع».
  - جدار فوق المقاتل الأزرق (centerX≈421 عند `blue.x=420.61`، بعد انتظار الحبر≥31 وانتهاء التبريد): التعرّف wall مقبول لكن `lastPlacement.ok=false, reason='blocked'`، التوست **«المكان مشغول»**، العناصر بقيت 3، الحبر قبل 31.13 وبعد 36.33 (زيادة تجديد ~5.2 فقط، ولم يُخصم 30). سطر التشخيص `place: FAILED(blocked) wall ink=36.1`.
  - فحص التجديد أثناء الخمول: 36.327 → 39.127 خلال 350ms (فرق 2.8 = 8/ثانية).
  - **Console: لا أخطاء ولا تحذيرات** في اللعبة.
- **`tests/items-gallery.html`**: فُتحت عبر HTTP المحلي، canvas 900×450، **Console: لا أخطاء**. **اللقطة `reports/task-5-gallery.png`** تُظهر الأنواع الثلاثة بلوني أزرق وأحمر لكلٍّ حالات: ظهور 0.3، ثابت 1.0، وميض، تلاشي 50%، إضافة إلى أيقونات `drawItemIcon` الثلاث وصفوف المربعات بحالات عادية وحبر غير كافٍ وتبريد 50%.
- **اللعبة بدون `data/templates.js`**: حُجب الملف عمدًا (404)؛ `recognizer === null`، وبعد رسم gesture: `gestureCount=1` لكن `lastRecognition=null` و`lastPlacement=null` و`toast=null` و`world.items` فارغ، والحبر 75.2 (اللعبة تعمل والقيم تتحدث)؛ **لا أخطاء JS**، والسجل الوحيد خطأ المورد المتوقع `404` لملف السكربت المحجوب.

### ملاحظة اختبار المعرض
لم يُنشأ اختبار آلي منفصل لـ `tests/items-gallery.html` (المطلوب اختباران جديدان فقط: world و simulate)؛ فُحصت الصفحة بصريًا ومختبريًا عبر اللقطة وConsole.

## 9. مشاكل معروفة وأشياء تحتاج انتباه

- **تراكب سطر تشخيص الموضع مع شريط الحبر:** حسب القيم المطلوبة حرفيًا، سطر `drawPlacementDebug` يُرسم عند `y = textPadding + 36 = 46` بخط 12px و`textBaseline='top'`، وشريط الحبر يبدأ خلفيته عند `y = 52 - 2 = 50`، و`ink.render` يُستدعى **بعد** `drawPlacementDebug` ضمن ترتيب `render` المطلوب. لذلك يغطي شريط الحبر الجزء السفلي من سطر `place: ...` في اللقطة (يبقى النص موجودًا ومُرسلًا إلى `fillText` لكنه بصريًا مقصوص). لم أغيّر الإحداثيات ولا الترتيب التزامًا بالمواصفة؛ يُقترح في مهمة لاحقة تحريك شريط الحبر أو السطر الثالث قليلًا.
- **`maxItemsTotal` وإجمالي `items`:** الحد الأقصى 12 مطبق على *النشطين*؛ يمكن أن يتجاوز طول `items` الرقم 12 مؤقتًا لوجود عناصر `despawning` (تبقى حتى 0.3 ثانية). هذا متوافق مع «الوصول للحد لا يتجاوزه عدد العناصر النشطة»، لكن أي كود لاحق يعتمد على `items.length` للحد يجب أن ينتبه.
- **بدء التلاشي بإطار مطروح:** عند بلوغ `age >= lifetime` داخل `update` يُستدعى `despawn()` ثم يزيد `despawnTimer` بنفس `dt` في نفس الاستدعاء، لذا تبدأ أول قيمة لـ `getAlpha` أثناء `despawning` أقل من 1 بقليل. التأثير بصري طفيف (إطار واحد) والاختبارات تحسبه.
- **الالتقاط عند الأرض يبدأ بحالة `falling`:** العنصر الملتقَط الذي يُثبَّت `y` عنده على `groundY` (centerY≥380) يُنشأ بحالة `falling` ثم يتحول إلى `resting` في أول `update` (بعد إطار واحد)؛ لا سقوط فعلي. متوافق مع «يستقر فورًا (أو في أول تحديث)».
- **سقوط العناصر قد يرتد-لا-يرتد:** لا ارتداد ولا احتكاك؛ عند تجاوز `groundY` يُثبَّت مباشرة على `groundY` وتُصفَّر `vy`. مع خطوات زمنية كبيرة جدًا (أكبر من `maxDeltaTime` المحدود بـ 0.05 في اللعبة) قد يكون القفز كبيرًا لكن التثبيت يمنع التجاوز دائمًا.
- **الوميض يعتمد على `sin(age * 12)`**؛ قد تكون القيمة 0.5 عند لحظات معينة (قاع الوميض) وهذا طبيعي ضمن المجال 0.5..1.
- **`Ink` لا يُصفَّر عند نهاية الجولة:** يبقى ظاهرًا خلف البطاقة ويتجمد (بما فيه `lowFlashTimer` إن كان نشطًا)، ثم يُصفَّر عند `startRound`. هذا هو السلوك المطلوب لكن يستحق التذكير.
- **الحبر يصل إلى السقف بسرعة (5 ثوانٍ من 60 إلى 100)**، لذا أي اختبار يريد التحقق من صيغة خطية بسيطة يجب أن يكون قبل السقف أو يحسب السقف.
- **`tryPlace` يثق بـ `ink.spend`:** بعد نجاح `canSpend` يستدعي `spend` دون فحص قيمته المرتجعة؛ أي تنفيذ مخصص لـ `ink` يعيد `false` من `spend` رغم `canSpend=true` سيُنتج عنصرًا دون خصم. `Ink` الفعلي متسق دائمًا.
- **المعرض يستخدم `ctx.translate`** لتحريك صفوف المربعات لأن `renderChips` مثبت على `CONFIG.world.chips.y`؛ لا مشكلة في اللعبة، مجرد تفصيل لصفحة الاختبار.
- **رسم السيف** يعتمد على `scale` الرأسي للنصل/الحارس/المقبض حول `item.y`؛ عند `spawnProgress` صغير جدًا يظهر السيف كخط رفيع جدًا وهذا هو المقصود من حركة الظهور الرأسية.
- **لا تفاعل مقصود** بين العناصر والمقاتلين في هذه المهمة: الجدار لا يصد ولا يحجب، ولا أحد يلتقط السيف/الدرع (حتى لو مرّ المقاتل فوقهما). هذا ليس خللًا بل مطلوب صريح للمهمة 6.

## 10. اقتراحات للمهمة التالية

- **استخدم `item.getBounds()` مباشرة** في التصادم (المهمة 6): الجدار `left/right/top/bottom` جاهز، و`centerY` منتصف الارتفاع. تذكّر أن `x` مركز أفقي و`y` حافة سفلية وليست مركزًا.
- **حدود المقاتل:** نصف العرض المستخدم للحجب هو `CONFIG.world.fighterHalfWidth = 14`، وارتفاع الشخصية `CONFIG.stick.height = 83`؛ الجدار بارتفاع 100 وبعرض 16.
- **`hp` و`maxHp` جاهزان** لكل عنصر (الجدار 60، الملتقَطات 1) و`despawn()` جاهزة للاستهلاك/التدمير؛ عند تدمير الجدار مثلًا استدعِ `despawn()` ثم اترك `ItemWorld.update` يحذفه بعد `despawnFadeDuration` (أو أضف مسارًا فوريًا إن أردت انفجارًا).
- **التقاط العناصر:** `getActive('sword')`/`getActive('shield')` تعمل مع تصفية النوع والمالك، و`kind === 'pickup'` يميزها عن `barrier`.
- **الانتباه لتوقيت التجمد:** بعد `endRound` لا يتقدم العالم ولا الحبر؛ أي منطق تصادم جديد يجب أن يبقى داخل `update` بعد فحص `winner !== null` (أو حسب المطلوب في المهمة 6).
- **الانتباه لتراكب سطر التشخيص الثالث وشريط الحبر** عند إضافة عناصر HUD أخرى في أسفل/أعلى اللوحة؛ قد تحتاج ترتيب `render` أو مواقع `CONFIG` في مهمة قادمة.
- **العناصر الحالية تختفي بعد 8–10 ثوانٍ**، وهي قصيرة مقارنة ببعض أفكار المهمة 6 (مثل انتظار هجوم)؛ راجع `lifetime` في `ITEM_DEFS` إن لزم.
- **لا تنسَ أن الأحمر لا يرسم بعد:** `tryPlace` يدعم `owner='red'` ومختبر `world.test.js` يغطيه، لكن اللعبة تستدعي الرسم بالأزرق فقط (`CONFIG.drawing.owner`).
