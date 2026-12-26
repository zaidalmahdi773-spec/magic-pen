// Pointer/touch drawing capture. Produces gesture data consumed by later tasks.
class DrawingInput {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.config = CONFIG.drawing;
    this.owner = options.owner || this.config.owner;
    this.enabled = true;

    this.onGesture = null;
    this.clock = 0;
    this.current = { strokes: [] };
    this.activeStroke = null;
    this.activePointerId = null;
    this.gestureStartClock = 0;
    this.gestureTimer = null;
    this.fading = [];
    this.lastGesture = null;
    this.lastRejected = null;
    this.gestureCount = 0;

    canvas.style.touchAction = 'none';

    this.handlePointerDown = (event) => this.onPointerDown(event);
    this.handlePointerMove = (event) => this.onPointerMove(event);
    this.handlePointerUp = (event) => this.onPointerUp(event);
    this.handlePointerCancel = (event) => this.onPointerCancel(event);

    canvas.addEventListener('pointerdown', this.handlePointerDown);
    canvas.addEventListener('pointermove', this.handlePointerMove);
    canvas.addEventListener('pointerup', this.handlePointerUp);
    canvas.addEventListener('pointercancel', this.handlePointerCancel);
  }

  setEnabled(value) {
    this.enabled = Boolean(value);
    if (!this.enabled) {
      this.cancelActiveStroke();
      this.current = { strokes: [] };
      this.gestureTimer = null;
    }
  }

  toCanvasPoint(event) {
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = this.canvas.width / rect.width;
    const scaleY = this.canvas.height / rect.height;
    const x = (event.clientX - rect.left) * scaleX;
    const y = (event.clientY - rect.top) * scaleY;
    return {
      x: Math.max(0, Math.min(this.canvas.width, x)),
      y: Math.max(0, Math.min(this.canvas.height, y)),
    };
  }

  onPointerDown(event) {
    if (!this.enabled) return;
    if (this.activePointerId !== null) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;

    event.preventDefault();
    try {
      if (typeof this.canvas.setPointerCapture === 'function') {
        this.canvas.setPointerCapture(event.pointerId);
      }
    } catch (error) {
      // Pointer capture is optional (e.g. synthetic events).
    }

    this.activePointerId = event.pointerId;
    this.gestureTimer = null;
    if (this.current.strokes.length === 0) this.gestureStartClock = this.clock;

    const point = this.toCanvasPoint(event);
    point.t = this.clock - this.gestureStartClock;
    this.activeStroke = [point];
  }

  onPointerMove(event) {
    if (this.activePointerId === null || event.pointerId !== this.activePointerId) return;
    if (!this.activeStroke) return;
    if (this.activeStroke.length >= this.config.maxPointsPerStroke) return;

    const point = this.toCanvasPoint(event);
    const last = this.activeStroke[this.activeStroke.length - 1];
    const distance = Math.hypot(point.x - last.x, point.y - last.y);
    if (distance < this.config.minPointDistance) return;

    point.t = this.clock - this.gestureStartClock;
    this.activeStroke.push(point);
  }

  onPointerUp(event) {
    if (this.activePointerId === null || event.pointerId !== this.activePointerId) return;

    const stroke = this.activeStroke;
    if (stroke && stroke.length < this.config.maxPointsPerStroke) {
      const point = this.toCanvasPoint(event);
      const last = stroke[stroke.length - 1];
      if (Math.hypot(point.x - last.x, point.y - last.y) > 0) {
        point.t = this.clock - this.gestureStartClock;
        stroke.push(point);
      }
    }

    if (stroke) {
      let length = 0;
      for (let i = 1; i < stroke.length; i++) {
        length += Math.hypot(stroke[i].x - stroke[i - 1].x, stroke[i].y - stroke[i - 1].y);
      }
      if (length >= this.config.minStrokeLength) {
        this.current.strokes.push(stroke);
      }
    }

    this.cancelActiveStroke();

    if (this.current.strokes.length >= this.config.maxStrokesPerGesture) {
      this.completeGesture();
    } else if (this.current.strokes.length > 0) {
      this.gestureTimer = 0;
    }
  }

  onPointerCancel(event) {
    if (this.activePointerId === null || event.pointerId !== this.activePointerId) return;
    this.cancelActiveStroke();
    if (this.current.strokes.length > 0) this.gestureTimer = 0;
  }

  cancelActiveStroke() {
    if (this.activePointerId !== null) {
      try {
        if (typeof this.canvas.releasePointerCapture === 'function') {
          this.canvas.releasePointerCapture(this.activePointerId);
        }
      } catch (error) {
        // Pointer capture may not be held.
      }
    }
    this.activeStroke = null;
    this.activePointerId = null;
  }

  // True while a stroke is being drawn or a gesture waits for completion.
  isGestureActive() {
    return this.enabled && (this.activePointerId !== null || this.current.strokes.length > 0);
  }

  update(dt) {
    this.clock += dt;

    if (this.activePointerId === null && this.current.strokes.length > 0 && this.gestureTimer !== null) {
      this.gestureTimer += dt;
      if (this.gestureTimer >= this.config.gestureTimeout) this.completeGesture();
    }

    for (let i = this.fading.length - 1; i >= 0; i--) {
      this.fading[i].age += dt;
      if (this.fading[i].age >= this.config.fadeDuration) this.fading.splice(i, 1);
    }
  }

  completeGesture() {
    const strokes = this.current.strokes;
    this.gestureTimer = null;

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    let pointCount = 0;
    let duration = 0;

    for (const stroke of strokes) {
      for (const point of stroke) {
        minX = Math.min(minX, point.x);
        minY = Math.min(minY, point.y);
        maxX = Math.max(maxX, point.x);
        maxY = Math.max(maxY, point.y);
        duration = Math.max(duration, point.t);
        pointCount++;
      }
    }

    const width = maxX - minX;
    const height = maxY - minY;
    const bounds = {
      minX, minY, maxX, maxY, width, height,
      centerX: (minX + maxX) / 2,
      centerY: (minY + maxY) / 2,
    };

    this.current = { strokes: [] };
    this.fading.push({ strokes, age: 0 });

    if (Math.max(width, height) < this.config.minGestureSize) {
      this.lastRejected = { reason: 'too_small', bounds };
      return;
    }

    this.gestureCount += 1;
    const gesture = {
      id: this.gestureCount,
      owner: this.owner,
      strokes,
      bounds,
      pointCount,
      strokeCount: strokes.length,
      duration,
    };
    this.lastGesture = gesture;
    this.lastRejected = null;
    if (typeof this.onGesture === 'function') this.onGesture(gesture);
  }

  clear() {
    this.cancelActiveStroke();
    this.current = { strokes: [] };
    this.fading = [];
    this.gestureTimer = null;
  }

  traceStroke(ctx, stroke) {
    if (!stroke || stroke.length === 0) return;
    ctx.beginPath();
    ctx.moveTo(stroke[0].x, stroke[0].y);
    for (let i = 1; i < stroke.length; i++) {
      ctx.lineTo(stroke[i].x, stroke[i].y);
    }
    if (stroke.length > 1) ctx.stroke();
  }

  render(ctx) {
    const d = this.config;
    ctx.save();
    ctx.strokeStyle = CONFIG.colors[this.owner];
    ctx.lineWidth = d.lineWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (const item of this.fading) {
      ctx.globalAlpha = d.strokeAlpha * Math.max(0, 1 - item.age / d.fadeDuration);
      for (const stroke of item.strokes) this.traceStroke(ctx, stroke);
    }

    ctx.globalAlpha = d.strokeAlpha;
    for (const stroke of this.current.strokes) this.traceStroke(ctx, stroke);
    this.traceStroke(ctx, this.activeStroke);
    ctx.restore();
  }

  renderDebug(ctx) {
    if (!CONFIG.debug.showGestureInfo) return;
    const d = this.config.debug;
    const showBounds = CONFIG.debug.showGestureBounds;

    ctx.save();
    ctx.font = d.font;
    ctx.fillStyle = d.color;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';

    let label = 'draw to test';
    if (this.lastGesture) {
      const b = this.lastGesture.bounds;
      label = `gesture #${this.lastGesture.id} strokes=${this.lastGesture.strokeCount} ` +
        `points=${this.lastGesture.pointCount} size=${Math.round(b.width)}x${Math.round(b.height)} ` +
        `dur=${this.lastGesture.duration.toFixed(2)}s`;
    } else if (this.lastRejected) {
      label = `rejected: ${this.lastRejected.reason}`;
    }
    ctx.fillText(label, d.textPadding, d.textPadding);

    if (showBounds) {
      const bounds = this.lastGesture ? this.lastGesture.bounds : (this.lastRejected ? this.lastRejected.bounds : null);
      if (bounds) {
        ctx.globalAlpha = d.boundsAlpha;
        ctx.strokeStyle = d.color;
        ctx.lineWidth = d.boundsLineWidth;
        if (typeof ctx.setLineDash === 'function') ctx.setLineDash(d.boundsDash);
        ctx.strokeRect(bounds.minX, bounds.minY, bounds.width, bounds.height);
      }
    }
    ctx.restore();
  }

  destroy() {
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    this.canvas.removeEventListener('pointermove', this.handlePointerMove);
    this.canvas.removeEventListener('pointerup', this.handlePointerUp);
    this.canvas.removeEventListener('pointercancel', this.handlePointerCancel);
  }
}
