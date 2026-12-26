'use strict';

// Shared assertion helper. summary() prints the two lines parsed by run-all.js.
function deepEqual(a, b) {
  if (Object.is(a, b)) return true;
  if (typeof a !== typeof b || a === null || b === null) return false;
  if (typeof a !== 'object') return false;
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch (error) {
    return false;
  }
}

function makeAsserter(name = 'test') {
  let passed = 0;
  const failures = [];

  function ok(condition, message) {
    if (condition) {
      passed++;
      return true;
    }
    failures.push(message || `check failed (${name})`);
    return false;
  }

  function eq(a, b, message) {
    return ok(deepEqual(a, b), message || `${name}: expected equal values (got ${String(a)}, expected ${String(b)})`);
  }

  function near(a, b, tolerance, message) {
    const good = Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= tolerance;
    return ok(good, message || `${name}: expected ${a} to be within ${tolerance} of ${b}`);
  }

  function summary() {
    console.log(`Passed checks: ${passed}`);
    console.log(`Failed checks: ${failures.length}`);
    if (failures.length > 0) {
      console.log('Failures:');
      for (const failure of failures.slice(0, 50)) console.log(`  - ${failure}`);
      if (failures.length > 50) console.log(`  ... and ${failures.length - 50} more`);
    }
    const code = failures.length > 0 ? 1 : 0;
    process.exitCode = code;
    return code;
  }

  return { name, ok, eq, near, summary, get passed() { return passed; }, get failures() { return failures.slice(); } };
}

module.exports = { makeAsserter, deepEqual };
