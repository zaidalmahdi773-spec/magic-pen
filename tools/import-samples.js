'use strict';

// Imports samples exported from tests/draw-lab.html into data/templates.js.
// Usage: node tools/import-samples.js <file.json> [--merge]
const fs = require('fs');
const path = require('path');
const { readTemplatesFile } = require('./load-scripts.js');

const ROOT = path.resolve(__dirname, '..');
const CANVAS = { width: 900, height: 450 };
const MIN_COORD = -1000;
const MAX_COORD = 2000;
const MIN_RECOMMENDED_PER_LABEL = 5;

function fail(message) {
  console.error(`خطأ: ${message}`);
  process.exit(1);
}

function pointCoords(point) {
  if (Array.isArray(point)) return [point[0], point[1]];
  if (point && typeof point === 'object') return [point.x, point.y];
  return [undefined, undefined];
}

function validateSamples(samples) {
  if (!Array.isArray(samples) || samples.length === 0) {
    fail('الملف لا يحتوي على مصفوفة samples غير فارغة.');
  }
  const normalized = [];
  samples.forEach((sample, sampleIndex) => {
    const where = `العينة رقم ${sampleIndex + 1}`;
    if (!sample || typeof sample !== 'object') fail(`${where}: ليست كائنا صالحا.`);
    if (typeof sample.label !== 'string' || sample.label.trim().length === 0) {
      fail(`${where}: التسمية label يجب أن تكون نصا غير فارغ.`);
    }
    if (!Array.isArray(sample.strokes) || sample.strokes.length === 0) {
      fail(`${where} (${sample.label}): strokes يجب أن تكون مصفوفة غير فارغة.`);
    }
    const strokes = sample.strokes.map((stroke, strokeIndex) => {
      const strokeWhere = `${where} (${sample.label}) الخط ${strokeIndex + 1}`;
      if (!Array.isArray(stroke) || stroke.length < 2) {
        fail(`${strokeWhere}: يجب أن يحتوي على نقطتين على الأقل.`);
      }
      return stroke.map((point, pointIndex) => {
        const [x, y] = pointCoords(point);
        if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) {
          fail(`${strokeWhere} النقطة ${pointIndex + 1}: الإحداثيات يجب أن تكون أرقاما منتهية.`);
        }
        if (x < MIN_COORD || x > MAX_COORD || y < MIN_COORD || y > MAX_COORD) {
          fail(`${strokeWhere} النقطة ${pointIndex + 1}: الإحداثيات (${x}, ${y}) خارج النطاق [${MIN_COORD}, ${MAX_COORD}].`);
        }
        return [x, y];
      });
    });
    normalized.push({ label: sample.label.trim(), strokes });
  });
  return normalized;
}

function main() {
  const args = process.argv.slice(2);
  const merge = args.includes('--merge');
  const fileArg = args.find((arg) => !arg.startsWith('--'));
  if (!fileArg) fail('الاستخدام: node tools/import-samples.js <file.json> [--merge]');

  const inputPath = path.resolve(process.cwd(), fileArg);
  let raw;
  try {
    raw = fs.readFileSync(inputPath, 'utf8');
  } catch (error) {
    fail(`تعذر قراءة الملف "${fileArg}".`);
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    fail(`الملف "${fileArg}" ليس JSON صالحا.`);
  }
  if (!parsed || typeof parsed !== 'object') fail('محتوى الملف غير صالح.');
  const incoming = validateSamples(parsed.samples);

  let merged = incoming;
  if (merge) {
    const templatesPath = path.join(ROOT, 'data', 'templates.js');
    if (!fs.existsSync(templatesPath)) fail('تعذر الدمج: الملف data/templates.js غير موجود.');
    let existing;
    try {
      existing = readTemplatesFile(templatesPath);
    } catch (error) {
      fail('تعذر قراءة data/templates.js الحالي.');
    }
    if (!existing || !Array.isArray(existing.samples)) fail('data/templates.js الحالي لا يحتوي على samples صالحة.');
    const existingNormalized = existing.samples.map((sample) => ({
      label: String(sample.label).trim(),
      strokes: sample.strokes.map((stroke) => stroke.map((point) => {
        const [x, y] = pointCoords(point);
        return [x, y];
      })),
    }));
    merged = existingNormalized.concat(incoming);
  }

  const counts = new Map();
  for (const sample of merged) counts.set(sample.label, (counts.get(sample.label) || 0) + 1);

  for (const [label, count] of counts) {
    if (count < MIN_RECOMMENDED_PER_LABEL) {
      console.warn(`تحذير: التسمية "${label}" لديها ${count} عينات فقط (يُنصح بـ ${MIN_RECOMMENDED_PER_LABEL} على الأقل).`);
    }
  }

  const doc = {
    meta: {
      source: 'user',
      note: merge
        ? `Merged from ${path.basename(inputPath)} by tools/import-samples.js.`
        : `Imported from ${path.basename(inputPath)} by tools/import-samples.js.`,
    },
    canvas: (parsed.canvas && Number.isFinite(parsed.canvas.width) && Number.isFinite(parsed.canvas.height))
      ? { width: parsed.canvas.width, height: parsed.canvas.height }
      : CANVAS,
    samples: merged,
  };
  const target = path.join(ROOT, 'data', 'templates.js');
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, 'const GESTURE_TEMPLATES = ' + JSON.stringify(doc, null, 2) + ';\n');

  console.log('تم استيراد العينات إلى data/templates.js' + (merge ? ' (دمج).' : '.'));
  const labelWidth = Math.max(5, ...Array.from(counts.keys(), (label) => label.length));
  console.log('');
  console.log('التسمية'.padEnd(labelWidth + 2) + 'العدد');
  for (const [label, count] of counts) {
    console.log(label.padEnd(labelWidth + 2) + count);
  }
  console.log('-'.repeat(labelWidth + 8));
  console.log('المجموع'.padEnd(labelWidth + 2) + merged.length);
}

main();
