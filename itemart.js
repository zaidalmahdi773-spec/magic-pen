// Item drawing only; no game logic. Visual polish belongs here.
const CRACK_COLOR = 'rgba(0,0,0,0.6)';
const CRACK_FLASH_ALPHA = 0.6;
const CRACK_LINE_WIDTH = 1;
const CRACK_ZIGZAG = 0.3; // Portion of wall width per zigzag segment.

function drawItemArt(ctx, item, scale, alpha) {
  const drawScale = Math.max(0, Math.min(1, scale));
  const drawAlpha = Math.max(0, Math.min(1, alpha));
  const color = (CONFIG.colors && CONFIG.colors[item.owner]) || '#94a3b8';
  const w = item.width;
  const h = item.height;
  const halfW = w / 2;
  const bottom = item.y;
  const worldConfig = CONFIG.world;
  const flashDuration = worldConfig.hitFlashDuration;
  const hitFlash = Math.max(0, Math.min(flashDuration, item.hitFlash || 0));
  const flashRatio = flashDuration > 0 ? hitFlash / flashDuration : 0;
  const shakeSign = Math.sin((item.age || 0) * 60) >= 0 ? 1 : -1;
  const shakeX = hitFlash > 0 ? worldConfig.hitShake * flashRatio * shakeSign : 0;
  const durability = Number.isFinite(item.durability) ? item.durability : null;
  const maxDurability = Number.isFinite(item.maxDurability) ? item.maxDurability : null;

  ctx.save();
  ctx.translate(shakeX, 0);
  ctx.globalAlpha = drawAlpha;

  if (item.type === 'wall') {
    const drawHeight = h * drawScale;
    const top = bottom - drawHeight;
    const left = item.x - halfW;
    ctx.fillStyle = color;
    ctx.globalAlpha = drawAlpha * 0.85;
    ctx.fillRect(left, top, w, drawHeight);
    ctx.globalAlpha = drawAlpha * 0.7;
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2;
    ctx.strokeRect(left, top, w, drawHeight);
    ctx.globalAlpha = drawAlpha * 0.3;
    ctx.lineWidth = 1;
    for (let i = 1; i <= 3; i++) {
      const y = top + (drawHeight * i) / 4;
      ctx.beginPath();
      ctx.moveTo(left, y);
      ctx.lineTo(left + w, y);
      ctx.stroke();
    }

    // Deterministic cracks: one per lost durability point.
    if (durability !== null && maxDurability !== null && maxDurability > 0) {
      const crackCount = Math.max(0, maxDurability - durability);
      const crackHalfHeight = Math.min(5, drawHeight * 0.06);
      ctx.strokeStyle = CRACK_COLOR;
      ctx.lineWidth = CRACK_LINE_WIDTH;
      ctx.globalAlpha = drawAlpha * 0.8;
      for (let i = 0; i < crackCount; i++) {
        const cy = top + (drawHeight * (i + 0.5)) / maxDurability;
        ctx.beginPath();
        ctx.moveTo(left + 2, cy - crackHalfHeight);
        ctx.lineTo(left + w * CRACK_ZIGZAG, cy);
        ctx.lineTo(left + w * (1 - CRACK_ZIGZAG), cy + crackHalfHeight);
        ctx.lineTo(left + w - 2, cy - crackHalfHeight * 0.4);
        ctx.stroke();
      }
    }

    if (flashRatio > 0) {
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = drawAlpha * CRACK_FLASH_ALPHA * flashRatio;
      ctx.fillRect(left, top, w, drawHeight);
    }
  } else if (item.type === 'sword') {
    ctx.translate(item.x, bottom);
    ctx.scale(1, drawScale);
    const bladeStart = -halfW;
    const bladeEnd = halfW - w * 0.2;
    const handleEnd = halfW;
    ctx.globalAlpha = drawAlpha;
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(bladeStart, -3);
    ctx.lineTo(bladeEnd, -3);
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(bladeEnd, -h);
    ctx.lineTo(bladeEnd, 0);
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(bladeEnd, -3);
    ctx.lineTo(handleEnd, -3);
    ctx.stroke();
    if (flashRatio > 0) {
      ctx.globalAlpha = drawAlpha * CRACK_FLASH_ALPHA * flashRatio;
      ctx.strokeStyle = '#ffffff';
      ctx.lineCap = 'round';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(bladeStart, -3);
      ctx.lineTo(bladeEnd, -3);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(bladeEnd, -h);
      ctx.lineTo(bladeEnd, 0);
      ctx.stroke();
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(bladeEnd, -3);
      ctx.lineTo(handleEnd, -3);
      ctx.stroke();
    }
  } else if (item.type === 'shield') {
    ctx.translate(item.x, bottom);
    ctx.scale(1, drawScale);
    const radius = halfW;
    const cy = -h / 2;
    ctx.fillStyle = color;
    ctx.globalAlpha = drawAlpha * 0.85;
    ctx.beginPath();
    ctx.arc(0, cy, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = drawAlpha * 0.85;
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, cy, radius * 0.55, 0, Math.PI * 2);
    ctx.stroke();
    if (flashRatio > 0) {
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = drawAlpha * CRACK_FLASH_ALPHA * flashRatio;
      ctx.beginPath();
      ctx.arc(0, cy, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    const drawHeight = h * drawScale;
    const left = item.x - halfW;
    const top = bottom - drawHeight;
    ctx.fillStyle = '#64748b';
    ctx.globalAlpha = drawAlpha;
    ctx.fillRect(left, top, w, drawHeight);
    if (flashRatio > 0) {
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = drawAlpha * CRACK_FLASH_ALPHA * flashRatio;
      ctx.fillRect(left, top, w, drawHeight);
    }
  }

  ctx.restore();
}

function drawItemDurability(ctx, item, alpha) {
  if (!item || item.state === 'despawning' || item.state === 'dead') return;
  const pips = CONFIG.world.pips;
  const max = item.maxDurability;
  if (!Number.isFinite(max) || max <= 0) return;
  const drawAlpha = Math.max(0, Math.min(1, alpha));
  const totalWidth = max * pips.width + (max - 1) * pips.gap;
  const startX = item.x - totalWidth / 2;
  const y = item.y - item.height - pips.offsetY - pips.height;

  ctx.save();
  ctx.globalAlpha = drawAlpha;
  for (let i = 0; i < max; i++) {
    ctx.fillStyle = i < item.durability ? pips.filled : pips.empty;
    ctx.fillRect(startX + i * (pips.width + pips.gap), y, pips.width, pips.height);
  }
  ctx.restore();
}

function drawItemIcon(ctx, type, x, y, size, color = '#e2e8f0') {
  const s = size;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (type === 'wall') {
    const lineWidth = Math.max(2, s * 0.22);
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    ctx.moveTo(x + s * 0.5, y + s * 0.1);
    ctx.lineTo(x + s * 0.5, y + s * 0.9);
    ctx.stroke();
  } else if (type === 'sword') {
    ctx.lineWidth = Math.max(2, s * 0.12);
    ctx.beginPath();
    ctx.moveTo(x + s * 0.18, y + s * 0.82);
    ctx.lineTo(x + s * 0.82, y + s * 0.18);
    ctx.stroke();
    ctx.lineWidth = Math.max(2, s * 0.1);
    ctx.beginPath();
    ctx.moveTo(x + s * 0.12, y + s * 0.58);
    ctx.lineTo(x + s * 0.42, y + s * 0.88);
    ctx.stroke();
  } else if (type === 'shield') {
    ctx.lineWidth = Math.max(2, s * 0.11);
    ctx.beginPath();
    ctx.arc(x + s * 0.5, y + s * 0.5, s * 0.36, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#64748b';
    ctx.fillRect(x + s * 0.25, y + s * 0.25, s * 0.5, s * 0.5);
  }

  ctx.restore();
}

function strokeSegment(ctx, from, to) {
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);
  ctx.stroke();
}

function drawEquipment(ctx, fighter) {
  if (!fighter || fighter.state === 'dead') return;
  const equipment = fighter.equipment;
  const pose = fighter.pose;
  if (!equipment || !pose || (!equipment.weapon && !equipment.offhand)) return;
  const alpha = typeof pose.alpha === 'number' ? pose.alpha : 1;
  if (!(alpha > 0)) return;

  const cfg = CONFIG.equipment;
  const flashDuration = CONFIG.world.hitFlashDuration;
  const flashAlpha = (entry) => {
    const flash = Number.isFinite(entry.hitFlash) ? entry.hitFlash : 0;
    if (flash <= 0 || flashDuration <= 0) return 0;
    return Math.max(0, Math.min(1, flash / flashDuration));
  };

  // Sword: blade points where the forearm points, guard sits at the hand.
  const weapon = equipment.weapon;
  const hand = pose.frontHand;
  const elbow = pose.frontElbow;
  if (weapon && hand && elbow) {
    const dx = hand.x - elbow.x;
    const dy = hand.y - elbow.y;
    const length = Math.hypot(dx, dy);
    if (length > 1e-6) {
      const ux = dx / length;
      const uy = dy / length;
      const px = -uy;
      const py = ux;
      const s = cfg.sword;
      const bladeEnd = { x: hand.x + ux * s.bladeLength, y: hand.y + uy * s.bladeLength };
      const hiltEnd = { x: hand.x - ux * s.hiltLength, y: hand.y - uy * s.hiltLength };
      const guardA = { x: hand.x + px * s.guardLength / 2, y: hand.y + py * s.guardLength / 2 };
      const guardB = { x: hand.x - px * s.guardLength / 2, y: hand.y - py * s.guardLength / 2 };

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.lineCap = 'butt';
      ctx.strokeStyle = s.outline;
      ctx.lineWidth = s.bladeWidth + 1.5;
      strokeSegment(ctx, hand, bladeEnd);
      ctx.strokeStyle = s.bladeColor;
      ctx.lineWidth = s.bladeWidth;
      strokeSegment(ctx, hand, bladeEnd);
      ctx.strokeStyle = s.outline;
      ctx.lineWidth = 2;
      strokeSegment(ctx, guardA, guardB);
      strokeSegment(ctx, hand, hiltEnd);

      const flash = flashAlpha(weapon);
      if (flash > 0) {
        ctx.globalAlpha = alpha * flash;
        ctx.strokeStyle = cfg.flashColor;
        ctx.lineWidth = s.bladeWidth;
        strokeSegment(ctx, hand, bladeEnd);
      }
      ctx.restore();
    }
  }

  // Shield: disc on the off hand, pushed a little toward the facing side.
  const offhand = equipment.offhand;
  const backHand = pose.backHand;
  if (offhand && backHand) {
    const s = cfg.shield;
    const dir = fighter.facing >= 0 ? 1 : -1;
    const cx = backHand.x + dir * s.offsetX;
    const cy = backHand.y;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = s.fill;
    ctx.beginPath();
    ctx.arc(cx, cy, s.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = s.rim;
    ctx.lineWidth = s.rimWidth;
    ctx.beginPath();
    ctx.arc(cx, cy, s.radius, 0, Math.PI * 2);
    ctx.stroke();

    const flash = flashAlpha(offhand);
    if (flash > 0) {
      ctx.globalAlpha = alpha * flash;
      ctx.fillStyle = cfg.flashColor;
      ctx.beginPath();
      ctx.arc(cx, cy, s.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawEquipmentHud(ctx, fighter) {
  if (!fighter || !fighter.equipment) return;
  const equipment = fighter.equipment;
  const entries = [];
  if (equipment.weapon) entries.push(equipment.weapon);
  if (equipment.offhand) entries.push(equipment.offhand);
  if (entries.length === 0) return;

  const hud = CONFIG.equipment.hud;
  const bar = CONFIG.healthBar;
  const left = fighter.x - bar.width / 2;
  const barBottom = fighter.y - CONFIG.stick.height - bar.offsetY;
  const barTop = barBottom - bar.height - bar.borderWidth * 2;
  let rowTop = barTop - hud.offsetY - hud.iconSize;

  ctx.save();
  ctx.globalAlpha = 1;
  for (const entry of entries) {
    drawItemIcon(ctx, entry.type, left, rowTop, hud.iconSize, hud.iconColor);

    const pipX = left + hud.iconSize + hud.pipGap;
    const pipY = rowTop + (hud.iconSize - hud.pipHeight) / 2;
    for (let i = 0; i < entry.maxDurability; i++) {
      ctx.fillStyle = i < entry.durability ? CONFIG.world.pips.filled : CONFIG.world.pips.empty;
      ctx.fillRect(pipX + i * (hud.pipWidth + hud.pipGap), pipY, hud.pipWidth, hud.pipHeight);
    }

    const lifeY = rowTop + hud.iconSize + 1;
    const lifeWidth = hud.iconSize + hud.pipGap + entry.maxDurability * (hud.pipWidth + hud.pipGap);
    ctx.fillStyle = CONFIG.world.pips.empty;
    ctx.fillRect(left, lifeY, lifeWidth, hud.lifeBarHeight);
    const ratio = entry.lifetime > 0 ? Math.max(0, Math.min(1, (entry.lifetime - entry.age) / entry.lifetime)) : 0;
    if (ratio > 0) {
      ctx.fillStyle = CONFIG.world.pips.filled;
      ctx.fillRect(left, lifeY, lifeWidth * ratio, hud.lifeBarHeight);
    }

    rowTop -= hud.iconSize + hud.lifeBarHeight + hud.rowGap + 1;
  }
  ctx.restore();
}

function projectileColor(side) {
  return (CONFIG.colors && CONFIG.colors[side]) || '#94a3b8';
}

function drawChargeOrb(ctx, fighter) {
  if (!fighter || fighter.state !== 'charge') return;
  const hand = fighter.pose && fighter.pose.frontHand;
  if (!hand) return;

  const maxRadius = CONFIG.combat.chargeOrbMaxRadius;
  const progress = Math.max(0, Math.min(1, fighter.chargeProgress));
  const eased = 1 - (1 - progress) * (1 - progress);
  const radius = maxRadius * eased;
  const color = projectileColor(fighter.side);

  ctx.save();
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.3;
  ctx.beginPath();
  ctx.arc(hand.x, hand.y, radius * 1.8, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalAlpha = 1;
  ctx.beginPath();
  ctx.arc(hand.x, hand.y, radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.globalAlpha = 0.8;
  ctx.beginPath();
  ctx.arc(hand.x, hand.y, radius * 0.45, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawProjectileArt(ctx, projectile) {
  if (!projectile) return;
  const color = projectileColor(projectile.side);
  const radius = projectile.radius;
  const x = projectile.x;
  const y = projectile.y;

  if (projectile.state === 'flying') {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineWidth = radius;
    ctx.strokeStyle = color;

    const tailLength = radius * 3;
    const tailStart = x - projectile.dir * radius;
    const tailEnd = x - projectile.dir * (radius + tailLength);
    if (typeof ctx.createLinearGradient === 'function') {
      const gradient = ctx.createLinearGradient(tailStart, y, tailEnd, y);
      gradient.addColorStop(0, 'rgba(0,0,0,0.4)');
      gradient.addColorStop(1, 'rgba(148,163,184,0)');
      ctx.strokeStyle = gradient;
      ctx.globalAlpha = 0.5;
      ctx.beginPath();
      ctx.moveTo(tailStart, y);
      ctx.lineTo(tailEnd, y);
      ctx.stroke();
    } else {
      const midX = (tailStart + tailEnd) / 2;
      ctx.globalAlpha = 0.5;
      ctx.beginPath();
      ctx.moveTo(tailStart, y);
      ctx.lineTo(midX, y);
      ctx.stroke();
      ctx.globalAlpha = 0.1;
      ctx.beginPath();
      ctx.moveTo(midX, y);
      ctx.lineTo(tailEnd, y);
      ctx.stroke();
    }

    ctx.globalAlpha = 1;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.arc(x, y, radius * 0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (projectile.state === 'impact') {
    const duration = CONFIG.combat.impactDuration;
    const progress = duration > 0
      ? Math.max(0, Math.min(1, projectile.impactAge / duration))
      : 1;
    const ringRadius = radius * (1 + 2 * progress);
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, 1 - progress));
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(projectile.impactX, y, ringRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}
