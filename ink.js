// Draws an ink bar at bar.x/bar.y with the given ink state.
function drawInkBar(ctx, ink, bar) {
  const value = ink.value;
  const fraction = ink.fraction;
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.fillStyle = ink.lowFlashTimer > 0 ? bar.lowColor : bar.background;
  ctx.fillRect(bar.x - bar.border, bar.y - bar.border, bar.width + bar.border * 2, bar.height + bar.border * 2);
  ctx.fillStyle = bar.fill;
  ctx.fillRect(bar.x, bar.y, bar.width * fraction, bar.height);
  ctx.font = bar.textFont;
  ctx.fillStyle = bar.textColor;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${Math.floor(value)}`, bar.x + bar.width - 4, bar.y + bar.height / 2 + 0.5);
  ctx.restore();
}

// Ink resource: regenerates over time, pays for placed items, and renders its bar.
class Ink {
  constructor() {
    this.max = CONFIG.ink.max;
    this.value = CONFIG.ink.startValue;
    this.lowFlashTimer = 0;
  }

  get fraction() {
    if (!(this.max > 0)) return 0;
    return Math.max(0, Math.min(1, this.value / this.max));
  }

  update(dt) {
    this.value = Math.min(this.max, this.value + CONFIG.ink.regenPerSecond * dt);
    this.lowFlashTimer = Math.max(0, this.lowFlashTimer - dt);
  }

  canSpend(cost) {
    return this.value >= cost;
  }

  spend(cost) {
    if (!this.canSpend(cost)) return false;
    this.value -= cost;
    return true;
  }

  flashLow() {
    this.lowFlashTimer = CONFIG.ink.lowFlashDuration;
  }

  reset() {
    this.value = CONFIG.ink.startValue;
    this.lowFlashTimer = 0;
  }

  render(ctx) {
    drawInkBar(ctx, this, CONFIG.ink.bar);
  }
}
