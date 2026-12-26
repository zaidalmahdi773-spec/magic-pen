'use strict';

// Deterministic tests for equipment (sword and shield): stats, combat, events, and drawing.
const vm = require('vm');
const { loadScripts } = require('../tools/load-scripts.js');

const context = loadScripts([
  'config.js', 'items.js', 'fighter.js', 'ink.js', 'itemart.js',
  'world.js', 'projectile.js', 'rng.js', 'simulation.js', 'replay.js', 'renderer.js',
]);
const get = (name) => vm.runInContext(name, context);

const CONFIG = get('CONFIG');
const ITEM_DEFS = get('ITEM_DEFS');
const Fighter = get('Fighter');
const Ink = get('Ink');
const ItemWorld = get('ItemWorld');
const ProjectileSystem = get('ProjectileSystem');
const Simulation = get('Simulation');
const Recorder = get('Recorder');
const Replayer = get('Replayer');
const Renderer = get('Renderer');
const drawEquipment = get('drawEquipment');
const drawEquipmentHud = get('drawEquipmentHud');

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

function near(a, b, tolerance, message) {
  return check(Number.isFinite(a) && Math.abs(a - b) <= tolerance, `${message} (got ${a}, expected ${b} +/- ${tolerance})`);
}

function makeFighter(side, x, extra = {}) {
  return new Fighter({
    x,
    y: CONFIG.groundY,
    color: CONFIG.colors[side],
    facing: side === 'blue' ? 1 : -1,
    side,
    ...extra,
  });
}

function makeDuel(blueX = 300, redX = 340) {
  const blue = makeFighter('blue', blueX);
  const red = makeFighter('red', redX);
  return { blue, red };
}

function drainTypes(fighter) {
  return fighter.drainEquipmentEvents().map((event) => event.type);
}

function makeGesture(centerX = 300, centerY = 250) {
  return {
    bounds: { minX: centerX - 10, minY: centerY - 10, maxX: centerX + 10, maxY: centerY + 10, width: 20, height: 20, centerX, centerY },
  };
}

function makePlaceRequest(label, owner = 'blue', fighters = [], ink = null) {
  return {
    label,
    gesture: makeGesture(),
    owner,
    ink: ink || makeFullInk(),
    fighters,
  };
}

function makeFullInk() {
  const ink = new Ink();
  ink.value = CONFIG.ink.max;
  return ink;
}

function testItemDefs() {
  check(Object.isFrozen(ITEM_DEFS.sword) && Object.isFrozen(ITEM_DEFS.shield), 'sword/shield defs are frozen');
  check(Object.isFrozen(ITEM_DEFS.sword.effects) && Object.isFrozen(ITEM_DEFS.shield.effects), 'equipment effects are frozen');
  check(ITEM_DEFS.sword.kind === 'equipment' && ITEM_DEFS.sword.slot === 'weapon', 'sword is equipment in the weapon slot');
  check(ITEM_DEFS.shield.kind === 'equipment' && ITEM_DEFS.shield.slot === 'offhand', 'shield is equipment in the offhand slot');
  check(ITEM_DEFS.sword.effects.meleeDamageBonus === 6 && ITEM_DEFS.sword.effects.meleeRangeBonus === 16, 'sword effects are damage +6 and range +16');
  check(ITEM_DEFS.shield.effects.absorbHits === true, 'shield absorbs hits');
  check(ITEM_DEFS.sword.cost === 20 && ITEM_DEFS.sword.cooldown === 1.5 && ITEM_DEFS.sword.lifetime === 10 && ITEM_DEFS.sword.durability === 4, 'sword tuning matches the task');
  check(ITEM_DEFS.shield.cost === 25 && ITEM_DEFS.shield.cooldown === 2.5 && ITEM_DEFS.shield.lifetime === 10 && ITEM_DEFS.shield.durability === 3, 'shield tuning matches the task');
  check(ITEM_DEFS.wall.kind === 'barrier' && ITEM_DEFS.wall.cost === 30 && ITEM_DEFS.wall.durability === 2, 'wall definition is unchanged');
}

function testEquip() {
  const { blue } = makeDuel();
  check(blue.equipment.weapon === null && blue.equipment.offhand === null, 'equipment slots start empty');
  check(blue.equip(ITEM_DEFS.sword) === true, 'equip(sword) returns true');
  const weapon = blue.equipment.weapon;
  check(weapon.type === 'sword' && weapon.durability === 4 && weapon.maxDurability === 4 && weapon.age === 0 && weapon.lifetime === 10, 'sword slot holds full durability and zero age');
  const equipEvents = blue.drainEquipmentEvents();
  check(equipEvents.length === 1 && equipEvents[0].type === 'equip' && equipEvents[0].slot === 'weapon' && equipEvents[0].refreshed === false, 'equip pushes one non-refreshed event');

  weapon.durability = 1;
  weapon.age = 5;
  check(blue.equip(ITEM_DEFS.sword) === true, 're-equipping the same slot returns true');
  check(blue.equipment.weapon.durability === 4 && blue.equipment.weapon.age === 0, 're-equip restores durability and age');
  const refreshEvent = blue.drainEquipmentEvents()[0];
  check(refreshEvent && refreshEvent.type === 'equip' && refreshEvent.refreshed === true, 're-equip event has refreshed=true');

  check(blue.equip({ type: 'ring', slot: 'head', durability: 1 }) === false, 'unknown slot returns false');
  check(blue.equipment.weapon.type === 'sword', 'unknown slot leaves the weapon slot alone');

  const dead = makeFighter('red', 500);
  dead.state = 'dead';
  check(dead.equip(ITEM_DEFS.shield) === false, 'dead fighter cannot equip');
  check(dead.equipment.offhand === null && dead.drainEquipmentEvents().length === 0, 'dead equip leaves no state or events');
}

function testAttackStats() {
  const { blue } = makeDuel();
  check(blue.getAttackRange() === 60 && blue.getAttackDamage() === 8, 'base range/damage are exactly CONFIG (60/8)');
  blue.equip(ITEM_DEFS.sword);
  check(blue.getAttackRange() === 76 && blue.getAttackDamage() === 14, 'sword range/damage are 76/14');
  blue.equipment.weapon.durability = 0;
  check(blue.getAttackRange() === 60 && blue.getAttackDamage() === 8, 'broken sword falls back to 60/8');
}

function testSwordCombat() {
  const { blue, red } = makeDuel(300, 340);
  blue.equip(ITEM_DEFS.sword);
  blue.drainEquipmentEvents();
  blue.attack(red);
  check(red.hp === 86, `sword hit deals 14 (hp=${red.hp})`);
  check(blue.equipment.weapon.durability === 3, `sword durability 4 -> 3 (got ${blue.equipment.weapon.durability})`);
  check(blue.equipment.weapon.hitFlash === CONFIG.world.hitFlashDuration, 'sword hit sets hitFlash');

  for (let i = 0; i < 3; i++) blue.attack(red);
  check(blue.equipment.weapon === null, 'sword breaks after four hits');
  const events = blue.drainEquipmentEvents();
  const useEvents = events.filter((event) => event.type === 'use');
  const endEvents = events.filter((event) => event.type === 'end');
  check(useEvents.length === 4, `four use events after four hits (got ${useEvents.length})`);
  check(useEvents.every((event) => event.slot === 'weapon'), 'all use events are weapon events');
  check(useEvents[3].durability === 0 && useEvents[3].broken === true, 'last use event reports broken=true');
  check(endEvents.length === 1 && endEvents[0].reason === 'broken', 'breaking emits one end/broken event after the uses');

  const hpBefore = red.hp;
  blue.attack(red);
  check(hpBefore - red.hp === 8, `fifth hit deals base 8 (dealt ${hpBefore - red.hp})`);
}

function testSwordBreakEvent() {
  const { blue, red } = makeDuel(300, 340);
  blue.equip(ITEM_DEFS.sword);
  blue.drainEquipmentEvents();
  for (let i = 0; i < 4; i++) {
    blue.attack(red);
    if (blue.equipment.weapon !== null) blue.drainEquipmentEvents();
  }
  const collected = blue.equipmentEvents;
  check(blue.equipment.weapon === null, 'sword slot is empty after the fourth hit');
  check(blue.getAttackRange() === 60, 'range returns to 60 after the sword breaks');
}

function testShieldAbsorb() {
  const { blue, red } = makeDuel(300, 340);
  red.equip(ITEM_DEFS.shield);
  red.drainEquipmentEvents();

  blue.attack(red);
  check(red.hp === 100, 'absorbed hit leaves hp unchanged');
  check(red.state === 'idle', `absorbed hit does not enter hurt (state=${red.state})`);
  check(red.equipment.offhand.durability === 2, `shield durability 3 -> 2 (got ${red.equipment.offhand.durability})`);
  const absorbEvent = red.drainEquipmentEvents()[0];
  check(absorbEvent && absorbEvent.type === 'absorb' && absorbEvent.source === 'melee' && absorbEvent.broken === false, 'absorb event reports melee source');

  blue.attack(red);
  blue.attack(red);
  check(red.equipment.offhand === null, 'shield breaks after three absorbed hits');
  const events = red.drainEquipmentEvents();
  check(events.some((event) => event.type === 'absorb' && event.broken === true && event.durability === 0), 'third absorb reports broken');
  check(events.some((event) => event.type === 'end' && event.reason === 'broken'), 'broken shield emits end event');

  const hpBefore = red.hp;
  blue.attack(red);
  check(hpBefore - red.hp === 8, `hit after the shield breaks deals normal damage (dealt ${hpBefore - red.hp})`);
  check(red.state === 'hurt', 'hit after the shield breaks hurts normally');

  // The sword loses durability even when the hit is absorbed.
  const duel = makeDuel(300, 340);
  duel.blue.equip(ITEM_DEFS.sword);
  duel.red.equip(ITEM_DEFS.shield);
  duel.blue.drainEquipmentEvents();
  duel.blue.attack(duel.red);
  check(duel.blue.equipment.weapon.durability === 3, 'sword durability drops even when the hit is absorbed');
}

function testProjectileAbsorb() {
  const blue = makeFighter('blue', 300);
  const red = makeFighter('red', 700);
  blue.equip(ITEM_DEFS.shield);
  blue.drainEquipmentEvents();
  blue.state = 'charge';
  blue.stateTimer = CONFIG.combat.chargeDuration;

  const system = new ProjectileSystem();
  const y = blue.y - CONFIG.combat.projectileHeight;
  system.spawn({ side: 'red', x: 260, prevX: 260, y, dir: 1, damage: CONFIG.combat.rangedDamage });
  const impacts = system.update(0.1, { fighters: [blue, red], world: new ItemWorld() });
  check(impacts.length === 1, `projectile hits the shielded fighter (impacts=${impacts.length})`);
  check(impacts[0].target === 'fighter' && impacts[0].absorbed === true, 'impact reports absorbed=true');
  check(blue.hp === 100, 'shielded fighter keeps full hp against the projectile');
  check(blue.state === 'charge', 'absorbed projectile does not interrupt the charge');
  check(blue.equipment.offhand && blue.equipment.offhand.durability === 2, 'shield durability drops by one on projectile absorb');
  const absorb = blue.drainEquipmentEvents().find((event) => event.type === 'absorb');
  check(absorb && absorb.source === 'projectile', 'absorb event reports projectile source');

  for (let i = 0; i < 100 && blue.state === 'charge'; i++) blue.update(0.016, red, null);
  const shot = blue.consumeShot();
  check(shot && shot.damage === CONFIG.combat.rangedDamage, 'charge completes and fires after absorbing a projectile');
}

function testLifetime() {
  const { blue } = makeDuel();
  blue.equip(ITEM_DEFS.sword);
  blue.drainEquipmentEvents();
  blue.updateEquipment(9.99);
  check(blue.equipment.weapon !== null && blue.drainEquipmentEvents().length === 0, 'equipment survives just before lifetime');
  blue.updateEquipment(0.02);
  check(blue.equipment.weapon === null, 'equipment expires at lifetime');
  const end = blue.drainEquipmentEvents()[0];
  check(end && end.type === 'end' && end.reason === 'expired' && end.itemType === 'sword', 'expiry emits end/expired');
  check(blue.getEquipmentInfo().weapon === null, 'equipment info clears after expiry');
}

function testDeathClearsEquipment() {
  const { blue } = makeDuel();
  blue.equip(ITEM_DEFS.sword);
  blue.equip(ITEM_DEFS.shield);
  blue.equipment.offhand.durability = 0;
  blue.drainEquipmentEvents();
  blue.takeDamage(200, { source: 'melee' });
  check(blue.state === 'dead' && blue.hp === 0, 'lethal damage kills the fighter');
  check(blue.equipment.weapon === null && blue.equipment.offhand === null, 'death clears both equipment slots');
  check(blue.drainEquipmentEvents().length === 0, 'death clears equipment without events');
  const afterDeath = blue.takeDamage(50, { source: 'melee' });
  check(afterDeath.absorbed === false && afterDeath.dealt === 0, 'damage on a dead fighter returns zero');
}

function testRangeAdvantage() {
  const blue = makeFighter('blue', 300);
  const red = makeFighter('red', 400);
  blue.equip(ITEM_DEFS.sword);
  blue.drainEquipmentEvents();
  let firstHitDistance = null;
  for (let i = 0; i < 200 && firstHitDistance === null; i++) {
    blue.update(0.0167, red, null);
    red.update(0.0167, blue, null);
    blue.tryAttack(red, null);
    if (red.hp < 100) {
      firstHitDistance = Math.abs(red.x - blue.x);
      break;
    }
    red.tryAttack(blue, null);
  }
  check(firstHitDistance !== null, 'sword fighter lands the first melee hit');
  check(blue.hp === 100, 'unarmed fighter has not hit yet');
  check(firstHitDistance > 60, `first sword hit lands outside the base 60 range (distance=${firstHitDistance})`);
  near(firstHitDistance, 76, 2.5, 'first sword hit lands near the 76 sword range');
  check(red.hp === 86, `first sword hit deals 14 (hp=${red.hp})`);
}

function testTryPlace() {
  const world = new ItemWorld();
  const ink = makeFullInk();
  const blue = makeFighter('blue', 300);
  const result = world.tryPlace(makePlaceRequest('sword', 'blue', [blue], ink));
  check(result.ok === true && result.reason === null, 'sword placement succeeds');
  check(result.item === null && result.equipped === true, 'sword placement has no world item and equipped=true');
  check(result.def === ITEM_DEFS.sword, 'sword placement returns the def');
  near(ink.value, CONFIG.ink.max - ITEM_DEFS.sword.cost, 1e-9, 'sword placement spends ink');
  near(world.cooldownRemaining('blue', 'sword'), ITEM_DEFS.sword.cooldown, 1e-9, 'sword placement sets cooldown');
  check(blue.equipment.weapon && blue.equipment.weapon.type === 'sword', 'fighter receives the sword');
  check(world.items.length === 0, 'equipment never becomes a world item');

  const noTargetWorld = new ItemWorld();
  const noTargetInk = makeFullInk();
  const dead = makeFighter('blue', 300);
  dead.state = 'dead';
  const noTarget = noTargetWorld.tryPlace(makePlaceRequest('sword', 'blue', [dead], noTargetInk));
  check(noTarget.ok === false && noTarget.reason === 'no_target', `dead owner yields no_target (got ${noTarget.reason})`);
  check(noTarget.equipped === false, 'no_target result has equipped=false');
  check(noTargetInk.value === CONFIG.ink.max && noTargetWorld.cooldownRemaining('blue', 'sword') === 0, 'no_target has no side effects');

  const missing = new ItemWorld().tryPlace(makePlaceRequest('shield', 'red', [blue], makeFullInk()));
  check(missing.reason === 'no_target', 'fighter on the other side does not count as a target');

  const orderWorld = new ItemWorld();
  orderWorld.cooldowns.blue = { sword: 1.0 };
  const orderInk = makeFullInk();
  orderInk.value = 0;
  const order = orderWorld.tryPlace(makePlaceRequest('sword', 'blue', [], orderInk));
  check(order.reason === 'cooldown', `cooldown wins over no_ink and no_target (got ${order.reason})`);
  orderWorld.cooldowns.blue = {};
  const noInk = orderWorld.tryPlace(makePlaceRequest('sword', 'blue', [], orderInk));
  check(noInk.reason === 'no_ink', `no_ink wins over no_target (got ${noInk.reason})`);

  const wallWorld = new ItemWorld();
  const wallInk = makeFullInk();
  const wall = wallWorld.tryPlace(makePlaceRequest('wall', 'blue', [], wallInk));
  check(wall.ok === true && wall.item && wall.item.type === 'wall' && wall.equipped === false, 'wall placement still creates a world item');
}

function testSimulation() {
  const sim = new Simulation({ seed: 3 });
  const events = sim.step(0, [{ type: 'place', side: 'blue', item: 'sword', x: 300, y: 200 }]);
  const placeIndex = events.findIndex((event) => event.type === 'place_result');
  const equipIndex = events.findIndex((event) => event.type === 'equipment_equip');
  const place = events[placeIndex];
  const equip = events[equipIndex];
  check(place && place.ok === true && place.equipped === true && place.itemId === null, 'sim place_result reports equipment');
  check(equipIndex === placeIndex + 1, 'equipment_equip follows place_result immediately');
  check(equip && equip.side === 'blue' && equip.slot === 'weapon' && equip.itemType === 'sword' && equip.durability === 4 && equip.refreshed === false, 'equipment_equip carries the agreed fields');
  const view = sim.getView('blue');
  check(view.self.equipment.weapon && view.self.equipment.weapon.type === 'sword' && view.self.equipment.weapon.remaining === 10, 'getView exposes equipment info');
  check(view.itemDefs.sword.slot === 'weapon' && view.itemDefs.wall.slot === null, 'itemDefs exposes slot');

  // Shield absorbs a projectile: projectile_hit{absorbed} then equipment_absorb, no fighter_hurt.
  const shieldSim = new Simulation({ seed: 3 });
  shieldSim.fighters.blue.equip(ITEM_DEFS.shield);
  shieldSim.fighters.blue.drainEquipmentEvents();
  const y = CONFIG.groundY - CONFIG.combat.projectileHeight;
  shieldSim.projectiles.spawn({ side: 'red', x: 200, prevX: 200, y, dir: -1, damage: CONFIG.combat.rangedDamage });
  const impactEvents = [];
  for (let i = 0; i < 200; i++) {
    impactEvents.push(...shieldSim.step(0.0167, []));
    if (impactEvents.some((event) => event.type === 'equipment_absorb')) break;
  }
  const hitIndex = impactEvents.findIndex((event) => event.type === 'projectile_hit');
  const absorbIndex = impactEvents.findIndex((event) => event.type === 'equipment_absorb');
  check(hitIndex >= 0 && impactEvents[hitIndex].absorbed === true, 'projectile_hit reports absorbed=true');
  check(absorbIndex > hitIndex, 'equipment_absorb follows projectile_hit');
  check(impactEvents[absorbIndex].source === 'projectile' && impactEvents[absorbIndex].broken === false, 'equipment_absorb carries source and broken');
  check(!impactEvents.some((event) => event.type === 'fighter_hurt' && event.side === 'blue'), 'absorbed projectile produces no fighter_hurt for blue');

  // Expiry produces equipment_end through the normal step drain.
  const expirySim = new Simulation({ seed: 3 });
  expirySim.fighters.blue.equip(ITEM_DEFS.sword);
  expirySim.fighters.blue.drainEquipmentEvents();
  expirySim.fighters.blue.updateEquipment(ITEM_DEFS.sword.lifetime + 0.01);
  const endEvent = expirySim.step(0, []).find((event) => event.type === 'equipment_end');
  check(endEvent && endEvent.side === 'blue' && endEvent.reason === 'expired', 'expired sword emits equipment_end');

  // Recorder/Replayer with equipment commands match at every step.
  const recorded = new Simulation({ seed: 9 });
  const recorder = new Recorder(recorded);
  const digests = [];
  const commandsByStep = {
    0: [{ type: 'place', side: 'blue', item: 'sword', x: 300, y: 200 }],
    30: [{ type: 'place', side: 'blue', item: 'shield', x: 400, y: 200 }],
  };
  for (let i = 0; i < 600; i++) {
    const cmds = commandsByStep[i] || [];
    recorder.record(0.0167, cmds);
    recorded.step(0.0167, cmds);
    digests.push(recorded.digest());
  }
  const replayDigests = [];
  Replayer.replay(recorder.toJSON(), {
    onStep(index, replaySim) {
      replayDigests.push(replaySim.digest());
    },
  });
  check(JSON.stringify(replayDigests) === JSON.stringify(digests), 'replay digests match at every step with equipment');

  const again = new Simulation({ seed: 9 });
  const againEvents = [];
  for (let i = 0; i < 600; i++) {
    againEvents.push(...again.step(0.0167, commandsByStep[i] || []));
  }
  check(again.digest() === recorded.digest(), 'same seed and commands stay deterministic');
  check(againEvents.some((event) => event.type === 'equipment_use'), 'equipment_use appears once the sword hits');
}

function createRecordingContext() {
  const calls = [];
  const alphaValues = [];
  let alpha = 1;
  const stack = [];
  const styles = {
    fillStyle: '#000000', strokeStyle: '#000000', lineWidth: 1,
    lineCap: 'butt', lineJoin: 'miter', font: '10px sans-serif',
    textAlign: 'start', textBaseline: 'alphabetic',
  };
  const ctx = { calls, alphaValues };
  const current = () => ({
    globalAlpha: alpha, fillStyle: styles.fillStyle, strokeStyle: styles.strokeStyle,
    lineWidth: styles.lineWidth, font: styles.font, textAlign: styles.textAlign,
  });
  Object.defineProperty(ctx, 'globalAlpha', {
    get() { return alpha; },
    set(value) { alpha = value; alphaValues.push(value); },
  });
  for (const key of Object.keys(styles)) {
    Object.defineProperty(ctx, key, {
      get() { return styles[key]; },
      set(value) { styles[key] = value; },
    });
  }
  const methods = [
    'beginPath', 'closePath', 'moveTo', 'lineTo', 'arc', 'stroke', 'fill',
    'fillRect', 'strokeRect', 'clearRect', 'fillText', 'translate', 'scale', 'rotate', 'setLineDash',
  ];
  ctx.save = () => {
    stack.push(current());
    calls.push({ name: 'save', args: [], ...current() });
  };
  ctx.restore = () => {
    const state = stack.pop();
    if (state) {
      alpha = state.globalAlpha;
      for (const key of Object.keys(styles)) styles[key] = state[key];
    }
    calls.push({ name: 'restore', args: [], ...current() });
  };
  for (const name of methods) {
    ctx[name] = (...args) => calls.push({ name, args, ...current() });
  }
  return ctx;
}

function hasPose(fighter) {
  fighter.pose = {
    frontShoulder: { x: fighter.x + 4, y: fighter.y - 60 },
    frontElbow: { x: fighter.x + 14, y: fighter.y - 60 },
    frontHand: { x: fighter.x + 24, y: fighter.y - 60 },
    backShoulder: { x: fighter.x - 4, y: fighter.y - 60 },
    backElbow: { x: fighter.x - 14, y: fighter.y - 62 },
    backHand: { x: fighter.x - 20, y: fighter.y - 64 },
    alpha: CONFIG.colors.deadAlpha,
  };
}

function testRendering() {
  const ctx = createRecordingContext();
  const validAlpha = () => ctx.alphaValues.concat(ctx.calls.map((call) => call.globalAlpha))
    .every((value) => Number.isFinite(value) && value >= 0 && value <= 1);
  const safe = (label, fn) => {
    let error = null;
    try {
      fn();
    } catch (caught) {
      error = caught;
    }
    check(!error, `${label} does not throw${error ? ` (${error.message})` : ''}`);
    check(validAlpha(), `${label} keeps globalAlpha within [0,1]`);
  };

  const empty = makeFighter('blue', 300);
  ctx.calls.length = 0;
  safe('empty equipment', () => {
    drawEquipment(ctx, empty);
    drawEquipmentHud(ctx, empty);
  });
  check(ctx.calls.length === 0, 'empty equipment draws nothing');

  const sword = makeFighter('blue', 300);
  hasPose(sword);
  sword.equip(ITEM_DEFS.sword);
  ctx.calls.length = 0;
  safe('sword only', () => drawEquipment(ctx, sword));
  check(ctx.calls.some((call) => call.name === 'moveTo'), 'sword is drawn with strokes');

  const shield = makeFighter('red', 500);
  hasPose(shield);
  shield.equip(ITEM_DEFS.shield);
  ctx.calls.length = 0;
  safe('shield only', () => drawEquipment(ctx, shield));
  check(ctx.calls.some((call) => call.name === 'arc'), 'shield is drawn with an arc');

  const both = makeFighter('blue', 600);
  hasPose(both);
  both.equip(ITEM_DEFS.sword);
  both.equip(ITEM_DEFS.shield);
  both.equipment.weapon.hitFlash = CONFIG.world.hitFlashDuration * 0.5;
  both.equipment.offhand.hitFlash = CONFIG.world.hitFlashDuration;
  both.equipment.weapon.durability = 2;
  both.equipment.offhand.durability = 1;
  ctx.calls.length = 0;
  safe('both with flash', () => {
    drawEquipment(ctx, both);
    drawEquipmentHud(ctx, both);
  });
  const hudRects = ctx.calls.filter((call) => call.name === 'fillRect');
  check(hudRects.length >= 4, `HUD draws pips and life bars (rects=${hudRects.length})`);

  const dead = makeFighter('blue', 300);
  hasPose(dead);
  dead.equip(ITEM_DEFS.sword);
  dead.state = 'dead';
  ctx.calls.length = 0;
  safe('dead fighter', () => drawEquipment(ctx, dead));
  check(ctx.calls.length === 0, 'dead fighter draws no equipment');

  const noPose = makeFighter('blue', 300);
  noPose.equip(ITEM_DEFS.sword);
  ctx.calls.length = 0;
  safe('missing pose', () => drawEquipment(ctx, noPose));
  check(ctx.calls.length === 0, 'missing pose draws no sword');
  safe('missing pose HUD', () => drawEquipmentHud(ctx, noPose));

  const stages = Array.from(Renderer.STAGES);
  check(stages.includes('equipment:blue') && stages.includes('equipment:red'), 'Renderer.STAGES includes both equipment stages');
  check(stages.indexOf('equipment:blue') === stages.indexOf('fighter:red') + 1, 'equipment:blue follows fighter:red');
  check(stages.indexOf('equipment:blue') < stages.indexOf('equipment:red') && stages.indexOf('equipment:red') < stages.indexOf('chargeOrb:blue'), 'equipment stages sit before chargeOrb');
}

try {
  testItemDefs();
  testEquip();
  testAttackStats();
  testSwordCombat();
  testSwordBreakEvent();
  testShieldAbsorb();
  testProjectileAbsorb();
  testLifetime();
  testDeathClearsEquipment();
  testRangeAdvantage();
  testTryPlace();
  testSimulation();
  testRendering();
} catch (error) {
  failures.push(`fatal: ${error.stack || error}`);
}

console.log(`Passed checks: ${passed}`);
console.log(`Failed checks: ${failures.length}`);
if (failures.length > 0) {
  console.log('Failures:');
  for (const failure of failures.slice(0, 50)) console.log(`  - ${failure}`);
  if (failures.length > 50) console.log(`  ... and ${failures.length - 50} more`);
  process.exitCode = 1;
} else {
  process.exitCode = 0;
}
