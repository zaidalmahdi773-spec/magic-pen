// Data-file enemies (task 14) are valid spawn types too.
function isEnemyKind(type) {
  return typeof ENEMY_KIND_BY_ID !== 'undefined' && Boolean(ENEMY_KIND_BY_ID[type]);
}

'use strict';

// Level file format and its validator (task 11). Pure: no DOM, no S.
// A level file calls LEVELS.push(Object.freeze({...})). The engine reads the
// fields below and refuses a file that breaks them, with a clear message.

const LEVEL_FORMAT = Object.freeze({
  version: 2,
  required: Object.freeze(['id', 'title', 'world', 'ground', 'start', 'goalX', 'gate', 'zones', 'enemySpawns', 'checkpoints']),
  // Arrays the engine reads; a missing one is an error unless listed optional.
  arrays: Object.freeze(['ground', 'platforms', 'movers', 'spikes', 'crates', 'checkpoints', 'pickupSpawns', 'enemySpawns', 'zones', 'zonePalettes', 'pages', 'secrets']),
  optionalArrays: Object.freeze(['water', 'plates', 'doors', 'ropes', 'winds', 'inscriptions']),
});

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const isText = (v) => typeof v === 'string' && v.length > 0;

// Returns an array of clear error strings. Empty means the level is valid.
// options: { enemyTypes, gestures, inks, levelIds } — checked when given.
function validateLevel(level, options = {}) {
  const errors = [];
  const fail = (path, message) => errors.push(`${path}: ${message}`);
  if (!level || typeof level !== 'object') return ['level: not an object'];

  for (const key of LEVEL_FORMAT.required) {
    if (level[key] === undefined || level[key] === null) fail(key, 'is required');
  }
  if (!Number.isInteger(level.id) || level.id <= 0) fail('id', 'must be a positive integer');
  if (!isText(level.title)) fail('title', 'must be a non-empty string');

  const world = level.world;
  if (!world || typeof world !== 'object') {
    fail('world', 'is required');
  } else {
    if (!isNum(world.width) || world.width <= 0) fail('world.width', 'must be a positive number');
    if (!isNum(world.floorY)) fail('world.floorY', 'must be a number');
    if (!isNum(world.gravity) || world.gravity <= 0) fail('world.gravity', 'must be a positive number');
  }
  const width = world && isNum(world.width) ? world.width : Infinity;
  const inside = (path, x) => {
    if (!isNum(x)) fail(path, 'must be a number');
    else if (x < 0 || x > width) fail(path, `must be between 0 and the level width (${width})`);
  };

  if (!Array.isArray(level.ground) || level.ground.length === 0) {
    fail('ground', 'needs at least one segment');
  } else {
    level.ground.forEach((g, i) => {
      if (!g || !isNum(g.x1) || !isNum(g.x2) || g.x1 >= g.x2) fail(`ground[${i}]`, 'needs numbers with x1 < x2');
    });
  }

  const start = level.start;
  if (!start || typeof start !== 'object') {
    fail('start', 'is required');
  } else {
    inside('start.x', start.x);
    inside('start.y', start.y);
  }
  inside('goalX', level.goalX);

  const gate = level.gate;
  if (!gate || typeof gate !== 'object') {
    fail('gate', 'is required');
  } else {
    inside('gate.x', gate.x);
    if (!isNum(gate.w) || gate.w <= 0) fail('gate.w', 'must be a positive number');
  }

  if (!Array.isArray(level.zones) || level.zones.length === 0) {
    fail('zones', 'needs at least one zone');
  } else {
    level.zones.forEach((z, i) => {
      if (!z || !isNum(z.x1) || !isNum(z.x2) || z.x1 >= z.x2) fail(`zones[${i}]`, 'needs numbers with x1 < x2');
      else if (!isText(z.name)) fail(`zones[${i}].name`, 'must be a non-empty string');
    });
  }

  if (!Array.isArray(level.checkpoints)) {
    fail('checkpoints', 'must be an array');
  } else {
    level.checkpoints.forEach((cp, i) => {
      if (isNum(cp)) { inside(`checkpoints[${i}]`, cp); return; }
      if (!cp || typeof cp !== 'object') { fail(`checkpoints[${i}]`, 'must be a number or { x, y? }'); return; }
      inside(`checkpoints[${i}].x`, cp.x);
      if (cp.y !== undefined && !isNum(cp.y)) fail(`checkpoints[${i}].y`, 'must be a number');
    });
  }

  if (!Array.isArray(level.enemySpawns)) {
    fail('enemySpawns', 'must be an array');
  } else {
    level.enemySpawns.forEach((sp, i) => {
      if (!sp || typeof sp !== 'object') { fail(`enemySpawns[${i}]`, 'must be an object'); return; }
      if (!isText(sp.type)) fail(`enemySpawns[${i}].type`, 'is required');
      else if (options.enemyTypes && !options.enemyTypes.includes(sp.type) && !isEnemyKind(sp.type)) fail(`enemySpawns[${i}].type`, `unknown enemy type "${sp.type}"`);
      inside(`enemySpawns[${i}].x`, sp.x);
      if (!isNum(sp.y)) fail(`enemySpawns[${i}].y`, 'must be a number');
      if (sp.min !== undefined || sp.max !== undefined) {
        if (!isNum(sp.min) || !isNum(sp.max)) fail(`enemySpawns[${i}]`, 'patrol needs numeric min and max');
        else if (sp.min > sp.max) fail(`enemySpawns[${i}]`, 'min must not pass max');
      }
    });
  }

  // Optional arrays: when present they must be arrays of the right shape.
  for (const key of LEVEL_FORMAT.arrays) {
    if (level[key] !== undefined && !Array.isArray(level[key])) fail(key, 'must be an array');
  }
  for (const key of LEVEL_FORMAT.optionalArrays) {
    if (level[key] !== undefined && !Array.isArray(level[key])) fail(key, 'must be an array');
  }
  if (Array.isArray(level.platforms)) {
    level.platforms.forEach((p, i) => {
      if (!p || !isNum(p.x) || !isNum(p.y) || !isNum(p.w) || p.w <= 0) fail(`platforms[${i}]`, 'needs numbers x, y and w > 0');
    });
  }
  if (Array.isArray(level.doors)) {
    level.doors.forEach((d, i) => {
      if (!d || !isText(d.id)) fail(`doors[${i}].id`, 'is required');
      else if (!isNum(d.x)) fail(`doors[${i}].x`, 'must be a number');
      if (d && d.drawable !== undefined && typeof d.drawable !== 'boolean') fail(`doors[${i}].drawable`, 'must be true or false');
    });
  }
  if (Array.isArray(level.water)) {
    level.water.forEach((w, i) => {
      if (!w || !isNum(w.x1) || !isNum(w.x2) || w.x1 >= w.x2) fail(`water[${i}]`, 'needs numbers with x1 < x2');
      else {
        if (w.top !== undefined && !isNum(w.top)) fail(`water[${i}].top`, 'must be a number');
        if (w.depth !== undefined && (!isNum(w.depth) || w.depth <= 0)) fail(`water[${i}].depth`, 'must be a positive number');
      }
    });
  }
  if (Array.isArray(level.winds)) {
    level.winds.forEach((w, i) => {
      if (!w || !isNum(w.x) || !isNum(w.y)) fail(`winds[${i}]`, 'needs numbers x and y');
      else if (!isNum(w.r) || w.r <= 0) fail(`winds[${i}].r`, 'must be a positive number');
      else if (!isNum(w.vx) || !isNum(w.vy)) fail(`winds[${i}]`, 'needs numbers vx and vy');
      else if (w.x < 0 || w.x > width) fail(`winds[${i}].x`, `must be between 0 and the level width (${width})`);
    });
  }

  const gestures = options.gestures || [];
  const pageIds = [];
  if (Array.isArray(level.pages)) {
    level.pages.forEach((pg, i) => {
      if (!pg || !isText(pg.id)) { fail(`pages[${i}].id`, 'is required'); return; }
      if (pageIds.includes(pg.id)) fail(`pages[${i}].id`, `duplicate page id "${pg.id}"`);
      pageIds.push(pg.id);
      if (!isText(pg.gesture)) fail(`pages[${i}].gesture`, 'is required');
      else if (options.gestures && !gestures.includes(pg.gesture)) fail(`pages[${i}].gesture`, `unknown drawing "${pg.gesture}"`);
      inside(`pages[${i}].x`, pg.x);
      if (!isNum(pg.y)) fail(`pages[${i}].y`, 'must be a number');
    });
  }
  if (Array.isArray(level.secrets)) {
    level.secrets.forEach((sc, i) => {
      if (!sc || !isText(sc.id)) { fail(`secrets[${i}].id`, 'is required'); return; }
      if (!isNum(sc.x1) || !isNum(sc.x2) || sc.x1 >= sc.x2) fail(`secrets[${i}]`, 'needs numbers with x1 < x2');
      if (!isText(sc.name)) fail(`secrets[${i}].name`, 'must be a non-empty string');
    });
  }

  // Collectible lore inscriptions (task 10): optional array of
  // { id, x, y, title, text }, with unique ids inside the level.
  if (Array.isArray(level.inscriptions)) {
    const seenInscriptions = new Set();
    level.inscriptions.forEach((ins, i) => {
      if (!ins || typeof ins !== 'object' || Array.isArray(ins)) { fail(`inscriptions[${i}]`, 'must be an object'); return; }
      if (!isText(ins.id)) fail(`inscriptions[${i}].id`, 'is required');
      else if (seenInscriptions.has(ins.id)) fail(`inscriptions[${i}].id`, `duplicate inscription id "${ins.id}"`);
      else seenInscriptions.add(ins.id);
      inside(`inscriptions[${i}].x`, ins.x);
      if (!isNum(ins.y)) fail(`inscriptions[${i}].y`, 'must be a number');
      if (!isText(ins.title)) fail(`inscriptions[${i}].title`, 'must be a non-empty string');
      if (!isText(ins.text)) fail(`inscriptions[${i}].text`, 'must be a non-empty string');
    });
  }

  // World elements (task 15).
  if (level.elements !== undefined) {
    if (!Array.isArray(level.elements)) fail('elements', 'must be an array');
    else {
      const seen = new Set();
      level.elements.forEach((el, i) => {
        if (!el || typeof el !== 'object') { fail(`elements[${i}]`, 'must be an object'); return; }
        if (!isText(el.id)) fail(`elements[${i}].id`, 'is required');
        else if (seen.has(el.id)) fail(`elements[${i}].id`, 'is duplicated');
        else seen.add(el.id);
        if (!isText(el.type)) fail(`elements[${i}].type`, 'is required');
        else if (typeof ELEMENT_TYPES !== 'undefined' && !ELEMENT_TYPES.includes(el.type)) {
          fail(`elements[${i}].type`, `unknown element type "${el.type}"`);
        }
        inside(`elements[${i}].x`, el.x);
        if (el.y !== undefined && !isNum(el.y)) fail(`elements[${i}].y`, 'must be a number');
        if ((el.type === 'bridge' || el.type === 'dark') && !isNum(el.w)) fail(`elements[${i}].w`, 'needs a width');
        if (el.do !== undefined) {
          if (!Array.isArray(el.do) || el.do.length === 0) fail(`elements[${i}].do`, 'needs at least one action');
          else el.do.forEach((a, j) => {
            if (!a || !isText(a.type)) fail(`elements[${i}].do[${j}]`, 'needs a type');
            else if (typeof EVENT_ACTIONS !== 'undefined' && !EVENT_ACTIONS.includes(a.type)) {
              fail(`elements[${i}].do[${j}]`, `unknown action "${a.type}"`);
            }
          });
        }
      });
    }
  }

  const groups = level.enemyGroups && typeof level.enemyGroups === 'object' ? Object.keys(level.enemyGroups) : [];
  if (level.enemyGroups !== undefined && (typeof level.enemyGroups !== 'object' || level.enemyGroups === null)) {
    fail('enemyGroups', 'must be an object of named spawn lists');
  }
  for (const name of groups) {
    const list = level.enemyGroups[name];
    if (!Array.isArray(list) || list.length === 0) { fail(`enemyGroups.${name}`, 'needs at least one spawn'); continue; }
    list.forEach((sp, i) => {
      if (!sp || !isText(sp.type)) { fail(`enemyGroups.${name}[${i}].type`, 'is required'); return; }
      if (options.enemyTypes && !options.enemyTypes.includes(sp.type) && !isEnemyKind(sp.type)) fail(`enemyGroups.${name}[${i}].type`, `unknown enemy type "${sp.type}"`);
      if (!isNum(sp.x) || !isNum(sp.y)) fail(`enemyGroups.${name}[${i}]`, 'needs numbers x and y');
    });
  }

  const eventIds = [];
  if (level.events !== undefined && !Array.isArray(level.events)) fail('events', 'must be an array');
  if (Array.isArray(level.events)) {
    const doorIds = Array.isArray(level.doors) ? level.doors.map((d) => d && d.id).filter(isText) : [];
    const eventOptions = {
      doors: doorIds, groups, gestures,
      inks: options.inks, levelIds: options.levelIds,
    };
    level.events.forEach((ev, i) => {
      if (ev && isText(ev.id)) {
        if (eventIds.includes(ev.id)) fail(`events[${i}].id`, `duplicate event id "${ev.id}"`);
        eventIds.push(ev.id);
      }
      if (typeof validateStageEvent === 'function') errors.push(...validateStageEvent(ev, eventOptions));
    });
  }

  if (level.next !== undefined && level.next !== null) {
    if (!Number.isInteger(level.next)) fail('next', 'must be a level id or null');
    else if (options.levelIds && !options.levelIds.includes(level.next)) fail('next', `unknown level "${level.next}"`);
  }
  if (level.texts !== undefined && (typeof level.texts !== 'object' || level.texts === null)) fail('texts', 'must be an object of strings');

  return errors;
}

// The registry: every level id once, and `next` must point to a real level.
function validateLevelRegistry(list, options = {}) {
  const errors = [];
  if (!Array.isArray(list) || list.length === 0) return ['registry: no levels loaded'];
  const ids = [];
  list.forEach((level, i) => {
    if (!level || !Number.isInteger(level.id)) { errors.push(`registry[${i}]: level has no numeric id`); return; }
    if (ids.includes(level.id)) errors.push(`registry[${i}]: duplicate level id "${level.id}"`);
    ids.push(level.id);
  });
  list.forEach((level) => {
    if (level && level.next !== undefined && level.next !== null && !ids.includes(level.next)) {
      errors.push(`level ${level.id}: next points to unknown level "${level.next}"`);
    }
  });
  return errors;
}

function levelById(id, list) {
  for (const level of list || []) if (level.id === id) return level;
  return null;
}

// The level after this one, or null.
function levelAfter(id, list) {
  const level = levelById(id, list);
  if (!level || level.next === undefined || level.next === null) return null;
  return levelById(level.next, list);
}
