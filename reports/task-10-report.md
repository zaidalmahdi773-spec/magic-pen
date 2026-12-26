# تقرير المهمة 10: التجهيزات — السيف والدرع يصبحان حقيقيين

## 1. ملخص
- السيف والدرع صارا تجهيزات (`kind:'equipment'`) تُلبس فورًا لمقاتل الجهة التي رسمت، بلا سقوط ولا التقاط ولا WorldItem.
- السيف يضيف 6 ضرر و16 مدى وينكسر بعد 4 ضربات؛ الدرع يمتص 3 ضربات بلا ضرر ولا مقاطعة شحن.
- العمر (10 ثوانٍ) والمتانة ظاهران في صف HUD فوق شريط الصحة، والعنصر يُرسم في يد المقاتل.
- أحداث `equipment_equip/absorb/use/end` جديدة تصل عبر `Simulation.step`، و`projectile_hit` يحمل `absorbed`.
- الجدار بلا أي تغيير، وسيناريو golden الجديد S5 يُظهر الدرع يمتص قذيفة الأحمر الأولى وفوز الأزرق 52-0.

## 2. الملفات
| الملف | ما تغير |
|---|---|
| `items.js` | sword/shield صارا `kind:'equipment'` مع `slot` و`effects` مجمّدة بعمق؛ wall كما هو. |
| `config.js` | كتلة `CONFIG.equipment` كاملة (رسم السيف/الدرع، وميض، وHUD) + `hud.iconColor`. |
| `fighter.js` | حقول `equipment` و`equipmentEvents`، ودوال equip/getAttackRange/getAttackDamage/updateEquipment/drainEquipmentEvents/getEquipmentInfo/useWeapon/_endEquipment، و`takeDamage(amount, meta)` الجديدة، واستبدال `CONFIG.fighter.attackRange` داخل الصنف. |
| `world.js` | مسار التجهيز في `tryPlace` (بعد `no_ink`): بحث عن مقاتل حي بالجهة، `no_target`، وحقل `equipped` في كل النتائج. |
| `projectile.js` | تمرير `{source:'projectile'}` إلى `takeDamage` وإضافة `absorbed` لكل impacts. |
| `simulation.js` | `equipped` في `place_result`، تحويل أحداث التجهيز، `absorbed` في `projectile_hit`، و`equipment` في getView/snapshot/getState وslot في itemDefs، وبصمة digest. |
| `itemart.js` | `drawEquipment` و`drawEquipmentHud` و`strokeSegment`، ولون اختياري لـ`drawItemIcon`. |
| `renderer.js` | مرحلتا `equipment:blue` و`equipment:red` وتحديث `Renderer.STAGES`، وسطر تشخيص `equipped`. |
| `game.js` | توست `no_target` = «لا هدف»، تمرير `equipped` إلى `lastPlacement`، و`equipment` في `getState`. |
| `tests/equipment.test.js` | ملف جديد: 114 تأكيدًا (تعريفات، تجهيز، مدى/ضرر، قتال، امتصاص، عمر، موت، tryPlace، محاكاة/تسجيل، رسم). |
| `tests/world.test.js` | تحميل items.js بتحويل نصي يضيف تعريفَي pickup مؤقتين `orb` و`ward`، واستخدامهما بدل sword/shield في تأكيدات مسار pickup. |
| `tests/sim.test.js` | قواعد الأحداث الجديدة، تأكيد التجهيز بدل عنصر عالم، وترتيب المراحل. |
| `tests/simulate.js` | تأكيدات السيف صارت على `equipment`، وقيم نتيجة الجولة المعدّلة، و`equipped` في snapshot الوضع. |
| `tests/golden.js` | بصمة `|e:<b>;<r>` عند وجود تجهيز، سيناريو S5 بإدخال مبرمج، وتسجيل أحداث التجهيز. |
| `tests/equipment-gallery.html` | صفحة معرض جديدة: 40 مقاتلًا (حالتان × 5 حالات × 4 تجهيزات). |
| `tools/smoke.js` | سيناريو تجهيز بماوس حقيقي ولقطة `smoke-5-equipment.png`، وإضافة معرض التجهيزات للقطات. |
| `tests/golden/golden.json` | تحديث S3 وS4 وإضافة S5 (S1 وS2 بلا تغيير). |
| `tests/golden/screens.json` | 9 لقطات: أضيفت `smoke-5-equipment.png` و`smoke-equipment-gallery.png`. |
| `docs/INTERFACES.md`, `docs/ARCHITECTURE.md`, `README.md` | توثيق كل ما سبق. |
| `reports/task-10-gallery.png`, `reports/task-10-equipped.png` | لقطتا المعرض واللعب الفعلي. |

## 3. الواجهات العامة
### Fighter
- `equipment` -> `{ weapon: null | Entry, offhand: null | Entry }`؛ `Entry = { type, durability, maxDurability, age, lifetime, hitFlash, effects }`.
- `equipmentEvents` -> `array` أحداث داخلية تُفرّغ بـ`drainEquipmentEvents`.
- `equip(def)` -> `boolean`: false إن كان ميتًا أو `def.slot` ليس `weapon`/`offhand`؛ وإلا يستبدل/يجدد بمتانة كاملة وعمر 0 ويضيف `{type:'equip', slot, itemType, durability, refreshed}`.
- `getAttackRange()` -> `number`: `CONFIG.fighter.attackRange + (weapon فعّال ? effects.meleeRangeBonus : 0)`.
- `getAttackDamage()` -> `number`: `CONFIG.fighter.attackDamage + (weapon فعّال ? effects.meleeDamageBonus : 0)`.
- `updateEquipment(dt)` -> `void`: يزيد `age` ويخفض `hitFlash`، ويُفرّغ الخانة عند `age >= lifetime` أو `durability <= 0` بحدث `end`.
- `takeDamage(amount, meta = {})` -> `{ absorbed: boolean, dealt: number }`: درع فعّال ⇒ متانة -1 و`hitFlash` وحدث absorb و`{absorbed:true,dealt:0}` بلا تغيير hp/state؛ وإلا المنطق القديم و`dealt = hp قبل - hp بعد`. الموت يفرّغ الخانتين بلا أحداث.
- `attack(opponent)` -> `void`: `startSwing` ثم `takeDamage(getAttackDamage(), {source:'melee'})` ثم `useWeapon()` (متانة -1 وحدث use، وend 'broken' عند الصفر).
- `drainEquipmentEvents()` -> `array`.
- `getEquipmentInfo()` -> `{ weapon, offhand }` كل خانة null أو `{type, durability, maxDurability, remaining}`.

### tryPlace
- يرجع `{ ok, reason, item, def, equipped }`؛ `reason` قد تكون `'no_target'`، و`equipped` صحيحة فقط للتجهيزات (`item:null`).

### itemart
- `drawEquipment(ctx, fighter)` -> `void`.
- `drawEquipmentHud(ctx, fighter)` -> `void`.
- `strokeSegment(ctx, from, to)` -> `void`.
- `drawItemIcon(ctx, type, x, y, size, color='#e2e8f0')` -> `void`.

### أحداث المحاكاة الجديدة
```
equipment_equip  { type, side, slot, itemType, durability, refreshed }
equipment_absorb { type, side, slot:'offhand', itemType, durability, broken, source:'melee'|'projectile'|null }
equipment_use    { type, side, slot:'weapon', itemType, durability, broken }
equipment_end    { type, side, slot, itemType, reason:'expired'|'broken' }
place_result     ... + equipped:boolean
projectile_hit   ... + absorbed:boolean
```
الترتيب داخل step: أحداث الأوامر ← … ← `charge_start/fighter_hurt/fighter_died` ← أحداث التجهيز المتراكمة (blue ثم red) ← فحص الموت و`round_end`. وأمر تجهيز ناجح يعطي `place_result` ثم `equipment_equip` فورًا.

### العرض
`Renderer.STAGES` (18): background, healthBar:blue, healthBar:red, world, fighter:blue, fighter:red, equipment:blue, equipment:red, chargeOrb:blue, chargeOrb:red, projectiles, drawing, drawingDebug, toast, recognitionDebug, placementDebug, ink, chips.

## 4. إضافات CONFIG و items.js
| المفتاح | القيمة |
|---|---|
| `equipment.sword` | bladeLength 34, bladeWidth 3, bladeColor `#6b7280`, outline `#111827`, guardLength 10, hiltLength 8 |
| `equipment.shield` | radius 12, fill `#9ca3af`, rim `#111827`, rimWidth 2, offsetX 4 |
| `equipment.flashColor` | `#ffffff` |
| `equipment.hud` | iconSize 12, pipWidth 5, pipHeight 3, pipGap 2, rowGap 4, lifeBarHeight 2, offsetY 8, iconColor `#111827` |
| `ITEM_DEFS.sword` | kind equipment, slot weapon, cost 20, cooldown 1.5, lifetime 10, maxActive 1, width 44, height 10, durability 4, effects {meleeDamageBonus 6, meleeRangeBonus 16} |
| `ITEM_DEFS.shield` | kind equipment, slot offhand, cost 25, cooldown 2.5, lifetime 10, maxActive 1, width 32, height 32, durability 3, effects {absorbHits true} |

تعديلات على القيم المقترحة: أُضيف `hud.iconColor` فقط (لأن أيقونة `drawItemIcon` الافتراضية فاتحة وكانت شبه غير مرئية على الخلفية البيضاء). لم تُعدّل أي قيمة لعب أخرى.

## 5. ترتيب السكربتات وترتيب كل إطار
`index.html` بلا تغيير: config, items, stickman, fighter, drawing, ink, itemart, world, projectile, rng, simulation, replay, data/templates, recognizer, controllers, renderer, game.

كل إطار (`Game.frame`): drawing.update ← عمر التوست ← أوامر المتحكمات ← تسجيل ← خطوة المحاكاة ← handleEvents ← `renderer.render` بالمراحل الـ18 أعلاه (equipment:blue/red بعد fighter:red وقبل chargeOrb:blue) ← rAF.

## 6. قرارات التصميم
- `equipment` كائن بسيط (لا WorldItem) لتحقيق «لا سقوط ولا التقاط»، مع الحفاظ على مسار `kind:'pickup'` كما هو في world.js.
- رسم السيف من `frontHand` باتجاه `frontHand - frontElbow` كما طُلب؛ والدرع عند `backHand` مزاحًا اتجاه النظر.
- لوحة HUD ترسم صفوفًا تتجه للأعلى فوق شريط الصحة (السيف ثم الدرع)، ونقاط المتانة من `pips` الموجودة، وشريط عمر بعرض الصف.
- اختبار مسار pickup في world.test.js استخدم تعريفين مؤقتين `orb` (خصائص السيف القديمة) و`ward` (خصائص الدرع القديمة) لعدم إضعاف أي تأكيد؛ `orb` وحده لا يكفي لأن اختبارات الرسم تتحقق من 3 نقاط متانة.
- `drawItemIcon` أخذ لونًا اختياريًا بدل تغيير لونه العام (الشرائح الداكنة تحتاج اللون الفاتح).
- في golden استُخدم `-45°` للخط المائل (مثل S3) لأن `+45°` رُفض `too_far` مع القوالب الاصطناعية.

## 7. انحرافات عن التعليمات
- أُضيف تعريف `ward` المؤقت في اختبار world إلى جانب `orb` (المطلوب صراحةً) لأن بعض تأكيدات الدرع كعنصر عالم ما زالت قائمة؛ لم يُحذف أو يُضعف أي تأكيد.
- `drawItemIcon` اكتسب معامل لون اختياريًا (إضافة متوافقة) بدل تعديل ألوان الشرائح.
- حدث `equipment_end` لا يصل إن انتهت الجولة قبل انتهاء العمر، لأن تحويل أحداث التجهيز يقع بعد بوابة `phase==='running'` كما يحدد ترتيب step المطلوب؛ اختبار المحاكاة لانتهاء العمر ينادي `updateEquipment` صراحةً ثم خطوة واحدة.

## 8. الاختبارات
- قبل التعديل: `node tests/run-all.js --browser` = 51234 ناجح / 0 فاشل.
- بعده: `node tests/run-all.js --browser` = **50864 ناجح / 0 فاشل** (combat 251، drawing 110، equipment 114، recognizer 167، sim 1519، world 365، simulate 48244، golden 10، check-docs 48، smoke 36).
- `node tools/check-docs.js` = 48/0.
- `node tools/smoke.js` = 36/0، واللقطات 9 ملفات.

### تأكيدات عُدّلت
| الملف | التأكيد القديم | الجديد | السبب |
|---|---|---|---|
| `tests/world.test.js` | keys = wall/sword/shield فقط | wall/sword/shield + orb/ward (تعريفات اختبار مؤقتة) | حقن fixtures لمسار pickup |
| `tests/world.test.js` | `kind` barrier أو pickup | يقبل equipment أيضًا | السيف/الدرع صارا equipment |
| `tests/world.test.js` | سقوط/بقاء/إشغال/حد أقصى/رسم السيف والدرع كعناصر عالم | نفسها عبر `orb`/`ward` | مسار pickup ما زال مختبَرًا |
| `tests/sim.test.js` | sword place_result: itemId=2 | itemId=null, equipped=true + blue.equipment.weapon | التجهيز لا يُنشئ عنصرًا |
| `tests/sim.test.js` | world.items length=2 ويحتوي سيفًا | length=1 (جدار) + تجهيز الأزرق | نفسه |
| `tests/sim.test.js` | drawing stage index=9 | 11 | مرحلتا equipment أُضيفتا |
| `tests/sim.test.js` | لا يعرف أحداث equipment_* | تحقق كامل لحقولها الأربعة | أحداث جديدة |
| `tests/simulate.js` | الهجوم لا ينقص أكثر من 8 | يقبل 8 أو 14 (سيف فعّال) | ضرر السيف +6 |
| `tests/simulate.js` | العنصر الثاني سيف في items | `equipped=true` و`item=null` و`blue.equipment.weapon` | نفسه |
| `tests/simulate.js` | عالم فيه جدار وسيف | عالم فيه جدار فقط | نفسه |
| `tests/simulate.js` | نتيجة الجولة 4-0، ضربات 12/13، مدة 11.5–13 | 20-0، ضربات 10/11، مدة 10.0–11.5 | أثر السيف في الجولة المرسومة |
| `tests/simulate.js` | عناصر بعد النهاية تحتوي سيفًا | الجدار فقط | نفسه |

### فروقات golden
S1-legacy: **لا تغيير**. S2-ranged: **لا تغيير**.

| السيناريو | الحقل | قبل | بعد |
|---|---|---|---|
| S3 | durationSec | 14.08615 | 11.68567 |
| S3 | hp.blue | 12 | 60 |
| S3 | firstHit.blue | 5.85117 | 8.25165 |
| S3 | fingerprint + كل checkpoints 150..720 (28 فرقًا) | سلسلة قديمة | سلسلة جديدة |
| S4 | durationSec | 13.236 | 10.785 |
| S4 | hp.blue | 4 | 52 |
| S4 | firstHit.blue | 3.86744 | 6.31793 |
| S4 | firstHit.red | 3.63406 | 3.58405 |
| S4 | fingerprint + كل checkpoints 150..720 (27 فرقًا) | سلسلة قديمة | سلسلة جديدة |

تفسير S3/S4: درع الأزرق (الدائرة) يمتص أول الضربات فيتأخر أول ضرر حقيقي على الأزرق، والسيف يزيد ضرره فينتهي القتال أسرع ويبقى للأزرق HP أعلى. لم تتغير أي قاعدة أخرى، وS1/S2 خاليان من التجهيزات فبقيا مطابقين حرفيًا.

### S5-equipment (جديد)
خطوة 16.67ms، جولة واحدة، الإعداد الافتراضي، إدخال مبرمج: سيف (خط 45° طول 100 مركزه 500,200) عند الإطار 20، ودرع (دائرة نصف قطرها 40 مركزها 600,250) عند الإطار 60.
النتيجة الفعلية: `winner=blue`, `durationSec=9.93532`, `hp={blue:52, red:0}`.
أحداث التجهيز من `sim.lastEvents`: `[41 equipment_equip blue]`, `[81 equipment_equip blue]`, `[152 equipment_absorb blue]` (قذيفة الأحمر الأولى), `[213 equipment_use blue]`, `[235 equipment_absorb blue]`, `[261 equipment_use blue]`, `[283 equipment_absorb blue]`, `[283 equipment_end blue]` (الدرع كُسر), `[309 equipment_use blue]`, `[357 equipment_use blue]`, `[357 equipment_end blue]` (السيف كُسر). hp الأزرق لم ينقص عند أول امتصاص، ثم فاز بفارق كبير كما هو متوقع.

## 9. مشاكل معروفة وأشياء تحتاج انتباه
- الدرع يُرسم عند اليد الخلفية كما طُلب، لكنه في وضعية attack يكون خلف الجسم جزئيًا؛ مقنع لكنه أقل وضوحًا من السيف.
- أرجل المعرض في الصفوف السفلية مرسومة داخل نطاق أبيض أُضيف لكل صف (لأن الأرض الأصلية عند y=380 فقط)؛ الغرض بصري محض.
- حدث end للتجهيز لا يُطلق بعد نهاية الجولة (انظر الانحرافات)؛ لا أثر على اللعب لأن الجولة انتهت.
- إذا انكسر السيف وبقيت ضربة قريبة في نفس الإطار، تُحسب الضربة التالية بالضرر الأساسي 8 وهذا متوقع.
- لم أفحص أكثر من لقطة واحدة لكل من المعرض واللعب الفعلي؛ لم أختبر حالات viewport مختلفة.

## 10. اقتراحات للمهمة التالية
- إضافة صوت/أثر بصري قصير عند كسر التجهيز (لا يوجد الآن سوى اختفاء).
- إظهار شارة صغيرة على شريحة العنصر حين يكون التجهيز الحالي ممتلئًا (إعادة التجهيز تجدد المتانة الآن بلا مؤشر).
- توحيد لون أيقونات HUD مع ألوان المقاتل بدل الأسود الموحّد لتمييز الجهتين في المعارض.
- اختبار قبول بصري أكثر شمولًا للوضعيات القصوى (hurt مع درع فقط، موت أثناء وميض).
