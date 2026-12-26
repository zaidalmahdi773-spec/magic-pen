# أدوات المتعرّف ($P)

هذه الأدوات تُشغَّل بـ Node من جذر المشروع، ولا تحتاج أي مكتبات خارجية.

## 1. توليد العينات الاصطناعية

```
node tools/generate-synthetic-samples.js [--write-templates]
```

- يكتب `data/synthetic-templates.json` (10 عينات لكل تسمية، بذرة 1001).
- يكتب `data/synthetic-eval.json` (40 عينة لكل تسمية، بذرة 2002).
- مع `--write-templates` يكتب أيضاً `data/templates.js` بصيغة `const GESTURE_TEMPLATES = {...}` مع `meta.source = "synthetic"`. بدونه لا يمس الملف الموجود.

## 2. استيراد عينات المستخدم

```
node tools/import-samples.js <file.json> [--merge]
```

- يقرأ ملف JSON بصيغة مختبر الرسم (`{canvas, samples:[{label, strokes}]}`) ويتحقق من كل عينة قبل الكتابة.
- يكتب `data/templates.js` مع `meta.source = "user"`.
- مع `--merge` يدمج العينات الجديدة مع عينات `data/templates.js` الحالية بدل استبدالها.
- عند أي خطأ يطبع رسالة بالعربية ويخرج برمز 1 دون كتابة أي شيء.

## 3. تقييم المتعرّف

```
node tools/evaluate.js [file] [--scribbles N] [--max-distance X] [--min-margin Y]
```

- إن أُعطي `file` يقرأه (JSON بصيغة المختبر)، وإلا يقرأ `data/templates.js`.
- يشغّل Leave-One-Out ويعرض الدقة والرفض ومصفوفة الالتباس وإحصاءات المسافة والاقتراح.
- يختبر N خربشة عشوائية سلبية (الافتراضي 200، بذرة 3003) ويطبع نسبة رفضها، ويطبع متوسط زمن `recognize` على 500 استدعاء.
- `--max-distance` و`--min-margin` لتجربة عتبات بديلة دون تعديل `config.js`.

## سير العمل لاستبدال القوالب بعينات حقيقية

1. افتح `tests/draw-lab.html` في المتصفح وارسم عدة عينات لكل رمز (wall / sword / shield).
2. اكتب التسمية واحفظ العينة لكل رسم، ثم اضغط «نسخ JSON» أو انسخ محتوى مربع النص إلى ملف مثل `samples.json`.
3. شغّل:

```
node tools/import-samples.js samples.json
node tools/evaluate.js
```

4. إن أظهر التقييم خطأً مقبولاً مرتفعاً أو دقة منخفضة، جرّب عتبات بديلة عبر `--max-distance` و`--min-margin` ثم عدّل `CONFIG.recognizer` في `config.js` يدوياً.

ملاحظة: `node tools/generate-synthetic-samples.js --write-templates` يعيد `data/templates.js` إلى العينات الاصطناعية.
