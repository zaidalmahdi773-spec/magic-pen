'use strict';

// Temporary simple artwork for the level mechanics (task 04). Visual only:
// called from render() in stage-main.js after drawWorld. All coordinates are world
// coordinates; the renderer already applies the camera translation.

function drawWater(ctx, pool, time) {
  const y = WORLD.floorY;
  const h = 30;
  ctx.save();
  const grad = ctx.createLinearGradient(0, y - h, 0, y + 10);
  grad.addColorStop(0, 'rgba(56,189,248,0.08)');
  grad.addColorStop(0.45, 'rgba(14,116,144,0.48)');
  grad.addColorStop(1, 'rgba(8,47,73,0.72)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(pool.x1, y - 4);
  for (let x = pool.x1; x <= pool.x2; x += 18) {
    ctx.lineTo(x, y - h + Math.sin(x * 0.045 + time * 2.2) * 3);
  }
  ctx.lineTo(pool.x2, y + 14);
  ctx.lineTo(pool.x1, y + 14);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(186,230,253,0.65)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = pool.x1; x <= pool.x2; x += 18) {
    const sy = y - h + Math.sin(x * 0.045 + time * 2.2) * 3;
    if (x === pool.x1) ctx.moveTo(x, sy); else ctx.lineTo(x, sy);
  }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(186,230,253,0.35)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 4; i++) {
    const wy = y - 18 + i * 7;
    ctx.beginPath();
    ctx.moveTo(pool.x1 + 14 + i * 9, wy);
    ctx.lineTo(pool.x2 - 18 - i * 7, wy + Math.sin(time * 3 + i) * 1.5);
    ctx.stroke();
  }
  ctx.restore();
}

function drawPlate(ctx, plate, time) {
  const s = 26;
  const x = plate.x - s / 2;
  const y = WORLD.floorY - 8 + (plate.pressed ? 4 : 0);
  ctx.save();
  ctx.fillStyle = plate.pressed ? '#b45309' : '#57534e';
  ctx.strokeStyle = plate.pressed ? '#fde68a' : '#1c1917';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.roundRect ? ctx.roundRect(x, y, s, 8, 3) : ctx.rect(x, y, s, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = plate.pressed ? '#fbbf24' : '#a8a29e';
  ctx.beginPath();
  ctx.arc(plate.x, y + 1, 3.4, 0, Math.PI * 2);
  ctx.fill();
  if (plate.flash > 0) {
    ctx.globalAlpha = plate.flash / 0.55;
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(plate.x, WORLD.floorY - 6, 18 + (1 - plate.flash / 0.55) * 26, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (!plate.pressed) {
    ctx.globalAlpha = 0.55 + Math.sin(time * 3) * 0.15;
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(plate.x, y - 4);
    ctx.lineTo(plate.x, y - 12);
    ctx.stroke();
  }
  ctx.restore();
}

function drawDoor(ctx, door, time) {
  const bottom = WORLD.floorY;
  const left = door.x - door.w / 2;
  ctx.save();
  // Fixed posts.
  ctx.fillStyle = '#1c1917';
  ctx.fillRect(left - 9, door.top - 14, 8, bottom - door.top + 16);
  ctx.fillRect(left + door.w + 1, door.top - 14, 8, bottom - door.top + 16);
  if (door.open) {
    // Raised slab (retracted into the ceiling).
    ctx.fillStyle = 'rgba(120,53,15,0.55)';
    ctx.fillRect(left, door.top - 26, door.w, 18);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(left, door.top - 26, door.w, 18);
  } else {
    const grad = ctx.createLinearGradient(0, door.top, 0, bottom);
    grad.addColorStop(0, '#92400e');
    grad.addColorStop(0.5, '#78350f');
    grad.addColorStop(1, '#451a03');
    ctx.fillStyle = grad;
    ctx.fillRect(left, door.top, door.w, bottom - door.top);
    ctx.strokeStyle = '#1c1917';
    ctx.lineWidth = 3;
    ctx.strokeRect(left, door.top, door.w, bottom - door.top);
    ctx.strokeStyle = 'rgba(253,230,138,0.55)';
    ctx.lineWidth = 2;
    for (let i = 1; i <= 3; i++) {
      const y = door.top + (bottom - door.top) * (i / 4);
      ctx.beginPath();
      ctx.moveTo(left + 4, y);
      ctx.lineTo(left + door.w - 4, y);
      ctx.stroke();
    }
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(door.x, (door.top + bottom) / 2, 5 + Math.sin(time * 3.5) * 1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// Enemy drawing for the shield bearer: the delivered asset when present,
// otherwise a simple ink-and-brown fallback figure. Health and shield pips stay here.
function drawShieldBearerEnemy(ctx, e, S) {
  if (e.gone) return;
  let alpha = 1;
  if (e.state === 'dead') alpha = 1 - clamp01((e.deadTime - 0.3) / 0.55);
  if (alpha <= 0.01) return;
  const flash = e.hitFlash > 0;
  let animState = 'idle';
  if (e.state === 'dead') animState = 'dead';
  else if (e.shieldHits <= 0) animState = 'broken';
  else if (e.state === 'windup' || e.state === 'attack' || e.state === 'recover') animState = 'attack';
  else if (e.state === 'walk') animState = 'walk';
  const animT = animState === 'dead' ? e.deadTime : S.time + (e.phase || 0);

  ctx.save();
  ctx.globalAlpha *= alpha;
  if (typeof drawShieldBearer === 'function') {
    drawShieldBearer(ctx, {
      x: e.x, y: e.y, facing: e.facing, state: animState,
      t: animT, shieldHits: e.shieldHits, flash,
    });
  } else {
    ctx.translate(e.x, e.y);
    ctx.scale(e.facing === -1 ? -1 : 1, 1);
    ctx.lineCap = 'round';
    ctx.strokeStyle = flash ? '#fffdf5' : '#18181b';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(-6, -40); ctx.lineTo(2, -70);
    ctx.moveTo(-4, -38); ctx.lineTo(-10, -4);
    ctx.moveTo(0, -38); ctx.lineTo(10, -4);
    ctx.moveTo(2, -68); ctx.lineTo(15, -56);
    ctx.stroke();
    ctx.fillStyle = flash ? '#fffdf5' : '#18181b';
    ctx.beginPath();
    ctx.arc(4, -82, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = flash ? '#fde68a' : '#b45309';
    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(8, -62);
    ctx.lineTo(30, -58);
    ctx.lineTo(32, -14);
    ctx.lineTo(10, -12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    for (let i = 0; i < e.shieldHits; i++) {
      ctx.fillStyle = '#fde68a';
      ctx.beginPath();
      ctx.arc(20, -44 + i * 14, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  if (e.state !== 'dead') {
    const h = ENEMY_TYPES[e.type].height;
    const w = 46, x = e.x - w / 2, y = e.y - h - 12;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(17,17,19,0.78)';
    ctx.fillRect(x - 1, y - 1, w + 2, 7);
    ctx.fillStyle = flash ? '#ffffff' : '#b45309';
    ctx.fillRect(x, y, w * clamp01(e.hp / e.maxHp), 5);
    for (let i = 0; i < e.shieldHits; i++) {
      ctx.fillStyle = '#fde68a';
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(x + 6 + i * 11, y - 8, 4.2, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }
}

function drawRopeWeight(ctx, weight, time) {
  const r = weight.r;
  const top = weight.ropeTop;
  ctx.save();
  if (!weight.landed) {
    // Rope from the ceiling anchor down to the weight top.
    ctx.strokeStyle = '#a16207';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(weight.x, top);
    ctx.quadraticCurveTo(weight.x + Math.sin(time * 2 + weight.id) * 2, (top + weight.y - r) / 2, weight.x, weight.y - r);
    ctx.stroke();
    ctx.fillStyle = '#1c1917';
    ctx.beginPath();
    ctx.arc(weight.x, top, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
  if (weight.landed) {
    // Broken rope stub still hanging from the anchor.
    ctx.strokeStyle = 'rgba(161,98,7,0.6)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(weight.x, top);
    ctx.lineTo(weight.x, top + 26);
    ctx.stroke();
  }
  // The weight itself: an ink-stained stone block.
  ctx.translate(weight.x, weight.y);
  ctx.rotate(weight.landed ? 0.12 : Math.sin(time * 1.6 + weight.id) * 0.05);
  ctx.fillStyle = '#44403c';
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  const sides = 7;
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    const rr = r * (0.86 + 0.14 * Math.sin(i * 2.1 + weight.id));
    const px = Math.cos(a) * rr;
    const py = Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#a8a29e';
  ctx.beginPath();
  ctx.arc(-r * 0.28, -r * 0.28, r * 0.22, 0, Math.PI * 2);
  ctx.fill();
  if (weight.falling || weight.flash > 0) {
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, r + 5, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}
