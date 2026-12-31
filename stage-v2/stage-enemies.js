'use strict';

// Enemy AI updates, projectiles and shockwaves.
// Split from stage.js (task 10). Plain script: globals are shared.

// ---------- enemy AI updates ----------
function applyEnemyKnock(e, dt) {
  if (e.type === 'flyer') {
    e.x += e.vx * dt; e.y += e.vy * dt;
    e.vx *= Math.pow(0.05, dt); e.vy *= Math.pow(0.05, dt);
    e.x = clamp(e.x, 20, WORLD.width - 20);
    e.y = clamp(e.y, 40, WORLD.floorY - 24);
    return;
  }
  e.x += e.vx * dt; e.vx *= Math.pow(0.03, dt);
  if (e.type === 'brute') { e.y = e.baseY; e.vy = 0; e.x = clamp(e.x, e.min - 10, e.max + 10); return; }
  e.vy += WORLD.gravity * dt; e.y += e.vy * dt;
  if (e.y >= e.baseY) { e.y = e.baseY; e.vy = 0; }
  e.x = clamp(e.x, e.min - 24, e.max + 24);
}

function blockEnemyByWall(e, dt) {
  for (const wl of S.walls) {
    if (wl.hits <= 0) continue;
    if (e.y > wl.y1 - 20 && e.y - 40 < wl.y2) {
      if (polylineDist(wl.pts, e.x, e.y - 30) < wl.w / 2 + 16) {
        e.x = e.x < wl.x ? wl.x - wl.w / 2 - 16 : wl.x + wl.w / 2 + 16;
        if (e.type === 'crawler') e.patrolDir *= -1;
      }
    }
  }
}

function updateCrawler(e, type, dt, p) {
  if (e.state === 'hurt') { applyEnemyKnock(e, dt); if (e.stateTime >= 0.24) { e.state = 'idle'; e.stateTime = 0; } return; }
  if (e.state === 'windup') {
    applyEnemyKnock(e, dt);
    if (e.stateTime >= type.windup) { e.state = 'attack'; e.stateTime = 0; e.hitDone = false; e.vx = e.facing * type.lunge; }
    return;
  }
  if (e.state === 'attack') {
    applyEnemyKnock(e, dt);
    if (!e.hitDone && e.stateTime <= type.attackTime + 0.05) {
      const hx = e.x + e.facing * 32, hy = e.y - 36;
      if (playerHitsRect(hx - 30, hy - 28, 60, 56)) {
        if (hurtHero(type.damage, e.facing, { shake: 6 })) e.hitDone = true;
      }
    }
    if (e.stateTime >= type.attackTime) { e.state = 'recover'; e.stateTime = 0; e.cooldown = Math.max(e.cooldown, type.cooldown); }
    return;
  }
  if (e.state === 'recover') { applyEnemyKnock(e, dt); if (e.stateTime >= type.recover) { e.state = 'idle'; e.stateTime = 0; } return; }
  applyEnemyKnock(e, dt);
  const dx = p.x - e.x, adx = Math.abs(dx), dir = dx >= 0 ? 1 : -1;
  const target = p.state !== 'dead' && !heroHidden();
  if (target && adx < type.aggroRange && Math.abs(e.y - p.y) < 110) e.aggro = true;
  if (!target || adx > type.dropAggro) e.aggro = false;
  if (e.aggro && target) {
    e.facing = dir;
    if (adx > type.attackRange * 0.8) {
      e.x = clamp(e.x + dir * type.chaseSpeed * dt, e.min - 24, e.max + 24);
      e.state = 'walk'; e.walkPhase += dt * (5 + type.chaseSpeed * 0.05);
    } else {
      e.state = 'idle';
      if (e.cooldown <= 0) { e.state = 'windup'; e.stateTime = 0; }
    }
  } else {
    if (e.x <= e.min) e.patrolDir = 1; else if (e.x >= e.max) e.patrolDir = -1;
    e.facing = e.patrolDir;
    e.x = clamp(e.x + e.patrolDir * type.patrolSpeed * dt, e.min, e.max);
    e.state = 'walk'; e.walkPhase += dt * (4 + type.patrolSpeed * 0.06);
  }
  blockEnemyByWall(e, dt);
}

function fireOrb(e, type) {
  const p = S.hero;
  const ox = e.x + e.facing * 16, oy = e.y - 62;
  const tx = p.x, ty = p.y - 42;
  const d = Math.hypot(tx - ox, ty - oy) || 1;
  S.projectiles.push({
    id: S.nextId++, x: ox, y: oy,
    vx: (tx - ox) / d * type.projectileSpeed, vy: (ty - oy) / d * type.projectileSpeed,
    r: 9, damage: type.damage, life: 3.2, dead: false, trail: 0, fromHero: false,
  });
  spawnRing(ox, oy, '#c084fc', 10, 26);
  spawnBurst(ox, oy, '#e879f9', 5, 120);
}

function updateThrower(e, type, dt, p) {
  if (e.shootCooldown > 0) e.shootCooldown -= dt;
  if (e.state === 'hurt') { applyEnemyKnock(e, dt); if (e.stateTime >= 0.22) { e.state = 'idle'; e.stateTime = 0; } return; }
  if (e.state === 'windup') {
    applyEnemyKnock(e, dt);
    if (e.stateTime >= type.windup) { fireOrb(e, type); e.state = 'recover'; e.stateTime = 0; e.shootCooldown = type.cooldown; }
    return;
  }
  if (e.state === 'recover') { applyEnemyKnock(e, dt); if (e.stateTime >= type.recover) { e.state = 'idle'; e.stateTime = 0; } return; }
  applyEnemyKnock(e, dt);
  const dx = p.x - e.x, adx = Math.abs(dx), dir = dx >= 0 ? 1 : -1;
  const inRange = p.state !== 'dead' && !heroHidden() && adx < type.aggroRange && Math.abs((p.y - 44) - (e.y - 45)) < 250;
  if (inRange) {
    e.aggro = true; e.facing = dir;
    if (adx < type.keepAway) {
      const nx = clamp(e.x - dir * type.fleeSpeed * dt, e.min, e.max);
      if (nx !== e.x) { e.x = nx; e.state = 'walk'; e.walkPhase += dt * 5; } else e.state = 'idle';
    } else e.state = 'idle';
    if (e.shootCooldown <= 0 && adx > 34) { e.state = 'windup'; e.stateTime = 0; }
  } else { e.aggro = false; e.state = 'idle'; }
}

function updateFlyer(e, type, dt, p) {
  const dx = p.x - e.x, adx = Math.abs(dx), dir = dx >= 0 ? 1 : -1;
  if (e.state === 'hurt') { applyEnemyKnock(e, dt); if (e.stateTime >= 0.26) { e.state = 'recover'; e.stateTime = 0.4; } return; }
  if (e.state === 'windup') {
    e.facing = dir; e.vx *= Math.pow(0.02, dt); e.vy *= Math.pow(0.02, dt);
    if (e.stateTime >= type.windup) {
      const tx = p.x, ty = p.y - 42, d = Math.hypot(tx - e.x, ty - e.y) || 1;
      e.vx = (tx - e.x) / d * type.swoopSpeed; e.vy = (ty - e.y) / d * type.swoopSpeed;
      e.state = 'attack'; e.stateTime = 0; e.hitDone = false;
    }
    return;
  }
  if (e.state === 'attack') {
    e.x += e.vx * dt; e.y += e.vy * dt;
    if (!e.hitDone && playerHitsRect(e.x - 22, e.y - 46, 44, 44)) {
      if (hurtHero(type.damage, e.vx >= 0 ? 1 : -1, { shake: 6 })) e.hitDone = true;
    }
    const outX = e.x < 30 || e.x > WORLD.width - 30, outY = e.y > WORLD.floorY - 30 || e.y < 40;
    if (e.stateTime >= type.attackTime || outX || outY) { e.state = 'recover'; e.stateTime = 0; e.cooldown = Math.max(e.cooldown, type.cooldown); }
    return;
  }
  if (e.state === 'recover') {
    const hx = e.anchorX + Math.sin(S.time * 0.9 + e.phase) * 34;
    const hy = e.anchorY + Math.sin(S.time * 2 + e.phase) * 12;
    const k = Math.min(1, dt * 2.4);
    e.x += (hx - e.x) * k; e.y += (hy - e.y) * k; e.vx = 0; e.vy = 0; e.facing = dir;
    if (e.stateTime >= type.recover || (Math.abs(hx - e.x) < 6 && Math.abs(hy - e.y) < 6 && e.stateTime > 0.35)) { e.state = 'idle'; e.stateTime = 0; }
    return;
  }
  const hx = e.anchorX + Math.sin(S.time * 0.9 + e.phase) * 34;
  const hy = e.anchorY + Math.sin(S.time * 2 + e.phase) * 12;
  const k = Math.min(1, dt * 3);
  e.x += (hx - e.x) * k; e.y += (hy - e.y) * k; e.facing = dir;
  if (p.state !== 'dead' && !heroHidden() && adx < type.aggroRange && Math.abs((p.y - 42) - e.y) < 300 && e.cooldown <= 0) {
    e.state = 'windup'; e.stateTime = 0;
  }
}

function bruteSlam(e, type) {
  const p = S.hero;
  const impactX = e.x + e.facing * 78;
  if (p.onGround && Math.abs(p.x - impactX) < 92 && Math.abs(p.y - e.baseY) < 40) {
    hurtHero(type.damage, e.facing, { up: -330, knock: 330, shake: 10 });
  }
  const waveSpeed = e.enraged ? type.waveSpeed * 1.18 : type.waveSpeed;
  S.waves.push({ id: S.nextId++, x: impactX, dir: e.facing, life: 1.35, dead: false, speed: waveSpeed, damage: type.waveDamage });
  if (e.enraged) {
    // Phase 2 sends a twin shockwave outward in BOTH directions!
    S.waves.push({ id: S.nextId++, x: impactX - e.facing * 24, dir: -e.facing, life: 1.15, dead: false, speed: waveSpeed * 0.9, damage: type.waveDamage });
  }
  addShake(e.enraged ? 13 : 10);
  S.impactFlash = Math.max(S.impactFlash, 0.22);
  spawnRing(impactX, WORLD.floorY - 6, e.enraged ? '#ef4444' : '#f97316', 16, 92);
  spawnDust(impactX, WORLD.floorY - 4, 16, e.facing);
  spawnSparks(impactX, WORLD.floorY - 12, '#fbbf24', 12, e.facing);
  spawnBurst(impactX, WORLD.floorY - 10, '#7f1d1d', 10, 260);
  spawnStain(impactX, WORLD.floorY, 'rgba(28,25,23,0.45)', 30);
  S.hitStop = Math.max(S.hitStop, FEEL.hitStop.slam);
  sfx('slam');
}

function updateBrute(e, type, dt, p) {
  const dx = p.x - e.x, adx = Math.abs(dx), dir = dx >= 0 ? 1 : -1;
  const target = p.state !== 'dead' && !heroHidden();
  const windupDur = e.enraged ? 0.54 : type.windup;
  const speed = e.enraged ? type.chaseSpeed * 1.3 : type.chaseSpeed;
  if (e.state === 'windup') {
    e.vx *= Math.pow(0.02, dt);
    if (e.stateTime >= windupDur) { e.state = 'attack'; e.stateTime = 0; bruteSlam(e, type); }
    return;
  }
  if (e.state === 'attack') {
    e.vx *= Math.pow(0.02, dt);
    if (e.stateTime >= 0.14) { e.state = 'recover'; e.stateTime = 0; e.cooldown = Math.max(e.cooldown, e.enraged ? 0.55 : type.cooldown); }
    return;
  }
  if (e.state === 'recover') {
    e.vx *= Math.pow(0.02, dt);
    if (e.stateTime >= (e.enraged ? 0.72 : type.recover)) { e.state = 'idle'; e.stateTime = 0; }
    return;
  }
  e.x += e.vx * dt; e.vx *= Math.pow(0.02, dt); e.y = e.baseY; e.vy = 0;
  e.x = clamp(e.x, e.min, e.max);
  if (target && adx < type.aggroRange && Math.abs(p.y - e.y) < 170) e.aggro = true;
  if (e.aggro && target) {
    e.facing = dir;
    if (adx > type.attackRange * 0.9) {
      e.x = clamp(e.x + dir * speed * dt, e.min, e.max);
      e.state = 'walk'; e.walkPhase += dt * (e.enraged ? 5.6 : 4.2);
    } else {
      e.state = 'idle';
      if (e.cooldown <= 0) { e.state = 'windup'; e.stateTime = 0; }
    }
  } else e.state = 'idle';
  blockEnemyByWall(e, dt);
}

function updateEnemies(dt) {
  const p = S.hero;
  for (const e of S.enemies) {
    if (e.gone) continue;
    const type = ENEMY_TYPES[e.type];
    const prevX = e.x;
    e.stateTime += dt;
    if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
    if (e.hpBarTimer > 0) e.hpBarTimer = Math.max(0, e.hpBarTimer - dt);
    if (e.cooldown > 0) e.cooldown -= dt;
    if (e.state === 'dead') {
      e.deadTime += dt;
      if (e.type === 'flyer') {
        e.x += e.vx * dt; e.y += Math.min(170, e.deadTime * 220) * dt; e.x = clamp(e.x, 20, WORLD.width - 20);
      } else {
        e.vy += WORLD.gravity * dt * 0.8; e.y += e.vy * dt; e.x += e.vx * dt;
        e.vx *= Math.pow(0.02, dt);
        if (e.y >= e.baseY) { e.y = e.baseY; e.vy = 0; }
        e.x = clamp(e.x, 16, WORLD.width - 16);
      }
      if (e.deadTime > 0.95) e.gone = true;
      continue;
    }
    if (e.kind) updateKindEnemy(e, enemyKindOf(e), dt, p);
    else if (e.type === 'crawler') updateCrawler(e, type, dt, p);
    else if (e.type === 'thrower') updateThrower(e, type, dt, p);
    else if (e.type === 'flyer') updateFlyer(e, type, dt, p);
    else if (e.type === 'shieldBearer') updateShieldBearer(e, type, dt, p);
    else updateBrute(e, type, dt, p);
    blockEnemyByDoors(e, prevX);
  }
  updateMines(dt);
  for (let i = 0; i < S.enemies.length; i++) {
    const a = S.enemies[i];
    if (a.gone || a.state === 'dead' || a.type !== 'crawler') continue;
    for (let j = i + 1; j < S.enemies.length; j++) {
      const b = S.enemies[j];
      if (b.gone || b.state === 'dead' || b.type !== 'crawler' || Math.abs(a.y - b.y) > 40) continue;
      const d = b.x - a.x, minD = 34;
      if (Math.abs(d) < minD) {
        const push = (minD - Math.abs(d)) * 0.5;
        const s = d === 0 ? (a.id < b.id ? 1 : -1) : Math.sign(d);
        a.x = clamp(a.x - s * push, a.min - 24, a.max + 24);
        b.x = clamp(b.x + s * push, b.min - 24, b.max + 24);
      }
    }
  }
}

// ---------- projectiles (with wall blocking & shield reflection!) ----------
function updateProjectiles(dt) {
  const p = S.hero;
  for (const pr of S.projectiles) {
    if (pr.dead) continue;
    pr.x += pr.vx * dt; pr.y += pr.vy * dt; pr.life -= dt; pr.trail -= dt;
    if (pr.trail <= 0) {
      pr.trail = 0.036;
      spawnParticle({
        type: 'dot', x: pr.x, y: pr.y, vx: -pr.vx * 0.08, vy: -pr.vy * 0.08,
        life: 0.22, maxLife: 0.22, size: pr.fromHero ? 4.4 : 4,
        color: pr.fromHero ? '#38bdf8' : '#c084fc', grav: 0,
      });
    }
    if (pr.life <= 0) { pr.dead = true; continue; }
    if (!S.gateOpen && pr.x > GATE.x - 22 && pr.x < GATE.x + 22 && pr.y > GATE.top) { destroyProjectile(pr, false); continue; }
    if (projectileHitsDoor(pr.x, pr.y, pr.r)) { destroyProjectile(pr, false); continue; }
    if (pr.y > WORLD.floorY && isOverGround(pr.x)) { pr.dead = true; spawnBurst(pr.x, WORLD.floorY - 4, pr.fromHero ? '#38bdf8' : '#c084fc', 5, 120); continue; }
    if (pr.y > 620 || pr.x < -40 || pr.x > WORLD.width + 40) { pr.dead = true; continue; }

    // Ink Wall blocks enemy projectiles; a gold wall reflects them back!
    if (!pr.fromHero) {
      let hitWall = null;
      for (const wl of S.walls) {
        if (wl.hits <= 0) continue;
        if (polylineDist(wl.pts, pr.x, pr.y) < wl.w / 2 + pr.r && pr.y > wl.y1 && pr.y < wl.y2) {
          wl.hits -= 1; wl.hitFlash = 0.16;
          hitWall = wl;
          S.powerHits += 1;
          break;
        }
      }
      if (hitWall) {
        if (hitWall.gold) {
          pr.fromHero = true; pr.life = 2.6;
          let target = null, bestD = Infinity;
          for (const e of S.enemies) {
            if (e.gone || e.state === 'dead') continue;
            const d = Math.hypot(e.x - pr.x, (e.y - ENEMY_TYPES[e.type].height * 0.55) - pr.y);
            if (d < bestD) { bestD = d; target = e; }
          }
          const sp = 540;
          if (target) {
            const dx = target.x - pr.x, dy = (target.y - ENEMY_TYPES[target.type].height * 0.55) - pr.y;
            const len = Math.hypot(dx, dy) || 1;
            pr.vx = (dx / len) * sp; pr.vy = (dy / len) * sp;
          } else {
            pr.vx = -pr.vx * 1.2; pr.vy = -pr.vy;
          }
          addInkBonus(INK.reflectBonus, pr.x, pr.y - 18, 'انعكاس!');
          spawnRing(pr.x, pr.y, '#fbbf24', 16, 86);
          spawnBurst(pr.x, pr.y, '#fde68a', 10, 220);
          addShake(3); sfx('reflect');
        } else {
          pr.dead = true;
          spawnBurst(pr.x, pr.y, '#60a5fa', 10, 210);
          spawnDamageText(hitWall.x, hitWall.y2 - hitWall.h - 14, 'صدّ الجدار!', '#93c5fd', 0.6, 12);
          addShake(2.2); sfx('wall');
        }
        continue;
      }
    }

    if (pr.fromHero) {
      // Reflected projectile strikes enemies!
      for (const e of S.enemies) {
        if (e.gone || e.state === 'dead') continue;
        if (shapeHitsCircle({ circle: true, x: pr.x, y: pr.y, r: pr.r + 6 }, e.x, e.y - ENEMY_TYPES[e.type].height * 0.55, 22)) {
          damageEnemy(e, 26, pr.vx >= 0 ? 1 : -1, { special: true, knockback: 310, launch: 200 });
          pr.dead = true;
          break;
        }
      }
    } else if (p.state !== 'dead' && Math.abs(p.x - pr.x) < 22 && Math.abs((p.y - 44) - pr.y) < 42) {
      // SHIELD REFLECTS enemy orb right back at nearest enemy!
      if (p.shieldHits > 0 && p.invuln <= 0) {
        p.shieldHits -= 1; p.invuln = 0.35;
        pr.fromHero = true; pr.life = 2.6;
        let target = null, bestD = Infinity;
        for (const e of S.enemies) {
          if (e.gone || e.state === 'dead') continue;
          const d = Math.hypot(e.x - p.x, (e.y - 45) - pr.y);
          if (d < bestD) { bestD = d; target = e; }
        }
        const sp = 540;
        if (target) {
          const dx = target.x - pr.x, dy = (target.y - ENEMY_TYPES[target.type].height * 0.55) - pr.y;
          const len = Math.hypot(dx, dy) || 1;
          pr.vx = (dx / len) * sp; pr.vy = (dy / len) * sp;
        } else {
          pr.vx = -pr.vx * 1.4; pr.vy = -pr.vy * 1.4;
        }
        S.powerHits += 1;
        addInkBonus(INK.reflectBonus, p.x, p.y - 98, 'انعكاس!');
        spawnRing(p.x, p.y - 46, '#38bdf8', 22, 110);
        spawnBurst(pr.x, pr.y, '#bae6fd', 12, 240);
        addShake(4); sfx('reflect');
        if (p.shieldHits <= 0) p.shieldT = 0;
      } else if (hurtHero(pr.damage, pr.vx >= 0 ? 1 : -1, { shake: 5 })) {
        destroyProjectile(pr, false);
      }
    }
  }
  S.projectiles = S.projectiles.filter((pr) => !pr.dead);
}

function updateWaves(dt) {
  const p = S.hero;
  for (const w of S.waves) {
    if (w.dead) continue;
    w.x += w.dir * w.speed * dt; w.life -= dt;
    if (w.life <= 0 || w.x < -60 || w.x > WORLD.width + 60) { w.dead = true; continue; }
    if (fxRand() < dt * 24) spawnDust(w.x - w.dir * 8, WORLD.floorY - 4, 1, -w.dir);
    // Ink Wall stops brute shockwaves too!
    let blocked = false;
    for (const wl of S.walls) {
      if (wl.hits <= 0) continue;
      if (polylineDist(wl.pts, w.x, WORLD.floorY - 20) < wl.w / 2 + 16 && wl.y2 >= WORLD.floorY - 40) {
        wl.hits -= 1; wl.hitFlash = 0.18; w.dead = true; blocked = true;
        S.powerHits += 1;
        spawnBurst(wl.x, WORLD.floorY - 22, '#60a5fa', 12, 250);
        spawnDamageText(wl.x, wl.y2 - wl.h - 16, 'صدّ الموجة!', '#93c5fd', 0.65, 12);
        addShake(4); sfx('wall');
        break;
      }
    }
    if (blocked) continue;
    if (p.state !== 'dead' && p.onGround && Math.abs(p.y - WORLD.floorY) < 8 && Math.abs(p.x - w.x) < 24) {
      hurtHero(w.damage, w.dir, { shake: 7 });
      w.dead = true;
    }
  }
  S.waves = S.waves.filter((w) => !w.dead);
}

// Task 04: the Ink Mage is the only enemy with a hit hook (fragile barrier
// and channel vulnerability). Every other enemy passes straight through and
// combat rules stay in stage-combat.js.
const __damageEnemyCore = damageEnemy;
damageEnemy = function damageEnemyWithInkMage(e, damage, dir, opts) {
  if (!e || e.state === 'dead' || e.gone) return __damageEnemyCore(e, damage, dir, opts);
  const kind = e.kind ? enemyKindOf(e) : null;
  if (!kind || !kindHas(kind, 'inkMage')) return __damageEnemyCore(e, damage, dir, opts);
  const o = opts || {};
  const hit = inkMageAbsorbHit(e, kind, damage, dir, o);
  if (hit.absorbed) return;
  const result = __damageEnemyCore(e, hit.damage, dir, opts);
  if (hit.interrupted && e.state !== 'dead' && !e.gone) {
    e.state = 'recover';
    e.stateTime = 0;
    e.channeling = false;
    e.inkAction = null;
    e.inkVolleyLeft = 0;
    spawnDamageText(e.x, e.y - kind.height - 26, 'قُطع التركيز!', '#fde68a', 0.7, 13);
  }
  return result;
};

