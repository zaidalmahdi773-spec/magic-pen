'use strict';

// Deterministic tests for AiController: decisions, threats, economy, and headless rounds.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { loadScripts } = require('../tools/load-scripts.js');
const { runHeadless } = require('./helpers/headless.js');

const ROOT = path.resolve(__dirname, '..');
const context = loadScripts([
  'config.js', 'items.js', 'fighter.js', 'ink.js', 'world.js', 'projectile.js',
  'rng.js', 'simulation.js', 'controllers.js', 'ai.js',
]);
const get = (name) => vm.runInContext(name, context);

const CONFIG = get('CONFIG');
const ITEM_DEFS = get('ITEM_DEFS');
const Rng = get('Rng');
const Simulation = get('Simulation');
const AiController = get('AiController');
const NullController = get('NullController');
const PlayerController = get('PlayerController');

let passed = 0;
const failures = [];

function check(condition, message) {
  if (condition) {
    passed++;
    return true;
  }
  failures.push(message);
  return false;
}

const STEP = 1 / 60;

function makeView() {
  return {
    side: 'red',
    time: 0,
    tick: 0,
    phase: 'running',
    winner: null,
    self: {
      x: 800, hp: 100, state: 'idle', facing: -1,
      rangedCooldown: 0, attackCooldown: 0,
      equipment: { weapon: null, offhand: null },
    },
    enemy: {
      x: 100, hp: 100, state: 'idle', facing: 1,
      rangedCooldown: 0, attackCooldown: 0,
      equipment: { weapon: null, offhand: null },
    },
    items: [],
    projectiles: [],
    ink: { value: 60, max: 100 },
    cooldowns: { wall: 0, sword: 0, shield: 0 },
    itemDefs: {
      wall: { cost: ITEM_DEFS.wall.cost, cooldown: ITEM_DEFS.wall.cooldown, kind: 'barrier', slot: null },
      sword: { cost: ITEM_DEFS.sword.cost, cooldown: ITEM_DEFS.sword.cooldown, kind: 'equipment', slot: 'weapon' },
      shield: { cost: ITEM_DEFS.shield.cost, cooldown: ITEM_DEFS.shield.cooldown, kind: 'equipment', slot: 'offhand' },
    },
    config: {
      projectileSpeed: CONFIG.combat.projectileSpeed,
      projectileRadius: CONFIG.combat.projectileRadius,
    },
  };
}

function drive(controller, view, { start = 0, end = 1, step = STEP, tickStart = 0 } = {}) {
  const out = [];
  const count = Math.round((end - start) / step);
  for (let i = 0; i <= count; i++) {
    const time = start + i * step;
    view.time = time;
    view.tick = tickStart + i;
    controller.update(step, view);
    const drained = controller.drainCommands();
    for (const command of drained) out.push({ time, tick: view.tick, command });
  }
  return out;
}

function hostiles(controller) {
  return controller.drainCommands();
}

function testConstruction() {
  const normal = new AiController('red', { seed: 1 });
  check(normal instanceof PlayerController, 'AiController extends PlayerController');
  check(normal.side === 'red' && normal.difficulty === 'normal', 'default difficulty is normal');
  check(normal.params.reaction === CONFIG.ai.levels.normal.reaction, 'default params come from CONFIG.ai.levels.normal');
  for (const level of ['easy', 'normal', 'hard']) {
    const c = new AiController('blue', { difficulty: level, seed: 3 });
    check(c.difficulty === level && c.params.reaction === CONFIG.ai.levels[level].reaction, `difficulty ${level} loads its params`);
  }
  const unknown = new AiController('red', { difficulty: 'nightmare', seed: 1 });
  check(unknown.difficulty === 'normal' && unknown.params.reaction === CONFIG.ai.levels.normal.reaction, 'unknown difficulty falls back to normal');
  const custom = new AiController('red', { difficulty: 'easy', seed: 1, params: { reaction: 0.123, reserve: 99 } });
  check(custom.params.reaction === 0.123 && custom.params.reserve === 99, 'params override the level values');
  check(custom.params.mistakeChance === CONFIG.ai.levels.easy.mistakeChance, 'non-overridden level values stay');

  const windowRange = CONFIG.ai.openingWindow;
  const redRng = new Rng(1 * 2654435761 + 2);
  redRng.range(windowRange[0], windowRange[1]);
  const blueRng = new Rng(1 * 2654435761 + 1);
  blueRng.range(windowRange[0], windowRange[1]);
  check(normal.rng.state === redRng.state, 'red RNG seed matches seed*2654435761+2');
  check(new AiController('blue', { seed: 1 }).rng.state === blueRng.state, 'blue RNG seed matches seed*2654435761+1');
}

function testTextScans() {
  const source = fs.readFileSync(path.join(ROOT, 'ai.js'), 'utf8');
  check(!source.includes('Math.random'), 'ai.js does not use Math.random');
  check(!/\bDate\b/.test(source), 'ai.js does not use Date');
  check(!/performance\s*\./.test(source), 'ai.js does not use performance');
  check(!/(?<!CONFIG\.)\bsim\b/.test(source), 'ai.js does not reference sim directly');
  check(!/\bworld\b/i.test(source), 'ai.js does not reference world directly');
  check(!/\bgame\b/.test(source), 'ai.js does not reference game directly');
}

function testChargeThreat() {
  const results = {};
  for (const shieldWeight of [0, 1]) {
    const controller = new AiController('red', {
      seed: 5,
      params: { mistakeChance: 0, reaction: 0.5, jitter: 0, shieldWeight, openingEquipChance: 0, reserve: 0 },
    });
    const view = makeView();
    view.enemy.state = 'charge';
    const events = drive(controller, view, { end: 1.0 });
    results[shieldWeight] = events;
    check(events.length === 1, `charge with shieldWeight=${shieldWeight} yields exactly one command (got ${events.length})`);
    if (events.length !== 1) continue;
    const event = events[0];
    check(Math.abs(event.time - 0.5) <= STEP + 1e-9, `charge reaction lands at 0.5 +/- ${STEP} (got ${event.time})`);
    const cmd = event.command;
    check(cmd.type === 'place' && cmd.side === 'red', 'command is a red place command');
    check(cmd.item === (shieldWeight === 1 ? 'shield' : 'wall'), `shieldWeight=${shieldWeight} picks ${shieldWeight === 1 ? 'shield' : 'wall'} (got ${cmd.item})`);
    check(cmd.y === CONFIG.groundY - CONFIG.ai.wallYOffset, `command y is groundY - wallYOffset (got ${cmd.y})`);
    if (cmd.item === 'wall') {
      check(cmd.x <= 800 - 70 + 1e-9 && cmd.x >= 800 - 110 - 1e-9, `wall x is toward the enemy in [self-110, self-70] (got ${cmd.x})`);
    }
  }
  check(results[0][0] && results[0][0].command.item === 'wall', 'shieldWeight=0 selects wall');
  check(results[1][0] && results[1][0].command.item === 'shield', 'shieldWeight=1 selects shield');
  check(hostiles(new AiController('red')).length === 0, 'drainCommands starts empty');
}

function testInkEconomy() {
  const baseParams = { mistakeChance: 0, reaction: 0.5, jitter: 0, shieldWeight: 0.5, openingEquipChance: 0, reserve: 0 };

  const lowWall = new AiController('red', { seed: 2, params: baseParams });
  const lowWallView = makeView();
  lowWallView.enemy.state = 'charge';
  lowWallView.ink.value = 26;
  const shieldOnly = drive(lowWall, lowWallView, { end: 1.0 });
  check(shieldOnly.length === 1 && shieldOnly[0].command.item === 'shield', 'ink below wall cost but enough for shield yields shield');

  const broke = new AiController('red', { seed: 2, params: baseParams });
  const brokeView = makeView();
  brokeView.enemy.state = 'charge';
  brokeView.ink.value = 10;
  check(drive(broke, brokeView, { end: 1.0 }).length === 0, 'ink below every cost yields no command');

  const reserveParams = { ...baseParams, reaction: 0.1, reserve: 15, shieldWeight: 0 };
  const blockedParams = { ...reserveParams, reaction: 0.1, reserve: 15, shieldWeight: 0 };
  const blocked = new AiController('red', { seed: 2, params: blockedParams });
  const blockedView = makeView();
  blockedView.projectiles.push({ id: 1, side: 'blue', x: 300, prevX: 300, y: 325, dir: 1, state: 'flying' });
  blockedView.ink.value = 35; // wall 30 + reserve 15 > 35, shield 25 + reserve 15 > 35
  check(drive(blocked, blockedView, { end: 1.0 }).length === 0, 'reserve blocks a purchase outside emergencies');

  const allowed = new AiController('red', { seed: 2, params: reserveParams });
  const allowedView = makeView();
  allowedView.enemy.state = 'charge';
  allowedView.ink.value = 45; // 45 - 30 = 15 >= reserve
  const allowedEvents = drive(allowed, allowedView, { end: 1.0 });
  check(allowedEvents.length === 1 && allowedEvents[0].command.item === 'wall', 'reserve still allows a purchase when ink remains above it');

  const calm = new AiController('red', { seed: 2, params: reserveParams });
  const calmView = makeView();
  calmView.projectiles.push({ id: 1, side: 'blue', x: 300, prevX: 300, y: 325, dir: 1, state: 'flying' });
  calmView.ink.value = 35; // enough for wall only if reserve were ignored
  check(drive(calm, calmView, { end: 1.0 }).length === 0, 'incoming far projectile keeps the reserve rule');

  const urgent = new AiController('red', { seed: 2, params: reserveParams });
  const urgentView = makeView();
  urgentView.projectiles.push({ id: 1, side: 'blue', x: 650, prevX: 650, y: 325, dir: 1, state: 'flying' });
  urgentView.ink.value = 35;
  const urgentEvents = drive(urgent, urgentView, { end: 1.0 });
  check(urgentEvents.length === 1 && urgentEvents[0].command.item === 'wall', 'emergency projectile ignores the reserve');
}

function testProjectileThreats() {
  const baseParams = { mistakeChance: 0, reaction: 0.5, jitter: 0, shieldWeight: 0, openingEquipChance: 0, reserve: 0 };

  const far = new AiController('red', { seed: 4, params: baseParams });
  const farView = makeView();
  farView.projectiles.push({ id: 1, side: 'blue', x: 300, prevX: 300, y: 325, dir: 1, state: 'flying' });
  const farEvents = drive(far, farView, { end: 1.0 });
  check(farEvents.length === 1, `far projectile triggers one response (got ${farEvents.length})`);
  if (farEvents.length === 1) {
    check(Math.abs(farEvents[0].time - 0.5) <= STEP + 1e-9, `projectile response lands after reaction (got ${farEvents[0].time})`);
    check(farEvents[0].command.item === 'wall', 'far projectile is answered with a wall');
    const cmd = farEvents[0].command;
    check((cmd.x - 300) * 1 >= 8 + 20, 'wall lies ahead of the projectile with clearance');
  }

  const tooClose = new AiController('red', { seed: 4, params: baseParams });
  const tooCloseView = makeView();
  tooCloseView.projectiles.push({ id: 1, side: 'blue', x: 790, prevX: 790, y: 325, dir: 1, state: 'flying' });
  check(drive(tooClose, tooCloseView, { end: 1.0 }).length === 0, 'projectile with eta below minEta is ignored');

  const lateWall = new AiController('red', { seed: 4, params: { ...baseParams, shieldWeight: 1 } });
  const lateWallView = makeView();
  lateWallView.projectiles.push({ id: 1, side: 'blue', x: 720, prevX: 720, y: 325, dir: 1, state: 'flying' });
  const lateEvents = drive(lateWall, lateWallView, { end: 1.0 });
  check(lateEvents.length === 1 && lateEvents[0].command.item === 'shield', 'wall cannot be placed ahead of the projectile so shield is used');
  check(lateEvents.length === 1 && lateEvents[0].command.x === 800, 'shield command x is self.x');

  const noWallNoShield = new AiController('red', { seed: 4, params: { ...baseParams, reserve: 100 } });
  const noChoiceView = makeView();
  noChoiceView.projectiles.push({ id: 1, side: 'blue', x: 720, prevX: 720, y: 325, dir: 1, state: 'flying' });
  noChoiceView.ink.value = 0;
  check(drive(noWallNoShield, noChoiceView, { end: 1.0 }).length === 0, 'no wall position and no shield yields no command');

  const friendly = new AiController('red', { seed: 4, params: baseParams });
  const friendlyView = makeView();
  friendlyView.projectiles.push({ id: 1, side: 'red', x: 300, prevX: 300, y: 325, dir: 1, state: 'flying' });
  check(drive(friendly, friendlyView, { end: 1.0 }).length === 0, 'own projectile is ignored');

  const away = new AiController('red', { seed: 4, params: baseParams });
  const awayView = makeView();
  awayView.projectiles.push({ id: 1, side: 'blue', x: 300, prevX: 300, y: 325, dir: -1, state: 'flying' });
  check(drive(away, awayView, { end: 1.0 }).length === 0, 'projectile moving away is ignored');
}

function testCooldownsAndExisting() {
  const baseParams = { mistakeChance: 0, reaction: 0.5, jitter: 0, shieldWeight: 0, openingEquipChance: 0, reserve: 0 };

  const wallCooldown = new AiController('red', { seed: 6, params: baseParams });
  const wallCooldownView = makeView();
  wallCooldownView.enemy.state = 'charge';
  wallCooldownView.cooldowns.wall = 1.0;
  const cdEvents = drive(wallCooldown, wallCooldownView, { end: 1.0 });
  check(cdEvents.length === 1 && cdEvents[0].command.item === 'shield', 'wall cooldown forces shield');

  const blocked = new AiController('red', { seed: 6, params: baseParams });
  const blockedView = makeView();
  blockedView.enemy.state = 'charge';
  blockedView.items.push({ id: 1, type: 'wall', owner: 'blue', kind: 'barrier', x: 450, y: CONFIG.groundY, state: 'resting', durability: 2 });
  const blockedEvents = drive(blocked, blockedView, { end: 1.0 });
  check(blockedEvents.length === 1 && blockedEvents[0].command.item === 'shield', 'existing barrier between fighters disables wall');

  const blockedBoth = new AiController('red', { seed: 6, params: { ...baseParams, shieldWeight: 1 } });
  const blockedBothView = makeView();
  blockedBothView.enemy.state = 'charge';
  blockedBothView.items.push({ id: 1, type: 'wall', owner: 'blue', kind: 'barrier', x: 450, y: CONFIG.groundY, state: 'resting', durability: 2 });
  blockedBothView.self.equipment.offhand = { type: 'shield', durability: 2, maxDurability: 3 };
  check(drive(blockedBoth, blockedBothView, { end: 1.0 }).length === 0, 'barrier plus an effective shield yields no command');

  const shieldActive = new AiController('red', { seed: 6, params: { ...baseParams, shieldWeight: 1 } });
  const shieldActiveView = makeView();
  shieldActiveView.enemy.state = 'charge';
  shieldActiveView.self.equipment.offhand = { type: 'shield', durability: 2, maxDurability: 3 };
  const activeEvents = drive(shieldActive, shieldActiveView, { end: 1.0 });
  check(activeEvents.length === 1 && activeEvents[0].command.item === 'wall', 'effective shield blocks re-buying a shield');

  const shieldLow = new AiController('red', { seed: 6, params: { ...baseParams, shieldWeight: 1 } });
  const shieldLowView = makeView();
  shieldLowView.enemy.state = 'charge';
  shieldLowView.self.equipment.offhand = { type: 'shield', durability: 1, maxDurability: 3 };
  const lowEvents = drive(shieldLow, shieldLowView, { end: 1.0 });
  check(lowEvents.length === 1 && lowEvents[0].command.item === 'shield', 'shield below 2 durability can be refreshed');
}

function testMistakes() {
  let sureResponses = 0;
  let neverResponses = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const sure = new AiController('red', {
      seed,
      params: { mistakeChance: 0, reaction: 0.5, jitter: 0, shieldWeight: 0, openingEquipChance: 0, reserve: 0 },
    });
    const sureView = makeView();
    sureView.enemy.state = 'charge';
    if (drive(sure, sureView, { end: 1.0 }).length === 1) sureResponses++;

    const never = new AiController('red', {
      seed,
      params: { mistakeChance: 1, reaction: 0.5, jitter: 0, shieldWeight: 0, openingEquipChance: 0, reserve: 0 },
    });
    const neverView = makeView();
    neverView.enemy.state = 'charge';
    if (drive(never, neverView, { end: 1.0 }).length === 0) neverResponses++;
  }
  check(sureResponses === 20, `mistakeChance=0 answers on all 20 seeds (got ${sureResponses})`);
  check(neverResponses === 20, `mistakeChance=1 answers on none of 20 seeds (got ${neverResponses})`);
}

function testSwordAndMelee() {
  const baseParams = { mistakeChance: 0, reaction: 0.5, jitter: 0, shieldWeight: 0, openingEquipChance: 0, reserve: 15 };

  const armed = new AiController('red', { seed: 7, params: { ...baseParams, swordChance: 1 } });
  const armedView = makeView();
  armedView.enemy.x = 650;
  const swordEvents = drive(armed, armedView, { end: 0.1 });
  check(swordEvents.length === 1 && swordEvents[0].command.item === 'sword', 'melee alert buys a sword');
  check(swordEvents.length === 1 && swordEvents[0].command.x === 800 && swordEvents[0].command.y === CONFIG.groundY - CONFIG.ai.wallYOffset, 'sword command uses self position and ground y');

  const noSword = new AiController('red', { seed: 7, params: { ...baseParams, swordChance: 0 } });
  const noSwordView = makeView();
  noSwordView.enemy.x = 650;
  check(drive(noSword, noSwordView, { end: 0.1 }).length === 0, 'swordChance=0 buys no sword');

  const threatened = new AiController('red', { seed: 7, params: { ...baseParams, swordChance: 0 } });
  const threatenedView = makeView();
  threatenedView.enemy.x = 650;
  threatenedView.enemy.equipment.weapon = { type: 'sword', durability: 4, maxDurability: 4 };
  const shieldEvents = drive(threatened, threatenedView, { end: 0.1 });
  check(shieldEvents.length === 1 && shieldEvents[0].command.item === 'shield', 'enemy sword with no own shield buys shield');

  const repeat = new AiController('red', { seed: 7, params: { ...baseParams, swordChance: 1 } });
  const repeatView = makeView();
  repeatView.enemy.x = 650;
  const repeatEvents = drive(repeat, repeatView, { end: 3.0 });
  const early = repeatEvents.filter((event) => event.time < 3.0 - 1e-9);
  const atThree = repeatEvents.filter((event) => event.time >= 3.0 - 1e-9);
  check(early.length === 1, `melee decision does not repeat within 3 seconds (got ${early.length})`);
  check(atThree.length === 1 && Math.abs(atThree[0].time - 3.0) < 1e-9, 'melee decision repeats after 3 seconds');

  const behindWall = new AiController('red', { seed: 7, params: { ...baseParams, swordChance: 1 } });
  const behindWallView = makeView();
  behindWallView.enemy.x = 650;
  behindWallView.items.push({ id: 1, type: 'wall', owner: 'blue', kind: 'barrier', x: 720, y: CONFIG.groundY, state: 'resting', durability: 2 });
  check(drive(behindWall, behindWallView, { end: 0.1 }).length === 0, 'melee alert ignores a wall between fighters');

  const far = new AiController('red', { seed: 7, params: { ...baseParams, swordChance: 1, meleeAlertDistance: 100 } });
  const farView = makeView();
  farView.enemy.x = 650;
  check(drive(far, farView, { end: 0.1 }).length === 0, 'melee alert respects meleeAlertDistance');
}

function testOpeningEquip() {
  const baseParams = { mistakeChance: 0, reaction: 5, jitter: 0, shieldWeight: 0, meleeAlertDistance: 10, reserve: 15 };

  const once = new AiController('red', { seed: 8, params: { ...baseParams, openingEquipChance: 1 } });
  const onceView = makeView();
  const events = drive(once, onceView, { end: 2.0 });
  check(events.length === 1 && events[0].command.item === 'sword', 'opening equip buys one sword');
  if (events.length === 1) {
    const window = CONFIG.ai.openingWindow;
    check(events[0].time >= window[0] - 1e-9 && events[0].time <= window[1] + STEP, `opening equip time ${events[0].time} is inside the opening window`);
  }

  const never = new AiController('red', { seed: 8, params: { ...baseParams, openingEquipChance: 0 } });
  const neverView = makeView();
  check(drive(never, neverView, { end: 2.0 }).length === 0, 'openingEquipChance=0 buys nothing');

  // A fresh round resets the controller and offers opening equip again.
  const nextRound = drive(once, onceView, { start: 0, end: 2.0, tickStart: 0 });
  check(nextRound.length === 1 && nextRound[0].command.item === 'sword', 'opening equip renews in the next round');
}

function testDeterminism() {
  function run(seed) {
    const controller = new AiController('red', {
      seed,
      params: { mistakeChance: 0, reaction: 0.5, jitter: 0.2, shieldWeight: 0, openingEquipChance: 0, reserve: 0 },
    });
    const view = makeView();
    view.enemy.state = 'charge';
    return drive(controller, view, { end: 1.0 }).map((entry) => `${entry.time.toFixed(4)}:${entry.command.item}:${entry.command.x.toFixed(2)}`);
  }
  const first = run(11);
  const second = run(11);
  check(JSON.stringify(first) === JSON.stringify(second), 'same seed and views give identical commands and times');
  check(first.length === 1, 'determinism setup yields one command');
  const other = run(12);
  check(JSON.stringify(first) !== JSON.stringify(other), 'different seed with jitter gives a different schedule');
}

function testViewSafety() {
  const sim = new Simulation({ seed: 1 });
  const controller = new AiController('red', { seed: 1 });
  for (let i = 0; i < 30; i++) {
    const view = sim.getView('red');
    const before = JSON.stringify(view);
    controller.update(STEP, view);
    const after = JSON.stringify(view);
    check(before === after, `controller does not mutate the view at step ${i}`);
    check(JSON.stringify(JSON.parse(after)) === after, `view stays JSON-safe at step ${i}`);
    if (after !== before) break;
    sim.step(i === 0 ? 0 : STEP, controller.drainCommands());
  }
}

function testHeadlessRounds() {
  const seedCount = 40;
  const levels = ['easy', 'normal', 'hard'];
  console.log('\nAI vs none (40 seeds each):');
  for (const level of levels) {
    let ended = 0;
    let redWins = 0;
    let redPlacedRounds = 0;
    let totalRedItems = 0;
    let rejected = 0;
    let failedPlacements = 0;
    let issued = 0;
    let exceptions = 0;
    for (let seed = 1; seed <= seedCount; seed++) {
      try {
        const sim = new Simulation({ seed });
        const controllers = {
          blue: new NullController('blue'),
          red: new AiController('red', { difficulty: level, seed }),
        };
        const result = runHeadless(sim, controllers, 40);
        if (result.phase === 'ended' && result.winner !== null) ended++;
        if (result.winner === 'red') redWins++;
        const redPlacements = result.events.filter((event) => event.type === 'place_result' && event.side === 'red');
        const okPlacements = redPlacements.filter((event) => event.ok);
        if (okPlacements.length > 0) redPlacedRounds++;
        totalRedItems += okPlacements.length;
        issued += result.issued.red.length;
        failedPlacements += redPlacements.filter((event) => !event.ok).length;
        rejected += result.events.filter((event) => event.type === 'command_rejected' && event.side === 'red' &&
          (event.reason === 'invalid_command' || event.reason === 'unknown_command')).length;
      } catch (error) {
        exceptions++;
      }
    }
    check(exceptions === 0, `${level}: headless rounds throw no exceptions (got ${exceptions})`);
    check(ended === seedCount, `${level}: all ${seedCount} rounds end within 40s (ended ${ended})`);
    check(rejected === 0, `${level}: AI sends no invalid/unknown commands (got ${rejected})`);
    check(failedPlacements <= issued * 0.05, `${level}: failed place_results <= 5% of commands (${failedPlacements}/${issued})`);
    check(redPlacedRounds >= Math.ceil(seedCount * 0.9), `${level}: red places at least one item in >=90% of rounds (${redPlacedRounds}/${seedCount})`);
    const winRate = redWins / seedCount;
    const avgItems = totalRedItems / seedCount;
    console.log(`  ${level}: red wins ${(winRate * 100).toFixed(0)}% (${redWins}/${seedCount}), placed at least one item ${redPlacedRounds}/${seedCount} (${(redPlacedRounds / seedCount * 100).toFixed(0)}%), avg items placed ${avgItems.toFixed(2)}, failed ${failedPlacements}/${issued}`);
  }

  console.log('\nAI vs AI (100 rounds per direction):');
  const matchups = [
    { blue: 'hard', red: 'easy' },
    { blue: 'easy', red: 'hard' },
  ];
  let hardWins = 0;
  let totalRounds = 0;
  let noWinner = 0;
  for (const matchup of matchups) {
    let blueWins = 0;
    let redWins = 0;
    let durations = [];
    for (let seed = 1; seed <= 100; seed++) {
      const sim = new Simulation({ seed });
      const controllers = {
        blue: new AiController('blue', { difficulty: matchup.blue, seed: seed * 2 + 1 }),
        red: new AiController('red', { difficulty: matchup.red, seed: seed * 2 + 2 }),
      };
      const result = runHeadless(sim, controllers, 40);
      totalRounds++;
      if (result.phase !== 'ended' || result.winner === null) {
        noWinner++;
        continue;
      }
      durations.push(result.time);
      if (result.winner === 'blue') blueWins++;
      else redWins++;
      const hardSide = matchup.blue === 'hard' ? 'blue' : 'red';
      if (result.winner === hardSide) hardWins++;
    }
    const mean = durations.reduce((sum, value) => sum + value, 0) / Math.max(1, durations.length);
    const max = durations.length > 0 ? Math.max(...durations) : 0;
    console.log(`  blue ${matchup.blue} vs red ${matchup.red}: blue ${(blueWins / 100 * 100).toFixed(0)}%, red ${(redWins / 100 * 100).toFixed(0)}%, duration avg ${mean.toFixed(2)}s max ${max.toFixed(2)}s`);
    check(blueWins + redWins === 100, `${matchup.blue} vs ${matchup.red}: all 100 rounds have a winner (${blueWins + redWins})`);
  }
  const hardRate = hardWins / totalRounds;
  console.log(`  hard overall win rate: ${(hardRate * 100).toFixed(1)}% (${hardWins}/${totalRounds})`);
  check(noWinner === 0, `AI vs AI has no rounds without a winner (got ${noWinner})`);
  check(hardRate >= 0.6, `hard beats easy in >=60% of rounds (got ${(hardRate * 100).toFixed(1)}%)`);
}

try {
  testConstruction();
  testTextScans();
  testChargeThreat();
  testInkEconomy();
  testProjectileThreats();
  testCooldownsAndExisting();
  testMistakes();
  testSwordAndMelee();
  testOpeningEquip();
  testDeterminism();
  testViewSafety();
  testHeadlessRounds();
} catch (error) {
  failures.push(`fatal: ${error.stack || error}`);
}

console.log(`Passed checks: ${passed}`);
console.log(`Failed checks: ${failures.length}`);
if (failures.length > 0) {
  console.log('Failures:');
  for (const failure of failures.slice(0, 60)) console.log(`  - ${failure}`);
  if (failures.length > 60) console.log(`  ... and ${failures.length - 60} more`);
  process.exitCode = 1;
} else {
  process.exitCode = 0;
}
