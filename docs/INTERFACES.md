# واجهات المشروع (INTERFACES)

مرجع مبني من الكود الفعلي في ملفات JavaScript الجذرية (وليس من التقارير). إن اختلف أي تقرير عن هذا الملف فالكود هو المرجع.
كل الأسماء هنا عامة داخل سياق سكربتات الصفحة (لا توجد modules/import/export).

## 1. الثوابت والبيانات العامة

| الاسم | التوقيع / الشكل | الوصف |
|---|---|---|
| `CONFIG` | `const CONFIG = Object.freeze({...})` | كل إعدادات اللعب والرسم والألوان والتخطيط؛ مجمّد ولا يُعدّل وقت التشغيل. |
| `ITEM_DEFS` | `const ITEM_DEFS = Object.freeze({ wall, sword, shield })` | تعريفات العناصر كبيانات: type, displayName, kind, cost, cooldown, lifetime, maxActive, width, height, durability. |
| `GESTURE_TEMPLATES` | `const GESTURE_TEMPLATES = { meta, canvas?, samples: [{label, strokes}] }` | قوالب المتعرّف المحمّلة من `data/templates.js`؛ samples تحتوي strokes بصيغة نقاط `[x,y]`. |
| `STICK_JOINT_NAMES` | `const STICK_JOINT_NAMES = Object.freeze([...])` | أسماء المفاصل الـ13: head, neck, hip, frontShoulder … backFoot. |

## 2. config.js

- `CONFIG`: انظر قسم CONFIG في الأسفل. الملف لا يعرّف دوالًا أو أصنافًا.

## 3. items.js

- `ITEM_DEFS`: بيانات العناصر الثلاثة `wall` (barrier durability=2), `sword` (equipment slot=weapon durability=4 effects={meleeDamageBonus:6, meleeRangeBonus:16}), `shield` (equipment slot=offhand durability=3 effects={absorbHits:true}). لا منطق في هذا الملف. مسار `kind:'pickup'` يبقى مدعومًا في `world.js` دون تعريف حالي.

## 4. stickman.js

- `computeStickPose`: `computeStickPose(fighter)` -> `{ head, neck, hip, frontShoulder, frontElbow, frontHand, backShoulder, backElbow, backHand, frontKnee, frontFoot, backKnee, backFoot, alpha, color, lying }`. يحسب وضعية العصا المحلية من حالة المقاتل دون تعديله؛ النقاط في فضاء محلي (x موجب باتجاه facing، y موجب للأعلى) والقدم على y=0.
- `drawStickFigure`: `drawStickFigure(ctx, fighter)` -> `void`. يرسم المقاتل على canvas ويخزن نسخة الإحداثيات النهائية في `fighter.pose` (مفاتيح `STICK_JOINT_NAMES` بإحداثيات canvas)، ويرسم تشخيص `drawStickDebug` إن كان `CONFIG.debug.showSkeleton`.

## 5. fighter.js — الصنف `Fighter`

| العضو | التوقيع | الوصف |
|---|---|---|
| `Fighter` | `new Fighter({ x, y, color, facing, side = null })` | ينشئ مقاتلًا تلقائيًا: `hp=CONFIG.fighter.maxHp`, `state='idle'`, `rangedCooldown=CONFIG.combat.rangedInitialDelay`, `attackCooldown=0`, `blockedBarrier=null`, `shotRequest=null`, ومؤقتات `stateTimer, animTime, walkPhase, deadTimer` و`pose={}`، و`equipment={weapon:null, offhand:null}` و`equipmentEvents=[]`. |
| getter | `fighter.attackProgress` / `hurtProgress` / `chargeProgress` -> number 0..1 | تقدّم الحالة الحالية (0 خارج الحالة). |
| static | `Fighter.barrierBetween(xA, xB, env, ignoreOwner = null)` -> boolean | هل يوجد حاجز نشط في `env.barriers` بين الموضعين (مع تجاهل مالك اختياري)؟ |
| method | `findContactBarrier(opponent, env)` -> `{ id, owner } \| null` | أقرب حاجز أمام المقاتل ضمن هامش الملامسة `fighterHalfWidth + barrierContactTolerance` باتجاه الخصم. |
| method | `startCharge()` -> void | يبدأ الشحن: `state='charge'`, `stateTimer=chargeDuration`, `vx=0`, `rangedCooldown=rangedCooldown`. |
| method | `consumeShot()` -> `shot \| null` | يعيد طلب الإطلاق المعلّق ويصفّره. شكل shot: `{ side, x, prevX, y, dir, damage }`. |
| method | `update(dt, opponent, env = null)` -> void | يحدّث الحركة/الحالة ثم يحسب `blockedBarrier` عند إمكانية الهجوم. |
| method | `updateCore(dt, opponent, env = null)` -> void | منطق الحركة والتبريد والشحن والتهجّم الأساسي (يُستدعى من update). |
| method | `tryAttack(opponent, env = null)` -> void | يهاجم قريبًا إن كانت الحالة idle/walk والمسافة < `attackRange` ولا حاجز بين المقاتلين ولا تبريد. |
| method | `attack(opponent)` -> void | ينفّذ `startSwing()` ثم `opponent.takeDamage(getAttackDamage(), {source:'melee'})` ثم `useWeapon()`. |
| method | `startSwing()` -> void | يبدأ حالة الهجوم القريب ويضبط `attackCooldown`. |
| method | `tryAttackBarrier()` -> `id \| null` | يضرب الحاجز المعادي الملامس (`blockedBarrier`) إن سمح `CONFIG.combat.attackBarriers` وكان جاهزًا؛ يعيد id الحاجز. |
| method | `takeDamage(amount, meta = {})` -> `{ absorbed, dealt }` | إن كان الدرع فعّالًا يمتص الضربة (متانة -1، لا تغيير في hp/state) ويعيد `absorbed:true, dealt:0`؛ وإلا ينقص الصحة كما قبل ويعيد الضرر الفعلي. الموت يفرّغ الخانتين بلا أحداث. |
| method | `equip(def)` -> boolean | False إن كان المقاتل ميتًا أو `def.slot` غير معروف؛ وإلا يضع/يجدد الخانة بمتانة كاملة وعمر 0 ويضيف حدث equip. |
| method | `getAttackRange()` -> number | `CONFIG.fighter.attackRange` + `effects.meleeRangeBonus` لسيف فعّال (متانة > 0). |
| method | `getAttackDamage()` -> number | `CONFIG.fighter.attackDamage` + `effects.meleeDamageBonus` لسيف فعّال. |
| method | `updateEquipment(dt)` -> void | يزيد عمر كل تجهيز ويخفض وميضه، ويُفرّغ الخانة عند انتهاء العمر أو المتانة بحدث end. يُستدعى في بداية `update`. |
| method | `drainEquipmentEvents()` -> array | يعيد أحداث التجهيز المتراكمة ويفرّغها. الأشكال: `{type:'equip',slot,itemType,durability,refreshed}`, `{type:'absorb',slot,itemType,durability,broken,source}`, `{type:'use',slot,itemType,durability,broken}`, `{type:'end',slot,itemType,reason}`. |
| method | `getEquipmentInfo()` -> `{ weapon, offhand }` | كل خانة null أو `{type,durability,maxDurability,remaining}` حيث remaining بالثواني. |

خاصية `side` هي `'blue' | 'red' | null`؛ `state` إحدى `idle | walk | attack | hurt | dead | charge`؛ `blockedBarrier` هو `{id, owner} | null`.

## 6. drawing.js — الصنف `DrawingInput`

| العضو | التوقيع | الوصف |
|---|---|---|
| `DrawingInput` | `new DrawingInput(canvas, options = {})` | يربط أحداث pointer على canvas ويهيّئ `owner`, `enabled=true`, `onGesture=null`, `clock=0`, `current={strokes:[]}`, `activeStroke=null`, `activePointerId=null`, `gestureTimer=null`, `fading=[]`, `lastGesture=null`, `lastRejected=null`, `gestureCount=0`. |
| method | `setEnabled(value)` -> void | تفعيل/تعطيل الرسم؛ عند التعطيل يلغي الضربة النشطة والجارية. |
| method | `toCanvasPoint(event)` -> `{x, y}` | يحوّل إحداثيات المؤشر من عنصر الصفحة إلى إحداثيات canvas الداخلية مع القص للحدود. |
| method | `onPointerDown(event)` / `onPointerMove(event)` / `onPointerUp(event)` / `onPointerCancel(event)` -> void | معالجات pointer؛ تجمع نقاط الضربة `{x,y,t}` وتضيف الضربة عند رفع المؤشر إن كان طولها >= `minStrokeLength`. |
| method | `cancelActiveStroke()` -> void | يحرر التقاط المؤشر ويصفّر الضربة النشطة. |
| method | `isGestureActive()` -> boolean | صحيح أثناء وجود ضربة قيد الرسم (`activePointerId !== null`) أو ضربات تنتظر اكتمال الإيماءة، وبشرط `enabled`. |
| method | `update(dt)` -> void | يزيد `clock`، يشغّل مؤقت `gestureTimeout` لإكمال الإيماءة، ويحدّث عمر الإيماءات المتلاشية. |
| method | `completeGesture()` -> void | يبني الإيماءة من الضربات الحالية، يرفض الصغيرة (`too_small`) أو يستدعي `onGesture(gesture)`. |
| method | `clear()` -> void | يلغي كل الضربات النشطة والجارية والمتلاشية. |
| method | `traceStroke(ctx, stroke)` -> void | يرسم مسار ضربة واحدة على ctx. |
| method | `render(ctx)` -> void | يرسم الضربات المتلاشية والحالية والنشطة. |
| method | `renderDebug(ctx)` -> void | يرسم نص التشخيص وحدود آخر إيماءة. |
| method | `destroy()` -> void | يزيل مستمعي pointer من canvas. |

## 7. ink.js — الصنف `Ink`

- `drawInkBar`: `drawInkBar(ctx, ink, bar)` -> void. يرسم شريط حبر (خلفية/تعبئة/نص) عند `bar.x/bar.y`; يستخدمه `Ink.render` مع `CONFIG.ink.bar` و`Renderer` لشريط الخصم مع `CONFIG.ink.enemyBar`.

| العضو | التوقيع | الوصف |
|---|---|---|
| `Ink` | `new Ink()` | يهيّئ `max=CONFIG.ink.max`, `value=CONFIG.ink.startValue`, `lowFlashTimer=0`. |
| getter | `ink.fraction` -> number 0..1 | نسبة الحبر الحالية. |
| method | `update(dt)` -> void | يجدد الحبر بمعدل `regenPerSecond` ويخفض مؤقت الوميض. |
| method | `canSpend(cost)` -> boolean | هل الحبر يكفي للتكلفة؟ |
| method | `spend(cost)` -> boolean | يخصم التكلفة إن أمكن وإلا يعيد false. |
| method | `flashLow()` -> void | يفعّل وميض نقص الحبر لمدة `lowFlashDuration`. |
| method | `reset()` -> void | يعيد الحبر إلى `startValue` ويصفّر الوميض. |
| method | `render(ctx)` -> void | يرسم شريط الحبر وقيمته. |

## 8. itemart.js (رسم العناصر والقذائف فقط، بلا منطق)

- `drawItemArt`: `drawItemArt(ctx, item, scale, alpha)` -> void. يرسم جدارًا/سيفًا/درعًا/شكلًا احتياطيًا مع التشققات والوميض والرجفة حسب `item`.
- `drawItemDurability`: `drawItemDurability(ctx, item, alpha)` -> void. يرسم نقاط المتانة (`CONFIG.world.pips`) فوق العنصر النشط غير المتلاشي.
- `drawItemIcon`: `drawItemIcon(ctx, type, x, y, size, color = '#e2e8f0')` -> void. يرسم أيقونة صغيرة للعنصر؛ اللون الافتراضي يناسب الشرائح الداكنة، وصف التجهيز يمرّر `CONFIG.equipment.hud.iconColor`.
- `drawEquipment`: `drawEquipment(ctx, fighter)` -> void. يرسم السيف من `pose.frontHand` باتجاه الساعد والدرع عند `pose.backHand`؛ لا يرسم شيئًا لمقاتل ميت أو بلا تجهيز أو بلا pose.
- `drawEquipmentHud`: `drawEquipmentHud(ctx, fighter)` -> void. فوق شريط الصحة يرسم أيقونة كل تجهيز ونقاط متانته وشريط عمره.
- `strokeSegment`: `strokeSegment(ctx, from, to)` -> void. مساعد يرسم خطًا بين نقطتين (يستخدمه رسم التجهيزات).
- `projectileColor`: `projectileColor(side)` -> string. لون القذيفة/الشحنة من `CONFIG.colors[side]` مع لون احتياطي.
- `drawChargeOrb`: `drawChargeOrb(ctx, fighter)` -> void. يرسم كرة الشحن عند يد المقاتل الأمامية أثناء `state === 'charge'`.
- `drawProjectileArt`: `drawProjectileArt(ctx, projectile)` -> void. يرسم قذيفة طائرة بذيل وشفق، أو حلقة ارتطام في حالة `impact`.

## 9. world.js — `WorldItem` و`ItemWorld`

### `WorldItem`

| العضو | التوقيع | الوصف |
|---|---|---|
| `WorldItem` | `new WorldItem(id, def, owner, x, y, state)` | عنصر عالم من تعريف `def`؛ ينسخ `type, kind, width, height, durability, maxDurability, lifetime` ويهيّئ `vy=0, hitFlash=0, age=0, spawnProgress=0, despawnTimer=0`. |
| method | `getBounds()` -> `{ left, right, top, bottom, centerX, centerY }` | حدود العنصر حول `y` (الحافة السفلية). |
| method | `isActive()` -> boolean | صحيح في `falling` أو `resting` فقط. |
| method | `remainingLife()` -> number | العمر المتبقي بالثواني (>=0). |
| method | `despawn()` -> void | يبدأ التلاشي إن كان نشطًا (`state='despawning'`, `despawnTimer=0`). |
| method | `hit()` -> boolean | ينقص المتانة بواحد ويضبط `hitFlash`؛ إن وصلت 0 يبدأ `despawn`؛ يعيد false إن لم يكن نشطًا. |
| method | `update(dt)` -> void | يحدّث العمر، الوميض، السقوط بالجاذبية، انتهاء العمر، والتلاشي حتى `dead`. |
| method | `getAlpha()` -> number | شفافية الرسم حسب الحالة/الوميض/التلاشي. |
| method | `getScale()` -> number | مقياس ظهور سلس من 0 إلى 1. |

### `ItemWorld`

| العضو | التوقيع | الوصف |
|---|---|---|
| `ItemWorld` | `new ItemWorld()` | يهيّئ `items=[]`, `cooldowns={}`, `nextId=1`. |
| method | `update(dt)` -> void | يحدّث العناصر والتبريدات ويحذف العناصر `dead`. |
| method | `render(ctx)` -> void | يرسم العناصر مع متانتها. |
| method | `renderChips(ctx, ink, owner)` -> void | يرسم شرائح العناصر وتكلفتها وتخفيضها بالتبريد/الحبر. |
| method | `getActive(type = null, owner = null)` -> `WorldItem[]` | العناصر النشطة مع تصفية اختيارية بالنوع/المالك. |
| method | `hitItem(itemOrId)` -> `{ hit: boolean, broken: boolean }` | يضرب العنصر بكائن أو id؛ broken صحيح إن كُسر في هذه الضربة. |
| method | `getBarrierBounds()` -> `Bounds[]` | حدود الحواجز النشطة مع `{id, owner, durability, ...getBounds()}`. |
| method | `cooldownRemaining(owner, type)` -> number | الثواني المتبقية من تبريد عنصر لدى مالك. |
| method | `clear()` -> void | يفرّغ العناصر والتبريدات. |
| method | `tryPlace(request)` -> `{ ok, reason, item, def, equipped }` | يحاول إنشاء عنصر من `{label, gesture, owner, ink, fighters}`. للعناصر `kind:'equipment'` يبحث عن مقاتل حي بالجهة (`no_target` إن لم يوجد) ويجهّزه بلا WorldItem ويعيد `equipped:true`. باقي الأنواع كما قبل مع `equipped:false`. |

## 10. projectile.js — `Projectile` و`ProjectileSystem`

### `Projectile`

- `Projectile`: `new Projectile({ id, side, x, prevX, y, dir, speed, radius, damage })`. يحفظ الخصائص نفسها ويضيف `age=0`, `state='flying' | 'impact' | 'dead'`, `impactAge=0`, `impactTarget=null | 'fighter' | 'barrier'`, `impactX=x`.

### `ProjectileSystem`

| العضو | التوقيع | الوصف |
|---|---|---|
| `ProjectileSystem` | `new ProjectileSystem()` | يهيّئ `projectiles=[]`, `nextId=1`. |
| method | `spawn(request)` -> `Projectile \| null` | يتحقق من `{side,x,prevX,y,dir,damage}` ويضيف قذيفة بسرعة/نصف قطر من CONFIG. |
| method | `update(dt, ctx)` -> `Impact[]` | يحرّك القذائف الطائرة مع تصادم كاسح مع الحواجز والمقاتلين، يطبّق الضرر/الـhit، يدير عمر الارتطام والحدود، ويحذف الميت. `ctx = { fighters, world }`. يعيد لكل ارتطام في هذا التحديث `{ projectileId, side, target:'fighter'\|'barrier', targetId, x, damage, broken }`؛ `targetId` جهة المقاتل أو id العنصر، و`damage=0` للحاجز، و`broken` من `world.hitItem`، و`absorbed` صحيح إن امتص درع المقاتل الضربة. |
| method | `render(ctx)` -> void | يرسم كل القذائف عبر `drawProjectileArt`. |
| method | `clear()` -> void | يفرّغ القذائف. |
| method | `active()` -> `Projectile[]` | القذائف في حالة `flying`. |

## 11. recognizer.js

| الاسم | التوقيع | الوصف |
|---|---|---|
| `flattenStrokes` | `flattenStrokes(strokes)` -> `[{x,y,strokeId}]` | يسلّط ضربات `{x,y,t}` أو `[x,y]` إلى قائمة مسطحة؛ يرمي على بيانات غير صالحة. |
| `resampleCloud` | `resampleCloud(points, n)` -> `points \| null` | يعيد أخذ عينات متساوية المسافة على طول كل ضربة إلى n نقطة؛ null لمسار صفري. |
| `normalizeCloud` | `normalizeCloud(points)` -> `points \| null` | يوحّد المقياس (أكبر بُعد=1) ويوسّط النقط حول (0,0). |
| `preparePoints` | `preparePoints(strokes, n)` -> `points \| null` | يجمع flatten+resample+normalize ويعيد null لأي خطأ. |
| `cloudDistance` | `cloudDistance(a, b, start)` -> number | مسافة السحابة الجشعة $P من فهرس بداية بمعاملات ترجيح 1-k/n. |
| `pointCloudDistance` | `pointCloudDistance(a, b, n, epsilon)` -> number | أدنى مسافة على فهارس البداية بخطوة `floor(n^(1-epsilon))` مقسومة على مجموع الأوزان. |
| `GestureRecognizer` | `new GestureRecognizer(samples = [], options = {})` | يبني قوالب صالحة من `samples` (أشكال `{label, strokes}`) ويحفظ `settings`, `templates`, `skipped`, `templateCount`, `labels`. |
| method | `refreshIndex()` -> void | يعيد حساب `templateCount` و`labels` المرتبة. |
| method | `addSample(label, strokes)` -> boolean | يضيف قالبًا جديدًا بعد trimming والتحقق. |
| method | `emptyResult()` -> result | نتيجة فارغة بالشكل الموضح أدناه. |
| method | `recognize(gesture)` -> result | يتعرف على `gesture.strokes` ويعيد أفضل تسمية/رفض مع المسافات والهامش. |
| method | `emptyResultWithReason(reason)` -> result | نتيجة فارغة بسبب محدد. |
| `computeStats` | `computeStats(values)` -> `{ min, median, p90, max }` | إحصاءات رقمية مع p90 بالاستيفاء الخطي. |
| `evaluateLeaveOneOut` | `evaluateLeaveOneOut(samples, options = {})` -> report | تقييم leave-one-out يعيد تقريرًا كائنًا: total, correct, wrong, rejected, rejectedByReason, perLabel, confusion, distanceStats, suggestion{warning?}. |

## 12. rng.js — الصنف `Rng`

| العضو | التوقيع | الوصف |
|---|---|---|
| `Rng` | `new Rng(seed = 0)` | مولّد mulberry32 حتمي؛ `state` عدد صحيح 32 بت غير سالب. |
| method | `next()` -> number | رقم في `[0,1)`. |
| method | `int(n)` -> number | عدد صحيح في `[0,n)` (0 لـ n غير صالحة). |
| method | `range(a, b)` -> number | عدد في `[a,b)` = `a + (b-a)*next()`. |
| method | `pick(array)` -> any | عنصر عشوائي من المصفوفة أو `undefined` إن كانت فارغة. |
| method | `chance(p)` -> boolean | `next() < p`. |
| method | `getState()` -> number | الحالة الحالية (32 بت). |
| method | `setState(n)` -> void | يعيد ضبط الحالة. |
| static | `Rng.fromState(n)` -> `Rng` | ينشئ Rng بحالة محفوظة لاستئناف التسلسل نفسه. |

## 13. simulation.js — `Simulation` و`FixedStepper`

### `Simulation`

الحقول: `fighters {blue, red}`، `world` (ItemWorld)، `projectiles` (ProjectileSystem)، `inks {blue, red}` (Ink مستقل لكل جهة)، `rng`، `seed`، `phase` (`'running'|'ended'`)، `winner` (`null|'blue'|'red'`)، `firstStriker`، `roundNumber`، `time` (ثواني الخطوات المنفّذة أثناء running فقط)، `tick` (عددها)، `lastEvents`.

| العضو | التوقيع | الوصف |
|---|---|---|
| `Simulation` | `new Simulation({ seed = CONFIG.sim.seed, firstStriker = 'blue' } = {})` | ينشئ الكائنات ثم `startRound(firstStriker)`. `roundNumber` يبدأ 0 ثم يصبح 1. |
| method | `startRound(firstStriker = this.firstStriker)` -> void | يعيد إنشاء المقاتلين، يفرّغ العالم والقذائف، يعيد ضبط الحبر لكل جهة، `phase='running'`، `winner=null`، `time=0`، `tick=0`، `roundNumber += 1`، يبقي Rng متسلسلًا، ويضيف `round_start` معلّقًا لأول `step`. |
| method | `applyCommand(cmd, events)` -> void | يطبّق أمر `place` عبر `world.tryPlace` ويضيف `place_result`، أو يضيف `command_rejected` (`invalid_command`/`unknown_command`) دون استثناءات. |
| method | `step(dt, commands = [])` -> `Event[]` | ينفذ الترتيب الإلزامي: الأوامر (أو رفض `round_over`) ← env ← التقاط hp/state ← `blue.update` ثم `red.update` (حتى بعد النهاية) ← إن لم تكن running يعيد بلا time/tick ← `inks.blue.update`, `inks.red.update`, `world.update` ← `consumeShot/spawn/shot_fired` ← `projectiles.update` والأحداث ← الضربات القريبة ← `tryAttackBarrier/hitItem` ← أحداث الحالة ← تحويل `drainEquipmentEvents` للجهتين إلى أحداث `equipment_*` ← فحص الموت و`round_end` ← `time += dt`, `tick += 1`. يعيد المصفوفة ويخزّنها في `lastEvents`. أحداث التجهيز: `equipment_equip {side,slot,itemType,durability,refreshed}`, `equipment_absorb {side,slot:'offhand',itemType,durability,broken,source}`, `equipment_use {side,slot:'weapon',itemType,durability,broken}`, `equipment_end {side,slot,itemType,reason}`. `place_result` يحمل أيضًا `equipped`، و`projectile_hit` يحمل `absorbed`. |
| method | `getView(side)` -> object | نسخة JSON-آمنة للقراءة فقط: `{ side, time, tick, phase, winner, self, enemy, items, projectiles, ink, cooldowns, itemDefs, config }`؛ `self`/`enemy` يحملان `equipment`، و`itemDefs` يحمل `slot`، و`config = { projectileSpeed, projectileRadius }` (نسخة للقراءة فقط). تعديلها لا يؤثر على المحاكاة. |
| method | `snapshot()` -> object | نسخة JSON-آمنة كاملة: الحالة، المقاتلين، العناصر، القذائف، الحبر للجهتين، التبريدات، `rngState`. |
| method | `digest()` -> string | 16 خانة hex = FNV-1a 32بت على سلسلة الحالة المقربة (x,y,hp,state للمقاتلين، تجهيزاتهم حين توجد، العناصر، القذائف، الحبر للجهتين، phase, winner, tick) مع FNV-1a ثانية على سلسلة مختلفة. |

### `FixedStepper`

| العضو | التوقيع | الوصف |
|---|---|---|
| `FixedStepper` | `new FixedStepper(sim, step, maxSteps = CONFIG.sim.maxStepsPerFrame)` | مراكم خطوة ثابتة؛ `step` بالثواني، و`SCALE = 1e9` ثابت الصنف للعدّ الصحيح بوحدات الخطوة. |
| field | `accumulator` -> number | عدّاد صحيح بوحدات `1/SCALE` من الخطوة. |
| field | `pendingCommands` -> array | أوامر لم تُنفَّذ بعد (تُطبَّق في أول خطوة تالية فقط). |
| method | `advance(frameDt, commands = [], onStep = null)` -> `{ steps, events }` | يقصّ `frameDt` بـ `CONFIG.sim.maxFrameTime`، يراكمه، وينفّذ `sim.step(step, cmds)` حتى `maxSteps`. الأوامر في أول خطوة من الدفعة فقط وتبقى معلقة إن لم تُنفَّذ خطوة. `onStep(step, cmds)` اختياري يُستدعى قبل كل `sim.step` (يستخدمه `Recorder`). |

## 14. replay.js — `Recorder` و`Replayer`

| العضو | التوقيع | الوصف |
|---|---|---|
| `Recorder` | `new Recorder(sim)` | يهيّئ `steps=[]` ويربط المحاكاة. |
| method | `record(dt, commands = [])` -> void | يحفظ `[dt, نسخة JSON من الأوامر بدون meta]`؛ يجب استدعاؤه قبل كل `sim.step`. |
| method | `toJSON()` -> object | يعيد `{ version:1, seed, firstStriker, roundNumber, configHash, steps }`؛ `configHash = Recorder.configHash()`. |
| static | `Recorder.configHash()` -> string | FNV-1a 32بت (8 hex) لـ `JSON.stringify(CONFIG)` عبر `Simulation._fnv1a`. |
| `Replayer` | static `Replayer.replay(recording, { onStep } = {})` -> `{ digest, steps, finalSnapshot }` | يتحقق من `configHash` ويرمي خطأ واضحًا عند الاختلاف، ينشئ Simulation بنفس `seed/firstStriker`، يشغّل الخطوات، يستدعي `onStep(i, sim, events)`، ويعيد البصمة الختامية وعدد الخطوات وآخر Snapshot. |

## 15. controllers.js

| العضو | التوقيع | الوصف |
|---|---|---|
| `PlayerController` | `new PlayerController(side)`؛ `update(dt, view)` -> void؛ `drainCommands()` -> array | أساس المتحكم: `side`، لا أوامر افتراضيًا. |
| `NullController` | `new NullController(side)` | يرث PlayerController ولا يصدر أي أمر. |
| `ScriptedController` | `new ScriptedController(side, script = [])` | `script` مصفوفة `{ at: ثوانٍ (view.time), command }`؛ يصدر كل أمر مرة واحدة عند أول `update` فيه `view.time >= at`. الحقول: `issued`, `commands`. |
| `HumanDrawController` | `new HumanDrawController(side, { drawing, recognizer, onRecognized } = {})` | يربط `drawing.onGesture`؛ عند الإيماءة: `result = recognizer.recognize(gesture)` أو لا شيء إن كان `recognizer` فارغًا، يخزّن `lastRecognition`، ينادي `onRecognized(result, gesture)`، وإن قُبلت يضيف `{ type:'place', side, item: result.label, x: bounds.centerX, y: bounds.centerY, meta:{ recognition: result, bounds: bounds } }`. |
| method | `HumanDrawController.handleGesture(gesture)` -> void | معالج `onGesture` أعلاه. |
| method | `HumanDrawController.drainCommands()` -> array | يفرّغ طابور الأوامر ويعيده. |

### ai.js — الصنف `AiController`

`AiController` يرث `PlayerController`، لا يستخدم `Math.random`/`Date`/`performance.now`، ولا يقرأ إلا `view` و`CONFIG` و`ITEM_DEFS` و`Rng` الخاص به.

| العضو | التوقيع | الوصف |
|---|---|---|
| `AiController` | `new AiController(side, { difficulty = CONFIG.ai.difficulty, seed = CONFIG.sim.seed, params = null } = {})` | يختار مستوى من `CONFIG.ai.levels` (المجهول يعود إلى `normal`)، يدمج `params` فوقه، وينشئ `rng = new Rng(seed*2654435761 + (side==='blue'?1:2))`، ثم `_resetState()`. الحقول العامة: `side`, `difficulty`, `params`, `rng`, `commands`, `now`, `lastTick`, `openingDone`, `openingAt`. |
| method | `update(dt, view)` -> void | يزيد `now` بـ`dt` (ويعيد الضبط عند `view.tick === 0` أو تراجع `tick`)؛ يقرأ `view` فقط ويحدّث تتبّع تهديدات الشحن والقذائف (بمفاتيح id)، ثم يجرّب: (1) التجهيز الافتتاحي عند `openingAt`، (2) الدفاع عند `due` بأمر جدار أو درع حسب الأوزان والتبريد والحبر و`reserve`، (3) ردّ الضربة القريبة بسيف/درع عند نافذة تنبيه الضربة كل `meleeDecisionCooldown`. يدفع الأوامر إلى `commands`. |
| method | `drainCommands()` -> array | يفرّغ `commands` ويعيده. |
| internal | `_resetState()` | تصفير التتبّع و`openingAt = rng.range(openingWindow[0], openingWindow[1])`. |

## 16. renderer.js

| العضو | التوقيع | الوصف |
|---|---|---|
| `drawBackground` | `drawBackground(ctx)` -> void | يرسم الخلفية والأرضية وخطها من `CONFIG.canvas`. |
| `drawHealthBar` | `drawHealthBar(ctx, fighter)` -> void | يرسم شريط صحة المقاتل. |
| `drawFighter` | `drawFighter(ctx, fighter)` -> void | يستدعي `drawStickFigure(ctx, fighter)`. |
| `drawEquipment` | `drawEquipment(ctx, fighter)` -> void | مذكورة في قسم itemart؛ تُستدعى في مرحلتي `equipment:blue/red`. |
| `drawEquipmentHud` | `drawEquipmentHud(ctx, fighter)` -> void | مذكورة في قسم itemart؛ تُستدعى في مرحلتي `equipment:blue/red`. |
| `drawToast` | `drawToast(ctx, toast, owner)` -> void | يرسم التوست المتلاشي بلون `CONFIG.colors[owner]` أو لون الرفض. |
| `drawRecognitionDebug` | `drawRecognitionDebug(ctx, result)` -> void | يرسم سطر نتيجة آخر تعرّف عند `CONFIG.debug.showGestureInfo`. |
| `drawPlacementDebug` | `drawPlacementDebug(ctx, placement, recognition, ink)` -> void | يرسم سطر آخر نتيجة وضع عنصر مع قيمة `ink.value`. |
| `drawFocusBar` | `drawFocusBar(ctx, focus, bar)` -> void | يرسم شريط رصيد التركيز عند `bar.x/bar.y`؛ `focus = { credit, max }`، ويُستدعى من مرحلة `ink` فقط عند `active` أو `credit < max`. |
| `Renderer` | `new Renderer(ctx)` | يحفظ `ctx` ويستخدمه في `render`. |
| method | `Renderer.render(frame, hooks = {})` -> void | `frame = { sim, ui, drawing, inkSide, showEnemyInk }`؛ ينفّذ المراحل بالترتيب: background، healthBar:blue، healthBar:red، world، fighter:blue، fighter:red، equipment:blue، equipment:red، chargeOrb:blue، chargeOrb:red، projectiles، drawing، drawingDebug، toast (`ui.toast`)، toast:enemy (`ui.enemyToast` بلون `side`)، recognitionDebug، placementDebug، ink (`sim.inks[inkSide].render` ثم `drawFocusBar(ctx, frame.focus, CONFIG.focus.bar)` عند `frame.focus.active` أو `frame.focus.credit < frame.focus.max`)، inkEnemy (فقط عند `frame.showEnemyInk === true`: `drawInkBar(ctx, sim.inks[enemySide], CONFIG.ink.enemyBar)` حيث `enemySide` هي الجهة الأخرى لـ`inkSide`)، chips (`sim.world.renderChips(ctx, sim.inks[inkSide], inkSide)`). يستدعي `hooks.onStage(name)` قبل كل مرحلة. |
| static | `Renderer.STAGES` -> `string[]` | أسماء المراحل الـ20 بالترتيب الإلزامي أعلاه. |

## 17. game.js — الصنف `Game`

`game.js` منسّق رقيق فقط؛ في نهايته `const game = new Game({...}); game.start();` و`window.__debug`. لا دوال رسم ولا منطق قتال فيه.

| العضو | التوقيع | الوصف |
|---|---|---|
| `Game` | `new Game({ canvas, ctx, overlay, winnerText, restartButton })` | يضبط أبعاد canvas، ينشئ `drawing` و`recognizer` (أو null عند غياب القوالب) و`sim` و`renderer` و`ui = { toast, lastRecognition, lastPlacement, enemyToast }` و`mode = parseModeQuery(location.search)` ثم `controllers` عبر `createControllers()` و`pendingCommands` و`recorder` و`stepper` إن كان `CONFIG.sim.fixedStep` عددًا موجبًا؛ يصفّر واجهة الجولة ويربط زر الإعادة. |
| `parseModeQuery` | `parseModeQuery(search)` -> `{ red, blue, redDifficulty, blueDifficulty, fx }` | يحلّل استعلام `?ai=off|easy|normal|hard` و`?blueai=easy|normal|hard` يدويًا بلا `URLSearchParams` (split على `&` ثم `decodeURIComponent`). `ai=off` يجعل الأحمر `'none'`، وأي قيمة أخرى غير معروفة تُتجاهل. `blueai` لا يقبل `off`. `?fx=off` يجعل `fx = false` (الافتراضي true). الافتراضي من `CONFIG.players` و`CONFIG.ai.difficulty`. هذا الملف يعرّف أيضًا `ENEMY_TOAST_HEAD_OFFSET` (قيمته 40؛ ارتفاع توست تجهيز العدو فوق رأسه) و`AI_DIFFICULTIES` (`['easy','normal','hard']`). |
| method | `createControllers()` -> void | لكل جهة: `'human'` ← `HumanDrawController`، `'ai'` ← `AiController(side, { difficulty, seed: CONFIG.sim.seed + sim.roundNumber })`، غير ذلك ← `NullController`. |
| method | `start()` -> void | يجدول أول `requestAnimationFrame`. |
| method | `frame(timestamp)` -> void | يحسب `dt = min(delta, CONFIG.maxDeltaTime)`، ثم: `drawing.update(dt)` ← تقدّم عمر `ui.toast` و`ui.enemyToast` بـ`dt` الحقيقي ← `updateFocus(dt)` ← `simDt = slowing ? dt * CONFIG.focus.slowFactor : dt` ← إن وُجد `fx`: `fx.update(dt)` ثم `simDt = fx.consumeHitStop(simDt)` ← إن لم يكن توقفًا لحظيًا: جمع أوامر المتحكمات (`update(simDt, sim.getView(side))` ثم `drainCommands()`) ← تسجيل وتسجيل الخطوة بـ`simDt` ← `handleEvents(events, dt)` ← `renderer.render({ sim, ui, drawing, inkSide, showEnemyInk, focus })` ← `fx.draw(ctx)` و`canvas.style.transform` من `fx.shakeOffset()` (صفر أثناء الرسم) ← rAF. |
| method | `updateFocus(dt)` -> boolean | يستهلك رصيد التركيز أثناء الرسم (`CONFIG.focus.drainPerSecond`)، يعيده خارج الرسم (`refillPerSecond`)، ويعيد `true` عند الإبطاء. يتوقف عند نهاية الجولة أو تعطيل الرسم أو `?fx=off`. |
| method | `chestPoint(fighter)` -> `{x, y}` | صدر المقاتل من `fighter.pose.neck` و`pose.hip`، أو موضع احتياطي قبل أول رسم. |
| method | `fxImpact(x, y, dir, kind)` -> void | يستدعي `fx.impact` إن وُجد `fx`. |
| method | `blowDirection(attacker, victim)` -> number | اتجاه الضربة من المهاجم إلى المصاب (`-1` إن كان المهاجم يمينًا). |
| method | `restart()` -> void | يقلب `firstStriker` ثم `sim.startRound(next)` ثم `createControllers()` (متحكمات جديدة، وبذرة AI = `CONFIG.sim.seed + roundNumber`) ثم يصفّر واجهة الجولة. |
| method | `resetRoundUi()` -> void | `drawing.clear(); drawing.setEnabled(mode.blue === 'human')`، تصفير `ui` بما فيه `enemyToast`، مسح نص الفائز، إخفاء الطبقة. |
| method | `handleRecognized(side, result, gesture)` -> void | يخزّن `lastRecognition`؛ عند الرفض يصفّر `lastPlacement` وينشئ توست `'?'` في موضع `bounds`. |
| method | `handlePlaceResult(event, dt)` -> void | إن كان `event.side` ليس جهة الرسم (`CONFIG.drawing.owner`) يفوّض إلى `handleEnemyPlaceResult(event, dt)` ولا يمسّ `lastPlacement`/`toast`/`ink.flashLow`. وإلا يبني `ui.lastPlacement = { ok, reason, item, def, equipped }` من الحدث والعالم، ويضبط نص التوست (جدار/تبريد/حبر غير كافٍ + `ink.flashLow`/المكان مشغول/لا هدف/غير معرّف/?) من `meta.bounds` ثم يزيد عمر التوست بـ `dt`. |
| method | `handleEnemyPlaceResult(event, dt)` -> void | عند `event.ok` فقط ينشئ `ui.enemyToast = { text: displayName, x, y, age: 0, side }`: للتجهيز `x = fighter.x`, `y = fighter.y - CONFIG.stick.height - ENEMY_TOAST_HEAD_OFFSET`، وللعناصر `x = event.x`, `y = CONFIG.groundY - 130`. يزيد العمر بـ`dt` ويحذفه عند `toastDuration`. |
| method | `showResult(winner)` -> void | يعطّل الرسم ويمسحه، يصفّر التشخيص و`toast` و`enemyToast`، يعرض رسالة الفائز والطبقة ويركّز زر الإعادة. |
| method | `handleEvents(events, dt)` -> void | يعالج المؤثرات والأحداث بالترتيب: `projectile_hit` على مقاتل ← `heavy`، `item_hit` ← `light`، `fighter_hurt` ← `light` إلا إن كان ناتج قذيفة (تأخذها `heavy`) أو موتًا (تأخذه `kill`)، `fighter_died` ← `kill`؛ ثم `place_result` و`round_end`. لا يتكرر `impact` للضربة نفسها. |
| method | `startRecording()` -> `Recorder` | ينشئ `Recorder` جديدًا للمحاكاة الحالية ويجعله مفعّلًا. |
| method | `exportReplay()` -> object \| null | يعيد `Recorder.toJSON()` إن كان التسجيل مفعّلًا وإلا `null`. |
| method | `getState()` -> object | نفس العقد أدناه مبنيًا من `sim.snapshot()` و`ui` و`drawing`. |

### `window.__debug`

- `window.__debug.getState()` -> كائن JSON-آمن (نفس الدالة في المتصفح وفي vm):

```
{
  winner: null | 'blue' | 'red',
  firstStriker: 'blue' | 'red',
  fighters: {
    blue: { x, y, hp, state, facing, rangedCooldown, attackCooldown, equipment },
    red:  { x, y, hp, state, facing, rangedCooldown, attackCooldown, equipment }
  },
  items: [ { id, type, owner, x, y, state, durability } ],
  projectiles: [ { id, side, x, y, state, impactTarget } ],
  ink: number,
  lastRecognition: null | { accepted, label, reason },
  lastPlacement: null | { ok, reason },
  toast: null | { text, accepted, age },
  drawing: { enabled, gestureCount },
  focus: { credit, max, slow },
  fx: { enabled },
  mode: { red: 'human'|'ai'|'none', blue: 'human'|'ai'|'none', redDifficulty, blueDifficulty }
}
```

`equipment` شكلها `{ weapon: null | {type,durability,maxDurability,remaining}, offhand: ... }`.
الأعداد تُعاد بدقتها الكاملة دون تقريب.
- `window.__debug.sim`: مرجع كائن `Simulation` الحي.
- `window.__debug.startRecording()` -> `Recorder`: يفعّل التسجيل من الخطوة التالية.
- `window.__debug.exportReplay()` -> object \| null: يعيد التسجيل الحالي (`Recorder.toJSON()`) أو `null`.

## 18. ترتيب السكربتات في index.html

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
16. `ai.js`
17. `renderer.js`
18. `fx.js`
19. `game.js`

## 19. ترتيب الاستدعاء في كل إطار (`Game.frame`)

1. `dt = min((timestamp - previousTime)/1000, CONFIG.maxDeltaTime)` ثم `drawing.update(dt)`.
2. تحديث `ui.toast.age` و`ui.enemyToast.age` وحذف كل منهما عند `toastDuration`.
3. لكل جهة: `controller.update(dt, sim.getView(side))` ثم `controller.drainCommands()` ← `pendingCommands`.
4. تسجيل إن كان `recorder` مفعّلًا، ثم الوضع القديم `sim.step(dt, commands)` أو `stepper.advance(dt, commands, onStep).events`.
5. `handleEvents(events, dt)`: `place_result` ثم `round_end`.
6. `renderer.render({ sim, ui, drawing, inkSide: CONFIG.drawing.owner, showEnemyInk })` بمراحل `Renderer.STAGES` (`showEnemyInk = mode[enemySide] !== 'none'`):
   1. `drawBackground(ctx)`.
   2. `drawHealthBar(ctx, blue)` ثم `drawHealthBar(ctx, red)`.
   3. `sim.world.render(ctx)`.
   4. `drawFighter(ctx, blue)` ثم `drawFighter(ctx, red)`.
   5. `drawEquipment` ثم `drawEquipmentHud` للأزرق ثم للأحمر.
   7. `drawChargeOrb(ctx, blue)` ثم `drawChargeOrb(ctx, red)`.
   8. `sim.projectiles.render(ctx)`.
   9. `drawing.render(ctx)` ثم `drawing.renderDebug(ctx)`.
   10. `drawToast(ctx, ui.toast, drawing.owner)` ثم `drawToast(ctx, ui.enemyToast, ui.enemyToast.side)` ثم `drawRecognitionDebug(ctx, ui.lastRecognition)` ثم `drawPlacementDebug(ctx, ui.lastPlacement, ui.lastRecognition, sim.inks[inkSide])`.
   11. `sim.inks[inkSide].render(ctx)` ثم، عند `showEnemyInk` فقط، `drawInkBar(ctx, sim.inks[enemySide], CONFIG.ink.enemyBar)` ثم `sim.world.renderChips(ctx, sim.inks[inkSide], inkSide)`.

داخل `Simulation.step(dt, commands)`: الأوامر (أو رفض `round_over`) ← `env = { barriers: world.getBarrierBounds() }` ← التقاط hp/state ← `blue.update(dt, red, env)` ثم `red.update(dt, blue, env)` ← إن لم تكن `phase==='running'` توقف ← `inks.blue.update(dt)` ثم `inks.red.update(dt)` ثم `world.update(dt)` ← `consumeShot/spawn/shot_fired` لكل من blue ثم red ← `projectiles.update(dt, { fighters:[blue,red], world })` والأحداث ← `first.tryAttack(second, env)` ثم `second.tryAttack(first, env)` (first = `firstStriker`) ← لكل من `[first, second]`: `tryAttackBarrier()` ثم `world.hitItem(id)` ← أحداث `charge_start/fighter_hurt/fighter_died` ← أحداث `equipment_*` من طابور كل مقاتل ← فحص الموت و`round_end` ← `time += dt`, `tick += 1`. التفاصيل الكاملة للأوامر والأحداث في `docs/ARCHITECTURE.md`.

## 20. شكل gesture

ينتج من `DrawingInput.completeGesture()` ويُمرّر إلى `onGesture` ثم `handleGesture`:

```
{
  id: number,                 // gestureCount بعد الزيادة
  owner: string,              // CONFIG.drawing.owner افتراضيًا
  strokes: [ [ { x, y, t }, ... ], ... ],
  bounds: { minX, minY, maxX, maxY, width, height, centerX, centerY },
  pointCount: number,
  strokeCount: number,
  duration: number            // ثوانٍ (آخر t)
}
```

## 21. شكل result للمتعرّف

`GestureRecognizer.recognize(gesture)`:

```
{
  accepted: boolean,
  label: string | null,
  reason: null | 'invalid' | 'no_templates' | 'too_far' | 'ambiguous',
  best: null | { label, distance, templateIndex },
  second: null | { label, distance },
  distance: number | null,
  score: number,
  margin: number | null,
  distances: { [label]: number }
}
```

## 22. شكل result لـ tryPlace

`ItemWorld.tryPlace({ label, gesture, owner, ink, fighters })`:

```
{
  ok: boolean,
  reason: null | 'invalid' | 'unknown_item' | 'cooldown' | 'no_ink' | 'no_target' | 'blocked',
  item: WorldItem | null,   // null للتجهيزات
  def: ItemDef | null,      // يُعاد عند وجود تعريف للتسمية حتى في cooldown/no_ink/no_target/blocked
  equipped: boolean         // true فقط عند تجهيز عنصر kind='equipment'
}
```

## 23. شكل env للمقاتلين

`update(dt, opponent, env)` و`tryAttack(opponent, env)` يستلمان:

```
env = {
  barriers: [
    {
      left, right, top, bottom, centerX, centerY,
      id: number, owner: string, durability: number
    }
  ]
}
```

## 24. جدول CONFIG (المفاتيح الرئيسية)

كلها في `config.js`:

| المفتاح | القيمة الحالية | المعنى |
|---|---|---|
| `canvas.width` / `canvas.height` | `900` / `450` | أبعاد اللوحة الداخلية. |
| `canvas.background` / `ground` / `groundLine` | `#ffffff` / `#000000` / `#000000` | ألوان الخلفية والأرضية وخطها (الأبيض والأسود). |
| `groundY` | `380` | ارتفاع خط الأرض بإحداثيات canvas. |
| `maxDeltaTime` | `0.05` | أقصى dt بالثواني بعد أي إطار بطيء (الوضع القديم). |
| `sim.seed` | `1` | بذرة Rng (غير مستخدمة بعد في منطق اللعب). |
| `sim.fixedStep` | `null` | `null`: خطوة متغيرة لكل إطار؛ عدد: خطوة ثابتة بالثواني عبر `FixedStepper`. |
| `sim.maxFrameTime` | `0.25` | أقصى زمن إطار يراكمه `FixedStepper`. |
| `sim.maxStepsPerFrame` | `10` | أقصى عدد خطوات ثابتة في الإطار الواحد. |
| `players.blue` / `players.red` | `'human'` / `'ai'` | نوع متحكم كل جهة (`'human'` أو `'ai'` أو `'none'`)؛ يمكن تجاوزه بـ`?ai=` و`?blueai=`. |
| `ai.difficulty` | `'normal'` | مستوى الأحمر الافتراضي. |
| `ai.minEta` | `0.12` | ثوانٍ؛ تُتجاهل القذائف التي تصل أسرع من هذا. |
| `ai.globalCooldown` | `0.5` | أدنى فاصل بين أوامر الذكاء الاصطناعي. |
| `ai.openingWindow` | `[0.3, 1.2]` | نافذة وقت التجهيز الافتتاحي بالثواني. |
| `ai.levels.easy` / `normal` / `hard` | `{ reaction, jitter, mistakeChance, reserve, openingEquipChance, meleeAlertDistance, wallOffsetMin, wallOffsetMax, shieldWeight, swordChance }` | معاملات كل مستوى (القيم النهائية في `config.js` و`reports/task-11-report.md`). |
| `ai.emergencyEta` / `emergencyChargeWindow` | `0.6` / `1.0` | عتبة اعتبار التهديد طارئًا (يتجاوز `reserve`). |
| `ai.meleeDecisionCooldown` | `3.0` | أدنى فاصل بين قرارين للردّ القريب. |
| `ai.wallClearance` / `wallYOffset` | `20` / `50` | تباعد الجدار عن المقاتل وارتفاع مركزه فوق الأرض. |
| `ink.enemyBar` | `{ x: 680, y, width, height, ... }` | شريط حبر الخصم بنفس أبعاد وألوان `ink.bar` وبـ`x = 680`. |
| `fighter.maxHp` | `100` | الصحة العظمى. |
| `fighter.speed` | `130` | سرعة المشي بكسل/ث. |
| `fighter.attackRange` | `60` | مدى الضربة القريبة بين المركزين. |
| `fighter.stopDistance` | `52` | أدنى مسافة توقف بين المركزين. |
| `fighter.attackDamage` | `8` | ضرر الضربة القريبة. |
| `fighter.attackCooldown` | `0.8` | تبريد الهجوم القريب بالثواني. |
| `fighter.attackDuration` / `hurtDuration` | `0.22` / `0.22` | مدة حالتي attack/hurt. |
| `fighter.startX.blue` / `fighter.startX.red` | `100` / `800` | مواقع البداية. |
| `combat.rangedEnabled` | `true` | تفعيل القتال عن بعد. |
| `combat.rangedInitialDelay` | `0.8` | تأخير أول شحن بالثواني. |
| `combat.rangedCooldown` | `4.0` | تبريد الشحن بالثواني. |
| `combat.rangedMinDistance` / `rangedMaxDistance` | `220` / `560` | نطاق المسافة لبدء الشحن. |
| `combat.chargeDuration` | `1.0` | مدة الشحن. |
| `combat.rangedDamage` | `10` | ضرر القذيفة. |
| `combat.projectileSpeed` / `projectileRadius` | `480` / `8` | سرعة القذيفة ونصف قطرها. |
| `combat.projectileHeight` | `55` | ارتفاع مركز القذيفة عند الإطلاق. |
| `combat.fireOffsetX` | `30` | إزاحة نقطة الإطلاق أمام المقاتل. |
| `combat.projectileMaxLife` | `3` | عمر القذيفة بالثواني. |
| `combat.impactDuration` | `0.15` | مدة تأثير الارتطام. |
| `combat.chargeOrbMaxRadius` | `12` | أقصى نصف قطر لكرة الشحن. |
| `combat.ownProjectilesPassOwnBarriers` | `true` | مرور قذائف المالك عبر جدرانه. |
| `combat.attackBarriers` | `true` | تمكين المقاتل من ضرب الحواجز المعادية. |
| `combat.barrierContactTolerance` | `2` | هامش ملامسة الحاجز بالبكسل. |
| `healthBar.*` | width 64, height 8, offsetY 14, borderWidth 2, background `#000000`, fill `#22c55e` | شريط الصحة. |
| `colors.blue` / `colors.red` / `colors.deadAlpha` | `#3b82f6` / `#ef4444` / `0.35` | ألوان المقاتلين وشفافية الميت. |
| `winnerMessages.blue` / `.red` | `فاز الأزرق` / `فاز الأحمر` | رسائل الفوز. |
| `stick.*` | lineWidth 4, headRadius 9, neckGap 3, torsoLength 26, thighLength 18, shinLength 18, upperArmLength 14, forearmLength 14, strideLength 60, breathSpeed 3, breathAmount 1, fallDuration 0.45, hurtFlashFraction 0.4, height 83 | أبعاد وحركة العصا ووضعيات `pose.*`. |
| `drawing.owner` | `blue` | صاحب الرسم. |
| `drawing.lineWidth` / `strokeAlpha` | `5` / `0.9` | سماكة وشفافية الحبر. |
| `drawing.minPointDistance` | `3` | أقل تباعد بين النقاط. |
| `drawing.maxPointsPerStroke` | `800` | حد نقاط الضربة. |
| `drawing.minStrokeLength` | `8` | أقل طول ضربة مقبولة. |
| `drawing.minGestureSize` | `20` | أقل حجم صندوق إيماءة. |
| `drawing.gestureTimeout` | `0.35` | ثواني بعد آخر رفع لإكمال الإيماءة. |
| `drawing.maxStrokesPerGesture` | `6` | عدد الضربات الذي يكمل الإيماءة فورًا. |
| `drawing.fadeDuration` | `0.5` | مدة تلاشي الضربات. |
| `recognizer.pointCount` | `32` | عدد نقاط إعادة العينة. |
| `recognizer.epsilon` | `0.5` | أس المعامل لخطوة البدء. |
| `recognizer.maxDistance` | `0.1` | أقصى مسافة قبول. |
| `recognizer.minMargin` | `0.2` | أدنى هامش بين أفضل تسمية والتالية. |
| `recognizer.toastDuration` / `toastRise` | `1.2` / `14` | مدة الإشعار وارتفاعه. |
| `equipment.sword` | bladeLength 34, bladeWidth 3, bladeColor `#6b7280`, outline `#111827`, guardLength 10, hiltLength 8 | رسم السيف في اليد. |
| `equipment.shield` | radius 12, fill `#9ca3af`, rim `#111827`, rimWidth 2, offsetX 4 | رسم الدرع. |
| `equipment.flashColor` | `#ffffff` | لون وميض التجهيز عند الضرب. |
| `equipment.hud` | iconSize 12, pipWidth 5, pipHeight 3, pipGap 2, rowGap 4, lifeBarHeight 2, offsetY 8, iconColor `#111827` | صف التجهيز فوق شريط الصحة. |
| `ink.max` / `startValue` / `regenPerSecond` / `lowFlashDuration` | `100` / `60` / `8` / `0.4` | إعدادات الحبر. |
| `focus.slowFactor` | `0.35` | معامل زمن المحاكاة أثناء الإبطاء (`simDt = dt * slowFactor`). |
| `focus.max` | `1.5` | رصيد التركيز بالثواني الحقيقية. |
| `focus.drainPerSecond` / `refillPerSecond` | `1` / `0.5` | استهلاك الرصيد أثناء الإبطاء، وإعادة تعبئته خارج الرسم. |
| `focus.bar` | `{ x: 20, y: 90, width: 200, height: 4, background: '#000000', fill: '#38bdf8' }` | شريط التركيز الصغير تحت شريط الحبر. |
| `world.gravity` | `1500` | جاذبية العناصر المتساقطة. |
| `world.spawnMarginX` | `40` | هامش ظهور العناصر أفقيًا. |
| `world.spawnDuration` | `0.2` | مدة ظهور العنصر بصريًا. |
| `world.fadeWarnTime` | `1.0` | بداية الوميض قبل الانتهاء. |
| `world.despawnFadeDuration` | `0.3` | مدة التلاشي. |
| `world.fighterHalfWidth` | `14` | نصف عرض المقاتل لفحص الإشغال. |
| `world.blockedPadding` | `10` | هامش إضافي لفحص الإشغال. |
| `world.maxItemsTotal` | `12` | حد العناصر الكلي. |
| `world.hitFlashDuration` / `hitShake` | `0.12` / `2` | وميض ورجفة الضرب. |
| `world.pips.*` | width 8, height 4, gap 3, offsetY 8, filled `#000000`, empty `rgba(0,0,0,0.25)` | نقاط المتانة. |
| `world.chips.*` | x 20, y 398, width 120, height 36, gap 10, ألوان/خطوط الشرائح | شرائح العناصر. |
| `debug.showSkeleton` / `showGestureInfo` / `showGestureBounds` | `false` / `true` / `true` | مفاتيح الطبقات التشخيصية. |

## 25. fx.js — المؤثرات البصرية

ملف عرض فقط: لا يقرأ ولا يكتب حالة المحاكاة. يُحمّل بعد `renderer.js` وقبل `game.js`. أرقامه في `FX_CONFIG` (خارج `CONFIG` حتى لا يتغير `configHash`).

| الاسم | التوقيع | الوصف |
|---|---|---|
| `FX_CONFIG` | `const FX_CONFIG = Object.freeze({ hitStop, trauma, drops, maxShake, shakeDecay, gravity, burstLife, stainLife, maxDrops, maxStains, ink })` | أرقام المؤثرات: `hitStop {light:0.05, heavy:0.09, kill:0.25}`، `trauma`، `drops`، وأقصى القطرات/البقع، ولون الحبر `#14110f`. |
| `createFxRandom` | `createFxRandom(seed)` -> `() => number` | مولّد mulberry32 صغير حتمي للجزيئات. |
| `drawBrushStroke` | `drawBrushStroke(ctx, points, width, color)` -> void | يرسم خط حبر متغير العرض (رفيع الطرفين وسميك الوسط) من نقاط `{x,y}`. |
| `createFx` | `createFx(seed, { groundY })` -> `{ impact, consumeHitStop, update, shakeOffset, draw, reset, counts }` | كائن المؤثرات. `impact(x, y, dir, kind)` مع `kind = 'light' \| 'heavy' \| 'kill'`، و`consumeHitStop(dt)` يعيد `0` أثناء التوقف اللحظي وإلا `dt`، و`shakeOffset()` إزاحة الاهتزاز، و`counts()` أعداد القطرات/البقع/الانفجارات. |
