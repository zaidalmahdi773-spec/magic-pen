'use strict';

// The automatic hero brain (movement and fight intents).
// Split from stage.js (task 10). Plain script: globals are shared.

// ---------- UPGRADED SMART HERO BRAIN ----------
function heroBrain(dt) {
  const p = S.hero;
  const intent = { moveDir: 0, jump: false, drop: false, attack: false, spin: false, dash: false, dashDir: p.facing };
  if (!p || p.state === 'dead') return intent;
  p.aiT += dt;
  if (p.intentIconT > 0) p.intentIconT = Math.max(0, p.intentIconT - dt);

  const cmdDir = S.command === 'back' ? -1 : 1;
  const freeState = p.state === 'idle' || p.state === 'run' || p.state === 'air';

  if (S.command === 'stop') {
    p.stuckT = 0;
    p.waitHintT = 0;
    setHeroIntent(p, 'stop', null);
    // Still defensively dodge incoming projectiles/waves even when holding position!
    for (const pr of S.projectiles) {
      if (pr.dead || pr.fromHero) continue;
      const dx = pr.x - p.x;
      const incoming = (pr.vx > 0 && dx < 0 && dx > -135) || (pr.vx < 0 && dx > 0 && dx < 135);
      if (incoming && Math.abs(pr.y - (p.y - 44)) < 54 && p.dashCooldown <= 0 && freeState) {
        intent.dash = true;
        intent.dashDir = pr.vx >= 0 ? -1 : 1;
        setHeroIntent(p, 'dodge', 'dodge');
        return intent;
      }
    }
    for (const e of S.enemies) {
      if (e.state === 'dead' || e.gone) continue;
      if (Math.abs(e.x - p.x) <= 92 && Math.abs(e.y - p.y) < 110 && freeState) {
        p.facing = e.x >= p.x ? 1 : -1;
        intent.attack = true;
      }
    }
    return intent;
  }

  // --- 1. Threat / Projectile / Shockwave Proactive Dodge ---
  for (const w of S.waves) {
    if (w.dead) continue;
    const dx = w.x - p.x;
    const approaching = (w.dir > 0 && dx < 0 && dx > -150) || (w.dir < 0 && dx > 0 && dx < 150);
    if (approaching && p.onGround && Math.abs(p.y - WORLD.floorY) < 12) {
      intent.jump = true;
      p.jumpHoldT = 0.34;
      setHeroIntent(p, 'dodge', 'dodge');
      return intent;
    }
  }
  for (const pr of S.projectiles) {
    if (pr.dead || pr.fromHero) continue;
    const dx = pr.x - p.x;
    const approaching = (pr.vx > 0 && dx < 0 && dx > -145) || (pr.vx < 0 && dx > 0 && dx < 145);
    if (approaching && Math.abs(pr.y - (p.y - 44)) < 56) {
      // If hero has shield, let it reflect OR dash through if shield expired!
      if (p.shieldHits <= 0) {
        if (p.dashCooldown <= 0 && freeState && Math.abs(dx) < 95) {
          intent.dash = true;
          intent.dashDir = pr.vx >= 0 ? 1 : -1; // Dash THROUGH projectile with i-frames!
          setHeroIntent(p, 'dodge', 'dodge');
          return intent;
        }
        if (p.onGround && Math.abs(dx) < 115 && pr.y > p.y - 54) {
          intent.jump = true;
          p.jumpHoldT = 0.28;
          setHeroIntent(p, 'dodge', 'dodge');
        }
      }
    }
  }

  // --- 2. Smart Priority Target Selection ---
  let near = null, nearScore = Infinity;
  let hunt = null, huntScore = Infinity;
  let crowd = 0;

  for (const e of S.enemies) {
    if (e.state === 'dead' || e.gone) continue;
    const dx = e.x - p.x;
    const dy = e.y - p.y;
    const adx = Math.abs(dx);
    const ady = Math.abs(dy);
    if (adx < 135 && ady < 105) crowd++;
    if (S.command === 'back' && dx > 140) continue;

    // Prioritize swooping flyers, ranged throwers, and hurt/stunned enemies!
    let prio = 0;
    if (e.type === 'flyer' && (e.state === 'attack' || e.state === 'windup')) prio -= 90;
    else if (e.type === 'thrower') prio -= 40;
    else if (e.state === 'hurt') prio -= 35;

    if (adx <= 340 && ady <= 125) {
      const score = adx + ady * 0.7 + prio;
      if (score < nearScore) { nearScore = score; near = e; }
    }
    const hScore = adx + ady * 1.15 + prio + (S.command === 'forward' && dx < -120 ? 180 : 0);
    const maxHunt = (!S.gateOpen && p.x > GATE.x - 240) ? WORLD.width : 880;
    if (adx < maxHunt && hScore < huntScore) { huntScore = hScore; hunt = e; }
  }

  // Look-target for expressive head/eye tracking!
  const lookTarget = near || hunt;
  if (lookTarget) {
    const ldx = lookTarget.x - p.x;
    const ldy = (lookTarget.y - 45) - (p.y - 68);
    const llen = Math.hypot(ldx, ldy) || 1;
    p.lookX = (ldx / llen) * p.facing * 1.4;
    p.lookY = (ldy / llen) * 1.2;
  } else {
    p.lookX = 0.6; p.lookY = 0;
  }

  // Spin special when surrounded OR facing brute windup with full focus.
  if (p.focus >= HERO.specialCost && p.specialCooldown <= 0) {
    const bruteDanger = near && near.type === 'brute' && near.state === 'windup' && Math.abs(near.x - p.x) < 120;
    if (crowd >= 2 || bruteDanger) {
      intent.spin = true;
      setHeroIntent(p, 'attack', 'attack');
    }
  }

  // --- 3. Useful Pickup Seeking (when safe) ---
  let wantPickup = null;
  if (!near || Math.abs(near.x - p.x) > 150) {
    for (const pk of S.pickups) {
      if (pk.taken) continue;
      const needHeart = pk.type === 'heart' && p.hp < HERO.maxHp * 0.85;
      const needInk = (pk.type === 'ink' && (p.focus < HERO.maxFocus * 0.85 || S.ink < INK.max * 0.85)) ||
        (pk.type === 'black' && inkAmount('self') < INK.max * 0.85);
      if (!needHeart && !needInk) continue;
      const d = Math.hypot(pk.x - p.x, pk.y - (p.y - 42));
      if (d < 220 && Math.abs(pk.y - (p.y - 42)) < 160) {
        wantPickup = pk;
        break;
      }
    }
  }

  // --- 4. Close Combat Engagement ---
  if (near) {
    const dx = near.x - p.x;
    const adx = Math.abs(dx);
    const dy = near.y - p.y;
    p.facing = dx >= 0 ? 1 : -1;

    const dodgingWindup = adx < 118 && Math.abs(dy) < 90 && (near.state === 'windup' || near.state === 'attack');
    if (dodgingWindup && p.onGround && freeState) {
      if (p.dashCooldown <= 0 && near.type === 'brute') {
        intent.dash = true;
        intent.dashDir = dx >= 0 ? -1 : 1;
        setHeroIntent(p, 'dodge', 'dodge');
        return intent;
      }
      intent.moveDir = dx >= 0 ? -1 : 1;
      setHeroIntent(p, 'dodge', 'dodge');
    } else if (adx <= 98 && Math.abs(dy) < 88) {
      intent.attack = true;
      intent.moveDir = adx < 68 ? 0 : p.facing;
      setHeroIntent(p, 'attack', 'attack');
    } else if (dy < -42 && adx < 160) {
      // Enemy is just above us (flyer swooping or thrower on low ledge) -> jump slash!
      intent.moveDir = p.facing;
      if (p.onGround) {
        intent.jump = true;
        p.jumpHoldT = 0.34;
        setHeroIntent(p, 'climb', 'climb');
      } else if (adx < 110 && Math.abs(dy) < 75 && !p.airAttackUsed) {
        intent.attack = true;
        setHeroIntent(p, 'attack', 'attack');
      }
    } else if (near.type === 'thrower' && adx > 130 && adx < 290 && p.dashCooldown <= 0 && freeState && Math.abs(dy) < 55) {
      // Aggressive gap-closing dash toward ranged wizard!
      intent.dash = true;
      intent.dashDir = p.facing;
      setHeroIntent(p, 'dash', 'dodge');
    } else {
      intent.moveDir = p.facing;
      setHeroIntent(p, 'attack', null);
    }
  } else if (wantPickup) {
    intent.moveDir = wantPickup.x >= p.x ? 1 : -1;
    p.facing = intent.moveDir;
    setHeroIntent(p, 'pickup', wantPickup.type === 'heart' ? 'heal' : 'pickup');
    if (wantPickup.y < p.y - 68 && Math.abs(wantPickup.x - p.x) < 120 && p.onGround) {
      intent.jump = true;
      p.jumpHoldT = 0.34;
    }
  } else if (hunt) {
    const dx = hunt.x - p.x;
    const adx = Math.abs(dx);
    const dy = hunt.y - p.y;
    const targetDir = dx >= 0 ? 1 : -1;
    p.facing = targetDir;

    // --- 5. REAL VERTICAL NAVIGATION (Fixes Zone 2 stuck bug!) ---
    if (dy < -42 && adx < 420) {
      const surfaces = getAllSurfaces();
      // Find best reachable step-up platform/mover/bridge!
      let bestSurf = null, bestDist = Infinity;
      for (const s of surfaces) {
        const rise = p.y - s.y;
        if (rise < 26 || rise > 195) continue;
        // Prefer platforms that get us closer in height AND x to the target.
        const sx = clamp(p.x, s.x1 + 12, s.x2 - 12);
        const horizontalGap = Math.abs(sx - p.x);
        if (horizontalGap > 240) continue;
        const targetClose = Math.abs((s.x1 + s.x2) / 2 - hunt.x);
        const score = horizontalGap * 1.1 + targetClose * 0.45 + Math.abs(s.y - hunt.y) * 0.6;
        if (score < bestDist) { bestDist = score; bestSurf = s; }
      }
      if (bestSurf) {
        const targetX = clamp(hunt.x, bestSurf.x1 + 16, bestSurf.x2 - 16);
        const gap = targetX - p.x;
        // Move directly under/beside the platform edge, then jump!
        if (Math.abs(gap) > 22) {
          intent.moveDir = gap >= 0 ? 1 : -1;
        }
        const underRange = p.x >= bestSurf.x1 - 78 && p.x <= bestSurf.x2 + 78;
        if (p.onGround && underRange && (p.y - bestSurf.y) < 155) {
          intent.jump = true;
          p.jumpHoldT = 0.36;
          intent.moveDir = ((bestSurf.x1 + bestSurf.x2) / 2) >= p.x ? 1 : -1;
        } else if (!p.onGround && p.vy > 10 && p.airJumps > 0 && p.y > bestSurf.y + 8 && Math.abs(p.x - ((bestSurf.x1 + bestSurf.x2) / 2)) < 130) {
          intent.jump = true;
          p.jumpHoldT = 0.3;
        }
        setHeroIntent(p, 'climb', 'climb');
      } else {
        // Unreachable high enemy without nearby platform: move beneath and gently hint player!
        intent.moveDir = adx > 40 ? targetDir : 0;
        setHeroIntent(p, 'climb', 'climb');
        p.waitHintT += dt;
        if (p.waitHintT > 2.6) {
          p.waitHintT = 0;
          S.toast = { text: 'ارسم شفرة مائلة أو صعقة أو جسرًا للوصول للعدو!', t: 0 };
        }
      }
    } else if (dy > 52 && p.groundOneWay && !p.groundMover && p.onGround) {
      // Target is BELOW our one-way platform -> drop through cleanly!
      intent.drop = true;
      setHeroIntent(p, 'drop', 'drop');
    } else {
      p.waitHintT = 0;
      intent.moveDir = targetDir;
      setHeroIntent(p, targetDir < 0 ? 'back' : 'forward', null);
    }
  } else {
    p.waitHintT = 0;
    // Drop down from elevated one-way platform when path ahead is clear below.
    if (p.onGround && p.groundOneWay && !p.groundMover && p.y < WORLD.floorY - 60) {
      intent.drop = true;
      setHeroIntent(p, 'drop', 'drop');
    } else {
      intent.moveDir = cmdDir;
      setHeroIntent(p, S.command === 'back' ? 'back' : 'forward', null);
    }
  }

  // --- 6. Floor Hazard Avoidance (Pits, Spikes, Crates) ---
  const moveDir = intent.moveDir || cmdDir;
  if (p.onGround && p.state !== 'attack' && p.state !== 'spin') {
    const ahead = p.x + moveDir * (HERO.halfW + 18);
    if (Math.abs(p.y - WORLD.floorY) < 4 && !hasSupportAt(ahead, WORLD.floorY)) {
      intent.jump = true;
      p.jumpHoldT = 0.36;
    }
    for (const sp of SPIKES) {
      if (ahead > sp.x1 - 30 && ahead < sp.x2 + 10 && p.y > WORLD.floorY - 26) {
        intent.jump = true;
        p.jumpHoldT = 0.36;
      }
    }
    for (const c of S.crates) {
      if (c.dead) continue;
      if (Math.abs(c.y - p.y) < 12 && Math.abs(p.x + moveDir * 36 - c.x) < CRATE_SIZE / 2 + 18) {
        intent.attack = true;
      }
    }
  }

  // Double jump rescue over ink pits!
  if (!p.onGround && p.airJumps > 0 && p.vy > 20 && p.y > WORLD.floorY - 205 &&
      p.state !== 'attack' && p.state !== 'hurt' && p.state !== 'dash' && p.state !== 'spin' &&
      !hasSupportAt(p.x + 26, WORLD.floorY) && !hasSupportAt(p.x - 20, WORLD.floorY)) {
    intent.jump = true;
    p.jumpHoldT = 0.36;
  }

  // Stuck recovery (tries jump if horizontal movement is blocked).
  if (p.onGround && Math.abs(p.vx) < 12 && intent.moveDir !== 0 && p.state !== 'attack') {
    p.stuckT += dt;
    if (p.stuckT > 0.48) {
      intent.jump = true;
      p.jumpHoldT = 0.34;
      p.stuckT = 0;
    }
  } else {
    p.stuckT = 0;
  }

  if (intent.jump) p.jumpHoldT = Math.max(p.jumpHoldT, 0.34);
  return intent;
}

