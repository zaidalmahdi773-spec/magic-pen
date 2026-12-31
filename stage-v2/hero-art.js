'use strict';

// Sample-driven hero drawing (task 23). Ports the sumi-e hero silhouette of the
// reference pages: coat tails, ink limbs, hood and eye, sword, bow and glider.
// Reads HeroAnimPose.pose; visual only.
const HeroAnim = (() => {
  const poseFor = HeroAnimPose.pose;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const clamp01 = (v) => clamp(v, 0, 1);
  function ik(sx, sy, tx, ty, l1, l2, bend) {
    const dx = tx - sx, dy = ty - sy;
    const d = Math.max(0.001, Math.min(l1 + l2 - 0.01, Math.hypot(dx, dy)));
    const a = Math.atan2(dy, dx);
    const c = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
    const ang = a + (bend || 1) * Math.acos(c);
    return {
      jx: sx + Math.cos(ang) * l1, jy: sy + Math.sin(ang) * l1,
      ex: sx + Math.cos(a) * d, ey: sy + Math.sin(a) * d,
    };
  }
  function limb(sx, sy, tx, ty, l1, l2, bend, knee) {
    if (knee && typeof knee === 'object') return { jx: knee.x, jy: knee.y, ex: tx, ey: ty };
    return ik(sx, sy, tx, ty, l1, l2, bend);
  }

  // ---------- drawing, adapted from the sample hero renderers ----------
  function taper(ctx, x1, y1, x2, y2, w1, w2, color) {
    const d = Math.hypot(x2 - x1, y2 - y1) || 1;
    const nx = -(y2 - y1) / d, ny = (x2 - x1) / d;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x1 + nx * w1, y1 + ny * w1);
    ctx.lineTo(x2 + nx * w2, y2 + ny * w2);
    ctx.lineTo(x2 - nx * w2, y2 - ny * w2);
    ctx.lineTo(x1 - nx * w1, y1 - ny * w1);
    ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(x1, y1, w1, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x2, y2, w2, 0, Math.PI * 2); ctx.fill();
  }

  function drawSword(ctx, x, y, ang, planted) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    const clip = planted ? 1 : 0;
    if (clip) { ctx.beginPath(); ctx.rect(-80, -80, 160, 80); ctx.clip(); }
    ctx.fillStyle = '#f8fafc';
    taper(ctx, 8, 0, 46, 0, 3.4, 0.8, '#f8fafc');
    taper(ctx, 8, 0, 46, 0, 2.2, 0.2, '#cbd5e1');
    ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(5, -7); ctx.lineTo(5, 7); ctx.stroke();
    ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-7, 0); ctx.lineTo(5, 0); ctx.stroke();
    ctx.restore();
  }

  function drawBow(ctx, x, y, ang, pull, vib, showArrow) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 4.2;
    ctx.beginPath(); ctx.moveTo(1, -34); ctx.quadraticCurveTo(17, -18, 5, 0); ctx.quadraticCurveTo(17, 18, 1, 34); ctx.stroke();
    ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(5, -5); ctx.lineTo(5, 5); ctx.stroke();
    const nx = -(8 + pull * 18), ny = vib * 0.45;
    ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(1, -34); ctx.lineTo(nx, ny); ctx.lineTo(1, 34); ctx.stroke();
    if (showArrow) {
      ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(nx, ny); ctx.lineTo(46, 0); ctx.stroke();
      ctx.fillStyle = '#f8fafc'; ctx.beginPath(); ctx.moveTo(46, 0); ctx.lineTo(37, -3.6); ctx.lineTo(37, 3.6); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  function drawGlider(ctx, x, y, pitch, deploy) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(pitch);
    const d = 0.22 + 0.78 * clamp01(deploy);
    const w = 74 * d, top = -62 - 8 * d, mid = -46;
    ctx.strokeStyle = 'rgba(226,232,240,0.75)'; ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(-w * 0.82, top + 8); ctx.moveTo(0, 0); ctx.lineTo(w * 0.82, top + 8);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-w, top + 10); ctx.quadraticCurveTo(0, top - 24, w, top + 10);
    ctx.quadraticCurveTo(0, mid - 6, -w, top + 10); ctx.closePath();
    ctx.fillStyle = '#1e3a8a'; ctx.fill();
    ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-w * 0.62, top + 2); ctx.quadraticCurveTo(0, top - 15, w * 0.62, top + 2);
    ctx.quadraticCurveTo(0, mid - 10, -w * 0.62, top + 2); ctx.closePath();
    ctx.fillStyle = '#f3e3bd'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,224,165,0.75)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(-w, top + 9); ctx.quadraticCurveTo(0, top - 25, w, top + 9); ctx.stroke();
    taper(ctx, -18, 0, 18, 0, 3, 3, '#0f172a');
    taper(ctx, -w, top + 10, w, top + 10, 2, 2, '#d97706');
    ctx.restore();
  }

  function draw(ctx, hero, S, alpha, time) {
    if (!ctx || !hero) return null;
    const p = poseFor(hero, S, time);
    const a = alpha === undefined ? 1 : alpha;
    const facing = (hero.facing >= 0 ? 1 : -1);
    const mode = p.meta.mode;
    const hipX = p.hip.shiftX || 0, hipY = p.hip.y;
    const lean = p.torso.lean + (p.torso.chestLag || 0);
    const sqX = p.scale.x || 1, sqY = p.scale.y || 1;
    const ink = '#14100e', inkBack = '#0b0908';
    const cloak = '#1e3a5f', scarf = '#2563eb', scarfHi = '#60a5fa';
    const rim = 'rgba(255,224,165,0.5)';

    ctx.save();
    ctx.globalAlpha *= a;
    ctx.translate(hero.x, hero.y);
    if (p.position.x || p.position.y) ctx.translate(p.position.x, p.position.y);
    if (p.bodyRot) {
      ctx.translate(hipX, hipY); ctx.rotate(p.bodyRot); ctx.translate(-hipX, -hipY);
    }
    ctx.scale(facing * (p.visualFlip || 1) * sqX, sqY);

    const neckX = hipX + Math.sin(lean) * 30;
    const neckY = hipY - Math.cos(lean) * 30;
    const headTilt = p.head.tilt + (p.head.counterTilt || 0);
    const headX = neckX + Math.sin(headTilt) * 13;
    const headY = neckY - Math.cos(headTilt) * 13;
    const perpX = Math.cos(lean), perpY = Math.sin(lean);
    const sec = p.secondary;
    const drag = clamp(sec.dragX + sec.whip, -22, 42);
    const vyLag = clamp(sec.dragY + (p.position.y || 0) * -0.14, -18, 24);
    const shX = neckX + perpX * (4 + p.shoulders.twist) - Math.sin(lean) * 4 + p.shoulders.recoil;
    const shY = neckY + perpY * (4 + p.shoulders.twist) + Math.cos(lean) * 4 + p.shoulders.liftY;
    const rshX = shX - perpX * (6 + p.shoulders.twist * 0.4);
    const rshY = shY + 1;

    // Coat tails
    ctx.fillStyle = cloak;
    ctx.beginPath();
    ctx.moveTo(hipX - 5, hipY - 2);
    ctx.quadraticCurveTo(-16 - drag * 0.55, hipY + 12 + Math.sin(p.scarfPhase - 1.2) * 3.5 - vyLag * 0.45,
      -26 - drag * 0.88, hipY + 26 + Math.cos(p.scarfPhase - 1.8) * 4 - vyLag * 0.72);
    ctx.quadraticCurveTo(-10 - drag * 0.35, hipY + 20 + Math.sin(p.scarfPhase - 0.8) * 2.5, hipX + 6, hipY + 3);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(147,197,253,0.32)'; ctx.lineWidth = 1.2; ctx.stroke();

    // Back leg
    const fl = p.feet.left, fr = p.feet.right;
    const legL = limb(hipX - 2, hipY, fl.x, fl.y, 19, 19, -1, fl.knee);
    taper(ctx, hipX - 2, hipY, legL.jx, legL.jy, 5.2, 3.8, inkBack);
    taper(ctx, legL.jx, legL.jy, legL.ex, legL.ey, 3.8, 2.7, inkBack);
    ctx.fillStyle = inkBack;
    ctx.beginPath(); ctx.moveTo(legL.ex - 2, legL.ey - 2.5); ctx.lineTo(legL.ex + 7.5, legL.ey + 1); ctx.lineTo(legL.ex - 3, legL.ey + 2.2); ctx.closePath(); ctx.fill();

    // Scarf ribbon
    const scPts = [{ x: neckX - 2, y: neckY + 2 }];
    const wave = 1.4 + clamp(Math.abs(drag) * 0.06 + Math.abs(vyLag) * 0.08 + sec.flare * 0.14, 0, 2.2);
    for (let i = 1; i <= 5; i++) {
      scPts.push({
        x: neckX - i * (8.6 + drag * 0.22) + sec.whip * (i / 5) * 1.15,
        y: neckY + 3 + Math.sin(p.scarfPhase - i * 0.85) * (wave + i * 0.9) + i * 1.4 - vyLag * i * 0.15,
      });
    }
    ctx.fillStyle = scarf;
    ctx.beginPath(); ctx.moveTo(scPts[0].x, scPts[0].y - 3.6);
    for (let i = 1; i < scPts.length; i++) ctx.lineTo(scPts[i].x, scPts[i].y - Math.max(0.8, 4.2 - i * 0.65));
    for (let i = scPts.length - 1; i >= 0; i--) ctx.lineTo(scPts[i].x, scPts[i].y + Math.max(0.8, 4.2 - i * 0.65));
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = scarfHi; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(scPts[0].x, scPts[0].y - 2.6);
    for (let i = 1; i < scPts.length; i++) ctx.lineTo(scPts[i].x, scPts[i].y - Math.max(0.6, 3.2 - i * 0.52));
    ctx.stroke();

    // Torso and belt
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.moveTo(neckX - perpX * 8.5, neckY - perpY * 8.5);
    ctx.lineTo(neckX + perpX * 9.2, neckY + perpY * 9.2);
    ctx.lineTo(hipX + perpX * 5.8, hipY + perpY * 5.8);
    ctx.lineTo(hipX - perpX * 5.6, hipY - perpY * 5.6);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = rim; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(neckX + perpX * 8.8, neckY + perpY * 8.8); ctx.lineTo(hipX + perpX * 5.6, hipY + perpY * 5.6); ctx.stroke();
    ctx.strokeStyle = '#d97706'; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.moveTo(hipX - perpX * 6, hipY - perpY * 6 - 1); ctx.lineTo(hipX + perpX * 6.2, hipY + perpY * 6.2 - 1); ctx.stroke();
    ctx.fillStyle = '#fde68a'; ctx.beginPath(); ctx.arc(hipX + perpX * 2.5, hipY + perpY * 2.5 - 1, 2.2, 0, Math.PI * 2); ctx.fill();

    // Front leg
    const legR = limb(hipX + 2, hipY, fr.x, fr.y, 19, 19, -1, fr.knee);
    taper(ctx, hipX + 2, hipY, legR.jx, legR.jy, 5.6, 4.0, ink);
    taper(ctx, legR.jx, legR.jy, legR.ex, legR.ey, 4.0, 2.8, ink);
    ctx.fillStyle = ink;
    ctx.beginPath(); ctx.moveTo(legR.ex - 2.2, legR.ey - 2.6); ctx.lineTo(legR.ex + 8.6, legR.ey + 1); ctx.lineTo(legR.ex - 3, legR.ey + 2.4); ctx.closePath(); ctx.fill();

    // Head, hood and eye
    ctx.fillStyle = ink;
    ctx.beginPath(); ctx.arc(headX, headY, 10.6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(headX - 3, headY - 9.5);
    ctx.quadraticCurveTo(headX - 15 - drag * 0.16, headY - 6 + Math.sin(p.scarfPhase) * 2.5, headX - 13, headY + 4);
    ctx.lineTo(headX - 2, headY + 6); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = scarf; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.arc(neckX, neckY + 2, 7.2, -0.35, Math.PI + 0.35); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,228,175,0.9)'; ctx.lineWidth = 2.1;
    ctx.beginPath(); ctx.arc(headX, headY, 10.5, -0.95, 0.68); ctx.stroke();
    const squint = (p.bow.drawPull > 0.55 || Math.abs((hero && hero.vx) || 0) > 220) ? 0.58 : 0.92;
    ctx.save(); ctx.translate(headX + 4.8, headY - 1.2); ctx.scale(1.15, squint);
    ctx.fillStyle = '#fff8e0'; ctx.beginPath(); ctx.arc(0, 0, 2.3, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    const handAng = p.hands.front.angle;
    const elbowF = p.arms.elbowBendFront || 1, elbowR = p.arms.elbowBendRear || -1;
    if (mode === 'glider') {
      const ha = p.arms.handAng, hd = p.arms.handDist;
      const hx = shX + Math.cos(ha) * hd, hy = shY + Math.sin(ha) * hd;
      const ikF = ik(shX, shY, hx + 3, hy, 15, 14, elbowF);
      const ikB = ik(rshX, rshY, hx - 3, hy, 15, 14, elbowR);
      drawGlider(ctx, hx, hy, p.glider.pitch, p.glider.deploy);
      taper(ctx, rshX, rshY, ikB.jx, ikB.jy, 4.2, 3.1, inkBack);
      taper(ctx, ikB.jx, ikB.jy, ikB.ex, ikB.ey, 3.1, 2.4, inkBack);
      taper(ctx, shX, shY, ikF.jx, ikF.jy, 4.6, 3.4, ink);
      taper(ctx, ikF.jx, ikF.jy, ikF.ex, ikF.ey, 3.4, 2.6, ink);
    } else if (mode === 'bow') {
      const ba = p.bow.aimAngle, bd = p.bow.armDist;
      const bhx = shX + Math.cos(ba) * bd, bhy = shY + Math.sin(ba) * bd;
      const ikBow = ik(shX, shY, bhx, bhy, 15, 14, 1);
      const nockD = 8 + p.bow.drawPull * 18 + p.bow.drawReleaseOffset;
      const nx = ikBow.ex - Math.cos(ba) * nockD, ny = ikBow.ey - Math.sin(ba) * nockD;
      const ikDraw = ik(rshX, rshY, nx, ny, 15, 14, -1);
      taper(ctx, shX, shY, ikBow.jx, ikBow.jy, 4.4, 3.2, inkBack);
      taper(ctx, ikBow.jx, ikBow.jy, ikBow.ex, ikBow.ey, 3.2, 2.5, inkBack);
      drawBow(ctx, ikBow.ex, ikBow.ey, ba, p.bow.drawPull, p.bow.stringVib, p.bow.showArrow);
      taper(ctx, rshX, rshY, ikDraw.jx, ikDraw.jy, 4.6, 3.4, ink);
      taper(ctx, ikDraw.jx, ikDraw.jy, ikDraw.ex, ikDraw.ey, 3.4, 2.6, ink);
      ctx.fillStyle = '#f3dfc0'; ctx.strokeStyle = '#151210'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(ikBow.ex, ikBow.ey, 3.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(ikDraw.ex, ikDraw.ey, 3.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else {
      const swordAng = p.sword.angle;
      const handX = shX + Math.cos(handAng) * p.hands.front.distance;
      const handY = shY + Math.sin(handAng) * p.hands.front.distance;
      const ikA = ik(shX, shY, handX, handY, 15, 14, elbowF);
      const bgx = ikA.ex - Math.cos(swordAng) * p.hands.rearOffset;
      const bgy = ikA.ey - Math.sin(swordAng) * p.hands.rearOffset;
      const ikB = ik(rshX, rshY, bgx, bgy, 15, 14, elbowR);
      taper(ctx, rshX, rshY, ikB.jx, ikB.jy, 4.2, 3.1, inkBack);
      taper(ctx, ikB.jx, ikB.jy, ikB.ex, ikB.ey, 3.1, 2.4, inkBack);
      drawSword(ctx, ikA.ex, ikA.ey, swordAng, p.sword.planted);
      taper(ctx, shX, shY, ikA.jx, ikA.jy, 4.6, 3.4, ink);
      taper(ctx, ikA.jx, ikA.jy, ikA.ex, ikA.ey, 3.4, 2.6, ink);
      ctx.fillStyle = '#f3dfc0'; ctx.strokeStyle = '#151210'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(bgx, bgy, 3.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(ikA.ex, ikA.ey, 3.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    ctx.restore();

    return {
      head: { x: hero.x + facing * (p.position.x || 0) + hipX + Math.sin(lean) * 30 + Math.sin(headTilt) * 13, y: hero.y + (p.position.y || 0) + hipY - Math.cos(lean) * 30 - Math.cos(headTilt) * 13 },
      pose: p,
    };
  }


  return { pose: poseFor, draw, modeFor: (p) => poseFor(p, null, 0).meta.mode };
})();
