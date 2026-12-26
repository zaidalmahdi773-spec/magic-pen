# مرحلة «وادي الحبر» (stage/)

مرحلة جانبية مستقلة داخل `stage/` تعمل بفتح `stage/index.html` مباشرة (وأيضًا عبر خادم ثابت). بطل العصا يقاتل ويتحرك بذكاء اصطناعي، واللاعب يوجّهه بأزرار الجهة ويرسم قدرات الحبر على الشاشة.

## التشغيل

- من اللعبة الرئيسية: اضغط الرابط «مرحلة وادي الحبر» أسفل اللوحة في `index.html`.
- مباشرة: افتح `stage/index.html` (سكربتات كلاسيكية، بلا modules). `stage/index.html` يحمّل `../rng.js` قبل `data.js`.
- بذرة معروفة: `stage/index.html?seed=7`. بلا `?seed` تُولَّد بذرة مرة واحدة عند الإقلاع (`getSeed`، السطر المعلَّم `// SEED-SOURCE`) وتظهر في `window.__stage.getState().seed`.
- إيقاف/متابعة `P` أو `Esc`، إعادة `R`، صوت `M`. أزرار أسفل اللوحة: «أمام»، «خلف»، «توقّف»، «الصوت».

## التحكم والقدرات

| الإيماءة | القدرة | التكلفة | الأثر |
|---|---|---|---|
| خط أفقي (عرض ≥ 76) | جسر حبر | 20 | منصة باتجاه واحد، عمر 11 ث، +6 حبر عند أول عبور |
| خط عمودي (ارتفاع ≥ 72) | جدار حبر | 18 | يصد القذائف والموجات والأعداء، 3 ضربات، عمر 10 ث |
| دائرة مغلقة | درع عاكس | 20 | يمتص ضربتين ويعكس القذيفة، +8 حبر للانعكاس، 8 ث |
| خط مائل (طول ≥ 78) | شفرة حبر | 22 | 22 ضررًا لكل عدو/صندوق/قذيفة/موجة على امتداد الخط |
| خربشة/متعرّج | صعقة متسلسلة | 28 | 24 ضررًا في نصف قطر 138، ثم 16 لعدوين متسلسلين |
| — | كومبو | — | كل ضربة +1، النافذة 3.2 ث؛ الحبر يتجدد 10.5/ث حتى 100 |

الرسم يمر عبر نفس مسار المؤشر الحقيقي: `canvasPoint` ← `addStrokePoint` ← `endStroke` ← `classifyStroke` ← `castPower`. التصنيف هندسي صرف في `strokeMetrics`/`classifyStroke` (لا يستخدم `GestureRecognizer` أو القوالب).

## ملفات stage/

| الملف | الدور |
|---|---|
| `stage/index.html` | الصفحة وCSS وأزرار الأوامر وترتيب السكربتات. |
| `stage/data.js` | بيانات المرحلة والقيم: `VIEW`, `WORLD`, `HERO`, `ATTACKS`, `ENEMY_TYPES`, `GROUND`, `PLATFORMS`, `MOVERS`, `SPIKES`, `CRATES`, `CHECKPOINTS`, `PICKUP_SPAWNS`, `ENEMY_SPAWNS`, `ZONES`, `INK`, `ZONE_PALETTES`, `GATE`, `GOAL_X`, `CRATE_SIZE`. |
| `stage/audio.js` | `AudioFx`: مؤثرات Web Audio إجرائية (no-op إن غاب `AudioContext`). |
| `stage/ink-rig.js` | هيكل `INK RIG` المتحرك: مقاطع keyframe، `drawInkRig`، الوشاح وأثر السيف. رسم صرف بلا منطق. |
| `stage/art.js` | كل الرسم: خلفية، بطل، أعداء، عوالم، قدرات، HUD. |
| `stage/brush.js` | يُحمَّل بعد `art.js`: يستبدل `drawHero`/`drawEnemy` برسم فرشاة بعظام `inkRigTaper`، ويعدّل أول ضربة كومبو. رسم صرف. |
| `stage/stage.js` | الحالة `S`، الفيزياء، ذكاء البطل، التصنيف والقدرات، الإدخال، الحلقة، `window.__stage`. |

## المظهر (INK RIG)

- ترتيب التحميل: `ink-rig.js` ← `art.js` ← `brush.js` ← `stage.js` (لأن `brush.js` يستخدم `inkRigTaper` ويعيد تعريف `drawHero`/`drawEnemy`).
- `stage/ink-rig.js` منقول من عينة «مبارزة الحبر». `drawInkRig(ctx, options)` يستقبل `ctx` و`x/y` (موضع القدم) و`scale` و`facing`، بلا متغيرات عامة للوحة أو الأرض.
- المقاطع الستة: `idle`, `run`, `slash`, `slam`, `hurt`, `death`. الربط مع حالة اللعب:
  وقوف ← `idle`، جري/مشي ← `run`، ضربة/تحضير ← `slash` (الحارس ← `slam`)، إصابة ← `hurt`، موت ← `death`.
  البطل في الهواء يأخذ وضعية الطيران الثابتة من `slam` عند الزمن 0.5.
- توقيت الضربة المرئية يطابق توقيت الضرر: زمن المقطع يُقاس بحيث تقع لقطة التلامس (`INK_RIG_CONTACT`) في الإطار الذي يطبّق فيه المنطق الضرر. المنطق هو المرجع.
- الوشاح سلسلة تتبع في `actor.inkRig.scarf`، وأثر السيف في `actor.inkRig.trail`. لا عشوائية في الوحدة؛ أي عشوائية بصرية خارجها تمر عبر `fxRand`.
- مقياس كل نوع في `INK_SCALE` داخل `art.js`: البطل 0.84، الزاحف 0.68، الرامي 0.8، الحارس 1.16 (بنفس الأحجام السابقة).
- أعداء `stage` غير البشر (الطائر) يبقون على رسم العصا السابق.

## الإحساس

- أرقام الإحساس في `FEEL` داخل `stage/data.js`: `drawSlow` (0.35)، `hitStop`، `shake`، `splatter`.
- أثناء الرسم (`S.stroke` نشط) يُمرَّر `simDt = dt * FEEL.drawSlow` إلى المحاكاة، بينما `drawing` والتوستات والحلقة تأخذ `dt` الحقيقي. حركة المؤقتات البصرية لا تُبطَّأ.
- عند الضرب: توقف لحظي (`S.hitStop`)، اهتزاز (`S.shake`)، وتناثر حبر (`spawnInkSplatter`) مع بقعة على الأرض.
- `S.drawDt` هو dt الحقيقي للإطار، تمرره `stage/art.js` إلى `drawInkRig` لتحديث الوشاح والأثر.

## window.__stage

كل الإحداثيات في `stroke` بإحداثيات canvas الداخلية (960×540).

| العضو | التوقيع | الوصف |
|---|---|---|
| `getState` | `()` → object | حالة JSON-آمنة بدقة كاملة: `seed, time, elapsed, tick, status, finished, zone, camX, gateOpen, enemiesAlive, enemiesTotal, kills, deaths, checkpoint, hero{...}, enemies[], boss, powers{bridges,walls,shields,slashes,bolts}, stats{...}, ink, command, rng, fxRng`. |
| `step` | `(dt, input = null)` → state | تحديث منطقي واحد بلا رسم. `input = {left,right,jump,dash,attack,drop}` يتجاوز قرار `heroBrain` في تلك الخطوة فقط. |
| `render` | `()` → void | يرسم إطارًا واحدًا. |
| `digest` | `()` → string | 16 خانة hex (FNV-1a مزدوجة) على الحالة المقربة 6 منازل. |
| `stroke` | `(points, {commit = true})` → `{power, accepted, reason}` | يمرّر نقاط `{x,y}` عبر مسار الرسم الحقيقي؛ `reason` أحد `null|empty|too_short|unrecognized|no_ink`. |
| `reset` | `(seed)` → number | يعيد تشغيل المرحلة بالبذرة المعطاة ويصفّر الحالة والعدادات. |
| `teleport` | `(x, y)` → void | ينقل البطل (أداة فحص). |
| `command` | `(name)` → string | `'forward' | 'back' | 'stop'` (يقبل `'advance'` كمرادف). |
| `drawPower` | `(kind, x, y)` → boolean | تفعيل قدرة بإحداثيات عالمية. |
| `setInk`, `killAll`, `openGate` | أدوات فحص فقط. |

## الحتمية

- `S.seed` بذرة الجلسة، و`S.rng = new Rng(seed)`، و`S.fxRng = new Rng(seed ^ 0x9E3779B9)`.
- لا تُقرأ `S.rng` من أي دالة `draw*`/`render*`. عشوائية الرسم الصافي إن وُجدت تستخدم `visualRng` ببذرة ثابتة (`0x5eed`).
- كل عشوائية منطقية/تجميلية في `stage.js` تمر عبر `fxRand()` (أي `S.fxRng`) لأنها جزيئات وأثر بصري فقط. عشوائية ضجيج الصوت في `AudioFx` تستخدم `Rng(0x51ee7)` خاصًا.
- ممنوع في `stage/*.js`: `Math.random`, `Date.now`, `new Date`, `performance.now` إلا سطر `getSeed` المعلَّم `// SEED-SOURCE`.
- الزمن المنطقي هو `S.time` (مجموع dt). الحلقة `frame(timestamp)` تستخدم الطابع الممرر لحساب dt فقط، بسقف 0.033 ث.
- نفس البذرة ونفس الإدخال ⇒ نفس `digest` في كل خطوة. `reset(seed)` يبدأ المسار نفسه.

## الاختبارات

| الأمر | الغرض |
|---|---|
| `node tests/stage.test.js` | 70 تأكيدًا: التصنيف وعتباته، الحبر، القدرات، الحارس، الكومبو، الحتمية، فحص العشوائية النصي، الصلابة، الصوت، JSON. |
| `node tools/stage-balance.js` | توازن المرحلة: 20 بذرة، مرة بلا رسم ومرة مع bot بتأخير 0.4 ث. يطبع نسب الإنهاء والزمن وعدد الرسمات. |
| `node tests/stage-golden.js` | golden المرحلة: A1 تلقائي، A2 قدرات مبرمجة، A3 10 بذور. يقارن البصمات ونقاط التفتيش كل 60 إطارًا. `--update` لإعادة التوليد. السلوك الحالي: A1/A2 لا ينهيان في 300 ث بلا رسم ذكي، لذلك البصمات أطول (637 تأكيدًا). |
| `npm run stage-golden` | نفس الأمر السابق. |
| `node tests/run-all.js --browser` | الاختبارات الأساسية + المرحلة + smoke (فيه سيناريو stage). |

`tests/helpers/stage-harness.js` يحمّل سكربتات `stage/index.html` بالترتيب في سياق vm مع canvas/context وهميين، وبلا `AudioContext`. سرعة المحاكاة: 60 ثانية لعب في نحو ثانية واحدة.
