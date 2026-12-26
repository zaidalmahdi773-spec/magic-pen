'use strict';

// Deterministic tests for the ink resource, item definitions, world items, and placement.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const context = vm.createContext({ console, Math });
context.window = context;

function loadScript(file, codeOverride = null) {
  const code = codeOverride === null ? fs.readFileSync(path.join(ROOT, file), 'utf8') : codeOverride;
  vm.runInContext(code, context, { filename: file });
}

// The pickup path stays tested with throwaway fixture defs that copy the old
// sword/shield stats; the real sword and shield are equipment now.
const ORB_DEF = "  orb: Object.freeze({ type: 'orb', displayName: 'كرة', kind: 'pickup', cost: 20, cooldown: 1.5, lifetime: 10, maxActive: 1, width: 44, height: 10, durability: 4 }),\n";
const WARD_DEF = "  ward: Object.freeze({ type: 'ward', displayName: 'حاجز صغير', kind: 'pickup', cost: 25, cooldown: 2.5, lifetime: 10, maxActive: 1, width: 32, height: 32, durability: 3 }),\n";
const itemsSource = fs.readFileSync(path.join(ROOT, 'items.js'), 'utf8');
const itemsWithFixtures = itemsSource.replace('  sword: Object.freeze({', ORB_DEF + WARD_DEF + '  sword: Object.freeze({');
if (itemsWithFixtures === itemsSource) throw new Error('items.js fixture injection failed');

loadScript('config.js');
loadScript('items.js', itemsWithFixtures);
loadScript('ink.js');
loadScript('itemart.js');
loadScript('world.js');
const get = (name) => vm.runInContext(name, context);

const CONFIG = get('CONFIG');
const ITEM_DEFS = get('ITEM_DEFS');
const Ink = get('Ink');
const WorldItem = get('WorldItem');
const ItemWorld = get('ItemWorld');
const drawItemArt = get('drawItemArt');
const drawItemDurability = get('drawItemDurability');
const drawItemIcon = get('drawItemIcon');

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

function makeGesture(centerX = 300, centerY = 250) {
  return {
    id: 1,
    owner: 'blue',
    strokes: [[{ x: centerX, y: centerY - 20, t: 0 }, { x: centerX, y: centerY + 20, t: 0.2 }]],
    bounds: {
      minX: centerX - 10,
      minY: centerY - 20,
      maxX: centerX + 10,
      maxY: centerY + 20,
      width: 20,
      height: 40,
      centerX,
      centerY,
    },
    pointCount: 2,
    strokeCount: 1,
    duration: 0.2,
  };
}

function makeSetup() {
  const world = new ItemWorld();
  const ink = new Ink();
  ink.value = CONFIG.ink.max;
  return { world, ink };
}

function place(world, ink, label, options = {}) {
  const gesture = options.gesture !== undefined ? options.gesture : makeGesture(options.centerX === undefined ? 300 : options.centerX, options.centerY === undefined ? 250 : options.centerY);
  return world.tryPlace({
    label,
    gesture,
    owner: options.owner === undefined ? 'blue' : options.owner,
    ink: 'ink' in options ? options.ink : ink,
    fighters: options.fighters === undefined ? [] : options.fighters,
  });
}

function createRecordingContext() {
  const calls = [];
  const alphaValues = [];
  let alpha = 1;
  const stack = [];
  const styles = {
    fillStyle: '#000000',
    strokeStyle: '#000000',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    font: '10px sans-serif',
    textAlign: 'start',
    textBaseline: 'alphabetic',
  };
  const ctx = { calls, alphaValues };

  function current() {
    return {
      globalAlpha: alpha,
      fillStyle: styles.fillStyle,
      strokeStyle: styles.strokeStyle,
      lineWidth: styles.lineWidth,
      font: styles.font,
      textAlign: styles.textAlign,
    };
  }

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
    'fillRect', 'strokeRect', 'clearRect', 'fillText', 'translate', 'scale',
    'rotate', 'setLineDash',
  ];
  ctx.save = () => {
    const state = current();
    stack.push(state);
    calls.push({ name: 'save', args: [], ...current() });
  };
  ctx.restore = () => {
    const state = stack.pop();
    if (state) {
      alpha = state.globalAlpha;
      styles.fillStyle = state.fillStyle;
      styles.strokeStyle = state.strokeStyle;
      styles.lineWidth = state.lineWidth;
      styles.font = state.font;
      styles.textAlign = state.textAlign;
    }
    calls.push({ name: 'restore', args: [], ...current() });
  };
  for (const name of methods) {
    ctx[name] = (...args) => {
      calls.push({ name, args, ...current() });
    };
  }
  return ctx;
}

function allAlphasValid(ctx) {
  const values = ctx.alphaValues.concat(ctx.calls.map((call) => call.globalAlpha));
  return values.every((value) => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1);
}

function testInk() {
  const config = CONFIG.ink;
  const ink = new Ink();
  check(ink.value === config.startValue, `Ink starts at startValue=${config.startValue} (got ${ink.value})`);
  check(ink.max === config.max, `Ink max equals CONFIG.ink.max (${ink.max})`);
  check(ink.lowFlashTimer === 0, 'Ink lowFlashTimer starts at 0');
  near(ink.fraction, config.startValue / config.max, 1e-12, 'Ink fraction equals value/max');
  check(ink.fraction >= 0 && ink.fraction <= 1, 'Ink fraction is within [0,1]');

  ink.update(1);
  near(ink.value, config.startValue + config.regenPerSecond, 1e-9, 'Ink.update(1) adds regenPerSecond');
  ink.update(1000);
  check(ink.value === config.max, `Ink never exceeds max (got ${ink.value})`);
  check(ink.fraction === 1, 'Ink fraction is 1 at max');

  ink.value = 20;
  const beforeFailed = ink.value;
  check(ink.spend(25) === false, 'Ink.spend(cost > value) returns false');
  check(ink.value === beforeFailed, 'failed Ink.spend leaves value unchanged');
  check(ink.canSpend(20) === true, 'Ink.canSpend returns true when value equals cost');
  check(ink.spend(20) === true, 'Ink.spend succeeds when value equals cost');
  check(ink.value === 0, `successful Ink.spend subtracts exactly (got ${ink.value})`);
  check(ink.canSpend(1) === false, 'Ink.canSpend is false after spending all ink');

  ink.flashLow();
  check(ink.lowFlashTimer === config.lowFlashDuration, 'Ink.flashLow sets lowFlashTimer to lowFlashDuration');
  ink.update(config.lowFlashDuration / 2);
  near(ink.lowFlashTimer, config.lowFlashDuration / 2, 1e-9, 'lowFlashTimer decreases with update(dt)');
  ink.update(config.lowFlashDuration);
  check(ink.lowFlashTimer === 0, 'lowFlashTimer reaches 0 and never goes negative');

  ink.reset();
  check(ink.value === config.startValue && ink.lowFlashTimer === 0, 'Ink.reset restores startValue and clears lowFlashTimer');

  const ctx = createRecordingContext();
  ink.value = 42.7;
  let error = null;
  try {
    ink.render(ctx);
  } catch (caught) {
    error = caught;
  }
  check(!error, `Ink.render does not throw${error ? ` (${error.message})` : ''}`);
  check(allAlphasValid(ctx), 'Ink.render uses globalAlpha within [0,1]');
  const textCall = ctx.calls.find((call) => call.name === 'fillText');
  check(textCall && textCall.args[0] === '42', `Ink.render prints floor(value) (got ${textCall ? textCall.args[0] : 'none'})`);
  check(ctx.calls.some((call) => call.name === 'fillRect' && call.fillStyle === config.bar.fill), 'Ink.render fills the bar with bar.fill');
  ink.flashLow();
  ctx.calls.length = 0;
  ink.render(ctx);
  check(ctx.calls.some((call) => call.name === 'fillRect' && call.fillStyle === config.bar.lowColor), 'Ink.render uses lowColor while lowFlashTimer > 0');
}

function testItemDefs() {
  check(Object.isFrozen(ITEM_DEFS), 'ITEM_DEFS is frozen');
  const keys = Object.keys(ITEM_DEFS).sort();
  check(JSON.stringify(keys) === JSON.stringify(['orb', 'shield', 'sword', 'wall', 'ward']), `ITEM_DEFS has wall/sword/shield plus two pickup fixtures (got ${keys.join(',')})`);
  let mutationThrew = false;
  try {
    ITEM_DEFS.wall.cost = 999;
  } catch (error) {
    mutationThrew = true;
  }
  check(ITEM_DEFS.wall.cost === 30, `ITEM_DEFS.wall is frozen; cost stays 30 (mutationThrew=${mutationThrew})`);
  let addThrew = false;
  try {
    ITEM_DEFS.extra = { type: 'extra' };
  } catch (error) {
    addThrew = true;
  }
  check(!('extra' in ITEM_DEFS), `ITEM_DEFS cannot gain new keys (addThrew=${addThrew})`);

  for (const key of keys) {
    const def = ITEM_DEFS[key];
    check(Object.isFrozen(def), `ITEM_DEFS.${key} is frozen`);
    check(def.type === key, `ITEM_DEFS.${key}.type equals key (got ${def.type})`);
    check(typeof def.displayName === 'string' && def.displayName.length > 0, `ITEM_DEFS.${key}.displayName is non-empty string`);
    for (const field of ['cost', 'cooldown', 'lifetime', 'maxActive', 'width', 'height', 'durability']) {
      check(typeof def[field] === 'number' && Number.isFinite(def[field]) && def[field] > 0, `ITEM_DEFS.${key}.${field} is a positive number (got ${def[field]})`);
    }
    check(Number.isInteger(def.durability), `ITEM_DEFS.${key}.durability is an integer (got ${def.durability})`);
    check(!('hp' in def), `ITEM_DEFS.${key} has no hp field`);
    check(def.kind === 'barrier' || def.kind === 'pickup' || def.kind === 'equipment', `ITEM_DEFS.${key}.kind is barrier/pickup/equipment (got ${def.kind})`);
  }
  check(ITEM_DEFS.wall.durability === 2, `wall durability is 2 (got ${ITEM_DEFS.wall.durability})`);
  check(ITEM_DEFS.sword.durability === 4, `sword durability is 4 (got ${ITEM_DEFS.sword.durability})`);
  check(ITEM_DEFS.shield.durability === 3, `shield durability is 3 (got ${ITEM_DEFS.shield.durability})`);
  check(ITEM_DEFS.sword.kind === 'equipment' && ITEM_DEFS.sword.slot === 'weapon', 'sword is equipment in the weapon slot');
  check(ITEM_DEFS.shield.kind === 'equipment' && ITEM_DEFS.shield.slot === 'offhand', 'shield is equipment in the offhand slot');
  check(ITEM_DEFS.wall.kind === 'barrier' && ITEM_DEFS.wall.durability === 2 && ITEM_DEFS.wall.cost === 30, 'wall definition is unchanged');
}

function testPlaceWallSuccess() {
  const { world, ink } = makeSetup();
  const def = ITEM_DEFS.wall;
  const result = place(world, ink, 'wall', { centerX: 300, centerY: 250 });
  check(result.ok === true && result.reason === null, `wall placement succeeds (got ok=${result.ok}, reason=${result.reason})`);
  check(result.def === def, 'successful placement returns the matching def');
  const item = result.item;
  check(Boolean(item), 'successful placement returns an item');
  if (!item) return;
  check(item.id === 1, `first item id is 1 (got ${item.id})`);
  check(item.type === 'wall' && item.owner === 'blue' && item.kind === 'barrier', 'item type/owner/kind are wall/blue/barrier');
  check(item.x === 300, `wall x is gesture centerX 300 (got ${item.x})`);
  check(item.y === CONFIG.groundY, `wall y is groundY (got ${item.y})`);
  check(item.state === 'resting', `wall starts resting (got ${item.state})`);
  check(item.vy === 0 && item.age === 0 && item.spawnProgress === 0, 'wall starts with zero vy/age/spawnProgress');
  check(item.width === def.width && item.height === def.height && item.durability === def.durability && item.maxDurability === def.durability, 'wall dimensions and durability come from def');
  check(item.hitFlash === 0, `wall hitFlash starts at 0 (got ${item.hitFlash})`);
  check(item.lifetime === def.lifetime, 'wall lifetime comes from def');
  near(ink.value, CONFIG.ink.max - def.cost, 1e-9, 'wall placement subtracts cost from ink');
  near(world.cooldownRemaining('blue', 'wall'), def.cooldown, 1e-9, 'wall placement sets cooldown');
  check(world.getActive('wall').length === 1, `getActive('wall').length is 1 (got ${world.getActive('wall').length})`);
  check(world.items.length === 1 && world.items[0] === item, 'wall is stored in world.items');
}

function testCooldown() {
  const { world, ink } = makeSetup();
  const def = ITEM_DEFS.wall;
  const first = place(world, ink, 'wall', { centerX: 300 });
  check(first.ok, 'cooldown setup: first wall succeeds');
  const inkAfter = ink.value;
  const countAfter = world.items.length;
  const cooldownAfter = world.cooldownRemaining('blue', 'wall');
  const second = place(world, ink, 'wall', { centerX: 500 });
  check(second.ok === false && second.reason === 'cooldown', `immediate second wall fails with cooldown (got ${second.reason})`);
  check(second.item === null, 'cooldown failure returns item null');
  check(ink.value === inkAfter, 'cooldown failure does not change ink');
  check(world.items.length === countAfter, 'cooldown failure does not add items');
  near(world.cooldownRemaining('blue', 'wall'), cooldownAfter, 1e-9, 'cooldown failure does not reset cooldown');
  check(world.nextId === 2, `cooldown failure does not consume nextId (got ${world.nextId})`);

  world.update(2.01);
  ink.value = CONFIG.ink.max;
  const third = place(world, ink, 'wall', { centerX: 500 });
  check(third.ok === true, `wall succeeds after cooldown expires (got ${third.reason})`);
  near(world.cooldownRemaining('blue', 'wall'), def.cooldown, 1e-9, 'new wall resets cooldown');
}

function testNoInk() {
  const { world, ink } = makeSetup();
  ink.value = 10;
  const inkBefore = ink.value;
  const result = place(world, ink, 'wall', { centerX: 300 });
  check(result.ok === false && result.reason === 'no_ink', `insufficient ink fails with no_ink (got ${result.reason})`);
  check(ink.value === inkBefore, 'no_ink leaves ink unchanged');
  check(world.cooldownRemaining('blue', 'wall') === 0, 'no_ink does not set cooldown');
  check(world.items.length === 0, 'no_ink adds no item');
  check(result.item === null, 'no_ink returns item null');
  check(result.def === ITEM_DEFS.wall, 'no_ink still reports the looked-up def');
}

function testCheckOrder() {
  const { world, ink } = makeSetup();
  world.cooldowns.blue = { wall: 1.0 };
  ink.value = 0;
  const cooldownOverNoInk = place(world, ink, 'wall', { centerX: 300, fighters: [{ x: 300, state: 'idle' }] });
  check(cooldownOverNoInk.reason === 'cooldown', `cooldown has priority over no_ink and blocked (got ${cooldownOverNoInk.reason})`);
  check(ink.value === 0 && world.items.length === 0, 'cooldown-before-no_ink has no side effects');

  const unknownOverAll = place(world, ink, 'cross', { centerX: 300, fighters: [{ x: 300, state: 'idle' }] });
  check(unknownOverAll.reason === 'unknown_item', `unknown_item is checked before cooldown/no_ink/blocked (got ${unknownOverAll.reason})`);
  check(unknownOverAll.item === null && unknownOverAll.def === null, 'unknown_item returns null item and def');

  const fresh = makeSetup();
  fresh.ink.value = 0;
  const blockedFighter = [{ x: 300, state: 'idle' }];
  const noInkOverBlocked = place(fresh.world, fresh.ink, 'wall', { centerX: 300, fighters: blockedFighter });
  check(noInkOverBlocked.reason === 'no_ink', `no_ink has priority over blocked (got ${noInkOverBlocked.reason})`);
  check(fresh.world.items.length === 0 && fresh.ink.value === 0, 'no_ink-before-blocked has no side effects');
  fresh.ink.value = CONFIG.ink.max;
  const blocked = place(fresh.world, fresh.ink, 'wall', { centerX: 300, fighters: blockedFighter });
  check(blocked.reason === 'blocked', `blocked is checked after no_ink (got ${blocked.reason})`);
}

function testBlocked() {
  const def = ITEM_DEFS.wall;
  const { world, ink } = makeSetup();
  const inkBefore = ink.value;
  const blocked = place(world, ink, 'wall', { centerX: 305, fighters: [{ x: 300, state: 'idle' }] });
  check(blocked.ok === false && blocked.reason === 'blocked', `living fighter near wall blocks placement (got ${blocked.reason})`);
  check(ink.value === inkBefore, 'blocked leaves ink unchanged');
  check(world.cooldownRemaining('blue', 'wall') === 0, 'blocked leaves cooldown unchanged');
  check(world.items.length === 0 && world.nextId === 1, 'blocked adds no item and does not consume nextId');

  const farEnough = def.width / 2 + CONFIG.world.fighterHalfWidth + CONFIG.world.blockedPadding + 1;
  const allowed = place(world, ink, 'wall', { centerX: 300 + farEnough, fighters: [{ x: 300, state: 'idle' }] });
  check(allowed.ok === true, `fighter beyond block distance allows wall (got ${allowed.reason})`);

  const deadSetup = makeSetup();
  const deadFighter = place(deadSetup.world, deadSetup.ink, 'wall', { centerX: 305, fighters: [{ x: 300, state: 'dead' }] });
  check(deadFighter.ok === true, `dead fighter does not block wall (got ${deadFighter.reason})`);

  const pickupSetup = makeSetup();
  const orb = place(pickupSetup.world, pickupSetup.ink, 'orb', {
    centerX: 300,
    centerY: 100,
    fighters: [{ x: 300, state: 'idle' }],
  });
  check(orb.ok === true, `pickup is not blocked by a fighter underneath (got ${orb.reason})`);
  check(orb.item && orb.item.state === 'falling', 'pickup fixture starts falling');
}

function testUnknownItem() {
  for (const label of ['cross', 'toString', '__proto__', 'hasOwnProperty', 'constructor', '']) {
    const { world, ink } = makeSetup();
    const inkBefore = ink.value;
    let result = null;
    let error = null;
    try {
      result = place(world, ink, label, { centerX: 300 });
    } catch (caught) {
      error = caught;
    }
    check(!error, `unknown label '${label}' does not throw${error ? ` (${error.message})` : ''}`);
    if (!result) continue;
    check(result.ok === false && result.reason === 'unknown_item', `unknown label '${label}' returns unknown_item (got ${result.reason})`);
    check(result.item === null && result.def === null, `unknown label '${label}' returns null item/def`);
    check(ink.value === inkBefore && world.items.length === 0, `unknown label '${label}' has no side effects`);
  }
}

function testSpawnXClamp() {
  const left = makeSetup();
  const leftResult = place(left.world, left.ink, 'wall', { centerX: 5 });
  check(leftResult.ok && leftResult.item.x === CONFIG.world.spawnMarginX, `centerX=5 clamps x to spawnMarginX (got ${leftResult.item && leftResult.item.x})`);

  const right = makeSetup();
  const rightResult = place(right.world, right.ink, 'wall', { centerX: 895 });
  const expectedRight = CONFIG.canvas.width - CONFIG.world.spawnMarginX;
  check(rightResult.ok && rightResult.item.x === expectedRight, `centerX=895 clamps x to canvasWidth - spawnMarginX (got ${rightResult.item && rightResult.item.x})`);
}

function testSwordFalling() {
  const { world, ink } = makeSetup();
  const result = place(world, ink, 'orb', { centerX: 320, centerY: 100 });
  check(result.ok, 'pickup fixture placement succeeds');
  const item = result.item;
  if (!item) return;
  check(item.y === 100 && item.state === 'falling' && item.vy === 0, 'pickup fixture starts at centerY=100 in falling state with vy=0');

  const dt = 1 / 60;
  let elapsed = 0;
  let crossed = false;
  let restTime = null;
  let guard = 0;
  while (item.state === 'falling' && guard < 600) {
    world.update(dt);
    elapsed += dt;
    guard++;
    if (item.y > CONFIG.groundY + 1e-9) crossed = true;
    if (item.state === 'resting' && restTime === null) restTime = elapsed;
  }
  check(item.state === 'resting', `pickup fixture eventually rests (state=${item.state})`);
  check(!crossed, 'pickup y never exceeds groundY during fall');
  check(item.y === CONFIG.groundY, `resting pickup y equals groundY exactly (got ${item.y})`);
  check(item.vy === 0, `resting pickup vy is 0 (got ${item.vy})`);
  const expectedFall = Math.sqrt((2 * (CONFIG.groundY - 100)) / CONFIG.world.gravity);
  check(restTime !== null && Math.abs(restTime - expectedFall) <= 0.1, `fall time ${restTime === null ? 'none' : restTime.toFixed(3)}s is within 0.1 of ${expectedFall.toFixed(3)}s`);
  for (let i = 0; i < 30; i++) world.update(dt);
  check(item.y === CONFIG.groundY && item.vy === 0 && item.state === 'resting', 'resting pickup stays on the ground on later updates');

  const clamped = makeSetup();
  const clampedResult = place(clamped.world, clamped.ink, 'ward', { centerX: 450, centerY: 1000 });
  check(clampedResult.ok && clampedResult.item.y === CONFIG.groundY, `centerY=1000 clamps pickup y to groundY (got ${clampedResult.item && clampedResult.item.y})`);
  clamped.world.update(dt);
  check(clampedResult.item.state === 'resting' && clampedResult.item.y === CONFIG.groundY && clampedResult.item.vy === 0, 'pickup clamped to groundY rests after first update');
}

function testLifetime() {
  const { world, ink } = makeSetup();
  const result = place(world, ink, 'wall', { centerX: 300 });
  const item = result.item;
  if (!item) {
    check(false, 'lifetime setup failed');
    return;
  }
  const lifetime = ITEM_DEFS.wall.lifetime;
  world.update(lifetime - 0.1);
  check(item.state === 'resting' && item.isActive(), `wall alive at ${lifetime - 0.1}s (state=${item.state}, age=${item.age})`);
  const alphaBeforeEnd = item.getAlpha();
  check(alphaBeforeEnd >= 0.5 && alphaBeforeEnd <= 1, `wall blinks in the last second before expiry (alpha=${alphaBeforeEnd})`);

  world.update(0.11);
  check(item.state === 'despawning', `wall becomes despawning after lifetime (state=${item.state}, age=${item.age})`);
  check(world.items.includes(item), 'despawning wall is still in world.items');
  const alphaDespawning = item.getAlpha();
  check(alphaDespawning > 0 && alphaDespawning < 1, `despawning wall alpha is between 0 and 1 (alpha=${alphaDespawning})`);
  item.update(0.1);
  const alphaLater = item.getAlpha();
  near(alphaDespawning - alphaLater, 0.1 / CONFIG.world.despawnFadeDuration, 1e-9, 'despawning alpha decreases linearly');
  world.update(0.31);
  check(item.state === 'dead', `wall becomes dead after fade duration (state=${item.state})`);
  check(!world.items.includes(item), 'dead wall is removed from world.items');
  check(world.items.length === 0, `world.items is empty after despawn (got ${world.items.length})`);
}

function testMaxActive() {
  const { world, ink } = makeSetup();
  const owners = 'blue';
  const setInk = () => { ink.value = CONFIG.ink.max; };

  const first = place(world, ink, 'wall', { centerX: 200, owner: owners });
  check(first.ok, 'maxActive wall 1 succeeds');
  world.update(ITEM_DEFS.wall.cooldown + 0.01);
  setInk();
  const second = place(world, ink, 'wall', { centerX: 400, owner: owners });
  check(second.ok, 'maxActive wall 2 succeeds');
  check(world.getActive('wall', owners).length === 2, 'two active walls after two placements');
  world.update(ITEM_DEFS.wall.cooldown + 0.01);
  setInk();
  const third = place(world, ink, 'wall', { centerX: 600, owner: owners });
  check(third.ok, 'maxActive third wall succeeds');
  check(first.item.state === 'despawning', `oldest wall (lowest id) becomes despawning (state=${first.item.state})`);
  check(second.item.isActive() && third.item.isActive(), 'newer walls stay active');
  check(world.getActive('wall', owners).length === 2, `active wall count stays at maxActive=2 (got ${world.getActive('wall', owners).length})`);

  const swordSetup = makeSetup();
  const s1 = place(swordSetup.world, swordSetup.ink, 'orb', { centerX: 300, centerY: 100 });
  check(s1.ok, 'first pickup fixture succeeds');
  swordSetup.world.update(ITEM_DEFS.orb.cooldown + 0.01);
  swordSetup.ink.value = CONFIG.ink.max;
  const s2 = place(swordSetup.world, swordSetup.ink, 'orb', { centerX: 500, centerY: 100 });
  check(s2.ok, 'second pickup fixture succeeds');
  check(s1.item.state === 'despawning', `first pickup becomes despawning (state=${s1.item.state})`);
  check(swordSetup.world.getActive('orb').length === 1 && swordSetup.world.getActive('orb')[0] === s2.item, 'only the newest pickup is active');
}

function testMaxItemsTotal() {
  const world = new ItemWorld();
  const ink = new Ink();
  const max = CONFIG.world.maxItemsTotal;
  const placed = [];
  for (let i = 0; i < max; i++) {
    ink.value = CONFIG.ink.max;
    const result = place(world, ink, 'wall', { centerX: 100 + i * 20, owner: `p${i}` });
    check(result.ok, `maxItems setup placement ${i + 1} succeeds`);
    placed.push(result.item);
  }
  check(world.getActive().length === max, `world reaches maxItemsTotal=${max} active items (got ${world.getActive().length})`);
  ink.value = CONFIG.ink.max;
  const extra = place(world, ink, 'wall', { centerX: 700, owner: 'p-overflow' });
  check(extra.ok, 'placement beyond maxItemsTotal still succeeds by despawning the oldest');
  check(world.getActive().length <= max, `active items never exceed maxItemsTotal (got ${world.getActive().length})`);
  check(world.getActive().length === max, `active items stay at maxItemsTotal after replacement (got ${world.getActive().length})`);
  check(placed[0].state === 'despawning', `oldest active item becomes despawning (state=${placed[0].state})`);
  check(world.items.includes(extra.item), 'new item is present in world.items');
  world.update(CONFIG.world.despawnFadeDuration + 0.01);
  check(world.getActive().length === max && world.items.length === max, `after fade, items count returns to ${max} (items=${world.items.length}, active=${world.getActive().length})`);
}

function testOwnersIndependent() {
  const { world, ink } = makeSetup();
  const blueWall = place(world, ink, 'wall', { centerX: 300, owner: 'blue' });
  check(blueWall.ok, 'blue wall succeeds');
  near(world.cooldownRemaining('blue', 'wall'), ITEM_DEFS.wall.cooldown, 1e-9, 'blue wall cooldown set');
  check(world.cooldownRemaining('red', 'wall') === 0, 'red wall cooldown stays zero');
  const redWall = place(world, ink, 'wall', { centerX: 600, owner: 'red' });
  check(redWall.ok === true, `red wall succeeds immediately (blue cooldown is independent) (got ${redWall.reason})`);
  check(world.getActive('wall', 'blue').length === 1, 'blue has one active wall');
  check(world.getActive('wall', 'red').length === 1, 'red has one active wall');

  world.update(ITEM_DEFS.wall.cooldown + 0.01);
  ink.value = CONFIG.ink.max;
  const blueWall2 = place(world, ink, 'wall', { centerX: 350, owner: 'blue' });
  check(blueWall2.ok, 'blue second wall succeeds after cooldown');
  check(world.getActive('wall', 'blue').length === 2, 'blue active walls reach its own maxActive=2');
  check(world.getActive('wall', 'red').length === 1 && redWall.item.isActive(), 'red active walls are unaffected by blue maxActive');

  const redWall2 = place(world, ink, 'wall', { centerX: 650, owner: 'red' });
  check(redWall2.ok === true, `red second wall succeeds with its own cooldown and maxActive (got ${redWall2.reason})`);
  check(world.getActive('wall', 'red').length === 2, 'red has two active walls independently');
}

function testManualDespawn() {
  const { world, ink } = makeSetup();
  const result = place(world, ink, 'orb', { centerX: 300, centerY: 100 });
  const item = result.item;
  if (!item) {
    check(false, 'manual despawn setup failed');
    return;
  }
  item.despawn();
  check(item.state === 'despawning' && item.despawnTimer === 0 && !item.isActive(), 'despawn moves active item to despawning with timer 0');
  world.update(0.29);
  check(world.items.includes(item) && item.state === 'despawning', 'item remains until fade duration elapses');
  world.update(0.02);
  check(item.state === 'dead' && !world.items.includes(item), 'item is dead and removed after fade duration');

  const second = makeSetup();
  const shield = place(second.world, second.ink, 'ward', { centerX: 300, centerY: 100 }).item;
  shield.despawn();
  shield.despawnTimer = 0.12;
  shield.despawn();
  check(shield.state === 'despawning' && shield.despawnTimer === 0.12, 'despawn on already despawning item does nothing');
  shield.state = 'dead';
  shield.despawn();
  check(shield.state === 'dead', 'despawn on dead item does nothing');
}

function testBounds() {
  const { world, ink } = makeSetup();
  const item = place(world, ink, 'wall', { centerX: 300 }).item;
  const bounds = item.getBounds();
  check(bounds.left === 292 && bounds.right === 308, `wall bounds left/right are 292/308 (got ${bounds.left}/${bounds.right})`);
  check(bounds.top === CONFIG.groundY - 100 && bounds.bottom === CONFIG.groundY, `wall bounds top/bottom are ${CONFIG.groundY - 100}/${CONFIG.groundY} (got ${bounds.top}/${bounds.bottom})`);
  check(bounds.centerX === 300 && bounds.centerY === CONFIG.groundY - 50, `wall bounds center is (300, ${CONFIG.groundY - 50}) (got ${bounds.centerX}/${bounds.centerY})`);
}

function testHitAndBarriers() {
  const { world, ink } = makeSetup();
  const wall = place(world, ink, 'wall', { centerX: 300 }).item;
  const boundsList = world.getBarrierBounds();
  check(boundsList.length === 1, `getBarrierBounds lists the active wall (got ${boundsList.length})`);
  const b = boundsList[0];
  const wb = wall.getBounds();
  check(b.left === wb.left && b.right === wb.right && b.top === wb.top && b.bottom === wb.bottom && b.centerX === wb.centerX && b.centerY === wb.centerY, 'getBarrierBounds returns the wall getBounds values');
  check(b.id === wall.id && b.owner === 'blue' && b.durability === 2, `getBarrierBounds includes id/owner/durability (got ${b.id}/${b.owner}/${b.durability})`);

  const sword = place(world, ink, 'orb', { centerX: 600, centerY: 200 }).item;
  check(world.getBarrierBounds().length === 1, 'getBarrierBounds excludes pickups');

  // hit() decrements exactly one point regardless of source.
  check(sword.hit() === true, 'WorldItem.hit returns true for an active pickup');
  check(sword.durability === 3, `pickup durability drops from 4 to 3 after one hit (got ${sword.durability})`);
  check(sword.hitFlash === CONFIG.world.hitFlashDuration, `hit sets hitFlash to hitFlashDuration (got ${sword.hitFlash})`);
  check(sword.hit() === true && sword.durability === 2, `second pickup hit drops durability to 2 (got ${sword.durability})`);

  check(wall.hit() === true, 'WorldItem.hit returns true for an active wall');
  check(wall.durability === 1, `wall durability drops from 2 to 1 after one hit (got ${wall.durability})`);
  check(wall.state === 'resting', `wall survives one hit in resting state (got ${wall.state})`);
  check(wall.hitFlash === CONFIG.world.hitFlashDuration, 'wall hitFlash is set after hit');
  check(world.getBarrierBounds()[0].durability === 1, 'getBarrierBounds reports the reduced durability');

  // hitFlash counts down and clamps at 0.
  world.update(CONFIG.world.hitFlashDuration / 2);
  near(wall.hitFlash, CONFIG.world.hitFlashDuration / 2, 1e-9, 'hitFlash decreases with update(dt)');
  world.update(CONFIG.world.hitFlashDuration);
  check(wall.hitFlash === 0, `hitFlash clamps at 0 (got ${wall.hitFlash})`);

  // hitItem by object and by id; broken only on the last hit.
  const second = place(world, ink, 'wall', { centerX: 500, owner: 'red' }).item;
  const firstHit = world.hitItem(second);
  check(firstHit.hit === true && firstHit.broken === false, `hitItem first hit returns hit=true broken=false (got ${JSON.stringify(firstHit)})`);
  check(second.durability === 1 && second.state === 'resting', 'wall stays active at 1 durability');
  const byId = world.hitItem(second.id);
  check(byId.hit === true && byId.broken === true, `hitItem by id breaks the wall on the last hit (got ${JSON.stringify(byId)})`);
  check(second.durability === 0 && second.state === 'despawning', `broken wall has durability 0 and despawning state (durability=${second.durability}, state=${second.state})`);
  check(world.getBarrierBounds().every((entry) => entry.id !== second.id), 'despawning wall is excluded from getBarrierBounds');
  const afterBreak = world.hitItem(second);
  check(afterBreak.hit === false && afterBreak.broken === false, `hitItem on a despawning wall does nothing (got ${JSON.stringify(afterBreak)})`);
  check(second.durability === 0 && second.state === 'despawning', 'hit on inactive item leaves durability and state unchanged');
  const flashBefore = wall.hitFlash;
  wall.state = 'despawning';
  check(wall.hit() === false, 'WorldItem.hit returns false for an inactive item');
  check(wall.durability === 1 && wall.hitFlash === flashBefore, 'hit on inactive item changes nothing');
  wall.state = 'resting';

  check(world.hitItem(9999).hit === false && world.hitItem(9999).broken === false, 'hitItem on missing numeric id returns false/false');
  check(world.hitItem(null).hit === false && world.hitItem(null).broken === false, 'hitItem(null) returns false/false');
  check(world.hitItem('1').hit === false, 'hitItem on non-object non-number returns false');
  const foreign = new WorldItem(999, ITEM_DEFS.wall, 'blue', 500, CONFIG.groundY, 'resting');
  const foreignResult = world.hitItem(foreign);
  check(foreignResult.hit === false && foreign.durability === ITEM_DEFS.wall.durability, 'hitItem ignores items not in this world');

  world.update(CONFIG.world.despawnFadeDuration + 0.01);
  check(!world.items.includes(second), 'broken wall is removed after despawnFadeDuration');

  const inactive = new WorldItem(1000, ITEM_DEFS.wall, 'blue', 420, CONFIG.groundY, 'despawning');
  world.items.push(inactive);
  check(world.getBarrierBounds().length === 0 || world.getBarrierBounds().every((entry) => entry.id !== inactive.id), 'non-active barrier is excluded from getBarrierBounds');
}

function testClear() {
  const { world, ink } = makeSetup();
  const first = place(world, ink, 'wall', { centerX: 300 });
  check(first.ok, 'clear setup placement succeeds');
  const oldId = first.item.id;
  const oldNextId = world.nextId;
  world.clear();
  check(world.items.length === 0, `clear empties items (got ${world.items.length})`);
  check(Object.keys(world.cooldowns).length === 0, `clear empties cooldowns (got ${Object.keys(world.cooldowns).length})`);
  check(world.nextId === oldNextId, `clear does not reset nextId (got ${world.nextId})`);
  ink.value = CONFIG.ink.max;
  const second = place(world, ink, 'wall', { centerX: 300 });
  check(second.ok, 'placement succeeds immediately after clear (cooldowns cleared)');
  check(second.item.id === oldNextId && second.item.id !== oldId, `new id continues after clear (${oldId} -> ${second.item.id})`);
}

function testInvalidInputs() {
  const cases = [
    ['null request', (world, ink) => world.tryPlace(null), ink => ink],
    ['gesture null', (world, ink) => place(world, ink, 'wall', { gesture: null }), ink => ink],
    ['gesture without bounds', (world, ink) => world.tryPlace({ label: 'wall', gesture: {}, owner: 'blue', ink, fighters: [] }), ink => ink],
    ['bounds NaN', (world, ink) => place(world, ink, 'wall', { gesture: makeGesture(NaN, 250) }), ink => ink],
    ['bounds Infinity', (world, ink) => place(world, ink, 'wall', { gesture: makeGesture(300, Infinity) }), ink => ink],
    ['ink null', (world, ink) => place(world, ink, 'wall', { ink: null }), ink => ink],
    ['ink missing methods', (world, ink) => place(world, ink, 'wall', { ink: {} }), ink => ink],
    ['ink non-function methods', (world, ink) => place(world, ink, 'wall', { ink: { canSpend: true, spend: true } }), ink => ink],
    ['owner number', (world, ink) => place(world, ink, 'wall', { owner: 42 }), ink => ink],
    ['owner null', (world, ink) => place(world, ink, 'wall', { owner: null }), ink => ink],
    ['owner empty string', (world, ink) => place(world, ink, 'wall', { owner: '' }), ink => ink],
  ];
  for (const [name, invoke, getInk] of cases) {
    const { world, ink } = makeSetup();
    const inkValue = getInk(ink).value;
    let result = null;
    let error = null;
    try {
      result = invoke(world, ink);
    } catch (caught) {
      error = caught;
    }
    check(!error, `invalid (${name}): tryPlace does not throw${error ? ` (${error.message})` : ''}`);
    if (!result) continue;
    check(result.ok === false && result.reason === 'invalid', `invalid (${name}): reason is invalid (got ${result.reason})`);
    check(result.item === null && result.def === null, `invalid (${name}): item and def are null`);
    check(ink.value === inkValue, `invalid (${name}): ink is unchanged`);
    check(world.items.length === 0 && Object.keys(world.cooldowns).length === 0 && world.nextId === 1, `invalid (${name}): world state is unchanged`);
  }
}

function testRendering() {
  const ctx = createRecordingContext();
  const { world, ink } = makeSetup();
  const callSafe = (label, fn) => {
    let error = null;
    try {
      fn();
    } catch (caught) {
      error = caught;
    }
    check(!error, `render never throws: ${label}${error ? ` (${error.message})` : ''}`);
    check(allAlphasValid(ctx), `render globalAlpha stays within [0,1]: ${label}`);
  };

  callSafe('empty world render', () => world.render(ctx));
  callSafe('chips with normal ink', () => world.renderChips(ctx, ink, 'blue'));
  ink.value = 0;
  callSafe('chips with low ink', () => world.renderChips(ctx, ink, 'blue'));
  ink.value = CONFIG.ink.max;
  world.cooldowns.blue = { wall: 1.2, sword: 0.7, shield: 2.0 };
  callSafe('chips with cooldowns', () => world.renderChips(ctx, ink, 'blue'));

  const states = [
    { type: 'wall', owner: 'blue', x: 150, y: CONFIG.groundY, state: 'resting', spawnProgress: 0.3, durability: 1, hitFlash: CONFIG.world.hitFlashDuration * 0.5, age: 0.03 },
    { type: 'wall', owner: 'red', x: 250, y: CONFIG.groundY, state: 'resting', spawnProgress: 1, age: ITEM_DEFS.wall.lifetime - 0.5 },
    { type: 'orb', owner: 'blue', x: 350, y: 200, state: 'falling', spawnProgress: 1 },
    { type: 'orb', owner: 'red', x: 450, y: CONFIG.groundY, state: 'resting', spawnProgress: 1, age: ITEM_DEFS.orb.lifetime - 0.5 },
    { type: 'ward', owner: 'blue', x: 550, y: CONFIG.groundY, state: 'despawning', spawnProgress: 1, despawnTimer: CONFIG.world.despawnFadeDuration * 0.5 },
    { type: 'ward', owner: 'red', x: 650, y: CONFIG.groundY, state: 'resting', spawnProgress: 0.6 },
  ];
  let id = 1;
  for (const spec of states) {
    const def = ITEM_DEFS[spec.type];
    const item = new WorldItem(id++, def, spec.owner, spec.x, spec.y, spec.state);
    if (spec.spawnProgress !== undefined) item.spawnProgress = spec.spawnProgress;
    if (spec.age !== undefined) item.age = spec.age;
    if (spec.despawnTimer !== undefined) item.despawnTimer = spec.despawnTimer;
    if (spec.durability !== undefined) item.durability = spec.durability;
    if (spec.hitFlash !== undefined) item.hitFlash = spec.hitFlash;
    world.items.push(item);
  }
  ctx.calls.length = 0;
  callSafe('all item types and states', () => world.render(ctx));
  const artCalls = ctx.calls.filter((call) => call.name === 'save' || call.name === 'fillRect' || call.name === 'strokeRect' || call.name === 'arc');
  check(artCalls.length > 0, 'world.render draws item art for populated world');

  ctx.calls.length = 0;
  ink.value = CONFIG.ink.max;
  world.cooldowns = {};
  callSafe('chips with all states', () => world.renderChips(ctx, ink, 'blue'));
  const texts = ctx.calls.filter((call) => call.name === 'fillText').map((call) => String(call.args[0]));
  for (const def of Object.values(ITEM_DEFS)) {
    check(texts.includes(def.displayName) && texts.includes(String(def.cost)), `renderChips draws ${def.displayName} and cost ${def.cost}`);
  }
  check(allAlphasValid(ctx), 'renderChips with all states uses valid alpha');

  const unknownItem = { type: 'mystery', owner: 'blue', x: 100, y: 300, width: 20, height: 20 };
  let unknownError = null;
  try {
    drawItemArt(ctx, unknownItem, 0.5, 0.7);
    drawItemIcon(ctx, 'mystery', 10, 10, 20);
  } catch (caught) {
    unknownError = caught;
  }
  check(!unknownError, `unknown item art/icon fallback does not throw${unknownError ? ` (${unknownError.message})` : ''}`);
  check(allAlphasValid(ctx), 'unknown item art/icon uses valid alpha');
}

function testDurabilityDrawing() {
  const { world, ink } = makeSetup();
  const wall = place(world, ink, 'wall', { centerX: 300 }).item;
  wall.durability = 1;
  const ctx = createRecordingContext();

  ctx.calls.length = 0;
  drawItemDurability(ctx, wall, 1);
  const wallPips = ctx.calls.filter((call) => call.name === 'fillRect');
  check(wallPips.length === 2, `drawItemDurability draws maxDurability=2 pips for wall (got ${wallPips.length})`);
  if (wallPips.length === 2) {
    const pips = CONFIG.world.pips;
    const totalWidth = 2 * pips.width + pips.gap;
    const startX = wall.x - totalWidth / 2;
    const y = wall.y - wall.height - pips.offsetY - pips.height;
    check(wallPips[0].fillStyle === pips.filled, 'first wall pip uses filled color');
    check(wallPips[1].fillStyle === pips.empty, 'second wall pip uses empty color');
    check(wallPips[0].args[0] === startX && wallPips[0].args[1] === y && wallPips[0].args[2] === pips.width && wallPips[0].args[3] === pips.height, `first pip geometry is correct (got ${JSON.stringify(wallPips[0].args)})`);
    check(wallPips[1].args[0] === startX + pips.width + pips.gap && wallPips[1].args[1] === y, 'second pip is offset by width+gap');
  }

  ctx.calls.length = 0;
  const sword = place(world, ink, 'orb', { centerX: 500, centerY: 200 }).item;
  sword.durability = 2;
  drawItemDurability(ctx, sword, 1);
  const swordPips = ctx.calls.filter((call) => call.name === 'fillRect');
  check(swordPips.length === 4, `drawItemDurability draws 4 pickup pips (got ${swordPips.length})`);
  check(swordPips.slice(0, 2).every((call) => call.fillStyle === CONFIG.world.pips.filled) && swordPips.slice(2).every((call) => call.fillStyle === CONFIG.world.pips.empty), 'pickup pips show 2 filled then 2 empty');

  ctx.calls.length = 0;
  const shield = place(world, ink, 'ward', { centerX: 700, centerY: 200 }).item;
  shield.durability = 1;
  drawItemDurability(ctx, shield, 1);
  const shieldPips = ctx.calls.filter((call) => call.name === 'fillRect');
  check(shieldPips.length === 3, `drawItemDurability draws 3 ward pips (got ${shieldPips.length})`);
  check(shieldPips.filter((call) => call.fillStyle === CONFIG.world.pips.filled).length === 1, 'ward pips show exactly 1 filled');

  wall.state = 'despawning';
  ctx.calls.length = 0;
  drawItemDurability(ctx, wall, 0.5);
  check(ctx.calls.filter((call) => call.name === 'fillRect').length === 0, 'drawItemDurability draws nothing for despawning item');
  wall.state = 'dead';
  ctx.calls.length = 0;
  drawItemDurability(ctx, wall, 0);
  check(ctx.calls.filter((call) => call.name === 'fillRect').length === 0, 'drawItemDurability draws nothing for dead item');

  // Art with hit flash and cracks never throws and keeps alpha valid.
  wall.state = 'resting';
  wall.durability = 1;
  wall.hitFlash = CONFIG.world.hitFlashDuration * 0.5;
  sword.durability = 2;
  sword.hitFlash = CONFIG.world.hitFlashDuration;
  shield.durability = 1;
  shield.hitFlash = CONFIG.world.hitFlashDuration * 0.25;
  let artError = null;
  try {
    drawItemArt(ctx, wall, 1, 1);
    drawItemArt(ctx, sword, 1, 0.8);
    drawItemArt(ctx, shield, 1, 0.6);
  } catch (caught) {
    artError = caught;
  }
  check(!artError, `drawItemArt flash/cracks do not throw${artError ? ` (${artError.message})` : ''}`);
  check(allAlphasValid(ctx), 'drawItemArt flash/cracks keeps globalAlpha within [0,1]');
}

function runDeterministicSequence() {
  const world = new ItemWorld();
  const ink = new Ink();
  const events = [];
  const add = (label, centerX, centerY) => {
    const result = place(world, ink, label, { centerX, centerY });
    events.push(`${label}:${result.ok}:${result.reason}`);
    return result;
  };
  add('wall', 300, 250);
  ink.update(0.5);
  world.update(0.5);
  add('orb', 420, 100);
  for (let i = 0; i < 90; i++) {
    ink.update(1 / 60);
    world.update(1 / 60);
  }
  add('ward', 520, 120);
  for (let i = 0; i < 180; i++) {
    ink.update(1 / 60);
    world.update(1 / 60);
  }
  add('wall', 650, 250);
  for (let i = 0; i < 60; i++) {
    ink.update(1 / 60);
    world.update(1 / 60);
  }
  return JSON.stringify({
    events,
    nextId: world.nextId,
    ink: { value: ink.value, lowFlashTimer: ink.lowFlashTimer },
    cooldowns: world.cooldowns,
    items: world.items.map((item) => ({
      id: item.id,
      type: item.type,
      owner: item.owner,
      kind: item.kind,
      x: item.x,
      y: item.y,
      vy: item.vy,
      width: item.width,
      height: item.height,
      durability: item.durability,
      maxDurability: item.maxDurability,
      hitFlash: item.hitFlash,
      age: item.age,
      lifetime: item.lifetime,
      state: item.state,
      spawnProgress: item.spawnProgress,
      despawnTimer: item.despawnTimer,
    })),
  });
}

function testDeterminism() {
  const first = runDeterministicSequence();
  const second = runDeterministicSequence();
  check(first === second, 'identical action sequence produces identical world and ink state');
  check(JSON.parse(first).items.length > 0, 'determinism sequence places at least one item');
}

function main() {
  testInk();
  testItemDefs();
  testPlaceWallSuccess();
  testCooldown();
  testNoInk();
  testCheckOrder();
  testBlocked();
  testUnknownItem();
  testSpawnXClamp();
  testSwordFalling();
  testLifetime();
  testMaxActive();
  testMaxItemsTotal();
  testOwnersIndependent();
  testManualDespawn();
  testBounds();
  testHitAndBarriers();
  testClear();
  testInvalidInputs();
  testRendering();
  testDurabilityDrawing();
  testDeterminism();
}

try {
  main();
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
