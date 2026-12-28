# تقرير الفريق

سجل المهام المنفذة في `stage-v2/` بالترتيب. كل مهمة تبدأ من فرع المهمة السابقة.

## قبل المهمة 10 — رفع الفروع والاختبار

- رُفعت كل الفروع إلى `origin`: `main` (14 commit) و`task/01-line-classifier` و`task/02-mobile` و`task/04-levels` و`task/07-gestures` و`task/07-inks` و`task/08-black-ink` و`task/09-sketchbook`.
- `npm test` على آخر فرع (`task/09-sketchbook`): كل الأقسام نجحت (`combat`, `drawing`, `recognizer`, `world`, `simulate`, `golden`, `stage-v2`, `stage-v2-golden` 637، `progress` 45، `levels` 65، `gestures` 624، `check-docs` 58). آخر تشغيل واحد سجّل فشل `stage-v2-golden` لأن الملفات قُسمت في أثناء تشغيله (`art.js` اختفى)، لا لعيب في الكود؛ أُعيد الحزام بعد القسمة فمرّ 637/0 بلا تغيير في البصمات.
- لا فشل حقيقي كان يحتاج إصلاحًا.

## المهمة 10 — التنظيف

الفرع: `task/10-cleanup` من `task/09-sketchbook`.

### مراجعة 07–09 مقابل نصوصها

| المهمة | ما فُحص | النتيجة |
|---|---|---|
| 07 | الأحبار الخمسة وعدّاداتها، التعبئة 40% وما دون أرخص عنصر، قفل `tool`/`command`، ترتيب `GESTURES` وتصفية الحبر، الشبح والتأكيد بالنقرة، النفس الأربع ثوان، صفحة المختبر، مصفوفة الخلط | مكتمل. `gestures.test.js` 624/0 و`stage-v2.test.js` 108/0. |
| 07 | «تأكد أن المرحلتين قابلتان للإنهاء مع التعبئة الجديدة» | **نقص**: المرحلة 2 لها بوت كامل ينهيها، والمرحلة 1 كان يُفحص إنهاؤها بالنقل إلى البوابة فقط، لا عبور حُفَر الحبر. أُكمل: قسم 9 في `tests/levels.test.js` يعبر الحُفَر الأربع بجوار البطل العادي (`74/0`). |
| 08 | `self`: 40 بداية، +8 للقتل، +25 للقطرة، بلا تعبئة زمنية؛ علاج/قوة/انسياب وشروطها؛ تجديد المدة؛ «لا حاجة»؛ bank والموت إلى آخر نقطة حفظ | مكتمل. `SELF` و`SELF_INK` في `data.js`، والحفظ في `progress.js` داخل try/catch. |
| 09 | `progress.js` ومفاتيحه، الرسمتان المتعلمتان، الشبح الرمادي، الصفحات والتتبع 3 مرات، الدفتر، الإنجازات، `?unlock=all` | مكتمل. `progress.test.js` 45/0. |

نقص آخر: `README` كان لا يزال يذكر `art.js` و`stage.js` في خريطة الملفات وترتيب السكربتات. حُدّث.

### القسمة (لا ملف فوق 600 سطر)

`stage-v2/stage.js` (3229 سطرًا) انقسم إلى:

| الملف | السطور | المسؤولية |
|---|---|---|
| `stage-core.js` | 179 | مقابض DOM، البذرة، الحالة `S`، أحواض الحبر |
| `stage-ui.js` | 428 | الإدخال، الإيقاف، الطبقات، bank، أزرار الحبر، الدفتر والتتبع |
| `stage-cast.js` | 573 | إدخال الرسم، التعليق والتأكيد، التنفيذ، الرسومات الحية |
| `stage-brain.js` | 309 | ذكاء البطل |
| `stage-setup.js` | 418 | بناء المرحلة، الجزيئات، الوشاح، المنصات المتحركة، الالتقاط، نقاط الحفظ |
| `stage-combat.js` | 574 | ضربات البطل وأشكال الإصابة والضرر والموت والحركة |
| `stage-enemies.js` | 390 | ذكاء الأعداء والقذائف والموجات |
| `stage-main.js` | 396 | الكاميرا والمنطقة والهدف والحلقة والبصمة و`__stage` والإقلاع |

`stage-v2/art.js` (2735 سطرًا) انقسم إلى: `art-core.js` (344)، `art-hero.js` (496)، `art-enemies.js` (481)، `art-background.js` (217)، `art-world.js` (583)، `art-stroke.js` (336)، `art-hud.js` (311).

القسمة ميكانيكية على حدود الأقسام، بلا modules وبلا تغيير منطق. حزام golden بعدها: 637/0 بنفس البصمات.

### الأرقام في `data.js`

- أُضيف `AI` (مدى الرؤية والهروب وأوزان الأولوية ومهل القفز لذكاء البطل، 60 رقمًا)، و`CAMERA` (تقدّم الكاميرا وسرعة اللحاق وانتقال المنطقة)، و`AMBIENT` (الاهتزاز والوميض وزمن التوست واللافتة).
- `stage-brain.js` و`stage-main.js` و`addShake` تقرأ هذه الثوابت بدل الأرقام الحرفية.
- أرقام الرسم البحت (الظلال، سماكة الخط، مواضع HUD) بقيت عند دوالها في `art-*.js`؛ قرار مسجل في `QUESTIONS.md`.

### الخطوة الثابتة 1/60

- `SIM_STEP = 1 / 60` و`SIM_MAX_STEPS = 5` في `data.js`.
- `frame()` يجمع زمن الإطار الحقيقي وينفذ خطوات `update(SIM_STEP)` كاملة، ثم يرسم مرة واحدة؛ الإطار البطيء يُسقط الزمن الزائد بعد 5 خطوات بدل تكديسها.
- `__stage.step(dt)` بقي كما هو، فلم تتغير أي بصمة في golden.

### الاختبارات

| الأمر | النتيجة |
|---|---|
| `node tests/stage-v2.test.js` | 108/0 |
| `node tests/stage-v2-golden.js` | 637/0 بلا تحديث |
| `node tests/progress.test.js` | 45/0 |
| `node tests/levels.test.js` | 74/0 (65 + 9 جديدة لعبور الحُفَر) |
| `node tests/gestures.test.js` | 624/0 |
| `npm test` | كل الأقسام، انظر آخر تشغيل في نهاية المهمة |

## المهمة 11 — المرحلة بيانات

الفرع: `task/11-level-data` من `task/10-cleanup`.

### صيغة المرحلة

- `docs/LEVEL_FORMAT.md` يوثّق كل حقل: `world`, `ground`, `platforms`, `movers`, `spikes`, `crates`, `checkpoints`, `start`, `pickupSpawns`, `pages`, `secrets`, `enemySpawns` (مع `tag`), `enemyGroups`, `zones`, `zonePalettes`, `gate`, `goalX`, `water`, `plates`, `doors`, `ropes`, `next`, `texts`, `events`.
- `stage-v2/events.js`: `EVENT_TRIGGERS` (`enter`, `kill`, `key`, `time`) و`EVENT_ACTIONS` (`message`, `openDoor`, `closeDoor`, `show`, `hide`, `spawn`, `grantPage`, `goto`) ودالتا المطابقة `eventTriggerHolds` و`eventIfHolds` والتحقق `validateStageEvent` — كلها صرفة بلا `S`.
- `stage-v2/level-format.js`: `validateLevel` و`validateLevelRegistry` و`levelById` و`levelAfter`. الرسائل عربية وتذكر المسار (مثل `pages[1].gesture: unknown drawing "nope"`).
- التنفيذ في `stage-setup.js`: `resetStageEvents` و`spawnEnemyGroup` و`runStageActions` و`updateStageEvents`، والاستدعاء من `updatePlaying`. الأحداث تنطلق مرة واحدة إلا مع `repeat: true`، و`eventKeys` تُفرّغ كل خطوة. المناطق السرية تُسجل في `S.secretsFound` وتظهر في `getState().secrets`.
- الإقلاع في `stage-main.js` يفحص السجل والمرحلة، ويطبع `LEVEL_ERRORS` في `console.error`، ويعرض `showLevelError` ويضع `S.status='invalid'` بدل تشغيل نصف مرحلة.
- الانتقال عبر `next` وحده: `nextLevelInfo()` يستخدم `levelAfter`، والمرحلة 1 → 2، والمرحلة 2 → `null`.

### البيانات نفسها

- كل مرحلة لها `texts` (intro/win/dead) تُعرض في طبقات الفوز والموت.
- كل مرحلة لها `secrets`: سر واحد لكل مرحلة كمثال.
- المرحلة 1: حدث دخول عند الحفرة الأولى، وحدث موت مجموعة `guards` (أول زاحفين).
- المرحلة 2: حدث تحذير الماء، وحدث نجاح مجموعة `exam` (عدوّ المنطقة الرابعة)، ومجموعة استدعاء `ambush` كاملة الشكل (لا يستدعيها شيء افتراضيًا).
- `getState()` يعرض `secrets` و`eventsFired`.

### الاختبارات

- `tests/level-format.test.js` جديد: 52/0 — قبول ملفي المرحلتين، رفض 11 ملفًا خاطئًا، السجل، المطابقة، إطلاق مرة واحدة، كل فعل، الانتقال، وإيقاف المرحلة.
- `stage-v2-golden` بقي 637/0 بنفس البصمات: الأحداث المضافة تُظهر رسائل فقط، ولا تدخل البصمة.

### ما لم يُغطَّ

- لا بوت ينهي المرحلة 1 من البداية إلى البوابة؛ المُثبت أن كل حفرة تُعبر، وأن المرحلة 2 لها بوت كامل. التشغيل الآلي للمرحلة 1 (قتال الزعيم والحارس) خارج نطاق التنظيف.
- أرقام الرسم في `art-*.js` لم تُنقل؛ لا تؤثر على اللعب.
- الأسرار المناطقية تُسجل في الجولة فقط (`S.secretsFound`)، ولا تُحفظ في `localStorage`؛ الحفظ الدائم للأسرار ينتظر مهمة 17. أسرار الرسومات (الصفحات) محفوظة فعلًا عبر `progressLearnPage`.
