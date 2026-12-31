'use strict';

// Unified test runner: discovers tests, runs each in its own node process, and summarizes.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
// The ink fingerprint run takes a few minutes on a busy machine, so one file
// may use up to ten minutes.
const TIMEOUT_MS = 600000;

function parseArgs(argv) {
  const options = { only: null, list: false, verbose: false, browser: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--list') options.list = true;
    else if (arg === '--verbose') options.verbose = true;
    else if (arg === '--browser') options.browser = true;
    else if (arg === '--only') options.only = argv[++i] || null;
    else if (arg.startsWith('--only=')) options.only = arg.slice('--only='.length);
    else {
      console.error(`Unknown option: ${arg}`);
      process.exit(1);
    }
  }
  return options;
}

function discover() {
  const files = [];
  const testDir = path.join(ROOT, 'tests');
  for (const name of fs.readdirSync(testDir).sort()) {
    if (name.endsWith('.test.js')) files.push(`tests/${name}`);
  }
  if (fs.existsSync(path.join(testDir, 'simulate.js'))) files.push('tests/simulate.js');
  if (fs.existsSync(path.join(testDir, 'golden.js'))) files.push('tests/golden.js');
  if (fs.existsSync(path.join(testDir, 'stage-golden.js'))) files.push('tests/stage-golden.js');
  if (fs.existsSync(path.join(testDir, 'stage-v2-golden.js'))) files.push('tests/stage-v2-golden.js');
  if (fs.existsSync(path.join(ROOT, 'tools', 'check-docs.js'))) files.push('tools/check-docs.js');
  return files;
}

function parseCounts(output) {
  let passed = null;
  let failed = null;
  const combined = output.match(/Passed checks:\s*(\d+)\s*,\s*Failed checks:\s*(\d+)/i);
  if (combined) {
    passed = Number(combined[1]);
    failed = Number(combined[2]);
    return { passed, failed };
  }
  const p = output.match(/Passed checks:\s*(\d+)/i) || output.match(/Passed:\s*(\d+)/i) || output.match(/(\d+)\s+passed/i);
  const f = output.match(/Failed checks:\s*(\d+)/i) || output.match(/Failed:\s*(\d+)/i) || output.match(/(\d+)\s+failed/i);
  if (p) passed = Number(p[1]);
  if (f) failed = Number(f[1]);
  return { passed, failed };
}

function padRight(text, width) {
  const value = String(text);
  return value.length >= width ? value : value + ' '.repeat(width - value.length);
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  let files = discover();
  if (options.only) {
    const needle = options.only.toLowerCase();
    files = files.filter((file) => file.toLowerCase().includes(needle));
  }
  if (options.browser && fs.existsSync(path.join(ROOT, 'tools', 'smoke.js'))) {
    if (!options.only || 'tools/smoke.js'.includes(options.only.toLowerCase())) {
      files.push('tools/smoke.js');
    }
  }

  if (options.list) {
    for (const file of files) console.log(file);
    return 0;
  }

  if (files.length === 0) {
    console.error('No test files matched.');
    return 1;
  }

  const rows = [];
  let totalPassed = 0;
  let totalFailed = 0;
  let anyFailed = false;

  for (const file of files) {
    const fullPath = path.join(ROOT, file);
    const started = Date.now();
    const result = spawnSync(process.execPath, [fullPath], {
      cwd: ROOT,
      encoding: 'utf8',
      timeout: TIMEOUT_MS,
      maxBuffer: 64 * 1024 * 1024,
    });
    const elapsedSec = (Date.now() - started) / 1000;
    const output = `${result.stdout || ''}${result.stderr || ''}`;
    const timedOut = result.error && result.error.code === 'ETIMEDOUT';
    const status = timedOut ? 'FAIL' : result.status === 0 ? 'PASS' : result.status === 2 ? 'SKIP' : 'FAIL';
    const counts = parseCounts(output);

    if (status === 'PASS') {
      if (counts.passed !== null) totalPassed += counts.passed;
      if (counts.failed !== null) totalFailed += counts.failed;
    } else if (status === 'SKIP') {
      if (counts.passed !== null) totalPassed += counts.passed;
      if (counts.failed !== null) totalFailed += counts.failed;
    } else {
      anyFailed = true;
      if (counts.passed !== null) totalPassed += counts.passed;
      if (counts.failed !== null) totalFailed += counts.failed;
    }

    rows.push({
      file,
      status,
      passed: counts.passed === null ? '-' : counts.passed,
      failed: counts.failed === null ? '-' : counts.failed,
      elapsed: elapsedSec,
      output,
      timedOut,
    });
  }

  if (options.verbose) {
    for (const row of rows) {
      console.log(`\n===== ${row.file} =====`);
      console.log(row.output.replace(/\s+$/, ''));
    }
  }

  console.log('');
  console.log(
    padRight('File', 32) + padRight('Status', 8) + padRight('Passed', 10) + padRight('Failed', 10) + 'Time',
  );
  console.log('-'.repeat(72));
  for (const row of rows) {
    console.log(
      padRight(row.file, 32) +
      padRight(row.status, 8) +
      padRight(row.passed, 10) +
      padRight(row.failed, 10) +
      `${row.elapsed.toFixed(2)}s`,
    );
  }
  console.log('-'.repeat(72));
  console.log(
    padRight('TOTAL', 32) +
    padRight(anyFailed ? 'FAIL' : 'PASS', 8) +
    padRight(totalPassed, 10) +
    padRight(totalFailed, 10) +
    `${rows.reduce((sum, row) => sum + row.elapsed, 0).toFixed(2)}s`,
  );

  for (const row of rows) {
    if (row.status === 'FAIL' && !options.verbose) {
      console.log(`\n--- last 30 lines of ${row.file} ---`);
      const lines = row.output.replace(/\s+$/, '').split(/\r?\n/);
      for (const line of lines.slice(-30)) console.log(line);
      if (row.timedOut) console.log(`(timed out after ${TIMEOUT_MS / 1000}s)`);
    }
    if (row.status === 'SKIP') {
      const lines = row.output.replace(/\s+$/, '').split(/\r?\n/).filter(Boolean);
      console.log(`\nSKIP ${row.file}: ${lines.slice(-2).join(' | ')}`);
    }
  }

  return anyFailed ? 1 : 0;
}

process.exitCode = main();
