'use strict';

// Author tools core (task 18). Pure functions on a level draft, with no DOM,
// so the editor page and the tests share one implementation.

const EDITOR_DRAFT_KEY = 'magicpen.editor.draft.v1';
const EDITOR_DRAFT_VERSION = 1;

const EDITOR_SECTIONS = Object.freeze({
  elements: { label: 'عناصر', types: ['lamp', 'generator', 'lever', 'gear', 'bridge', 'target', 'mover', 'hang', 'flammable', 'dark'] },
  enemySpawns: { label: 'أعداء', types: ['walker', 'flyer', 'shield', 'slug', 'turret', 'charger', 'spitter'] },
  pages: { label: 'صفحات', types: ['slash', 'bridge', 'hook', 'spring', 'fire', 'rock', 'bow', 'strike', 'shield', 'order'] },
  platforms: { label: 'منصات', types: ['platform'] },
  movers: { label: 'منصات متحركة', types: ['mover'] },
  doors: { label: 'أبواب', types: ['door'] },
  plates: { label: 'بلاطات', types: ['plate'] },
  crates: { label: 'صناديق', types: ['crate'] },
  spikes: { label: 'أشواك', types: ['spike'] },
  water: { label: 'ماء', types: ['water'] },
  ropes: { label: 'حبال', types: ['rope'] },
  winds: { label: 'تيارات هواء', types: ['wind'] },
});

const EDITOR_RANGE_SECTIONS = Object.freeze(['spikes', 'water']);

function editorClone(level) {
  return JSON.parse(JSON.stringify(level));
}

function editorSectionList(draft, section) {
  if (!(section in EDITOR_SECTIONS)) return null;
  if (!Array.isArray(draft[section])) draft[section] = [];
  return draft[section];
}

function editorNextId(draft, prefix) {
  const list = Array.isArray(draft[prefix === 'door' ? 'doors' : 'elements']) ? draft[prefix === 'door' ? 'doors' : 'elements'] : [];
  let max = 0;
  for (const item of list) {
    const match = new RegExp(`^${prefix}-(\\d+)$`).exec(String(item.id || ''));
    if (match) max = Math.max(max, Number(match[1]));
  }
  return `${prefix}-${max + 1}`;
}

// x and width of an item; spikes and water use x1/x2.
function editorItemX(item) {
  if (!item) return 0;
  if (Number.isFinite(item.x)) return item.x;
  if (Number.isFinite(item.x1)) return item.x1;
  return 0;
}

function editorItemW(item, fallback = 60) {
  if (!item) return fallback;
  if (Number.isFinite(item.w)) return item.w;
  if (Number.isFinite(item.x1) && Number.isFinite(item.x2)) return item.x2 - item.x1;
  if (Number.isFinite(item.r)) return item.r * 2;
  return fallback;
}

function editorItemY(item) {
  if (!item) return 0;
  if (Number.isFinite(item.y)) return item.y;
  if (Number.isFinite(item.top)) return item.top;
  return 0;
}

// One new item of the chosen type/section at x,y.
function editorAdd(draft, section, type, x, y) {
  const list = editorSectionList(draft, section);
  if (!list) return null;
  const px = Number.isFinite(x) ? Math.round(x) : 0;
  const py = Number.isFinite(y) ? Math.round(y) : 0;
  let item;
  switch (section) {
    case 'elements':
      item = { id: editorNextId(draft, 'el'), type: type || 'lamp', x: px, y: py };
      break;
    case 'enemySpawns':
      item = { type: type || 'walker', x: px, y: py, patrol: [px - 90, px + 90] };
      break;
    case 'pages':
      item = { id: type || 'slash', gesture: type || 'slash', x: px, y: py };
      break;
    case 'platforms':
      item = { x: px, y: py, w: 120 };
      break;
    case 'movers':
      item = { x: px, y: py, w: 88, amp: 40, speed: 1.4, phase: 0 };
      break;
    case 'doors':
      item = { id: editorNextId(draft, 'door'), x: px, top: py || 296, drawable: false };
      break;
    case 'plates': {
      const firstDoor = (draft.doors || [])[0];
      item = { x: px, w: 80, door: firstDoor ? firstDoor.id : null };
      break;
    }
    case 'crates':
      item = { x: px, drop: 'ink' };
      break;
    case 'spikes':
    case 'water':
      item = { x1: px, x2: px + 80 };
      break;
    case 'ropes':
      item = { x: px, ropeTop: 100, y: py, r: 30, damage: 60 };
      break;
    case 'winds':
      item = { x: px, y: py || 360, r: 160, vx: 0, vy: -420 };
      break;
    default:
      return null;
  }
  list.push(item);
  return item;
}

function editorMove(draft, section, index, x, y) {
  const list = editorSectionList(draft, section);
  const item = list && list[index];
  if (!item || !Number.isFinite(x)) return false;
  if (EDITOR_RANGE_SECTIONS.includes(section)) {
    const width = Math.max(40, editorItemW(item, 80));
    item.x1 = Math.round(x);
    item.x2 = Math.round(x) + width;
  } else {
    item.x = Math.round(x);
  }
  if (Number.isFinite(y)) {
    if (section === 'doors') item.top = Math.round(y);
    else if (section !== 'crates' && section !== 'spikes' && section !== 'water') item.y = Math.round(y);
  }
  return true;
}

function editorRemove(draft, section, index) {
  const list = editorSectionList(draft, section);
  if (!list || !list[index]) return false;
  list.splice(index, 1);
  return true;
}

function editorSet(draft, section, index, patch) {
  const list = editorSectionList(draft, section);
  if (!list || !list[index] || !patch) return false;
  Object.assign(list[index], patch);
  return true;
}

function editorDistance(item, x, y) {
  return Math.hypot(editorItemX(item) - x, editorItemY(item) - y);
}

// Nearest item under the pointer across all sections.
function editorFindAt(draft, x, y, radius = 46) {
  let best = null;
  for (const section of Object.keys(EDITOR_SECTIONS)) {
    const list = Array.isArray(draft[section]) ? draft[section] : [];
    list.forEach((item, index) => {
      const d = editorDistance(item, x, y);
      if (d <= radius && (!best || d < best.distance)) best = { section, index, item, distance: d };
      const left = editorItemX(item);
      const width = editorItemW(item, 0);
      if (width > 0 && x >= left - 12 && x <= left + width + 12 && Math.abs(editorItemY(item) - y) <= 40) {
        const d2 = Math.abs(editorItemY(item) - y) + 12;
        if (!best || d2 < best.distance) best = { section, index, item, distance: d2 };
      }
    });
  }
  return best;
}

function editorCounts(draft) {
  const counts = {};
  for (const section of Object.keys(EDITOR_SECTIONS)) counts[section] = Array.isArray(draft[section]) ? draft[section].length : 0;
  return counts;
}

function editorExport(draft) {
  return JSON.stringify({ version: EDITOR_DRAFT_VERSION, level: draft }, null, 2);
}

function editorExportJs(draft) {
  return `// صُدّر من محرر وادي الحبر\nLEVELS.push(${JSON.stringify(draft, null, 2)});\n`;
}

// Import accepts the editor file ({version, level}) or a bare level object.
function editorImport(text) {
  let data;
  try {
    data = JSON.parse(String(text));
  } catch (error) {
    return { ok: false, errors: ['الملف ليس JSON صالحًا: ' + error.message], draft: null };
  }
  const draft = data && data.level && typeof data.level === 'object' ? data.level : data;
  const errors = [];
  if (!draft || typeof draft !== 'object') errors.push('لا مرحلة في الملف');
  if (draft && !Number.isFinite(draft.goalX)) errors.push('goalX مطلوب');
  if (draft && !(Array.isArray(draft.ground) && draft.ground.length)) errors.push('ground مطلوب');
  if (errors.length) return { ok: false, errors, draft: null };
  return { ok: true, errors: [], draft: editorClone(draft) };
}

function editorSaveDraft(draft) {
  if (typeof localStorage === 'undefined') return false;
  localStorage.setItem(EDITOR_DRAFT_KEY, editorExport(draft));
  return true;
}

function editorLoadDraft() {
  if (typeof localStorage === 'undefined') return null;
  const raw = localStorage.getItem(EDITOR_DRAFT_KEY);
  if (!raw) return null;
  const result = editorImport(raw);
  return result.ok ? result.draft : null;
}

function editorClearDraft() {
  if (typeof localStorage === 'undefined') return false;
  localStorage.removeItem(EDITOR_DRAFT_KEY);
  return true;
}

// The trial page replaces the matching level with the saved draft.
function editorApplyDraft(levels, draft) {
  if (!Array.isArray(levels) || !draft) return levels;
  const index = levels.findIndex((level) => level && level.id === draft.id);
  const at = index >= 0 ? index : 0;
  if (!levels.length) return levels;
  levels[at] = Object.freeze({ ...levels[at], ...draft });
  return levels;
}

function editorTrialUrl(base, levelId) {
  const prefix = String(base || 'index.html').split('?')[0];
  return `${prefix}?editor=1&level=${levelId || 1}`;
}
