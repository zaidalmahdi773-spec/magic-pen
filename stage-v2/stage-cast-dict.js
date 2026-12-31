'use strict';

// Task 21 dictionary casting: multi-stroke pending, undo, reactions and the
// effects of sword, glider, wind, shadow, door, direction and stealth.
// Plain script: globals are shared with stage-cast.js.

// Demo campaign scope (task 02): a door drawing needs a closed marked door
// near the hero or near the drawing. Legacy campaigns keep their old rule.
function demoSpecMode() {
  return typeof CAMPAIGN !== 'undefined' && Boolean(CAMPAIGN) && CAMPAIGN.specMode === 'demo';
}

function doorReachLimit() {
  return typeof DEMO_TUNING !== 'undefined' && DEMO_TUNING && Number.isFinite(DEMO_TUNING.doorProximityPx)
    ? DEMO_TUNING.doorProximityPx : 180;
}

// Nearest closed drawable door to the hero or the drawing center (world x).
function doorWithinReach(drawingX) {
  const limit = doorReachLimit();
  const p = S.hero;
  const xs = [];
  if (p && Number.isFinite(p.x)) xs.push(p.x);
  if (Number.isFinite(drawingX)) xs.push(drawingX + (S.camX || 0));
  let door = null, dist = Infinity;
  for (const d of S.doors || []) {
    if (d.open || d.drawable !== true) continue;
    for (const x of xs) {
      const dd = Math.abs(d.x - x);
      if (dd < dist) { dist = dd; door = d; }
    }
  }
  return { door, dist, limit, ok: Boolean(door) && dist <= limit };
}

function handleDictionaryStroke(stroke, power) {
  if (typeof dictionaryRecognize !== 'function' || typeof DICTIONARY_NEW_IDS === 'undefined') return false;
  // Dictionary drawings (task 21): strokes collect until the confirm tap.
  if (typeof dictionaryRecognize === 'function' && typeof DICTIONARY_NEW_IDS !== 'undefined') {
    const prevDict = S.pending && S.pending.dict ? S.pending.strokes : null;
    const strokes = prevDict ? prevDict.concat([stroke.points]) : [stroke.points];
    let found = dictionaryRecognize(strokes, buildStrokeContext(strokes[0]), S.inkSelected, { limit: 24 });
    // A door drawn far from every marked door is refused for free, with a hint.
    if (found.accepted && found.element === 'door' && demoSpecMode()) {
      const reach = doorWithinReach(found.x);
      if (!reach.ok) {
        const message = reach.door
          ? 'اقترب من الباب المرسوم لفتحه'
          : 'لا يوجد باب مرسوم قابل للفتح هنا';
        const rejected = {
          ...found, accepted: false, rejected: true, kind: null, element: null, id: null,
          cost: 0, ink: found.ink || 'env', label: 'باب', missing: message, missingFor: 'باب',
        };
        S.pendingBow = null;
        S.pending = { points: found.points, strokes, power: rejected, kind: null, cost: 0, age: 0, dict: true };
        return true;
      }
    }
    const wantsMore = found.rejected && found.rejected.some((r) => r.reason === 'strokes' && DICTIONARY_NEW_IDS.includes(r.id));
    if (found.accepted && DICTIONARY_NEW_IDS.includes(found.element)) {
      S.pendingBow = null;
      S.pending = { points: found.points, strokes, power: found, kind: found.kind, cost: found.cost, age: 0, dict: true };
      return true;
    }
    if (prevDict && strokes.length <= 3 && (found.accepted || found.missing)) {
      const rejected = found.accepted ? found : {
        kind: null, rejected: true, ink: found.ink, label: found.missingFor, missing: found.missing, cost: 0,
      };
      S.pending = {
        points: [].concat(...strokes), strokes, power: rejected, kind: rejected.kind || null, cost: 0, age: 0, dict: true,
      };
      return true;
    }
    if (!prevDict && wantsMore && !power && strokes.length < 3) {
      S.pending = {
        points: stroke.points, strokes, kind: null, cost: 0, age: 0, dict: true,
        power: { kind: null, rejected: true, ink: S.inkSelected, label: found.missingFor, missing: found.missing, cost: 0 },
      };
      return true;
    }
  }
  return false;
}

function activateDictionaryCast(kind, info, p) {
  if (kind === 'sword') {
    S.weapon = { kind: 'sword', life: DICT.swordLife, charge: null, chargeT: 0 };
    spawnRing(p.x, p.y - 46, INKS.tool.glow, 14, 70);
    spawnBurst(p.x, p.y - 46, INKS.tool.color, 12, 170);
    sfx('gold');
  } else if (kind === 'glider') {
    S.glider = { life: DICT.gliderLife };
    spawnRing(p.x, p.y - 46, INKS.tool.glow, 14, 70);
    sfx('dash');
  } else if (kind === 'wind') {
    const wx = info.x + S.camX, wy = clamp(info.y, 150, WORLD.floorY);
    S.winds.push({ x: wx, y: wy, r: DICT.windRadius, life: DICT.windLife });
    for (const pr of S.projectiles) {
      if (pr.dead || pr.fromHero) continue;
      const dx = pr.x - wx, dy = pr.y - wy;
      const d = Math.hypot(dx, dy) || 1;
      if (d <= DICT.windRadius) { pr.vx += (dx / d) * DICT.windPush; pr.vy += (dy / d) * DICT.windPush * 0.5; }
    }
    if (typeof igniteElements === 'function') igniteElements(wx, wy, DICT.windRadius);
    if (S.glider && Math.abs(p.x - wx) <= DICT.windRadius) { p.vy = Math.min(p.vy, -DICT.windLift); p.onGround = false; }
    spawnRing(wx, wy, INKS.magic.glow, 18, DICT.windRadius);
    sfx('dash');
  } else if (kind === 'shadow') {
    S.shadowT = DICT.shadowTime;
    spawnRing(p.x, p.y - 46, INKS.magic.glow, 14, 70);
    sfx('shield');
  } else if (kind === 'door') {
    let door = null;
    if (demoSpecMode()) {
      const reach = doorWithinReach(info && Number.isFinite(info.x) ? info.x : null);
      if (!reach.ok) {
        S.toast = { text: reach.door ? 'اقترب من الباب المرسوم لفتحه' : 'لا يوجد باب مرسوم قابل للفتح هنا', t: 0 };
        return;
      }
      door = reach.door;
    } else {
      door = (S.doors || []).find((d) => !d.open && d.drawable === true) || null;
    }
    if (door && typeof openDoor === 'function') openDoor(door);
    sfx('gate');
  } else if (kind === 'direction') {
    const dir = info.dir || 'right';
    S.direction = dir;
    if (dir === 'right') setCommand('forward');
    else if (dir === 'left') setCommand('back');
    else if (dir === 'up') {
      if (heroWaterPool(p)) { p.vy = -SIG.swimUp; p.onGround = false; }
      else { p.jumpBuffer = HERO.jumpBuffer; p.vy = Math.min(p.vy, -330); }
    } else if (dir === 'down') {
      if (heroWaterPool(p)) { p.vy = SIG.diveSpeed; p.diveT = 0.6; p.onGround = false; }
      else if (p.onGround) { p.dropTimer = 0.28; p.onGround = false; }
    }
    spawnRing(p.x, p.y - 46, INKS.command.glow, 12, 60);
    sfx('brush');
  } else if (kind === 'stealth') {
    S.stealthOn = !S.stealthOn;
    S.toast = { text: S.stealthOn ? 'التسلل يعمل' : 'التسلل توقف', t: 0 };
    sfx('shield');
  }
}

function updateDictionaryEffects(dt, p) {
  S.winds = (S.winds || []).filter((w) => { w.life -= dt; return w.life > 0; });
  // A wind zone keeps pushing projectiles and carries the glider.
  for (const w of S.winds) {
    for (const pr of S.projectiles) {
      if (pr.dead || pr.fromHero) continue;
      const dx = pr.x - w.x, dy = pr.y - w.y, d = Math.hypot(dx, dy) || 1;
      if (d <= w.r) { pr.vx += (dx / d) * DICT.windPush * dt; pr.vy += (dy / d) * DICT.windPush * 0.5 * dt; }
    }
  }
  // End of a reaction charge: the tag fades after its time.
  if (S.weapon && S.weapon.charge && S.weapon.chargeT <= 0) S.weapon.charge = null;
}

// Reaction table (task 21): a spell cast while a weapon is equipped charges it.
function chargeEquippedWeapon(spell) {
  if (!S.weapon || S.weapon.life <= 0 || typeof weaponChargeFor !== 'function') return;
  const charge = weaponChargeFor(S.weapon.kind, spell);
  if (!charge) return;
  S.weapon.charge = charge;
  S.weapon.chargeT = DICT.swordChargeTime;
  S.toast = { text: charge === 'electrified' ? 'السيف يتكهرب!' : 'السيف يشتعل!', t: 0 };
}

// Task 21 undo: remove the last accumulated stroke of the pending drawing.
function undoPendingStroke() {
  if (!S.pending) return false;
  if (S.pending.dict && Array.isArray(S.pending.strokes)) {
    if (S.pending.strokes.length <= 1) return false;
    const strokes = S.pending.strokes.slice(0, -1);
    const points = [].concat(...strokes);
    const found = typeof dictionaryRecognize === 'function'
      ? dictionaryRecognize(strokes, buildStrokeContext(points), S.inkSelected, { limit: 24 })
      : null;
    if (found && found.accepted && typeof DICTIONARY_NEW_IDS !== 'undefined' && DICTIONARY_NEW_IDS.includes(found.element)) {
      S.pending = { ...S.pending, points: found.points, strokes, power: found, kind: found.kind, cost: found.cost };
    } else {
      S.pending = {
        ...S.pending, points, strokes, kind: null, cost: 0,
        power: {
          kind: null, rejected: true, ink: S.inkSelected,
          label: found ? found.missingFor : null,
          missing: found ? found.missing : 'يحتاج ضربة أخرى', cost: 0,
        },
      };
    }
    S.toast = { text: 'حُذفت آخر ضربة', t: 0 };
    return true;
  }
  cancelPending();
  return true;
}

canvas.addEventListener('pointerdown', (event) => {
  if ((S.status !== 'playing' && S.status !== 'tracing') || event.button > 0) return;
  if (typeof AudioFx !== 'undefined') AudioFx.unlock();
  event.preventDefault();
  const pt = canvasPoint(event);
  if (S.pending) {
    if (isPendingCancel(pt)) { cancelPending(); return; }
    // A tap confirms the pending drawing; a drag replaces it below.
    S.pointerStart = { x: pt.x, y: pt.y, t: nowMs() };
    return;
  }
  if (typeof canvas.setPointerCapture === 'function') {
    try { canvas.setPointerCapture(event.pointerId); } catch (e) { /* ignore */ }
  }
  S.pointerStart = null;
  S.stroke = { points: [pt] };
  S.strokePreview = null;
});

canvas.addEventListener('pointermove', (event) => {
  if (!S.stroke && S.pending && S.pointerStart) {
    const pt = canvasPoint(event);
    if (Math.hypot(pt.x - S.pointerStart.x, pt.y - S.pointerStart.y) >= PENDING_UI.move) {
      const start = S.pointerStart;
      S.pending = null;
      S.pointerStart = null;
      if (typeof canvas.setPointerCapture === 'function') {
        try { canvas.setPointerCapture(event.pointerId); } catch (e) { /* ignore */ }
      }
      S.stroke = { points: [{ x: start.x, y: start.y, t: S.time }] };
      S.strokePreview = null;
      addStrokePoint(pt);
    }
    return;
  }
  if (!S.stroke) return;
  event.preventDefault();
  addStrokePoint(canvasPoint(event));
});

// Releasing the finger keeps the drawing pending with its type already fixed.
// The undo button removes the last stroke of the pending drawing (task 21).
if (typeof document !== 'undefined' && typeof document.getElementById === 'function') {
  const btnUndoStroke = document.getElementById('btn-undo-stroke');
  if (btnUndoStroke && typeof btnUndoStroke.addEventListener === 'function') {
    btnUndoStroke.addEventListener('click', () => undoPendingStroke());
  }
}
