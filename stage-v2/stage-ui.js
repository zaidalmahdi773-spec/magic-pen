'use strict';

// Input, pause menu, overlays, saved bank, ink buttons and the sketchbook.
// Split from stage.js (task 10). Plain script: globals are shared.

// ---------- input ----------
const keys = new Set();
window.addEventListener('keydown', (event) => {
  if (event.code === 'Space' || event.code.startsWith('Arrow')) event.preventDefault();
  if (event.repeat) return;
  keys.add(event.code);
  handleMetaKey(event.code);
});

window.addEventListener('keyup', (event) => keys.delete(event.code));
window.addEventListener('blur', () => keys.clear());

function handleMetaKey(code) {
  if (typeof AudioFx !== 'undefined') AudioFx.unlock();
  // Level events can listen to any key (task 11).
  if (Array.isArray(S.eventKeys)) S.eventKeys.push(code);
  if (code === 'Escape' && typeof shellIsOpen === 'function' && shellIsOpen()) {
    closeShell();
    return;
  }
  if (code === 'KeyR') {
    hideOverlay();
    resetLevel();
    return;
  }
  if ((code === 'KeyZ' || code === 'Backspace') && S.pending && typeof undoPendingStroke === 'function') {
    undoPendingStroke();
    return;
  }
  if (code === 'Escape' && S.pending) {
    cancelPending();
    return;
  }
  if (code === 'Escape' && S.pendingBow) {
    S.pendingBow = null;
    S.toast = { text: 'أُلغي القوس المعلق', t: 0 };
    return;
  }
  if (code === 'Escape' && devMenuEl && devMenuEl.hidden === false) {
    closeDevMenu();
    return;
  }
  if (code === 'Escape' && sketchbookEl && sketchbookEl.hidden === false) {
    closeSketchbook();
    return;
  }
  if (code === 'KeyP' || code === 'Escape') {
    if (S.status === 'playing') pauseGame();
    else if (S.status === 'paused') resumeGame();
    return;
  }
  if (code === 'KeyM') {
    toggleAudioMute();
    return;
  }
  const inkKey = /^Digit([1-5])$/.exec(code);
  if (inkKey) {
    const id = INK_ORDER[Number(inkKey[1]) - 1];
    if (inkIsUnlocked(id)) { selectInk(id); updateInkUi(); }
    else S.toast = { text: `${INKS[id].name} غير مفتوح الآن`, t: 0 };
    return;
  }
  if (code === 'ArrowRight' || code === 'KeyD') { setCommand('forward'); return; }
  if (code === 'ArrowLeft' || code === 'KeyA') { setCommand('back'); return; }
  if (code === 'ArrowDown' || code === 'KeyS') { setCommand('stop'); return; }
  if ((code === 'Enter' || code === 'Space') && S.overlayOpen === 'pause') resumeGame();
}

function pauseGame() {
  if (S.status !== 'playing') return;
  S.status = 'paused';
  showOverlay('pause');
}

function resumeGame() {
  if (S.status !== 'paused') return;
  hideOverlay();
  if (devMenuEl) devMenuEl.hidden = true;
  S.status = 'playing';
}

// The level after this one through its `next` field, or null on the last level.
function nextLevelInfo() {
  if (typeof levelAfter === 'function') return levelAfter(LEVEL_ID, LEVELS);
  const index = LEVELS.findIndex((lv) => lv.id === LEVEL_ID);
  return index >= 0 && index + 1 < LEVELS.length ? LEVELS[index + 1] : null;
}

// A broken level file stops the stage and shows its errors (task 11).
function showLevelError(errors) {
  S.status = 'invalid';
  S.overlayOpen = 'level-file';
  if (!overlayEl) return;
  overlayEl.hidden = false;
  overlayTitle.className = '';
  overlayTitle.textContent = `ملف المرحلة ${LEVEL_ID} غير صالح`;
  overlaySub.textContent = errors.slice(0, 6).join(' • ');
  overlayBtn.textContent = 'أعد التحميل';
  overlayBtn.hidden = true;
  if (overlayBtn.style) overlayBtn.style.display = 'none';
}

function goToLevel(id) {
  const campaign = typeof CAMPAIGN !== 'undefined' && CAMPAIGN && CAMPAIGN.id ? CAMPAIGN.id : null;
  const url = `?level=${id}${campaign ? `&campaign=${encodeURIComponent(campaign)}` : ''}`;
  if (typeof location === 'undefined' || !location) return;
  try {
    if (typeof location.assign === 'function') location.assign(url);
    else location.href = url;
  } catch (e) { /* headless */ }
}

function computeRank() {
  let score = 0;
  if (S.hero.damageTaken <= 45) score += 3;
  else if (S.hero.damageTaken <= 95) score += 2;
  else if (S.hero.damageTaken <= 160) score += 1;
  if (S.elapsed <= 95) score += 3;
  else if (S.elapsed <= 145) score += 2;
  else if (S.elapsed <= 210) score += 1;
  if (S.maxCombo >= 10) score += 2;
  else if (S.maxCombo >= 5) score += 1;
  if (S.powerHits >= 5) score += 2;
  else if (S.powerHits >= 2) score += 1;
  if (score >= 9) return 'S';
  if (score >= 7) return 'A';
  if (score >= 4) return 'B';
  return 'C';
}

function computeStars() {
  if (S.status !== 'won') return 0;
  let stars = 1;
  if (S.deaths === 0) stars += 1;
  if ((S.inkSpent || 0) < 600) stars += 1;
  return stars;
}

function showOverlay(kind) {
  S.overlayOpen = kind;
  if (!overlayEl) return; // headless / vm: no DOM writes
  overlayEl.hidden = false;
  overlayTitle.className = kind === 'won' ? 'win' : '';
  if (kind === 'pause') {
    overlayTitle.textContent = 'توقف مؤقت';
    overlaySub.textContent = 'اضغط P أو Esc للمتابعة • M لكتم الصوت.';
    overlayBtn.textContent = 'متابعة';
  } else if (kind === 'dead') {
    overlayTitle.textContent = 'لقد هُزمت!';
    const tip = LEVEL_TEXTS.dead ? ` ${LEVEL_TEXTS.dead}` : '';
    overlaySub.textContent = `وصلت إلى ${Math.round(clamp(S.hero.x / WORLD.width, 0, 1) * 100)}% من المرحلة. أعد المحاولة من آخر نقطة حفظ.${tip}`;
    overlayBtn.textContent = 'المحاولة من جديد';
  } else if (kind === 'won') {
    const rank = computeRank();
    const stars = computeStars();
    overlayTitle.textContent = `أكملت المرحلة! — ${stars} من 3 نجوم`;
    const note = LEVEL_TEXTS.win ? ` ${LEVEL_TEXTS.win}` : '';
    overlaySub.textContent = `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)} • التقييم ${rank} • الزمن ${formatTime(S.elapsed)} • الضرر ${Math.round(S.hero.damageTaken)} • أعلى كومبو ${S.maxCombo}x • حبر مستهلك ${S.inkSpent || 0}.${note}`;
    overlayBtn.textContent = nextLevelInfo() ? 'المرحلة التالية' : 'إعادة المرحلة';
  }
  if (typeof overlayBtn.focus === 'function') overlayBtn.focus();
}

function hideOverlay() {
  S.overlayOpen = null;
  if (overlayEl) overlayEl.hidden = true;
}

overlayBtn.addEventListener('click', () => {
  if (typeof AudioFx !== 'undefined') AudioFx.unlock();
  const kind = S.overlayOpen;
  if (kind === 'pause') resumeGame();
  else if (kind === 'dead') {
    hideOverlay();
    respawnHero();
  } else if (kind === 'won') {
    const next = nextLevelInfo();
    hideOverlay();
    if (next) goToLevel(next.id);
    else resetLevel();
  }
});

// ---------- player command & audio button ----------
const btnForward = document.getElementById('btn-forward');
const btnBack = document.getElementById('btn-back');
const btnStop = document.getElementById('btn-stop');
const btnMute = document.getElementById('btn-mute');

function setCommand(command) {
  if (command === 'advance') command = 'forward';
  if (command !== 'forward' && command !== 'back' && command !== 'stop') return;
  if (S.command === command) return;
  S.command = command;
  const labels = {
    forward: 'الأمر: تقدّم إلى الأمام',
    back: 'الأمر: تراجع إلى الخلف',
    stop: 'الأمر: توقّف — ارسم لمساعدته',
  };
  S.toast = { text: labels[command], t: 0 };
  updateCommandUi();
}

function updateCommandUi() {
  if (btnForward) btnForward.setAttribute('aria-pressed', String(S.command === 'forward'));
  if (btnBack) btnBack.setAttribute('aria-pressed', String(S.command === 'back'));
  if (btnStop) btnStop.setAttribute('aria-pressed', String(S.command === 'stop'));
}

function toggleAudioMute() {
  if (typeof AudioFx === 'undefined') return;
  const muted = AudioFx.toggleMute();
  if (btnMute) {
    btnMute.setAttribute('aria-pressed', String(muted));
    btnMute.textContent = muted ? '🔇 الصوت مغلق' : '🔊 الصوت';
  }
}

if (btnForward) btnForward.addEventListener('click', () => { if (typeof AudioFx !== 'undefined') AudioFx.unlock(); setCommand('forward'); });
if (btnBack) btnBack.addEventListener('click', () => { if (typeof AudioFx !== 'undefined') AudioFx.unlock(); setCommand('back'); });
if (btnStop) btnStop.addEventListener('click', () => { if (typeof AudioFx !== 'undefined') AudioFx.unlock(); setCommand('stop'); });
if (btnMute) btnMute.addEventListener('click', toggleAudioMute);

// ---------- saved black ink (task 08) ----------
// localStorage may be missing or blocked (file://, headless vm, private mode).
// Every read and write stays inside try/catch, and the bank never feeds the sim.
function readBank() {
  // The bank now lives in progress.js. Keep the memory copy in S for old code.
  if (typeof progressBank === 'function') {
    S.bank = progressBank();
    return S.bank;
  }
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(SELF.bankKey) : null;
    const value = raw === null || raw === '' ? 0 : Number(raw);
    S.bank = Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0;
  } catch (e) {
    S.bank = Number.isFinite(S.bank) && S.bank >= 0 ? Math.floor(S.bank) : 0;
  }
  return S.bank;
}

function saveBank() {
  if (typeof progressSetBank === 'function') {
    S.bank = progressSetBank(S.bank);
    return;
  }
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(SELF.bankKey, String(S.bank));
  } catch (e) { /* storage may be blocked */ }
}

// ---------- ink buttons, keys 1-4 and the empty dev menu ----------
const inkBarEl = document.getElementById('inkbar');
const btnInkSide = document.getElementById('btn-ink-side');
const btnPause = document.getElementById('btn-pause');
const devMenuEl = document.getElementById('devmenu');
const devCloseEl = document.getElementById('dev-close');
const devListEl = document.getElementById('dev-list');
const INK_BUTTONS = {};
for (const id of INK_ORDER) {
  INK_BUTTONS[id] = {
    button: document.getElementById('ink-' + id),
    count: document.getElementById('ink-count-' + id),
  };
}

// Every ink colour on the page comes from INKS (task 20): the buttons and the
// colour-key dots carry data-ink and receive their variables from the table.
function applyInkPalette() {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (root && root.style && typeof root.style.setProperty === 'function') {
    for (const id of INK_ORDER) {
      const ink = INKS[id];
      root.style.setProperty(`--ink-${id}`, ink.color);
      root.style.setProperty(`--ink-${id}-glow`, ink.glow);
      root.style.setProperty(`--ink-${id}-border`, ink.border);
    }
  }
  const paint = (el, id) => {
    const ink = INKS[id];
    if (!ink || !el || !el.style || typeof el.style.setProperty !== 'function') return;
    el.style.setProperty('--ink', ink.color);
    el.style.setProperty('--ink-glow', ink.glow);
    el.style.setProperty('--ink-border', ink.border);
  };
  for (const id of INK_ORDER) {
    const slot = INK_BUTTONS[id];
    if (slot && slot.button) paint(slot.button, id);
  }
  if (typeof document.querySelectorAll === 'function') {
    const nodes = document.querySelectorAll('[data-ink]');
    for (let i = 0; i < nodes.length; i++) {
      const el = nodes[i];
      const id = el && typeof el.getAttribute === 'function' ? el.getAttribute('data-ink') : null;
      paint(el, id);
    }
  }
}

function updateInkUi() {
  applyInkPalette();
  if (inkBarEl) inkBarEl.setAttribute('data-side', S.inkBarSide);
  for (const id of INK_ORDER) {
    const slot = INK_BUTTONS[id];
    if (!slot) continue;
    const value = Math.floor(inkAmount(id));
    if (slot.count && slot.count.textContent !== String(value)) slot.count.textContent = String(value);
    if (slot.button) {
      slot.button.setAttribute('aria-pressed', String(S.inkSelected === id));
      slot.button.setAttribute('aria-disabled', String(!inkIsUnlocked(id)));
      // An ink button appears at its first drawing, or when it holds a learned one.
      const visible = typeof progressInkVisible !== 'function' ||
        progressInkVisible(id) || S.inkSelected === id;
      slot.button.hidden = !visible;
    }
  }
}

for (const id of INK_ORDER) {
  const slot = INK_BUTTONS[id];
  if (!slot || !slot.button) continue;
  slot.button.addEventListener('click', () => {
    if (!inkIsUnlocked(id)) { S.toast = { text: `${INKS[id].name} غير مفتوح الآن`, t: 0 }; return; }
    selectInk(id);
    updateInkUi();
  });
}

applyInkPalette();

if (btnInkSide) {
  btnInkSide.addEventListener('click', () => {
    S.inkBarSide = S.inkBarSide === 'right' ? 'left' : 'right';
    updateInkUi();
  });
}

// The pause button stops the game and opens the dev menu with the saved ink.
function renderDevMenu() {
  if (!devListEl) return;
  const text = `الحبر المدّخر: ${S.bank}`;
  if (typeof devListEl.appendChild !== 'function' || typeof document.createElement !== 'function') {
    devListEl.textContent = text;
    return;
  }
  devListEl.textContent = '';
  const item = document.createElement('li');
  item.textContent = text;
  devListEl.appendChild(item);
}

function openDevMenu() {
  S.status = 'paused';
  S.overlayOpen = null;
  if (overlayEl) overlayEl.hidden = true;
  renderDevMenu();
  if (devMenuEl) devMenuEl.hidden = false;
}

function closeDevMenu() {
  if (devMenuEl) devMenuEl.hidden = true;
  if (S.status === 'paused') { S.status = 'playing'; S.overlayOpen = null; }
}

if (btnPause) btnPause.addEventListener('click', openDevMenu);
if (devCloseEl) devCloseEl.addEventListener('click', closeDevMenu);

// ---------- progress, sketchbook and pages (task 09) ----------
function drawingLabel(id) {
  return typeof DRAWINGS !== 'undefined' && DRAWINGS[id] ? DRAWINGS[id].label : id;
}

// Achievements pay into the progress bank; S keeps a copy for the HUD.
function announceAchievements(list) {
  if (!Array.isArray(list) || list.length === 0) return;
  const last = list[list.length - 1];
  S.toast = { text: `إنجاز: ${last.label}`, t: 0 };
  S.bank = typeof progressBank === 'function' ? progressBank() : S.bank;
}

// A drawing that is not learned yet stays a grey ghost: no cost and no cast.
function gateUnlearned(info) {
  if (!info || info.noTarget || info.noNeed) return info;
  if (typeof progressMarkInk === 'function' && info.ink) progressMarkInk(info.ink);
  if (typeof progressMarkSeen === 'function') progressMarkSeen(info.kind);
  if (typeof progressIsLearned !== 'function' || progressIsLearned(info.kind)) return info;
  return { ...info, cost: 0, label: 'لم تتعلمها بعد', unlearned: true };
}

const devBookEl = document.getElementById('dev-book');
const sketchbookEl = document.getElementById('sketchbook');
const sketchCloseEl = document.getElementById('sketch-close');
const sketchListEl = document.getElementById('sketch-list');

function sketchbookRows() {
  if (typeof DRAWINGS === 'undefined' || typeof DRAWING_ORDER === 'undefined') return [];
  return DRAWING_ORDER.map((id) => {
    const def = DRAWINGS[id];
    const state = typeof progressDrawingState === 'function' ? progressDrawingState(id) : 'learned';
    const stateLabel = state === 'learned' ? 'متعلمة' : state === 'seen' ? 'رأيتها ولم تتعلمها' : 'مجهولة';
    const inkName = INKS[def.ink] ? INKS[def.ink].label : def.ink;
    return {
      id, label: def.label, state, stateLabel, ink: def.ink, inkName,
      effect: def.effect, motion: def.motion,
    };
  });
}

function renderSketchbook() {
  const rows = sketchbookRows();
  const text = rows.map((row) =>
    `${row.label} — ${row.stateLabel} — حبر ${row.inkName} — ${row.motion} — ${row.effect}`).join('\n');
  if (!sketchListEl) return rows;
  sketchListEl.setAttribute('data-states', JSON.stringify(rows));
  if (typeof sketchListEl.appendChild !== 'function' || typeof document.createElement !== 'function') {
    sketchListEl.textContent = text;
    return rows;
  }
  sketchListEl.textContent = '';
  for (const row of rows) {
    const item = document.createElement('li');
    item.setAttribute('data-state', row.state);
    item.setAttribute('data-drawing', row.id);
    item.textContent = `${row.label} — ${row.stateLabel} — حبر ${row.inkName} — حركة: ${row.motion} — أثر: ${row.effect}`;
    sketchListEl.appendChild(item);
  }
  return rows;
}

function openSketchbook() {
  S.status = 'paused';
  S.overlayOpen = null;
  if (overlayEl) overlayEl.hidden = true;
  if (devMenuEl) devMenuEl.hidden = true;
  renderSketchbook();
  if (sketchbookEl) sketchbookEl.hidden = false;
}

function closeSketchbook() {
  if (sketchbookEl) sketchbookEl.hidden = true;
}

if (devBookEl) devBookEl.addEventListener('click', openSketchbook);
if (sketchCloseEl) sketchCloseEl.addEventListener('click', closeSketchbook);

// ---------- page tracing: a page stops the game and asks for 3 traces ----------
function startTrace(page) {
  S.trace = { id: page.id, gesture: page.gesture, reps: 0, need: 3, misses: 0 };
  S.status = 'tracing';
  S.stroke = null;
  S.strokePreview = null;
  S.pending = null;
  S.pointerStart = null;
  hideOverlay();
  S.toast = { text: `صفحة ${drawingLabel(page.gesture)} — تتبع الشكل ٣ مرات`, t: 0 };
  spawnRing(page.x, page.y, '#fbbf24', 16, 90);
  spawnBurst(page.x, page.y, '#fbbf24', 16, 220);
  sfx('pickup');
}

function traceStroke(points) {
  const trace = S.trace;
  if (!trace || !points || points.length < 3) return false;
  const drawing = typeof DRAWINGS !== 'undefined' ? DRAWINGS[trace.gesture] : null;
  const targetInk = drawing && drawing.ink ? drawing.ink : null;
  const info = classifyStroke(points, buildStrokeContext(points), targetInk);
  if (!info || info.kind !== trace.gesture || info.noTarget) {
    trace.misses += 1;
    S.toast = { text: 'ليس هذا الشكل — أعد المحاولة', t: 0 };
    sfx('lowInk');
    return false;
  }
  trace.reps += 1;
  spawnRing(S.hero.x, S.hero.y - 46, '#fbbf24', 12, 70);
  if (trace.reps < trace.need) {
    S.toast = { text: `أحسنت — ${trace.reps} من ${trace.need}`, t: 0 };
    sfx('gold');
    return true;
  }
  // The drawing is learned by its gesture: a page may carry any id.
  if (typeof progressLearnPage === 'function') progressLearnPage(trace.gesture);
  const learnedCount = typeof progressSnapshot === 'function' ? progressSnapshot().learned.length : 0;
  const unlocked = typeof progressEvent === 'function' ? progressEvent('page', { id: trace.id, learned: learnedCount }) : [];
  S.trace = null;
  S.status = 'playing';
  S.toast = { text: `تعلمت: ${drawingLabel(trace.gesture)}`, t: 0 };
  spawnBurst(S.hero.x, S.hero.y - 46, '#fbbf24', 22, 300);
  spawnRing(S.hero.x, S.hero.y - 46, '#fbbf24', 18, 120);
  sfx('win');
  announceAchievements(unlocked);
  updateInkUi();
  return true;
}

