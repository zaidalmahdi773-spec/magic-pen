# عناصر العالم

مصفوفة `elements` اختيارية. كل عنصر كائن، و`x`/`y` موضع القدم (`y` افتراضيًا خط الأرض)، و`w` عرض الجسر والمنطقة المظلمة.

```js
elements: Object.freeze([
  { id: 'lamp-a', type: 'lamp', x: 1150, y: 462, on: true },
])
```

`id` فريد داخل المرحلة، و`do` قائمة أفعال الأحداث تُنفَّذ عند تغيّر العنصر.

| النوع | المعنى | حقول خاصة | مثال |
|---|---|---|---|
| `generator` | مولّد يشغّل عناصر أخرى | `do` | `{ id: 'gen-a', type: 'generator', x: 1350, y: 462, do: [{ type: 'message', text: 'دار المولّد' }, { type: 'element', id: 'lamp-a', on: true }] }` |
| `lamp` | مصباح يضيء منطقة نصف قطرها 190 | `on` | `{ id: 'lamp-a', type: 'lamp', x: 1150, y: 462, on: true }` |
| `flammable` | بقعة قابلة للحرق بالنار | — | `{ id: 'pitch-a', type: 'flammable', x: 2140, y: 462 }` |
| `hang` | نقطة حبل وثقل معلّق | `damage` | `{ id: 'hang-a', type: 'hang', x: 1980, y: 170, damage: 45 }` |
| `lever` | رافعة تُفعَّل باللمس | `do` | `{ id: 'lever-a', type: 'lever', x: 1250, y: 462, do: [{ type: 'openDoor', door: 'door-2' }] }` |
| `gear` | ترس يدور ويعطّل الحركة | — | `{ id: 'gear-a', type: 'gear', x: 2650, y: 462 }` |
| `bridge` | جسر صلب يظهر بعد `bridgeDelay` | `w` | `{ id: 'bridge-a', type: 'bridge', x: 3050, y: 430, w: 180 }` |
| `target` | هدف بعيد يفتح بابًا عند إصابته | `target` | `{ id: 'target-a', type: 'target', x: 2600, y: 300, target: 'door-2' }` |
| `mover` | يشغّل منصة متحركة برقمها | `index` | `{ id: 'mover-a', type: 'mover', x: 1065, y: 432, index: 1 }` |
| `dark` | منطقة مظلمة تحتاج ضوءًا | `w` | `{ id: 'dark-a', type: 'dark', x: 2500, y: 462, w: 300 }` |

## أحداث العناصر

- المشغّل `{ type: 'element', id: 'lever-a' }` ينطلق عند تغيّر العنصر.
- المشغّل `{ type: 'target', id: 'target-a' }` ينطلق عند إصابة الهدف.
- الفعل `{ type: 'element', id: 'lamp-a', on: true }` يشغّل أو يطفئ.

## الحبر

```js
ink: Object.freeze({ max: 120, regen: 12, start: 60 }),
inkGrants: Object.freeze([{ ink: 'magic', amount: 30 }]),
```

- `max` سعة كل حبر، `regen` التعبئة في الثانية، `start` قيمة البداية.
- لا تجعل `max` أقل من 60: الرسمة الواحدة تحتاج 20–40.
- امنح حبرًا قبل كل لغز يحتاج صخرة أو جسرًا.

## قواعد

- لا تضع أكثر من عنصرين تفاعليين في الشاشة نفسها.
- كل باب له مفتاح واحد واضح على الأقل.
- العنصر الذي يحتاج ضوءًا يجب أن يكون للمصباح طريقه.
- لا تستخدم `dark` قبل أن يتعلم اللاعب مصدر الضوء في المرحلة نفسها.
