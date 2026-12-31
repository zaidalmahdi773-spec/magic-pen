#!/usr/bin/env node
'use strict';

// CLI for stage-v2/validate.js (task 18).
//   node tools/validate-level.js stage-v2/levels/level1.js [--json]
// Prints the proven checks, the errors and what the tool cannot prove.
// Exit code 1 when the level has an error.

const fs = require('fs');
const path = require('path');
const vm = require('vm');

// Earlier levels in the same folder teach drawings used by this level.
function earlierLevels(file) {
  const dir = path.dirname(file);
  const match = /^level(\d+)\.js$/.exec(path.basename(file));
  const files = [];
  if (!match) return files;
  for (let n = 1; n < Number(match[1]); n += 1) {
    const prev = path.join(dir, `level${n}.js`);
    if (fs.existsSync(prev)) files.push(prev);
  }
  return files;
}

function loadLevel(file) {
  const sandbox = { LEVELS: [], Object, console };
  vm.createContext(sandbox);
  const root = path.join(__dirname, '..');
  vm.runInContext(fs.readFileSync(path.join(root, 'stage-v2', 'validate.js'), 'utf8'), sandbox, { filename: 'validate.js' });
  for (const prev of earlierLevels(file)) {
    vm.runInContext(fs.readFileSync(prev, 'utf8'), sandbox, { filename: prev });
  }
  vm.runInContext(fs.readFileSync(path.resolve(file), 'utf8'), sandbox, { filename: file });
  sandbox.__targetId = sandbox.LEVELS.length ? sandbox.LEVELS[sandbox.LEVELS.length - 1].id : null;
  return sandbox;
}

function main() {
  const args = process.argv.slice(2);
  const file = args.find((a) => !a.startsWith('--'));
  const asJson = args.includes('--json');
  if (!file) {
    console.error('الاستخدام: node tools/validate-level.js <ملف المرحلة> [--json]');
    process.exit(2);
  }
  const sandbox = loadLevel(file);
  const all = sandbox.LEVELS || [];
  if (!all.length) {
    console.error('لا مرحلة في الملف');
    process.exit(2);
  }
  // Only the requested level is printed; earlier ones only supply learned drawings.
  const onlyTarget = !args.includes('--all');
  const levels = onlyTarget ? all.filter((level) => level.id === all[all.length - 1].id) : all;
  let failed = false;
  const known = [];
  for (const level of all) {
    if (levels.includes(level)) break;
    for (const page of level.pages || []) if (page && page.gesture) known.push(page.gesture);
  }
  const reports = levels.map((level) => {
    const report = sandbox.validatePlayable(level, { known: known.slice() });
    for (const page of level.pages || []) if (page && page.gesture) known.push(page.gesture);
    if (!report.ok) failed = true;
    return { level: level.id, title: level.title, ...report };
  });
  if (asJson) {
    console.log(JSON.stringify(reports, null, 2));
  } else {
    for (const report of reports) {
      console.log(`# المرحلة ${report.level}: ${report.title}`);
      console.log(`  الأخطاء: ${report.errors.length ? report.errors.join(' | ') : 'لا شيء'}`);
      console.log(`  التحذيرات: ${report.warnings.length ? report.warnings.join(' | ') : 'لا شيء'}`);
      console.log(`  المثبت: ${report.proven.join(' | ')}`);
      console.log(`  غير المثبت: ${report.unproven.join(' | ')}`);
    }
  }
  process.exit(failed ? 1 : 0);
}

main();
