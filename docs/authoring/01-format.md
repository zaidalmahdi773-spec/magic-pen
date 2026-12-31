# صيغة ملف المرحلة

المرجع الكامل: `docs/LEVEL_FORMAT.md`. هنا القالب والأخطاء الشائعة.

## قاعدة واحدة

```js
'use strict';
LEVELS.push(Object.freeze({ ... }));
```

الملف في `stage-v2/levels/levelN.js`، ويُحمَّل من `stage-v2/index.html` بعد المراحل السابقة. لا كود ولا دوال داخل الملف.

## القالب الأدنى

```js
'use strict';

LEVELS.push(Object.freeze({
  id: 7,
  title: 'اسم المرحلة',
  world: Object.freeze({ width: 2400, floorY: 462, gravity: 2300, maxFall: 980, killY: 680 }),
  ground: Object.freeze([{ x1: 0, x2: 2400 }]),
  platforms: Object.freeze([]),
  movers: Object.freeze([]),
  spikes: Object.freeze([]),
  crates: Object.freeze([]),
  checkpoints: Object.freeze([120, 1200]),
  start: Object.freeze({ x: 84, y: 462 }),
  pickupSpawns: Object.freeze([]),
  pages: Object.freeze([{ id: 'rock', gesture: 'rock', x: 320, y: 430 }]),
  enemySpawns: Object.freeze([{ type: 'crawler', x: 700, y: 462, min: 640, max: 820, tag: 'guards' }]),
  enemyGroups: Object.freeze({}),
  zones: Object.freeze([{ x1: 0, x2: 2400, name: 'الممر', hint: 'تلميح قصير' }]),
  zonePalettes: Object.freeze([{ wash: '#efe7fb', far: '#e5dcf5', near: '#cfc1e8', sun: '#f4d9e8', sunRing: '#e2b6cf' }]),
  gate: Object.freeze({ x: 2280, w: 26, top: 296 }),
  goalX: 2340,
  plates: Object.freeze([{ x: 1500, w: 90, door: 'door-7' }]),
  doors: Object.freeze([{ id: 'door-7', x: 1700, top: 296, drawable: true }]),
  elements: Object.freeze([{ id: 'lamp-7', type: 'lamp', x: 260, y: 462, on: true }]),
  ink: Object.freeze({ max: 100, regen: 14 }),
  next: null,
  texts: Object.freeze({ intro: '...', win: '...', dead: '...' }),
  events: Object.freeze([
    { id: 'hint-7', on: { type: 'enter', x1: 240, x2: 280 }, do: [{ type: 'message', text: '...' }] },
  ]),
}));
```

## الحقول الإلزامية

`id, title, world, ground, start, goalX, gate, zones, enemySpawns, checkpoints`.

القوائم التي يجب أن تكون مصفوفة إن وُجدت: المنصات، المتحركة، الأشواك، الصناديق، القطرات، الصفحات، الأسرار، والبيانات الاختيارية للماء والأبواب والبلاطات والحبال وتيارات الهواء (`winds`).

حقل `gateMode` الاختياري يقبل `clearAll` (الافتراضي) أو `event` لفتح البوابة بفعل `openGate` أو `alwaysOpen`. نقاط الحفظ تقبل رقمًا على الأرض أو `{ x, y }` على منصة. الماء يقبل `{ x1, x2, top?, depth? }`، والباب يقبل `drawable: true` لتفتحه رسمة `door`. وتيار الهواء `{ x, y, r, vx, vy }` يرفع الطائرة ويدفع القذائف وينشر النار. انظر قسم «الميكانيكا المميزة» في `docs/LEVEL_FORMAT.md`.

## الأحداث

- المشغّل: `enter {x1,x2}`، `kill {group}`، `key {key}`، `time {at}`، `element {id}`، `target {id}`.
- الشرط: `{ ink, atLeast }` أو `{ kills }`.
- الفعل: `message`، `openDoor`، `closeDoor`، `show`، `hide`، `spawn`، `grantPage`، `goto`، `element {id, on}`، `openGate`.
- الحدث ينطلق مرة واحدة إلا مع `repeat: true`.

## الأخطاء الشائعة

| الخطأ | الصواب |
|---|---|
| `id` صفحة مختلف عن الرسمة التي تعلّمها | المحرك يتعلم بالحقل `gesture`؛ اجعل `id` و`gesture` نفس القيمة لتجنب الالتباس |
| `openDoor` لباب غير موجود | أضف الباب أولًا في `doors` |
| `gesture` غير معروف | استخدم معرّفًا من `docs/authoring/04-drawings.md` |
| `next` لمرحلة غير محمّلة | اجعله `null` أو رقمًا محمّلًا |
| بلاطة قبل صفحة رسمتها | علّم الرسمة في مرحلة سابقة أو قبل البلاطة |
| باب بلا مفتاح | بلاطة أو رافعة أو هدف أو حدث |

## الفحص

`validateLevel(level, options)` في `stage-v2/level-format.js` يفحص الحقول والفهارس والأحداث. يعمل عند الإقلاع، ويعرض طبقة خطأ بدل تشغيل نصف مرحلة. أداة `tools/validate-level.js` تشغّل الفحص نفسه من سطر الأوامر.
