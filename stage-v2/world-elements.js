'use strict';

// World elements (task 15). Ten data-driven pieces of the level, all wired to
// the task 11 events: a zap generator, a flammable bush, a hang point, a lever,
// a lamp, a gear that a rock jams, a collapsing bridge, a far target, a moving
// platform and a dark zone.

const ELEMENT_TYPES = Object.freeze([
  'generator', 'flammable', 'hang', 'lever', 'lamp', 'gear', 'bridge', 'target', 'mover', 'dark',
]);

const ELEMENT = Object.freeze({
  touch: 30, leverCooldown: 0.8, lampRadius: 190,
  burnLife: 4, burnDps: 10, burnRadius: 58, burnSpread: 96,
  bridgeDelay: 0.75, bridgeW: 180,
  gearJamRadius: 34,
  targetRadius: 34,
});

function elementById(id) {
  return (S.elements || []).find((el) => el.id === id) || null;
}

function elementState(id) {
  const el = elementById(id);
  return el ? Boolean(el.on) : false;
}

// Build the runtime elements from the level file. Ropes for hang points are
// added to S.ropes so the existing cut and drop code works unchanged.
function setupElements() {
  const list = (typeof ELEMENTS !== 'undefined' ? ELEMENTS : []).map((def, i) => {
    const el = {
      id: def.id || `element-${i + 1}`, type: def.type,
      x: def.x, y: def.y === undefined ? WORLD.floorY : def.y,
      w: def.w === undefined ? ELEMENT.bridgeW : def.w,
      on: def.on === true, toggled: false,
      do: Array.isArray(def.do) ? def.do : [],
      burnT: 0, burning: false, collapsed: false, collapseT: 0,
      jammed: false, spin: 0, flash: 0, fired: false,
      target: def.target || null, label: def.label || '',
      index: def.index || 0, ropeId: def.ropeId || null,
    };
    return el;
  });
  S.elements = list;
  attachElementRopes();
  return list;
}

// Ropes of the hang points live in S.ropes so the cut code works; a rope reset
// must attach them again.
function attachElementRopes() {
  for (const el of S.elements || []) {
    if (el.type !== 'hang') continue;
    if (S.ropes.some((r) => r.elementId === el.id)) continue;
    {
      const rope = {
        id: 1000 + (S.ropes.length + 1), x: el.x, ropeTop: el.y, y: WORLD.floorY - 130,
        startY: WORLD.floorY - 130, r: 28, damage: el.damage || 55, vy: 0,
        falling: false, landed: false, flash: 0, elementId: el.id,
      };
      el.y = rope.ropeTop;
      S.ropes.push(rope);
      el.ropeId = rope.id;
    }
  }
}

function runElementActions(el) {
  if (el.do.length && typeof runStageActions === 'function') runStageActions(el.do);
}

function setElement(id, on) {
  const el = elementById(id);
  if (!el) return false;
  el.on = Boolean(on);
  el.flash = 0.3;
  if (el.on) runElementActions(el);
  if (typeof S !== 'undefined' && S) S.eventKeys.push(`element:${el.id}`);
  return true;
}

// ---------- where each element listens ----------
function zapElements(x, y, radius) {
  for (const el of S.elements) {
    if (el.type === 'generator' && !el.on) {
      if (Math.hypot(el.x - x, el.y - 30 - y) < radius) {
        setElement(el.id, true);
        S.toast = { text: 'المولد يعمل', t: 0 };
        spawnRing(el.x, el.y - 30, '#facc15', 18, 110);
        sfx('gold');
      }
    } else if (el.type === 'gear' && el.jammed) {
      if (Math.hypot(el.x - x, el.y - 30 - y) < radius) {
        el.jammed = false;
        S.toast = { text: 'الترس يعود للدوران', t: 0 };
        spawnBurst(el.x, el.y - 30, '#94a3b8', 10, 200);
        sfx('parry');
      }
    } else if (el.type === 'flammable' && !el.burning) {
      if (Math.hypot(el.x - x, el.y - 20 - y) < radius) igniteElement(el);
    }
  }
}

function igniteElement(el) {
  if (el.burning || el.collapsed) return;
  el.burning = true;
  el.burnT = ELEMENT.burnLife;
  el.flash = 0.3;
  spawnBurst(el.x, el.y - 26, '#f97316', 14, 220);
  spawnRing(el.x, el.y - 20, '#fb923c', 12, 70);
  sfx('hitHeavy');
}

function igniteElements(x, y, radius) {
  for (const el of S.elements) {
    if (el.type !== 'flammable') continue;
    if (Math.hypot(el.x - x, el.y - 22 - y) < radius + 30) igniteElement(el);
  }
}

// Arrows and rocks can hit a far target, a generator or a fuse.
function projectileHitsElement(x, y, radius, source) {
  for (const el of S.elements) {
    if (el.type === 'target') {
      if (Math.hypot(el.x - x, el.y - y) < Math.max(radius, ELEMENT.targetRadius)) {
        hitTarget(el, source);
        return true;
      }
    } else if (el.type === 'generator' && !el.on) {
      if (Math.hypot(el.x - x, el.y - 30 - y) < Math.max(radius, ELEMENT.targetRadius)) {
        setElement(el.id, true);
        return true;
      }
    } else if (el.type === 'gear' && !el.jammed) {
      if (Math.hypot(el.x - x, el.y - 30 - y) < ELEMENT.gearJamRadius) {
        el.jammed = true;
        el.flash = 0.35;
        S.toast = { text: 'صخرة عصّرت الترس', t: 0 };
        spawnBurst(el.x, el.y - 30, '#57534e', 12, 230);
        addShake(4);
        sfx('crate');
        return true;
      }
    } else if (el.type === 'flammable' && !el.burning) {
      if (Math.hypot(el.x - x, el.y - 22 - y) < ELEMENT.targetRadius) { igniteElement(el); return true; }
    }
  }
  return false;
}

function hitTarget(el, source) {
  el.flash = 0.4;
  el.fired = true;
  spawnRing(el.x, el.y, '#fbbf24', 16, 90);
  spawnBurst(el.x, el.y, '#fde68a', 10, 200);
  sfx('parry');
  S.eventKeys.push(`target:${el.id}`);
  if (el.target) {
    const door = S.doors.find((d) => d.id === el.target);
    if (door) { door.open = true; S.toast = { text: 'أصبت الهدف، فُتح الباب', t: 0 }; }
  }
  runElementActions(el);
  void source;
}

// ---------- the per-frame update ----------
function updateElements(dt) {
  if (!S.elements || !S.elements.length) return;
  const p = S.hero;
  for (const el of S.elements) {
    if (el.flash > 0) el.flash = Math.max(0, el.flash - dt);
    if (el.type === 'flammable' && el.burning) {
      el.burnT -= dt;
      const tick = Math.floor(el.burnT / 0.5);
      if (tick !== el.burnTick) {
        el.burnTick = tick;
        for (const e of S.enemies) {
          if (e.gone || e.state === 'dead') continue;
          if (Math.hypot(e.x - el.x, e.y - 30 - el.y) < ELEMENT.burnRadius) {
            damageEnemy(e, Math.round(ELEMENT.burnDps * 0.5), e.x >= el.x ? 1 : -1, { ink: 'env', knockback: 60, launch: 0 });
          }
        }
        if (p && p.state !== 'dead' && Math.hypot(p.x - el.x, p.y - 40 - el.y) < ELEMENT.burnRadius) {
          hurtHero(Math.round(ELEMENT.burnDps * 0.4), p.x >= el.x ? 1 : -1, { shake: 4 });
        }
        for (const other of S.elements) {
          if (other === el || other.type !== 'flammable' || other.burning) continue;
          if (Math.hypot(other.x - el.x, other.y - el.y) < ELEMENT.burnSpread) igniteElement(other);
        }
      }
      if (el.burnT <= 0) { el.burning = false; el.collapsed = true; }
    }
    if (el.type === 'lever' && p && p.state !== 'dead' && el.flash <= 0) {
      if (Math.abs(p.x - el.x) < ELEMENT.touch && Math.abs(p.y - el.y) < 80) {
        el.on = !el.on;
        el.flash = ELEMENT.leverCooldown;
        el.toggled = true;
        S.eventKeys.push(`element:${el.id}`);
        S.toast = { text: el.on ? 'الرافعة مرفوعة' : 'الرافعة منخفضة', t: 0 };
        spawnRing(el.x, el.y - 20, '#fcd34d', 10, 60);
        sfx('checkpoint');
        runElementActions(el);
      }
    }
    if (el.type === 'gear') {
      const bound = S.moversPos[el.index];
      if (!el.jammed) el.spin += dt * 2.2;
      if (bound) bound.stopped = el.jammed || !el.on;
    }
    if (el.type === 'mover') {
      const mv = S.moversPos[el.index];
      if (mv) mv.stopped = !el.on;
    }
    if (el.type === 'bridge' && !el.collapsed) {
      if (p && p.onGround && p.groundOneWay === el) {
        el.collapseT += dt;
        if (el.collapseT >= ELEMENT.bridgeDelay) {
          el.collapsed = true;
          el.flash = 0.4;
          spawnDust(el.x, el.y - 2, 18, 0);
          addShake(6);
          S.toast = { text: 'الجسر ينهار!', t: 0 };
          sfx('slam');
        }
      }
    }
    if (el.type === 'hang' && el.ropeId) {
      const rope = S.ropes.find((r) => r.id === el.ropeId);
      if (rope && rope.landed && !el.on) {
        el.on = true;
        el.flash = 0.3;
        S.eventKeys.push(`element:${el.id}`);
        runElementActions(el);
      }
    }
  }
}

// Light from lamps, fires and the open gate. Hidden enemies use this too.
function lightAt(x, y) {
  for (const el of S.elements) {
    if (el.type === 'lamp' && el.on) {
      if (Math.hypot(el.x - x, el.y - 60 - y) < ELEMENT.lampRadius) return true;
    }
  }
  for (const fire of S.fires) {
    if (Math.hypot(fire.x - x, fire.y - y) < fire.r + 40) return true;
  }
  if (S.gateOpen && Math.abs(GATE.x - x) < 180) return true;
  return false;
}

function inDarkZone(x, y) {
  for (const el of S.elements) {
    if (el.type !== 'dark') continue;
    if (x >= el.x && x <= el.x + el.w && y >= el.y - 260) return true;
  }
  return false;
}
