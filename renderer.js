// Canvas rendering stages moved out of game.js. No simulation logic lives here.
const TOAST_MARGIN_X = 40; // Keeps the toast text inside the canvas horizontally.
const TOAST_MIN_Y = 20; // Keeps the toast text inside the canvas vertically.
const RECOGNITION_DEBUG_LINE_HEIGHT = 18; // Second debug line sits below gesture info.

function drawBackground(ctx) {
  const { width, height, background, ground, groundLine, groundLineHeight } = CONFIG.canvas;

  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = ground;
  ctx.fillRect(0, CONFIG.groundY, width, height - CONFIG.groundY);

  ctx.fillStyle = groundLine;
  ctx.fillRect(0, CONFIG.groundY, width, groundLineHeight);
}

function drawHealthBar(ctx, fighter) {
  const { width, height, offsetY, borderWidth, background, fill: fillColor } = CONFIG.healthBar;
  const left = fighter.x - width / 2;
  const bottom = fighter.y - CONFIG.stick.height - offsetY;
  const top = bottom - height - borderWidth * 2;

  // Dark outer rectangle acts as both the border and the empty track.
  ctx.fillStyle = background;
  ctx.fillRect(left - borderWidth, top, width + borderWidth * 2, height + borderWidth * 2);

  const ratio = Math.max(0, fighter.hp / CONFIG.fighter.maxHp);
  const fillWidth = width * ratio;
  if (fillWidth > 0) {
    ctx.fillStyle = fillColor;
    ctx.fillRect(left + (width - fillWidth) / 2, top + borderWidth, fillWidth, height);
  }
}

function drawFighter(ctx, fighter) {
  drawStickFigure(ctx, fighter);
}

function drawToast(ctx, toast, owner) {
  if (!toast) return;
  const { toastDuration, toastRise, toastFont, toastRejectedColor } = CONFIG.recognizer;
  const progress = Math.max(0, Math.min(1, toast.age / toastDuration));
  const alpha = 1 - progress;
  const x = Math.max(TOAST_MARGIN_X, Math.min(CONFIG.canvas.width - TOAST_MARGIN_X, toast.x));
  const y = Math.max(TOAST_MIN_Y, toast.y - toastRise * progress);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = toastFont;
  ctx.textAlign = 'center';
  ctx.fillStyle = toast.accepted ? CONFIG.colors[owner] : toastRejectedColor;
  ctx.fillText(toast.text, x, y);
  ctx.restore();
}

function drawRecognitionDebug(ctx, result) {
  if (!CONFIG.debug.showGestureInfo || !result) return;
  const d = CONFIG.drawing.debug;
  let text;
  if (result.accepted) {
    text = `recognized: ${result.label} d=${result.distance.toFixed(3)} score=${result.score.toFixed(2)} margin=${result.margin.toFixed(2)}`;
    if (result.second) text += ` | 2nd: ${result.second.label} d=${result.second.distance.toFixed(3)}`;
  } else {
    const parts = [];
    if (result.best) parts.push(`best ${result.best.label} d=${result.best.distance.toFixed(3)}`);
    if (result.second) parts.push(`2nd: ${result.second.label} d=${result.second.distance.toFixed(3)}`);
    text = `rejected(${result.reason})` + (parts.length > 0 ? `: ${parts.join(' | ')}` : '');
  }
  ctx.save();
  ctx.font = d.font;
  ctx.fillStyle = d.color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(text, d.textPadding, d.textPadding + RECOGNITION_DEBUG_LINE_HEIGHT);
  ctx.restore();
}

function drawPlacementDebug(ctx, placement, recognition, ink) {
  if (!CONFIG.debug.showGestureInfo || !placement) return;
  const d = CONFIG.drawing.debug;
  const inkValue = ink && typeof ink.value === 'number' ? ink.value : 0;
  let text;
  if (placement.ok && placement.item) {
    text = `place: ok ${placement.item.type} id=${placement.item.id} ink=${inkValue.toFixed(1)}`;
  } else if (placement.ok && placement.equipped && placement.def) {
    text = `place: ok ${placement.def.type} equipped ink=${inkValue.toFixed(1)}`;
  } else {
    const label = (recognition && recognition.label) || '?';
    text = `place: FAILED(${placement.reason}) ${label} ink=${inkValue.toFixed(1)}`;
  }
  ctx.save();
  ctx.font = d.font;
  ctx.fillStyle = d.color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(text, d.textPadding, d.textPadding + 36);
  ctx.restore();
}

// Small focus-credit bar drawn under the ink bar while drawing or refilling.
function drawFocusBar(ctx, focus, bar) {
  const ratio = focus.max > 0 ? Math.max(0, Math.min(1, focus.credit / focus.max)) : 0;
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.fillStyle = bar.background;
  ctx.fillRect(bar.x, bar.y, bar.width, bar.height);
  ctx.fillStyle = bar.fill;
  ctx.fillRect(bar.x, bar.y, bar.width * ratio, bar.height);
  ctx.restore();
}

class Renderer {
  constructor(ctx) {
    this.ctx = ctx;
  }

  render(frame, hooks = {}) {
    const ctx = this.ctx;
    const sim = frame.sim;
    const ui = frame.ui || {};
    const drawing = frame.drawing;
    const inkSide = frame.inkSide || CONFIG.drawing.owner;
    const enemySide = inkSide === 'blue' ? 'red' : 'blue';
    const onStage = hooks && typeof hooks.onStage === 'function' ? hooks.onStage : null;
    const stage = (name, draw) => {
      if (onStage) onStage(name);
      draw();
    };

    stage('background', () => drawBackground(ctx));
    stage('healthBar:blue', () => drawHealthBar(ctx, sim.fighters.blue));
    stage('healthBar:red', () => drawHealthBar(ctx, sim.fighters.red));
    stage('world', () => sim.world.render(ctx));
    stage('fighter:blue', () => drawFighter(ctx, sim.fighters.blue));
    stage('fighter:red', () => drawFighter(ctx, sim.fighters.red));
    stage('equipment:blue', () => {
      drawEquipment(ctx, sim.fighters.blue);
      drawEquipmentHud(ctx, sim.fighters.blue);
    });
    stage('equipment:red', () => {
      drawEquipment(ctx, sim.fighters.red);
      drawEquipmentHud(ctx, sim.fighters.red);
    });
    stage('chargeOrb:blue', () => drawChargeOrb(ctx, sim.fighters.blue));
    stage('chargeOrb:red', () => drawChargeOrb(ctx, sim.fighters.red));
    stage('projectiles', () => sim.projectiles.render(ctx));
    stage('drawing', () => drawing.render(ctx));
    stage('drawingDebug', () => drawing.renderDebug(ctx));
    stage('toast', () => drawToast(ctx, ui.toast, drawing && drawing.owner !== undefined ? drawing.owner : inkSide));
    stage('toast:enemy', () => {
      const enemyToast = ui.enemyToast || null;
      if (!enemyToast) return;
      drawToast(ctx, enemyToast, enemyToast.side || enemySide);
    });
    stage('recognitionDebug', () => drawRecognitionDebug(ctx, ui.lastRecognition));
    stage('placementDebug', () => drawPlacementDebug(ctx, ui.lastPlacement, ui.lastRecognition, sim.inks ? sim.inks[inkSide] : null));
    stage('ink', () => {
      sim.inks[inkSide].render(ctx);
      if (frame.focus && (frame.focus.active || frame.focus.credit < frame.focus.max)) {
        drawFocusBar(ctx, frame.focus, CONFIG.focus.bar);
      }
    });
    stage('inkEnemy', () => {
      if (!frame.showEnemyInk) return;
      const ink = sim.inks ? sim.inks[enemySide] : null;
      if (ink && typeof drawInkBar === 'function') drawInkBar(ctx, ink, CONFIG.ink.enemyBar);
    });
    stage('chips', () => sim.world.renderChips(ctx, sim.inks[inkSide], inkSide));
  }
}

Renderer.STAGES = Object.freeze([
  'background',
  'healthBar:blue',
  'healthBar:red',
  'world',
  'fighter:blue',
  'fighter:red',
  'equipment:blue',
  'equipment:red',
  'chargeOrb:blue',
  'chargeOrb:red',
  'projectiles',
  'drawing',
  'drawingDebug',
  'toast',
  'toast:enemy',
  'recognitionDebug',
  'placementDebug',
  'ink',
  'inkEnemy',
  'chips',
]);
