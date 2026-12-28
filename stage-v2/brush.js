'use strict';

// Load after the art-*.js files and before stage-*.js. Visual only.
// The hero and the human enemies use the ink-demo rig (ink-rig.js): keyframed
// limbs, scarf and sword smear. This file no longer replaces their poses with
// the old blended-pose skeleton. It keeps one brush renderer for the flyer,
// which the rig does not cover.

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
