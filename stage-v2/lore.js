'use strict';

// Task 10: collectible Arabic lore inscriptions, a dismissible parchment card
// that pauses at the player's pace (no auto-vanish timer), and the *نقوش الدفتر*
// tab inside the Sketchbook. Plain script: extends progress, level data and
// the existing render/update functions without touching engine files.

const LORE = Object.freeze({
  triggerRadius: 46,
  dismissKeys: Object.freeze(['Escape', 'Enter', 'Space']),
  cardId: 'lore-card',
  tabs: Object.freeze(['drawings', 'lore']),
});

let loreCardEl = null;
let loreSubEl = null;
let loreTitleEl = null;
let loreTextEl = null;
let loreBtnEl = null;
let loreOpenId = null;
let loreSketchTab = 'drawings';
let loreStyleDone = false;
let loreDomTried = false;
let loreSketchEl = null;
let loreDrawListEl = null;
let loreTabsEl = null;
let loreListEl = null;

// ---------- DOM helpers (safe on the headless stub) ----------
function loreDoc() {
  return typeof document !== 'undefined' && document ? document : null;
}
function loreGet(id) {
  const d = loreDoc();
  return d && typeof d.getElementById === 'function' ? d.getElementById(id) : null;
}
function loreCreate(tag) {
  const d = loreDoc();
  return d && typeof d.createElement === 'function' ? d.createElement(tag) : null;
}
function loreAppend(parent, child) {
  if (!parent || !child || typeof parent.appendChild !== 'function') return false;
  parent.appendChild(child);
  return true;
}
function loreInjectStyle() {
  if (loreStyleDone) return;
  const d = loreDoc();
  if (!d || !d.head || typeof d.head.appendChild !== 'function') return;
  loreStyleDone = true;
  const style = loreCreate('style');
  if (!style) return;
  style.id = 'lore-style';
  style.textContent = [
    '.lore-card { position:absolute; inset:0; z-index:46; display:flex; align-items:center; justify-content:center; padding:16px; background:rgba(10,8,6,0.48); }',
    '.lore-card[hidden] { display:none; }',
    '.lore-sheet { direction:rtl; width:min(520px, 92%); max-height:80%; overflow:auto; padding:20px 22px; border:2px solid #b88a45; border-radius:14px; color:#2b2118; background:linear-gradient(135deg,#f8f0dd 0%,#ecdfc3 58%,#e2d1ad 100%); box-shadow:0 18px 50px rgba(0,0,0,0.55); font-family:Tahoma,"Segoe UI",Arial,sans-serif; }',
    '.lore-sub { font-size:12px; color:#8a6a3a; letter-spacing:1px; margin-bottom:6px; }',
    '.lore-title { margin:0 0 10px; font-size:22px; color:#3d2a15; }',
    '.lore-text { margin:0 0 16px; font-size:16px; line-height:1.9; color:#33261a; }',
    '.lore-btn { padding:9px 20px; font:inherit; font-weight:700; color:#f8f0dd; background:#6b4a25; border:1px solid #4a3118; border-radius:9px; cursor:pointer; }',
    '.lore-btn:hover, .lore-btn:focus-visible { background:#8a6a3a; }',
    '.sketch-tabs { display:flex; gap:8px; margin:8px 0; }',
    '.sketch-tabs .sketch-tab { flex:1; padding:7px 10px; font:inherit; font-size:0.82rem; font-weight:700; color:#e7e5e4; background:#18181b; border:1px solid #3f3f46; border-radius:9px; cursor:pointer; }',
    '.sketch-tabs .sketch-tab[aria-pressed="true"] { color:#1c1815; background:#f59e0b; border-color:#f59e0b; }',
    '.lore-list { margin:0; padding:0; list-style:none; }',
    '.lore-summary { padding:6px 2px; font-size:0.8rem; color:#bcae98; }',
    '.sketchbook li.lore-entry { cursor:pointer; border-color:#b88a45; background:#2a2118; }',
    '.sketchbook li.lore-entry:hover { border-color:#f59e0b; }',
    '.sketchbook li.lore-entry.locked { cursor:default; opacity:0.6; background:#18181b; border-color:#3f3f46; }',
    '.sketchbook li.lore-entry .lore-entry-title { display:block; font-weight:700; color:#f7ecd9; }',
    '.sketchbook li.lore-entry .lore-entry-text { display:block; margin-top:3px; color:#d8c9ae; line-height:1.7; }',
  ].join('\n');
  loreAppend(d.head, style);
}

function loreEnsureCardDom() {
  if (loreDomTried) return loreCardEl;
  loreDomTried = true;
  loreInjectStyle();
  const d = loreDoc();
  if (!d || typeof d.createElement !== 'function') return null;
  loreCardEl = loreGet(LORE.cardId);
  const card = loreCardEl || d.createElement('div');
  if (!card) return null;
  card.id = LORE.cardId;
  card.className = 'lore-card';
  card.hidden = true;
  if (typeof card.setAttribute === 'function') {
    card.setAttribute('dir', 'rtl');
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    card.setAttribute('aria-labelledby', 'lore-card-title');
  }
  const sheet = d.createElement('section');
  if (sheet) {
    sheet.className = 'lore-sheet';
    if (typeof sheet.setAttribute === 'function') sheet.setAttribute('dir', 'rtl');
    loreSubEl = d.createElement('div');
    loreSubEl.className = 'lore-sub';
    loreTitleEl = d.createElement('h3');
    loreTitleEl.id = 'lore-card-title';
    loreTitleEl.className = 'lore-title';
    loreTextEl = d.createElement('p');
    loreTextEl.className = 'lore-text';
    loreBtnEl = d.createElement('button');
    loreBtnEl.type = 'button';
    loreBtnEl.className = 'lore-btn';
    loreBtnEl.textContent = 'متابعة';
    if (typeof loreBtnEl.addEventListener === 'function') {
      loreBtnEl.addEventListener('click', (event) => {
        if (event && typeof event.preventDefault === 'function') event.preventDefault();
        loreCloseCard();
      });
    }
    loreAppend(sheet, loreSubEl);
    loreAppend(sheet, loreTitleEl);
    loreAppend(sheet, loreTextEl);
    loreAppend(sheet, loreBtnEl);
    loreAppend(card, sheet);
  }
  if (!loreCardEl) {
    const canvas = loreGet('stage');
    const host = (canvas && canvas.parentElement) || d.body || null;
    if (host) loreAppend(host, card);
    loreCardEl = card;
  }
  return loreCardEl;
}

// ---------- inscription lookup and discovery ----------
function loreLevelList() {
  return typeof LEVELS !== 'undefined' && Array.isArray(LEVELS) ? LEVELS : [];
}
function loreCurrentInscriptions() {
  return typeof LEVEL !== 'undefined' && LEVEL && Array.isArray(LEVEL.inscriptions) ? LEVEL.inscriptions : [];
}
function loreAllInscriptions() {
  const out = [];
  for (const lv of loreLevelList()) {
    if (!lv || !Array.isArray(lv.inscriptions)) continue;
    for (const ins of lv.inscriptions) {
      if (!ins || typeof ins.id !== 'string') continue;
      out.push({
        id: ins.id, x: ins.x, y: ins.y, title: ins.title, text: ins.text,
        levelId: lv.id, levelTitle: lv.title,
      });
    }
  }
  return out;
}
function loreFindInscription(id) {
  const all = loreAllInscriptions();
  for (const ins of all) if (ins.id === id) return ins;
  const cur = loreCurrentInscriptions();
  for (const ins of cur) if (ins && ins.id === id) return ins;
  return null;
}
function loreIsDiscovered(id) {
  return typeof progressHasInscription === 'function' ? progressHasInscription(id) : false;
}
function loreOpenCard(id) {
  const ins = loreFindInscription(id);
  if (!ins || typeof S === 'undefined' || !S) return false;
  loreEnsureCardDom();
  if (loreCardEl) {
    if (loreTitleEl) loreTitleEl.textContent = ins.title;
    if (loreTextEl) loreTextEl.textContent = ins.text;
    if (loreSubEl) loreSubEl.textContent = ins.levelTitle ? `نقش مكتشف — ${ins.levelTitle}` : 'نقش مكتشف';
    if (loreBtnEl) loreBtnEl.textContent = 'متابعة';
    loreCardEl.hidden = false;
  }
  loreOpenId = ins.id;
  if (S.status === 'playing') S.status = 'paused';
  if (S.status === 'paused') S.overlayOpen = 'lore';
  if (loreBtnEl && typeof loreBtnEl.focus === 'function') {
    try { loreBtnEl.focus(); } catch (e) { /* headless */ }
  }
  return true;
}
function loreCloseCard() {
  const wasOpen = loreOpenId !== null;
  loreOpenId = null;
  if (loreCardEl) loreCardEl.hidden = true;
  if (typeof S !== 'undefined' && S && S.overlayOpen === 'lore') {
    S.overlayOpen = null;
    if (S.status === 'paused') S.status = 'playing';
  }
  return wasOpen;
}
function loreCardOpen() {
  return loreOpenId !== null;
}
function loreCardState() {
  return {
    open: loreOpenId !== null,
    id: loreOpenId,
    dir: loreCardEl && typeof loreCardEl.getAttribute === 'function' ? loreCardEl.getAttribute('dir') : 'rtl',
    hidden: loreCardEl ? loreCardEl.hidden !== false : true,
    title: loreTitleEl ? loreTitleEl.textContent : '',
    text: loreTextEl ? loreTextEl.textContent : '',
    button: loreBtnEl ? loreBtnEl.textContent : '',
  };
}
function loreDiscover(id) {
  const ins = loreFindInscription(id);
  if (!ins || loreIsDiscovered(id)) return false;
  const fresh = typeof progressDiscoverInscription === 'function'
    ? progressDiscoverInscription(id)
    : false;
  if (!fresh) return false;
  if (typeof sfx === 'function') sfx('gold');
  if (typeof S !== 'undefined' && S && S.hero && typeof spawnRing === 'function') {
    spawnRing(ins.x, ins.y, '#fbbf24', 14, 72);
  }
  loreOpenCard(id);
  return true;
}

// ---------- world marker + proximity pickup ----------
function loreCheckPickups() {
  if (typeof S === 'undefined' || !S || !S.hero || S.status !== 'playing') return false;
  if (loreOpenId || S.hero.state === 'dead') return false;
  if (typeof shellIsOpen === 'function' && shellIsOpen()) return false;
  const r = LORE.triggerRadius;
  for (const ins of loreCurrentInscriptions()) {
    if (!ins || typeof ins.id !== 'string' || loreIsDiscovered(ins.id)) continue;
    const dx = S.hero.x - ins.x;
    const dy = (S.hero.y - 42) - ins.y;
    if (dx * dx + dy * dy <= r * r) {
      loreDiscover(ins.id);
      return true;
    }
  }
  return false;
}
function loreDrawInscriptions(ctx, state, camX) {
  if (!ctx || !state) return;
  const list = loreCurrentInscriptions();
  if (!list.length) return;
  const vw = typeof VIEW !== 'undefined' && VIEW ? VIEW.width : 960;
  const t = Number.isFinite(state.time) ? state.time : 0;
  for (const ins of list) {
    if (!ins || typeof ins.id !== 'string' || loreIsDiscovered(ins.id)) continue;
    if (ins.x < camX - 70 || ins.x > camX + vw + 70) continue;
    const bob = Math.sin(t * 1.8 + ins.x * 0.01) * 4;
    const x = ins.x, y = ins.y + bob;
    ctx.save();
    ctx.translate(x, y);
    const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 30);
    glow.addColorStop(0, 'rgba(251,191,36,0.38)');
    glow.addColorStop(1, 'rgba(251,191,36,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(Math.sin(t * 1.2 + ins.x * 0.01) * 0.08);
    ctx.fillStyle = '#f5ecd7';
    ctx.strokeStyle = '#b88a45';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-13, -11);
    ctx.lineTo(13, -11);
    ctx.lineTo(15, 10);
    ctx.lineTo(-15, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(90,62,38,0.55)';
    ctx.lineWidth = 1;
    for (const ly of [-5, 0, 5]) {
      ctx.beginPath();
      ctx.moveTo(-9, ly);
      ctx.lineTo(9, ly);
      ctx.stroke();
    }
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = 0.45 + 0.3 * Math.sin(t * 3 + ins.x * 0.01);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, 21, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

// ---------- Sketchbook tab: *نقوش الدفتر* ----------
function loreSketchbookModel() {
  const entries = loreAllInscriptions().map((ins) => ({
    id: ins.id, title: ins.title, text: ins.text,
    levelId: ins.levelId, levelTitle: ins.levelTitle,
    found: loreIsDiscovered(ins.id),
  }));
  const discovered = entries.filter((e) => e.found).length;
  return { tab: loreSketchTab, total: entries.length, discovered, entries };
}
function loreEnsureSketchDom() {
  const d = loreDoc();
  if (!d || typeof d.createElement !== 'function') return false;
  if (!loreSketchEl) loreSketchEl = loreGet('sketchbook');
  if (!loreDrawListEl) loreDrawListEl = loreGet('sketch-list');
  if (!loreSketchEl || typeof loreSketchEl.insertBefore !== 'function') return false;
  loreTabsEl = loreGet('lore-tabs');
  if (!loreTabsEl) {
    loreTabsEl = d.createElement('div');
    loreTabsEl.id = 'lore-tabs';
    loreTabsEl.className = 'sketch-tabs';
    if (typeof loreTabsEl.setAttribute === 'function') loreTabsEl.setAttribute('dir', 'rtl');
    for (const tab of LORE.tabs) {
      const btn = d.createElement('button');
      btn.type = 'button';
      btn.className = 'sketch-tab';
      if (typeof btn.setAttribute === 'function') btn.setAttribute('data-tab', tab);
      btn.textContent = tab === 'drawings' ? 'الرسومات' : 'نقوش الدفتر';
      if (typeof btn.addEventListener === 'function') {
        btn.addEventListener('click', () => { loreSetSketchTab(tab); });
      }
      loreAppend(loreTabsEl, btn);
    }
    if (loreDrawListEl) loreSketchEl.insertBefore(loreTabsEl, loreDrawListEl);
    else loreAppend(loreSketchEl, loreTabsEl);
  }
  loreListEl = loreGet('lore-list');
  if (!loreListEl) {
    loreListEl = d.createElement('ul');
    loreListEl.id = 'lore-list';
    loreListEl.className = 'lore-list';
    loreListEl.hidden = true;
    if (loreDrawListEl && loreDrawListEl.nextSibling) loreSketchEl.insertBefore(loreListEl, loreDrawListEl.nextSibling);
    else loreAppend(loreSketchEl, loreListEl);
  }
  if (typeof loreListEl.addEventListener === 'function' && !loreListEl.__loreClick) {
    loreListEl.__loreClick = true;
    loreListEl.addEventListener('click', (event) => {
      const target = event && event.target;
      const li = target && typeof target.closest === 'function' ? target.closest('li.lore-entry') : null;
      if (!li || (li.classList && li.classList.contains('locked'))) return;
      const id = li.getAttribute ? li.getAttribute('data-inscription') : null;
      if (id) loreOpenDiscovered(id);
    });
  }
  return true;
}
function loreOpenDiscovered(id) {
  const ins = loreFindInscription(id);
  if (!ins || !loreIsDiscovered(id)) return false;
  if (typeof closeSketchbook === 'function') closeSketchbook();
  return loreOpenCard(id);
}
function lorePopulateLoreList(list, model) {
  if (!list) return;
  const d = loreDoc();
  if (!d || typeof d.createElement !== 'function') return;
  for (const old of Array.from(list.children || [])) {
    if (list.removeChild) { try { list.removeChild(old); } catch (e) { /* ignore */ } }
  }
  if (list.textContent !== undefined) list.textContent = '';
  const summary = d.createElement('li');
  summary.className = 'lore-summary';
  summary.textContent = `اكتشفت ${model.discovered} من ${model.total} نقشًا`;
  loreAppend(list, summary);
  for (const entry of model.entries) {
    const li = d.createElement('li');
    li.className = entry.found ? 'lore-entry' : 'lore-entry locked';
    if (typeof li.setAttribute === 'function') {
      li.setAttribute('dir', 'rtl');
      li.setAttribute('data-inscription', entry.id);
    }
    if (entry.found) {
      const title = d.createElement('span');
      title.className = 'lore-entry-title';
      title.textContent = entry.title;
      const text = d.createElement('span');
      text.className = 'lore-entry-text';
      text.textContent = entry.text;
      loreAppend(li, title);
      loreAppend(li, text);
    } else {
      li.textContent = 'نقش لم يُكتشف بعد';
    }
    loreAppend(list, li);
  }
}
function loreRenderSketchDom() {
  if (!loreEnsureSketchDom()) return false;
  const tab = loreSketchTab;
  if (loreDrawListEl) loreDrawListEl.hidden = tab !== 'drawings';
  if (loreListEl) {
    loreListEl.hidden = tab !== 'lore';
    if (tab === 'lore') lorePopulateLoreList(loreListEl, loreSketchbookModel());
  }
  if (loreTabsEl && typeof loreTabsEl.querySelectorAll === 'function') {
    for (const btn of Array.from(loreTabsEl.querySelectorAll('.sketch-tab'))) {
      const active = btn.getAttribute('data-tab') === tab;
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    }
  }
  return true;
}
function loreSetSketchTab(tab) {
  loreSketchTab = tab === 'lore' ? 'lore' : 'drawings';
  if (loreSketchEl) loreRenderSketchDom();
  return loreSketchTab;
}

// ---------- engine hooks (no engine file edits) ----------
function loreOnKey(event) {
  if (!loreCardOpen() || !event) return;
  const code = event.code || '';
  const key = event.key || '';
  const dismiss = LORE.dismissKeys.includes(code)
    || key === 'Escape' || key === 'Enter' || key === ' ' || key === 'Spacebar';
  if (!dismiss) return;
  if (typeof event.preventDefault === 'function') event.preventDefault();
  if (typeof event.stopImmediatePropagation === 'function') event.stopImmediatePropagation();
  loreCloseCard();
}
function loreWrapGlobals() {
  if (typeof update === 'function' && !update.__loreWrapped) {
    const baseUpdate = update;
    const wrappedUpdate = function (dt) {
      baseUpdate(dt);
      try { loreCheckPickups(); } catch (e) { /* never break a frame */ }
    };
    wrappedUpdate.__loreWrapped = true;
    update = wrappedUpdate;
  }
  if (typeof drawWorld === 'function' && !drawWorld.__loreWrapped) {
    const baseDraw = drawWorld;
    const wrappedDraw = function (ctx, state, camX) {
      baseDraw(ctx, state, camX);
      try { loreDrawInscriptions(ctx, state, camX); } catch (e) { /* ignore */ }
    };
    wrappedDraw.__loreWrapped = true;
    drawWorld = wrappedDraw;
  }
  if (typeof renderSketchbook === 'function' && !renderSketchbook.__loreWrapped) {
    const baseRender = renderSketchbook;
    const wrappedRender = function () {
      const rows = baseRender();
      try { loreRenderSketchDom(); } catch (e) { /* ignore */ }
      return rows;
    };
    wrappedRender.__loreWrapped = true;
    renderSketchbook = wrappedRender;
  }
}
function loreInit() {
  loreEnsureCardDom();
  loreWrapGlobals();
  if (typeof window !== 'undefined' && window && typeof window.addEventListener === 'function' && !window.__loreKeyBound) {
    window.addEventListener('keydown', loreOnKey, true);
    window.__loreKeyBound = true;
  }
  return true;
}
loreInit();
