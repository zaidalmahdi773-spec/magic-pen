# تدقيق مرحلة «وادي الحبر» (STAGE_AUDIT)

مبني على قراءة الكود وتشغيله فعليًا: `tests/stage.test.js` (70 تأكيدًا)، `tests/stage-golden.js` (A1/A2/A3)، وتشغيل المتصفح. أرقام الأسطر من الملفات الحالية بعد مهمة الحتمية. ما لم أتحقق منه بوسيلة مباشرة موسوم **غير مؤكد**.

## 1. جرد الملفات والدوال

| الملف | الأسطر | الاعتماديات | التحميل في stage/index.html |
|---|---|---|---|
| `stage/index.html` | 319 | لا شيء | — |
| `stage/data.js` | 194 | لا شيء (بيانات صرفة) | 2 (بعد `../rng.js`) |
| `stage/audio.js` | 215 | `Rng` (من `../rng.js`)، `window.AudioContext` | 3 |
| `stage/art.js` | 2485 | دالة `clamp` المعرّفة فيه مرتين (لا يوجد تصادم لأن `stage.js` يُحمّل أولًا ثم `art.js` يعيد تعريفهما بنفس السلوك) **غير مؤكد** من ناحية أثر إعادة التعريف | 4 |
| `stage/stage.js` | 2426 | `VIEW/WORLD/HERO/...` من `data.js`، `AudioFx`، `Rng`، ودوال الرسم من `art.js` (تُستدعى وقت التشغيل فقط) | 5 |

ترتيب التحميل الفعلي: `../rng.js` ← `data.js` ← `audio.js` ← `art.js` ← `stage.js`.

### الدوال والثوابت حسب المسؤولية

**بيانات (`data.js`)**: `VIEW`, `WORLD`, `HERO`, `ATTACKS`, `ENEMY_TYPES`, `GROUND`, `PLATFORMS`, `MOVERS`, `SPIKES`, `CRATES`, `CHECKPOINTS`, `START`, `PICKUP_SPAWNS`, `ENEMY_SPAWNS`, `ZONES`, `INK`, `ZONE_PALETTES`, `GATE`, `GOAL_X`, `CRATE_SIZE` — ثوابت مجمّدة.

**منطق (`stage.js`)**: `update`, `updatePlaying`, `updateHero`, `moveHero`, `getSolids`, `onHeroLand`, `hurtHero`, `killHero`, `handlePitFall`, `updateDeadHero`, `updateEnemies`, `updateCrawler/Thrower/Flyer/Brute`, `bruteSlam`, `fireOrb`, `applyEnemyKnock`, `blockEnemyByWall`, `updateProjectiles`, `updateWaves`, `updateMovers`, `updateCrates`, `updatePickups`, `updateCheckpoints`, `updateCamera`, `updateZone`, `updateAmbient`, `checkGoal`, `updateParticles`, `updateDraws`, `updateScarfChain`, `updateHeroAnimation`, `createHero`, `spawnEnemies`, `resetLevel`, `respawnHero`, `placeHeroAtRespawn`, `openGate`, `computeRank`, `hasSupportAt`, `getAllSurfaces`, `isOverGround`, `enemyRect`, `shapeHitsRect`, `shapeHitsCircle`, `playerHitsRect`, `attackShape`, `applyAttackHits`, `applySpinHits`, `applyShapeHits`, `damageEnemy`, `killEnemy`, `damageCrate`, `destroyProjectile`, `startAttack`, `startDash`.

**ذكاء البطل**: `heroBrain`, `setHeroIntent`, `addFocus`, `pushGhost`, `triggerSquash`.

**قدرات الرسم**: `canvasPoint`, `addStrokePoint`, `endStroke`, `strokeMetrics`, `classifyStroke`, `castPower`, `pointToSegmentDist`.

**إدخال/واجهة DOM**: `handleMetaKey`, `setCommand`, `updateCommandUi`, `toggleAudioMute`, `pauseGame`, `resumeGame`, `showOverlay`, `hideOverlay`, `computeRank` (نص التقييم)، `formatTime` (في art.js)، ومستمعات `keydown/keyup/blur/pointer*` و`click`.

**حتمية/اختبار**: `getSeed`, `createRngs`, `fxRand`, `fnv1a`, `hex8`, `rounded`, `stageStateString`, `stageDigest`, `step`/`render`/`stroke`/`reset` داخل `window.__stage`.

**رسم (`art.js`)**: أدوات (`clamp`, `clamp01`, `lerp`, `smooth`, `ease*`, `hash01`, `hexToRgb`, `hexToRgba`, `lerpHex`, `roundRectPath`, `drawStar`, `drawHeartShape`, `getPaperPattern`), هيكل ووضعيات (`DIMS`, `POSE_KEYS`, `P`, `clonePose`, `mixPose`, `buildSkeleton`, `toCanvasJoints`, `LAND_POSE`, `SKID_POSE`, `HURT_POSE`, `DEAD_POSE`, `poseIdle`, `poseRun`, `poseAir`, `poseDash`, `poseAttackAt`, `poseSpinAt`, `computeTargetHeroPose`, `heroPose`, `findSurfaceBelow`), شفرة وأثر (`bladeFromJoints`, `heroBladeTrail`, `drawBladeTrail`, `drawHeroBlade`, `drawBlade*`), رسم البطل (`drawStickBody`, `drawHeroGhost`, `drawScarfChain`, `drawHeroScarf`, `drawHeroIntentIcon`, `drawHero`, `drawGroundShadow`), الأعداء (`crawlerPose`, `throwerPose`, `flyerPose`, `brutePose`, `enemyPose`, `drawCrawler`, `drawThrower`, `drawWing`, `drawFlyer`, `drawHorn`, `drawBrute`, `drawAlertMark`, `drawEnemyHealthBar`, `drawEnemy`), خلفية وعالم (`drawInkSun`, `drawCloud`, `drawMountainRange`, `drawParallaxProps`, `drawBirds`, `drawAmbientMotes`, `getBlendedPalette`, `drawBackground`, `groundWobble`, `drawPits`, `drawGroundSegment`, `drawStains`, `drawPlatform`, `drawSpikes`, `drawCrate`, `drawCheckpoint`, `drawGateAndGoal`, `drawStartSign`, `drawWorld`), قدرات (`POWER_META`, `drawBridges`, `drawWalls`, `drawSlashes`, `drawBoltSegment`, `drawBolts`, `drawShieldBubble`, `drawStroke`), كيانات متحركة (`drawPickup`, `drawOrb`, `drawShockwave`, `drawParticles`), HUD (`drawSpeedLines`, `drawOffscreenIndicators`, `drawBar`, `AI_MODE_CHIPS`, `drawInkHud`, `drawComboBadge`, `drawHud`, `drawVignettes`).

**صوت (`audio.js`)**: `AudioFx` (كائن مجمّد: `unlock`, `play`, `setMuted`, `toggleMute`, `isMuted`)؛ داخليًا `ensure`, `tone`, `noise` و`Rng(0x51ee7)` للضجيج.

## 2. الاعتماد على البيئة (ملف:سطر)

| الموضع | الاستخدام |
|---|---|
| `stage.js:6-7` | `document.getElementById('stage')`, `getContext('2d')` عند التحميل |
| `stage.js:8-11` | `getElementById` لأزرار/طبقة النتيجة |
| `stage.js:13-15` | `window.devicePixelRatio`، ضبط `canvas.width/height` |
| `stage.js:102,109,110` | مستمعات `window`: keydown/keyup/blur |
| `stage.js:205-208` | أزرار الأوامر والصوت عبر DOM |
| `stage.js:273` | `canvas.getBoundingClientRect` في `canvasPoint` |
| `stage.js:300,312,331,332,333` | مستمعات pointer على canvas + `setPointerCapture` |
| `stage.js:164-186` | كتابة DOM في `showOverlay`/`hideOverlay` (محمية بـ`if (!overlayEl)`) |
| `stage.js:2236-2255` | عمليات ctx في `render` |
| `stage.js:2264,2425` | `requestAnimationFrame` |
| `stage.js:2423` | `location.search` في `getSeed` |
| `audio.js:14` | `window.AudioContext || window.webkitAudioContext` |
| `art.js` | لا يلمس DOM؛ يستقبل `ctx` فقط |
| `data.js` | لا شيء |

لا `localStorage` ولا `setTimeout/setInterval` ولا `location` غير البحث. لا كتابة DOM داخل دوال المنطق عدا `showOverlay` عند الفوز/الموت (معزولة بشرط وجود العناصر).

## 3. الحالة

`S` (`stage.js:33`) — الحقول الرئيسية:

| الحقل | النوع | المعنى | من يكتبه | يُصفَّر عند resetLevel |
|---|---|---|---|---|
| `status` | string | `playing/paused/dead/won` | update، pause/resume، الفوز/الموت | نعم |
| `seed` | number | بذرة الجلسة | `createRngs` | لا (يبقى) |
| `rng`, `fxRng` | `Rng` | مجريا اللعب/التجميل | `createRngs` | لا (يبقى؛ `reset` يغيّرهما) |
| `tick` | number | عدد تحديثات المنطق | `update` | نعم |
| `time` | number | زمن المنطق (مجموع dt) | `update` | نعم |
| `elapsed` | number | زمن اللعب الحي (يتوقف عند paused/hitStop) | `updatePlaying` | نعم |
| `deaths`, `checkpoint`, `kills`, `enemiesAlive/Total` | number | عدادات | killHero/handlePitFall/checkpoints/killEnemy | نعم |
| `camX`, `shake*`, `zoneIndex`, `prevZoneIndex`, `zoneBlend`, `banner`, `toast`, `hurtFlash`, `impactFlash`, `hitStop` | mixed | عرض وكاميرا | update* | نعم |
| `gateOpen`, `gateOpenTime` | bool/number | البوابة | openGate | نعم |
| `hero` | object | البطل (انظر أدناه) | updateHero/heroBrain | نعم (كائن جديد) |
| `enemies` | array | 18 عدوًا | updateEnemies/damageEnemy | نعم |
| `crates`, `pickups`, `checkpoints` | array | عناصر العالم | update* | نعم |
| `projectiles`, `waves`, `particles`, `stains` | array | مؤثرات/خطر | update* | نعم |
| `moversPos` | array | مواضع المنصات المتحركة (تُعاد بناؤها) | updateMovers | نعم |
| `ink` | number 0..100 | حبر اللاعب | castPower/updateDraws/addInkBonus | نعم (100) |
| `command` | string | `forward/back/stop` | setCommand | نعم (`forward`) |
| `bridges`, `walls`, `slashes`, `bolts` | array | القدرات النشطة | castPower/updateDraws | نعم |
| `stroke`, `strokePreview` | object/null | رسم جارٍ | pointer handlers | نعم |
| `combo`, `maxCombo`, `comboTimer`, `comboPop`, `powerHits` | number | كومبو وإحصاء | damage*/registerCombo | نعم |
| `nextId` | number | معرّف الكيانات | عدة دوال | نعم (1) |
| `respawn` | {x,y} | نقطة الحفظ | updateCheckpoints | نعم |
| `overlayOpen`, `deadOverlayShown` | mixed | طبقة النتيجة | overlay | نعم/جزئيًا |

حقول البطل `p` المهمة: `x,y,vx,vy,facing,hp(130),focus(100),damageTaken,state(idle/run/air/attack/dash/spin/hurt/dead),onGround,groundMover,groundOneWay,coyote,jumpBuffer,airJumps,invuln,shieldT,shieldHits,dashCooldown,specialCooldown,comboTimer,aiMode,waitHintT,scarfA/scarfB,displayPose`. يعاد إنشاؤه في `resetLevel` و`respawnHero`.

## 4. الحلقة الرئيسية

`frame(timestamp)` (`stage.js:2263`): يحسب `dt = min(0.033, max(0,(ts-last)/1000))`، أول إطار `1/60`، ثم `update(dt)` ثم `render()`.

`update(dt)` (`stage.js:2222`): `S.time += dt`, `S.tick += 1` ← `updateAmbient` ← إن paused توقف ← `updateDraws` ← dead: `updateDeadHero`+كاميرا ← won: جزيئات فقط ← hitStop>0: إنقاص وجزيئات فقط ← `updatePlaying`.

`updatePlaying` (`stage.js:2202`): `elapsed += dt` ← `updateMovers` ← `updateHero` ← (إن لم يكن ميتًا) الأعداء، القذائف، الموجات، الصناديق، الالتقاطات، نقاط الحفظ، الكاميرا، المنطقة، `checkGoal` ← `updateParticles`.

`dt` متغير (ليس خطوة ثابتة). السقف 0.033 ث. يعتمد على dt بشكل غير خطي في: أسّ التخميد (`Math.pow(0.02, dt)` وغيرها)، نعومة الكاميرا `1-exp(-dt*6.2)`، مزج الوضعيات، والفيزياء التكاملية (أويلر). لذلك نفس المسار يتطلب نفس تسلسل dt — وهذا ما يضمنه `step` والـgolden.

## 5. الكيانات والعقبات

كل التخطيط بيانات في `data.js`: `GROUND` (5 مقاطع، 4 حفر)، `PLATFORMS` (17)، `MOVERS` (4)، `SPIKES` (3)، `CRATES` (8)، `CHECKPOINTS` (4)، `PICKUP_SPAWNS` (7)، `ENEMY_SPAWNS` (18)، `ZONES` (5)، `GATE.x=5090`, `GOAL_X=5160`.

| العدو | الصحة | السرعة | الضرر | التبريد/السلوك |
|---|---|---|---|---|
| crawler | 30 | patrol 58، chase 152 | 8 | cooldown 0.55، windup 0.34، مدى 58 |
| thrower | 26 | flee 72 | 7 | cooldown 2.0، windup 0.5، قذيفة 330، مدى 520 |
| flyer | 20 | swoop 335 | 8 | cooldown 1.7، windup 0.32، انقضاض 0.62 |
| brute (الحارس) | 160 | chase 82 (104 عند الغضب) | 16 قريب/12 موجة | windup 0.68، موجتان وضرب أسرع تحت 50% |

الضرر مقصوص بتوازن سابق: `HERO.maxHp=130`, `invuln=1.15`. الفجوات تقتل عند `y>killY=680` (`handlePitFall`: −20 صحة ونقل لنقطة الحفظ). البوابة صلبة حتى `gateOpen`. الحفظ يعطي +15 حبرًا.

## 6. قدرات الرسم

`classifyStroke` (`stage.js:358`) يرفض: `points<3`، طول < 52، أو مركز y < 104 (شريط HUD). ثم بالترتيب:

1. **درع**: `width>48 && height>44 && closedGap < max(38,longSide*0.36) && straightness<0.45`.
2. **جسر**: `width>=76 && height <= max(38,width*0.38) && straightness>0.65`.
3. **جدار**: `height>=72 && width <= max(40,height*0.42) && straightness>0.65`.
4. **شفرة**: `direct>=78 && straightness>0.78`.
5. **صعقة**: `length>86`.

`straightness = direct/length`. القدرات (`INK`): جسر 20 (عمر 11، عرض 110..300، +6 عند أول عبور)، جدار 18 (عمر 10، 3 ضربات، ارتفاع 86..175)، درع 20 (8 ث، ضربتان، +8 انعكاس)، شفرة 22 (22 ضرر، نصف قطر 44 حول الخط)، صعقة 28 (24 رئيسي في 138، 16 لعدوين ضمن 220). الحبر: سقف 100، تجدد 10.5/ث، مكافآت قتل 7 (25 للحارس)، التقاط حبر 22، صدّ 4. الكومبو: نافذة 3.2 ث، كل ضربة +1، `maxCombo` للتقييم.

## 7. دماغ البطل (`heroBrain`, stage.js:589)

بالترتيب الفعلي:

1. `stop`: دفاع فقط — تفادي قذيفة بالداش إن كانت ضمن 135، وهجوم على عدو ضمن 92.
2. تفادي الموجات: قفز إذا كانت الموجة ضمن 150 واتجاهها نحو البطل.
3. تفادي القذائف: داش عابر ضمن 95 إن لا درع، أو قفز ضمن 115.
4. اختيار الهدف: `near` ضمن adx≤340 وady≤125 (أولوية طائر منقضّ −90، رامٍ −40، مصاب −35)؛ `hunt` ضمن 880؛ عند `back` يتجاهل الأعداء الأماميين (dx>140).
5. تدوير (spin) عند focus≥50 وعدوان قريبان أو حارس في windup.
6. البحث عن التقاط ضمن 220 عند الحاجة.
7. قتال: تفادي windup ضمن 118 (داش للحارس)، هجوم ضمن 98، قفز لعدو أعلى (dy<−42)، داش نحو رامٍ 130..290، وإلا تقدّم.
8. ملاحقة مع صعود حقيقي للمنصات (ارتفاع 26..195)، وإلا تنبيه رسم بعد 2.6 ث.
9. تفادي الحفر/الأشواك/الصناديق، قفزة مزدوجة فوق الحفر، وقفزة نجاة عند التعليق.
10. `cmdDir` من الأمر (`back` = −1) يحدد اتجاه المشي الافتراضي.

لا يستطيع: استخدام الحبر أو الرسم، المرور من بوابة مغلقة، البقاء على منصة متحركة بالقوة، أو الوصول لعدو مرتفع بلا منصة قريبة (ينتظر الرسم).

## 8. العشوائية

بعد المهمة: لا `Math.random` في `stage.js` إلا سطر البذرة. الجدول التاريخي (قبل) وكيف عولج:

| الموضع (بعد التعديل) | الغرض | الأثر | السياق | المعالجة |
|---|---|---|---|---|
| `stage.js:263` (`spawnStain`) | بقع حبر | تجميلي | update | `fxRand()` |
| `stage.js:291` (`addStrokePoint`) | قطرات أثناء الرسم | تجميلي | إدخال | `fxRand()` |
| `stage.js:500,519` (`castPower`) | بذرة شكل الصعقة | تجميلي | إدخال | `fxRand()` |
| `stage.js:1042-1044` (`spawnBurst`) | شرر | تجميلي | update | `fxRand()` |
| `stage.js:1050-1052` (`spawnSparks`) | شرارات | تجميلي | update | `fxRand()` |
| `stage.js:1059-1061` (`spawnDust`) | غبار | تجميلي | update | `fxRand()` |
| `stage.js:1071` (`spawnStar`) | نجوم | تجميلي | update | `fxRand()` |
| `stage.js:1157` (`updateHeroAnimation`) | وميض العين | تجميلي | update | `fxRand()` |
| `stage.js:2126` (`updateWaves`) | غبار الموجة | تجميلي | update | `fxRand()` |
| `audio.js:30` | ضجيج الصوت | تجميلي | صوت | `noiseRng` |
| `audio.js:100` | خنق صوت الفرشاة | تجميلي | صوت | `ctx.currentTime` بدل `performance.now` |
| `stage.js:28` (`getSeed`) | بذرة عشوائية عند الإقلاع | يحدد البذرة | إقلاع | مسموح ومعلَّم `// SEED-SOURCE` |

لا `S.rng` في دوال الرسم. `visualRng` معرّف لبذرة ثابتة (`0x5eed`) لكن لا دوال رسم عشوائية تحتاجه حاليًا.

## 9. خريطة إعادة الاستخدام مقابل اللعبة الأساسية

| العنصر | ما يقابله في الأساس | صعوبة النقل | الاعتماديات المعيقة | مخاطر |
|---|---|---|---|---|
| AudioFx | لا يوجد صوت في الأساس | منخفضة | WebAudio، `Rng` | صغير |
| ملمس الورق والألوان بالمنطقة | `drawBackground` ثابت | متوسطة | `S.zoneIndex`, `ZONE_PALETTES`, `getPaperPattern` | تجميلي فقط |
| الوشاح Verlet | لا يوجد | متوسطة | `buildSkeleton`, `S.time`, `p.scarfA/B` | تكلفة رسم |
| الضغط والتمدد | لا يوجد | منخفضة | `triggerSquash`, `updateHeroAnimation` | صغير |
| مزج الوضعيات | لا يوجد (وضعية فورية) | متوسطة | `displayPose`, `mixPose`, `computeTargetHeroPose` | يحتاج حقولًا في Fighter |
| ظل مُسقط | لا يوجد | منخفضة | `findSurfaceBelow` | صغير |
| تعابير الوجه | لا يوجد | منخفضة | `drawStickBody` | صغير |
| أثر الشفرة | لا يوجد | متوسطة | `heroBladeTrail`, `bladeFromJoints` | يحتاج وضعية |
| معاينة الرسم | `DrawingInput.render` | منخفضة | `S.strokePreview`, `drawStroke` | صغير |
| classifyStroke | `GestureRecognizer` ($P مع قوالب) | عالية | يحتاج `S` وقدرات | قرار لعب مختلف كليًا |
| نظام الحبر | `Ink` في الأساس | منخفضة | `S.ink` بسيط | صغير |
| HUD | `Renderer` مراحل ثابتة | متوسطة | بنية `S` | تداخل بصري |
| ذكاء البطل | `AiController` (أوامر رسم) | عالية | عالم فيزيائي خاص بالمرحلة | لا ينطبق مباشرة |

## 10. تحليل الضرورة (بدون رسم)

من A1 وA3 (بذور 1..10، 300 ث كحد أقصى): **الإنهاء 10/10، 100%**، جميعها 18/18 قتيلًا، 0 ميتات، زمن 66.7 ث، وصحة 130/130. تشغيل 20 بذرة إضافية أعطى النتيجة نفسها (100%، 66.7 ث، 0 ميتات). أي: البطل يعبر كل العقبات بلا أي رسم من اللاعب — الفجوات بالمنصات المتحركة/القفز، والأشواك بالقفز، والرمّاة المرتفعون بصعود المنصات، والحارس بالقتال المباشر. أعلى طاقة 130 تُبقي المرحلة آمنة إحصائيًا، لذلك دور الرسم إضافي لا ضروري. أزمنة دخول المناطق (كل البذور):

| المنطقة | 0 | 1 | 2 | 3 | 4 |
|---|---|---|---|---|---|
| الزمن (ث) | 0.02 | 7.22 | 16.67 | 45.38 | 55.38 |

المنطقة 3 هي الأطول (28.7 ث) بسبب كثافة الأعداء والأشواك. لا تعطّل: كل التشغيلات انتهت قبل 70 ث. النتيجة نفسها في النسخة «قبل» (بلا RNG)، أي أن الاستبدال لم يغيّر اللعب.

**ملاحظة:** هذه النتيجة تعني أن قدرات اللاعب ليست ضرورية للفوز، وهذا اختيار تصميم قائم (لم أغيّره).
