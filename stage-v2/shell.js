'use strict';

// The game shell (task 17): main menu, continue, zone map, pause, book,
// permanent upgrades, settings and the results screen. The logic is plain
// functions over S and progress.js; the DOM part is optional (headless tests
// call the same functions). All copy comes from ui-texts.js.

const SHELL_SCREENS = Object.freeze(['menu', 'map', 'pause', 'book', 'upgrades', 'settings', 'results']);

const SHELL = {
  screen: null,
  lastResults: null,
  resetArmed: false,
};

function shellIsOpen() {
  return Boolean(SHELL.screen);
}

function shellScreen() {
  return SHELL.screen;
}

function shellModel() {
  const texts = UI_TEXTS;
  const model = { screen: SHELL.screen, title: '', sub: '', rows: [], actions: [] };
  if (!SHELL.screen) return model;
  if (SHELL.screen === 'menu') {
    model.title = texts.menu.title;
    model.sub = texts.menu.sub;
    model.actions = [
      { id: 'new', label: texts.menu.newGame },
      { id: 'continue', label: texts.menu.continue },
      { id: 'map', label: texts.menu.map },
      { id: 'book', label: texts.menu.book },
      { id: 'upgrades', label: texts.menu.upgrades },
      { id: 'settings', label: texts.menu.settings },
    ];
  } else if (SHELL.screen === 'map') {
    model.title = texts.map.title;
    model.sub = texts.map.sub;
    model.rows = shellMapModel();
    model.actions = model.rows.filter((r) => r.state !== 'locked').map((r) => ({ id: 'level:' + r.id, label: `${texts.map.travel} ${r.id}` }));
    model.actions.push({ id: 'back', label: texts.shell.back });
  } else if (SHELL.screen === 'pause') {
    model.title = texts.pause.title;
    model.sub = texts.pause.sub;
    model.actions = [
      { id: 'resume', label: texts.pause.resume },
      { id: 'menu', label: texts.pause.menu },
      { id: 'book', label: texts.menu.book },
      { id: 'settings', label: texts.settings.title },
    ];
  } else if (SHELL.screen === 'book') {
    model.title = texts.book.title;
    model.sub = texts.book.sub;
    model.rows = typeof sketchbookRows === 'function'
      ? sketchbookRows().map((row) => ({ label: row.label, value: row.stateLabel, detail: `${row.inkName} — ${row.motion}` }))
      : [];
    model.actions = [{ id: 'back', label: texts.shell.back }];
  } else if (SHELL.screen === 'upgrades') {
    model.title = texts.upgrades.title;
    model.sub = `${texts.upgrades.sub} ${texts.upgrades.bank}: ${typeof progressBank === 'function' ? progressBank() : 0}`;
    model.rows = typeof progressUpgradeList === 'function'
      ? progressUpgradeList().map((u) => ({
        label: u.label, value: `${texts.upgrades.level} ${u.level}/${u.max}`,
        detail: `${u.effect} — ${u.cost}`,
      }))
      : [];
    model.actions = typeof progressUpgradeList === 'function'
      ? progressUpgradeList().map((u) => ({ id: 'buy:' + u.id, label: `${texts.upgrades.buy} ${u.label} (${u.cost})` }))
      : [];
    model.actions.push({ id: 'back', label: texts.shell.back });
  } else if (SHELL.screen === 'settings') {
    const settings = typeof progressSettings === 'function' ? progressSettings() : { muted: false, inkSide: 'left' };
    model.title = texts.settings.title;
    model.sub = texts.settings.sub;
    model.rows = [
      { label: texts.settings.sound, value: settings.muted ? texts.settings.muted : '🔊' },
      { label: texts.settings.side, value: settings.inkSide === 'right' ? texts.settings.sideRight : texts.settings.sideLeft },
      { label: texts.settings.version, value: String(typeof progressSaveVersion === 'function' ? progressSaveVersion() : 1) },
    ];
    if (typeof progressWasMigrated === 'function' && progressWasMigrated()) {
      model.rows.push({ label: texts.settings.migrated, value: '' });
    }
    model.actions = [
      { id: 'mute', label: texts.settings.sound },
      { id: 'side', label: texts.settings.side },
      { id: 'reset', label: SHELL.resetArmed ? texts.settings.resetConfirm : texts.settings.reset },
      { id: 'back', label: texts.shell.back },
    ];
  } else if (SHELL.screen === 'results') {
    const result = shellResultsModel();
    model.title = texts.results.title;
    model.sub = result ? `${texts.results.sub} ${LEVELS.find((lv) => lv.id === result.level) ? LEVELS.find((lv) => lv.id === result.level).title : result.level}` : texts.results.none;
    model.rows = result ? [
      { label: texts.results.stars, value: `${result.stars} / 3` },
      { label: texts.results.rank, value: result.rank },
      { label: texts.results.time, value: formatTime(result.time) },
      { label: texts.results.damage, value: String(Math.round(result.damage)) },
      { label: texts.results.combo, value: `${result.combo}x` },
    ] : [];
    model.actions = [
      { id: 'continue', label: texts.results.next },
      { id: 'retry', label: texts.results.retry },
      { id: 'map', label: texts.results.map },
      { id: 'close', label: texts.shell.close },
    ];
  }
  return model;
}

function shellMapModel() {
  const completed = typeof progressCompleted === 'function' ? progressCompleted() : [];
  return LEVELS.map((lv, i) => {
    const done = completed.includes(lv.id);
    const prevDone = i === 0 || completed.includes(LEVELS[i - 1].id);
    const current = lv.id === LEVEL_ID;
    return {
      id: lv.id, title: lv.title, done, current,
      state: done ? 'done' : current ? 'current' : prevDone ? 'open' : 'locked',
      label: lv.title,
    };
  });
}

function shellResultsModel() {
  if (SHELL.lastResults) return SHELL.lastResults;
  if (typeof progressSnapshot === 'function') {
    const data = progressSnapshot();
    if (data.results) return data.results;
  }
  return null;
}

function openShell(screen) {
  if (screen && !SHELL_SCREENS.includes(screen)) return false;
  SHELL.screen = screen || 'menu';
  SHELL.resetArmed = false;
  if (S.status === 'playing') S.status = 'paused';
  if (typeof hideOverlay === 'function') hideOverlay();
  if (typeof devMenuEl !== 'undefined' && devMenuEl) devMenuEl.hidden = true;
  renderShell();
  return true;
}

function closeShell() {
  SHELL.screen = null;
  SHELL.resetArmed = false;
  if (S.status === 'paused' && !S.overlayOpen) S.status = 'playing';
  renderShell();
}

function shellNewGame() {
  SHELL.screen = null;
  if (S.status === 'paused') S.status = 'playing';
  if (typeof resetLevel === 'function') resetLevel();
  S.toast = { text: UI_TEXTS.toast.newGame, t: 0 };
  renderShell();
}

function shellContinue() {
  const level = typeof progressLastLevel === 'function' ? progressLastLevel() : 1;
  SHELL.screen = null;
  S.toast = { text: UI_TEXTS.toast.continued, t: 0 };
  if (typeof goToLevel === 'function' && level !== LEVEL_ID) {
    goToLevel(level);
    return level;
  }
  if (S.status === 'paused') S.status = 'playing';
  renderShell();
  return level;
}

function shellOpenMapLevel(id) {
  const row = shellMapModel().find((r) => r.id === id);
  if (!row || row.state === 'locked') {
    S.toast = { text: UI_TEXTS.toast.locked, t: 0 };
    return false;
  }
  SHELL.screen = null;
  if (typeof goToLevel === 'function') goToLevel(id);
  return true;
}

function shellToggleSetting(id) {
  if (id === 'muted') {
    if (typeof AudioFx !== 'undefined') AudioFx.toggleMute();
    const muted = typeof progressSettings === 'function' ? progressSettings().muted : false;
    const next = typeof AudioFx !== 'undefined' && AudioFx.isMuted ? AudioFx.isMuted() : !muted;
    if (typeof progressSetSetting === 'function') progressSetSetting('muted', next);
    S.toast = { text: next ? UI_TEXTS.settings.muted : UI_TEXTS.settings.sound, t: 0 };
  } else if (id === 'side') {
    S.inkBarSide = S.inkBarSide === 'right' ? 'left' : 'right';
    if (typeof progressSetSetting === 'function') progressSetSetting('inkSide', S.inkBarSide);
    if (typeof updateInkUi === 'function') updateInkUi();
  }
  renderShell();
  return true;
}

function shellApplySettings() {
  if (typeof progressSettings !== 'function') return;
  const settings = progressSettings();
  S.inkBarSide = settings.inkSide;
  if (settings.muted && typeof AudioFx !== 'undefined' && AudioFx.setMuted) AudioFx.setMuted(true);
}

function shellResetSave() {
  if (!SHELL.resetArmed) {
    SHELL.resetArmed = true;
    renderShell();
    return false;
  }
  SHELL.resetArmed = false;
  SHELL.lastResults = null;
  if (typeof progressReset === 'function') progressReset();
  S.bank = 0;
  S.toast = { text: UI_TEXTS.settings.resetDone, t: 0 };
  renderShell();
  return true;
}

function shellBuyUpgrade(id) {
  if (typeof progressBuyUpgrade !== 'function') return { ok: false, reason: 'unknown' };
  const result = progressBuyUpgrade(id);
  S.bank = typeof progressBank === 'function' ? progressBank() : S.bank;
  if (result.ok) S.toast = { text: UI_TEXTS.upgrades.buy, t: 0 };
  else S.toast = { text: result.reason === 'bank' ? UI_TEXTS.upgrades.noBank : UI_TEXTS.upgrades.max, t: 0 };
  renderShell();
  return result;
}

// Called on a won level: records the run for the map and the results screen.
function shellRecordWin(stats) {
  const data = stats && typeof stats === 'object' ? stats : {};
  const result = {
    level: LEVEL_ID,
    stars: data.stars !== undefined ? data.stars : (typeof computeStars === 'function' ? computeStars() : 0),
    rank: data.rank || (typeof computeRank === 'function' ? computeRank() : ''),
    time: data.time !== undefined ? data.time : (S.elapsed || 0),
    damage: data.damage !== undefined ? data.damage : (S.hero ? S.hero.damageTaken : 0),
    combo: data.combo !== undefined ? data.combo : (S.maxCombo || 0),
  };
  SHELL.lastResults = result;
  if (typeof progressCompleteLevel === 'function') progressCompleteLevel(result.level, result);
  return result;
}

function shellRunAction(id) {
  if (!id || typeof id !== 'string') return false;
  if (id === 'close') { closeShell(); return true; }
  if (id === 'back') { openShell('menu'); return true; }
  if (id === 'menu') { openShell('menu'); return true; }
  if (id === 'new') { shellNewGame(); return true; }
  if (id === 'continue') { shellContinue(); return true; }
  if (id === 'retry') { SHELL.screen = null; if (typeof resetLevel === 'function') resetLevel(); return true; }
  if (id === 'map') { openShell('map'); return true; }
  if (id === 'book') { closeShell(); if (typeof openSketchbook === 'function') openSketchbook(); return true; }
  if (id === 'upgrades') { openShell('upgrades'); return true; }
  if (id === 'settings') { openShell('settings'); return true; }
  if (id === 'resume') { closeShell(); if (typeof resumeGame === 'function' && S.status === 'paused') resumeGame(); return true; }
  if (id === 'mute' || id === 'side') { shellToggleSetting(id); return true; }
  if (id === 'reset') { shellResetSave(); return true; }
  if (id.startsWith('level:')) return shellOpenMapLevel(Number(id.slice(6)));
  if (id.startsWith('buy:')) { shellBuyUpgrade(id.slice(4)); return true; }
  return false;
}

// ---------- optional DOM wiring ----------
const shellEl = typeof document !== 'undefined' ? document.getElementById('shell') : null;
const shellTitleEl = typeof document !== 'undefined' ? document.getElementById('shell-title') : null;
const shellSubEl = typeof document !== 'undefined' ? document.getElementById('shell-sub') : null;
const shellListEl = typeof document !== 'undefined' ? document.getElementById('shell-list') : null;
const shellActionsEl = typeof document !== 'undefined' ? document.getElementById('shell-actions') : null;
const shellCloseEl = typeof document !== 'undefined' ? document.getElementById('shell-close') : null;

function shellActionButton(id, label) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'shell-btn';
  button.setAttribute('data-action', id);
  button.textContent = label;
  return button;
}

function renderShell() {
  if (!shellEl) return shellModel();
  const open = shellIsOpen();
  shellEl.hidden = !open;
  if (!open) {
    if (shellListEl) shellListEl.textContent = '';
    if (shellActionsEl) shellActionsEl.textContent = '';
    return null;
  }
  const model = shellModel();
  if (shellTitleEl) shellTitleEl.textContent = model.title;
  if (shellSubEl) shellSubEl.textContent = model.sub;
  if (shellListEl && typeof shellListEl.appendChild === 'function') {
    shellListEl.textContent = '';
    for (const row of model.rows) {
      const item = document.createElement('li');
      item.textContent = row.detail ? `${row.label}: ${row.value} — ${row.detail}` : `${row.label}: ${row.value}`;
      shellListEl.appendChild(item);
    }
  }
  if (shellActionsEl && typeof shellActionsEl.appendChild === 'function') {
    shellActionsEl.textContent = '';
    for (const action of model.actions) shellActionsEl.appendChild(shellActionButton(action.id, action.label));
  }
  return model;
}

if (shellEl) {
  shellEl.addEventListener('click', (event) => {
    const target = event.target && event.target.closest ? event.target.closest('[data-action]') : null;
    if (!target) return;
    shellRunAction(target.getAttribute('data-action'));
  });
}
if (shellCloseEl) shellCloseEl.addEventListener('click', closeShell);

// The menu button in the command bar, and ?menu=1 for a menu-first start.
const btnShell = typeof document !== 'undefined' ? document.getElementById('btn-shell') : null;
if (btnShell) {
  btnShell.addEventListener('click', () => {
    if (typeof AudioFx !== 'undefined') AudioFx.unlock();
    if (shellIsOpen()) closeShell(); else openShell('menu');
  });
}

shellApplySettings();
if (typeof location !== 'undefined' && /[?&]menu=1(?:&|$)/.test(String(location.search || ''))) {
  openShell('menu');
}
