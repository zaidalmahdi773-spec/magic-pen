'use strict';

// Runs a full round headless with controllers, fixed 1/60 dt, and dt=0 on the first step.
function runHeadless(sim, controllers, maxSeconds = 40) {
  const stepDt = 1 / 60;
  const maxSteps = Math.ceil(maxSeconds / stepDt) + 2;
  const events = [];
  const issued = { blue: [], red: [] };
  const controllersMap = controllers || {};
  let steps = 0;
  let dt = 0;

  while (sim.phase === 'running' && steps < maxSteps) {
    const commands = [];
    for (const side of ['blue', 'red']) {
      const controller = controllersMap[side];
      if (!controller || typeof controller.update !== 'function') continue;
      controller.update(dt, sim.getView(side));
      const drained = typeof controller.drainCommands === 'function' ? controller.drainCommands() : [];
      if (Array.isArray(drained)) {
        for (const command of drained) {
          commands.push(command);
          issued[side].push({ time: sim.time, command });
        }
      }
    }
    const stepEvents = sim.step(dt, commands);
    if (Array.isArray(stepEvents)) events.push(...stepEvents);
    steps += 1;
    dt = stepDt;
  }

  return {
    sim,
    events,
    steps,
    issued,
    time: sim.time,
    tick: sim.tick,
    winner: sim.winner,
    phase: sim.phase,
  };
}

module.exports = { runHeadless };
