'use strict';

// Balance report: blue never draws, red plays each AI level, fixed 1/60 step, 100 seeds per level.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const FILES = [
  'config.js', 'items.js', 'fighter.js', 'ink.js', 'world.js', 'projectile.js',
  'rng.js', 'simulation.js', 'replay.js', 'controllers.js', 'ai.js',
];
const STEP = 1 / 60;
const LIMIT_SECONDS = 180;
const SEEDS = 100;
const LEVELS = ['easy', 'normal', 'hard'];

function loadApi() {
  const sandbox = { console, Math };
  vm.createContext(sandbox);
  for (const file of FILES) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), sandbox, { filename: file });
  }
  return vm.runInContext('({ CONFIG, Simulation, AiController, NullController })', sandbox);
}

// Blue is a NullController (never draws); red is an AiController of the given level.
function runRound(api, difficulty, seed) {
  const firstStriker = seed % 2 === 0 ? 'blue' : 'red';
  const sim = new api.Simulation({ seed, firstStriker });
  const controllers = {
    blue: new api.NullController('blue'),
    red: new api.AiController('red', { difficulty, seed: seed + sim.roundNumber }),
  };
  const maxSteps = Math.ceil(LIMIT_SECONDS / STEP);
  for (let i = 0; i < maxSteps && sim.phase === 'running'; i++) {
    const commands = [];
    for (const side of ['blue', 'red']) {
      controllers[side].update(STEP, sim.getView(side));
      const drained = controllers[side].drainCommands();
      if (Array.isArray(drained)) commands.push(...drained);
    }
    sim.step(STEP, commands);
  }
  const decided = sim.phase === 'ended' && (sim.winner === 'blue' || sim.winner === 'red');
  return {
    winner: decided ? sim.winner : null,
    duration: sim.time,
    winnerHp: decided ? sim.fighters[sim.winner].hp : 0,
  };
}

function summarize(level, rounds) {
  const total = rounds.length;
  const blueWins = rounds.filter((round) => round.winner === 'blue');
  const redWins = rounds.filter((round) => round.winner === 'red');
  const timeouts = rounds.filter((round) => round.winner === null);
  const decided = blueWins.concat(redWins);
  const average = (values) => (values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length);
  return {
    level,
    total,
    blueWins: blueWins.length,
    redWins: redWins.length,
    timeouts: timeouts.length,
    avgDuration: average(rounds.map((round) => round.duration)),
    avgWinnerHp: average(decided.map((round) => round.winnerHp)),
    avgBlueHp: average(blueWins.map((round) => round.winnerHp)),
    avgRedHp: average(redWins.map((round) => round.winnerHp)),
  };
}

function percent(count, total) {
  return total === 0 ? '0.0%' : `${((count / total) * 100).toFixed(1)}%`;
}

function pad(text, width) {
  const value = String(text);
  return value.length >= width ? value : value + ' '.repeat(width - value.length);
}

function main() {
  const api = loadApi();
  const rows = [];
  for (const level of LEVELS) {
    const rounds = [];
    for (let seed = 1; seed <= SEEDS; seed++) rounds.push(runRound(api, level, seed));
    rows.push(summarize(level, rounds));
  }

  console.log(`Balance: blue never draws, red AI, step 1/60s, ${SEEDS} seeds per level, round limit ${LIMIT_SECONDS}s.`);
  console.log('');
  console.log(
    pad('Level', 8) + pad('Blue wins', 16) + pad('Red wins', 16) + pad('Timeouts', 14) +
    pad('Avg duration', 16) + pad('Avg winner HP', 14),
  );
  console.log('-'.repeat(84));
  for (const row of rows) {
    console.log(
      pad(row.level, 8) +
      pad(`${row.blueWins} (${percent(row.blueWins, row.total)})`, 16) +
      pad(`${row.redWins} (${percent(row.redWins, row.total)})`, 16) +
      pad(`${row.timeouts} (${percent(row.timeouts, row.total)})`, 14) +
      pad(`${row.avgDuration.toFixed(2)}s`, 16) +
      pad(row.avgWinnerHp.toFixed(1), 14),
    );
  }
  console.log('-'.repeat(84));
  for (const row of rows) {
    console.log(
      `${row.level}: winner HP average blue ${row.avgBlueHp.toFixed(1)}, red ${row.avgRedHp.toFixed(1)}`,
    );
  }
}

main();
