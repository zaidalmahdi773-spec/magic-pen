'use strict';

// Live stroke input, pending confirmation, casting and active drawings.
// Split from stage.js (task 10). Plain script: globals are shared.

// ---------- task 03: demo-only casting rules ----------
function stageCastDemo() {
  return typeof CAMPAIGN !== 'undefined' && Boolean(CAMPAIGN) && CAMPAIGN.specMode === 'demo';
}

// Silver surfaces and walls may not cover a closed door or the closed gate.
function demoSilverBlock(kind, info) {
  if (!stageCastDemo() || (kind !== 'bridge' && kind !== 'wall')) return null;
  const raw = Array.isArray(info && info.points) ? info.points : [];
  if (!raw.length) return null;
  const pad = 10;
  let doorHit = false, gateHit = false;
  const sampleAt = (x, y) => {
    for (const d of S.doors || []) {
      if (d.open) continue;
      const w = Number.isFinite(d.w) ? d.w : MECH.doorW;
      const top = Number.isFinite(d.top) ? d.top : 296;
      if (x >= d.x - w / 2 - pad && x <= d.x + w / 2 + pad && y >= top - pad && y <= WORLD.floorY + pad) {
        doorHit = true; return;
      }
    }
    if (!S.gateOpen && typeof GATE !== 'undefined' && GATE) {
      const w = Number.isFinite(GATE.w) ? GATE.w : 26;
      const top = Number.isFinite(GATE.top) ? GATE.top : 296;
      if (x >= GATE.x - w / 2 - pad && x <= GATE.x + w / 2 + pad && y >= top - pad && y <= WORLD.floorY + pad) gateHit = true;
    }
  };
  for (let i = 0; i < raw.length; i++) {
    sampleAt(raw[i].x + S.camX, raw[i].y);
    if (i === 0) continue;
    const a = raw[i - 1], b = raw[i];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const steps = Math.max(1, Math.ceil(len / 12));
    for (let k = 1; k < steps; k++) {
      sampleAt(a.x + ((b.x - a.x) * k) / steps + S.camX, a.y + ((b.y - a.y) * k) / steps);
    }
  }
  if (!doorHit && !gateHit) return null;
  const what = doorHit && gateHit ? 'باب أو بوابة مغلقة' : (doorHit ? 'باب مغلق' : 'بوابة مغلقة');
  return kind === 'bridge' ? `لا ترسم السطح فوق ${what}` : `لا ترسم الجدار فوق ${what}`;
}

// Keep at most DEMO_TUNING.silverMaxActive silver drawings alive at once.
function demoSilverCap() {
  if (!stageCastDemo()) return;
  const max = typeof DEMO_TUNING !== 'undefined' && Number.isFinite(DEMO_TUNING.silverMaxActive)
    ? Math.max(1, DEMO_TUNING.silverMaxActive) : 3;
  while (S.bridges.length + S.walls.length >= max) {
    let oldest = null, bestAge = -1, fromBridges = false;
    for (const b of S.bridges) {
      if ((b.age || 0) > bestAge) { bestAge = b.age || 0; oldest = b; fromBridges = true; }
    }
    for (const wl of S.walls) {
      if ((wl.age || 0) > bestAge) { bestAge = wl.age || 0; oldest = wl; fromBridges = false; }
    }
    if (!oldest) break;
    if (fromBridges) {
      S.bridges.splice(S.bridges.indexOf(oldest), 1);
      spawnRing(oldest.x + (oldest.w || 0) / 2, oldest.y || 300, INKS.env.glow, 10, 46);
    } else {
      S.walls.splice(S.walls.indexOf(oldest), 1);
      spawnRing(oldest.x, (oldest.y1 + oldest.y2) / 2 || 300, INKS.env.glow, 10, 46);
    }
  }
}

// ---------- drawing on the canvas ----------
function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / Math.max(1, rect.width)) * VIEW.width,
    y: ((event.clientY - rect.top) / Math.max(1, rect.height)) * VIEW.height,
  };
}

function addStrokePoint(pt) {
  const stroke = S.stroke;
  if (!stroke) return;
  const last = stroke.points[stroke.points.length - 1];
  const dist = last ? Math.hypot(pt.x - last.x, pt.y - last.y) : 99;
  if (last && dist < 3.5) return;
  stroke.points.push({ x: pt.x, y: pt.y, t: S.time });
  if (last && dist > 14 && fxRand() < 0.45) {
    // Ink flick droplets while drawing fast strokes!
    spawnParticle({
      type: 'dot', x: pt.x + S.camX, y: pt.y,
      vx: (pt.x - last.x) * 4 + (fxRand() - 0.5) * 70,
      vy: (pt.y - last.y) * 4 + (fxRand() - 0.5) * 70,
      life: 0.24, maxLife: 0.24, size: 2 + fxRand() * 1.8, color: '#1e293b', grav: 400,
    });
  }
  sfx('brush', dist / 12);
  S.strokePreview = gateUnlearned(classifyStroke(stroke.points, null, S.inkSelected));
}

function nowMs() {
  return typeof performance !== 'undefined' && performance && typeof performance.now === 'function'
    ? performance.now() : Date.now();
}

function isPendingCancel(pt) {
  return Boolean(pt) && pt.x >= PENDING_UI.x && pt.x <= PENDING_UI.x + PENDING_UI.w &&
    pt.y >= PENDING_UI.y && pt.y <= PENDING_UI.y + PENDING_UI.h;
}

function cancelPending() {
  if (typeof logDrawingCancelled === 'function' && S.pending) logDrawingCancelled('pending');
  S.pending = null;
  S.pointerStart = null;
  S.stroke = null;
  S.strokePreview = null;
}

function endStroke() {
  const stroke = S.stroke;
  S.stroke = null;
  S.strokePreview = null;
  S.pointerStart = null;
  if (!stroke) return;
  if (S.status === 'tracing') { traceStroke(stroke.points); return; }
  if (S.status !== 'playing') return;
  if (stroke.points.length < 2) return;
  const power = gateUnlearned(classifyStroke(stroke.points, buildStrokeContext(stroke.points), S.inkSelected));
  // The first drawing of an ink makes its button appear.
  updateInkUi();
  // A pending bow arc takes the next stroke (task 12). Changing ink keeps it.
  if (S.pendingBow) {
    const arc = S.pendingBow;
    if (power && (power.kind === 'strike' || power.kind === 'spring' || power.kind === 'fire')) {
      const combo = COMBOS.find((c) => c.base === 'bow' && c.modifier === power.kind);
      S.pendingBow = null;
      if (combo) {
        castPower(combo.result, { ...arc, combo: power.kind, gold: true });
        return;
      }
    }
    if (gestureIsBowString(stroke.points, arc)) {
      S.pendingBow = null;
      castPower('bow', { ...arc, gold: true });
      return;
    }
    S.pendingBow = null;
  }
  if (handleDictionaryStroke(stroke, power)) return;
  if (power && power.kind === 'bow') {
    S.pending = null;
    S.pendingBow = { x: power.x, y: power.y, points: stroke.points, length: power.length, perimeter: power.perimeter, ink: 'tool' };
    S.toast = { text: 'قوس معلق: ارسم الوتر بين طرفيه، أو صعقة/نار/زنبرك لتركيبة', t: 0 };
    return;
  }
  S.pending = {
    points: stroke.points,
    power,
    kind: power ? power.kind : null,
    cost: power ? power.cost : 0,
    age: 0,
  };
}

function confirmPending() {
  if (!S.pending) return false;
  const pending = S.pending;
  if (pending.power && pending.power.unlearned) {
    if (typeof logDrawingRejected === 'function') logDrawingRejected('unlearned', pending.power);
    S.pending = null;
    S.toast = { text: 'لم تتعلمها بعد — ابحث عن صفحتها في المرحلة', t: 0 };
    return false;
  }
  if (pending.power && pending.power.rejected === true) {
    if (typeof logDrawingRejected === 'function') logDrawingRejected('missing-part', pending.power);
    S.toast = { text: pending.power.missing || 'غير مفهوم — أعد الرسم', t: 0 };
    S.pending = null;
    return false;
  }
  if (pending.power && pending.power.noNeed) {
    if (typeof logDrawingRejected === 'function') logDrawingRejected('no-need', pending.power);
    S.pending = null;
    S.toast = { text: 'لا حاجة — الصحة كاملة', t: 0 };
    return false;
  }
  if (!pending.power || pending.power.noTarget) {
    if (typeof logDrawingRejected === 'function') logDrawingRejected(pending.power ? 'no-target' : 'unknown', pending.power);
    S.pending = null;
    S.toast = {
      text: pending.power && pending.power.noTarget ? 'لا هدف — أعد الرسم' : 'غير مفهوم — أعد الرسم',
      t: 0,
    };
    return false;
  }
  const accepted = castPower(pending.power.kind, pending.power);
  if (accepted) S.pending = null;
  return accepted;
}

canvas.addEventListener('pointerup', (event) => {
  const start = S.pointerStart;
  S.pointerStart = null;
  if (S.stroke) { endStroke(); return; }
  if (!S.pending || !start) return;
  const pt = canvasPoint(event);
  const moved = Math.hypot(pt.x - start.x, pt.y - start.y);
  if (moved < PENDING_UI.move && nowMs() - start.t < PENDING_UI.time) confirmPending();
});
canvas.addEventListener('pointercancel', () => {
  S.stroke = null;
  S.strokePreview = null;
  S.pointerStart = null;
});
canvas.addEventListener('pointerleave', () => { if (S.stroke && S.stroke.points.length > 1) endStroke(); });

function pointToSegmentDist(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1;
  const l2 = dx * dx + dy * dy;
  if (l2 === 0) return Math.hypot(px - x1, py - y1);
  const t = clamp01(((px - x1) * dx + (py - y1) * dy) / l2);
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

// Ink cost from the drawn size: line length or closed-shape area, clamped.
function strokeInkCost(kind, info) {
  const closedShape = kind === 'rock' || kind === 'shield';
  const raw = closedShape
    ? (info.area || 0) * INK.areaRate
    : (info.perimeter || info.length || 0) * INK.lengthRate;
  return Math.round(clamp(raw, INK.costMin, INK.costMax));
}

  const CAST_LABEL = Object.freeze({
  bridge: 'سطح حبر صلب! اعبر عليه', wall: 'جدار حبر! يصدّ القذائف',
  shield: 'درع بمحيط رسمتك!', slash: 'قطع!', rock: 'صخرة حبر!', strike: 'صعقة متسلسلة!',
  heal: 'علاج! صحة +25%', power: 'قوة! ضرر ×1.3 لـ30ث',
  bow: 'قوس! ثلاثة أسهم', bowStorm: 'قوس الصاعقة!', bowBurn: 'قوس ناري!', bowCoil: 'قوس لولبي!',
  hook: 'خطّاف!', spring: 'زنبرك! يقذفك', fire: 'نار! تحرق الطريق',
  sword: 'سيف! قريب ولمدة', glider: 'طائرة ورقية! يبطئ السقوط', wind: 'ريح! تدفع وتنشر',
  shadow: 'ظل! اختفاء قصير', door: 'فُتح الباب!', direction: 'اتجاه!', stealth: 'تسلل!',
});

function castPower(kind, info) {
  if (S.status !== 'playing') return false;
  const p = S.hero;
  if (p.state === 'dead') return false;
  // Debug/API calls may pass only a point; make a minimal drawn path.
  if (!Array.isArray(info.points) || info.points.length < 2) {
    const cx = info.x, cy = info.y;
    const path = kind === 'wall'
      ? [{ x: cx, y: cy + 60 }, { x: cx, y: cy - 60 }]
      : kind === 'shield' || kind === 'rock'
        ? Array.from({ length: 12 }, (_, i) => ({ x: cx + Math.cos((i / 12) * Math.PI * 2) * 45, y: cy + Math.sin((i / 12) * Math.PI * 2) * 45 }))
        : [{ x: cx - 70, y: cy }, { x: cx + 70, y: cy }];
    info = {
      ...info, points: path,
      length: info.length || 160, perimeter: info.perimeter || 300,
      area: info.area || (kind === 'rock' || kind === 'shield' ? 6000 : 0),
    };
  }
  if (info.unlearned) {
    if (typeof logDrawingRejected === 'function') logDrawingRejected('unlearned', info);
    S.toast = { text: 'لم تتعلمها بعد — ابحث عن صفحتها في المرحلة', t: 0 };
    return false;
  }
  if (info.noNeed) {
    S.toast = { text: 'لا حاجة — الصحة كاملة', t: 0 };
    return false;
  }
  if (info.noTarget) {
    if (typeof logDrawingRejected === 'function') logDrawingRejected('no-target', info);
    S.toast = { text: 'لا هدف — لا حبر ولا قوة', t: 0 };
    return false;
  }
  const blocked = demoSilverBlock(kind, info);
  if (blocked) {
    if (typeof logDrawingRejected === 'function') logDrawingRejected('blocked-silver', info);
    S.toast = { text: blocked, t: 0 };
    sfx('lowInk');
    return false;
  }
  // Black ink effects have fixed costs, not a cost measured from the drawing.
  const fixedCost = { heal: SELF.healCost, power: SELF.powerCost, heart: SELF.healCost, plus: SELF.powerCost }[kind];
  const cost = fixedCost !== undefined ? fixedCost
    : (info.element && typeof info.cost === 'number' ? info.cost : strokeInkCost(kind, info));
  // Demo: the shield belongs to the Black Ink.
  const inkId = stageCastDemo() && kind === 'shield'
    ? 'self'
    : (info.ink || INK_BY_KIND[kind] || 'magic');
  if (inkAmount(inkId) < cost) {
    const inkName = INKS[inkId] ? INKS[inkId].name : 'حبر';
    if (typeof logDrawingRejected === 'function') logDrawingRejected('low-ink', { kind, ink: inkId });
    S.toast = { text: `${inkName} لا يكفي — انتظر قليلًا أو اضرب الأعداء`, t: 0 };
    spawnDamageText(p.x, p.y - 104, 'الحبر قليل', '#fca5a5', 0.65, 13);
    sfx('lowInk');
    return false;
  }
  addInk(inkId, -cost);
  S.inkSpent = (S.inkSpent || 0) + cost;
  // The ink runs along the line first; the shape becomes real after settle.
  S.casts.push({ kind, info, gold: Boolean(info.gold), cost, age: 0, settle: DRAW.settle });
  if (typeof progressEvent === 'function') announceAchievements(progressEvent('draw', { kind, gold: Boolean(info.gold) }));
  const label = CAST_LABEL[kind] || 'حبر!';
  S.toast = { text: info.gold ? `رسم متقن! ${label}` : label, t: 0 };
  if (info.gold) {
    // Quality shows as a white shimmer, never as a gold colour (task 07).
    sfx('gold');
    spawnBurst(info.x + S.camX, info.y, INKS.env.glow, 14, 240);
    spawnRing(info.x + S.camX, info.y, INKS.env.color, 10, 64);
  }
  return true;
}

function activateCast(cast) {
  const kind = cast.kind, info = cast.info, p = S.hero;
  const boost = cast.gold ? DRAW.goldBoost : 1;
  if (kind === 'strike' || kind === 'fire') chargeEquippedWeapon(kind);
  if (kind === 'door' && info.element) info.cost = info.cost || 15;
  if (kind === 'bridge') {
    demoSilverCap();
    const pts = info.points
      .map((pt) => ({ x: clamp(pt.x + S.camX, 8, WORLD.width - 8), y: clamp(pt.y, 150, WORLD.floorY) }))
      .sort((a, b) => a.x - b.x);
    const x0 = pts[0].x, x1 = pts[pts.length - 1].x;
    let top = Infinity;
    for (const pt of pts) top = Math.min(top, pt.y);
    S.bridges.push({
      x: x0, w: Math.max(8, x1 - x0), y: top, pts,
      life: INK.bridgeLife * boost, maxLife: INK.bridgeLife * boost,
      age: 0, crossed: false, gold: cast.gold,
    });
    const cx = (x0 + x1) / 2;
    spawnRing(cx, top, INKS.env.glow, 14, 72);
    spawnBurst(cx, top, INKS.env.color, 12, 170);
    addShake(2.2);
    sfx('bridge');
  } else if (kind === 'wall') {
    demoSilverCap();
    const pts = info.points.map((pt) => ({ x: clamp(pt.x + S.camX, 6, WORLD.width - 6), y: clamp(pt.y, 150, WORLD.floorY) }));
    let minY = Infinity, maxY = -Infinity, midX = 0;
    for (const pt of pts) {
      minY = Math.min(minY, pt.y);
      maxY = Math.max(maxY, pt.y);
      midX += pt.x;
    }
    midX /= pts.length;
    S.walls.push({
      id: S.nextId++, x: midX, y1: minY, y2: maxY, h: maxY - minY, w: 20, pts,
      hits: INK.wallHits, life: INK.wallLife * boost, maxLife: INK.wallLife * boost,
      age: 0, hitFlash: 0, gold: cast.gold,
    });
    spawnRing(midX, (minY + maxY) / 2, INKS.env.glow, 16, 78);
    spawnBurst(midX, (minY + maxY) / 2, INKS.env.color, 10, 160);
    addShake(2.4);
    sfx('wall');
  } else if (kind === 'shield') {
    const cx = p.x - S.camX, cy = p.y - 46;
    const demoShield = stageCastDemo();
    if (demoShield) {
      const dur = typeof DEMO_TUNING !== 'undefined' && Number.isFinite(DEMO_TUNING.underwaterShieldDuration)
        ? DEMO_TUNING.underwaterShieldDuration : INK.shieldLife;
      p.shieldT = dur * boost;
      p.shieldInk = 'self';
      p.shieldBubble = true;
    } else {
      p.shieldT = INK.shieldLife * boost;
      p.shieldInk = 'magic';
      p.shieldBubble = false;
    }
    p.shieldHits = INK.shieldHits;
    p.shieldShape = info.points.map((pt) => ({ dx: pt.x - cx, dy: pt.y - cy }));
    p.shieldGold = cast.gold;
    const shieldGlow = cast.gold ? INKS.env.glow : (demoShield ? INKS.self.glow : INKS.magic.glow);
    spawnRing(p.x, p.y - 46, shieldGlow, 18, 92);
    spawnBurst(p.x, p.y - 46, demoShield ? INKS.self.color : INKS.magic.glow, 12, 180);
    if (demoShield) spawnRing(p.x, p.y - 46, '#38bdf8', 22, 72);
    sfx('shield');
  } else if (kind === 'heal') {
    const before = p.hp;
    p.hp = Math.min(HERO.maxHp, p.hp + HERO.maxHp * SELF.healShare);
    spawnDamageText(p.x, p.y - 96, `+${Math.round(p.hp - before)} صحة`, INKS.self.glow);
    spawnRing(p.x, p.y - 46, INKS.self.glow, 14, 70);
    spawnBurst(p.x, p.y - 46, INKS.self.color, 12, 170);
    sfx('pickup');
  } else if (kind === 'power') {
    // Refresh the time; a second drawing never adds a second stack.
    S.buffs.power = SELF.powerTime;
    spawnDamageText(p.x, p.y - 96, `قوة ${SELF.powerTime}ث`, INKS.self.glow);
    spawnRing(p.x, p.y - 46, INKS.self.glow, 14, 70);
    spawnBurst(p.x, p.y - 46, INKS.self.color, 12, 170);
    sfx('slash');
  } else if (kind === 'sword' || kind === 'glider' || kind === 'wind' || kind === 'shadow'
    || kind === 'door' || kind === 'direction' || kind === 'stealth') {
    activateDictionaryCast(kind, info, p);
  } else if (kind === 'order') {
    activateOrderCast(info, cast, p);
  } else if (kind === 'bow' || kind === 'bowStorm' || kind === 'bowBurn' || kind === 'bowCoil' || kind === 'hook' || kind === 'spring' || kind === 'fire') {
    activateToolCast(kind, info, cast, p, boost);
  } else if (kind === 'slash') {
    const x1 = (info.x1 !== undefined ? info.x1 : info.x - 70) + S.camX;
    const y1 = info.y1 !== undefined ? info.y1 : info.y + 50;
    const x2 = (info.x2 !== undefined ? info.x2 : info.x + 70) + S.camX;
    const y2 = info.y2 !== undefined ? info.y2 : info.y - 50;
    const damage = Math.round(INK.slashDamage * boost);
    S.slashes.push({ x1, y1, x2, y2, life: 0.34, maxLife: 0.34, gold: cast.gold });
    let hits = 0;
    for (const e of S.enemies) {
      if (e.state === 'dead' || e.gone) continue;
      const type = ENEMY_TYPES[e.type];
      if (pointToSegmentDist(e.x, e.y - type.height * 0.55, x1, y1, x2, y2) <= 44) {
        damageEnemy(e, damage, x2 >= x1 ? 1 : -1, { special: true, knockback: 290, launch: 200, sourceX: p.x, ink: 'magic' });
        hits++;
      }
    }
    for (const c of S.crates) {
      if (!c.dead && pointToSegmentDist(c.x, c.y - CRATE_SIZE / 2, x1, y1, x2, y2) <= 36) {
        damageCrate(c, x2 >= x1 ? 1 : -1);
        hits++;
      }
    }
    for (const pr of S.projectiles) {
      if (!pr.dead && !pr.fromHero && pointToSegmentDist(pr.x, pr.y, x1, y1, x2, y2) <= 28) {
        destroyProjectile(pr, true);
        hits++;
      }
    }
    for (const w of S.waves) {
      if (!w.dead && pointToSegmentDist(w.x, WORLD.floorY - 20, x1, y1, x2, y2) <= 36) {
        w.dead = true;
        spawnBurst(w.x, WORLD.floorY - 20, '#38bdf8', 10, 240);
        hits++;
      }
    }
    for (const rope of S.ropes) {
      if (!rope || rope.falling || rope.landed) continue;
      if (slashCutsRope(x1, y1, x2, y2, rope) && cutRope(rope)) hits++;
    }
    if (hits > 0) {
      S.powerHits += hits;
      addFocus(5);
      registerCombo(hits);
      S.impactFlash = Math.max(S.impactFlash, 0.25);
    }
    addShake(hits > 0 ? 5.5 : 2.5);
    sfx('slash');
  } else if (kind === 'rock') {
    const areaT = clamp01((info.area - DRAW.rockMinArea) / Math.max(1, DRAW.rockMaxArea - DRAW.rockMinArea));
    const baseDamage = DRAW.rockDamageMin + (DRAW.rockDamageMax - DRAW.rockDamageMin) * areaT;
    const r = clamp(info.perimeter / (Math.PI * 2), DRAW.rockRadiusMin, DRAW.rockRadiusMax);
    S.rocks.push({
      x: info.x + S.camX, y: Math.max(40, info.y - 170), vy: 0, r,
      damage: Math.round(baseDamage * boost), gold: cast.gold, spin: 0, hitSet: [], dead: false,
    });
    spawnRing(info.x + S.camX, info.y, cast.gold ? INKS.env.glow : INKS.magic.glow, 12, 60);
    addShake(2);
    sfx('rock');
  } else {
    const wx = info.x + S.camX;
    const damage = Math.round(INK.strikeDamage * boost);
    const chain = Math.round(INK.chainDamage * boost);
    const bolt = { x: wx, y: info.y, life: 0.52, maxLife: 0.52, seed: fxRand() * 10, chains: [] };
    zapElements(wx, info.y, 110);
    const hitList = [];
    for (const e of S.enemies) {
      if (e.state === 'dead' || e.gone) continue;
      const type = ENEMY_TYPES[e.type];
      if (Math.hypot(e.x - wx, e.y - type.height * 0.55 - info.y) <= 138) {
        damageEnemy(e, damage, e.x >= p.x ? 1 : -1, { special: true, knockback: 320, launch: 230, ink: 'magic' });
        hitList.push(e);
      }
    }
    const waterHits = applyWaterShock(wx, info.y, damage, hitList);
    if (waterHits > 0) {
      S.powerHits += waterHits;
      registerCombo(waterHits);
      S.impactFlash = Math.max(S.impactFlash, 0.3);
    }
    if (hitList.length > 0) {
      const origin = hitList[0];
      const originY = origin.y - ENEMY_TYPES[origin.type].height * 0.55;
      let chained = 0;
      for (const other of S.enemies) {
        if (chained >= 2 || other.state === 'dead' || other.gone || hitList.includes(other)) continue;
        const oy = other.y - ENEMY_TYPES[other.type].height * 0.55;
        if (Math.hypot(other.x - origin.x, oy - originY) <= 220) {
          bolt.chains.push({ x1: origin.x, y1: originY, x2: other.x, y2: oy, seed: fxRand() * 10 });
          damageEnemy(other, chain, other.x >= origin.x ? 1 : -1, { special: true, knockback: 260, launch: 180, ink: 'magic' });
          hitList.push(other);
          chained++;
        }
      }
    }
    S.bolts.push(bolt);
    for (const c of S.crates) {
      if (!c.dead && Math.hypot(c.x - wx, c.y - CRATE_SIZE / 2 - info.y) <= 95) damageCrate(c, c.x >= p.x ? 1 : -1);
    }
    for (const pr of S.projectiles) {
      if (!pr.dead && !pr.fromHero && Math.hypot(pr.x - wx, pr.y - info.y) <= 120) destroyProjectile(pr, true);
    }
    for (const w of S.waves) if (!w.dead && Math.abs(w.x - wx) <= 128) w.dead = true;
    if (hitList.length > 0) {
      addFocus(6);
      S.powerHits += hitList.length;
      registerCombo(hitList.length);
      S.impactFlash = Math.max(S.impactFlash, 0.3);
      spawnStain(wx, WORLD.floorY, inkRgba('magic', 0.55), 24);
    }
    spawnBurst(wx, info.y, INKS.magic.glow, 16, 280);
    spawnRing(wx, info.y, cast.gold ? INKS.env.glow : INKS.magic.glow, 14, 98);
    addShake(hitList.length > 0 ? 6 : 3.5);
    sfx('strike');
  }
}

// Height of a drawn surface at x, interpolated between the drawn points.
function bridgeYAt(b, x) {
  const pts = b.pts;
  if (!pts || pts.length < 2) return b.y;
  const first = pts[0], last = pts[pts.length - 1];
  if (x <= first.x) return first.y;
  if (x >= last.x) return last.y;
  for (let i = 1; i < pts.length; i++) {
    if (x <= pts[i].x) {
      const a = pts[i - 1], c = pts[i];
      const dx = c.x - a.x;
      const t = dx === 0 ? 0 : (x - a.x) / dx;
      return a.y + (c.y - a.y) * t;
    }
  }
  return last.y;
}

function polylineDist(pts, x, y) {
  let best = Infinity;
  if (!pts) return best;
  for (let i = 1; i < pts.length; i++) {
    best = Math.min(best, pointToSegmentDist(x, y, pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y));
  }
  return best;
}

function updateRocks(dt) {
  for (const r of S.rocks) {
    if (r.dead) continue;
    r.vy += DRAW.rockGravity * dt;
    r.y += r.vy * dt;
    r.spin += dt * 4.2;
    for (const c of S.crates) {
      if (c.dead) continue;
      if (Math.abs(c.x - r.x) < r.r + 18 && Math.abs((c.y - CRATE_SIZE / 2) - r.y) < r.r + 18) {
        damageCrate(c, r.x >= c.x ? 1 : -1);
        if (!c.dead) damageCrate(c, r.x >= c.x ? 1 : -1);
        r.vy *= 0.45;
      }
    }
    for (const e of S.enemies) {
      if (e.gone || e.state === 'dead' || r.hitSet.includes(e.id)) continue;
      const ey = e.y - ENEMY_TYPES[e.type].height * 0.5;
      if (Math.hypot(e.x - r.x, ey - r.y) < r.r + 22) {
        damageEnemy(e, r.damage, r.x >= e.x ? 1 : -1, { special: true, knockback: 280, launch: 200, fromRock: true, gold: r.gold, sourceX: r.x, ink: 'magic' });
        r.hitSet.push(e.id);
      }
    }
    if (isOverGround(r.x) && r.y >= WORLD.floorY - r.r) {
      r.y = WORLD.floorY - r.r;
      r.dead = true;
      onRockLanded(r);
      addShake(FEEL.shake.heavy);
      S.hitStop = Math.max(S.hitStop, FEEL.hitStop.heavy);
      spawnBurst(r.x, r.y, r.gold ? INKS.env.glow : INKS.magic.color, 16, 260);
      spawnBurst(r.x, r.y, INKS.self.color, 8, 180);
      spawnRing(r.x, WORLD.floorY, r.gold ? INKS.env.color : INKS.magic.glow, 12, 84);
      spawnStain(r.x, WORLD.floorY, 'rgba(28,25,23,0.5)', 28);
    } else if (r.y > WORLD.killY) {
      r.dead = true;
    }
  }
  S.rocks = S.rocks.filter((r) => !r.dead);
}

function updateDraws(dt) {
  // Each ink fills on its own counter. Locked inks and the black ink never
  // refill with time.
  if (S.inkLock) {
    S.inkLock.t -= dt;
    if (S.inkLock.t <= 0) S.inkLock = null;
  }
  for (const id of INK_ORDER) {
    if (!inkIsUnlocked(id) || INKS[id].refill === false) continue;
    if (S.inkLock && S.inkLock.ink === id) continue;
    addInk(id, inkFillRate(inkAmount(id)) * dt);
  }
  // The ink runs along the line, then the shape becomes real.
  for (const cast of S.casts) cast.age += dt;
  const ready = S.casts.filter((c) => c.age >= c.settle);
  S.casts = S.casts.filter((c) => c.age < c.settle);
  for (const cast of ready) activateCast(cast);
  for (const b of S.bridges) { b.life -= dt; b.age = (b.age || 0) + dt; }
  S.bridges = S.bridges.filter((b) => b.life > 0);
  for (const wl of S.walls) {
    wl.life -= dt;
    wl.age = (wl.age || 0) + dt;
    if (wl.hitFlash > 0) wl.hitFlash = Math.max(0, wl.hitFlash - dt);
  }
  S.walls = S.walls.filter((wl) => wl.life > 0 && wl.hits > 0);
  for (const sl of S.slashes) sl.life -= dt;
  S.slashes = S.slashes.filter((sl) => sl.life > 0);
  for (const bolt of S.bolts) bolt.life -= dt;
  S.bolts = S.bolts.filter((bolt) => bolt.life > 0);
  updateRocks(dt);
  updateBows(dt);
  updateArrows(dt);
  updateSprings(dt);
  updateFires(dt);
  updateOrder(dt);
  updateElements(dt);
  const p = S.hero;
  updateDictionaryEffects(dt, p);
  if (S.hookLine) {
    if (p) { S.hookLine.x1 = p.x; S.hookLine.y1 = p.y - 46; }
    S.hookLine.life -= dt;
    if (S.hookLine.life <= 0) S.hookLine = null;
  }
  if (p && p.state !== 'dead') {
    p.shieldT = Math.max(0, p.shieldT - dt);
    if (p.shieldT > 0 && p.shieldInk === 'self' && stageCastDemo()) {
      // Demo: the black-ink bubble holds the breath underwater; its own drain
      // comes from DEMO_TUNING.underwaterShieldDrain (0 = full duration).
      const drain = typeof DEMO_TUNING !== 'undefined' && Number.isFinite(DEMO_TUNING.underwaterShieldDrain)
        ? DEMO_TUNING.underwaterShieldDrain : 0;
      if (drain > 0 && typeof heroWaterPool === 'function' && heroWaterPool(p)) {
        p.shieldT = Math.max(0, p.shieldT - drain * dt);
      }
    }
    if (p.shieldT <= 0) p.shieldHits = 0;
    p.jumpHoldT = Math.max(0, p.jumpHoldT - dt);
  }
}

// ---------- surface helpers for AI & physics ----------
function hasSupportAt(x, feetY) {
  if (Math.abs(feetY - WORLD.floorY) < 5) {
    for (const seg of GROUND) if (x >= seg.x1 && x <= seg.x2) return true;
  }
  for (const pl of PLATFORMS) if (x >= pl.x && x <= pl.x + pl.w && Math.abs(feetY - pl.y) < 5) return true;
  for (const mv of S.moversPos) if (x >= mv.x1 && x <= mv.x2 && Math.abs(feetY - mv.y) < 5) return true;
  for (const b of S.bridges) if (x >= b.x && x <= b.x + b.w && Math.abs(feetY - bridgeYAt(b, x)) < 5) return true;
  return false;
}

function getAllSurfaces() {
  const list = [];
  for (const pl of PLATFORMS) list.push({ x1: pl.x, x2: pl.x + pl.w, y: pl.y, type: 'plat' });
  for (const mv of S.moversPos) list.push({ x1: mv.x1, x2: mv.x2, y: mv.y, type: 'mover' });
  for (const b of S.bridges) list.push({ x1: b.x, x2: b.x + b.w, y: bridgeYAt(b, (b.x + b.x + b.w) / 2), type: 'bridge' });
  return list;
}

function setHeroIntent(p, mode, icon) {
  if (p.aiMode !== mode) {
    p.aiMode = mode;
    if (icon) {
      p.intentIcon = icon;
      p.intentIconT = 0.95;
    }
  }
}

