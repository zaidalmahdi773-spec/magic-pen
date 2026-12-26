# تقرير المهمة 2: استبدال المربعات بشخصيات Stick Figure مرسومة بالكود

## 1. ملخص

- استُبدل شكل المربعين بشخصيتين عصويتين مرسومتين بالكامل بـ Canvas (خطوط للجذع والأطراف ودائرة ممتلئة للرأس)، وتُحفظ نقاط المفاصل المحوّلة في `fighter.pose`.
- أُنشئ `config.js` ونُقل إليه `CONFIG` كما هو، وأُنشئ `stickman.js` لحساب الهيكل ورسمه، وبقي ملفا اللعبة `fighter.js` و`game.js` بمنطقهما القتالي دون تغيير.
- لكل حالة وضعية متحركة: تنفس في `idle`، مشي بدورة أرجل وأذرع في `walk`، تحضير ولكمة وعودة في `attack`، ترنح ووميض أبيض في `hurt`، وسقوط ثم استلقاء في `dead`، مع تثبيت أخفض قدم عند خط الأرض.
- ترتيب السكربتات أصبح `config.js` ثم `stickman.js` ثم `fighter.js` ثم `game.js`، واللعبة تعمل من `file://` دون خادم.
- نتائج الجولات بقيت مطابقة: أزرق ثم أحمر ثم أزرق، 4 صحة للفائز و0 للخاسر، 13/12 ضربة، ومدة نحو 12.1–12.5 ثانية حسب الخطوة الزمنية.

## 2. الملفات

| الملف | نوع التغيير | ما تغير فيه |
|---|---|---|
| `config.js` | أُنشئ | يحتوي `CONFIG` كاملاً (منقولاً من `game.js` بنفس القيم و`Object.freeze`) مع إضافة `stick` و`debug` وحذف `fighter.size`. |
| `stickman.js` | أُنشئ | ثوابت أسماء المفاصل، دوال الحساب المساعدة، `computeStickPose`، `drawStickFigure`، ورسم لوحة التشخيص. |
| `fighter.js` | عُدّل | أُضيفت خصائص بصرية (`animTime`, `walkPhase`, `deadTimer`, `pose`) وgetters (`attackProgress`, `hurtProgress`)، وتحديث `animTime`/`deadTimer` في حالة `dead`. المنطق القتالي لم يتغير حرفياً. |
| `game.js` | عُدّل | حُذف `CONFIG` من أعلاه، وحُذف الاعتماد على `CONFIG.fighter.size`، و`drawFighter` تستدعي `drawStickFigure` فقط، وأصبح موضع شريط الصحة فوق الرأس عبر `CONFIG.stick.height`. |
| `index.html` | عُدّل | ترتيب السكربتات صار `config.js`, `stickman.js`, `fighter.js`, `game.js` فقط؛ لم يتغير شيء آخر. |
| `tests/simulate.js` | أُنشئ | محاكاة Node بسياق `vm` وبدائل وهمية لـ DOM وCanvas و`requestAnimationFrame`، مع اختبارات الهيكل. |
| `tests/pose-gallery.html` | أُنشئ | صفحة معرض بصري تحمّل `config.js` و`stickman.js` و`fighter.js` فقط وترسم ثلاث صفوف من الوضعيات. |
| `.freebuff/preview-server.js` | عُدّل | خادم معاينة محلي مؤقت (ليس جزءاً من اللعبة) لخدمة الملفات الجديدة وصفحة المعرض أثناء الاختبار. |
| `reports/task-2-fight.png` | أُنشئ | لقطة أثناء القتال (أحد المقاتلين في حالة `hurt` باللون الأبيض). |
| `reports/task-2-end.png` | أُنشئ | لقطة نهاية الجولة وفوز الأزرق مع الشخصية الحمراء مستلقية. |
| `reports/task-2-gallery.png` | أُنشئ | لقطة صفحة `tests/pose-gallery.html`. |
| `reports/task-2-report.md` | أُنشئ | هذا التقرير. |

## 3. الواجهات العامة

### `config.js`
- `CONFIG` (كائن مجمّد عالمي): كما كان سابقاً مع الإضافات المذكورة في القسم 4.

### `stickman.js`

- `STICK_JOINT_NAMES` (مصفوفة مجمّدة من 13 نصاً): أسماء المفاصل بالترتيب: `head`, `neck`, `hip`, `frontShoulder`, `frontElbow`, `frontHand`, `backShoulder`, `backElbow`, `backHand`, `frontKnee`, `frontFoot`, `backKnee`, `backFoot`.

- `computeStickPose(fighter) -> pose`: دالة نقية (لا ترسم ولا تعدّل `fighter`). ترجع كائناً فيه 13 مفصلاً بالأسماء أعلاه، كل مفصلة `{x, y}` **بإحداثيات محلية**: الأصل `(0,0)` عند نقطة تلامس القدمين بالأرض في مركز الشخصية، `x` الموجب نحو الأمام (اتجاه `facing`)، و`y` الموجب إلى الأعلى. كما يحتوي:
  - `alpha` (number): شفافية الرسم (1 في الأحياء، `CONFIG.colors.deadAlpha` عند الموت).
  - `color` (string): لون الرسم (`#ffffff` خلال أول `hurtFlashFraction` من حالة `hurt`، ولون الشخصية عدا ذلك).
  - `lying` (boolean): `true` فقط عندما `state === 'dead'`.

- `drawStickFigure(ctx, fighter) -> undefined`: تستدعي `computeStickPose`، تحوّل كل مفصلة إلى إحداثيات canvas وفق `canvasX = fighter.x + local.x * fighter.facing` و`canvasY = fighter.y - local.y`، وتخزن النتيجة في `fighter.pose` بنفس أسماء المفاصل لكن **بإحداثيات canvas الفعلية**. ثم ترسم بـ `ctx.save()` مع `lineCap/lineJoin = 'round'` و`lineWidth = CONFIG.stick.lineWidth`، و`strokeStyle/fillStyle = pose.color`، و`globalAlpha = pose.alpha`: الجذع (رقبة–حوض)، الذراعان (كتف–كوع–يد)، الرجلان (حوض–ركبة–قدم) بمسار واحد لكل مجموعة، ثم الرأس دائرة ممتلئة نصف قطرها `headRadius` في `head`، ثم `ctx.restore()`. إذا كان `CONFIG.debug.showSkeleton` صحيحاً ترسم لوحة التشخيص بعد `restore`.

- دوال مساعدة عامة (داخلية لـ `stickman.js`):
  - `stickClamp01(value) -> number` و`stickClamp(value, min, max) -> number`: تحديد القيم.
  - `stickSmoothstep(value) -> number`: تخفيف `t*t*(3-2t)`.
  - `stickEaseIn(value) -> number`: تخفيف `t*t`.
  - `stickDownPoint(origin, angle, length) -> {x, y}`: نقطة طرف عظمة من زاوية مقيسة من الأسفل (موجب نحو الأمام).
  - `stickUpPoint(origin, angle, length) -> {x, y}`: نقطة طرف عظمة من زاوية مقيسة من الأعلى (موجب ميل للأمام).
  - `stickSolveLeg(footX, footDrop, kneeForward) -> {thigh, shin}`: حل زاويتي الفخذ والساق للوصول إلى قدم عند نقطة محلية مع ثبات الطولين.
  - `stickIdleLegs(animTime) -> {front, back}`: زاويتا رجلَي وضعية الوقوف مع التنفس.
  - `stickBuildSkeleton(params) -> skeleton`: Forward Kinematics لكل المفاصل من حوض وجذع وزوايا أطراف.
  - `stickIdleParams(animTime) -> params`, `stickWalkParams(fighter) -> params`, `stickAttackParams(fighter) -> params`, `stickHurtParams(fighter) -> params`: معاملات الزوايا لكل حالة.
  - `stickAttackWeights(progress) -> {windup, strike}`: أوزان التحضير والضربة من `attackProgress`.
  - `stickTranslate(skeleton, dx, dy) -> undefined`, `stickLowestJointY(skeleton) -> number`, `stickRotate(skeleton, angle) -> undefined`: تحويلات على الهيكل المحلي.
  - `stickDeadSkeleton(fighter) -> skeleton`: الهيكل المرتخي مع دوران السقوط وتثبيت الارتفاع.
  - `stickTraceLimb(ctx, start, middle, end) -> undefined`: `moveTo/lineTo/lineTo`.
  - `drawStickDebug(ctx, fighter) -> undefined`: نقاط المفاصل الحمراء وخط المركز والخط الأفقي بطول `attackRange` عند ارتفاع الكتف الأمامي.

### `fighter.js`

- خصائص جديدة في `Fighter`:
  - `animTime` (number): الزمن المتراكم بالثواني، يزيد بـ `dt` في كل `update` حتى عند الموت.
  - `walkPhase` (number): طور المشي بالراديان، يزيد بمقدار `(step / CONFIG.stick.strideLength) * 2π` لكل خطوة فعلية.
  - `deadTimer` (number): يبدأ 0 ويزيد بـ `dt` فقط عندما `state === 'dead'`.
  - `pose` (object): يبدأ `{}` ويملؤه `drawStickFigure` بإحداثيات canvas لكل المفاصل الـ13.
- `get attackProgress -> number`: إذا `state === 'attack'` ترجع `clamp(1 - stateTimer / CONFIG.fighter.attackDuration, 0, 1)`، وإلا 0.
- `get hurtProgress -> number`: إذا `state === 'hurt'` ترجع `clamp(1 - stateTimer / CONFIG.fighter.hurtDuration, 0, 1)`، وإلا 0.
- `update(dt, opponent) -> void`: نفس المنطق السابق مع إضافة `animTime += dt` في أولها و`deadTimer += dt` داخل فرع `dead` قبل الخروج.

### `game.js`

- `drawHealthBar(fighter) -> void`: أصبح `bottom = fighter.y - CONFIG.stick.height - CONFIG.healthBar.offsetY` والباقي كما كان.
- `drawFighter(fighter) -> void`: تستدعي `drawStickFigure(ctx, fighter)` فقط.

## 4. إضافات CONFIG

| المفتاح | القيمة الحالية | ملاحظات |
|---|---:|---|
| `stick.lineWidth` | 4 | سماكة الخطوط |
| `stick.headRadius` | 9 | |
| `stick.neckGap` | 3 | |
| `stick.torsoLength` | 26 | |
| `stick.thighLength` | 18 | |
| `stick.shinLength` | 18 | |
| `stick.upperArmLength` | 14 | |
| `stick.forearmLength` | 14 | |
| `stick.strideLength` | 60 | |
| `stick.breathSpeed` | 3 | |
| `stick.breathAmount` | 1 | |
| `stick.fallDuration` | 0.45 | |
| `stick.hurtFlashFraction` | 0.4 | |
| `stick.height` | `18 + 18 + 26 + 3 + 9 * 2` = 83 | محسوب كطلب المهمة؛ الناتج 83 لا 82 |
| `stick.pose.*` | انظر أدناه | إضافة لم تطلبها المهمة صراحة لكنها لازمة لقاعدة «كل رقم له معنى في CONFIG» |
| `debug.showSkeleton` | `false` | |
| `debug.pointRadius` | 2 | |
| `debug.lineWidth` | 1 | |
| `debug.color` | `#ef4444` | |

تفاصيل `stick.pose` (كل الزوايا بالراديان):
- عام: `shoulderDrop: 2`, `shoulderOffset: 1.2`.
- `idle`: `torsoLean: 0.08`, `footSpread: 7`, `legExtension: 32.5`, `frontUpperArm: 0.55`, `frontForearm: 1.95`, `backUpperArm: 0.38`, `backForearm: 1.8`.
- `walk`: `legSwing: 0.55`, `kneeBend: 0.7`, `armSwing: 0.4`, `torsoLean: 0.12`.
- `attack`: `windupEnd: 0.3`, `strikeEnd: 0.6`, `windupTorsoLean: -0.08`, `strikeTorsoLean: 0.235`, `strikeHipShift: 3.2`, `windupFrontUpperArm: -0.45`, `windupFrontForearm: 2.1`, `strikeFrontUpperArm: Math.PI / 2`, `strikeFrontForearm: Math.PI / 2`, `strikeBackUpperArm: -0.35`, `strikeBackForearm: 2`, `strikeFrontThigh: 0.55`, `strikeFrontShin: -0.05`, `strikeBackThigh: -0.55`, `strikeBackShin: 0.05`.
- `hurt`: `torsoLean: -0.315`, `headTilt: -0.28`, `frontUpperArm: 1`, `frontForearm: 2.1`, `backUpperArm: -0.65`, `backForearm: -0.15`, `frontThigh: 0.45`, `frontShin: -0.45`, `backThigh: -0.62`, `backShin: 0.18`.
- `dead`: `torsoLean: 0`, `headTilt: 0`, `fallAngle: Math.PI / 2`, `frontUpperArm: 0.06`, `frontForearm: 0.12`, `backUpperArm: -0.06`, `backForearm: -0.12`, `frontThigh: 0.12`, `frontShin: 0.03`, `backThigh: -0.18`, `backShin: -0.04`.

محذوف: `CONFIG.fighter.size`. أُبقي `CONFIG.fighter.attackLunge` و`hurtRecoil` بقيمهما (4 و3) لأنهما لم يُطلب حذفهما، وهما غير مستخدمين الآن في الرسم.

## 5. ترتيب السكربتات وترتيب الإطار

السكربتات في نهاية `index.html`:
1. `config.js`
2. `stickman.js`
3. `fighter.js`
4. `game.js`

كل إطار في `gameLoop(timestamp)`:
1. حساب `dt` مع سقف `CONFIG.maxDeltaTime`.
2. `update(dt)`:
   - `blue.update(dt, red)` ثم `red.update(dt, blue)` (كل منهما: `animTime`، `attackCooldown`، ثم فرع `dead` أو `attack/hurt` أو الحركة وتحديث `walkPhase`).
   - إذا كان هناك فائز يتوقف.
   - `first.tryAttack(second)` ثم `second.tryAttack(first)` حسب `firstStriker`.
   - فحص `dead` لتحديد `endRound`.
3. `render()`:
   - `drawBackground()`.
   - `drawHealthBar(blue)` ثم `drawHealthBar(red)`.
   - `drawFighter(blue)` ثم `drawFighter(red)`، وكلاهما `drawStickFigure(ctx, fighter)` التي تنفذ: `computeStickPose` → تحويل إلى canvas وحفظ `fighter.pose` → `save` → `beginPath` → مسارات الأطراف → `stroke` → `beginPath` → `arc` للرأس → `fill` → `restore` → (اختياري) `drawStickDebug`.
4. `requestAnimationFrame(gameLoop)`.

## 6. قرارات التصميم

- وضع كل ثوابت الوضعيات (`stick.pose`) داخل `CONFIG` بدل أرقام داخل `stickman.js` التزاماً بقاعدة «كل رقم له معنى في CONFIG».
- حساب زوايا رجلَي `idle` بحل هندسي (`stickSolveLeg`) بدل زوايا ثابتة، حتى يتحرك الجسم بالتنفس وتبقى القدمان مثبتتين على الأرض.
- استخدام `legExtension` كمسافة رأسية من الحوض إلى القدم في `idle` أقل من مجموع الفخذ والساق (32.5 من 36) لإظهار انثناءة خفيفة في الوقفة القتالية.
- دمج رسم خطوط الشخصية في `beginPath/stroke` واحد (الجذع والذراعين والرجلين) ثم مسار منفصل للرأس الممتلئ، لتقليل استدعاءات الرسم.
- تثبيت الجسم كله رأسياً بعد الحساب بحيث تكون أخفض قدم عند `y = 0` قبل أي حركة تنفس أو ارتجاج، كما طُلب.
- في `dead` يُثبَّت أخفض مفصل على ارتفاع `lineWidth / 2` بدلاً من القدم فقط، حتى لا يغوص أي جزء في خط الأرض أثناء الدوران.
- إضافة نقطة الكتفين على بعد `shoulderDrop` أسفل الرقبة و`shoulderOffset` على جانبَي محور الجذع لفصل الذراعين بصرياً.
- في `attack`، الانتقال بين الوضعيات يتم بخلط ثلاثي (idle → windup → strike → idle) عبر `smoothstep` بدل وصلات حدّية.
- في `hurt`، الاعتماد على `hurtProgress` مع `smoothstep` مقلوب، فيبلغ التأثر ذروته عند بداية الحالة ثم يعود تدريجياً.
- إضافة `pointRadius`, `lineWidth`, `color` إلى `CONFIG.debug` بدل ثوابت داخل دالة التشخيص.
- اختبار المحاكاة يقارن `CONFIG.stick.height === 83` بدل 82 لأن الصيغة المعطاة في المهمة تعطي 83 فعلياً، والمهمة قالت «حوالي 82».

## 7. انحرافات عن التعليمات

- لا يوجد انحراف جوهري. ملاحظات دقيقة:
  - `CONFIG.stick.height` قيمته 83 وليس 82، لأن الصيغة المنصوص عليها `thighLength + shinLength + torsoLength + neckGap + headRadius*2` تساوي 83.
  - «الكتفان في العمليا في نفس النقطة تقريباً» طُبقت بفصل 1.2 بكسل ونزول 2 بكسل عن الرقبة، ضمن المسموح («يمكن وضع الكتف على بعد صغير من الرقبة»).
  - `CONFIG.fighter.attackLunge` و`hurtRecoil` أُبقيا كما هما ولم يُحذفا؛ غير مستخدمين في الرسم الجديد.

## 8. الاختبارات

- `node --check config.js && node --check stickman.js && node --check fighter.js && node --check game.js`: نجحت الأربعة.
- `node tests/simulate.js`: خرج بالرمز 0، **40235 تأكيداً ناجحاً و0 فاشل**. المخرجات:
  - `16.67ms: blue -> red -> blue; durations 12.07s, 12.07s, 12.07s`
  - `33.33ms: blue -> red -> blue; durations 12.47s, 12.47s, 12.47s`
  - `6.94ms: blue -> red -> blue; durations 12.12s, 12.12s, 12.12s`
  - `50ms: blue -> red -> blue; durations 12.10s, 12.10s, 12.10s`
  ويشمل الفحص لكل خطوة زمنية: الفائزين الثلاثة، صحة الفائز 4 والخاسر 0، أن الضرر لكل ضربة 8 وأن عدد الضربات 13/12، الحالة ضمن الخمس، الصحة ضمن [0,100]، عدم حدوث استثناءات أثناء التحديث/الرسم، إعادة الضبط عند «إعادة اللعب»، وأن `CONFIG.fighter.size` غير موجود.
- اختبار الهيكل ضمن `tests/simulate.js`: نقية `computeStickPose`، إحداثيات منتهية للمفاصل الـ13، أطوال العظام الثمانية ثابتة بخطأ < 0.01، أخفض قدم في [0, 0.01] لغير الميت، وفي `dead` عند 0.45 و1 كل النقاط بين 0 و`3*lineWidth`؛ شمل: `idle` عند 4 قيم (0، π/6، π/3، 1.4)، `walk` عند 6 أطوار (0، π/2، π، 3π/2، 0.7، 2.3)، `attack` عند 11 قيمة من 0 إلى 1 بخطوة 0.1، `hurt` عند 9 قيم (0، 0.1، 0.2، 0.3، 0.39، 0.4، 0.5، 0.7، 1) مع التحقق من اللون الأبيض قبل 0.4 ولون الشخصية بعده، و`dead` عند أزمنة 0 و0.15 و0.2 و0.3 و0.45 و1. كما يفحص اختبار المعرض أن `computeStickPose` تتعامل مع `facing` بقيمتي 1 و-1.
- اختبار المتصفح الفعلي عبر المعاينة على `http://127.0.0.1:8765`:
  - `index.html`: لا أخطاء Console ولا طلبات فاشلة؛ عند التحميل انتهت الجولة الأولى بفوز الأزرق، وبعد «إعادة اللعب» انتهت الجولة الثانية بفوز الأحمر (وكان اللاعب الخاسر مستلقياً).
  - `tests/pose-gallery.html`: حُمّل مع 200 لـ `config.js` و`stickman.js` و`fighter.js`، ولا أخطاء Console.
- لقطات محفوظة: `reports/task-2-gallery.png` (المعرض)، `reports/task-2-fight.png` (قتال مع وميض الإصابة الأبيض)، `reports/task-2-end.png` (فوز الأزرق والجسم الأحمر مستلقٍ على الأرض).
- لم يتعذر تشغيل أي اختبار.

## 9. مشاكل معروفة وأشياء تحتاج انتباه

- `fighter.pose` يُملأ فقط عند الرسم؛ قبل أول `render` (أو في اختبارات الوحدات فقط) يكون `{}`. أي مهمة قادمة تريد المفاصل خارج الرسم يجب أن تستدعي `computeStickPose` أو تنتظر إطاراً واحداً.
- `fighter.pose` يحمل إحداثيات canvas بعد التحويل بالـ `facing`؛ عند تغير `facing` لا يلزم تعديله لأنه يُعاد حسابه في كل رسم، لكن لا يُعتمد عليه بين رسمتين.
- عرض الرأس كامل الامتلاء يجعله يشبه «قرصاً» أثناء الاستلقاء؛ مقصود ومطابق للتعليمات.
- عند الموت، انعكاس `facing` ثابت؛ إذا ماتت الشخصية وهي تواجه عكس اتجاهها النهائي فلن يتغير سقوطها لأن `facing` لا يُحدَّث في `dead` (وهذا مطابق للمنطق الحالي).
- شريط الصحة يبقى فوق نقطة القدمين عندما يكون الجسم مستلقياً، وقد يتداخل بصرياً مع الشريط الآخر عند تقارب المقاتلين، كما ظهر في لقطة القتال.
- في المعرض، أطوار المشي تبدو متقاربة لأن `armSwing` و`legSwing` صغيران نسبياً (0.4 و0.55 راديان).
- `CONFIG.fighter.attackLunge` و`hurtRecoil` بقيا كقيم ميتة (غير مستخدمة)؛ يجب ألا تفترضهما مهمة قادمة بوصفهما مؤثرين بصريين فعليين.
- خادم المعاينة في `.freebuff/preview-server.js` مؤقت وليس جزءاً من اللعبة؛ اللعبة نفسها لا تحتاجه.

## 10. اقتراحات للمهمة التالية

- اقرأ موضع اليد من `fighter.pose.frontHand` (إحداثيات canvas) لوضع سلاح؛ لرسم اتجاه السلاح استخدم أيضاً `frontElbow` لحساب المتجه.
- إن أضفت أسلحة أو مؤثرات فاحرص على رسمها **بعد** `drawStickFigure` (التي تملأ `fighter.pose`) وبنفس ترتيب `render`.
- إن احتجت عمقاً بصرياً أكبر للشخصيتين يمكن لاحقاً فصل رسم الذراع الخلفية بلون أغمق، لكن ذلك تغيير بصري جديد يحتاج تفويضاً.
- لوحات `CONFIG.debug` جاهزة؛ فعّل `showSkeleton: true` عند فحص أي وضعية جديدة.
- ملاحظات بصرية يمكن تحسينها في مهمة لاحقة: كبر انثناء الركبة في المشي قليلاً، وتوضيح انثناء الركبة الأمامية في `idle`، وجعل سقوط الميت أسرع قليلاً في بدايته (حالياً `easeIn` تربيعي يبدو بطيئاً في أول 0.15 ثانية).
- أي مهمة تمسّ المنطق القتالي يجب أن تعيد تشغيل `node tests/simulate.js`؛ التوقعات الحالية تضبط أرقام 13/12 و4/0 بدقة.
