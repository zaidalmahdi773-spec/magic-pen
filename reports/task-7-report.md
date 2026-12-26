# تقرير المهمة 7: متانة العناصر + مهاجمة الجدران + حماية قذائف صاحب الجدار

## 1. ملخص

- استُبدل `hp` بمتانة بعدد الضربات: `wall` ‏2، `sword` ‏4، `shield` ‏3؛ كل ضربة (قذيفة أو لكمة) تنقص متانة العنصر نقطة واحدة فقط، والجدار ينكسر بضربتين بالضبط.
- الجدار المعادي الذي يسد طريق المقاتل يُلامس عند `gap = fighterHalfWidth` ثم يهاجمه المقاتل بالهجوم القريب؛ لا يعبر المقاتل الجدار ولا يهاجم جدار فريقه.
- قذائف صاحب الجدار تعبر جداره دون أن تصيبه (عند `ownProjectilesPassOwnBarriers=true`)، وقذائف الخصم ترتطم به؛ عند `false` ترتطم كل القذائف بكل الحواجز.
- أضيفت مؤشرات بصرية في `itemart.js`: نقاط متانة فوق العنصر، تشققات متزايدة للجدار، وميض أبيض ورجفة أفقية عند كل ضربة.
- الاختبارات كلها ناجحة: `world.test.js` 334/0، `combat.test.js` 251/0، `simulate.js` 48629/0، `drawing.test.js` 110/0، `recognizer.test.js` 167/0. الوضع القديم مطابق تمامًا (12.07/12.47/12.12/12.10 و4/0 و13/12).

## 2. الملفات

| الملف | الحالة | ما تغيّر |
|---|---|---|
| `items.js` | عُدّل | استبدال `hp` بـ `durability`: الجدار 2، السيف 4، الدرع 3؛ بقية الخصائص كما هي. |
| `config.js` | عُدّل | إضافة `ownProjectilesPassOwnBarriers: true` و`attackBarriers: true` و`barrierContactTolerance: 2` إلى `CONFIG.combat`، وإضافة `hitFlashDuration: 0.12` و`hitShake: 2` و`pips` إلى `CONFIG.world`؛ لم تُعدّل قيمة قديمة. |
| `world.js` | عُدّل | `WorldItem`: حذف `hp`/`maxHp` وإضافة `durability` و`maxDurability` و`hitFlash`، وحذف `takeDamage` وإضافة `hit()`، وإنقاص `hitFlash` في `update`. `ItemWorld`: حذف `damageItem` وإضافة `hitItem(itemOrId)`، وتوسيع `getBarrierBounds` بـ `id`/`owner`/`durability`، واستدعاء `drawItemDurability` في `render`. |
| `itemart.js` | عُدّل | إضافة الرجفة والوميض والتشققات داخل `drawItemArt`، وإضافة `drawItemDurability(ctx, item, alpha)`؛ كل رسم المتانة الجديد هنا. |
| `projectile.js` | عُدّل | استبعاد الحواجز التي `owner === projectile.side` عند `ownProjectilesPassOwnBarriers`، واستدعاء `world.hitItem(item)` عند الارتطام بحاجز بدل `damageItem`. |
| `fighter.js` | عُدّل | `blockedBarrier`، `barrierBetween(..., ignoreOwner=null)`، `findContactBarrier`، تقسيم `update` إلى `update` + `updateCore`، شرط الشحن يتجاهل جدار الفريق عند `ownProjectilesPassOwnBarriers`، `startSwing`، و`tryAttackBarrier`، وتعديل حركة صغيرة للسماح بملامسة الجدار (انظر القرارات والانحرافات). |
| `game.js` | عُدّل | بعد `tryAttack` للطرفين: حلقة `for (const f of [first, second]) { const id = f.tryAttackBarrier(); if (id !== null) world.hitItem(id); }` فقط. |
| `tests/world.test.js` | عُدّل | تحديث تأكيدات `durability` والقيم 2/4/3، واستبدال اختبارات `takeDamage`/`damageItem` باختبارات `hit`/`hitItem`/`hitFlash`/`getBarrierBounds`، وإضافة `testDurabilityDrawing` (نقاط `fillRect` والألوان وعدم رسم المتلاشي وعدم رمي الرسم في الوميض والتشققات). |
| `tests/combat.test.js` | عُدّل | تحديث اختبارات الحواجز إلى متانة 2 وتحديث لقطات الحتمية، وإضافة 6 مجموعات: تكسر الجدار بقذيفتين ومرور الثالثة، تمرير قذائف المالك (`true`/`false`)، شروط الشحن مع جدار الفريق/الخصم، `blockedBarrier`، `tryAttackBarrier` و`startSwing`/`attack` القديمة، ومحاكاة مصغرة لكسر الجدار باللكمات. |
| `tests/simulate.js` | عُدّل | الوضع القديم دون تغيير. الوضع الجديد: إزالة التأكيدات الصارمة عدا عدم الاستثناء وصحة `[0,100]` والفائز خلال 40s مع إبقاء الطباعة. إعادة كتابة سيناريو الجدار بدالتين `passOwn=true/false` مع تحقق كسر الجدار وسببه وعدم العبور. |
| `tests/items-gallery.html` | عُدّل | إضافة قسم «المتانة» وزيادة ارتفاع اللوحة إلى 900×920: جدار 2/2، جدار 1/2 مع تشقق، جدار بوميض نصف المدة، سيف 4/4 و2/4، درع 3/3 و1/3. |
| `reports/task-7-wall-intact.png` | أُنشئ | الجدار سليم بنقطتي متانة قبل الضربات. |
| `reports/task-7-wall-damaged.png` | أُنشئ | الجدار بعد ضربة قذيفة واحدة: متانة 1/2، وميض ورجفة وتشقق ونقطة فارغة. |
| `reports/task-7-wall-broken.png` | أُنشئ | الجدار أثناء الانكسار (despawning) بعد لكمة الأحمر. |
| `reports/task-7-gallery.png` | أُنشئ | لقطة قسم المتانة في معرض العناصر. |
| `reports/task-7-report.md` | أُنشئ | هذا التقرير. |

لم يُحذف أي ملف من ملفات المشروع. ملفات التحقق المؤقتة في `.freebuff` حُذفت بعد الانتهاء، ولم يُعدّل `.freebuff/preview-server.js`.

## 3. الواجهات العامة

### 3.1 `items.js`

`ITEM_DEFS` كما هو مجمّد، وكل تعريف يحمل `durability` (عدد صحيح موجب، وحدة: ضربات) بدل `hp`:

| العنصر | `durability` |
|---|---|
| `wall` | 2 |
| `sword` | 4 |
| `shield` | 3 |

لا يوجد أي استخدام لـ `hp` خاصيةً للعناصر في ملفات اللعبة؛ `Fighter.hp` و`CONFIG.fighter.maxHp` باقيان لصحة المقاتلين فقط.

### 3.2 `WorldItem` (في `world.js`)

- الخصائص الجديدة/المعدلة:
  - `durability: number` — المتانة الحالية (تبدأ من `def.durability`، وتصل إلى 0 عند الانكسار ولا تصبح سالبة).
  - `maxDurability: number` — المتانة العظمى من `def.durability`.
  - `hitFlash: number` — ثوانٍ متبقية للوميض/الرجفة، تبدأ 0، وتُضبط على `CONFIG.world.hitFlashDuration` عند كل ضربة ناجحة.
  - حُذفت `hp` و`maxHp`.
- `hit() -> boolean`:
  - إن لم يكن العنصر نشطًا (`isActive()` خطأ) يعيد `false` دون أي تغيير (لا متانة ولا `hitFlash`).
  - وإلا: `durability = max(0, durability - 1)`، `hitFlash = CONFIG.world.hitFlashDuration`، وإن بلغت `durability === 0` يستدعي `despawn()` (الحالة `'despawning'` و`durability` تبقى 0)، ثم يعيد `true`.
  - كل استدعاء ناجح ينقص نقطة واحدة بالضبط مهما كان مصدر الضربة.
- `update(dt)`: بالإضافة إلى السابق، `hitFlash = max(0, hitFlash - dt)`.

### 3.3 `ItemWorld.hitItem(itemOrId) -> { hit: boolean, broken: boolean }`

- يقبل كائن عنصر (يبحث عنه بمطابقة المرجع داخل `this.items`) أو رقم `id` (يبحث بـ `item.id === itemOrId`).
- إن لم يوجد العنصر في `items` (أو كان `itemOrId` من نوع آخر مثل `null` أو نص) يعيد `{ hit: false, broken: false }`.
- وإلا: `hit = item.hit()`، و`broken = hit && item.durability === 0`، ويعيد `{ hit, broken }`.
- إذا كان العنصر غير نشط يعيد `{ hit: false, broken: false }` لأن `hit()` تعيد `false`.
- `broken` لا يكون `true` إلا في الضربة التي تنزل المتانة إلى 0.

### 3.4 `ItemWorld.getBarrierBounds() -> Array<BarrierBounds>`

كما كان: يعيد حدود العناصر `kind === 'barrier' && isActive()` فقط. كل عنصر في الناتج أصبح شكله:

```js
{
  left, right, top, bottom, centerX, centerY, // من item.getBounds()
  id, owner, durability                         // الحقول الجديدة
}
```
(لا يشمل `maxDurability` ولا `hitFlash`.)

### 3.5 `ProjectileSystem` وسلوك القذائف مع الحواجز

- يبقى المسح والأقرب أولًا كما في المهمة 6. عند فحص عنصر حاجز:
  - يُستبعد إن لم يكن `kind === 'barrier'` أو لم يكن نشطًا.
  - إن كان `CONFIG.combat.ownProjectilesPassOwnBarriers` صحيحًا وكان `item.owner === projectile.side` يُستبعد من المرشحين تمامًا (تعبره القذيفة بلا ارتطام ولا تغيير في `durability`).
  - وإلا يُفحص تقاطعه الرأسي والأفقي كالمعتاد.
- عند اختيار حاجز هدفًا: `world.hitItem(best.target.item)` بدل `damageItem`؛ `projectile.damage` لا يُستعمل مع الحواجز (تنقص المتانة 1 فقط). عند اختيار مقاتل هدفًا يبقى `fighter.takeDamage(projectile.damage)` (10).
- القذيفة التي ترتطم بحاجز تصبح `'impact'` بـ `impactTarget='barrier'` ثم تُحذف بعد `impactDuration`؛ القذيفة التي تعبر الحاجز تستمر حتى تصيب هدفًا أبعد أو تخرج/تنتهي مدتها.
- إذا انكسر الحاجز (`despawning`) فهو غير نشط فورًا فلا يصد القذائف التالية.

### 3.6 `Fighter` (في `fighter.js`)

- خاصية جديدة: `blockedBarrier: null | { id: number, owner: string }` — الحاجز المعادي/أي حاجز ملامس في اتجاه `facing` بين المقاتل وخصمه، يُعاد حسابه كل إطار بعد `updateCore`.
- `static barrierBetween(xA, xB, env, ignoreOwner = null) -> boolean`:
  - يعيد `true` إن وُجد حاجز في `env.barriers` يحقق: `barrier.centerX` بين `min(xA,xB)` و`max(xA,xB)` (ضمنا الطرفين)، **ولا** يُتجاهل؛ حيث يُتجاهل الحاجز فقط إذا كان `ignoreOwner !== null && barrier.owner === ignoreOwner`.
  - الاستدعاء القديم بثلاثة معاملات يعمل كما كان (`ignoreOwner=null` يعني لا تجاهل).
- `findContactBarrier(opponent, env) -> { id, owner } | null`:
  - يفحص الحواجز بين موضع المقاتل وموضع الخصم في اتجاه `facing`: إن `facing === 1` يشترط `this.x <= barrier.centerX <= opponent.x`؛ وإن `facing === -1` يشترط `opponent.x <= barrier.centerX <= this.x`.
  - `gap = barrier.left - this.x` عند facing=1، و`gap = this.x - barrier.right` عند facing=-1.
  - يُقبل الحاجز إن كان `gap <= CONFIG.world.fighterHalfWidth + CONFIG.combat.barrierContactTolerance` (14 + 2 = 16)، ويُختار الأقرب (أصغر `gap`). يعيد `{ id: barrier.id, owner: barrier.owner }` أو `null`.
- `update(dt, opponent, env = null) -> void`:
  - يستدعي `updateCore(dt, opponent, env)` (الجسم السابق لـ `update` مع تعديلات الشحن والحركة المذكورة).
  - ثم يضبط: `blockedBarrier = (opponent && opponent.state !== 'dead' && (state==='idle' || state==='walk')) ? findContactBarrier(opponent, env) : null`.
- `updateCore(dt, opponent, env = null) -> void`:
  - نفس منطق الطيران/الحركة/الهجوم السابق، مع: شرط بدء الشحن يستخدم `Fighter.barrierBetween(this.x, opponent.x, env, CONFIG.combat.ownProjectilesPassOwnBarriers ? this.side : null)` (جدار الفريق لا يمنع شحن صاحبه عند `true`، وجدار الخصم يمنعه، وعند `false` يمنع أي جدار).
  - `tryAttack(opponent, env)` بقي يستدعي `barrierBetween` بلا `ignoreOwner`: الجدار يمنع الضرب القريب بين الجميع.
  - فرق الحركة: إذا كان هناك حاجز بين المقاتلين (`barrierBetween` بثلاثة معاملات) لا يتوقف المقاتل عند `attackRange`/`stopDistance` بل يواصل المشي حتى حده الذي يفرضه الحاجز (`barrier.left - halfWidth` أو `barrier.right + halfWidth`)، فيتوقف عند `gap = 14` بالضبط. انظر القرارات والانحرافات.
- `startSwing() -> void`: تضبط `vx=0`، `state='attack'`، `stateTimer=CONFIG.fighter.attackDuration`، `attackCooldown=CONFIG.fighter.attackCooldown`. لا تطبق ضررًا.
- `attack(opponent) -> void`: تستدعي `startSwing()` ثم `opponent.takeDamage(CONFIG.fighter.attackDamage)` (8) كما كان حرفيًا.
- `tryAttackBarrier() -> number | null`:
  - تعيد `null` بلا أي أثر إذا فشل أي شرط: `!CONFIG.combat.attackBarriers`، أو الحالة ليست `idle`/`walk`، أو `attackCooldown > 0`، أو `blockedBarrier === null`، أو `blockedBarrier.owner === this.side` (جدار فريقه).
  - وإلا تستدعي `startSwing()` وتعيد `blockedBarrier.id`.
  - لا تتحقق من الخصم مباشرة؛ `blockedBarrier` يكون `null` أصلًا عند موت الخصم أو في الحالات المقفلة.

### 3.7 `game.js`

في `update(dt)` بعد `first.tryAttack(second, env); second.tryAttack(first, env);` وقبل فحص الموت:

```js
for (const f of [first, second]) {
  const id = f.tryAttackBarrier();
  if (id !== null) world.hitItem(id);
}
```

لا شيء آخر تغيّر في `game.js`.

### 3.8 `itemart.js`

- `drawItemArt(ctx, item, scale, alpha)`:
  - **الرجفة:** إن كان `item.hitFlash > 0`: `shakeX = CONFIG.world.hitShake * (hitFlash / CONFIG.world.hitFlashDuration) * sign(sin(item.age * 60))` ويُزاح الرسم كله أفقيًا بـ `ctx.translate(shakeX, 0)`.
  - **الوميض:** فوق الرسم طبقة بيضاء بشفافية `0.6 * drawAlpha * (hitFlash / hitFlashDuration)` على شكل العنصر نفسه: مستطيل للجدار، خطوط النصل/المقبض/الحارس للسيف، دائرة للدرع، مستطيل للنوع المجهول.
  - **التشققات (للجدار فقط):** عددها `max(0, maxDurability - durability)`؛ لكل تشققة خط متعرج قصير بلون داكن شفاف (`rgba(15,23,42,0.6)`) موزع على ارتفاع الجدار بموضع ثابت `cy = top + drawHeight * (i + 0.5) / maxDurability`.
  - كل الرسم داخل `save/restore`، وكل قيم `globalAlpha` مقيدة ضمن `[0,1]`.
- `drawItemDurability(ctx, item, alpha)`:
  - لا ترسم شيئًا إذا كانت حالة العنصر `'despawning'` أو `'dead'` (أو لا يوجد `maxDurability` موجب).
  - ترسم `item.maxDurability` مستطيلات (pips) بعرض `CONFIG.world.pips.width` وارتفاع `pips.height` وبينها `pips.gap`، متمركزة أفقيًا عند `item.x`، وموضعها الرأسي `y = (item.y - item.height) - pips.offsetY - pips.height`.
  - النقاط ذات الفهرس `i < item.durability` بلون `pips.filled`، والبقية بلون `pips.empty`. `save/restore` مع `globalAlpha = clamp(alpha)`.

## 4. إضافات CONFIG

أُضيفت المفاتيح التالية فقط، دون تعديل أي قيمة سابقة:

### `CONFIG.combat`
| المفتاح | القيمة | المعنى |
|---|---|---|
| `ownProjectilesPassOwnBarriers` | `true` | قذائف صاحب الجدار تعبر جداره ولا تصيبه. |
| `attackBarriers` | `true` | المقاتل يهاجم الجدار المعادي الذي يسد طريقه. |
| `barrierContactTolerance` | `2` | بكسل؛ هامش اعتبار المقاتل ملامسًا للجدار (`gap <= 14 + 2`). |

### `CONFIG.world`
| المفتاح | القيمة | المعنى |
|---|---|---|
| `hitFlashDuration` | `0.12` | ثوانٍ؛ مدة الوميض والرجفة عند كل ضربة. |
| `hitShake` | `2` | بكسل؛ أقصى إزاحة أفقية للرجفة. |
| `pips.width` | `8` | عرض نقطة المتانة. |
| `pips.height` | `4` | ارتفاع نقطة المتانة. |
| `pips.gap` | `3` | المسافة بين النقاط. |
| `pips.offsetY` | `8` | بكسل أعلى العنصر. |
| `pips.filled` | `'#e2e8f0'` | لون النقطة الممتلئة. |
| `pips.empty` | `'rgba(226,232,240,0.25)'` | لون النقطة الفارغة. |

## 5. ترتيب السكربتات وترتيب الاستدعاء

### ترتيب السكربتات في `index.html` (لم يتغير)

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
   2. `env = { barriers: world.getBarrierBounds() }` (كل حاجز يحمل `id` و`owner` و`durability`).
   3. `blue.update(dt, red, env)` ثم `red.update(dt, blue, env)` — كل منهما يستدعي `updateCore` ثم يحدّث `blockedBarrier`.
   4. إن كان `winner !== null` → `return`.
   5. `ink.update(dt)` ثم `world.update(dt)`.
   6. استهلاك `shotRequest` من المقاتلين وإنشاء القذائف.
   7. `projectiles.update(dt, { fighters: [blue, red], world })` — يستخدم `hitItem` مع الحواجز و`takeDamage` مع المقاتلين.
   8. `first.tryAttack(second, env)` ثم `second.tryAttack(first, env)`.
   9. لكل `f` في `[first, second]`: `const id = f.tryAttackBarrier(); if (id !== null) world.hitItem(id);`
   10. فحص الموت و`endRound` (فوز `firstStriker` عند موت الاثنين معًا).
2. `render()`:
   1. `drawBackground()`.
   2. `drawHealthBar(blue)` و`drawHealthBar(red)`.
   3. `world.render(ctx)`: لكل عنصر `drawItemArt(ctx, item, scale, alpha)` ثم `drawItemDurability(ctx, item, alpha)`.
   4. `drawFighter(blue)` و`drawFighter(red)`.
   5. `drawChargeOrb(ctx, blue)` و`drawChargeOrb(ctx, red)`.
   6. `projectiles.render(ctx)`.
   7. `drawing.render(ctx)` و`drawing.renderDebug(ctx)`.
   8. `drawToast(ctx)` و`drawRecognitionDebug(ctx)` و`drawPlacementDebug(ctx)`.
   9. `ink.render(ctx)` و`world.renderChips(ctx, ink, CONFIG.drawing.owner)`.

## 6. قرارات التصميم

1. **حركة المقاتل مع الحاجز بين المقاتلين:** في `updateCore`، إذا كان `Fighter.barrierBetween(this.x, opponent.x, env)` صحيحًا (بأي مالك) لا يُطبَّق توقف `attackRange` ولا حد `stopDistance`؛ يمشي المقاتل حتى يمنعه الحاجز عند `gap = fighterHalfWidth`. سبب ذلك أن عرض الجدار 16 + نصفي عرض المقاتلين 28 = 44 < `stopDistance` 52 < `attackRange` 60، فبدون هذا الاستثناء يتوقف المقاتل المعادي على مسافة 30px من الجدار (أو 22px) ولا يصل أبدًا إلى هامش الملامسة 16px فلا يهاجم الجدار ويبقى الجمود حتى انتهاء عمره (لوحظ فعليًا في أول تشغيل للمحاكاة). هذا التعديل لا يؤثر على أي قتال بلا حاجز بين المقاتلين، ولذلك بقيت أرقام الوضع القديم مطابقة.
2. **اختيار الحاجز الأقرب في `findContactBarrier`:** عند وجود أكثر من حاجز بين المقاتلين في الاتجاه، يُختار أصغر `gap`؛ وإذا كان `gap` سالبًا (متداخل) يُقبل أيضًا لأنه `<= maxGap`.
3. **`hitItem` يقبل الكائن أو الرقم فقط:** الكائن يُطابق بالمرجع (`indexOf`) لا بالـ `id`، والرقم يُطابق بـ `item.id`؛ أي نوع آخر يعيد `{hit:false,broken:false}` دون رمي.
4. **`hitFlash` يُضبط حتى في الضربة القاتلة:** عند الضربة التي تنكسر فيها المتانة تُضبط `hitFlash = hitFlashDuration` ثم `despawn()`؛ التلاشي يستمر 0.3s والوميض 0.12s فيظهر الوميض جزءًا من أثر الانكسار.
5. **التشققات موزعة من الترتيب:** `cy = top + drawHeight * (i + 0.5) / maxDurability`، فجدار 2/2 بلا تشققات، و1/2 تشققة واحدة في ربع الارتفاع العلوي، و0/2 تشققتان أثناء التلاشي. لا عشوائية.
6. **ثوابت الرسم الجديدة داخل `itemart.js`:** ألوان/أبعاد التشققات (`CRACK_COLOR`، `CRACK_ZIGZAG`، `CRACK_LINE_WIDTH`) وُضعت كثوابت محلية في `itemart.js` بدل إضافة مفاتيح `CONFIG` غير مطلوبة في المهمة؛ أما كل القيم المطلوبة صراحة (الرجفة والوميض والنقاط) فمن `CONFIG.world`.
7. **رسم الوميض للسيف:** السيف ليس مستطيلًا/دائرة بل خطوط؛ فأعيد رسم نفس خطوط النصل والحارس والمقبض بالأبيض بنفس الشفافية بدل تقريبه بمستطيل. الجدار مستطيل أبيض والدرع دائرة بيضاء.
8. **النقاط تُرسم من اليسار إلى اليمين:** أول `durability` نقاط ممتلئة والباقي فارغة، لأن الاتجاه البصري لا يهم؛ والترتيب ثابت ليسهل اختبار `fillRect`.
9. **`WorldItem.render` يستدعي `drawItemDurability` دائمًا:** حتى للعنصر `despawning` تُستدعى الدالة لكنها تعود فورًا دون رسم؛ يضمن ذلك إخفاء النقاط لحظة بدء الانكسار.
10. **نسخ `CONFIG` للاختبارات:** اختبارات `ownProjectilesPassOwnBarriers=false` و`attackBarriers=false` تستخدم استبدالًا نصيًا في نسخة `config.js` محملة في `vm` منفصل مع تأكيد أن الاستبدال حدث فعلًا (`configReplaced` / `replaced`)، دون تعديل ملف اللعبة.
11. **الحفاظ على الوضع القديم:** لم يتغير أي منطق قديم للمقاتلين بلا حواجز؛ `Fighter.update` صار غلافًا حول `updateCore`، و`attack` صار يستدعي `startSwing` ثم الضرر بنفس الترتيب السابق.

## 7. انحرافات عن التعليمات

- **تعديل إضافي في حركة `updateCore` (القرار 1 أعلاه):** نصّت المهمة على إعادة تسمية `update` إلى `updateCore` «بدون أي تغيير في منطقه عدا ما ذُكر في 1 و2». أُضيف استثناء الحركة عند وجود حاجز بين المقاتلين لأن الالتزام الحرفي يمنع المقاتل المعادي من الوصول إلى هامش ملامسة الجدار (`gap=16`) أصلًا (يقف على `gap=30` أو `gap=22`)، فيفشل شرط «الأحمر يمشي فيلامسه ويضربه» ويبقى الجمود حتى انتهاء عمر الجدار. هذا الاستثناء لا يغيّر أي سلوك بلا حاجز بين المقاتلين، وأرقام الوضع القديم مطابقة تمامًا.
- **لا انحرافات أخرى.** جميع الملفات والقيم والتوقيعات المطلوبة نُفذت كما وردت، ولم تُضف ميزات للسيف/الدرع (ما زالا خاملين)، ولا ذكاء للرسم، ولا أصوات.

## 8. الاختبارات

### الاختبارات الآلية (آخر تشغيل بعد اكتمال جميع الملفات)

- `node --check` على الملفات المعدلة (`config.js`, `items.js`, `world.js`, `itemart.js`, `projectile.js`, `fighter.js`, `game.js`, `tests/world.test.js`, `tests/combat.test.js`, `tests/simulate.js`) → نجح.
- `node tests/world.test.js` → **334 ناجح / 0 فاشل**، رمز خروج 0.
  - تغطي المجموعات الحالية الـ20 المعدلة: `ITEM_DEFS` بلا `hp` وقيم المتانة 2/4/3 أعداد صحيحة موجبة؛ `WorldItem` يبدأ `durability=def.durability` و`hitFlash=0`؛ `getBarrierBounds` يحمل `id` و`owner` و`durability` مع بقية الحدود.
  - اختبارات جديدة: `hit()` ينقص 1 من السيف (4→3→2) ومن الجدار (2→1) دون كسر حتى الضربة الأخيرة؛ `hitFlash` يُضبط على `0.12` ثم ينقص مع `update` ويستقر عند 0؛ `hitItem` بالكائن (hit=true, broken=false ثم by id مع broken=true) وبـ id غير موجود وبـ `null` وبالنص وبعنصر أجنبي؛ العنصر غير النشط: `hit()` تعيد `false` ولا تغيّر `durability` ولا `hitFlash`؛ الجدار ينكسر بعد ضربتين (`durability=0`, `state='despawning'`) ويُستبعد فورًا من `getBarrierBounds` ويُحذف بعد `0.3s`؛ `drawItemDurability` يرسم 2 نقطة للجدار (واحدة ممتلئة وواحدة فارغة بألوان `pips`) و4 للسيف (2/2) و3 للدرع (1 ممتلئة)، ولا يرسم شيئًا لـ `despawning` ولا `dead`؛ `drawItemArt` مع تشققات ووميض للجدار والسيف والدرع لا يرمي وكل `globalAlpha` ضمن `[0,1]`؛ الحتمية تشمل الآن `durability`/`maxDurability`/`hitFlash`.
- `node tests/combat.test.js` → **251 ناجح / 0 فاشل**، رمز خروج 0.
  - المجموعات المحدّثة: الجدار يبدأ متانة 2؛ قذيفتان من الأزرق على جدار أحمر: الأولى `durability=1` والثانية `durability=0` و`despawning` والثالثة تعبر وتصيب المقاتل خلفه (hp 90)؛ التصادم المسحي والجدار الملاصق والأقرب أولًا تستخدم المتانة 1/2؛ الحتمية والرسم تشمل عناصر المتانة والوميض والتشققات؛ المدخلات الفاسدة كما هي.
  - المجموعات المضافة:
    1. `testOwnProjectilesPassOwnBarriers`: `true`: قذيفة الأزرق تعبر جدار الأزرق وتصيب الأحمر (90) والجدار يبقى 2، وقذيفة الأحمر تصيب الجدار (المتانة 1). نسخة `false` (استبدال مؤكد): قذيفة الأزرق تصيب جداره (المتانة 1) ثم قذيفة الأحمر تصيبه (المتانة 0، despawning).
    2. `testOwnBarrierChargeAndBarrierBetween`: `barrierBetween` بالمعامل الرابع (3 معاملات يمنع؛ `ignoreOwner='blue'` يتجاهل جدار الأزرق فقط؛ `ignoreOwner=null` يمنع الكل)؛ الشحن مع جدار الفريق ينطلق عند `true`، ومع جدار الخصم لا ينطلق؛ نسخة `false` لا شحن مع أي جدار.
    3. `testBlockedBarrier`: وقوف عند `gap=14` و`blockedBarrier={id,owner}`؛ حد الهامش `gap=16` ملامسة و`16.01` ليست؛ جدار بعيد/خلفي → `null`؛ خصم ميت → `null`؛ الحالات `attack`/`hurt`/`charge`/`dead` → `null`؛ اتجاه اليسار يعطي نفس السلوك عند `right+14`.
    4. `testTryAttackBarrier`: جدار معادٍ → `id` و`state='attack'` و`attackCooldown=0.8` و`stateTimer=attackDuration` و`vx=0`؛ من `walk` يعمل؛ جدار الفريق → `null` بلا أثر؛ لا جدار → `null`؛ التبريد 0.3 → `null`؛ حالتا `attack`/`charge` → `null`؛ نسخة `attackBarriers=false` → `null`؛ `attack(opponent)` القديمة تضرب 8 وتضع `hurt` و`hurtDuration`.
    5. `testMiniWallBattle`: جدار أزرق بين الأزرق الثابت والأحمر؛ الأحمر يمشي، يتوقف عند `right+14`، يضرب ضربتين بفاصل `0.8 ± 0.05s` (القيمة الفعلية ~`0.800s`)، الجدار `durability=0` و`despawning` عند الضربة الثانية، لا عبور أثناء النشاط، يُحذف بعد `0.3s`، ثم يعود الأحمر يمشي (`state='walk'`, `x` أقل من موضع الكسر بأكثر من 5px).
- `node tests/simulate.js` → **48629 ناجح / 0 فاشل**، رمز خروج 0.
  - **الوضع القديم (`rangedEnabled=false`) مطابق تمامًا:**
    ```
    16.67ms: blue -> red -> blue; durations 12.07s, 12.07s, 12.07s
    33.33ms: blue -> red -> blue; durations 12.47s, 12.47s, 12.47s
    6.94ms: blue -> red -> blue; durations 12.12s, 12.12s, 12.12s
    50ms: blue -> red -> blue; durations 12.10s, 12.10s, 12.10s
    ```
    وبقيت تأكيدات 4/0 و13/12 ومدد 11.5–13s ومعايير المشي (`maxFootSeparation=52.879px, maxFootLift=12.738px, maxJointMove=3.409px, minLegDifference=8.054px, crossingTolerancePhases=0`) ناجحة كما هي.
  - **المخرجات المطبوعة للوضع الجديد (الافتراضي `rangedEnabled=true`)** كما هي من آخر تشغيل (لم تتغير عن المهمة 6 لأن الجولات القياسية بلا جدران):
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
    التأكيدات في الوضع الجديد مقتصرة حسب المطلوب على: عدم رمي استثناء (`tryFrame` يفشل عند أي خطأ)، بقاء كل قيم الصحة منتهية وضمن `[0,100]` في كل إطار وعند النهاية، وانتهاء كل جولة بفائز (`blue` أو `red`) خلال 40 ثانية. أزمنة الشحن/الإطلاق/الإصابة تُجمع وتُطبع فقط دون تأكيد.
  - **سيناريو الجدار (passOwn=true) — المطبوع حرفيًا:**
    ```
    Wall scenario (passOwn=true): placementTime=1.217s wallX=281.85370000000023 blueChargeX=201.85370000000023 blueChargeX+80=281.85370000000023; impacts=[blue->fighter@2.517s dur=2 state=resting hp=100/90, red->barrier@2.567s dur=1 state=resting hp=100/90]; break=melee@5.068s afterPlacement=3.851s state=despawning durability=0; crossed=false; winner=blue at 14.103s hp=12/0
    ```
    **زمن كسر الجدار وسببه (passOwn=true):** انكسر عند `5.068s` من بداية الجولة (أي بعد `3.851s` من وضعه) بسبب **ضربة الأحمر القريبة** (`melee`) وليس انتهاء العمر؛ `durability=0` والحالة `despawning`. قذيفة الأحمر ارتطمت بالجدار عند `2.567s` وأنزلت المتانة إلى 1، وقذيفة الأزرق عبرت جداره وصابت الأحمر عند `2.517s` (صحة الأحمر 90). لم يعبر أي مقاتل الجدار بينما كان نشطًا، والفائز `blue` بصحة `12/0` عند `14.103s`.
  - **سيناريو الجدار (passOwn=false، استبدال نصي مؤكد) — المطبوع حرفيًا:**
    ```
    Wall scenario (passOwn=false): placementTime=1.217s wallX=281.85370000000023 blueChargeX=201.85370000000023 blueChargeX+80=281.85370000000023; impacts=[blue->barrier@1.867s dur=1 state=resting hp=100/100, red->barrier@2.567s dur=0 state=despawning hp=100/100]; break=projectile@2.567s afterPlacement=1.350s state=despawning durability=0; crossed=false; winner=blue at 13.253s hp=4/0
    ```
    **زمن كسر الجدار وسببه (passOwn=false):** انكسر عند `2.567s` من بداية الجولة (بعد `1.350s` من وضعه) بسبب **القذيفتين** (`projectile`): قذيفة الأزرق أصابت جداره عند `1.867s` (المتانة 1) ثم قذيفة الأحمر أصابته عند `2.567s` (المتانة 0 و`despawning`)، وبقيت صحة الأحمر 100 عند ذلك. لم يعبر أحد الجدار النشط، والفائز `blue` بصحة `4/0` عند `13.253s`.
- `node tests/drawing.test.js` → **110 ناجح / 0 فاشل**، رمز خروج 0 (لم يُعدّل).
- `node tests/recognizer.test.js` → **167 ناجح / 0 فاشل**، رمز خروج 0؛ الدقة 120/120 = 100%، رفض الخربشات 193/200 = 96.5%، الزمن ~9.3ms/استدعاء (يتغير حسب الجهاز).
- لا اختبار آلي منفصل لـ `tests/items-gallery.html`؛ فُحص في المتصفح أدناه.

### التحقق في المتصفح (Chrome headless + CDP بأحداث ماوس حقيقية)

استُخدم خادم ملفات مؤقت على المنفذ 8777 وخادم Chrome بـ CDP، ثم حُذف الخادم والسكربت المؤقت وملف تعريف Chrome. **Console بلا أخطاء** في صفحة اللعبة وصفحة المعرض.

- **سيناريو الجدار (`index.html`):**
  - انتُظر حتى بدء الشحن (`blue.state='charge'` عند `blue.x≈203.99`)، ثم بعد `100ms` رُسم خط رأسي حقيقي بأحداث CDP عند `canvas x≈283.99` (`blue.x + 80`) من `y=170` إلى `270`. تعرّف عليه المتعرّف `wall` (`d=0.022, score=0.78, margin=0.86`)، ووُضع جدار `id=1, owner='blue', x≈283.99, y=380, maxDurability=2, durability=2, state='resting'`، والحبر بعد الخصم ~44.7.
  - **قبل الضربات (`task-7-wall-intact.png`):** `red.hp=100`, `wall.durability=2`, `spawnProgress≈1`, النقطتان ممتلئتان فوق الجدار، والمقاتلان في وضعية `charge` بكرتي شحن.
  - **قذيفة الأزرق تعبر جداره وتصيب الأحمر:** عند أول هبوط لصحة الأحمر `blue.x=261.99` (متوقف عند الجدار)، `red.hp=90, red.state='hurt'`، والقذيفة `id=1 blue state='impact' target='fighter'` عند `x≈580.85`، والجدار ما زال `durability=2`.
  - **قذيفة الأحمر تصيب الجدار (`task-7-wall-damaged.png`):** بعدها بإطار واحد تقريبًا: `wall.durability=1`, `wall.hitFlash=0.1033` (ما زال الوميض/الرجفة نشطين)، والقذيفة `id=2 red state='impact' target='barrier'` عند `x≈299.99`؛ اللقطة تُظهر الجدار أفتح/مومضًا مع تشقق ونقطة واحدة ممتلئة والأخرى فارغة.
  - **الأحمر يمشي إلى الجدار ويكسره (`task-7-wall-broken.png`):** الأحمر استأنف المشي بعد انتهاء `hurt` ووصل إلى `x≈306.03` (`wall.right + 14`)، وفي لقطة الكسر: `red.state='attack'`، `wall.durability=0`، `wall.state='despawning'`، `wall.despawnTimer=0`، `wall.hitFlash=0.12`، والتشققان ظاهران والجدار يتلاشى والنقاط مخفية. (لم يُسجَّل عبور أي مقاتل أثناء نشاط الجدار: `crossed=false`.)
  - بعد التلاشي استؤنف القتال بين مسافة 44px وانتهت الجولة بفوز `blue` بصحة `12/0` والطبقة ظاهرة. لا أخطاء Console.
- **`tests/items-gallery.html`:** العنوان «معرض العناصر»، لوحة `900×920`؛ **`task-7-gallery.png`** تُظهر قسم «المتانة» أسفل الأقسام السابقة: جدار 2/2 بنقطتين، جدار 1/2 مع تشققة ونقطة فارغة، جدار وميض ضربة بوميض أبيض/رجفة، سيف 4/4 وسيف 2/4، درع 3/3 ودرع 1/3. لا أخطاء Console.
- **اللعبة بدون `data/templates.js`:** بُني الطلب عمدًا بـ 404 لملف القوالب؛ `recognizer === null`، ومع ذلك استمرت اللعبة: الشحن والإطلاق حدثا (`projectiles` قذيفتان `blue` و`red` في حالة `flying`)، وبعد رسم إيماءة ماوس بـ CDP بقي `lastRecognition/lastPlacement/toast = null` و`world.items` فارغًا دون أخطاء JS. سجل الأخطاء الوحيد هو 404 المتوقع لـ `data/templates.js`، و`nonTemplateErrors=[]`.

## 9. مشاكل معروفة وأشياء تحتاج انتباه

- **استثناء الحركة مع الحاجز:** تعديل `updateCore` المذكور في الانحرافات ضروري لوصول المقاتل إلى هامش الملامسة `gap=14`؛ أي تعديل مستقبلي على ترتيب فحوص `attackRange`/`stopDistance` يجب أن يحافظ على هذا السلوك.
- **مهاجمة جدار مكسور في نفس الإطار:** إذا كسر المقاتل الأول الجدار في إطار، قد يكون `second.blockedBarrier` ما زال يشير إلى الجدار القديم في نفس الإطار (لأن `blockedBarrier` حُسب في `update` قبل الحلقة) فيستدعي `startSwing()` ويبدأ `attackCooldown=0.8` بينما `world.hitItem(id)` يعيد `{hit:false,broken:false}` لأن الجدار أصبح `despawning`. هذا مقبول حسب ملاحظة المهمة («قد يضرب الثاني الهواء مرة واحدة») لكنه يعني أن الثاني قد يفقد دورة هجوم على الخصم إن كسر الخصم الجدار قبله في نفس الإطار.
- **الجدار بين المقاتلين يمنع القتال القريب حتى لو كان قريبًا من أحدهما:** `barrierBetween` تعتمد `barrier.centerX` ضمن المجال؛ هذا مقصود ويضمن عدم الضرب عبر الجدار، لكنه يعني أن المقاتل صاحب الجدار أيضًا لا يستطيع ضرب الخصم عبر جداره (فقط شحنه وقذائفه تعبر).
- **بعد انكسار الجدار يتوقف المقاتلان غالبًا على مسافة 44px:** لأن كلًا منهما توقف عند `gap=14` من جهة الجدار، وعند اختفائه تصبح المسافة 44 < `attackRange=60` فيبدآن القتال القريب مباشرة دون مشي؛ هذا متسق مع اللعبة (الهجوم القريب يبدأ ضمن 60) لكنه يعني أن «استئناف المشي بعد التلاشي» لا يظهر في السيناريو الكامل ذي المقاتلين المتحركين، بل في المحاكاة المصغرة (الخصم الثابت) التي تغطيه.
- **الحاجز المتلاشي لا يحمي:** بعد `durability=0` تصبح الحالة `despawning` و`isActive()` خطأ فورًا، فلا يصد قذائف ولا يوقف مشيًا أثناء تلاشيه البصري (0.3s). مقصود لمنع الحجب الوهمي.
- **نقاط المتانة ترسم للعناصر غير النشطة بصريًا أثناء السقوط:** `drawItemDurability` ترسم للعنصر `falling`/`resting` فقط وتتجاهل `despawning`/`dead`؛ السيف/الدرع الساقطان يحملان نقاطهما فوقهما أثناء السقوط (لا يوجد التقاط بعد).
- **الوميض الأبيض على السيف/الدرع:** أُضيف كجزء من `drawItemArt` رغم أن السيف/الدرع لا يُضربان في اللعبة الحالية (فقط في الاختبارات/المعرض)، لأن المهمة طلبت الوميض لكل عنصر حسب `hitFlash`.
- **قيم `hitFlash` دقيقة جدًا في الالتقاط:** مدة الوميض 0.12s؛ في المتصفح التُقط الضرر عند `hitFlash≈0.103s` والكسر عند `0.12s` مباشرة بعد الضربة. أي اختبار متصفح مستقبلي يعتمد على رؤية الوميض يجب أن يستطلع بسرعة مماثلة.
- **`CONFIG` مجمّد:** لا يمكن تبديل `ownProjectilesPassOwnBarriers` أو `attackBarriers` وقت التشغيل؛ التبديل للاختبارات فقط عبر نسخة نصية من `config.js` كما هو مطبق.

## 10. اقتراحات للمهمة التالية

- **توازن الجدار الآن:** ضربتان تبدوان مناسبين لمنع الجمود: في السيناريو الكامل مع `passOwn=true` بقي الجدار نحو `3.85s` من وضعه (قذيفة الخصم أنزلته إلى 1 ثم لكمة واحدة كسرته)، أي أنه حجب قذيفة واحدة عن صاحبه وأعطى غطاءً قصيرًا ثم اختفى؛ لم يعد يسبب جمودًا لثوانٍ طويلة. مع `passOwn=false` ينكسر فورًا بقذيفتين (~1.35s من وضعه) وهو أقصر لكنه منطقي لأنه يصد القذيفتين معًا. الربط بين عمر الجدار (8s) وقوة لكمته (نقطتان) يجعل العمر الأقصى نادرًا؛ إن أردت جدرانًا أطول عمرًا في مهمة لاحقة يمكن رفع `durability` أو إبطاء لكمة الجدار دون تغيير عمره.
- **السيف والدرع (المهمة 8):** `durability` جاهز (4 و3) و`hit()`/`hitItem()` يعملان عليهما ويخفضان المتانة نقطة لكل ضربة؛ عند تحويلهما إلى تجهيزات يمكن إعادة استخدام `hitFlash` والتشققات/النقاط أو تخصيص رسم لكل نوع داخل `itemart.js`.
- **تحسين بصري للتشققات:** التشققات الحالية خطوط داكنة رفيعة قد تكون خفيفة على خلفية داكنة؛ يمكن إضافة حد فاتح رفيع أو زيادة سمكها قليلًا دون تغيير المنطق.
- **لحظة كسر الجدار:** يمكن إضافة وميض/شرارة أو أثر انكسار مخصص (مثل قطع صغيرة) في `itemart.js` عند `state==='despawning'` و`durability===0` لتمييز الكسر عن انتهاء العمر.
- **إن أردت أن يضرب المقاتل الجدار فور ملامسته بدل انتظار انتهاء `attack`:** حاليًا يبدأ `tryAttackBarrier` هجومًا كاملًا (0.22s) ثم ينتظر `attackCooldown` 0.8s للضربة الثانية؛ هذا ما يجعل الفاصل 0.8s في المحاكاة المصغرة ومتوافق مع إيقاع الهجوم القريب. لا تغيّره إلا إذا طُلب إيقاع مختلف.
