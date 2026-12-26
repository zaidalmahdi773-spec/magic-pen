// Enemy placement toasts appear near the enemy head (this far above its top).
const ENEMY_TOAST_HEAD_OFFSET = 40;
const AI_DIFFICULTIES = ['easy', 'normal', 'hard'];

// Reads ?ai=off|easy|normal|hard and ?blueai=easy|normal|hard; unknown values are ignored.
function parseModeQuery(search) {
  const defaultDifficulty = CONFIG.ai && typeof CONFIG.ai.difficulty === 'string' ? CONFIG.ai.difficulty : 'normal';
  const result = {
    red: CONFIG.players ? CONFIG.players.red : 'none',
    blue: CONFIG.players ? CONFIG.players.blue : 'none',
    redDifficulty: defaultDifficulty,
    blueDifficulty: defaultDifficulty,
    fx: true,
  };
  const text = typeof search === 'string' ? search.replace(/^\?/, '') : '';
  if (!text) return result;
  for (const part of text.split('&')) {
    if (!part) continue;
    const eq = part.indexOf('=');
    const rawKey = eq === -1 ? part : part.slice(0, eq);
    const rawValue = eq === -1 ? '' : part.slice(eq + 1);
    let key;
    let value;
    try {
      key = decodeURIComponent(rawKey);
      value = decodeURIComponent(rawValue);
    } catch (error) {
      continue;
    }
    if (key === 'ai') {
      if (value === 'off') {
        result.red = 'none';
      } else if (AI_DIFFICULTIES.includes(value)) {
        result.red = 'ai';
        result.redDifficulty = value;
      }
    } else if (key === 'blueai') {
      if (AI_DIFFICULTIES.includes(value)) {
        result.blue = 'ai';
        result.blueDifficulty = value;
      }
    } else if (key === 'fx') {
      if (value === 'off') result.fx = false;
    }
  }
  return result;
}

// Thin coordinator: input/controllers, simulation step, UI events, and rendering.
class Game {
  constructor({ canvas, ctx, overlay, winnerText, restartButton }) {
    this.canvas = canvas;
    this.ctx = ctx;
    this.canvas.width = CONFIG.canvas.width;
    this.canvas.height = CONFIG.canvas.height;
    this.overlay = overlay;
    this.winnerText = winnerText;
    this.restartButton = restartButton;

    this.drawing = new DrawingInput(canvas);
    this.recognizer = (typeof GestureRecognizer !== 'undefined' && typeof GESTURE_TEMPLATES !== 'undefined')
      ? new GestureRecognizer(GESTURE_TEMPLATES.samples)
      : null;
    this.sim = new Simulation({ seed: CONFIG.sim.seed, firstStriker: 'blue' });
    this.renderer = new Renderer(ctx);
    this.ui = { toast: null, lastRecognition: null, lastPlacement: null, enemyToast: null };
    this.controllers = {};
    this.pendingCommands = [];
    this.recorder = null;
    this.stepper = null;
    this.previousTime = null;
    this.mode = parseModeQuery(typeof location !== 'undefined' && location && typeof location.search === 'string' ? location.search : '');
    this.fxEnabled = this.mode.fx !== false;
    this.fx = this.fxEnabled && typeof createFx === 'function'
      ? createFx(1, { groundY: CONFIG.groundY })
      : null;
    this.focusCredit = CONFIG.focus.max;
    this.focusSlow = false;
    this.createControllers();

    const fixedStep = CONFIG.sim ? CONFIG.sim.fixedStep : null;
    if (typeof fixedStep === 'number' && Number.isFinite(fixedStep) && fixedStep > 0) {
      this.stepper = new FixedStepper(this.sim, fixedStep, CONFIG.sim.maxStepsPerFrame);
    }

    this.resetRoundUi();
    this.restartButton.addEventListener('click', () => this.restart());
  }

  createControllers() {
    this.controllers = {};
    for (const side of ['blue', 'red']) {
      const kind = this.mode[side];
      const difficulty = side === 'blue' ? this.mode.blueDifficulty : this.mode.redDifficulty;
      if (kind === 'human') {
        this.controllers[side] = new HumanDrawController(side, {
          drawing: this.drawing,
          recognizer: this.recognizer,
          onRecognized: (result, gesture) => this.handleRecognized(side, result, gesture),
        });
      } else if (kind === 'ai') {
        this.controllers[side] = new AiController(side, {
          difficulty,
          seed: CONFIG.sim.seed + this.sim.roundNumber,
        });
      } else {
        this.controllers[side] = new NullController(side);
      }
    }
  }

  resetRoundUi() {
    this.drawing.clear();
    this.drawing.setEnabled(this.mode.blue === 'human');
    this.ui.toast = null;
    this.ui.lastRecognition = null;
    this.ui.lastPlacement = null;
    this.ui.enemyToast = null;
    this.winnerText.textContent = '';
    this.overlay.hidden = true;
    this.focusCredit = CONFIG.focus.max;
    this.focusSlow = false;
    if (this.fx) this.fx.reset();
    if (this.canvas && this.canvas.style) this.canvas.style.transform = '';
  }

  // Spends focus credit while a gesture is in progress; true means slowed simulation.
  updateFocus(dt) {
    const active = Boolean(this.fxEnabled) &&
      this.drawing.enabled &&
      this.sim.phase === 'running' &&
      typeof this.drawing.isGestureActive === 'function' &&
      this.drawing.isGestureActive();
    if (active && this.focusCredit > 0) {
      this.focusSlow = true;
      this.focusCredit = Math.max(0, this.focusCredit - dt * CONFIG.focus.drainPerSecond);
    } else {
      this.focusSlow = false;
      if (!active) {
        this.focusCredit = Math.min(CONFIG.focus.max, this.focusCredit + dt * CONFIG.focus.refillPerSecond);
      }
    }
    return this.focusSlow;
  }

  // Chest point from the last drawn pose, used as the impact position.
  chestPoint(fighter) {
    const pose = fighter && fighter.pose ? fighter.pose : null;
    if (pose && pose.neck && pose.hip) {
      return { x: (pose.neck.x + pose.hip.x) / 2, y: (pose.neck.y + pose.hip.y) / 2 };
    }
    return {
      x: fighter && typeof fighter.x === 'number' ? fighter.x : CONFIG.canvas.width / 2,
      y: CONFIG.groundY - CONFIG.stick.height / 2,
    };
  }

  fxImpact(x, y, dir, kind) {
    if (this.fx) this.fx.impact(x, y, dir, kind);
  }

  // Blow direction: from the attacker towards the victim.
  blowDirection(attacker, victim) {
    if (attacker && victim && attacker.x > victim.x) return -1;
    return 1;
  }

  handleRecognized(side, result, gesture) {
    if (!result) return;
    this.ui.lastRecognition = result;
    if (!result.accepted) {
      this.ui.lastPlacement = null;
      const bounds = gesture && gesture.bounds ? gesture.bounds : { centerX: 0, minY: 0 };
      this.ui.toast = {
        text: '?',
        x: bounds.centerX,
        y: bounds.minY - CONFIG.recognizer.toastOffsetY,
        age: 0,
        accepted: false,
      };
    }
  }

  handleEnemyPlaceResult(event, dt) {
    if (!event.ok) return;
    const fighter = this.sim.fighters[event.side];
    let x = event.x;
    let y = CONFIG.groundY - 130;
    if (event.equipped && fighter) {
      x = fighter.x;
      y = fighter.y - CONFIG.stick.height - ENEMY_TOAST_HEAD_OFFSET;
    }
    this.ui.enemyToast = {
      text: event.displayName || '',
      x,
      y,
      age: 0,
      side: event.side,
    };
    this.ui.enemyToast.age += dt;
    if (this.ui.enemyToast.age >= CONFIG.recognizer.toastDuration) this.ui.enemyToast = null;
  }

  handlePlaceResult(event, dt) {
    const playerSide = CONFIG.drawing.owner === 'red' ? 'red' : 'blue';
    if (event.side !== playerSide) {
      this.handleEnemyPlaceResult(event, dt);
      return;
    }
    let item = null;
    if (event.ok && event.itemId !== null) {
      item = this.sim.world.items.find((candidate) => candidate.id === event.itemId) || null;
    }
    const def = typeof event.label === 'string' && Object.prototype.hasOwnProperty.call(ITEM_DEFS, event.label)
      ? ITEM_DEFS[event.label]
      : null;
    this.ui.lastPlacement = {
      ok: event.ok,
      reason: event.reason,
      item,
      def,
      equipped: Boolean(event.equipped),
    };

    let toastText;
    let toastAccepted;
    if (event.ok) {
      toastText = event.displayName;
      toastAccepted = true;
    } else {
      toastAccepted = false;
      if (event.reason === 'cooldown') {
        const name = event.displayName || event.label;
        toastText = `${name} (تبريد)`;
      } else if (event.reason === 'no_ink') {
        toastText = 'حبر غير كافٍ';
        const ink = this.sim.inks[event.side];
        if (ink && typeof ink.flashLow === 'function') ink.flashLow();
      } else if (event.reason === 'blocked') {
        toastText = 'المكان مشغول';
      } else if (event.reason === 'no_target') {
        toastText = 'لا هدف';
      } else if (event.reason === 'unknown_item') {
        toastText = `${event.label} (غير معرّف)`;
      } else {
        toastText = '?';
      }
    }

    const meta = event.meta && typeof event.meta === 'object' ? event.meta : null;
    const bounds = meta && meta.bounds && typeof meta.bounds === 'object' ? meta.bounds : null;
    const x = bounds && typeof bounds.centerX === 'number' && Number.isFinite(bounds.centerX) ? bounds.centerX : event.x;
    const yBase = bounds && typeof bounds.minY === 'number' && Number.isFinite(bounds.minY) ? bounds.minY : event.y;
    this.ui.toast = {
      text: toastText,
      x,
      y: yBase - CONFIG.recognizer.toastOffsetY,
      age: 0,
      accepted: toastAccepted,
    };
    this.ui.toast.age += dt;
    if (this.ui.toast.age >= CONFIG.recognizer.toastDuration) this.ui.toast = null;
  }

  showResult(winner) {
    this.drawing.setEnabled(false);
    this.drawing.clear();
    this.ui.lastRecognition = null;
    this.ui.lastPlacement = null;
    this.ui.toast = null;
    this.ui.enemyToast = null;
    this.winnerText.textContent = CONFIG.winnerMessages[winner];
    this.overlay.hidden = false;
    this.restartButton.focus();
  }

  handleEvents(events, dt) {
    if (!Array.isArray(events)) return;
    const died = { blue: false, red: false };
    for (const event of events) {
      if (event && event.type === 'fighter_died' && (event.side === 'blue' || event.side === 'red')) {
        died[event.side] = true;
      }
    }
    // Projectile hits already produce a heavy impact; the paired fighter_hurt must not repeat it.
    const projectileHits = { blue: 0, red: 0 };
    for (const event of events) {
      if (!event || typeof event !== 'object') continue;
      if (event.type === 'projectile_hit' && event.target === 'fighter' && !event.absorbed) {
        const side = event.targetId === 'red' ? 'red' : 'blue';
        const victim = this.sim.fighters[side];
        const chest = this.chestPoint(victim);
        projectileHits[side] += 1;
        this.fxImpact(chest.x, chest.y, side === 'blue' ? -1 : 1, 'heavy');
      } else if (event.type === 'item_hit' && event.hit) {
        const item = this.sim.world.items.find((candidate) => candidate.id === event.itemId) || null;
        if (item) {
          this.fxImpact(item.x, item.y - item.height / 2, event.side === 'blue' ? 1 : -1, 'light');
        }
      } else if (event.type === 'fighter_hurt') {
        const side = event.side === 'red' ? 'red' : 'blue';
        if (died[side]) continue;
        if (projectileHits[side] > 0) {
          projectileHits[side] -= 1;
          continue;
        }
        const victim = this.sim.fighters[side];
        const attacker = this.sim.fighters[side === 'blue' ? 'red' : 'blue'];
        const chest = this.chestPoint(victim);
        this.fxImpact(chest.x, chest.y, this.blowDirection(attacker, victim), 'light');
      } else if (event.type === 'fighter_died') {
        const side = event.side === 'red' ? 'red' : 'blue';
        const victim = this.sim.fighters[side];
        const attacker = this.sim.fighters[side === 'blue' ? 'red' : 'blue'];
        const chest = this.chestPoint(victim);
        this.fxImpact(chest.x, chest.y, this.blowDirection(attacker, victim), 'kill');
      }
      if (event.type === 'place_result') this.handlePlaceResult(event, dt);
      else if (event.type === 'round_end') this.showResult(event.winner);
    }
  }

  frame(timestamp) {
    if (this.previousTime === null) this.previousTime = timestamp;
    const dt = Math.min((timestamp - this.previousTime) / 1000, CONFIG.maxDeltaTime);
    this.previousTime = timestamp;

    this.drawing.update(dt);
    if (this.ui.toast) {
      this.ui.toast.age += dt;
      if (this.ui.toast.age >= CONFIG.recognizer.toastDuration) this.ui.toast = null;
    }
    if (this.ui.enemyToast) {
      this.ui.enemyToast.age += dt;
      if (this.ui.enemyToast.age >= CONFIG.recognizer.toastDuration) this.ui.enemyToast = null;
    }

    // Focus slows the simulation while drawing; hit stop freezes it for a few frames.
    const slowing = this.updateFocus(dt);
    let simDt = slowing ? dt * CONFIG.focus.slowFactor : dt;
    let hitStop = false;
    if (this.fx) {
      this.fx.update(dt);
      const advanced = this.fx.consumeHitStop(simDt);
      hitStop = advanced === 0 && simDt > 0;
      simDt = advanced;
    }

    if (!hitStop) {
      for (const side of ['blue', 'red']) {
        const controller = this.controllers[side];
        if (!controller) continue;
        controller.update(simDt, this.sim.getView(side));
        const drained = controller.drainCommands();
        if (Array.isArray(drained)) {
          for (const command of drained) this.pendingCommands.push(command);
        }
      }

      const commands = this.pendingCommands;
      this.pendingCommands = [];
      let events;
      if (this.stepper) {
        const onStep = this.recorder
          ? (stepDt, stepCommands) => this.recorder.record(stepDt, stepCommands)
          : null;
        events = this.stepper.advance(simDt, commands, onStep).events;
      } else {
        if (this.recorder) this.recorder.record(simDt, commands);
        events = this.sim.step(simDt, commands);
      }

      this.handleEvents(events, dt);
    }
    const enemySide = CONFIG.drawing.owner === 'red' ? 'blue' : 'red';
    this.renderer.render({
      sim: this.sim,
      ui: this.ui,
      drawing: this.drawing,
      inkSide: CONFIG.drawing.owner,
      showEnemyInk: this.mode[enemySide] !== 'none',
      focus: this.fxEnabled ? { credit: this.focusCredit, max: CONFIG.focus.max, active: slowing } : null,
    });
    if (this.fx) {
      this.fx.draw(this.ctx);
      const offset = slowing ? { x: 0, y: 0 } : this.fx.shakeOffset();
      if (this.canvas && this.canvas.style) {
        this.canvas.style.transform = offset.x === 0 && offset.y === 0
          ? ''
          : `translate(${offset.x.toFixed(2)}px, ${offset.y.toFixed(2)}px)`;
      }
    }
    requestAnimationFrame((nextTimestamp) => this.frame(nextTimestamp));
  }

  start() {
    requestAnimationFrame((timestamp) => this.frame(timestamp));
  }

  restart() {
    const nextStriker = this.sim.firstStriker === 'blue' ? 'red' : 'blue';
    this.sim.startRound(nextStriker);
    this.createControllers();
    this.resetRoundUi();
  }

  startRecording() {
    this.recorder = new Recorder(this.sim);
    return this.recorder;
  }

  exportReplay() {
    return this.recorder ? this.recorder.toJSON() : null;
  }

  getState() {
    const snapshot = this.sim.snapshot();
    const fighterState = (fighter) => ({
      x: fighter.x,
      y: fighter.y,
      hp: fighter.hp,
      state: fighter.state,
      facing: fighter.facing,
      rangedCooldown: fighter.rangedCooldown,
      attackCooldown: fighter.attackCooldown,
      equipment: fighter.equipment,
    });
    const inkSide = CONFIG.drawing.owner === 'red' ? 'red' : 'blue';
    return {
      winner: snapshot.winner,
      firstStriker: snapshot.firstStriker,
      fighters: {
        blue: fighterState(snapshot.fighters.blue),
        red: fighterState(snapshot.fighters.red),
      },
      items: snapshot.items.map((item) => ({
        id: item.id,
        type: item.type,
        owner: item.owner,
        x: item.x,
        y: item.y,
        state: item.state,
        durability: item.durability,
      })),
      projectiles: snapshot.projectiles.map((projectile) => ({
        id: projectile.id,
        side: projectile.side,
        x: projectile.x,
        y: projectile.y,
        state: projectile.state,
        impactTarget: projectile.impactTarget,
      })),
      ink: snapshot.inks[inkSide].value,
      lastRecognition: this.ui.lastRecognition
        ? { accepted: this.ui.lastRecognition.accepted, label: this.ui.lastRecognition.label, reason: this.ui.lastRecognition.reason }
        : null,
      lastPlacement: this.ui.lastPlacement ? { ok: this.ui.lastPlacement.ok, reason: this.ui.lastPlacement.reason } : null,
      toast: this.ui.toast ? { text: this.ui.toast.text, accepted: this.ui.toast.accepted, age: this.ui.toast.age } : null,
      drawing: { enabled: this.drawing.enabled, gestureCount: this.drawing.gestureCount },
      focus: { credit: this.focusCredit, max: CONFIG.focus.max, slow: this.focusSlow },
      fx: { enabled: this.fxEnabled },
      mode: {
        red: this.mode.red,
        blue: this.mode.blue,
        redDifficulty: this.mode.redDifficulty,
        blueDifficulty: this.mode.blueDifficulty,
      },
    };
  }
}

const game = new Game({
  canvas: document.getElementById('game'),
  ctx: document.getElementById('game').getContext('2d'),
  overlay: document.getElementById('overlay'),
  winnerText: document.getElementById('winner-text'),
  restartButton: document.getElementById('restart'),
});
game.start();

// Diagnostic snapshot contract used by golden tests and browser smoke checks.
window.__debug = {
  getState() {
    return game.getState();
  },
  sim: game.sim,
  exportReplay() {
    return game.exportReplay();
  },
  startRecording() {
    return game.startRecording();
  },
};
