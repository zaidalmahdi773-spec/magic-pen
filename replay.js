// Recording and deterministic replay of simulation steps.
class Recorder {
  constructor(sim) {
    this.sim = sim;
    this.steps = [];
  }

  static _cloneJson(value) {
    if (value === undefined) return null;
    try {
      return JSON.parse(JSON.stringify(value));
    } catch (error) {
      return null;
    }
  }

  static _stripMeta(commands) {
    if (!Array.isArray(commands)) return [];
    return commands.map((command) => {
      if (!command || typeof command !== 'object' || Array.isArray(command)) {
        return Recorder._cloneJson(command);
      }
      const copy = {};
      for (const key of Object.keys(command)) {
        if (key !== 'meta') copy[key] = command[key];
      }
      return Recorder._cloneJson(copy);
    });
  }

  record(dt, commands = []) {
    this.steps.push([dt, Recorder._stripMeta(commands)]);
  }

  toJSON() {
    return {
      version: 1,
      seed: this.sim.seed,
      firstStriker: this.sim.firstStriker,
      roundNumber: this.sim.roundNumber,
      configHash: Recorder.configHash(),
      steps: this.steps.map((entry) => [entry[0], Recorder._cloneJson(entry[1])]),
    };
  }

  static configHash() {
    return Simulation._fnv1a(JSON.stringify(CONFIG));
  }
}

class Replayer {
  static replay(recording, { onStep } = {}) {
    if (!recording || typeof recording !== 'object') {
      throw new Error('Replay rejected: recording must be an object.');
    }
    const expectedHash = Recorder.configHash();
    if (recording.configHash !== expectedHash) {
      throw new Error(`Replay rejected: configHash mismatch (recording ${recording.configHash}, current ${expectedHash}).`);
    }
    if (!Array.isArray(recording.steps)) {
      throw new Error('Replay rejected: recording.steps must be an array.');
    }
    const sim = new Simulation({
      seed: recording.seed,
      firstStriker: recording.firstStriker,
    });
    for (let i = 0; i < recording.steps.length; i++) {
      const entry = recording.steps[i];
      if (!Array.isArray(entry)) {
        throw new Error(`Replay rejected: step ${i} must be [dt, commands].`);
      }
      const dt = entry[0];
      const commands = Array.isArray(entry[1]) ? entry[1] : [];
      const events = sim.step(dt, commands);
      if (typeof onStep === 'function') onStep(i, sim, events);
    }
    return {
      digest: sim.digest(),
      steps: recording.steps.length,
      finalSnapshot: sim.snapshot(),
    };
  }
}
