'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');

// Runs the given project-relative scripts in one vm context and returns the context.
function loadScripts(files) {
  const sandbox = { console, Math };
  sandbox.window = sandbox;
  const context = vm.createContext(sandbox);
  for (const file of files) {
    const fullPath = path.isAbsolute(file) ? file : path.join(ROOT, file);
    const code = fs.readFileSync(fullPath, 'utf8');
    vm.runInContext(code, context, { filename: file });
  }
  return context;
}

// Loads data/templates.js (or another templates file) and returns GESTURE_TEMPLATES.
function readTemplatesFile(filePath) {
  const fullPath = path.isAbsolute(filePath) ? filePath : path.join(ROOT, filePath);
  const code = fs.readFileSync(fullPath, 'utf8');
  const context = vm.createContext({});
  vm.runInContext(code, context, { filename: fullPath });
  return vm.runInContext('GESTURE_TEMPLATES', context);
}

module.exports = { loadScripts, readTemplatesFile, ROOT };
