'use strict';

// Verifies every top-level class/function/uppercase const is documented in docs/INTERFACES.md.
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const DOCS_FILE = path.join(ROOT, 'docs', 'INTERFACES.md');
const IGNORE_FILE = path.join(ROOT, 'docs', 'interfaces-ignore.txt');

function jsFiles() {
  const files = fs.readdirSync(ROOT)
    .filter((name) => name.endsWith('.js'))
    .sort()
    .map((name) => path.join(ROOT, name));
  const templates = path.join(ROOT, 'data', 'templates.js');
  if (fs.existsSync(templates)) files.push(templates);
  return files;
}

function collectNames() {
  const names = new Map();
  for (const file of jsFiles()) {
    const code = fs.readFileSync(file, 'utf8');
    const patterns = [
      { re: /^class\s+([A-Za-z_$][\w$]*)/gm, kind: 'class' },
      { re: /^function\s+([A-Za-z_$][\w$]*)/gm, kind: 'function' },
      { re: /^const\s+([A-Z][A-Z0-9_]*)\s*=/gm, kind: 'const' },
    ];
    for (const { re, kind } of patterns) {
      re.lastIndex = 0;
      let match;
      while ((match = re.exec(code)) !== null) {
        const name = match[1];
        if (!names.has(name)) {
          names.set(name, { kind, file: path.relative(ROOT, file).split(path.sep).join('/') });
        }
      }
    }
  }
  return names;
}

function readIgnore() {
  if (!fs.existsSync(IGNORE_FILE)) return new Set();
  const ignored = new Set();
  for (const line of fs.readFileSync(IGNORE_FILE, 'utf8').split(/\r?\n/)) {
    const name = line.split('#')[0].trim();
    if (name) ignored.add(name);
  }
  return ignored;
}

function main() {
  if (!fs.existsSync(DOCS_FILE)) {
    console.log('docs/INTERFACES.md is missing.');
    console.log('Passed checks: 0');
    console.log('Failed checks: 1');
    process.exitCode = 1;
    return;
  }
  const docs = fs.readFileSync(DOCS_FILE, 'utf8');
  const names = collectNames();
  const ignored = readIgnore();
  const missing = [];
  let passed = 0;
  for (const [name, info] of names) {
    if (ignored.has(name)) continue;
    if (docs.includes('`' + name + '`')) {
      passed++;
    } else {
      missing.push(`${name} (${info.kind}, ${info.file})`);
    }
  }
  if (missing.length > 0) {
    console.log('Undocumented top-level names (add them between backticks in docs/INTERFACES.md or ignore them in docs/interfaces-ignore.txt):');
    for (const item of missing) console.log(`  - ${item}`);
  } else {
    console.log(`All ${passed} top-level names are documented across ${jsFiles().length} source files (${ignored.size} ignored).`);
  }
  console.log(`Passed checks: ${passed}`);
  console.log(`Failed checks: ${missing.length}`);
  process.exitCode = missing.length > 0 ? 1 : 0;
}

main();
