# صيغة ملف المرحلة (`stage-v2/levels/`)

المهمة 11. ملف المرحلة ملف بيانات واحد ينتهي بـ `LEVELS.push(Object.freeze({...}))`، ولا يلمس كود المحرك. المراجع: `levels/level1.js` و`levels/level2.js`، والمدقق في `level-format.js`، والأحداث في `events.js`.

يعمل كل شيء من `file://` بلا بناء ولا مكتبات. ترتيب التحميل: `levels/*.js` ← `events.js` ← `level-format.js` ← `data.js`.

## 1. الحقول

| الحقل | إلزامي | الشكل | المعنى |
|---|---|---|---|
| `id` | نعم | عدد صحيح موجب | معرّف المرحلة. `?level=2` يفتحها. |
| `title` | نعم | نص | اسم المرحلة. |
| `world` | نعم | `{ width, floorY, gravity, maxFall?, killY? }` | عرض العالم، خط الأرض (462 افتراضًا)، الجذب. |
| `ground` | نعم | `[{ x1, x2 }]` | قطع الأرض. الفراغ بين قطعتين حفرة حبر. |
| `platforms` | لا | `[{ x, y, w }]` | منصات باتجاه واحد؛ `y` سطح الوقوف. |
| `movers` | لا | `[{ x, y, w, amp, speed, phase }]` | منصات متحركة أفقيًا؛ `x` المركز. |
| `spikes` | لا | `[{ x1, x2 }]` | أشواك على الأرض. |
| `crates` | لا | `[{ x, drop }]` | صناديق؛ `drop` هو `heart` أو `ink`. |
| `checkpoints` | نعم | `[x \| { x, y? }, ...]` | نقاط حفظ؛ الرقم على الأرض، والكائن يقبل ارتفاعًا `y` على منصة. |
| `start` | نعم | `{ x, y }` | موضع البطل. |
| `pickupSpawns` | لا | `[{ x, y, type }]` | قطرات ثابتة؛ `type` هو `ink` أو `black` أو `heart`. |
| `pages` | لا | `[{ id, gesture, x, y }]` | صفحات الدفتر؛ `gesture` من `DRAWINGS`. |
| `secrets` | لا | `[{ id, name, x1, x2 }]` | مناطق سرية تُذكر مرة في الجولة. |
| `enemySpawns` | نعم | `[{ type, x, y, min?, max?, tag? }]` | أعداء؛ `tag` يجمعهم لحدث قتل. |
| `enemyGroups` | لا | `{ name: [spawn...] }` | قوائم استدعاء لفعل `spawn`. |
| `zones` | نعم | `[{ x1, x2, name, hint? }]` | مناطق؛ `hint` توست عند الدخول. |
| `zonePalettes` | لا | `[{ wash, far, near, sun, sunRing }]` | ألوان كل منطقة. |
| `gate` | نعم | `{ x, w, top? }` | البوابة. |
| `gateMode` | لا | `'clearAll'` \| `'event'` \| `'alwaysOpen'` | متى تُفتح البوابة: بعد كل الأعداء (الافتراضي)، بفعل `openGate`، أو فورًا. |
| `goalX` | نعم | عدد | خط الفوز. |
| `water` | لا | `[{ x1, x2, top?, depth? }]` | ماء: يضرر، يوصّل الصعقة، يطفئ النار، ويسمح بالغوص. `top` افتراضيًا `floorY` و`depth` افتراضيًا 70. |
| `winds` | لا | `[{ id?, x, y, r, vx, vy }]` | تيارات هواء دائمة: ترفع الطائرة وتدفع القذائف وتنشر النار. |
| `plates` | لا | `[{ x, w, door }]` | بلاطات تفتح بابًا. |
| `doors` | لا | `[{ id, x, top, drawable? }]` | أبواب؛ `id` يُستخدم في الأفعال. `drawable: true` يجعل الرسمة `door` تفتحه. |
| `ropes` | لا | `[{ x, ropeTop, y, r, damage }]` | أثقال معلقة. |
| `next` | لا | `id` أو `null` | المرحلة التالية عند الفوز. |
| `texts` | لا | `{ intro?, win?, dead? }` | نصوص تُعرض في الطبقات. |
| `events` | لا | `[{ id, on, if?, do, repeat? }]` | الأحداث، انظر القسم 2. |

## 2. الأحداث: `{ on, if, do }`

### المشغّلات (`on`)

| النوع | الشكل | يتحقق عندما |
|---|---|---|
| `enter` | `{ type: 'enter', x1, x2 }` | يدخل البطل نطاق العرض. |
| `kill` | `{ type: 'kill', group }` | يموت كل عدو يحمل الوسم `tag: group`. |
| `key` | `{ type: 'key', key: 'KeyE' }` | يُضغط رمز المفتاح وهو يلعب. |
| `time` | `{ type: 'time', at }` | يبلغ زمن المرحلة `at` ثانية. |

الحدث ينطلق مرة واحدة، إلا إذا كان `repeat: true`.

### الشرط (`if`) — اختياري

- `{ ink: 'self', atLeast: 40 }` — كمية حبر ذلك الحبر.
- `{ kills: 5 }` — عدد القتلات.

### الأفعال (`do`)

| النوع | الشكل | الأثر |
|---|---|---|
| `message` | `{ type: 'message', text }` | توست. |
| `openDoor` | `{ type: 'openDoor', door }` | يفتح الباب بالمعرّف. |
| `closeDoor` | `{ type: 'closeDoor', door }` | يغلق الباب. |
| `show` / `hide` | `{ type: 'show', target }` | يظهر أو يخفي عنصرًا له `id` (باب، بلاطة، ثقل). |
| `spawn` | `{ type: 'spawn', group }` | يستدعي أعداء `enemyGroups[group]`. |
| `grantPage` | `{ type: 'grantPage', gesture }` | يعلّم رسمة بلا صفحة. |
| `goto` | `{ type: 'goto', level }` | ينتقل إلى مرحلة أخرى. |
| `openGate` | `{ type: 'openGate' }` | يفتح بوابة الخروج (مع `gateMode: 'event'`). |

مثال:

```js
events: Object.freeze([
  { id: 'first-pit', on: { type: 'enter', x1: 880, x2: 1010 },
    do: [{ type: 'message', text: 'حفرة حبر: ارسم سطحًا أفقيًا' }] },
  { id: 'guards-down', on: { type: 'kill', group: 'guards' },
    do: [{ type: 'message', text: 'سقط الحراس' }] },
  { id: 'ambush', on: { type: 'enter', x1: 1500, x2: 1600 }, if: { kills: 3 },
    do: [{ type: 'spawn', group: 'ambush' }, { type: 'openDoor', door: 'door-2' }] },
])
```

## 3. المدقق

`validateLevel(level, options)` في `level-format.js` يعيد مصفوفة رسائل عربية واضحة، وفارغة إن كان الملف سليمًا. `options` = `{ enemyTypes, gestures, inks, levelIds }` (تُفحص عند تمريرها).

يفحص: الحقول الإلزامية، `id` صحيح، `world` موجب، `ground` بقطع صحيحة، `start`/`goalX`/`gate` داخل العرض، المناطق، نقاط الحفظ، أنواع الأعداء، الصفحات (رسمة معروفة ومعرّفات غير مكررة)، الأسرار، مجموعات الأعداء، الأحداث (مشغّل ونوع فعل معروفان، ورموز `door`/`group`/`gesture`/`level` موجودة)، و`next`.

`validateLevelRegistry(LEVELS)` يرفض المعرّفات المكررة و`next` الذي يشير إلى مرحلة غير موجودة.

عند الإقلاع يفحص `stage-main.js` السجل والمرحلة المختارة. إذا وُجد خطأ:

- تُطبع الرسائل في `console.error` تحت عنوان «ملف المرحلة N غير صالح».
- تظهر طبقة الخطأ بنص واضح بدل تشغيل نصف مرحلة، وتصير `S.status = 'invalid'`.
- تُقرأ الرسائل في الاختبار عبر `LEVEL_ERRORS`.

## 4. السجل والانتقال

`LEVELS` هو السجل؛ ترتيبه ترتيب التحميل. الانتقال يتبع حقل `next` في المرحلة (`levelAfter(id, LEVELS)`)، وليس الترتيب: زر الفوز يعرض «المرحلة التالية» فقط إن وُجد `next`. المرحلة 1 → 2، والمرحلة 2 → `null`.

## 5. الاختبارات

`tests/level-format.test.js`: قبول ملفي المرحلتين، رفض أحد عشر ملفًا خاطئًا برسالة صحيحة، رفض سجل مكرر أو `next` مفقود، مطابقة المشغّلات والشرط، إطلاق الأحداث مرة واحدة وأثر كل فعل، السجل والانتقال، وإيقاف المرحلة عند ملف خاطئ.

## الأعداء من ملفات بيانات (المهمة 14)

`type` في `enemySpawns` أو `enemyGroups` يقبل معرّفًا من `ENEMY_TYPES` (زاحف، رامي، طائر، حارس، حامل الدرع) أو من `ENEMY_KINDS` في `stage-v2/enemies-data.js` (مثل `sapper` و`wraith` و`glowmoth` و`ironback` و`caller` و`warden`). المدقق `validateLevel` يقبل المعرّفين.

كل عدو ملف بيانات:

```js
{ id, name, anim, hp, speed: { patrol, chase, fly }, behaviors: [...], attack, plant, summon, boss?, phases?, weak? }
```

- `anim`: نوع الرسم الحالي (`crawler` أو `thrower` أو `flyer` أو `brute`).
- `behaviors`: قائمة سلوكيات مركبة (انظر `README.md`).
- `boss: true` مع `phases: [{ at, do }]`: `at` نسبة صحة متبقية، و`do` أفعال (`message`، `eraseDrawings`، `inkLock:<ink>:<seconds>`، `summon`).
- `weak: { above, elsewhere }`: معاملا الضرر لنقطة الضعف.

## عناصر العالم (المهمة 15)

مصفوفة `elements` اختيارية:

```js
elements: [
  { id: 'lamp-a', type: 'lamp', x: 1150, y: 462, on: true },
  { id: 'gen-a', type: 'generator', x: 1350, y: 462, do: [{ type: 'message', text: '...' }] },
  { id: 'bridge-a', type: 'bridge', x: 3050, y: 430, w: 180 },
]
```

الأنواع: `generator` و`flammable` و`hang` و`lever` و`lamp` و`gear` و`bridge` و`target` و`mover` و`dark`.

- `x` و`y` موضع القدم، و`w` عرض الجسر والمنطقة المظلمة.
- `do`: أفعال المهمة 11 تُنفَّذ عند تغيّر العنصر (رسالة، فتح باب، عنصر آخر…).
- `target`: للهدف البعيد معرّف باب يُفتح عند إصابته، و`index`: رقم المنصة المتحركة في `movers`.
- `hang` تنشئ حبلًا في `S.ropes`، وقطع الحبل يُسقط الثقل ويشغّل أفعال العنصر.

اقتصاد الحبر في ملف المرحلة:

```js
ink: { max: 120, regen: 12, start: 60 },
inkGrants: [{ ink: 'magic', amount: 30 }],
```

`max` سعة كل حبر، و`regen` معدل التعبئة، و`start` قيمة البداية، و`inkGrants` منح عند بدء المرحلة.

أحداث جديدة: المشغّل `{ type: 'element', id }` أو `{ type: 'target', id }`، والفعل `{ type: 'element', id, on }`.

## الميكانيكا المميزة (المهمة 22)

كل الأرقام في `stage-v2/data.js` (`SIG`, `DICT`, `WINDS`, `REACTIONS`)، والتنفيذ في `stage-v2/stage-signature.js`. لا شرط خاص بغرفة: التفاعلات تأتي من جدول `REACTIONS`.

- **تسلل** (`stealth`): يبطئ البطل (‏`DICT.stealthSpeed`)، يمنع الهجوم التلقائي والدورة، ويجعل رؤية الأعداء مخروطًا في اتجاه نظرهم (`SIG.visionRange` و`SIG.visionHalf`) مع إنذار مؤقت (`SIG.alertTime`).
- **ظل** (`shadow`): إخفاء تام قصير (`DICT.shadowTime`) حتى داخل المخروط.
- **طائرة** (`glider`): تبطئ السقوط (`DICT.gliderFall`)، وترفعها الرياح والتيارات، وتبقى حية `DICT.gliderLife`.
- **رياح** (`wind`): منطقة مؤقتة ترفع الطائرة وتدفع القذائف وتنشر النار عبر قاعدة `{ spell: 'wind', tag: 'burning' }`.
- **غوص**: الماء يدخل تلقائيًا عند النزول تحت سطحه. `top` و`depth` في `water` يحددان الحوض. عداد النفس `SIG.breathMax` ينقص تحت الماء ويعود في الهواء، والدرع الذاتي (`shield`) يوقف النقص ويحمي من الصعق. السيف المشحون بالبرق يضاعف ضرره على عدو في الماء (‏`SIG.swordWaterMul`).
- **اتجاه** (`direction`): أعلى = قفز أو سباحة لأعلى، أسفل = نزول من سطح أحادي أو غوص، يمين/يسار = أمر حركة.
- **باب أبيض** (`door`): يفتح فقط بابًا عليه `drawable: true`. **جدار أبيض** (`wall`): يصد القذائف والموجات.
- **الماء والنار**: `{ tag: 'burning', on: 'wet' }` يطفئ النار والflammable المشتعل داخل الحوض.
- **المحرر**: قسم «تيارات هواء» يضيف `{ x, y, r: 160, vx: 0, vy: -420 }`، والأبواب الجديدة تأتي `drawable: false`.
