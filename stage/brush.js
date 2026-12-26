'use strict';

// Load after art.js and before stage.js. Visual only.
// Restores the original blended pose system and renders it as brush strokes.

function drawStickBody(ctx, c, o) {
  const w = o.lw * 0.62;
  const legs = o.legs !== false;
  const limb = (a, b, d, k) => {
    inkRigTaper(ctx, a, b, w + k, w * 0.75 + k);
    inkRigTaper(ctx, b, d, w * 0.75 + k, w * 0.38 + k);
  };
  const back = (k) => {
    limb(c.bShoulder, c.bElbow, c.bHand, k);
    if (legs) limb(c.hip, c.bKnee, c.bFoot, k);
  };
  const front = (k) => {
    inkRigTaper(ctx, c.neck, c.hip, w * 0.95 + k, w * 1.2 + k);
    limb(c.fShoulder, c.fElbow, c.fHand, k);
    if (legs) limb(c.hip, c.fKnee, c.fFoot, k);
    ctx.beginPath();
    ctx.arc(c.head.x, c.head.y, o.headR + k, 0, Math.PI * 2);
    ctx.fill();
  };

  ctx.save();
  ctx.globalAlpha = o.alpha;
  ctx.fillStyle = 'rgba(251,249,242,0.9)'; // paper halo over the dark ground
  back(1.8); front(1.8);
  ctx.fillStyle = o.backColor || o.color; back(0);
  ctx.fillStyle = o.color; front(0);

  if (o.eyes) {
    const x = c.head.x + (o.facing || 1) * 3.6, y = c.head.y - 1, r = o.eyeR || 3;
    ctx.strokeStyle = ctx.fillStyle = o.eyes.white;
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (o.hurtEye) {
      ctx.moveTo(x - r, y - r); ctx.lineTo(x + r, y + r);
      ctx.moveTo(x + r, y - r); ctx.lineTo(x - r, y + r);
      ctx.stroke();
    } else if (o.blink) {
      ctx.moveTo(x - r, y); ctx.lineTo(x + r, y); ctx.stroke();
    } else {
      ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = o.eyes.pupil;
      ctx.beginPath(); ctx.arc(x + (o.facing || 1), y, 1.4, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

// First combo hit: swing over the head instead of under from behind.
const baseAttackPose = poseAttackAt;
poseAttackAt = function (index, st) {
  if (index !== 0) return baseAttackPose(index, st);
  const def = ATTACKS[0];
  const k = clamp01(st / def.dur), w = def.windup, s = def.strike;
  const rise = smooth(k / w);
  const strikeIn = easeOutCubic((k - w) / (s - w));
  const strikeOut = smooth((k - s) / (1 - s));
  const brace = P({ torso: 0.26, hipY: 37.5, fUA: -0.25, fFA: 0.22, bUA: -0.5, bFA: -0.2, fTh: 0.5, fSh: 0.4, bTh: -0.45, bSh: -0.7 });
  const wind = P({ hipX: -6, hipY: 37, torso: -0.28, head: 0.1, fUA: 3.6, fFA: 4.0, bUA: 0.55, bFA: 1.05, fTh: 0.42, fSh: 0.32, bTh: -0.48, bSh: -0.72, sx: 0.94, sy: 1.05 });
  const hit = P({ hipX: 11, hipY: 35.5, torso: 0.5, head: -0.2, fUA: 1.1, fFA: 1.25, bUA: -1.15, bFA: -0.72, fTh: 0.9, fSh: 0.65, bTh: -0.62, bSh: -0.88, sx: 1.1, sy: 0.93 });
  return mixPose(mixPose(brace, wind, rise * (1 - strikeIn)), hit, strikeIn * (1 - strikeOut));
};

function drawHero(ctx, p, S) {
  const time = S.time;
  for (const g of p.ghosts) drawHeroGhost(ctx, g);
  if (p.state !== 'dead') {
    const sy = findSurfaceBelow(p.x, p.y, S);
    if (sy !== null) {
      const shrink = clamp(1 - Math.max(0, sy - p.y) / 240, 0.25, 1);
      drawGroundShadow(ctx, p.x, sy + 3, 24 * shrink, 5.8 * shrink, 0.2 * shrink);
    }
  }
  let alpha = 1;
  if (p.state === 'dead') alpha = 1 - clamp01((p.stateTime - 0.75) / 0.5);
  else if (p.invuln > 0 && p.state !== 'dash' && p.state !== 'spin') alpha = 0.55 + 0.45 * Math.abs(Math.sin(time * 34));
  if (alpha <= 0.02) return;

  const c = toCanvasJoints(buildSkeleton(heroPose(p, S), DIMS.hero), p.x, p.y, p.facing);
  drawHeroScarf(ctx, c, p, time, alpha);
  const trail = heroBladeTrail(p);
  if (trail) drawBladeTrail(ctx, trail, '#38bdf8', alpha);
  drawStickBody(ctx, c, {
    color: '#14213d', backColor: '#44506b', lw: DIMS.hero.lw, headR: DIMS.hero.headR,
    alpha, facing: p.facing, eyes: { white: '#ffffff', pupil: '#14213d' },
    blink: p.blinkTimer < 0.12, hurtEye: p.state === 'hurt' || p.state === 'dead',
  });
  if (p.state !== 'dead') {
    drawHeroBlade(ctx, c, p, time, alpha);
    drawHeroIntentIcon(ctx, p, c, time);
  }
}

const BRUSH_ENEMY = Object.freeze({
  crawler: ['#b91c1c', '#7f1d1d'], thrower: ['#6d28d9', '#4c1d95'], brute: ['#7f1d1d', '#450a0a'],
});

function drawEnemy(ctx, e, S) {
  if (e.gone) return;
  const time = S.time, d = DIMS[e.type];
  const alpha = e.state === 'dead' ? 1 - clamp01((e.deadTime - 0.3) / 0.55) : 1;
  if (alpha <= 0.01) return;
  if (e.state !== 'dead') {
    const sy = e.type === 'flyer' ? (findSurfaceBelow(e.x, e.y, S) || WORLD.floorY) : e.baseY;
    const sh = e.type === 'brute' ? 1.6 : 1;
    drawGroundShadow(ctx, e.x, sy + 3, 24 * sh, 5.5 * sh, 0.15);
  }
  const flash = e.hitFlash > 0;
  const c = toCanvasJoints(buildSkeleton(enemyPose(e, time), d), e.x, e.y, e.facing);
  c.fa = [c.fShoulder, c.fElbow, c.fHand];
  c.ba = [c.bShoulder, c.bElbow, c.bHand];

  if (e.type === 'flyer') {
    drawFlyer(ctx, e, c, d, flash, alpha, time, S);
  } else {
    const [color, backColor] = BRUSH_ENEMY[e.type];
    drawStickBody(ctx, c, {
      color: flash ? '#ffffff' : color, backColor: flash ? '#ffffff' : backColor,
      lw: d.lw, headR: d.headR, alpha, facing: e.facing,
      eyes: { white: '#fef3c7', pupil: '#1c1917' }, hurtEye: e.state === 'hurt' || e.state === 'dead',
    });
    if (e.type === 'crawler') drawCrawler(ctx, e, c, d, flash, alpha);
    else if (e.type === 'thrower') drawThrower(ctx, e, c, d, flash, alpha, time, S);
    else drawBrute(ctx, e, c, d, flash, alpha, time);
  }
  drawEnemyHealthBar(ctx, e, c, d);
  if (e.state === 'windup') drawAlertMark(ctx, e, c, d, time);
}
