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
      const incoming = (pr.vx > 0 && dx < 0 && dx > -AI.dodgeX) || (pr.vx < 0 && dx > 0 && dx < AI.dodgeX);
      if (incoming && Math.abs(pr.y - (p.y - 44)) < AI.dodgeY && p.dashCooldown <= 0 && freeState) {
        intent.dash = true;
        intent.dashDir = pr.vx >= 0 ? -1 : 1;
        setHeroIntent(p, 'dodge', 'dodge');
        return intent;
      }
    }
    for (const e of S.enemies) {
      if (e.state === 'dead' || e.gone) continue;
      if (Math.abs(e.x - p.x) <= AI.meleeX && Math.abs(e.y - p.y) < AI.meleeY && freeState) {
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
    const approaching = (w.dir > 0 && dx < 0 && dx > -AI.waveX) || (w.dir < 0 && dx > 0 && dx < AI.waveX);
    if (approaching && p.onGround && Math.abs(p.y - WORLD.floorY) < 12) {
      intent.jump = true;
      p.jumpHoldT = AI.jumpHold;
      setHeroIntent(p, 'dodge', 'dodge');
      return intent;
    }
  }
  for (const pr of S.projectiles) {
    if (pr.dead || pr.fromHero) continue;
    const dx = pr.x - p.x;
    const approaching = (pr.vx > 0 && dx < 0 && dx > -AI.projX) || (pr.vx < 0 && dx > 0 && dx < AI.projX);
    if (approaching && Math.abs(pr.y - (p.y - 44)) < AI.projY) {
      // If hero has shield, let it reflect OR dash through if shield expired!
      if (p.shieldHits <= 0) {
        if (p.dashCooldown <= 0 && freeState && Math.abs(dx) < AI.projDash) {
          intent.dash = true;
          intent.dashDir = pr.vx >= 0 ? 1 : -1; // Dash THROUGH projectile with i-frames!
          setHeroIntent(p, 'dodge', 'dodge');
          return intent;
        }
        if (p.onGround && Math.abs(dx) < AI.projJump && pr.y > p.y - AI.dodgeY) {
          intent.jump = true;
          p.jumpHoldT = AI.projHold;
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
    if (adx < AI.crowdX && ady < AI.crowdY) crowd++;
    if (S.command === 'back' && dx > AI.backKeep) continue;

    // Prioritize swooping flyers, ranged throwers, and hurt/stunned enemies!
    let prio = 0;
    if (e.type === 'flyer' && (e.state === 'attack' || e.state === 'windup')) prio += AI.prioFlyer;
    else if (e.type === 'thrower') prio += AI.prioThrower;
    else if (e.state === 'hurt') prio += AI.prioHurt;

    if (adx <= AI.nearX && ady <= AI.nearY) {
      const score = adx + ady * AI.nearScoreY + prio;
      if (score < nearScore) { nearScore = score; near = e; }
    }
    const hScore = adx + ady * AI.huntScoreY + prio + (S.command === 'forward' && dx < -AI.huntBehindX ? AI.huntBehind : 0);
    const maxHunt = (!S.gateOpen && p.x > GATE.x - AI.gateLook) ? WORLD.width : AI.huntMax;
    if (adx < maxHunt && hScore < huntScore) { huntScore = hScore; hunt = e; }
  }

  // A command-ink attack order wins over the automatic target (task 13).
  if (S.order && S.order.mode === 'attack') {
    const marked = S.enemies.find((e) => e.id === S.order.targetId && e.state !== 'dead' && !e.gone);
    if (!marked) S.order = null;
    else {
      hunt = marked;
      if (Math.abs(marked.x - p.x) < AI.nearX) near = marked;
    }
  }

  // Look-target for expressive head/eye tracking!
  const lookTarget = near || hunt;
  if (lookTarget) {
    const ldx = lookTarget.x - p.x;
    const ldy = (lookTarget.y - 45) - (p.y - 68);
    const llen = Math.hypot(ldx, ldy) || 1;
    p.lookX = (ldx / llen) * p.facing * AI.lookX;
    p.lookY = (ldy / llen) * AI.lookY;
  } else {
    p.lookX = AI.lookIdleX; p.lookY = 0;
  }

  // Spin special when surrounded OR facing brute windup with full focus.
  if (p.focus >= HERO.specialCost && p.specialCooldown <= 0) {
    const bruteDanger = near && near.type === 'brute' && near.state === 'windup' && Math.abs(near.x - p.x) < AI.spinBrute;
    if (crowd >= AI.spinCrowd || bruteDanger) {
      intent.spin = true;
      setHeroIntent(p, 'attack', 'attack');
    }
  }

  // --- 3. Useful Pickup Seeking (when safe) ---
  let wantPickup = null;
  if (!near || Math.abs(near.x - p.x) > AI.pickupClear) {
    for (const pk of S.pickups) {
      if (pk.taken) continue;
      const needHeart = pk.type === 'heart' && p.hp < HERO.maxHp * AI.pickupHp;
      const needInk = (pk.type === 'ink' && (p.focus < HERO.maxFocus * AI.pickupNeed || S.ink < INK.max * AI.pickupNeed)) ||
        (pk.type === 'black' && inkAmount('self') < INK.max * AI.pickupNeed);
      if (!needHeart && !needInk) continue;
      const d = Math.hypot(pk.x - p.x, pk.y - (p.y - 42));
      if (d < AI.pickupReach && Math.abs(pk.y - (p.y - 42)) < AI.pickupDy) {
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

    const dodgingWindup = adx < AI.windupX && Math.abs(dy) < AI.windupY && (near.state === 'windup' || near.state === 'attack');
    if (dodgingWindup && p.onGround && freeState) {
      if (p.dashCooldown <= 0 && near.type === 'brute') {
        intent.dash = true;
        intent.dashDir = dx >= 0 ? -1 : 1;
        setHeroIntent(p, 'dodge', 'dodge');
        return intent;
      }
      intent.moveDir = dx >= 0 ? -1 : 1;
      setHeroIntent(p, 'dodge', 'dodge');
    } else if (adx <= AI.attackX && Math.abs(dy) < AI.attackY) {
      intent.attack = true;
      intent.moveDir = adx < AI.attackKeep ? 0 : p.facing;
      setHeroIntent(p, 'attack', 'attack');
    } else if (dy < AI.aboveY && adx < AI.aboveX) {
      // Enemy is just above us (flyer swooping or thrower on low ledge) -> jump slash!
      intent.moveDir = p.facing;
      if (p.onGround) {
        intent.jump = true;
        p.jumpHoldT = AI.jumpHold;
        setHeroIntent(p, 'climb', 'climb');
      } else if (adx < AI.airAttackX && Math.abs(dy) < AI.airAttackY && !p.airAttackUsed) {
        intent.attack = true;
        setHeroIntent(p, 'attack', 'attack');
      }
    } else if (near.type === 'thrower' && adx > AI.gapDashMin && adx < AI.gapDashMax && p.dashCooldown <= 0 && freeState && Math.abs(dy) < AI.gapDashY) {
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
      p.jumpHoldT = AI.jumpHold;
    }
  } else if (hunt) {
    const dx = hunt.x - p.x;
    const adx = Math.abs(dx);
    const dy = hunt.y - p.y;
    const targetDir = dx >= 0 ? 1 : -1;
    p.facing = targetDir;

    // --- 5. REAL VERTICAL NAVIGATION (Fixes Zone 2 stuck bug!) ---
    if (dy < AI.aboveY && adx < AI.climbX) {
      const surfaces = getAllSurfaces();
      // Find best reachable step-up platform/mover/bridge!
      let bestSurf = null, bestDist = Infinity;
      for (const s of surfaces) {
        const rise = p.y - s.y;
        if (rise < AI.riseMin || rise > AI.riseMax) continue;
        // Prefer platforms that get us closer in height AND x to the target.
        const sx = clamp(p.x, s.x1 + 12, s.x2 - 12);
        const horizontalGap = Math.abs(sx - p.x);
        if (horizontalGap > AI.stepGap) continue;
        const targetClose = Math.abs((s.x1 + s.x2) / 2 - hunt.x);
        const score = horizontalGap * AI.stepGapW + targetClose * AI.stepTargetW + Math.abs(s.y - hunt.y) * AI.stepHeightW;
        if (score < bestDist) { bestDist = score; bestSurf = s; }
      }
      if (bestSurf) {
        const targetX = clamp(hunt.x, bestSurf.x1 + 16, bestSurf.x2 - 16);
        const gap = targetX - p.x;
        // Move directly under/beside the platform edge, then jump!
        if (Math.abs(gap) > AI.stepAlign) {
          intent.moveDir = gap >= 0 ? 1 : -1;
        }
        const underRange = p.x >= bestSurf.x1 - AI.underRange && p.x <= bestSurf.x2 + AI.underRange;
        if (p.onGround && underRange && (p.y - bestSurf.y) < AI.stepJump) {
          intent.jump = true;
          p.jumpHoldT = AI.climbHold;
          intent.moveDir = ((bestSurf.x1 + bestSurf.x2) / 2) >= p.x ? 1 : -1;
        } else if (!p.onGround && p.vy > AI.fallJumpVy && p.airJumps > 0 && p.y > bestSurf.y + AI.fallJumpClear && Math.abs(p.x - ((bestSurf.x1 + bestSurf.x2) / 2)) < AI.fallJumpX) {
          intent.jump = true;
          p.jumpHoldT = AI.fallJumpHold;
        }
        setHeroIntent(p, 'climb', 'climb');
      } else {
        // Unreachable high enemy without nearby platform: move beneath and gently hint player!
        intent.moveDir = adx > 40 ? targetDir : 0;
        setHeroIntent(p, 'climb', 'climb');
        p.waitHintT += dt;
        if (p.waitHintT > AI.waitHint) {
          p.waitHintT = 0;
          S.toast = { text: 'ارسم شفرة مائلة أو صعقة أو جسرًا للوصول للعدو!', t: 0 };
        }
      }
    } else if (dy > AI.dropY && p.groundOneWay && !p.groundMover && p.onGround) {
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
    if (p.onGround && p.groundOneWay && !p.groundMover && p.y < WORLD.floorY - AI.dropFloor) {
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
    const ahead = p.x + moveDir * (HERO.halfW + AI.edgeLook);
    if (Math.abs(p.y - WORLD.floorY) < 4 && !hasSupportAt(ahead, WORLD.floorY)) {
      intent.jump = true;
      p.jumpHoldT = AI.climbHold;
    }
    for (const sp of SPIKES) {
      if (ahead > sp.x1 - AI.spikeAhead && ahead < sp.x2 + AI.spikeBehind && p.y > WORLD.floorY - AI.spikeLow) {
        intent.jump = true;
        p.jumpHoldT = AI.climbHold;
      }
    }
    for (const c of S.crates) {
      if (c.dead) continue;
      if (Math.abs(c.y - p.y) < AI.crateY && Math.abs(p.x + moveDir * AI.crateLook - c.x) < CRATE_SIZE / 2 + AI.crateHit) {
        intent.attack = true;
      }
    }
  }

  // Double jump rescue over ink pits!
  if (!p.onGround && p.airJumps > 0 && p.vy > AI.rescueVy && p.y > WORLD.floorY - AI.rescueFloor &&
      p.state !== 'attack' && p.state !== 'hurt' && p.state !== 'dash' && p.state !== 'spin' &&
      !hasSupportAt(p.x + AI.rescueRight, WORLD.floorY) && !hasSupportAt(p.x - AI.rescueLeft, WORLD.floorY)) {
    intent.jump = true;
    p.jumpHoldT = AI.climbHold;
  }

  // Stuck recovery (tries jump if horizontal movement is blocked).
  if (p.onGround && Math.abs(p.vx) < AI.stuckVx && intent.moveDir !== 0 && p.state !== 'attack') {
    p.stuckT += dt;
    if (p.stuckT > AI.stuckTime) {
      intent.jump = true;
      p.jumpHoldT = AI.stuckHold;
      p.stuckT = 0;
    }
  } else {
    p.stuckT = 0;
  }

  if (intent.jump) p.jumpHoldT = Math.max(p.jumpHoldT, AI.jumpHold);
  return intent;
}

