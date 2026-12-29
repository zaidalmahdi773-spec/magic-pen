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

## المهمة 12 — بقية الرسمات

الفرع: `task/12-more-drawings` من `task/11-level-data`.

### الرسمات الجديدة (حبر `tool`، مفتوح الآن)

| الرسمة | القاعدة | الأثر |
|---|---|---|
| `bow` | قوس (طول ≥90، وتر ≥60، انتفاخ ≥0.12، دوران 50–320°) ثم وتر مستقيم يصل طرفيه (`gestureIsBowString`) | قوس يرمي 3 أسهم على أقرب عدو؛ القوس المعلق يبقى عند تغيير الحبر |
| `hook` | خط ≥100 ينعطف 90–320°، وأكثر من ثلث الدوران في ربعه الأخير، وانتفاخه ≤0.24 | يسحب البطل إلى نهاية الخط ويضرر ما عندها |
| `spring` | زاويتان أو أكثر، ودورانه أقل من 540° | منصة تقذف البطل (`TOOL.springLaunch`) |
| `fire` | دوران 540° أو أكثر، ويُفحص قبل الأشكال المغلقة (أول مدخل في الحبر) | بقعة نار تحرق من يمر بها، وليست ذهبية |

- التركيبات في `COMBOS` بالشكل `{base, modifier, result}`: `bow+strike` ← `bowStorm` (سهم يضرب عدوًا آخر بالبرق)، `bow+spring` ← `bowCoil` (سُمك ونفاذ أكثر). عند الرسم يُمرَّر النوع الجديد إلى `activateToolCast`.
- القوس المرحلة الأولى لا تستهلك حبرًا حتى يكتمل؛ الوتر لا يضيف تكلفة، والتركيبة تدفع تكلفة القوس.
- الملفات الجديدة: `stage-v2/stage-tools.js` (الأثر والتحديث) و`stage-v2/art-tools.js` (رسم الأقواس والأسهم والزنبرك والنار والخطّاف)، وكلاهما تحت 300 سطر و`stage-cast.js` بقي 583.

### البيانات والاختبار

- `TOOL` في `data.js` يحوي كل أرقام الأدوات، و`DRAWINGS` في `progress.js` يحوي الأربع، وصفحة لكل منها في المرحلتين (المرحلة 1: spring وbow، المرحلة 2: hook وfire).
- `tests/gestures/generate-tool.js` يولّد `bow.json` و`hook.json` و`spring.json` و`fire.json`: 20 صحيحًا و20 خاطئًا لكل واحدة.
- `tests/tools.test.js`: 54/0 — المصفوفة الكاملة بلا أي خلط، تصفية الحبر، القوس بضربتين مع بقائه عند تغيير الحبر، التركيبتان، سحب الخطّاف، قذف الزنبرك، حرق النار، القاعدة الذهبية، وتكلفة حبر الأدوات.
- `stage-v2-golden` بقي 637/0 بنفس البصمات.
- `npm test` كامل: **TOTAL PASS 53358 / 0** في 276 ثانية (22 ملفًا، ومنها `tools.test.js` 54/0).
- حُدِّثت توقعات قديمة في `tests/stage-v2.test.js` (حبر `tool` مفتوح، و`command` يبقى مقفلًا) و`tests/progress.test.js` (13 رسمة، 5 صفحات في المرحلة 1).

## المهمة 13 — حبر الأوامر

الفرع: `task/13-command-ink` من `task/12-more-drawings`.

- `INKS.command` مفتوح ولونه أحمر (`#b91c1c`)، ومفتاحه 4.
- الرسمة `order`: خط مستقيم (استقامة ≥0.75) طوله ≥70 ويبدأ عند البطل (≤74 بكسل من موضعه).
- `activateOrderCast` في `stage-tools.js` تختار الهدف من نهاية الخط: عدو أولا (≤46 بكسل من مركزه)، ثم باب أو حبل أو صندوق (تفتح/تقطع/تضرب)، ثم نقطة حركة. تضع علامة حمراء (`S.order.mark`) وخطًّا متقطعًا من البطل في `art-tools.js`.
- أمر الحركة يضع `S.command` على `forward`/`back` حتى يصل البطل (`COMMAND.arrive` = 26)، ثم `stop` ويُمحى الأمر. أمر الهجوم يفرض الهدف في `heroBrain`.
- العلامة تعيش `COMMAND.life` = 6 ثوان، وتتبع العدو المتحرك، وتُمحى إذا مات.
- الأزرار الثلاثة تبقى تعمل أثناء الأمر، و`Esc` يلغي الرسم لا الأمر.
- `tests/command.test.js`: 29/0 — المصفوفة (20/20)، تصفية الحبر، الأولويات الثلاث، العمر، وعدم إيذاء الأمر للعدو.

## المهمة 14 — الأعداء من سلوكيات قابلة للتركيب

الفرع: `task/14-enemy-behaviors` من `task/13-command-ink`.

- `stage-v2/enemies-data.js`: `ENEMY_KINDS`، كل عدو `{hp, speed, behaviors, anim}`، و`ENEMY_KIND_BY_ID`، و`ENEMY_BEHAVIORS`، و`BOSS`.
- `stage-v2/enemy-behaviors.js`: `spawnKindEnemy` و`updateKindEnemy` (تركيب السلوكيات) و`updateMines` و`enemyInLight` و`eraseStageDrawings` و`updateBossPhases`.
- السلوكيات المنفذة: `crawl` و`walk` و`fly` و`melee` و`inkDrain` و`hideInLight` و`immune:<ink>` و`plant` و`summon`. `throw` و`shield` يبقيان في الأنواع القديمة (`thrower` و`shieldBearer`) لأن الرمي يحتاج `fireOrb` والدرع على البطل.
- أعداء جدد: غارس (فخ بفتيل يضرر البطل)، شفّاف الحبر (يسحب الحبر عند اللمس)، عثة الظلام (لا تُرى ولا تُصاب إلا في ضوء نار أو بوابة مفتوحة)، الظهر الحديدي (مناعة من حبر السحر فقط)، المستدعي (يستدعي أشباحًا)، شبح صغير.
- إطار الزعيم: `warden` بـ`phases` من `{at, do}`؛ الأفعال `message` و`eraseDrawings` و`inkLock:magic:6` و`summon`. قفل الحبر يوقف تعبئة ذلك الحبر واختياره، والضرر يمر من نقطة الضعف من الأعلى (١.٥) وإلا (٠.٣).
- `damageEnemy` صار يتعرف على `opts.ink` (الافتراضي `physical`)، فتسجيل الضرر السحري في `stage-cast.js` وصار ضرر الأدوات في `stage-tools.js`.
- `level-format.js` يقبل معرّفات `ENEMY_KINDS` في `enemySpawns` و`enemyGroups`، و`docs/LEVEL_FORMAT.md` يشرح الملف. `enemyGroups.kinds` في المرحلة 2 مثال لا يُستدعى.
- `tests/enemies.test.js`: 34/0 — شكل الملفات، الفخ، سحب الحبر، التخفي والضوء، المناعة، الاستدعاء، مراحل الزعيم ومحو الرسومات وقفل الحبر ونقطة الضعف، والموت وفتح البوابة.
- `stage-v2-golden` بقي 637/0 بنفس البصمات؛ الأنواع القديمة لم يتغير حسابها.
- `npm test` كامل: **TOTAL PASS 53422 / 0** في 349 ثانية، ومنه `tests/enemies.test.js` 34/0.

## المهمة 15 — عناصر العالم

الفرع: `task/15-world-elements` من `task/14-enemy-behaviors`.

- `stage-v2/world-elements.js`: `ELEMENT_TYPES` و`ELEMENT` و`setupElements` و`updateElements` و`setElement` و`zapElements` و`igniteElements` و`projectileHitsElement` و`lightAt` و`inDarkZone`.
- العناصر العشرة: مولد يعمل بالصعقة، نبات قابل للاشتعال ينشر النار، نقطة تعليق ثقل بحبل يُقطع، رافعة باللمس، مصباح يضيء، ترس تعطله صخرة ويفكه البرق، جسر ينهار بعد الوقوف، هدف بعيد يفتح بابًا، منصة متحركة تُوقف وتعمل، ومنطقة ظلام. الرسم في `stage-v2/art-elements.js` (وفيه `drawDarkZones`).
- الربط بالمهمة 11: مشغّلان جديدان `element` و`target`، وفعل `element {id, on}`؛ كل تغيّر يكتب المفتاح `element:<id>` أو `target:<id>`.
- الحبل والصخرة والقذائف: `attachElementRopes` تضيف حبل نقطة التعليق إلى `S.ropes`، و`onRockLanded` و`updateArrows` و`updateFires` تنادي العناصر، والصعقة من حبر السحر تنادي `zapElements`.
- اقتصاد المرحلة: `ink: {max, regen, start}` و`inkGrants` من ملف المرحلة، ويعمل عبر `S.inkCap` و`S.inkRegen` في `addInk` و`inkFillRate` و`applyLevelInk`.
- المرحلة 2 فيها تسعة عناصر واقتصاد `{max: 120, regen: 12}`، والمدقق يفحص `elements`.
- `tests/elements.test.js`: 40/0 — الأنواع، المولد، الاشتعال والانتشار، الحبل والثقل، الرافعة، المصباح والتخفي، الترس والمنصة، الجسر، الهدف، اقتصاد الحبر، والأحداث.
- `npm test` كامل: TOTAL PASS 53462 / 0.

## المهمة 16 — منفذ الفن

الفرع: `task/16-art-port` من `task/15-world-elements`.

- `stage-v2/art-kit.js`: `loadArtLayers` و`drawArtLayers` و`drawArtLayer` و`artLayerOffset` و`drawNotebookLines` و`ANIMATIONS` و`registerAnimation` و`animationFor` و`animFrameAt` و`drawCharacterAnimated`.
- الطبقات: `art.layers = { back, mid, front }` في ملف المرحلة، لكل طبقة `parallax` ومصدر `image` أو `draw`، والتكرار الأفقي. تُرسم الخلفية والوسط قبل العالم والأمام بعده.
- خطوط الدفتر الباهتة تُرسم فوق الطبقات تحت الأرض (`ART.notebook`).
- الحركة: خمس حالات لكل كائن. الفن دالة أو ورقة صور بمقاسات وfps وإطارات لكل حالة. البطل يمر عبر `drawHero`، والأعداء عبر `drawEnemy`، وإن غابت الحركة يعود الرسم القديم.
- صفحة `stage-v2/anim-preview.html` مستقلة تعمل من `file://` وتعرض الحالات الخمس لثلاثة كائنات.
- `tests/art-kit.test.js`: 21/0 — الطبقات والإزاحة، إطارات الصور، حركة الكود، الرجوع للرسم القديم، الخطوط، والصفحة.


- `npm test` كامل: TOTAL PASS 53483 / 0 (بصمات `stage-v2-golden` 637/0 بلا تغيير).
## المهمة 17 — غلاف اللعبة

الفرع: `task/17-game-shell` من `task/16-art-port`.

- `stage-v2/ui-texts.js`: `UI_TEXTS` لكل نصوص الغلاف.
- `stage-v2/shell.js`: سبع شاشات (`menu` و`map` و`pause` و`book` و`upgrades` و`settings` و`results`)، ودوال `openShell` و`closeShell` و`shellModel` و`shellRunAction` و`shellContinue` و`shellMapModel` و`shellOpenMapLevel` و`shellBuyUpgrade` و`shellRecordWin` و`shellResetSave` و`shellToggleSetting` و`renderShell`.
- الصفحة: لوحة `#shell` وزر `☰ القائمة` و`?menu=1`، و`Esc` يغلق الغلاف.
- الحفظ بإصدار: `PROGRESS_VERSION = 2`، كتابة `version`، ومهاجرة الحفظ القديم (`progressWasMigrated`). حقول جديدة: `completed` و`lastLevel` و`settings` و`results`. الإعادة `progressReset` بتأكيد ضغطتين.
- الترقيات الدائمة بالحبر الأسود: `UPGRADES` (سعة، تعبئة، أسود بداية) بثلاث درجات، والشراء يخصم من البنك ويطبق عند بدء المرحلة (`applyLevelInk`).
- الفوز يسجل المرحلة في الخريطة والنتائج من `stage-main.js` عبر `shellRecordWin`.
- `tests/shell.test.js`: 46/0 — النصوص، إصدار الحفظ والمهاجرة والإعادة، الترقيات وحدودها وأثرها، الخريطة والمتابعة، الإعدادات، الشاشات، والنتائج.

- `npm test` كامل: **TOTAL PASS 53529 / 0** (بصمات `stage-v2-golden` 637/0 بلا تغيير).
- حُدِّد سقف زمن كل ملف اختبار عشر دقائق في `tests/run-all.js`، لأن بصمة الحبر تجاوزت خمس دقائق على جهاز مشغول.

## المهمة 18 — أدوات المؤلف

الفرع: `task/18-author-tools` من `task/17-game-shell`.

- `stage-v2/editor.html` و`stage-v2/editor-core.js`: محرر المراحل — وضع العناصر بكل الأقسام (عناصر العالم، أعداء، صفحات، منصات، منصات متحركة، أبواب، بلاطات، صناديق، أشواك، ماء، حبال)، سحب للتحريك، حذف المحدد أو `Delete`، تراجع، تصدير JSON وJS، واستيراد ملف. المسودة تُحفظ في `localStorage`، وزر «جرب» يفتح `index.html?editor=1` حيث يستبدل `editor-bridge.js` المرحلة نفسها بالمسودة.
- `stage-v2/validate.js`: يثبت اتصال مسار الأرض، ومفتاح كل باب (بلاطة/رافعة/هدف/حدث)، وترتيب صفحات الرسومات المطلوبة (مع احتساب ما تعلم في مرحلة سابقة)، وأرقام الحبر. ويعلن صراحة ما لا يثبته: القتال، توقيت القفزات، كفاية الحبر، الماء والأشواك.
- `tools/validate-level.js`: سطر أوامر يطبع المثبت وغير المثبت، ويرجع 1 عند خطأ، ويقرأ المراحل السابقة لتعلّم الرسومات.
- `stage-v2/debug-log.js`: سجل التجربة — رفض الرسم (السبب)، إلغاء الرسم، ومواقع الموت مع تخزين `S.deathSites`. `?debug=1` يظهر لوحة `#debuglog` وفيها تصدير JSON وتفريغ.
- الاختبارات الجديدة: `tests/editor.test.js` 32/0، `tests/validate.test.js` 16/0، `tests/debug-log.test.js` 20/0.
- `npm test` كامل: **TOTAL PASS 53597 / 0** (بصمات `stage-v2-golden` 637/0 بلا تغيير).

## المهمة 19 — التسليم لوكيل المحتوى

الفرع: `task/19-authoring` من `task/18-author-tools`.

- `AGENTS.md`: قواعد وكيل المحتوى — ملفات بيانات فقط، لا تعديل محرك، وإن لزم تغيير فالمحرك فهو نقص يُبلَّغ عنه. مع بوابة القبول.
- `docs/authoring/`: ثمانية ملفات — الصيغة وقالبها، كل الأعداء (5 أساسية + 7 ملفات بيانات) بمثال، العناصر العشرة بمثال، الرسومات الأربعة عشر بمثال صفحة، قواعد التصميم، مواصفات الفن، شرح المثال، وأوامر التحقق.
- `stage-v2/levels/example.js`: مرحلة قبول صغيرة (99) ببيانات فقط: صفحة `rock`، وعدوان (`crawler` و`sapper`)، ولغز بلاطة/باب، وحدثا دخول وقتل، وعنصرا مصباح وترس، وفوز. تبقى مثالًا ولا تُحمَّل في صفحة اللعب العادية.
- `tests/authoring.test.js` 22/0: يثبت أنها بيانات فقط، ويمرّرها في مدقق الصيغة وأداة الإثبات، ثم يلعبها: يتعلم الصفحة بالتتبع ٣ مرات، يسقط الصخرة على البلاطة، يفتح الباب، يقتل الحراس، ويفوز.
- إصلاحان في المحرك كشفهما المثال: (1) `makeEnemy` يقبل أنواع `ENEMY_KIND_BY_ID` في `enemySpawns` وليس الأحداث فقط؛ (2) `traceStroke` يتعلم بالحقل `gesture` لا بـ`id` الصفحة.
- `npm test` كامل: **TOTAL PASS 53619 / 0** (بصمات `stage-v2-golden` 637/0 بلا تغيير).

### ما لم يُغطَّ

- لا بوت ينهي المرحلة 1 من البداية إلى البوابة؛ المُثبت أن كل حفرة تُعبر، وأن المرحلة 2 لها بوت كامل. التشغيل الآلي للمرحلة 1 (قتال الزعيم والحارس) خارج نطاق التنظيف.
- أرقام الرسم في `art-*.js` لم تُنقل؛ لا تؤثر على اللعب.
- الأسرار المناطقية تُسجل في الجولة فقط (`S.secretsFound`)، ولا تُحفظ في `localStorage`؛ الحفظ الدائم للأسرار ينتظر مهمة 17. أسرار الرسومات (الصفحات) محفوظة فعلًا عبر `progressLearnPage`.
