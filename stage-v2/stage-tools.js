'use strict';

// Tool ink (task 12): bow and its combinations, hook, spring and fire.
// The gestures live in gestures.js; this file turns a cast into a live effect
// and updates it. Plain script: globals are shared.

function comboOf(result) {
  for (const combo of COMBOS) if (combo.result === result) return combo;
  return null;
}

// Called from activateCast for every tool drawing.
function activateToolCast(kind, info, cast, p, boost) {
  if (kind === 'bow' || kind === 'bowStorm' || kind === 'bowBurn' || kind === 'bowCoil') {
    S.bows.push({
      x: info.x + S.camX, y: info.y, life: TOOL.bowLife, shots: TOOL.bowShots,
      timer: 0, kind, gold: Boolean(cast.gold),
    });
    spawnRing(info.x + S.camX, info.y, INKS.tool.glow, 12, 70);
    spawnBurst(info.x + S.camX, info.y, INKS.tool.color, 10, 170);
    sfx('gold');
  } else if (kind === 'hook') {
    const tx = info.x + S.camX;
    const ty = info.y;
    const dx = tx - p.x, dy = ty - p.y;
    const d = Math.max(1, Math.hypot(dx, dy));
    S.hookLine = { x1: p.x, y1: p.y - 46, x2: tx, y2: ty, life: TOOL.hookLine };
    p.vx = (dx / d) * TOOL.hookPullSpeed;
    p.vy = Math.min(0, (dy / d) * TOOL.hookPullSpeed);
    p.onGround = false; p.groundMover = null; p.groundOneWay = null;
    p.jumpHoldT = 0; p.invuln = Math.max(p.invuln, 0.2);
    let hits = 0;
    for (const e of S.enemies) {
      if (e.state === 'dead' || e.gone) continue;
      const type = ENEMY_TYPES[e.type];
      if (Math.hypot(e.x - tx, e.y - type.height * 0.55 - ty) <= TOOL.hookRadius) {
        damageEnemy(e, TOOL.hookDamage * boost, e.x >= p.x ? 1 : -1, { knockback: 240, launch: 160, sourceX: p.x, ink: 'tool' });
        hits++;
      }
    }
    if (hits) { S.powerHits += hits; registerCombo(hits); }
    spawnRing(tx, ty, INKS.tool.glow, 12, 80);
    addShake(3);
    sfx('dash');
  } else if (kind === 'spring') {
    S.springs.push({
      x: info.x + S.camX, y: clamp(info.y, 120, WORLD.floorY),
      r: TOOL.springRadius, life: TOOL.springLife, cool: 0,
    });
    spawnRing(info.x + S.camX, info.y, INKS.tool.glow, 12, 60);
    spawnBurst(info.x + S.camX, info.y, INKS.tool.color, 10, 150);
    sfx('bridge');
  } else if (kind === 'fire') {
    S.fires.push({
      x: info.x + S.camX, y: clamp(info.y, 150, WORLD.floorY),
      r: TOOL.fireRadius, life: TOOL.fireLife, maxLife: TOOL.fireLife, tick: 0,
    });
    spawnRing(info.x + S.camX, info.y, INKS.magic.glow, 14, 90);
    spawnBurst(info.x + S.camX, info.y, INKS.magic.color, 16, 220);
    sfx('hitHeavy');
  }
}

function nearestEnemyAhead(x, y, dir) {
  let best = null, bestD = Infinity;
  for (const e of S.enemies) {
    if (e.state === 'dead' || e.gone) continue;
    const ahead = (e.x - x) * dir;
    if (ahead < -40) continue;
    const type = ENEMY_TYPES[e.type];
    const d = Math.hypot(e.x - x, e.y - type.height * 0.55 - y);
    if (d < 760 && d < bestD) { bestD = d; best = e; }
  }
  return best;
}

function fireArrow(bow) {
  const combo = comboOf(bow.kind);
  const dir = S.hero ? S.hero.facing : 1;
  const target = nearestEnemyAhead(bow.x, bow.y, dir);
  let angle = target
    ? Math.atan2(target.y - ENEMY_TYPES[target.type].height * 0.55 - bow.y, target.x - bow.x)
    : (dir >= 0 ? 0 : Math.PI);
  if (Math.cos(angle) * dir < -0.2) angle = dir >= 0 ? 0 : Math.PI;
  S.arrows.push({
    x: bow.x, y: bow.y, vx: Math.cos(angle) * TOOL.arrowSpeed, vy: Math.sin(angle) * TOOL.arrowSpeed,
    damage: TOOL.arrowDamage * (combo && combo.damageMul ? combo.damageMul : 1) * (bow.gold ? DRAW.goldBoost : 1),
    pierce: combo && combo.pierce ? combo.pierce : TOOL.arrowPierce,
    chain: combo && combo.chain ? combo.chain : 0, chainDamage: combo && combo.chainDamage ? combo.chainDamage : 0,
    burn: Boolean(combo && combo.burn) || (typeof reactionThen === 'function' && reactionThen({ weapon: 'bow', spell: combo ? combo.modifier : 'none' }) === 'burning'),
    life: TOOL.arrowLife, hit: [], dead: false,
  });
  sfx('slash');
}

function updateBows(dt) {
  for (const bow of S.bows) {
    bow.life -= dt;
    bow.timer -= dt;
    if (bow.shots > 0 && bow.timer <= 0) {
      fireArrow(bow);
      bow.shots -= 1;
      bow.timer = TOOL.bowInterval;
    }
  }
  S.bows = S.bows.filter((bow) => bow.life > 0 && bow.shots > 0);
}

function updateArrows(dt) {
  for (const a of S.arrows) {
    if (a.dead) continue;
    a.life -= dt;
    a.x += a.vx * dt;
    a.y += a.vy * dt;
    if (a.life <= 0 || a.x < 0 || a.x > WORLD.width || a.y < 20 || a.y > WORLD.killY) { a.dead = true; continue; }
    // A burning arrow sets dry bushes alight where it passes (task 20).
    if (a.burn) igniteElements(a.x, a.y, TOOL.arrowRadius);
    if (projectileHitsElement(a.x, a.y, TOOL.arrowRadius, 'arrow')) { a.dead = true; continue; }
    for (const e of S.enemies) {
      if (e.gone || e.state === 'dead' || a.hit.includes(e.id)) continue;
      const type = ENEMY_TYPES[e.type];
      const ey = e.y - type.height * 0.55;
      if (Math.hypot(e.x - a.x, ey - a.y) > TOOL.arrowRadius) continue;
      damageEnemy(e, Math.round(a.damage), a.vx >= 0 ? 1 : -1, { knockback: 220, launch: 140, sourceX: a.x, ink: 'tool' });
      a.hit.push(e.id);
      if (a.chain > 0) {
        let next = null, bestD = Infinity;
        for (const other of S.enemies) {
          if (other.gone || other.state === 'dead' || a.hit.includes(other.id)) continue;
          const d = Math.hypot(other.x - e.x, other.y - e.y);
          if (d < 240 && d < bestD) { bestD = d; next = other; }
        }
        if (next) {
          S.bolts.push({
            x: next.x, y: next.y - 40, life: 0.3, maxLife: 0.3, seed: fxRand() * 10,
            chains: [{ x1: e.x, y1: ey, x2: next.x, y2: next.y - 40, seed: fxRand() * 10 }],
          });
          damageEnemy(next, Math.round(a.chainDamage), next.x >= e.x ? 1 : -1, { knockback: 180, launch: 120, ink: 'tool' });
          a.hit.push(next.id);
        }
        a.chain -= 1;
      }
      spawnBurst(a.x, a.y, a.burn ? INKS.magic.glow : INKS.tool.glow, 8, 180);
      if (a.pierce > 0) a.pierce -= 1; else a.dead = true;
      break;
    }
  }
  S.arrows = S.arrows.filter((a) => !a.dead);
}

function updateSprings(dt) {
  const p = S.hero;
  for (const sp of S.springs) {
    sp.life -= dt;
    sp.cool = Math.max(0, sp.cool - dt);
    if (!p || p.state === 'dead' || sp.cool > 0) continue;
    if (Math.abs(p.x - sp.x) > sp.r) continue;
    if (Math.abs(p.y - sp.y) > 30 || p.vy < 0) continue;
    p.vy = -TOOL.springLaunch;
    p.onGround = false; p.groundMover = null; p.groundOneWay = null;
    p.jumpHoldT = 0;
    sp.cool = 0.45;
    spawnRing(sp.x, sp.y - 6, INKS.tool.glow, 12, 90);
    spawnBurst(sp.x, sp.y - 8, INKS.tool.color, 10, 180);
    addShake(3);
    sfx('jump');
  }
  S.springs = S.springs.filter((sp) => sp.life > 0);
}

function updateFires(dt) {
  for (const fire of S.fires) {
    fire.life -= dt;
    fire.tick -= dt;
    igniteElements(fire.x, fire.y, fire.r);
    if (fire.tick > 0) continue;
    fire.tick = TOOL.fireTick;
    for (const e of S.enemies) {
      if (e.gone || e.state === 'dead') continue;
      const type = ENEMY_TYPES[e.type];
      if (Math.hypot(e.x - fire.x, e.y - type.height * 0.5 - fire.y) > fire.r) continue;
      damageEnemy(e, Math.round(TOOL.fireDps * TOOL.fireTick), e.x >= fire.x ? 1 : -1, { knockback: 40, launch: 0, sourceX: fire.x, ink: 'magic' });
    }
  }
  S.fires = S.fires.filter((fire) => fire.life > 0);
}

// ---------- command ink (task 13) ----------
// The line marks an enemy first, then an element, then a point to walk to.
function activateOrderCast(info, cast, p) {
  // The order points at the end of the line, not at its middle.
  const tx = (info.x2 !== undefined ? info.x2 : info.x) + S.camX;
  const ty = info.y2 !== undefined ? info.y2 : info.y;
  const order = { mode: 'move', x: tx, y: ty, life: COMMAND.life, targetId: null, mark: null };
  let best = null, bestD = COMMAND.reach;
  for (const e of S.enemies) {
    if (e.gone || e.state === 'dead') continue;
    const type = ENEMY_TYPES[e.type];
    const ey = e.y - type.height * 0.55;
    const d = Math.hypot(e.x - tx, ey - ty);
    if (d < bestD) { bestD = d; best = e; }
  }
  if (best) {
    const type = ENEMY_TYPES[best.type];
    order.mode = 'attack';
    order.targetId = best.id;
    order.mark = { x: best.x, y: best.y - type.height * 0.95, kind: 'enemy' };
    S.toast = { text: `أمر: هجوم على ${type.name}`, t: 0 };
    spawnRing(best.x, best.y - type.height * 0.55, '#ef4444', 12, 60);
    sfx('parry');
  } else {
    const door = S.doors.find((d) => Math.hypot(d.x - tx, WORLD.floorY - 60 - ty) < COMMAND.reach + 24);
    const rope = S.ropes.find((r) => !r.falling && !r.landed && Math.abs(r.x - tx) < COMMAND.reach + 10 && ty > r.ropeTop);
    const crate = S.crates.find((c) => !c.dead && Math.abs(c.x - tx) < COMMAND.reach && Math.abs(c.y - CRATE_SIZE / 2 - ty) < COMMAND.reach);
    if (door && !door.open) {
      door.open = true;
      order.mark = { x: door.x, y: WORLD.floorY - 70, kind: 'door' };
      S.toast = { text: 'أمر: فتح الباب', t: 0 };
      sfx('gate');
    } else if (rope) {
      cutRope(rope);
      order.mark = { x: rope.x, y: rope.y - rope.r, kind: 'rope' };
      S.toast = { text: 'أمر: قطع الحبل', t: 0 };
      sfx('slash');
    } else if (crate) {
      damageCrate(crate, crate.x >= p.x ? 1 : -1);
      order.mark = { x: crate.x, y: crate.y - CRATE_SIZE, kind: 'crate' };
      S.toast = { text: 'أمر: ضرب الصندوق', t: 0 };
      sfx('crate');
    } else {
      order.mark = { x: tx, y: ty, kind: 'point' };
      S.toast = { text: 'أمر: توجّه إلى العلامة', t: 0 };
      sfx('checkpoint');
    }
  }
  S.order = order;
  addShake(1.6);
}

function updateOrder(dt) {
  const order = S.order;
  if (!order) return;
  order.life -= dt;
  if (order.life <= 0) { S.order = null; return; }
  if (order.mode === 'attack') {
    const target = S.enemies.find((e) => e.id === order.targetId && e.state !== 'dead' && !e.gone);
    if (!target) { S.order = null; return; }
    const type = ENEMY_TYPES[target.type];
    order.mark.x = target.x;
    order.mark.y = target.y - type.height * 0.95;
  } else if (order.mode === 'move') {
    const p = S.hero;
    if (!p) return;
    if (Math.abs(order.x - p.x) <= COMMAND.arrive) {
      S.command = 'stop';
      S.order = null;
      updateCommandUi();
      return;
    }
    S.command = order.x > p.x ? 'forward' : 'back';
  }
}
