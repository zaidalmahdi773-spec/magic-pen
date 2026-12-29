'use strict';

// Trial bridge (task 18). When the page opens as index.html?editor=1, the level
// saved in the editor replaces the same level from the data files.
// This file must load after the level files and before data.js.

if (typeof window !== 'undefined' && typeof location !== 'undefined' &&
    /[?&]editor=1(?:&|$)/.test(String(location.search || ''))) {
  try {
    const raw = localStorage.getItem(EDITOR_DRAFT_KEY);
    if (raw) {
      const result = editorImport(raw);
      if (result.ok) {
        editorApplyDraft(LEVELS, result.draft);
        if (typeof window !== 'undefined') window.__editorDraftLoaded = true;
      }
    }
  } catch (error) {
    // A broken draft must not stop the game: the normal level stays.
    if (typeof window !== 'undefined') window.__editorDraftError = String(error && error.message || error);
  }
}
