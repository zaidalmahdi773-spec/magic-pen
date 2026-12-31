'use strict';

// Tests for task 18: the author editor core, the draft and the trial bridge.
const fs = require('fs');
const path = require('path');
const { loadStage } = require('./helpers/stage-harness.js');
const { makeAsserter } = require('./helpers/assert.js');

const asserter = makeAsserter('editor');
const check = (condition, message) => asserter.ok(condition, message);

const G = loadStage({ dir: 'stage-v2', search: '?seed=1' });
const store = {};
G.context.localStorage = {
  getItem(key) { return key in store ? store[key] : null; },
  setItem(key, value) { store[key] = String(value); },
  removeItem(key) { delete store[key]; },
};

// ---------- 1. the page ----------
{
  const editor = fs.readFileSync(path.join(__dirname, '..', 'stage-v2', 'editor.html'), 'utf8');
  check(editor.includes('id="canvas"'), 'the editor has a scene canvas');
  check(editor.includes('editor-core.js') && editor.includes('validate.js'), 'the editor uses the shared core and the validator');
  check(editor.includes('id="btn-trial"') && editor.includes('editorTrialUrl'), 'the editor has a trial button');
  check(editor.includes('id="importFile"') && editor.includes('editorImport') && editor.includes('editorExport'), 'the editor imports and exports');
  check(editor.includes('Delete'), 'the editor supports deleting the selected item');
  const html = fs.readFileSync(path.join(__dirname, '..', 'stage-v2', 'index.html'), 'utf8');
  check(html.includes('editor-bridge.js') && html.includes('debug-log.js'), 'the game page loads the trial bridge and the playtest log');
  check(html.includes('id="debuglog"') && html.includes('id="debug-list"'), 'the game page has the playtest panel');
}

// ---------- 2. place, move, delete across all sections ----------
{
  check(G.run('Object.keys(EDITOR_SECTIONS).length') >= 10, 'the editor covers every level section');
  G.run('DRAFT = editorClone(LEVELS[1]);');
  const added = G.run('(() => { const item = editorAdd(DRAFT, "elements", "bridge", 700, 400); return item && item.type; })()');
  check(added === 'bridge', 'a new element can be placed');
  check(G.run('DRAFT.elements.length') === G.run('LEVELS[1].elements.length') + 1, 'the placed element is in the draft');
  check(G.run('(() => editorAdd(DRAFT, "enemySpawns", "walker", 300, 462))().patrol[1]') === 390, 'a new enemy gets a patrol range');
  check(G.run('(() => { const d = editorAdd(DRAFT, "spikes", "spike", 500, 462); return d.x2 - d.x1; })()') === 80, 'a new spike span has a width');
  check(G.run('editorAdd(DRAFT, "pages", "fire", 600, 430).gesture') === 'fire', 'a new page carries its drawing');
  check(G.run('editorAdd(DRAFT, "doors", "door", 900, 296).id') === 'door-1' || /^door-\d+$/.test(G.run('editorAdd(DRAFT, "doors", "door", 900, 296).id')), 'a new door has an id');
  check(G.run('(() => editorAdd(DRAFT, "plates", "plate", 800, 462))().door !== null'), 'a new plate points at a door');

  const index = G.run('DRAFT.elements.length - 1');
  check(G.run(`editorMove(DRAFT, "elements", ${index}, 900, 380)`) === true, 'a placed item can move');
  check(G.run(`editorItemX(DRAFT.elements[${index}])`) === 900, 'the move sets the new x');
  const spikeIndex = G.run('DRAFT.spikes.length - 1');
  G.run(`editorMove(DRAFT, "spikes", ${spikeIndex}, 640, 462)`);
  check(G.run(`DRAFT.spikes[${spikeIndex}].x1`) === 640, 'a spike span moves');
  check(G.run(`DRAFT.spikes[${spikeIndex}].x2 - DRAFT.spikes[${spikeIndex}].x1`) === 80, 'moving a spike span keeps its width');
  const found = G.run('(() => { const hit = editorFindAt(DRAFT, 900, 380); return hit && hit.section; })()');
  check(found === 'elements', 'an item can be picked under the pointer');
  check(G.run(`editorRemove(DRAFT, "elements", ${index})`) === true, 'a selected item can be deleted');
  check(G.run('editorCounts(DRAFT).elements') === G.run('LEVELS[1].elements.length'), 'the deleted item is gone');
}

// ---------- 3. export, import, draft and trial ----------
{
  const round = G.run('(() => { const text = editorExport(LEVEL); const back = editorImport(text); return back.ok && back.draft.id === LEVEL.id && back.draft.goalX === LEVEL.goalX; })()');
  check(round === true, 'export and import return the same level');
  check(G.run('editorImport("{ not json")').ok === false, 'a broken file is refused with a message');
  check(G.run('editorImport(JSON.stringify({ id: 9 }))').errors.length > 0, 'a level without a goal is refused');
  check(G.run('editorExportJs(LEVEL).includes("LEVELS.push(")') === true, 'the editor can export a level file');
  check(G.run('editorSaveDraft(DRAFT)') === true, 'the draft is saved for the trial');
  check(G.run('(() => { const d = editorLoadDraft(); return d && d.id === DRAFT.id; })()') === true, 'the saved draft loads again');
  check(G.run('editorTrialUrl("index.html", 2)') === 'index.html?editor=1&level=2', 'the trial link carries the editor flag and the level');
  check(G.run('editorClearDraft()') === true && G.run('editorLoadDraft()') === null, 'the draft can be cleared');
  const applied = G.run('(() => { const levels = [{ id: 1, title: "a", goalX: 10 }]; editorApplyDraft(levels, { id: 1, goalX: 99 }); return levels[0].goalX; })()');
  check(applied === 99, 'the trial bridge replaces the matching level');
  check(G.run('(() => { const levels = [{ id: 1, goalX: 10 }]; editorApplyDraft(levels, { id: 5, goalX: 7 }); return levels[0].goalX; })()') === 7, 'an unknown level id falls back to the first level');
}

asserter.summary();
