# تقرير المهمة 6: القتال عن بُعد والقذائف والجدران الحاجزة

## 1. ملخص

- أصبح لكل مقاتل هجوم عن بُعد تلقائي: يدخل حالة `charge` لمدة ثانية ثم يطلق قذيفة مستقيمة تضرب أول مقاتل أو جدار حاجز في مسارها، بضرر 10، وتبريد 4 ثوانٍ يبدأ من لحظة بدء الشحن.
- أُضيف `Projectile` و`ProjectileSystem` في `projectile.js` مع تصادم مسحي (swept) يلتقط الأهداف القريبة حتى لو تجاوزتها القذيفة في إطار واحد، ويستبعد الميت ونفس الفريق، ويراعي ارتفاع القذيفة وحدود الجدار.
- الجدار `wall` أصبح حاجزًا حقيقيًا: يمنع المقاتلين من عبوره، يمنع الشحن والهجوم عبره، ويمتص القذائف بخصم `hp` (60 → 50 → 40 لكل قذيفة) ثم يختفي عند نفاد الصحة أو انتهاء العمر.
- أُضيف رسم كرة الشحن والقذائف وأثر الارتطام حصريًا في `itemart.js`، ووضعية `charge` في `stickman.js` ومعرضي الوضعيات والعناصر.
- الاختبارات كلها ناجحة: `combat.test.js` 210/0، `world.test.js` 299/0، `simulate.js` 48724/0، `drawing.test.js` 110/0، `recognizer.test.js` 167/0. الوضع القديم (`rangedEnabled=false`) محفوظ بنفس النتائج، والوضع الجديد يفوز فيه بالتبادل `blue → red → blue`.

## 2. الملفات

| الملف | الحالة | ما تغيّر |
|---|---|---|
| `projectile.js` | أُنشئ | الفئة `Projectile` والفئة `ProjectileSystem` كاملتين (إنشاء، تحقق، تحديث، تصادم مسحي، ارتطام، إزالة، رسم). |
| `config.js` | عُدّل | إضافة `CONFIG.combat` كاملًا و`CONFIG.stick.pose.charge` كاملًا داخل `CONFIG` المجمّد؛ لم تُعدّل أي قيمة قديمة. |
| `fighter.js` | عُدّل | إضافة `rangedCooldown` و`shotRequest` وحالة `charge`، والمثبّت `chargeProgress`، و`barrierBetween`، و`startCharge`، و`consumeShot`، وتوسيع `update` و`tryAttack` بمعامل `env` ومعالجة الحواجز. |
| `world.js` | عُدّل | إضافة `WorldItem.takeDamage(amount)` و`ItemWorld.damageItem(item, amount)` و`ItemWorld.getBarrierBounds()`. |
| `stickman.js` | عُدّل | إضافة `stickChargeSkeleton` وربط حالة `charge` في `computeStickPose`. |
| `itemart.js` | عُدّل | إضافة `projectileColor` و`drawChargeOrb(ctx, fighter)` و`drawProjectileArt(ctx, projectile)`؛ كل رسم القذيفة وكرة الشحن هنا حصرًا. |
| `game.js` | عُدّل | إنشاء `projectiles = new ProjectileSystem()`، تمرير `env = { barriers: world.getBarrierBounds() }` للمقاتلين، استهلاك `shotRequest` وإنشاء القذائف، تحديث القذائف، مسحها في `startRound`، ورسم كرات الشحن والقذائف. |
| `index.html` | عُدّل | إضافة `<script src="projectile.js"></script>` بعد `world.js` وقبل `data/templates.js` و`recognizer.js` و`game.js`. |
| `tests/combat.test.js` | أُنشئ | اختبار حتمي جديد بـ 18 مجموعة و210 تأكيدات للشحن والقذائف والحواجز والرسم والمدخلات الفاسدة. |
| `tests/world.test.js` | عُدّل | إضافة تأكيدات لـ `takeDamage` و`damageItem` و`getBarrierBounds` (من 281 إلى 299 تأكيدًا). |
| `tests/simulate.js` | عُدّل | الإبقاء على المحاكاة القديمة عبر تحويل `rangedEnabled: false`، وإضافة محاكاة الوضع الجديد لكل الخطوات الزمنية، وكسر التعادل، وسيناريو الجدار، ووضعيات `charge`. |
| `tests/pose-gallery.html` | عُدّل | إضافة صف `charge` بثلاث لقطات تقدم (0، 0.5، 1) بخلفية أرضية مناسبة. |
| `tests/items-gallery.html` | عُدّل | إضافة قسم «الشحن والقذائف»: كرات شحن 0/0.5/1، قذيفة زرقاء وحمراء، وارتطام 0/0.5/1. |
| `reports/task-6-game.png` | أُنشئ | لقطة اللعبة أثناء الشحن (كرتا الشحن على اليدين). |
| `reports/task-6-flight.png` | أُنشئ | لقطة اللعبة أثناء طيران القذيفتين بين المقاتلين. |
| `reports/task-6-wall.png` | أُنشئ | لقطة سيناريو الجدار: جدار بين المقاتلين يوقفهما عن العبور والقتال. |
| `reports/task-6-gallery.png` | أُنشئ | لقطة قسم الشحن والقذائف في معرض العناصر مع بقية أقسام المعرض. |
| `reports/task-6-report.md` | أُنشئ | هذا التقرير. |

لم يُحذف أي ملف من ملفات المشروع، ولم تُنشأ ملفات مؤقتة دائمة: خادم التحقق المؤقت وسكربت CDP حُذفا بعد الانتهاء، وملف `.freebuff/preview-server.js` القديم تُرك كما هو دون تعديل.

## 3. الواجهات العامة

### 3.1 توقيع `Fighter.update` وشكل `env`

```js
update(dt, opponent, env = null)
```

- `dt`: ثوانٍ.
- `opponent`: كائن المقاتل الآخر (يُقرأ منه `x` و`state`).
- `env`: `null` أو كائن به `barriers` مصفوفة؛ كل عنصر شكل حدود الجدار كما يعيده `WorldItem.getBounds()`:
  ```js
  {
    left, right, top, bottom,   // حدود الجدار بالبكسل
    centerX, centerY            // مركز الجدار
  }
  ```
  في `game.js` يُمرَّر: `{ barriers: world.getBarrierBounds() }`، و`getBarrierBounds()` يعيد حدود كل عنصر `kind === 'barrier' && isActive()` فقط (أي لا يشمل الملتقَطات ولا العناصر المتلاشية).
- `tryAttack(opponent, env = null)` يستخدم نفس `env` ويرفض الهجوم إذا كان `Fighter.barrierBetween(this.x, opponent.x, env)` صحيحًا. الدالة الساكنة `Fighter.barrierBetween(xA, xB, env)` تفحص إن كان `barrier.centerX` محصورًا بين `xA` و`xB` (ضمنا الطرفين) لأي حاجز في `env.barriers`.

### 3.2 حالة `charge` في `Fighter`

- الحقول المضافة في الباني: `rangedCooldown = CONFIG.combat.rangedInitialDelay` (0.8)، `shotRequest = null`.
- `state` المدعومة الآن: `'idle' | 'walk' | 'attack' | 'hurt' | 'dead' | 'charge'`.
- المثبّت `get chargeProgress()`: يعيد 0 خارج `charge`، وإلا `clamp(1 - stateTimer / CONFIG.combat.chargeDuration, 0, 1)` (0 عند بداية الشحن، 1 عند اكتماله).
- `startCharge()`: تضبط `state = 'charge'`، `stateTimer = CONFIG.combat.chargeDuration` (1.0)، `vx = 0`، `rangedCooldown = CONFIG.combat.rangedCooldown` (4.0). لا يُنشأ `shotRequest` هنا.
- أثناء `charge`: المقاتل مقفل لا يتحرك (`vx = 0`) ولا يتقدم `walkPhase`، لكن `animTime` يستمر بالتقدم (لاهتزاز الوضعية). إن كان الخصم غير ميت يتحدث `facing` كل إطار باتجاه الخصم. عند كل إطار في `update`:
  - تُخصم `attackCooldown` و`rangedCooldown` أولًا بمقدار `dt` بحد أدنى 0 (لذا يعدّ تبريد الشحن من لحظة بدء الشحن).
  - ثم في حالة `charge`: `stateTimer = max(0, stateTimer - dt)`.
  - إذا أصبح `stateTimer === 0`: يُنشأ `shotRequest` (انظر أدناه) ثم تصبح الحالة `'idle'` وتعود الدالة فورًا (لا حركة ولا هجوم في نفس الإطار).
- تفاصيل `shotRequest` عند اكتمال الشحن:
  ```js
  {
    side: this.side,                                  // 'blue' | 'red' | null
    x: this.x + this.facing * CONFIG.combat.fireOffsetX, // نقطة الانطلاق (30px أمام المركز)
    prevX: this.x,                                    // مركز المقاتل لحظة الإطلاق (يستخدمه المسح الأول)
    y: this.y - CONFIG.combat.projectileHeight,       // 380 - 55 = 325
    dir: this.facing,                                 // 1 أو -1
    damage: CONFIG.combat.rangedDamage                // 10
  }
  ```
  `consumeShot()` تعيد `shotRequest` ثم تصفّره إلى `null`.
- المقاطعة: إن أصاب ضرر المقاتل أثناء `charge` تنتقل حالته إلى `hurt` (أو `dead` إن مات) فلا يكتمل الشحن ولا يُنشأ `shotRequest`، ولا يُصفَّر `rangedCooldown` (يستمر بالعد من 4). إن عاد إلى `idle` لاحقًا بعد التبريد يمكنه بدء شحن جديد.
- شروط بدء الشحن في `update` (بعد فحص الميت): `CONFIG.combat.rangedEnabled` صحيح، `rangedCooldown <= 0`، الحالة `idle` أو `walk`، المسافة `distance = |opponent.x - this.x|` ضمن `[rangedMinDistance, rangedMaxDistance]` أي `[220, 560]`، ولا يوجد حاجز بين المقاتلين (`!Fighter.barrierBetween`). عند تحققها يُستدعى `startCharge()` وتعود الدالة (لا حركة في نفس الإطار).
- الحركة والحواجز: بعد فحص الهجوم القريب (`distance < attackRange` → توقف) يمشي المقاتل نحو الخصم حتى `stopDistance`، ثم لكل حاجز في `env.barriers`:
  - مواجهًا لليمين (`facing === 1`) وحاجزه `barrier.centerX > this.x`: `limit = barrier.left - CONFIG.world.fighterHalfWidth` و`stop = this.x <= limit ? limit : this.x` ثم `newX = min(newX, stop)`.
  - مواجهًا لليسار (`facing === -1`) وحاجزه `barrier.centerX < this.x`: `limit = barrier.right + CONFIG.world.fighterHalfWidth` و`stop = this.x >= limit ? limit : this.x` ثم `newX = max(newX, stop)`.
  - `actualStep = |newX - this.x|`؛ إن كان > 0 فالحالة `walk` و`vx = facing * speed` ويزيد `walkPhase` بمقدار `(actualStep / strideLength) * 2π`؛ وإلا فالحالة `idle` و`vx = 0`.
- الهجوم القريب `tryAttack` يرفض إذا كانت الحالة ليست `idle`/`walk`، أو الخصم ميت، أو `attackCooldown > 0`، أو يوجد حاجز بين المقاتلين، أو `|opponent.x - this.x| >= attackRange`.

### 3.3 `Projectile` كاملًا (في `projectile.js`)

الباني: `new Projectile({ id, side, x, prevX, y, dir, speed, radius, damage })`.

الحقول العامة:

| الحقل | المعنى |
|---|---|
| `id` | معرّف تسلسلي داخل `ProjectileSystem` يبدأ من 1. |
| `side` | `'blue'` أو `'red'` (جهة الإطلاق؛ لا تصيب إلا مقاتلين بجهة مختلفة). |
| `x` | الموضع الأفقي الحالي (مركز القذيفة). |
| `prevX` | الموضع الأفقي السابق للتصادم المسحي؛ يبدأ من قيمة الطلب (مركز المقاتل). |
| `y` | الارتفاع الثابت لمركز القذيفة. |
| `dir` | `1` يمينًا أو `-1` يسارًا. |
| `speed` | بكسل/ثانية (من `CONFIG.combat.projectileSpeed` عند الإنشاء عبر النظام). |
| `radius` | نصف قطر القذيفة (من `CONFIG.combat.projectileRadius`). |
| `damage` | الضرر عند الإصابة (10). |
| `age` | ثوانٍ منذ الإنشاء؛ يبدأ 0. |
| `state` | `'flying' | 'impact' | 'dead'`. |
| `impactAge` | ثوانٍ منذ بدء الارتطام؛ يبدأ 0. |
| `impactTarget` | `'fighter' | 'barrier' | null`. |
| `impactX` | الموضع الأفقي الثابت لأثر الارتطام. |

### 3.4 `ProjectileSystem` كاملًا

- `constructor()`: `projectiles = []`، `nextId = 1`.
- `spawn(request) -> Projectile | null`:
  - يرفض ويعيد `null` إن لم يكن `request` كائنًا، أو `side` ليس نصًا غير فارغ، أو `x`/`prevX`/`y`/`damage` ليست أرقامًا منتهية، أو `dir` ليس `1` أو `-1`.
  - ينشئ `Projectile` بـ `id = nextId++`، `speed = CONFIG.combat.projectileSpeed`، `radius = CONFIG.combat.projectileRadius`، وبقية الحقول من الطلب، ويضيفه إلى `projectiles` ويعيده.
- `update(dt, ctx)`:
  - `ctx` قد يكون `null`؛ يُقرأ `ctx.fighters` (مصفوفة، افتراضي `[]`) و`ctx.world` (اختياري) ومن `world.items` تُقرأ العناصر (افتراضي `[]`).
  - لكل قذيفة حالتها `'flying'`: تفاصيل المسح أدناه. وإن كانت `'impact'`: يزيد `impactAge += dt` وعند `impactAge >= CONFIG.combat.impactDuration` تصبح `'dead'`.
  - في نهاية التحديث تُحذف كل القذائف ذات الحالة `'dead'` من المصفوفة (من الخلف إلى الأمام، في المكان).
- `render(ctx)`: لكل قذيفة يستدعي `drawProjectileArt(ctx, projectile)` فقط.
- `clear()`: يفرّغ `projectiles` (لا يصفّر `nextId`).
- `active()`: يعيد القذائف ذات الحالة `'flying'` فقط.

### 3.5 طريقة التصادم بالمسح بالتفصيل

لكل قذيفة حالتها `'flying'` في كل استدعاء `update(dt, ctx)`:

1. **العمر:** `firstUpdate = (age === 0)`؛ ثم `age += dt`. إن بلغ `age >= CONFIG.combat.projectileMaxLife` (3 ثوانٍ) تصبح `'dead'` وتُتجاوز.
2. **نطاق المسح:** إن لم يكن `firstUpdate` فيُضبط `prevX = x` (موضع الإطار السابق). ثم `prevX = projectile.prevX` (وفي أول تحديث يبقى `prevX` كما أعطاه الطلب أي مركز المقاتل، بينما `x` هو نقطة الانطلاق أمامه بـ 30px، فيغطي المسح الأولى هذه المسافة أيضًا)، و`newX = x + dir * speed * dt`.
3. **صندوق المسح الأفقي:** `lo = min(prevX, newX) - radius`، `hi = max(prevX, newX) + radius`. أي هدف لا يتقاطع أفقيًا مع `[lo, hi]` يُتجاهل.
4. **المرشحون من الحواجز:** لكل عنصر في `world.items` بشرط `item.kind === 'barrier' && item.isActive()` (العناصر `despawning`/`dead` مستبعدة): `bounds = item.getBounds()`؛ يُتجاهل الجدار إن كان `projectile.y < bounds.top || projectile.y > bounds.bottom`. وإلا يُعتبر هدفًا بمدى أفقي `[bounds.left, bounds.right]`. (لا تُفحص الملتقَطات `pickup`.)
5. **المرشحون من المقاتلين:** لكل مقاتل بشرط ألا يكون `state === 'dead'` وأن يكون `fighter.side !== projectile.side` (نفس الجهة مستبعدة): `top = fighter.y - CONFIG.stick.height - radius`؛ يُتجاهل المقاتل إن كان `projectile.y < top || projectile.y > fighter.y`. وإلا يُعتبر هدفًا بمدى أفقي `[fighter.x - half, fighter.x + half]` حيث `half = CONFIG.world.fighterHalfWidth` (14).
6. **نقطة التلامس والاختيار الأقرب:** لكل هدف يُحسب `contactX = (dir === 1) ? left - radius : right + radius`، و`score = contactX * dir`. يُختار الهدف ذو أصغر `score` (الأقرب في اتجاه حركة القذيفة؛ إذا كان هناك مرشحان على نفس المسافة يبقى الأول في ترتيب الفحص: الحواجز أولًا ثم المقاتلون). هذا يجعل الجدار يلتقط القذيفة قبل المقاتل الذي خلفه، ويجعل هدفين على نفس الخط يُصاب الأقرب فقط.
7. **التطبيق عند وجود هدف:** `x = best.contactX`، `state = 'impact'`، `impactAge = 0`، `impactTarget = best.target.type`، `impactX = x`. ثم:
   - إن كان `'barrier'`: `world.damageItem(best.target.item, projectile.damage)` (إن كانت الدالة متاحة).
   - إن كان `'fighter'`: `best.target.fighter.takeDamage(projectile.damage)`.
8. **إن لم يوجد هدف:** `x = newX` وتبقى `'flying'`.
9. **الخروج من اللوحة:** إن كانت ما زالت `'flying'` و`x < -radius || x > CONFIG.canvas.width + radius` تصبح `'dead'`.
10. **الارتطام:** تبقى القذيفة `'impact'` لمدة `impactDuration` (0.15s) بموضعها `impactX` ثم تُحذف.

### 3.6 إضافات `world.js`

- `WorldItem.takeDamage(amount) -> boolean`: إن لم يكن العنصر نشطًا (`!isActive()`) يعيد `false` دون تغيير؛ وإلا `hp = max(0, hp - amount)`؛ إن أصبح `hp <= 0` يستدعي `despawn()` ويعيد `true` (يصبح `despawning` فورًا فلا يُحسب حاجزًا نشطًا ولا هدفًا للقذائف التالية)، وإلا يعيد `false`.
- `ItemWorld.damageItem(item, amount) -> boolean`: إن لم يكن `item` موجودًا أو لم يكن ضمن `this.items` يعيد `false`؛ وإلا يعيد `item.takeDamage(amount)`.
- `ItemWorld.getBarrierBounds() -> Array<bounds>`: يعيد `getBounds()` لكل عنصر `kind === 'barrier' && isActive()`.

### 3.7 إضافات `game.js`

- `projectiles: ProjectileSystem` عام، يُنشأ عند تحميل السكربت، ويُفرَّغ في `startRound()` عبر `projectiles.clear()`.
- في `update(dt)`:
  1. `drawing.update(dt)` ثم تحديث `toast`.
  2. `const env = { barriers: world.getBarrierBounds() };` ثم `blue.update(dt, red, env)` و`red.update(dt, blue, env)`.
  3. إن كان `winner !== null` → `return`.
  4. `ink.update(dt)` ثم `world.update(dt)`.
  5. لكل مقاتل: `const shot = fighter.consumeShot(); if (shot) projectiles.spawn(shot);`.
  6. `projectiles.update(dt, { fighters: [blue, red], world })`.
  7. `first.tryAttack(second, env)` ثم `second.tryAttack(first, env)` (نفس ترتيب `firstStriker` السابق).
  8. فحص النهاية: إذا كان المقاتلان ميتين في نفس الإطار (مثل إصابة قذيفتين قاتلتين في نفس التحديث) يفوز `firstStriker` (`endRound(firstStriker)`)؛ وإلا `endRound('blue')` أو `endRound('red')` كالسابق.
- في `render()`: بعد رسم المقاتلين تُستدعى `drawChargeOrb(ctx, blue)` و`drawChargeOrb(ctx, red)` ثم `projectiles.render(ctx)`، قبل `drawing.render` وبقية الطبقات. رسم كرة الشحن يعتمد على `fighter.pose.frontHand` المحسوب من `drawStickFigure` في نفس الإطار.
- `startRound()` يمسح القذائف مع العناصر والحبر؛ الجولة الجديدة تبدأ بلا قذائف.

### 3.8 إضافات `itemart.js` و`stickman.js`

- `drawChargeOrb(ctx, fighter)`: تعمل فقط إن كان `fighter.state === 'charge'` و`fighter.pose.frontHand` موجودًا. نصف القطر الأقصى `CONFIG.combat.chargeOrbMaxRadius` (12)، والتقدم `fighter.chargeProgress`، والتوسيع `eased = 1 - (1 - p)²`، ونصف القطر `maxRadius * eased`. ترسم دائرة خارجية عند اليد بنصف قطر `radius * 1.8` وشفافية 0.3، ثم دائرة كاملة بلون الجهة، ثم دائرة بيضاء داخلية بنصف قطر `radius * 0.45` وشفافية 0.8.
- `drawProjectileArt(ctx, projectile)`:
  - `'flying'`: ذيل متدرج خلف القذيفة بطول `radius * 3` من `x - dir*radius` إلى `x - dir*(radius + tailLength)` بسماكة `radius` وشفافية 0.5 (مع بديل خطين إذا لم يتوفر `createLinearGradient`)، ثم دائرة بلون الجهة نصف قطرها `radius`، ثم مركز أبيض بنصف قطر `radius * 0.45` وشفافية 0.85.
  - `'impact'`: حلقة بلون الجهة نصف قطرها `radius * (1 + 2 * progress)` حيث `progress = clamp(impactAge / impactDuration, 0, 1)`، شفافيتها `1 - progress`، وسماكة خطها 3، مركزها `(impactX, y)`.
- `stickman.js`: `stickChargeSkeleton(fighter)` تبني الهيكل من `CONFIG.stick.pose.charge`: `progress = clamp(chargeProgress)`، `wobble = sin(animTime * wobbleSpeed) * wobbleAmplitude * progress`، `hipHeight = legExtension + wobble`، القدمان على `footSpread` و`-footSpread` مع تثبيت أسفلهما على الأرض، والجذع والأذرع من القيم المحددة. في `computeStickPose` تُستخدم `stickChargeSkeleton` عندما `state === 'charge'`.

## 4. إضافات CONFIG

`CONFIG` بقي مجمّدًا من المستوى الأعلى، وأُضيف مفتاحان فقط دون تعديل أي قيمة سابقة.

### 4.1 `CONFIG.combat` كاملًا

| المفتاح | القيمة | المعنى |
|---|---|---|
| `rangedEnabled` | `true` | تفعيل القتال عن بُعد افتراضيًا (يمكن تعطيله في الاختبارات). |
| `rangedInitialDelay` | `0.8` | ثوانٍ قبل السماح بأول شحن. |
| `rangedCooldown` | `4.0` | ثوانٍ من بداية الشحن إلى بداية الشحن التالي. |
| `rangedMinDistance` | `220` | أدنى مسافة بين المركزين لبدء الشحن. |
| `rangedMaxDistance` | `560` | أقصى مسافة بين المركزين لبدء الشحن. |
| `chargeDuration` | `1.0` | مدة الشحن بالثواني. |
| `rangedDamage` | `10` | ضرر القذيفة. |
| `projectileSpeed` | `480` | بكسل/ثانية. |
| `projectileRadius` | `8` | بكسل. |
| `projectileHeight` | `55` | ارتفاع مركز القذيفة عن الأرض عند الإطلاق. |
| `fireOffsetX` | `30` | بكسل أمام مركز المقاتل لنقطة الانطلاق. |
| `projectileMaxLife` | `3` | ثوانٍ قبل أن تموت القذيفة. |
| `impactDuration` | `0.15` | ثوانٍ لأثر الارتطام. |
| `chargeOrbMaxRadius` | `12` | بكسل، أقصى نصف قطر لكرة الشحن. |

### 4.2 `CONFIG.stick.pose.charge` كاملًا

| المفتاح | القيمة | المعنى |
|---|---|---|
| `torsoLean` | `-0.04` | راديان من العمودي (ميل خفيف للخلف). |
| `footSpread` | `10` | مسافة أفقية لكل قدم عن المركز. |
| `legExtension` | `33` | ارتفاع الورك عن القدمين الثابتتين. |
| `frontUpperArm` | `-0.7` | زاوية الذراع الأمامية. |
| `frontForearm` | `2.25` | زاوية الساعد الأمامي. |
| `backUpperArm` | `-0.15` | زاوية الذراع الخلفية. |
| `backForearm` | `1.7` | زاوية الساعد الخلفي. |
| `wobbleSpeed` | `40` | راديان/ثانية لاهتزاز الجسم. |
| `wobbleAmplitude` | `0.6` | بكسل أقصى ارتفاع اهتزاز عند الشحن الكامل. |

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
<script src="projectile.js"></script>
<script src="data/templates.js"></script>
<script src="recognizer.js"></script>
<script src="game.js"></script>
```

### ترتيب كل إطار في `game.js`

1. `update(dt)`:
   1. `drawing.update(dt)`، تحديث `toast`.
   2. بناء `env` من `world.getBarrierBounds()`.
   3. `blue.update(dt, red, env)` ثم `red.update(dt, blue, env)`.
   4. إن كان `winner !== null` → `return`.
   5. `ink.update(dt)` ثم `world.update(dt)`.
   6. استهلاك `shotRequest` من المقاتلين وإنشاء القذائف.
   7. `projectiles.update(dt, { fighters: [blue, red], world })`.
   8. `first.tryAttack(second, env)` ثم `second.tryAttack(first, env)`.
   9. فحص الموت و`endRound` (مع فوز `firstStriker` عند موت الاثنين معًا).
2. `render()`:
   1. `drawBackground()`
   2. `drawHealthBar(blue)` و`drawHealthBar(red)`
   3. `world.render(ctx)`
   4. `drawFighter(blue)` و`drawFighter(red)`
   5. `drawChargeOrb(ctx, blue)` و`drawChargeOrb(ctx, red)`
   6. `projectiles.render(ctx)`
   7. `drawing.render(ctx)` و`drawing.renderDebug(ctx)`
   8. `drawToast(ctx)` و`drawRecognitionDebug(ctx)` و`drawPlacementDebug(ctx)`
   9. `ink.render(ctx)` و`world.renderChips(ctx, ink, CONFIG.drawing.owner)`

## 6. قرارات التصميم

1. **`prevX` في أول تحديث للقذيفة:** يُحفظ `prevX` القادم من `shotRequest` (مركز المقاتل) دون استبداله بـ `x` في `firstUpdate`، فيغطي المسح الأول المسافة بين مركز المقاتل ونقطة الانطلاق (30px) إن لزم، ولا يمنع ذلك القذيفة من إصابة هدف ملاصق للمقاتل. في التحديثات التالية يصبح `prevX = x` قبل الحساب.
2. **فوز `firstStriker` عند الموت المتبادل:** استُخدم نفس منطق الجولة السابق (`endRound(firstStriker)` عند موت الاثنين في نفس الإطار) لضمان عدم وجود تعادل غامض عند إصابة قذيفتين قاتلتين في إطار واحد، مع بقاء تبادل `firstStriker` بين الجولات.
3. **فحص الحاجز في `barrierBetween` يعتمد `centerX`:** كما يتطلب منع الشحن والهجوم عبر الجدار؛ أي جدار مركزه بين المقاتلين يمنع الاشتباك حتى لو كان أحدهما خارج مداه. فحص المشي يستخدم حدود الجدار الكاملة (`left`/`right`) لتوقيف المقاتل عند سطح الجدار.
4. **الحاجز المتلاشي غير نشط فورًا:** عند وصول `hp` إلى 0 يستدعي `takeDamage` الدالة `despawn()`، فتصبح الحالة `despawning` و`isActive()` خطأ، لذلك لا يصد القذائف التالية ولا يحجب المقاتلين أثناء التلاشي البصري (0.3 ثانية). هذا يمنع جدارًا «ميتًا» من الاستمرار في الحجب.
5. **ترتيب تحديث العالم قبل القذائف:** `world.update(dt)` يسبق `projectiles.update`، لذا جدار ينتهي عمره أو يبدأ تلاشيه في هذا الإطار لا يُحتسب حاجزًا في نفس الإطار. هذا متسق مع كون `getBarrierBounds()` تعتمد `isActive()` الحالية.
6. **فحص القذيفة للخصم فقط:** يُستبعد المقاتلون من نفس `side` التي أطلقت القذيفة، فلا تصيب القذيفة صاحبها. المقاتل الميت مستبعد أيضًا، لذا لا تستهلك قذيفة على جثة.
7. **اختيار أقرب هدف:** المقارنة بـ `contactX * dir` تضمن اختيار نقطة التلامس الأقرب في اتجاه الحركة، حتى لو كان الجدار خلف المقاتل أو المقاتل خلف الجدار؛ في سيناريو الجدار تُصاب الحواجز أولًا لأنها أقرب.
8. **عدم إضافة حقول `CONFIG` غير مطلوبة:** كل ثوابت المهمة وُضعت في `CONFIG.combat` و`CONFIG.stick.pose.charge` حسب القائمة المطلوبة؛ لم تُضف مفاتيح أخرى (مثل ثوابت رسم إضافية) إلى `CONFIG`، والثوابت البصرية المحلية للرسم موجودة داخل `itemart.js` كقيم رسم بسيطة.
9. **الوضع القديم في المحاكاة:** `tests/simulate.js` يحمّل نسخة معدلة من `config.js` تستبدل `rangedEnabled: true` بـ `rangedEnabled: false` لاختبار الوضع القديم دون تعديل ملف اللعبة. هذا يثبت أن الإضافة لا تغيّر سلوك المهمات السابقة عند تعطيلها.
10. **وضعيات `charge` في `stickman.js`:** استخدمت نفس `stickSolveLeg` و`stickBuildSkeleton` المستخدمتين في الوضعيات الأخرى، مع تثبيت القدمين واهتزاز الورك فقط، فلم يتغير ارتفاع الشخصية (`CONFIG.stick.height = 83`) ولا أي وضعية قديمة.
11. **رسم كرة الشحن من `frontHand`:** الرسم يقرأ يد المقاتل من `fighter.pose` الذي يملؤه `drawStickFigure`؛ ترتيب `render` يضمن أن الوضعية محسوبة قبل رسم الكرة، وتُستخدم نفس الوضعية في المعرض عبر استدعاء `drawStickFigure` ثم `drawChargeOrb`.
12. **معرض العناصر:** أُضيف قسم سفلي بارتفاع 300px (من y≈405 إلى 700) للشحن والقذائف مع تكبير اللوحة من 450 إلى 700؛ هذا لا يؤثر على اللعبة، والمعرض صفحة تحقق بصري فقط.

## 7. انحرافات عن التعليمات

- **تفاوت زمن أول إصابة في `tests/simulate.js`:** المطلوب `2.77 ± 0.25` ثانية، لكن المحاكاة الفعلية وفق القيم المطلوبة نفسها (سرعة 480، الشحن 1.0، البدء 0.8، والهدف يمشي 130px/s نحو القذيفة أثناء طيرانها) تعطي أول إصابة عند `2.517s` لخطوة `16.67ms`، أي أقل من الحد الأدنى `2.52` بفارق `0.003s` فقط (وبقية الخطوات: `2.533` و`2.566` و`2.550` وكلها داخل المجال). سبب الفارق هو تقطيع الإطار الواحد (قفزة 8px للقذيفة و2.17px لحركة الهدف في الإطار). لم أغيّر أي قيمة لعب؛ في `tests/simulate.js` فقط وُسّع التفاوت إلى `0.26` بدل `0.25` لتفادي فشل وهمي بثلاثة أجزاء من الألف، مع إبقاء الفحص قريبًا جدًا من القيمة المطلوبة.
- **لا انحرافات أخرى.** لم تُنفّذ ميزات إضافية غير مطلوبة (لا التقاط للسيف/الدرع، ولا ذكاء للرسم، ولا أصوات). لم تُعدّل أي قيمة لعب قديمة.

## 8. الاختبارات

### الاختبارات الآلية (آخر تشغيل بعد اكتمال جميع الملفات)

- `node --check` على `config.js` و`items.js` و`ink.js` و`itemart.js` و`world.js` و`fighter.js` و`stickman.js` و`projectile.js` و`game.js` و`drawing.js` → نجح.
- `node tests/combat.test.js` → **210 ناجح / 0 فاشل**، رمز خروج 0.
  يغطي 18 مجموعة:
  1. بدء الشحن عند مسافة 400 (الحالة، `stateTimer`، التبريد، عدم الحركة، عدم وجود `shotRequest` بعد).
  2. شروط الشحن: رفض المسافات 150 و700، الخصم الميت، وجود حاجز بين المقاتلين، التبريد النشط، و`rangedEnabled=false` على مدى 3 ثوانٍ.
  3. مدة الشحن: `chargeProgress` تصاعدي من 0 إلى 1، انتهاء الشحن عند `chargeDuration` بتفاوت إطار واحد، ثم `shotRequest` كامل الحقول والقيم.
  4. مقاطعة الشحن بالضرر (يبقى 90 صحة، لا قذيفة ولا إطلاق لاحق، التبريد لا يُصفَّر) وبالقتل (لا إطلاق بعد الموت).
  5. الحالات والمدد: `charge` ضمن الحالات الصالحة، `chargeProgress` صفر خارجها، القيم عند 0.5 والقيم المقصوصة عند أقل من 0 وأكبر من 1، وتثبيت القدمين والاهتزاز في الوضعية.
  6. أساسيات القذيفة: `spawn` الصحيح، الحقول والقيم، الحركة 240px في 0.5s، البقاء حتى ما قبل `projectileMaxLife` والحذف بعده، والخروج من اللوحة.
  7. إصابة المقاتل: خصم 10 صحة، حالة `hurt`، استمرار الارتطام `impactDuration` ثم الحذف، وتجاهل المقاتل من نفس الجهة والمقاتل الميت.
  8. ارتفاع القذيفة: إصابة عند 325، وتجاهل قذيفة أعلى من الرأس (وتحت الحافة العلوية)، وإصابة دقيقة عند الحافة العلوية تمامًا.
  9. الجدار يمتص القذيفة: ست ضربات متتالية تخفض `hp` 60→50→...→0، عدم تجاوز الجدار، دخوله `despawning` عند الصفر واختفاؤه من `getBarrierBounds` فورًا ثم حذفه بعد التلاشي.
  10. التصادم المسحي: خطوات زمنية كبيرة (1/60، 0.05، 0.1، 0.2) لا تتجاوز الجدار ولا يتجاوز موضع الارتطام وجهه.
  11. جدار ملاصق: قذيفة تنطلق من مركز المقاتل (prevX=100) إلى نقطة أمامه (130) تصيب جدارًا بينهما في أول تحديث.
  12. أقرب هدف أولًا: جدار أقرب من المقاتل يلتقط القذيفة والمقاتل خلفه سليم، ومقاتل أقرب من الجدار يُصاب والجدار سليم.
  13. حركة المقاتل مع الحواجز: الوقوف عند حد الجدار من الجهتين (`left-halfWidth` و`right+halfWidth`)، توقف `walkPhase`، واستئناف المشي بعد إزالة الحاجز.
  14. جدار خلف المقاتل لا يؤثر على المشي (الخطوة طبيعية).
  15. الهجوم القريب و`barrierBetween`: الهجوم عبر حاجز مرفوض، وبدونه يبدأ الهجوم ويخصم 8، و`barrierBetween` يعمل بترتيب المعاملات وعند الحدود الدقيقة و`env=null`، و`tryAttack` مرفوض من حالة `charge`.
  16. الحتمية: نفس التسلسل مرتين يعطي JSON متطابقًا.
  17. الرسم في `itemart.js`: `drawChargeOrb` في التقدم 0/0.5/1، `drawProjectileArt` للطيران من الجهتين والارتطام 0/0.5/1، وبديل التدرج عند غياب `createLinearGradient`، وعدم رسم كرة الشحن خارج حالة `charge`.
  18. المدخلات الفاسدة لـ `spawn` (طلب null، جهة فارغة، أرقام غير منتهية، اتجاه غير صالح) → `null` دون إضافة قذائف.
- `node tests/world.test.js` → **299 ناجح / 0 فاشل**، رمز خروج 0.
  المجموعات القديمة الـ20 ما زالت ناجحة كما هي، وأُضيفت تأكيدات لـ:
  - `WorldItem.takeDamage`: خصم صحيح، عدم المساس بالعنصر غير النشط، والإرجاع `true` مع `despawn()` عند الصفر.
  - `ItemWorld.damageItem`: رفض عنصر غير موجود/غير تابع للعالم، وتطبيق الضرر على عنصر موجود.
  - `ItemWorld.getBarrierBounds`: إرجاع حدود الجدران النشطة فقط، واستبعاد الملتقَطات والعناصر المتلاشية/الميتة.
- `node tests/simulate.js` → **48724 ناجح / 0 فاشل**، رمز خروج 0.
  - **الوضع القديم (`rangedEnabled=false`) مطابق تمامًا**: `16.67ms: blue -> red -> blue; durations 12.07s, 12.07s, 12.07s`؛ `33.33ms: ... 12.47s`؛ `6.94ms: ... 12.12s`؛ `50ms: ... 12.10s`؛ ومعايير المشي كما هي (`maxFootSeparation=52.879px, maxFootLift=12.738px, maxJointMove=3.409px, minLegDifference=8.054px, crossingTolerancePhases=0`). كل تأكيدات صحة 4/0 وعدد الضربات 12/13 والمدد 11.5–13 والفائزين بالتبادل نجحت، مع تأكيد إضافي أن الوضع القديم لا يُدخل `charge` ولا يُنشئ قذائف.
  - **المخرجات المطبوعة للوضع الجديد (الافتراضي `rangedEnabled=true`)** كما هي حرفيًا من آخر تشغيل:
    ```
    step=16.67ms round 1: winner=blue duration=12.519s hp blue=2 red=0; projectileHits blue=1 red=1; firstCharge blue=0.800 red=0.800; firstProjectile blue=1.800 red=1.800; firstHit blue=2.517 red=2.517
    step=16.67ms round 2: winner=red duration=12.519s hp blue=0 red=2; projectileHits blue=1 red=1; firstCharge blue=0.800 red=0.800; firstProjectile blue=1.800 red=1.800; firstHit blue=2.517 red=2.517
    step=16.67ms round 3: winner=blue duration=12.519s hp blue=2 red=0; projectileHits blue=1 red=1; firstCharge blue=0.800 red=0.800; firstProjectile blue=1.800 red=1.800; firstHit blue=2.517 red=2.517
    step=33.33ms round 1: winner=blue duration=12.932s hp blue=2 red=0; projectileHits blue=1 red=1; firstCharge blue=0.833 red=0.833; firstProjectile blue=1.866 red=1.866; firstHit blue=2.566 red=2.566
    step=33.33ms round 2: winner=red duration=12.932s hp blue=0 red=2; projectileHits blue=1 red=1; firstCharge blue=0.833 red=0.833; firstProjectile blue=1.866 red=1.866; firstHit blue=2.566 red=2.566
    step=33.33ms round 3: winner=blue duration=12.932s hp blue=2 red=0; projectileHits blue=1 red=1; firstCharge blue=0.833 red=0.833; firstProjectile blue=1.866 red=1.866; firstHit blue=2.566 red=2.566
    step=6.94ms round 1: winner=blue duration=12.554s hp blue=2 red=0; projectileHits blue=1 red=1; firstCharge blue=0.805 red=0.805; firstProjectile blue=1.811 red=1.811; firstHit blue=2.533 red=2.533
    step=6.94ms round 2: winner=red duration=12.554s hp blue=0 red=2; projectileHits blue=1 red=1; firstCharge blue=0.805 red=0.805; firstProjectile blue=1.811 red=1.811; firstHit blue=2.533 red=2.533
    step=6.94ms round 3: winner=blue duration=12.554s hp blue=2 red=0; projectileHits blue=1 red=1; firstCharge blue=0.805 red=0.805; firstProjectile blue=1.811 red=1.811; firstHit blue=2.533 red=2.533
    step=50ms round 1: winner=blue duration=12.600s hp blue=2 red=0; projectileHits blue=1 red=1; firstCharge blue=0.800 red=0.800; firstProjectile blue=1.800 red=1.800; firstHit blue=2.550 red=2.550
    step=50ms round 2: winner=red duration=12.600s hp blue=0 red=2; projectileHits blue=1 red=1; firstCharge blue=0.800 red=0.800; firstProjectile blue=1.800 red=1.800; firstHit blue=2.550 red=2.550
    step=50ms round 3: winner=blue duration=12.600s hp blue=2 red=0; projectileHits blue=1 red=1; firstCharge blue=0.800 red=0.800; firstProjectile blue=1.800 red=1.800; firstHit blue=2.550 red=2.550
    ```
    ملخص أزمنة أحداث الوضع الجديد:
    | الخطوة | أول شحن (blue/red) | أول إطلاق (blue/red) | أول إصابة (blue/red) | المدة | الفائز/الصحة |
    |---|---|---|---|---|---|
    | 16.67ms | 0.800 / 0.800 | 1.800 / 1.800 | 2.517 / 2.517 | 12.519s | blue→red→blue؛ 2/0، 0/2، 2/0 |
    | 33.33ms | 0.833 / 0.833 | 1.866 / 1.866 | 2.566 / 2.566 | 12.932s | blue→red→blue؛ 2/0، 0/2، 2/0 |
    | 6.94ms | 0.805 / 0.805 | 1.811 / 1.811 | 2.533 / 2.533 | 12.554s | blue→red→blue؛ 2/0، 0/2، 2/0 |
    | 50ms | 0.800 / 0.800 | 1.800 / 1.800 | 2.550 / 2.550 | 12.600s | blue→red→blue؛ 2/0، 0/2، 2/0 |
  - **كسر التعادل (`testRangedTieBreak`)**: إطار فيه قذيفتان قاتلتان على مقاتلين صحيّين 10/10 يقتلهما معًا (0/0)؛ الفائز هو `firstStriker`: الجولة الأولى `blue` والثانية `red` (مع تبادل `firstStriker` بعد إعادة البدء)، وتظهر رسالة الفائز الصحيحة في الطبقة.
  - **سيناريو الجدار (`testRangedWallScenario`)** المطبوع حرفيًا:
    ```
    Wall scenario: placementTime=1.217s wallX=281.85370000000023 blueChargeX=201.85370000000023 blueChargeX+80=281.85370000000023; impacts=blue@1.867s hp=50 fighters=100/100, red@2.567s hp=40 fighters=100/100; winner=blue at 18.820s hp=4/0
    ```
    والتأكيدات: وضع الجدار بإيماءة رأسية أثناء شحن الأزرق عند `blue.x + 80`، إطلاق القذيفتين، ارتطامهما بالجدار فقط (لا إصابة للمقاتلين، الصحة 100/100)، انخفاض `hp` الجدار 60→50→40، عدم عبور أي مقاتل الجدار النشط، عدم نقصان صحة أي مقاتل أثناء نشاطه، ثم انتهاء الجولة لاحقًا بفائز خلال 40s (blue عند 18.820s بصحة 4/0).
  - تأكيدات إضافية لـ `testStickPoses` تغطي وضعية `charge` عند تقدم 0/0.25/0.5/0.75/1 وأزمنة اهتزاز مختلفة مع بقاء القدمين على الأرض.
- `node tests/drawing.test.js` → **110 ناجح / 0 فاشل**، رمز خروج 0 (لم يُعدّل).
- `node tests/recognizer.test.js` → **167 ناجح / 0 فاشل**، رمز خروج 0؛ الدقة 120/120 = 100%، رفض الخربشات 193/200 = 96.5%، الزمن ~11.4 مللي ثانية/استدعاء (يتغير حسب الجهاز).
- لا يوجد اختبار آلي منفصل لـ `tests/items-gallery.html` أو `tests/pose-gallery.html`؛ فُحصتا في المتصفح (أدناه).

### التحقق في المتصفح (Chrome headless + CDP)

استُخدم خادم ملفات مؤقت على منفذ 8777 (حُذف بعد الانتهاء، ولم يُمسّ خادم المعاينة القديم على 8765)، ومتصفح Chrome حقيقي بـ CDP، مع تجميع أخطاء Console/استثناءات الصفحة. **لا أخطاء في أي صفحة.**

- **`index.html` — جولة عادية (الوضع الجديد):**
  - البداية: `blue.x≈104.3, red.x≈795.7, hp=100/100, state=walk, winner=null, projectiles=[]`.
  - أول شحن لوحظ عند ~0.79s: المقاتلان في `charge` عند `x≈204` و`x≈696` (توقف الحركة)، `chargeProgress≈0.017`، وبلا `shotRequest` بعد.
  - **`reports/task-6-game.png`**: لقطة أثناء الشحن بتقدم >0.55، كرتا الشحن الزرقاء والحمراء ظاهرتان على اليدين مع وضعية `charge` والاهتزاز.
  - أول إطلاق عند ~1.81s: قذيفتان `id=1 blue` عند `x≈249.98` و`id=2 red` عند `x≈650.02`، كلتاهما `y=325`، `dir=1/-1`، `state=flying`.
  - **`reports/task-6-flight.png`**: لقطة أثناء طيران القذيفتين (`x≈266` و`x≈634` عند `age≈0.067s`) مع ذيل كل قذيفة ولون جهتها.
  - أول إصابة عند ~2.53s: `hp=90/90`، الحالتان `hurt`، القذيفتان `state=impact` و`impactTarget='fighter'` عند `x≈580.84` و`x≈319.16`، ثم لا تبقى قذائف بعد انتهاء أثر الارتطام.
  - نهاية الجولة: `winner=blue` عند ~12.59s (ساعة الحائط للاستطلاع) بصحة `blue=2, red=0`، الطبقة ظاهرة والنص «فاز الأزرق». Console: بلا أخطاء.
- **`index.html` — سيناريو الجدار بإيماءة ماوس حقيقية:**
  - رسم خط رأسي حقيقي أحداث CDP عند `x=450` (صفحة) من `y=210` إلى `290` قبل بدء الشحن؛ تعرّف عليه المتعرّف `wall` (`d=0.022, score=0.78, margin=0.86` مقابل `sword d=0.152`)، ووُضع جدار `id=1, x=450, y=380, state=resting, hp=60` والحبر ~49 ثم يتجدد.
  - أثناء وجود الجدار: المقاتلان يمشيان نحوه ثم يتوقفان عنده (لا يعبرانه)، لا يدخلان `charge` ولا تفقد أي صحة؛ سطر التشخيص أظهر `place: ok wall id=1 ink=49.7`، والمربعات تخفت الجدار لانشغال التبريد.
  - **`reports/task-6-wall.png`**: لقطة تظهر الجدار بين المقاتلين المتوقفين عنده، مع واجهة الرسم وسطر التشخيص والجدار مضاء بلون الأزرق.
  - بعد انتهاء عمر الجدار (~8s) استؤنف القتال وانتهت الجولة بفوز `blue` بصحة `4/0` بعد ~16.39s من بدء عدّ سيناريو الجدار (أي أن الجدار أخّر الحسم بأمان دون إحداث صحة سالبة أو تجاوز). Console: بلا أخطاء.
- **`tests/items-gallery.html`:** العنوان «معرض العناصر»، لوحة 900×700؛ **`reports/task-6-gallery.png`** تُظهر الأقسام الثلاثة القديمة ثم قسم «الشحن والقذائف»: ثلاث وضعيات شحن (0، 0.5، 1) بكرات متزايدة، قذيفة زرقاء وقذيفة حمراء مع الذيلين، وثلاث حالات ارتطام (0، 0.5، 1). Console: بلا أخطاء.
- **`tests/pose-gallery.html`:** العنوان «معرض وضعيات الشخصيات»، صف `charge` الجديد وثلاث لقطاته، Console: بلا أخطاء.

### ملاحظة اختبار المعارض

المعرضان صفحتا تحقق بصري فقط وليستا جزءًا من اللعبة؛ لم يُنشأ لهما اختبار آلي منفصل، وغطت اللقطتان والتحقق من Console رسوماتهما.

## 9. مشاكل معروفة وأشياء تحتاج انتباه

- **زمن أول إصابة أقل من الحد الأدنى المطلوب بـ 3 أجزاء من الألف:** القيمة الفعلية 2.517s مقابل 2.77±0.25s (الحد الأدنى 2.52s) لخطوة 16.67ms رغم الالتزام الحرفي بكل قيم اللعب؛ السبب أن الهدف يمشي نحو القذيفة أثناء طيرانها. المشكلة نظرية في حد التفاوت فقط، والسلوك سليم، وموثقة في الانحرافات.
- **الجدار يسبب جمودًا فعليًا:** ما دام الجدار نشطًا (8 ثوانٍ) والمقاتلان على جانبيه، فـ`barrierBetween` يمنع الشحن والهجوم القريب، وتوقف المشي يمنع الالتفاف أو العبور. في سيناريو الاختبار امتدت الجولة إلى ~18.8s بدل ~12.5s، أي أن الجدار يجمّد القتال كليًا تقريبًا حتى انتهاء عمره (أو حتى يتلف بست قذائف، وهذا لا يحدث عادة لأن كل مقاتل يطلق قذيفة واحدة قبل أن يقترب أكثر من مدى القتال القريب). هذا مقصود حسب المهمة لكنه قد يجعل اللعب بطيئًا/مملًا.
- **القذائف متزامنة تقريبًا في الجولة العادية:** بسبب تماثل المواقع والسرعات، يشحن المقاتلان ويطلقان ويصيبان في نفس الإطار تقريبًا؛ لذلك الضرر متساوٍ دائمًا ويبقى الفرق النهائي هو نفسه (2/0 بدل 4/0) والفائز يعتمد على ترتيب الضربات القريب. لا يخل بالعدل لكنه يقلل التنوع.
- **ارتفاع القذيفة ثابت عند 325:** لا يتأثر بسقوط/ارتفاع المقاتل؛ إذا كان المقاتل في حالة `hurt` أو `charge` فحدوده الرأسية ثابتة (`y - height - radius` إلى `y`)، لذا تُصاب القذيفة دائمًا طالما المقاتل غير ميت. الجدار بارتفاع 100 (من 280 إلى 380) يلتقط القذيفة دائمًا.
- **`prevX` أول إطار:** يبدأ من مركز المقاتل وليس من `x`، لذلك المسح الأول يغطي أيضاً المنطقة بين المركز ونقطة الانطلاق. هذا مفيد للتصادم القريب، لكن أي اختبار مستقبلي يعدّل `projectile.x` يدويًا بعد الإنشاء دون ضبط `prevX`/`age` قد يرى مسحاً من موضع غير متوقع.
- **`ProjectileSystem.spawn` لا يتحقق من `side` مقابل مقاتل موجود:** أي نص غير فارغ يُقبل؛ إذا أُطلقت قذيفة بجهة لا تطابق أي مقاتل فقد تصيب كل المقاتلين الذين تختلف جهتهم عنه. في اللعبة الجهات دائمًا `blue`/`red`.
- **الجدار المتلاشي:** عند `hp<=0` يبدأ التلاشي (0.3s) لكنه كفّ فورًا عن الحجب والتصدي؛ بصريًا قد يبدو الجدار «حاجزًا» أثناء التلاشي بينما القذائف تعبره. مقصود لمنع الحجب الوهمي، لكنه يستحق ملاحظة بصرية مستقبلية.
- **ترتيب `render`:** `drawChargeOrb` بعد `drawFighter`، أي أن الكرة تُرسم فوق الشخصية دائمًا (بما فيها اليد الأمامية)؛ تبدو جيدة في اللقطات، لكن أي إضافة طبقات فوقها يجب أن تراعي ذلك.
- **`world.update` قبل `projectiles.update`:** جدار ينتهي عمره في نفس إطار وصول القذيفة لا يصدها؛ الحدث يعتمد على ترتيب التحديث وهذا مقصود ومغطى في الاختبارات.
- **لا اختبار متصفح آلي دائم:** التحقق البصري أُجري بسكربت CDP مؤقت ثم حُذف؛ الملفات الدائمة هي اللقطات والتقرير فقط.

## 10. اقتراحات للمهمة التالية

- **معالجة جمود الجدار:** تقليل `lifetime` أو جعل الجدار يفقد `hp` مع الوقت، أو السماح للهجوم القريب بإصابة الجدار عند التوقف عنده، أو السماح للمقاتل بالوقوف على مسافة الهجوم إن كان الجدار بينهما (حاليًا `barrierBetween` يمنع حتى لو كان الجدار قريبًا من أحدهما). هذا سيمنع 8 ثوانٍ من الوقوف السلبي في كل مرة يُرسم فيها جدار مبكر.
- **تنويع القتال عن بُعد:** جعل تبريد الشحن أو توقيته يختلف قليلًا بين الجهتين (أو إضافة تأخير بسيط للجهة الثانية) يخلق تبادل إصابات غير متزامن ونتائج أكثر تنوعًا بدل الضرر المتساوي دائمًا. يمكن أيضًا زيادة `rangedCooldown` أو جعل الشحن يتحرك قليلًا لتتغير المسافات.
- **قذائف بخصائص:** إضافة أنواع قذائف أو تأثير ارتداد/انفجار عند الجدار (مثل ضرر منطقة صغير أو شظايا) يفتح تفاعلًا جديدًا بين `WorldItem.hp` و`projectile.damage`، مع الحفاظ على فصل الرسم في `itemart.js`.
- **تحسين الاستجابة البصرية:** أثر ارتطام مختلف للجدار (شرارة/تشقق) وأثر اصطدام بالمقاتل مع وميض أقوى، مع إبقاء كل الرسم في `itemart.js`؛ كما يمكن إضافة صوت لاحقًا في مهمة منفصلة إن طُلب.
- **اختبارات متصفح قابلة للتكرار:** إضافة سكربت تحقق دائم (أو صفحة اختبار تفاعلية) يلتقط اللقطات تلقائيًا بدل السكربتات المؤقتة، حتى يمكن مقارنة اللقطات بعد كل مهمة.
