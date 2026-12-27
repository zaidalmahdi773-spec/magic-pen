'use strict';

// Interactive level mechanics (task 04): water shock, heavy plates & doors,
// hanging weights and small helpers used by stage.js. Pure gameplay logic:
// no DOM, no canvas. Level 1 has empty prop lists, so nothing changes there.

const MECH = Object.freeze({
  waterShockHero: 12,
  waterShockLift: 60,
  doorW: 24,
  weightGravity: 1500,
  weightHitPad: 26,
});

function spawnPlates() {
  return PLATES.map((pl, i) => ({
    id: pl.id || `plate-${i + 1}`, x: pl.x, w: pl.w, door: pl.door,
    pressed: false, flash: 0,
  }));
}

function spawnDoors() {
  return DOORS.map((d) => ({
    id: d.id, x: d.x, top: d.top, w: d.w || MECH.doorW,
    open: false, openTime: -10,
  }));
}

function spawnRopes() {
  return ROPES.map((rp, i) => ({
    id: i + 1, x: rp.x, ropeTop: rp.ropeTop, y: rp.y, startY: rp.y,
    r: rp.r, damage: rp.damage, vy: 0,
    falling: false, landed: false, flash: 0,
  }));
}

function resetRopes() {
  S.ropes = spawnRopes();
}

// ---------- water ----------
function poolAt(x) {
  for (const pool of WATER) if (x >= pool.x1 && x <= pool.x2) return pool;
  return null;
}

function isHeroInWater(p) {
  return Boolean(p) && p.state !== 'dead' && p.onGround &&
    Math.abs(p.y - WORLD.floorY) < 5 && Boolean(poolAt(p.x));
}

function isEnemyInWater(e) {
  if (!e || e.type === 'flyer') return false;
  if (!(Math.abs(e.y - WORLD.floorY) < 6)) return false;
  return Boolean(poolAt(e.x));
}

// Shock centered inside a pool, low enough (y >= floorY - 60), hits every
// enemy in that water and the hero too when standing in it.
function applyWaterShock(wx, y, damage, hitList) {
  if (y < WORLD.floorY - MECH.waterShockLift) return 0;
  if (!poolAt(wx)) return 0;
  let extra = 0;
  for (const e of S.enemies) {
    if (e.gone || e.state === 'dead' || hitList.includes(e)) continue;
    if (!isEnemyInWater(e)) continue;
    damageEnemy(e, damage, e.x >= wx ? 1 : -1, { special: true, knockback: 320, launch: 230 });
    hitList.push(e);
    extra++;
    spawnRing(e.x, e.y - 6, '#38bdf8', 10, 56);
  }
  const p = S.hero;
  if (isHeroInWater(p)) {
    hurtHero(MECH.waterShockHero, p.x >= wx ? 1 : -1, { shake: 5 });
  }
  return extra;
}

// ---------- plates & doors ----------
function openDoor(door) {
  if (!door || door.open) return;
  door.open = true;
  door.openTime = S.time;
  spawnBurst(door.x, WORLD.floorY - 84, '#fbbf24', 18, 300);
  spawnRing(door.x, WORLD.floorY - 84, '#fbbf24', 16, 110);
  addShake(5);
  S.toast = { text: 'انفتح الباب!', t: 0 };
  sfx('gate');
}

function openDoorById(id) {
  for (const d of S.doors) if (d.id === id) openDoor(d);
}

function pressPlate(plate) {
  if (!plate || plate.pressed) return;
  plate.pressed = true;
  plate.flash = 0.55;
  spawnRing(plate.x, WORLD.floorY - 6, '#fbbf24', 12, 70);
  spawnBurst(plate.x, WORLD.floorY - 8, '#fde68a', 10, 200);
  addShake(3);
  sfx('rock');
  openDoorById(plate.door);
}

// A falling rock that lands on the plate opens its door for good.
function onRockLanded(r) {
  for (const plate of S.plates) {
    if (plate.pressed) continue;
    if (Math.abs(r.x - plate.x) <= plate.w / 2 + r.r * 0.35) pressPlate(plate);
  }
}

function getDoorSolids() {
  const out = [];
  for (const d of S.doors) {
    if (d.open) continue;
    out.push({ x: d.x - d.w / 2, y: d.top, w: d.w, h: WORLD.floorY - d.top });
  }
  return out;
}

function projectileHitsDoor(x, y, r) {
  for (const d of S.doors) {
    if (d.open) continue;
    if (Math.abs(x - d.x) <= d.w / 2 + r && y > d.top) return d;
  }
  return null;
}

// Keep a ground enemy from walking across a closed door.
function blockEnemyByDoors(e, prevX) {
  if (!S.doors.length || e.gone || e.state === 'dead') return;
  const h = ENEMY_TYPES[e.type].height;
  const top = e.y - h;
  for (const d of S.doors) {
    if (d.open) continue;
    if (e.y < d.top || top > WORLD.floorY) continue;
    const half = 16;
    const left = d.x - d.w / 2 - half;
    const right = d.x + d.w / 2 + half;
    if (prevX <= d.x && e.x > left) e.x = Math.min(e.x, left);
    else if (prevX > d.x && e.x < right) e.x = Math.max(e.x, right);
    if (e.type === 'crawler' || e.type === 'shieldBearer') {
      if (e.x <= left + 1) e.patrolDir = -1;
      else if (e.x >= right - 1) e.patrolDir = 1;
    }
  }
}

// ---------- hanging weights ----------
function ropeBottom(rope) {
  return rope.y - rope.r;
}

function slashCutsRope(x1, y1, x2, y2, rope) {
  const bottom = ropeBottom(rope);
  const step = 14;
  for (let y = rope.ropeTop; y <= bottom + 2; y += step) {
    if (pointToSegmentDist(rope.x, y, x1, y1, x2, y2) <= DRAW.cutReach) return true;
  }
  return pointToSegmentDist(rope.x, bottom, x1, y1, x2, y2) <= DRAW.cutReach;
}

function cutRope(rope) {
  if (!rope || rope.falling || rope.landed) return false;
  rope.falling = true;
  rope.vy = 0;
  rope.flash = 0.35;
  spawnBurst(rope.x, rope.ropeTop + 24, '#fde68a', 8, 170);
  spawnRing(rope.x, rope.ropeTop + 24, '#fbbf24', 8, 46);
  return true;
}

function landWeight(w) {
  w.falling = false;
  w.landed = true;
  w.y = WORLD.floorY - w.r;
  w.vy = 0;
  w.flash = 0.4;
  addShake(FEEL.shake.heavy);
  S.hitStop = Math.max(S.hitStop, FEEL.hitStop.heavy);
  spawnBurst(w.x, w.y, '#a8a29e', 18, 280);
  spawnBurst(w.x, w.y, '#1c1917', 8, 190);
  spawnRing(w.x, WORLD.floorY, '#fde68a', 14, 92);
  spawnStain(w.x, WORLD.floorY, 'rgba(28,25,23,0.5)', 30);
  sfx('slam');

  const p = S.hero;
  if (p && p.state !== 'dead' && Math.abs(p.x - w.x) <= w.r + 18 && p.y > WORLD.floorY - 170) {
    hurtHero(w.damage, p.x >= w.x ? 1 : -1, { shake: 9, knock: 300, up: -330 });
  }
  for (const e of S.enemies) {
    if (e.gone || e.state === 'dead') continue;
    if (Math.abs(e.y - WORLD.floorY) > 28) continue;
    if (Math.abs(e.x - w.x) > w.r + MECH.weightHitPad) continue;
    if (e.type === 'shieldBearer') {
      // The weight shatters the whole shield, then its damage lands.
      e.shieldHits = 0;
    }
    damageEnemy(e, w.damage, e.x >= w.x ? 1 : -1, { special: true, knockback: 280, launch: 200, sourceX: w.x });
  }
}

function updateMechanics(dt) {
  for (const plate of S.plates) {
    if (plate.flash > 0) plate.flash = Math.max(0, plate.flash - dt);
  }
  for (const rope of S.ropes) {
    if (rope.flash > 0) rope.flash = Math.max(0, rope.flash - dt);
    if (!rope.falling || rope.landed) continue;
    rope.vy += MECH.weightGravity * dt;
    rope.y += rope.vy * dt;
    if (rope.y + rope.r >= WORLD.floorY) landWeight(rope);
  }
}
