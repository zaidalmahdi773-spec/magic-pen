'use strict';

// Playtest log (task 18). It records rejected drawings, cancelled drawings and
// death sites, and can export them as JSON. `?debug=1` shows the panel.
// The log never feeds the simulation: it only reads small facts.

const DEBUG_LOG_MAX = 400;
const DEBUG_LOG = [];

function debugEnabled() {
  return typeof location !== 'undefined' && /[?&]debug=1(?:&|$)/.test(String(location.search || ''));
}

function logGameEvent(type, data) {
  if (!type) return null;
  const entry = {
    t: Math.round((typeof S !== 'undefined' && S && S.time ? S.time : 0) * 100) / 100,
    time: Date.now ? Date.now() : 0,
    type,
    level: typeof LEVEL_ID !== 'undefined' ? LEVEL_ID : 0,
    x: typeof S !== 'undefined' && S && S.hero ? Math.round(S.hero.x) : null,
    ...(data && typeof data === 'object' ? data : {}),
  };
  DEBUG_LOG.push(entry);
  if (DEBUG_LOG.length > DEBUG_LOG_MAX) DEBUG_LOG.splice(0, DEBUG_LOG.length - DEBUG_LOG_MAX);
  if (typeof renderDebugPanel === 'function') renderDebugPanel();
  return entry;
}

// One place for every rejected drawing, with the reason the game showed.
function logDrawingRejected(reason, info) {
  return logGameEvent('drawing-rejected', {
    reason: reason || 'unknown',
    kind: info && info.kind ? info.kind : null,
    ink: info && info.ink ? info.ink : null,
  });
}

function logDrawingCancelled(reason) {
  return logGameEvent('drawing-cancelled', { reason: reason || 'cancel' });
}

function logDeath(cause) {
  const p = typeof S !== 'undefined' && S ? S.hero : null;
  const entry = logGameEvent('death', {
    cause: cause || 'hit',
    heroX: p ? Math.round(p.x) : null,
    heroY: p ? Math.round(p.y) : null,
  });
  // A death site for the heat map of the playtest.
  if (typeof S !== 'undefined' && S) {
    if (!Array.isArray(S.deathSites)) S.deathSites = [];
    S.deathSites.push({ x: p ? Math.round(p.x) : 0, y: p ? Math.round(p.y) : 0, cause: cause || 'hit' });
  }
  return entry;
}

function debugEntries() {
  return DEBUG_LOG.slice();
}

function debugClear() {
  DEBUG_LOG.length = 0;
  if (typeof renderDebugPanel === 'function') renderDebugPanel();
  return [];
}

function debugSummary() {
  const counts = {};
  for (const entry of DEBUG_LOG) counts[entry.type] = (counts[entry.type] || 0) + 1;
  return {
    total: DEBUG_LOG.length,
    counts,
    deathSites: typeof S !== 'undefined' && S && Array.isArray(S.deathSites) ? S.deathSites.slice() : [],
  };
}

function debugExportJson() {
  return JSON.stringify({
    version: 1,
    level: typeof LEVEL_ID !== 'undefined' ? LEVEL_ID : 0,
    exportedAt: new Date().toISOString(),
    summary: debugSummary(),
    entries: DEBUG_LOG,
  }, null, 2);
}

function debugDownload() {
  if (typeof document === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') {
    return debugExportJson();
  }
  const blob = new Blob([debugExportJson()], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `magicpen-debug-${typeof LEVEL_ID !== 'undefined' ? LEVEL_ID : 0}.json`;
  if (typeof link.click === 'function') link.click();
  if (typeof URL.revokeObjectURL === 'function') setTimeout(() => URL.revokeObjectURL(url), 1500);
  return blob.size;
}

const debugPanelEl = typeof document !== 'undefined' ? document.getElementById('debuglog') : null;
const debugListEl = typeof document !== 'undefined' ? document.getElementById('debug-list') : null;
const debugSummaryEl = typeof document !== 'undefined' ? document.getElementById('debug-summary') : null;

function renderDebugPanel() {
  if (!debugPanelEl) return null;
  const open = debugEnabled() || debugPanelEl.getAttribute('data-open') === 'true';
  debugPanelEl.hidden = !open;
  if (!open) return null;
  if (debugSummaryEl) {
    const summary = debugSummary();
    debugSummaryEl.textContent = `${summary.total} حدث • موت ${summary.counts.death || 0} • رفض ${summary.counts['drawing-rejected'] || 0} • إلغاء ${summary.counts['drawing-cancelled'] || 0}`;
  }
  if (debugListEl && typeof debugListEl.appendChild === 'function') {
    debugListEl.textContent = '';
    for (const entry of DEBUG_LOG.slice(-30).reverse()) {
      const item = document.createElement('li');
      const extra = entry.reason ? ` — ${entry.reason}` : entry.kind ? ` — ${entry.kind}` : '';
      item.textContent = `${entry.t}s ${entry.type}${extra} @ ${entry.x === null ? '-' : entry.x}`;
      debugListEl.appendChild(item);
    }
  }
  return debugSummary();
}

const debugExportEl = typeof document !== 'undefined' ? document.getElementById('debug-export') : null;
const debugClearEl = typeof document !== 'undefined' ? document.getElementById('debug-clear') : null;
const debugCloseEl = typeof document !== 'undefined' ? document.getElementById('debug-close') : null;

if (debugExportEl) debugExportEl.addEventListener('click', debugDownload);
if (debugClearEl) debugClearEl.addEventListener('click', debugClear);
if (debugCloseEl) {
  debugCloseEl.addEventListener('click', () => {
    if (debugPanelEl) {
      debugPanelEl.setAttribute('data-open', 'false');
      debugPanelEl.hidden = true;
    }
  });
}
if (debugEnabled()) renderDebugPanel();
