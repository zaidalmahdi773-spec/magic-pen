// Stick-figure poses and rendering. All joints are computed in a local space:
// origin at the feet, +x toward facing, +y upward.
const STICK_JOINT_NAMES = Object.freeze([
  'head', 'neck', 'hip',
  'frontShoulder', 'frontElbow', 'frontHand',
  'backShoulder', 'backElbow', 'backHand',
  'frontKnee', 'frontFoot', 'backKnee', 'backFoot',
]);

function stickClamp01(value) {
  return Math.max(0, Math.min(1, value));
}

function stickSmoothstep(value) {
  const t = stickClamp01(value);
  return t * t * (3 - 2 * t);
}

function stickEaseIn(value) {
  const t = stickClamp01(value);
  return t * t;
}

// Limb angles are measured from straight down; positive rotates toward +x.
function stickDownPoint(origin, angle, length) {
  return {
    x: origin.x + Math.sin(angle) * length,
    y: origin.y - Math.cos(angle) * length,
  };
}

// Torso and head angles are measured from straight up; positive leans forward.
function stickUpPoint(origin, angle, length) {
  return {
    x: origin.x + Math.sin(angle) * length,
    y: origin.y + Math.cos(angle) * length,
  };
}

function stickClamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

// Solve thigh and shin angles so the foot reaches the requested local point.
function stickSolveLeg(footX, footDrop, kneeForward) {
  const s = CONFIG.stick;
  const l1 = s.thighLength;
  const l2 = s.shinLength;
  const minReach = Math.abs(l1 - l2);
  const maxReach = l1 + l2;
  const lineAngle = Math.atan2(footX, footDrop);
  const reach = stickClamp(Math.hypot(footX, footDrop), minReach, maxReach);
  const cosOffset = (l1 * l1 + reach * reach - l2 * l2) / (2 * l1 * reach);
  const offset = Math.acos(stickClamp(cosOffset, -1, 1));
  const thigh = lineAngle + (kneeForward ? offset : -offset);
  const knee = stickDownPoint({ x: 0, y: 0 }, thigh, l1);
  const footTarget = {
    x: Math.sin(lineAngle) * reach,
    y: -Math.cos(lineAngle) * reach,
  };
  const shin = Math.atan2(footTarget.x - knee.x, -(footTarget.y - knee.y));
  return { thigh, shin };
}

// Idle stance uses solved leg angles so breathing moves the body while feet stay planted.
function stickIdleLegs(animTime) {
  const s = CONFIG.stick;
  const idle = s.pose.idle;
  const extension = idle.legExtension + s.breathAmount * Math.sin(animTime * s.breathSpeed);
  return {
    front: stickSolveLeg(idle.footSpread, extension, true),
    back: stickSolveLeg(-idle.footSpread, extension, false),
  };
}

// Forward kinematics: every bone is placed from its parent joint, length, and angle.
function stickBuildSkeleton(params) {
  const s = CONFIG.stick;
  const hipY = params.hipY !== undefined ? params.hipY : s.thighLength + s.shinLength;
  const hip = { x: params.hipX, y: hipY };
  const neck = stickUpPoint(hip, params.torsoAngle, s.torsoLength);
  const head = stickUpPoint(neck, params.torsoAngle + params.headTilt, s.neckGap + s.headRadius);

  // Shoulders sit just below the neck, split slightly across the torso line.
  const chest = stickUpPoint(hip, params.torsoAngle, s.torsoLength - s.pose.shoulderDrop);
  const shoulderX = Math.cos(params.torsoAngle) * s.pose.shoulderOffset;
  const shoulderY = -Math.sin(params.torsoAngle) * s.pose.shoulderOffset;
  const frontShoulder = { x: chest.x + shoulderX, y: chest.y + shoulderY };
  const backShoulder = { x: chest.x - shoulderX, y: chest.y - shoulderY };

  const frontElbow = stickDownPoint(frontShoulder, params.frontUpperArm, s.upperArmLength);
  const frontHand = stickDownPoint(frontElbow, params.frontForearm, s.forearmLength);
  const backElbow = stickDownPoint(backShoulder, params.backUpperArm, s.upperArmLength);
  const backHand = stickDownPoint(backElbow, params.backForearm, s.forearmLength);

  const frontKnee = stickDownPoint(hip, params.frontThigh, s.thighLength);
  const frontFoot = stickDownPoint(frontKnee, params.frontShin, s.shinLength);
  const backKnee = stickDownPoint(hip, params.backThigh, s.thighLength);
  const backFoot = stickDownPoint(backKnee, params.backShin, s.shinLength);

  return {
    head, neck, hip,
    frontShoulder, frontElbow, frontHand,
    backShoulder, backElbow, backHand,
    frontKnee, frontFoot, backKnee, backFoot,
  };
}

function stickIdleParams(animTime) {
  const s = CONFIG.stick;
  const idle = s.pose.idle;
  const legs = stickIdleLegs(animTime);
  return {
    hipX: 0,
    torsoAngle: idle.torsoLean,
    headTilt: 0,
    frontUpperArm: idle.frontUpperArm,
    frontForearm: idle.frontForearm,
    backUpperArm: idle.backUpperArm,
    backForearm: idle.backForearm,
    frontThigh: legs.front.thigh,
    frontShin: legs.front.shin,
    backThigh: legs.back.thigh,
    backShin: legs.back.shin,
  };
}

function stickWalkParams(fighter) {
  const s = CONFIG.stick;
  const idle = s.pose.idle;
  const walk = s.pose.walk;
  const frontPhase = fighter.walkPhase;
  const backPhase = fighter.walkPhase + Math.PI;
  // Each leg: thigh swings sinusoidally; the knee only bends while the leg
  // moves forward (cos(phase) > 0), lifting the foot during the swing.
  const frontThigh = walk.legSwing * Math.sin(frontPhase);
  const backThigh = walk.legSwing * Math.sin(backPhase);
  const swing = Math.sin(frontPhase);

  return {
    hipX: 0,
    torsoAngle: walk.torsoLean,
    headTilt: 0,
    frontUpperArm: idle.frontUpperArm - walk.armSwing * swing,
    frontForearm: idle.frontForearm,
    backUpperArm: idle.backUpperArm + walk.armSwing * swing,
    backForearm: idle.backForearm,
    frontThigh,
    frontShin: frontThigh - walk.kneeBend * Math.max(0, Math.cos(frontPhase)),
    backThigh,
    backShin: backThigh - walk.kneeBend * Math.max(0, Math.cos(backPhase)),
  };
}

function stickAttackWeights(progress) {
  const attack = CONFIG.stick.pose.attack;
  const p = stickClamp01(progress);
  const rise = stickSmoothstep(p / attack.windupEnd);
  const strikeIn = stickSmoothstep((p - attack.windupEnd) / (attack.strikeEnd - attack.windupEnd));
  const strikeOut = stickSmoothstep((p - attack.strikeEnd) / (1 - attack.strikeEnd));

  return {
    windup: rise * (1 - strikeIn),
    strike: strikeIn * (1 - strikeOut),
  };
}

function stickAttackParams(fighter) {
  const idle = CONFIG.stick.pose.idle;
  const attack = CONFIG.stick.pose.attack;
  const base = stickIdleParams(fighter.animTime);
  const { windup, strike } = stickAttackWeights(fighter.attackProgress);
  const blend = (from, windupValue, strikeValue) =>
    from + windup * (windupValue - from) + strike * (strikeValue - from);

  return {
    hipX: strike * attack.strikeHipShift,
    torsoAngle: blend(idle.torsoLean, attack.windupTorsoLean, attack.strikeTorsoLean),
    headTilt: 0,
    frontUpperArm: blend(idle.frontUpperArm, attack.windupFrontUpperArm, attack.strikeFrontUpperArm),
    frontForearm: blend(idle.frontForearm, attack.windupFrontForearm, attack.strikeFrontForearm),
    backUpperArm: blend(idle.backUpperArm, idle.backUpperArm, attack.strikeBackUpperArm),
    backForearm: blend(idle.backForearm, idle.backForearm, attack.strikeBackForearm),
    frontThigh: blend(base.frontThigh, base.frontThigh, attack.strikeFrontThigh),
    frontShin: blend(base.frontShin, base.frontShin, attack.strikeFrontShin),
    backThigh: blend(base.backThigh, base.backThigh, attack.strikeBackThigh),
    backShin: blend(base.backShin, base.backShin, attack.strikeBackShin),
  };
}

function stickHurtParams(fighter) {
  const idle = CONFIG.stick.pose.idle;
  const hurt = CONFIG.stick.pose.hurt;
  const base = stickIdleParams(fighter.animTime);
  const impact = 1 - stickSmoothstep(fighter.hurtProgress);
  const blend = (from, to) => from + (to - from) * impact;

  return {
    hipX: 0,
    torsoAngle: blend(idle.torsoLean, hurt.torsoLean),
    headTilt: hurt.headTilt * impact,
    frontUpperArm: blend(idle.frontUpperArm, hurt.frontUpperArm),
    frontForearm: blend(idle.frontForearm, hurt.frontForearm),
    backUpperArm: blend(idle.backUpperArm, hurt.backUpperArm),
    backForearm: blend(idle.backForearm, hurt.backForearm),
    frontThigh: blend(base.frontThigh, hurt.frontThigh),
    frontShin: blend(base.frontShin, hurt.frontShin),
    backThigh: blend(base.backThigh, hurt.backThigh),
    backShin: blend(base.backShin, hurt.backShin),
  };
}

// Charge stance: feet planted while the body shakes with the rising charge.
function stickChargeSkeleton(fighter) {
  const charge = CONFIG.stick.pose.charge;
  const progress = stickClamp01(fighter.chargeProgress);
  const wobble = Math.sin(fighter.animTime * charge.wobbleSpeed) * charge.wobbleAmplitude * progress;
  const hipHeight = charge.legExtension + wobble;
  const front = stickSolveLeg(charge.footSpread, hipHeight, true);
  const back = stickSolveLeg(-charge.footSpread, hipHeight, false);

  return stickBuildSkeleton({
    hipX: 0,
    hipY: hipHeight,
    torsoAngle: charge.torsoLean,
    headTilt: 0,
    frontUpperArm: charge.frontUpperArm,
    frontForearm: charge.frontForearm,
    backUpperArm: charge.backUpperArm,
    backForearm: charge.backForearm,
    frontThigh: front.thigh,
    frontShin: front.shin,
    backThigh: back.thigh,
    backShin: back.shin,
  });
}

function stickTranslate(skeleton, dx, dy) {
  for (const name of STICK_JOINT_NAMES) {
    skeleton[name].x += dx;
    skeleton[name].y += dy;
  }
}

function stickLowestJointY(skeleton) {
  let lowest = Infinity;
  for (const name of STICK_JOINT_NAMES) {
    lowest = Math.min(lowest, skeleton[name].y);
  }
  return lowest;
}

function stickRotate(skeleton, angle) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  for (const name of STICK_JOINT_NAMES) {
    const point = skeleton[name];
    skeleton[name] = {
      x: point.x * cos - point.y * sin,
      y: point.x * sin + point.y * cos,
    };
  }
}

function stickDeadSkeleton(fighter) {
  const s = CONFIG.stick;
  const dead = s.pose.dead;
  const skeleton = stickBuildSkeleton({
    hipX: 0,
    torsoAngle: dead.torsoLean,
    headTilt: dead.headTilt,
    frontUpperArm: dead.frontUpperArm,
    frontForearm: dead.frontForearm,
    backUpperArm: dead.backUpperArm,
    backForearm: dead.backForearm,
    frontThigh: dead.frontThigh,
    frontShin: dead.frontShin,
    backThigh: dead.backThigh,
    backShin: dead.backShin,
  });

  const progress = stickClamp01(fighter.deadTimer / s.fallDuration);
  stickRotate(skeleton, dead.fallAngle * stickEaseIn(progress));

  // Keep the lowest joint half a line width above the ground.
  stickTranslate(skeleton, 0, s.lineWidth / 2 - stickLowestJointY(skeleton));
  return skeleton;
}

function computeStickPose(fighter) {
  const s = CONFIG.stick;

  if (fighter.state === 'dead') {
    return {
      ...stickDeadSkeleton(fighter),
      alpha: CONFIG.colors.deadAlpha,
      color: fighter.color,
      lying: true,
    };
  }

  let skeleton;
  if (fighter.state === 'charge') {
    skeleton = stickChargeSkeleton(fighter);
  } else {
    let params;
    if (fighter.state === 'walk') params = stickWalkParams(fighter);
    else if (fighter.state === 'attack') params = stickAttackParams(fighter);
    else if (fighter.state === 'hurt') params = stickHurtParams(fighter);
    else params = stickIdleParams(fighter.animTime);
    skeleton = stickBuildSkeleton(params);
  }

  // Plant the lowest foot at local y = 0 before returning the pose.
  const lowestFoot = Math.min(skeleton.frontFoot.y, skeleton.backFoot.y);
  stickTranslate(skeleton, 0, -lowestFoot);

  const flashing = fighter.state === 'hurt' && fighter.hurtProgress < s.hurtFlashFraction;
  return {
    ...skeleton,
    alpha: 1,
    color: flashing ? '#ffffff' : fighter.color,
    lying: false,
  };
}

function stickTraceLimb(ctx, start, middle, end) {
  ctx.moveTo(start.x, start.y);
  ctx.lineTo(middle.x, middle.y);
  ctx.lineTo(end.x, end.y);
}

function drawStickDebug(ctx, fighter) {
  const debug = CONFIG.debug;
  const pose = fighter.pose;

  ctx.save();
  ctx.fillStyle = debug.color;
  ctx.strokeStyle = debug.color;
  ctx.lineWidth = debug.lineWidth;

  for (const name of STICK_JOINT_NAMES) {
    ctx.beginPath();
    ctx.arc(pose[name].x, pose[name].y, debug.pointRadius, 0, Math.PI * 2);
    ctx.fill();
  }

  // Vertical center line and a horizontal attack-range guide at chest height.
  ctx.beginPath();
  ctx.moveTo(fighter.x, fighter.y);
  ctx.lineTo(fighter.x, fighter.y - CONFIG.stick.height);
  ctx.moveTo(fighter.x, pose.frontShoulder.y);
  ctx.lineTo(fighter.x + fighter.facing * CONFIG.fighter.attackRange, pose.frontShoulder.y);
  ctx.stroke();
  ctx.restore();
}

function drawStickFigure(ctx, fighter) {
  const pose = computeStickPose(fighter);
  const s = CONFIG.stick;

  // Cache every joint in canvas coordinates for later tasks (weapons, effects, etc.).
  const canvasPose = {};
  for (const name of STICK_JOINT_NAMES) {
    canvasPose[name] = {
      x: fighter.x + pose[name].x * fighter.facing,
      y: fighter.y - pose[name].y,
    };
  }
  fighter.pose = canvasPose;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = s.lineWidth;
  ctx.strokeStyle = pose.color;
  ctx.fillStyle = pose.color;
  ctx.globalAlpha = pose.alpha;

  ctx.beginPath();
  ctx.moveTo(canvasPose.neck.x, canvasPose.neck.y);
  ctx.lineTo(canvasPose.hip.x, canvasPose.hip.y);
  stickTraceLimb(ctx, canvasPose.frontShoulder, canvasPose.frontElbow, canvasPose.frontHand);
  stickTraceLimb(ctx, canvasPose.backShoulder, canvasPose.backElbow, canvasPose.backHand);
  stickTraceLimb(ctx, canvasPose.hip, canvasPose.frontKnee, canvasPose.frontFoot);
  stickTraceLimb(ctx, canvasPose.hip, canvasPose.backKnee, canvasPose.backFoot);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(canvasPose.head.x, canvasPose.head.y, s.headRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  if (CONFIG.debug.showSkeleton) drawStickDebug(ctx, fighter);
}
