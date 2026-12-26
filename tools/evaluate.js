'use strict';

// Evaluates the $P recognizer on templates (leave-one-out), scribbles, and timing.
// Usage: node tools/evaluate.js [file] [--scribbles N] [--max-distance X] [--min-margin Y]
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { performance } = require('perf_hooks');
const { loadScripts, readTemplatesFile, ROOT } = require('./load-scripts.js');
const { makePrng, makeScribble } = require('./synthetic.js');

const DEFAULT_SCRIBBLES = 200;
const SCRIBBLE_SEED = 3003;
const TIMING_CALLS = 500;

function fail(message) {
  console.error(`خطأ: ${message}`);
  process.exit(1);
}

function parseArgs(argv) {
  const options = { file: null, scribbles: DEFAULT_SCRIBBLES, maxDistance: null, minMargin: null };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--scribbles' || arg === '--max-distance' || arg === '--min-margin') {
      const value = Number(argv[++i]);
      if (!Number.isFinite(value)) fail(`قيمة غير صالحة للمفتاح ${arg}.`);
      if (arg === '--scribbles') options.scribbles = Math.max(0, Math.floor(value));
      if (arg === '--max-distance') options.maxDistance = value;
      if (arg === '--min-margin') options.minMargin = value;
    } else if (!arg.startsWith('--') && options.file === null) {
      options.file = arg;
    } else {
      fail(`معامل غير معروف: ${arg}`);
    }
  }
  return options;
}

function fmt(value, digits = 3) {
  return typeof value === 'number' && Number.isFinite(value) ? value.toFixed(digits) : '-';
}

function pct(value) {
  return `${(value * 100).toFixed(1)}%`;
}

function printTable(headers, rows) {
  const widths = headers.map((header, col) => Math.max(header.length, ...rows.map((row) => String(row[col]).length)));
  const line = (cells) => cells.map((cell, col) => String(cell).padEnd(widths[col])).join(' | ');
  console.log(line(headers));
  console.log(widths.map((w) => '-'.repeat(w)).join('-+-'));
  for (const row of rows) console.log(line(row));
}

function printReport(report, settings) {
  const safeTotal = report.total > 0 ? report.total : 1;
  console.log('===== ملخص التقييم (Leave-One-Out) =====');
  console.log(`عدد العينات: ${report.total}`);
  console.log(`الدقة (correct/total): ${report.correct}/${report.total} = ${pct(report.correct / safeTotal)}`);
  console.log(`الخطأ المقبول (wrong/total): ${report.wrong}/${report.total} = ${pct(report.wrong / safeTotal)}`);
  console.log(`نسبة الرفض (rejected/total): ${report.rejected}/${report.total} = ${pct(report.rejected / safeTotal)}`);
  const reasons = Object.keys(report.rejectedByReason);
  if (reasons.length > 0) {
    console.log('تفصيل الرفض: ' + reasons.map((reason) => `${reason}=${report.rejectedByReason[reason]}`).join('، '));
  }

  console.log('\n===== جدول لكل تسمية =====');
  const labelRows = Object.keys(report.perLabel).map((label) => {
    const entry = report.perLabel[label];
    return [
      label,
      entry.total,
      entry.correct,
      entry.wrong,
      entry.rejected,
      entry.total > 0 ? pct(entry.correct / entry.total) : '-',
    ];
  });
  printTable(['التسمية', 'المجموع', 'صحيح', 'خطأ مقبول', 'مرفوض', 'الدقة'], labelRows);

  console.log('\n===== مصفوفة الالتباس (الحقيقي -> المتوقع) =====');
  const trueLabels = Object.keys(report.confusion);
  const predictedSet = new Set();
  for (const trueLabel of trueLabels) {
    for (const predicted of Object.keys(report.confusion[trueLabel])) predictedSet.add(predicted);
  }
  const predictedLabels = Array.from(predictedSet).sort();
  const confusionRows = trueLabels.map((trueLabel) => [
    trueLabel,
    ...predictedLabels.map((predicted) => report.confusion[trueLabel][predicted] || 0),
  ]);
  printTable(['الحقيقي \\ المتوقع', ...predictedLabels], confusionRows);

  console.log('\n===== إحصاءات المسافة لكل تسمية =====');
  const statsRows = [];
  for (const label of Object.keys(report.distanceStats)) {
    const entry = report.distanceStats[label];
    statsRows.push([
      label,
      'نفس التسمية',
      fmt(entry.sameLabel.min), fmt(entry.sameLabel.median), fmt(entry.sameLabel.p90), fmt(entry.sameLabel.max),
    ]);
    statsRows.push([
      label,
      'أقرب تسمية أخرى',
      fmt(entry.otherLabel.min), fmt(entry.otherLabel.median), fmt(entry.otherLabel.p90), fmt(entry.otherLabel.max),
    ]);
  }
  printTable(['التسمية', 'النوع', 'min', 'median', 'p90', 'max'], statsRows);

  console.log('\n===== الاقتراح =====');
  console.log(`maxDistance المقترح: ${fmt(report.suggestion.maxDistance, 4)} (الحالي: ${settings.maxDistance})`);
  console.log(`minMargin المقترح: ${fmt(report.suggestion.minMargin, 4)} (الحالي: ${settings.minMargin})`);
  if (report.suggestion.warning) console.log(`تحذير: ${report.suggestion.warning}`);
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const context = loadScripts(['config.js', 'recognizer.js']);
  const CONFIG = vmEval(context, 'CONFIG');
  const GestureRecognizer = vmEval(context, 'GestureRecognizer');
  const evaluateLeaveOneOut = vmEval(context, 'evaluateLeaveOneOut');

  let samples;
  let sourceName;
  if (args.file) {
    const fullPath = path.resolve(process.cwd(), args.file);
    let raw;
    try {
      raw = fs.readFileSync(fullPath, 'utf8');
    } catch (error) {
      fail(`تعذر قراءة الملف "${args.file}".`);
    }
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (error) {
      fail(`الملف "${args.file}" ليس JSON صالحا.`);
    }
    samples = parsed && parsed.samples;
    if (!Array.isArray(samples)) fail(`الملف "${args.file}" لا يحتوي على samples.`);
    sourceName = args.file;
  } else {
    const templatesPath = path.join(ROOT, 'data', 'templates.js');
    if (!fs.existsSync(templatesPath)) fail('الملف data/templates.js غير موجود. شغّل generate-synthetic-samples.js أولا.');
    const templates = readTemplatesFile(templatesPath);
    samples = templates && templates.samples;
    if (!Array.isArray(samples)) fail('data/templates.js لا يحتوي على samples.');
    sourceName = `data/templates.js (meta.source=${templates.meta ? templates.meta.source : '?'})`;
  }

  const options = {};
  if (args.maxDistance !== null) options.maxDistance = args.maxDistance;
  if (args.minMargin !== null) options.minMargin = args.minMargin;

  console.log(`المصدر: ${sourceName}`);
  console.log(`الإعدادات: pointCount=${CONFIG.recognizer.pointCount}, epsilon=${CONFIG.recognizer.epsilon}, ` +
    `maxDistance=${args.maxDistance !== null ? args.maxDistance : CONFIG.recognizer.maxDistance}, ` +
    `minMargin=${args.minMargin !== null ? args.minMargin : CONFIG.recognizer.minMargin}\n`);

  const report = evaluateLeaveOneOut(samples, options);
  const settings = {
    maxDistance: args.maxDistance !== null ? args.maxDistance : CONFIG.recognizer.maxDistance,
    minMargin: args.minMargin !== null ? args.minMargin : CONFIG.recognizer.minMargin,
  };
  printReport(report, settings);

  const recognizer = new GestureRecognizer(samples, options);
  console.log(`\nالقوالب الصالحة: ${recognizer.templateCount}، المتجاهلة: ${recognizer.skipped.length}، التسميات: ${recognizer.labels.join(', ')}`);

  console.log('\n===== الخربشات السلبية =====');
  const rng = makePrng(SCRIBBLE_SEED);
  const rejectedCounts = {};
  const acceptedCounts = {};
  let rejected = 0;
  for (let i = 0; i < args.scribbles; i++) {
    const scribble = makeScribble(rng);
    const result = recognizer.recognize(scribble);
    if (result.accepted) {
      acceptedCounts[result.label] = (acceptedCounts[result.label] || 0) + 1;
    } else {
      rejected++;
      const reason = result.reason || 'invalid';
      rejectedCounts[reason] = (rejectedCounts[reason] || 0) + 1;
    }
  }
  const scribbleTotal = args.scribbles > 0 ? args.scribbles : 1;
  console.log(`عدد الخربشات: ${args.scribbles} (بذرة ${SCRIBBLE_SEED})`);
  console.log(`نسبة الرفض: ${rejected}/${args.scribbles} = ${args.scribbles > 0 ? pct(rejected / scribbleTotal) : '-'}`);
  const acceptedTotal = args.scribbles - rejected;
  if (acceptedTotal > 0) {
    console.log('توزيع التسميات المقبولة خطأ: ' + Object.keys(acceptedCounts).map((label) => `${label}=${acceptedCounts[label]}`).join('، '));
  } else {
    console.log('توزيع التسميات المقبولة خطأ: لا شيء.');
  }
  const rejectReasons = Object.keys(rejectedCounts);
  if (rejectReasons.length > 0) {
    console.log('أسباب الرفض: ' + rejectReasons.map((reason) => `${reason}=${rejectedCounts[reason]}`).join('، '));
  }

  console.log('\n===== زمن التعرف =====');
  const validSamples = samples.filter((sample) => sample && Array.isArray(sample.strokes) && sample.strokes.length > 0);
  const timingInputs = validSamples.length > 0 ? validSamples : [{ strokes: [[[0, 0], [0, 100]]] }];
  const start = performance.now();
  for (let i = 0; i < TIMING_CALLS; i++) recognizer.recognize(timingInputs[i % timingInputs.length]);
  const elapsed = performance.now() - start;
  console.log(`متوسط زمن recognize: ${(elapsed / TIMING_CALLS).toFixed(4)} مللي ثانية على ${TIMING_CALLS} استدعاء.`);
}

// Reads a global lexical binding (const/let/class) from the vm context.
function vmEval(context, expression) {
  return vm.runInContext(expression, context);
}

main();
