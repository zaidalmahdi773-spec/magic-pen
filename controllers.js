// Controllers translate input into simulation commands.
class PlayerController {
  constructor(side) {
    this.side = side;
  }

  update(dt, view) {}

  drainCommands() {
    return [];
  }
}

class NullController extends PlayerController {
}

class ScriptedController extends PlayerController {
  constructor(side, script = []) {
    super(side);
    this.script = Array.isArray(script) ? script.slice() : [];
    this.issued = new Set();
    this.commands = [];
  }

  update(dt, view) {
    const time = view && typeof view.time === 'number' && Number.isFinite(view.time) ? view.time : NaN;
    for (let i = 0; i < this.script.length; i++) {
      if (this.issued.has(i)) continue;
      const entry = this.script[i];
      if (!entry || typeof entry !== 'object') continue;
      const at = typeof entry.at === 'number' && Number.isFinite(entry.at) ? entry.at : 0;
      if (Number.isFinite(time) && time >= at) {
        this.issued.add(i);
        this.commands.push(entry.command);
      }
    }
  }

  drainCommands() {
    const drained = this.commands;
    this.commands = [];
    return drained;
  }
}

class HumanDrawController extends PlayerController {
  constructor(side, { drawing, recognizer, onRecognized } = {}) {
    super(side);
    this.drawing = drawing || null;
    this.recognizer = recognizer || null;
    this.onRecognized = typeof onRecognized === 'function' ? onRecognized : null;
    this.lastRecognition = null;
    this.commands = [];
    if (this.drawing) {
      this.drawing.onGesture = (gesture) => this.handleGesture(gesture);
    }
  }

  handleGesture(gesture) {
    if (!this.recognizer) return;
    const result = this.recognizer.recognize(gesture);
    this.lastRecognition = result;
    if (this.onRecognized) this.onRecognized(result, gesture);
    if (result && result.accepted) {
      this.commands.push({
        type: 'place',
        side: this.side,
        item: result.label,
        x: gesture.bounds.centerX,
        y: gesture.bounds.centerY,
        meta: { recognition: result, bounds: gesture.bounds },
      });
    }
  }

  drainCommands() {
    const drained = this.commands;
    this.commands = [];
    return drained;
  }
}
