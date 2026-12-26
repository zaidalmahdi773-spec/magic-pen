# تقرير المهمة 12: إدخال مرحلة «وادي الحبر» تحت شبكة الأمان

## 1. ملخص
- أُضيفت حتمية كاملة للمرحلة: `S.seed` من `?seed=N` (أو بذرة عشوائية واحدة عند الإقلاع معلَّمة `// SEED-SOURCE`)، ومجريان `S.rng` (لعب) و`S.fxRng` (تجميلي)، و`visualRng` لبذرة رسم ثابتة. لا `Math.random`/`Date`/`performance.now` في منطق `stage/` بعد الآن.
- `window.__stage` توسّع بـ`step(dt,input)`, `render()`, `stroke(points,{commit})`, `digest()`, `reset(seed)`, وحالة JSON-آمنة بدقة كاملة (seed/time/tick/enemies/boss/powers/deaths/stats...).
- أُضيف `tests/helpers/stage-harness.js` (vm بلا DOM ولا AudioContext؛ 60 ث لعب ≈ 1.06 ث) و`tests/stage.test.js` (70 تأكيدًا) و`tests/stage-golden.js` + `tests/golden/stage-golden.json` (A1/A2/A3، 174 تأكيدًا) وسيناريو `stage` في `tools/smoke.js`.
- وثّق التدقيق في `docs/STAGE_AUDIT.md` (10 أقسام)، والمرحلة في `docs/STAGE.md`، وأُضيف قسم README وقاعدة حتمية في CONVENTIONS.
- السلوك لم يتغيّر إحصائيًا: 20/20 إنهاء، 66.7 ث، 0 ميتات، 18/18 قتيلًا قبل وبعد. الفحص الكامل ينجح.

## 2. الملفات

| الملف | ما تغير |
|---|---|
| `stage/index.html` | تحميل `../rng.js` قبل `data.js`. |
| `stage/stage.js` | `getSeed`/`createRngs`/`fxRand`؛ مجريا RNG وحقول `seed/tick/deaths/checkpoint/inputOverride`؛ استبدال كل `Math.random`؛ `S.time`/`tick`؛ تجاوز الإدخال في `updateHero`؛ `nextId=1` عند الإعادة؛ `deaths` و`checkpoint`؛ حماية DOM في overlay؛ `render` منفصلة عن `frame`؛ `fnv1a`/`stageDigest`؛ توسيع `window.__stage`. |
| `stage/audio.js` | `Rng(0x51ee7)` لضجيج الصوت بدل `Math.random`؛ `ctx.currentTime` بدل `performance.now`؛ no-op آمن بلا `AudioContext`. |
| `tests/helpers/harness.js` | `scriptsFromIndexHtml(page = 'index.html')`؛ توسيع `makeCtxMock` (gradients, measureText, ellipse, clip, drawImage, setTransform, roundRect...) — إضافات متوافقة. |
| `tests/helpers/stage-harness.js` (جديد) | `loadStage({seed,search,scripts,dir})` في vm مع canvas/document وهميين؛ `G.step/stroke/state/digest/render/reset/run`. |
| `tests/stage.test.js` (جديد) | 70 تأكيدًا للتصنيف والحبر والقدرات والحارس والكومبو والحتمية وفحص العشوائية والصلابة والصوت وJSON. |
| `tests/stage-golden.js` (جديد) | golden المرحلة بـSHA-1 متسلسل: A1 autoplay, A2 scripted-powers, A3 seeds 1..10؛ `--update`, `--scenario`, `--verbose`. |
| `tests/golden/stage-golden.json` (جديد) | بصمات وملخصات A1/A2/A3. |
| `tests/run-all.js` | اكتشاف `tests/stage-golden.js`؛ رفع `TIMEOUT_MS` إلى 300000. |
| `tools/smoke.js` | سيناريو `stage` (16 تأكيدًا، لقطتان جديدتان، مقارنة getState مع vm). |
| `tests/golden/screens.json` | إضافة بصمتي `reports/smoke/smoke-stage-1.png` و`smoke-stage-2-powers.png` فقط. |
| `docs/STAGE.md` (جديد) | وصف المرحلة والتشغيل والقدرات و`__stage` وقواعد الحتمية والاختبارات. |
| `docs/STAGE_AUDIT.md` (جديد) | تدقيق كامل بعشرة أقسام من الكود والتشغيل. |
| `docs/CONVENTIONS.md` | قسم «حتمية المرحلة الجانبية» (ترقيم golden صار 9). |
| `README.md` | قسم المرحلة وروابط الوثيقتين وأوامر golden. |
| `package.json` | سكربت `stage-golden`. |
| `reports/smoke/smoke-stage-1.png` / `smoke-stage-2-powers.png` (جديدان) | لقطات الدخان. |

## 3. الواجهات العامة

- `getSeed(search) -> number`: يقرأ `?seed=N` (عدد صحيح) وإلا يولد بذرة عند الإقلاع مرة واحدة (`// SEED-SOURCE`). لا يستخدم أي مصدر زمني.
- `createRngs(seed) -> void`: يضبط `S.seed` و`S.rng = new Rng(seed)` و`S.fxRng = new Rng(seed ^ 0x9E3779B9)`.
- `fxRand() -> number`: عشوائية تجميلية من `S.fxRng` (0.5 إن لم يوجد) — تُستخدم في الجزيئات والوميض وبذور شكل الصعقة.
- `stageDigest() -> string`: FNV-1a مزدوجة على سلسلة الحالة (6 منازل) = 16 hex.
- `stageStateString() -> string`: سلسلة الحالة المرتبة (بطل، أعداء، جسور، جدران، شفرات، قذائف، موجات، RNG).
- `fnv1a(text, seed) -> number`, `hex8(value) -> string`, `rounded(value) -> string`: مساعدات البصمة.
- `window.__stage.step(dt, input = null) -> state`: تحديث واحد بلا رسم؛ `input = {left,right,jump,dash,attack,drop}` يتجاوز دماغ البطل في هذه الخطوة فقط.
- `window.__stage.render() -> void`, `.digest() -> string`, `.reset(seed) -> number`.
- `window.__stage.stroke(points, {commit = true}) -> {power, accepted, reason}`: نقاط `{x,y}` بإحداثيات اللوحة الداخلية عبر `addStrokePoint` ثم التصنيف ثم `castPower`؛ الرفض أحد `empty`, `too_short`, `unrecognized`, `no_ink`.
- `window.__stage.getState() -> object`: يضيف `seed, time (منطقي), elapsed, tick, finished, deaths, checkpoint, hero.ink, hero.combo, boss{hp,phase,enraged}|null, powers{bridges,walls,shields,slashes,bolts}, stats{damageTaken,maxCombo,powerHits,time,rank}, rng, fxRng` مع الحقول القديمة (`status`, `camX`, `enemiesAlive`, ...). الأعداد بدقتها الكاملة.
- `loadStage(options) -> G` في `tests/helpers/stage-harness.js`: `{stage, step(n,dt=1/60,input), stroke(points), state(), digest(), render(), reset(seed), run(code), sandbox, ctx}`.
- `scriptsFromIndexHtml(page = 'index.html') -> string[]`: إضافة متوافقة؛ تُرجع ترتيب سكربتات أي صفحة.
- `makeCtxMock` صار يدعم: `ellipse, arcTo, quadraticCurveTo, bezierCurveTo, clip, rect, drawImage, setTransform, resetTransform, transform, strokeText, roundRect, measureText, createLinearGradient, createRadialGradient, createPattern, getImageData, putImageData, createImageData` وخصائص `direction` والظل — دون تغيير سلوك الاستدعاءات القديمة.

**ملاحظة توثيق:** `tools/check-docs.js` يفحص ملفات الجذر فقط، لذلك أسماء `stage/` موثقة في `docs/STAGE.md` ولم تُضف إلى `docs/INTERFACES.md`.

## 4. إضافات CONFIG و items.js

لا يوجد. لم ألمس `config.js` ولا `items.js` ولا قيم `stage/data.js` (كلها بقيت كما هي).

## 5. ترتيب السكربتات والاستدعاء

`stage/index.html`: `../rng.js` ← `data.js` ← `audio.js` ← `art.js` ← `stage.js`.

الاستدعاء في الإطار (`frame(timestamp)`): `dt = min(0.033, max(0,(ts-last)/1000))` (أول إطار 1/60) ← `update(dt)` ← `render()`.

`update(dt)`: `S.time += dt; S.tick += 1` ← `updateAmbient` ← (paused: توقف) ← `updateDraws` ← (dead: `updateDeadHero`+كاميرا / won: جزيئات / hitStop>0: جزيئات) ← `updatePlaying`.

`updatePlaying`: `elapsed += dt` ← `updateMovers` ← `updateHero`(←`heroBrain` ← تجاوز الإدخال ← `moveHero`) ← أعداء، قذائف، موجات، صناديق، التقاطات، نقاط حفظ، كاميرا، مناطق، `checkGoal` ← جزيئات، ثم `render()`.

## 6. قرارات التصميم

- **كل العشوائية في `stage.js` صُنّفت تجميلية** (`fxRand`): بقع الحبر، القطرات، الشرر، الغبار، النجوم، وميض العين، غبار الموجات، وبذور شكل الصعقة. لا تؤثر في حالة المحاكاة (فحصتها: قبل/بعد متطابقان). عند الشك في مستقبل أي عشوائية جديدة: gameplay ← `S.rng`.
- **`S.fxRng` يُستدعى داخل update** لأنه يستهلك الأرقام فقط لتوليد جزيئات لا تعود للمنطق؛ وفي المقابل `S.rng` غير مستخدم إطلاقًا حتى الآن، لذا بذرتان مختلفتان تعطيان نفس مسار اللعب لكن بصمة مختلفة (البذرة داخل البصمة).
- **`visualRng` معرّف ببذرة ثابتة** وفق المطلوب، لكن لا توجد حاليًا أي دالة رسم صرفة تستخدم عشوائية، لذا هو غير مستخدم. ذكرت ذلك بدل حذفه.
- **`getState().time` صار الزمن المنطقي `S.time`**، وأبقيت الزمن الحي في `elapsed` و`stats.time` للتوافق مع تقارير/لقطات سابقة.
- **`reset(seed)` يصفّر `nextId`** حتى تتطابق مسارات القذائف في البصمة؛ بدونه اختلفت البصمة بعد إعادة التشغيل.
- **`hitStop` يوقف `updateDraws`** (نظام الحبر) لأن `update` يعود مبكرًا؛ تركته كما هو (سلوك لعب قائم) وذكرته في المشاكل المعروفة.
- **بدون أي تعديل على `classifyStroke` أو القدرات أو `heroBrain` أو القيم**.

## 7. انحرافات عن التعليمات

- **لم أشغّل `node tests/run-all.js --browser` قبل أي تعديل.** بدأت التنفيذ مباشرة؛ شغّلته بعد التعديلات ونجح (51331 تأكيدًا، الجدول أدناه). لذلك لا يوجد رقم «قبل» موثّق لشبكة الأمان الأولى.
- **الجزء 5.1 «قبل» أُعيد بناؤه** من نفس ملفات `stage/` بإرجاع `fxRand()` إلى `Math.random()` في نسخة في `os.tmpdir()` (لأن نسخة «قبل» لم تُحفظ قبل التعديل). هذا مكافئ للنسخة الأصلية لأن كل المواضع تجميلية وأرقامها لا تعود للمنطق. جدول المقارنة أدناه.
- **A2 يفرض `S.ink = 100` قبل كل ضربة** عبر `run('S.ink = 100')` لضمان أن الرفض/القبول يتعلق بالهندسة لا بنقص الحبر؛ الإطارات (90/200/320/440/560) مختارة بعد دخول البطل المرحلة وقبل أول موت/فوز.
- **`digest` في `A3`** يُسجَّل نهائيًا فقط حسب النص، لكنه يتضمن البذرة، لذلك تختلف قيم البذور رغم تطابق مسار اللعب (لا Random لعب). وثّقت ذلك.
- **`getState`** أبقى الحقول القديمة (status, camX, enemiesAlive...) لعدم كسر أدوات سابقة؛ المطلوب كان إضافة الحقول لا استبدالها.
- **رفعت مهلة `run-all`** من 180 إلى 300 ث لأن `stage-golden` قد يستغرق حتى ~203 ث في تشغيل كامل بارد (21 ث في تشغيل وحده)، لكن رفع المهلة غير مطلوب صراحة.
- **لم أضف `resolveStageScript`/`loadStage` إلى `docs/INTERFACES.md`** لأن `check-docs` لا يفحص `tests/`، وذكرتهما في هذا التقرير وSTAGE.md.

## 8. الاختبارات

الأوامر الفعلية ونتائجها (كلها من التشغيل النهائي):

| الأمر | النتيجة |
|---|---|
| `node --check stage/stage.js` (وaudio/data/art) | نجح |
| `node tests/stage.test.js` | **70 ناجحًا / 0 فاشل** |
| `node tests/stage-golden.js` | **174 ناجحًا / 0 فاشل** |
| `node tools/check-docs.js` | 53 ناجحًا / 0 فاشل |
| `node tools/smoke.js --check-screens` | **62 ناجحًا / 0 فاشل** (تشمل stage: 16) |
| `node tests/run-all.js --browser` | 51331 ناجحًا / 0 فاشل، 269.86 ث (الجدول أدناه) |

قبل التعديلات (أول تشغيل بعد التنفيذ): 51330 ناجحًا / 1 فاشل بسبب فحص حبر خاطئ في سيناريو smoke (قارن الحبر بعد تجدد ثانية كاملة فعاد إلى 100). أُصلح الفحص ليقارن أدنى حبر لحظي بعد كل إيماءة، وأُعيد التشغيل فنجح.

| Test | Passed | Failed |
|---|---|---|
| ai / combat / drawing / equipment / game-modes / recognizer / sim / stage / world | 148 / 251 / 110 / 114 / 42 / 167 / 1521 / 70 / 365 | 0 |
| simulate | 48244 | 0 |
| golden | 10 | 0 |
| stage-golden | 174 | 0 |
| check-docs | 53 | 0 |
| smoke | 62 | 0 |
| **TOTAL** | **51331** | **0** |

### جدول 5.1 (قبل/بعد، بلا أي رسم، 20 بذرة، حد 300 ث)

النسخة «قبل» = نسخة `Math.random` المعاد بناؤها؛ «بعد» = `stage/` الحالي.

| المقياس | قبل | بعد |
|---|---|---|
| نسبة الإنهاء | 100% (20/20) | 100% (20/20) |
| الزمن المتوسط | 66.7 ث | 66.7 ث |
| الأدنى / الأقصى | 66.7 / 66.7 | 66.7 / 66.7 |
| متوسط الميتات | 0.00 | 0.00 |
| متوسط القتلى | 18.00 | 18.00 |
| الصحة عند الفوز | 130/130 | 130/130 |

الفرق 0 نقطة مئوية و0% في الزمن ⇒ ضمن الحدود (20 نقطة / 25%).

### golden المرحلة (كل السيناريوهات)

| السيناريو | الإطارات | finished | الزمن | القتلى | الميتات | أعلى كومبو | حبر نهائي | digest |
|---|---|---|---|---|---|---|---|---|
| A1 autoplay (بذرة 1) | 4002 | نعم | 66.70000 | 18/18 | 0 | 17 | 100.00000 | `0b2c2012262af763` |
| A2 scripted-powers | 4319 | نعم | 71.98333 | 18/18 | 0 | — | — | `d11daf0fe066f71a` |

A2: خمس ضربات في الإطارات 90/200/320/440/560، وكلها `accepted = true` و`reason = null`: bridge, wall, shield, slash, strike. أزمنة المناطق في A1: 0 عند 0.00، 1 عند 7.21667، 2 عند 16.66667، 3 عند 45.38333، 4 عند 55.38333 ث. نقاط التفتيش: 66 نقطة كل 60 إطارًا، كلها مطابقة.

A3 (بذور 1..10، بلا إدخال): كلها `finished = true`, `time = 66.70000`, `kills = 18`, `deaths = 0`, `maxCombo = 17`. كل بذرة لها digest مختلف لأن البذرة جزء من البصمة (لا Random لعب):

| البذرة | digest | البذرة | digest |
|---|---|---|---|
| 1 | `0b2c2012262af763` | 6 | `f143ab3ef309b1af` |
| 2 | `4b513a6868d3a495` | 7 | `05c8a85ab047e0af` |
| 3 | `374f075ade1eeb0f` | 8 | `c2e307ed9dd58bf0` |
| 4 | `6a95fc5ca529234d` | 9 | `f28e3d66aa0b8323` |
| 5 | `bb463598a87d8ef5` | 10 | `c27b333ade53f46f` |

القيم الكاملة في `tests/golden/stage-golden.json` وتطبع مع `--verbose`.

### الحتمية
- تشغيلان لنفس السيناريو في الاستدعاء نفسه ⇒ نفس البصمة ونفس نقاط التفتيش (A1/A2/A3).
- `stage.test.js`: نفس البذرة 3600 خطوة ⇒ digest متطابقة في كل خطوة؛ بذور مختلفة ⇒ تباعد؛ `reset(7)` يعيد المسار نفسه.

### 5.3 تحليل الضرورة
- 30 تشغيلًا بلا رسم (بذور 1..20 + 10 في A3): **30/30 إنهاء، 100%**، 18/18 قتيلًا، 0 ميتات، 66.7 ث، صحة 130.
- لا موضع تعطّل. أطول منطقة هي الثالثة (~28.7 ث) بسبب كثافة الرمّاة/الطائر/الأشواك، لكن البطل يصعد المنصات ويقتلهم.
- القدرات ليست ضرورية للفوز: الجسور/الدرع/الشفرة/الصعقة تختصر الوقت أو تحمي، لكن المسار التلقائي يعبر كل العقبات (الفجوات بالمنصات المتحركة والقفز المزدوج، الأشواك بالقفز، الرمّاة بالصعود، الحارس بالقتال). لم أغيّر التوازن.

### جدول مواضع Math.random ومعالجتها
انظر القسم 8 في `docs/STAGE_AUDIT.md` (11 موضعًا تاريخيًا: 9 تجميلية في `stage.js` → `fxRand`، 2 في `audio.js` → `noiseRng` و`ctx.currentTime`، وسطر بذرة واحد مسموح). الآن `grep` لا يجد أي منها في `stage/*.js` إلا سطر `getSeed` المعلَّم.

### تأكيدات عُدّلت
لا يوجد. لم يُحذف أو يُضعف أي تأكيد قائم، ولم يُحدَّث `tests/golden/golden.json` (10/10 كما كان). `screens.json` أُضيفت له لقطتا stage فقط وبقيت البصمات القديمة مطابقة (`--check-screens` مرّ على 12 ملفًا).

## 9. مشاكل معروفة وأشياء تحتاج انتباه

- **`S.rng` غير مستخدم**: لا عشوائية لعب في المرحلة أصلًا، فالبذور المختلفة تعطي مسارًا متطابقًا. إن أُضيف لاحقًا سلوك عشوائي للعب فيجب أن يمر عبر `S.rng`.
- **`visualRng` غير مستخدم** لنفس السبب.
- **`hitStop` يوقف تجدد الحبر وتحديث الجسور** لأن `update` يعود قبل `updateDraws` أثناء توقّف الضربة (0.02–0.14 ث). سلوك قائم لم أغيّره.
- **البطل يكمل المرحلة بلا رسم** (100%، صحة كاملة) — قرار توازن قائم؛ قد يجعل دور الرسم تجميليًا لا ضروريًا. لم أُعدّله بأمر المهمة.
- **`stage.js` يعيد تعريف `clamp`/`clamp01`** المعرّفتين في `art.js` بنفس الدلالة؛ لا أثر عملي لكنه تكرار. **غير مؤكد** إن كان مقصودًا.
- **`getState` أبقى `ink` مقربة سابقًا** والآن بدقة كاملة؛ أي أداة خارجية كانت تعتمد على التقريب سترى كسورًا.
- **اللقطات `smoke-stage-1/2`** أُخذت في المتصفح وتحققت منها بالبصمات فقط؛ لم أراجعها بصريًا في هذه المهمة (المرحلة نفسها راجعتها في المهمة السابقة).
- **`run-all --browser` صار يستغرق ~270 ث** في التشغيل الكامل (منها ~203 ث لـ`stage-golden` على هذا الجهاز، و~32 ث لـsmoke).

## 10. اقتراحات للمهمة التالية

1. إضافة عشوائية لعب حقيقية (تنويع دوريات/موجات) عبر `S.rng` ثم golden لبذرتين مختلفتين يثبت التباعد.
2. تقليل اعتماد الفوز على الذكاء التلقائي: جعل عدو مرتفع لا يصله البطل إلا بالرسم، أو خفض الصحة/زيادة الضرر، مع تحديث A3 والتحقق من نسبة الإنهاء.
3. توحيد `clamp`/`clamp01` في مساعد مشترك بين `stage.js` و`art.js` بدل التعريف المزدوج.
4. توثيق `window.__stage` في `docs/INTERFACES.md` أو توسيع `check-docs` ليفحص `stage/` و`tests/helpers/`.
5. إضافة اختبار للمنصات المتحركة والقفزة المزدوجة فوق الحفر بسيناريو مبرمج (إدخال `step(dt,input)`).
