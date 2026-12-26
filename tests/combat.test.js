'use strict';

// Deterministic tests for ranged combat, projectiles, barriers, and related art.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { loadScripts } = require('../tools/load-scripts.js');

const ROOT = path.resolve(__dirname, '..');
const FILES = [
  'config.js', 'items.js', 'stickman.js', 'fighter.js', 'ink.js',
  'itemart.js', 'world.js', 'projectile.js',
];

const context = loadScripts(FILES);
const get = (name) => vm.runInContext(name, context);
const CONFIG = get('CONFIG');
const ITEM_DEFS = get('ITEM_DEFS');
const Fighter = get('Fighter');
const WorldItem = get('WorldItem');
const ItemWorld = get('ItemWorld');
const ProjectileSystem = get('ProjectileSystem');
const drawChargeOrb = get('drawChargeOrb');
const drawProjectileArt = get('drawProjectileArt');
const drawItemArt = get('drawItemArt');
const drawItemDurability = get('drawItemDurability');
const computeStickPose = get('computeStickPose');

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
  return check(
    Number.isFinite(a) && Math.abs(a - b) <= tolerance,
    `${message} (got ${a}, expected ${b} +/- ${tolerance})`,
  );
}

function loadVariant(transformConfig) {
  const sandbox = { console, Math };
  sandbox.window = sandbox;
  const ctx = vm.createContext(sandbox);
  for (const file of FILES) {
    let code = fs.readFileSync(path.join(ROOT, file), 'utf8');
    if (file === 'config.js') code = transformConfig(code);
    vm.runInContext(code, ctx, { filename: file });
  }
  return ctx;
}

function makeFighter(side, x, options = {}) {
  return new Fighter({
    x,
    y: CONFIG.groundY,
    color: CONFIG.colors[side],
    facing: options.facing !== undefined ? options.facing : (side === 'blue' ? 1 : -1),
    side,
  });
}

function wallBounds(centerX, options = {}) {
  const width = options.width !== undefined ? options.width : ITEM_DEFS.wall.width;
  const height = options.height !== undefined ? options.height : ITEM_DEFS.wall.height;
  const bottom = CONFIG.groundY;
  const left = centerX - width / 2;
  const right = centerX + width / 2;
  const top = bottom - height;
  return {
    left,
    right,
    top,
    bottom,
    centerX,
    centerY: bottom - height / 2,
    id: options.id !== undefined ? options.id : 1,
    owner: options.owner !== undefined ? options.owner : 'red',
    durability: options.durability !== undefined ? options.durability : ITEM_DEFS.wall.durability,
  };
}

function makeWorldWithWall(centerX = 500, id = 1, owner = 'red') {
  const world = new ItemWorld();
  const wall = new WorldItem(id, ITEM_DEFS.wall, owner, centerX, CONFIG.groundY, 'resting');
  wall.spawnProgress = 1;
  world.items.push(wall);
  return { world, wall };
}

function spawnShot(system, side, x, y, dir, options = {}) {
  return system.spawn({
    side,
    x,
    prevX: options.prevX !== undefined ? options.prevX : x,
    y,
    dir,
    damage: options.damage !== undefined ? options.damage : CONFIG.combat.rangedDamage,
  });
}

function runUntilImpact(system, projectile, world, fighters, dt = 1 / 60, maxSteps = 1000) {
  let steps = 0;
  while (projectile.state === 'flying' && steps < maxSteps) {
    system.update(dt, { fighters, world });
    steps++;
  }
  return steps;
}

function makeDrawingCtx(options = {}) {
  const withGradient = options.withGradient === true;
  const alphaValues = [];
  const stack = [];
  let alpha = 1;
  let depth = 0;
  let calls = 0;
  const ctx = {
    fillStyle: '#000000',
    strokeStyle: '#000000',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    font: '10px sans-serif',
    textAlign: 'start',
    textBaseline: 'alphabetic',
    alphaValues,
    get globalAlpha() {
      return alpha;
    },
    set globalAlpha(value) {
      alpha = value;
      alphaValues.push(value);
    },
    get openDepth() {
      return depth;
    },
    get callCount() {
      return calls;
    },
  };
  ctx.save = () => {
    stack.push(alpha);
    depth++;
    calls++;
  };
  ctx.restore = () => {
    if (stack.length > 0) alpha = stack.pop();
    depth--;
    calls++;
  };
  for (const name of [
    'beginPath', 'closePath', 'moveTo', 'lineTo', 'arc', 'stroke', 'fill',
    'fillRect', 'strokeRect', 'clearRect', 'translate', 'rotate', 'scale',
    'fillText', 'setLineDash',
  ]) {
    ctx[name] = () => {
      calls++;
    };
  }
  if (withGradient) {
    ctx.createLinearGradient = () => ({
      addColorStop() {
        calls++;
      },
    });
  }
  return ctx;
}

function testChargeStart() {
  const blue = makeFighter('blue', 300);
  const red = makeFighter('red', 700);
  blue.rangedCooldown = 0;
  blue.update(1 / 60, red);
  check(blue.state === 'charge', `fighter enters charge at distance 400 (got ${blue.state})`);
  check(blue.stateTimer === CONFIG.combat.chargeDuration, `charge timer starts at chargeDuration (got ${blue.stateTimer})`);
  check(blue.rangedCooldown === CONFIG.combat.rangedCooldown, `charge sets rangedCooldown to ${CONFIG.combat.rangedCooldown} (got ${blue.rangedCooldown})`);
  check(blue.x === 300 && blue.vx === 0, `charged fighter does not move (x=${blue.x}, vx=${blue.vx})`);
  check(blue.walkPhase === 0, `charged fighter does not advance walkPhase (got ${blue.walkPhase})`);
  check(blue.shotRequest === null, 'charge start does not create a shot request yet');
}

function testChargeConditions() {
  // Distance too close.
  {
    const blue = makeFighter('blue', 300);
    const red = makeFighter('red', 450);
    blue.rangedCooldown = 0;
    blue.update(1 / 60, red);
    check(blue.state !== 'charge' && blue.x > 300, `no charge at distance 150 (state=${blue.state}, x=${blue.x})`);
  }
  // Distance too far.
  {
    const blue = makeFighter('blue', 100);
    const red = makeFighter('red', 800);
    blue.rangedCooldown = 0;
    blue.update(1 / 60, red);
    check(blue.state !== 'charge' && blue.x > 100, `no charge at distance 700 (state=${blue.state}, x=${blue.x})`);
  }
  // Opponent dead.
  {
    const blue = makeFighter('blue', 300);
    const red = makeFighter('red', 700);
    red.hp = 0;
    red.state = 'dead';
    blue.rangedCooldown = 0;
    blue.update(1 / 60, red);
    check(blue.state === 'idle' && blue.x === 300 && blue.shotRequest === null, `no charge against a dead opponent (state=${blue.state})`);
  }
  // Barrier between.
  {
    const blue = makeFighter('blue', 300);
    const red = makeFighter('red', 700);
    const env = { barriers: [wallBounds(500)] };
    blue.rangedCooldown = 0;
    blue.update(1 / 60, red, env);
    check(blue.state !== 'charge' && blue.x > 300, `no charge with a barrier between fighters (state=${blue.state}, x=${blue.x})`);
  }
  // Cooldown not finished.
  {
    const blue = makeFighter('blue', 300);
    const red = makeFighter('red', 700);
    blue.rangedCooldown = 0.5;
    blue.update(0.1, red);
    check(blue.state !== 'charge' && blue.rangedCooldown > 0, `no charge while rangedCooldown is active (state=${blue.state}, cd=${blue.rangedCooldown})`);
    near(blue.rangedCooldown, 0.4, 1e-9, 'rangedCooldown decreases by dt');
  }
  // rangedEnabled = false in a modified config copy.
  {
    let replaced = false;
    const legacy = loadVariant((code) => {
      const out = code.replace('rangedEnabled: true', 'rangedEnabled: false');
      replaced = out !== code;
      return out;
    });
    check(replaced, 'legacy config replacement actually found rangedEnabled: true');
    const LegacyConfig = vm.runInContext('CONFIG', legacy);
    const LegacyFighter = vm.runInContext('Fighter', legacy);
    check(LegacyConfig.combat.rangedEnabled === false, 'legacy config copy has rangedEnabled=false');
    const blue = new LegacyFighter({ x: 300, y: LegacyConfig.groundY, color: LegacyConfig.colors.blue, facing: 1, side: 'blue' });
    const red = new LegacyFighter({ x: 700, y: LegacyConfig.groundY, color: LegacyConfig.colors.red, facing: -1, side: 'red' });
    blue.rangedCooldown = 0;
    blue.update(1 / 60, red);
    check(blue.state !== 'charge' && blue.x > 300 && blue.shotRequest === null, `rangedEnabled=false never charges (state=${blue.state}, x=${blue.x})`);
    for (let i = 0; i < 180; i++) blue.update(1 / 60, red);
    check(blue.state !== 'charge' && blue.shotRequest === null, 'rangedEnabled=false keeps legacy behavior over 3 seconds');
  }
}

function testChargeDurationAndShot() {
  const blue = makeFighter('blue', 300);
  const red = makeFighter('red', 700);
  blue.rangedCooldown = 0;
  blue.update(1 / 60, red);
  check(blue.state === 'charge', 'charge state starts for duration test');
  check(blue.chargeProgress === 0, `chargeProgress starts at 0 (got ${blue.chargeProgress})`);

  const dt = 1 / 60;
  let elapsed = 0;
  let sawHalf = false;
  let monotonic = true;
  let previous = blue.chargeProgress;
  while (blue.state === 'charge' && elapsed < 3) {
    blue.update(dt, red);
    elapsed += dt;
    if (blue.state === 'charge') {
      const progress = blue.chargeProgress;
      if (progress < previous - 1e-9) monotonic = false;
      if (Math.abs(progress - 0.5) < 0.02) sawHalf = true;
      previous = progress;
    }
  }
  near(elapsed, CONFIG.combat.chargeDuration, 1 / 60 + 1e-9, 'charge ends after chargeDuration');
  check(monotonic && sawHalf, `chargeProgress rises monotonically through 0.5 (monotonic=${monotonic}, sawHalf=${sawHalf})`);
  check(blue.state === 'idle', `fighter returns to idle after charge (got ${blue.state})`);
  check(blue.chargeProgress === 0, 'chargeProgress is 0 outside charge');

  const shot = blue.shotRequest;
  check(shot !== null && typeof shot === 'object', 'shotRequest exists when charge finishes');
  if (shot) {
    check(shot.side === 'blue', `shot side is blue (got ${shot.side})`);
    check(shot.x === blue.x + blue.facing * CONFIG.combat.fireOffsetX, `shot x is fighter.x + facing*fireOffsetX (got ${shot.x})`);
    check(shot.prevX === blue.x, `shot prevX is fighter.x (got ${shot.prevX})`);
    check(shot.y === blue.y - CONFIG.combat.projectileHeight, `shot y is fighter.y - projectileHeight (got ${shot.y})`);
    check(shot.dir === blue.facing && shot.dir === 1, `shot dir is facing (got ${shot.dir}, facing ${blue.facing})`);
    check(shot.damage === CONFIG.combat.rangedDamage && shot.damage === 10, `shot damage is ${CONFIG.combat.rangedDamage} (got ${shot.damage})`);
  }
  check(blue.rangedCooldown > 0 && blue.rangedCooldown < CONFIG.combat.rangedCooldown, `rangedCooldown ticked down during charge (got ${blue.rangedCooldown})`);

  const consumed = blue.consumeShot();
  check(consumed === shot, 'consumeShot returns shotRequest once');
  check(blue.shotRequest === null, 'shotRequest is null after consumeShot');
  check(blue.consumeShot() === null, 'second consumeShot returns null');

  // Opposite facing produces mirrored request coordinates.
  const left = makeFighter('blue', 700, { facing: -1 });
  const rightOpponent = makeFighter('red', 300);
  left.rangedCooldown = 0;
  left.update(1 / 60, rightOpponent);
  check(left.state === 'charge' && left.facing === -1, 'left-facing fighter charges toward opponent');
  for (let i = 0; i < 70 && left.state === 'charge'; i++) left.update(1 / 60, rightOpponent);
  check(left.shotRequest && left.shotRequest.dir === -1 && left.shotRequest.x === left.x - CONFIG.combat.fireOffsetX, 'left-facing shot has dir=-1 and x = fighter.x - fireOffsetX');
}

function testChargeInterruption() {
  const blue = makeFighter('blue', 300);
  const red = makeFighter('red', 700);
  blue.rangedCooldown = 0;
  blue.update(1 / 60, red);
  check(blue.state === 'charge', 'interruption setup enters charge');
  const cooldownSnapshot = blue.rangedCooldown;
  blue.takeDamage(10);
  check(blue.state === 'hurt' && blue.hp === 90, `damage during charge switches to hurt (state=${blue.state}, hp=${blue.hp})`);
  check(blue.shotRequest === null, 'interrupted charge creates no shotRequest');
  check(blue.rangedCooldown === cooldownSnapshot, `interruption does not reset rangedCooldown (got ${blue.rangedCooldown})`);

  let sawShot = false;
  let cooldownReset = false;
  let previousCooldown = blue.rangedCooldown;
  for (let i = 0; i < 120; i++) {
    blue.update(1 / 60, red);
    if (blue.shotRequest) sawShot = true;
    if (blue.rangedCooldown > previousCooldown + 1e-9) cooldownReset = true;
    previousCooldown = blue.rangedCooldown;
  }
  check(!sawShot, 'interrupted charge never creates a shotRequest later');
  check(!cooldownReset, 'interrupted charge never resets rangedCooldown');
  check(blue.rangedCooldown < cooldownSnapshot, 'rangedCooldown continues decreasing after interruption');

  // Lethal damage during charge.
  const a = makeFighter('blue', 300);
  const b = makeFighter('red', 700);
  a.rangedCooldown = 0;
  a.update(1 / 60, b);
  check(a.state === 'charge', 'lethal interruption setup enters charge');
  a.takeDamage(CONFIG.fighter.maxHp);
  check(a.state === 'dead' && a.hp === 0, `lethal damage during charge kills the fighter (state=${a.state}, hp=${a.hp})`);
  for (let i = 0; i < 90; i++) a.update(1 / 60, b);
  check(a.state === 'dead' && a.shotRequest === null, 'dead fighter never fires after interrupted charge');
}

function testStatesAndProgress() {
  const validStates = ['idle', 'walk', 'attack', 'hurt', 'dead', 'charge'];
  check(validStates.includes('charge') && validStates.length === 6, 'valid states include charge');
  const fighter = makeFighter('blue', 300);
  check(fighter.chargeProgress === 0, 'chargeProgress is 0 in idle');
  for (const state of ['idle', 'walk', 'attack', 'hurt', 'dead']) {
    fighter.state = state;
    check(fighter.chargeProgress === 0, `chargeProgress is 0 in ${state}`);
  }
  fighter.state = 'charge';
  fighter.stateTimer = CONFIG.combat.chargeDuration * 0.5;
  near(fighter.chargeProgress, 0.5, 1e-9, 'chargeProgress is 0.5 at half charge');
  fighter.stateTimer = 0;
  near(fighter.chargeProgress, 1, 1e-9, 'chargeProgress is 1 at zero timer');
  fighter.stateTimer = CONFIG.combat.chargeDuration * 2;
  near(fighter.chargeProgress, 0, 1e-9, 'chargeProgress clamps at 0');
  fighter.stateTimer = -1;
  near(fighter.chargeProgress, 1, 1e-9, 'chargeProgress clamps at 1');

  // Charge pose keeps feet planted and shakes the body.
  fighter.stateTimer = CONFIG.combat.chargeDuration * 0.5;
  fighter.animTime = 0;
  const pose = computeStickPose(fighter);
  const lowest = Math.min(pose.frontFoot.y, pose.backFoot.y);
  check(lowest >= 0 && lowest <= 0.01, `charge pose lowest foot stays between 0 and 0.01 (got ${lowest})`);
  check(Number.isFinite(pose.head.y) && Number.isFinite(pose.frontHand.y), 'charge pose has finite joints');
  fighter.stateTimer = 0;
  fighter.animTime = 0;
  const base = computeStickPose(fighter);
  fighter.animTime = Math.PI / (2 * CONFIG.stick.pose.charge.wobbleSpeed);
  const shaken = computeStickPose(fighter);
  check(shaken.hip.y > base.hip.y + 0.4, `full charge wobble raises the body (base=${base.hip.y}, shaken=${shaken.hip.y})`);
  const lowestShaken = Math.min(shaken.frontFoot.y, shaken.backFoot.y);
  check(lowestShaken >= 0 && lowestShaken <= 0.01, `wobbling charge pose keeps feet planted (got ${lowestShaken})`);
}

function testProjectileBasics() {
  const system = new ProjectileSystem();
  const world = new ItemWorld();
  const projectile = spawnShot(system, 'blue', 300, 325, 1, { prevX: 270 });
  check(projectile !== null, 'spawn creates a projectile for a valid request');
  if (projectile) {
    check(projectile.id === 1, `first projectile id is 1 (got ${projectile.id})`);
    check(projectile.side === 'blue', 'projectile side matches request');
    check(projectile.x === 300 && projectile.prevX === 270, 'projectile keeps request x and prevX');
    check(projectile.y === 325 && projectile.dir === 1 && projectile.damage === 10, 'projectile keeps y, dir, damage');
    check(projectile.speed === CONFIG.combat.projectileSpeed, `projectile speed is ${CONFIG.combat.projectileSpeed} (got ${projectile.speed})`);
    check(projectile.radius === CONFIG.combat.projectileRadius, `projectile radius is ${CONFIG.combat.projectileRadius} (got ${projectile.radius})`);
    check(projectile.state === 'flying' && projectile.age === 0 && projectile.impactAge === 0 && projectile.impactTarget === null, 'new projectile starts flying with clean impact state');
  }
  check(system.active().length === 1, 'active lists flying projectiles');
  system.update(0.5, { fighters: [], world });
  near(projectile.x - 300, 240, 1, 'projectile travels 240 px in 0.5 s');
  check(projectile.state === 'flying', 'projectile still flying after 0.5 s without targets');

  // Exits canvas.
  const exitSystem = new ProjectileSystem();
  const exitShot = spawnShot(exitSystem, 'blue', 880, 325, 1);
  let steps = 0;
  while (exitSystem.projectiles.length > 0 && steps < 60) {
    exitSystem.update(1 / 60, { fighters: [], world: new ItemWorld() });
    steps++;
  }
  check(exitSystem.projectiles.length === 0, 'projectile leaving canvas is removed');
  check(exitShot.state === 'dead' || !exitSystem.projectiles.includes(exitShot), 'off-canvas projectile ends dead');

  // Max life.
  const lifeSystem = new ProjectileSystem();
  const lifeShot = spawnShot(lifeSystem, 'blue', 450, 325, 1);
  lifeShot.speed = 0;
  lifeSystem.update(CONFIG.combat.projectileMaxLife - 0.1, { fighters: [], world: new ItemWorld() });
  check(lifeSystem.projectiles.includes(lifeShot), 'projectile survives just before projectileMaxLife');
  lifeSystem.update(0.2, { fighters: [], world: new ItemWorld() });
  check(lifeSystem.projectiles.length === 0, 'projectile expires after projectileMaxLife');

  // clear keeps nextId.
  const clearSystem = new ProjectileSystem();
  const first = spawnShot(clearSystem, 'blue', 300, 325, 1);
  const nextBefore = clearSystem.nextId;
  clearSystem.clear();
  check(clearSystem.projectiles.length === 0 && clearSystem.active().length === 0, 'clear empties projectiles');
  check(clearSystem.nextId === nextBefore, 'clear does not reset nextId');
  const after = spawnShot(clearSystem, 'red', 300, 325, -1);
  check(first.id === 1 && after.id === 2, `nextId continues after clear (${first.id}, ${after.id})`);
}

function testProjectileHitsFighter() {
  const system = new ProjectileSystem();
  const world = new ItemWorld();
  const red = makeFighter('red', 400);
  const projectile = spawnShot(system, 'blue', 300, 325, 1, { prevX: 300 });
  const steps = runUntilImpact(system, projectile, world, [red], 1 / 60);
  check(steps < 1000, 'projectile reaches the fighter within the step budget');
  check(projectile.state === 'impact', `projectile enters impact on fighter hit (state=${projectile.state})`);
  check(projectile.impactTarget === 'fighter', `impactTarget is fighter (got ${projectile.impactTarget})`);
  check(red.hp === 90, `fighter loses exactly 10 hp (got ${red.hp})`);
  check(red.state === 'hurt', `hit fighter enters hurt (got ${red.state})`);
  near(projectile.x, 400 - CONFIG.world.fighterHalfWidth - CONFIG.combat.projectileRadius, 1e-6, 'impact x is the near fighter edge minus radius');
  check(projectile.impactX === projectile.x, 'impactX records impact position');
  check(projectile.x <= red.x - CONFIG.world.fighterHalfWidth, 'projectile stops in front of the fighter');
  check(system.projectiles.includes(projectile), 'impact projectile remains during impact effect');

  let impactTime = 0;
  let impactSteps = 0;
  while (system.projectiles.includes(projectile) && impactSteps < 120) {
    system.update(1 / 60, { fighters: [red], world });
    impactTime += 1 / 60;
    impactSteps++;
  }
  check(!system.projectiles.includes(projectile), 'projectile removed after impactDuration');
  near(impactTime, CONFIG.combat.impactDuration, 1 / 60 + 1e-9, 'impact effect lasts impactDuration');

  // Same side is ignored.
  const ally = makeFighter('blue', 300);
  const allySystem = new ProjectileSystem();
  const allyShot = spawnShot(allySystem, 'blue', 200, 325, 1);
  for (let i = 0; i < 30; i++) allySystem.update(1 / 60, { fighters: [ally], world: new ItemWorld() });
  check(ally.hp === 100 && ally.state === 'idle', `projectile ignores a fighter on its own side (hp=${ally.hp}, state=${ally.state})`);
  check(allyShot.state === 'flying', `same-side projectile keeps flying (state=${allyShot.state})`);

  // Dead fighter is ignored.
  const dead = makeFighter('red', 400);
  dead.hp = 0;
  dead.state = 'dead';
  const deadSystem = new ProjectileSystem();
  const deadShot = spawnShot(deadSystem, 'blue', 300, 325, 1);
  for (let i = 0; i < 30; i++) deadSystem.update(1 / 60, { fighters: [dead], world: new ItemWorld() });
  check(dead.hp === 0, 'dead fighter takes no projectile damage');
  check(deadShot.state === 'flying' && deadShot.impactTarget !== 'fighter', `projectile passes through a dead fighter (state=${deadShot.state})`);
}

function testProjectileHeight() {
  const world = new ItemWorld();
  const red = makeFighter('red', 400);
  const highY = red.y - CONFIG.stick.height - CONFIG.combat.projectileRadius - 1;
  const highSystem = new ProjectileSystem();
  const highShot = spawnShot(highSystem, 'blue', 300, highY, 1);
  for (let i = 0; i < 30; i++) highSystem.update(1 / 60, { fighters: [red], world });
  check(red.hp === 100 && red.state === 'idle', `projectile above the head misses the fighter (hp=${red.hp}, state=${red.state})`);
  check(highShot.state === 'flying', `high projectile keeps flying (state=${highShot.state})`);

  const edgeY = red.y - CONFIG.stick.height - CONFIG.combat.projectileRadius;
  const edgeSystem = new ProjectileSystem();
  const edgeShot = spawnShot(edgeSystem, 'blue', 300, edgeY, 1);
  runUntilImpact(edgeSystem, edgeShot, world, [red], 1 / 60);
  check(edgeShot.state === 'impact' && edgeShot.impactTarget === 'fighter', 'projectile at the top edge height hits the fighter');
  check(red.hp === 90, `edge-height hit deals 10 damage (got ${red.hp})`);
}

function testBarrierAbsorbs() {
  const { world, wall } = makeWorldWithWall(500);
  const system = new ProjectileSystem();
  check(wall.durability === ITEM_DEFS.wall.durability && ITEM_DEFS.wall.durability === 2, 'wall starts with durability 2');
  check(ITEM_DEFS.wall.durability === 2 && !('hp' in ITEM_DEFS.wall), 'wall def uses durability instead of hp');
  const wallLeft = wall.getBounds().left;

  // Two hostile projectiles break the wall, one point each.
  const first = spawnShot(system, 'blue', 400, 325, 1);
  runUntilImpact(system, first, world, [], 1 / 60);
  check(first.state === 'impact' && first.impactTarget === 'barrier', `first shot impacts the wall (state=${first.state}, target=${first.impactTarget})`);
  check(first.impactX === first.x, 'first shot impactX matches x');
  check(first.x + first.radius <= wallLeft + 1e-9, 'first shot does not pass the wall');
  check(wall.durability === 1, `wall durability is 1 after first shot (got ${wall.durability})`);
  check(wall.state === 'resting', `wall still resting after first shot (state=${wall.state})`);
  check(world.getBarrierBounds().length === 1 && world.getBarrierBounds()[0].durability === 1, 'wall stays a barrier with durability 1');
  system.update(0.2, { fighters: [], world });

  const second = spawnShot(system, 'blue', 400, 325, 1);
  runUntilImpact(system, second, world, [], 1 / 60);
  check(second.state === 'impact' && second.impactTarget === 'barrier', `second shot impacts the wall (state=${second.state}, target=${second.impactTarget})`);
  check(wall.durability === 0, `wall durability is 0 after second shot (got ${wall.durability})`);
  check(wall.state === 'despawning', `wall enters despawning after second shot (state=${wall.state})`);
  check(world.getBarrierBounds().length === 0, 'broken wall disappears from getBarrierBounds immediately');

  // Third shot passes the despawning wall and hits the fighter behind it.
  const red = makeFighter('red', 620);
  system.update(0.2, { fighters: [red], world });
  const third = spawnShot(system, 'blue', 400, 325, 1);
  runUntilImpact(system, third, world, [red], 1 / 60);
  check(third.state === 'impact' && third.impactTarget === 'fighter', `third shot passes the despawning wall and hits the fighter (target=${third.impactTarget})`);
  check(red.hp === 90, `red loses 10 hp from the third shot (got ${red.hp})`);
  check(wall.durability === 0 && wall.state === 'despawning', 'third shot does not change the broken wall');

  world.update(CONFIG.world.despawnFadeDuration + 0.01);
  check(!world.items.includes(wall), 'destroyed wall is removed after despawnFadeDuration');
  check(world.getBarrierBounds().length === 0, 'no barrier bounds after wall removal');
}

function testSweptCollision() {
  for (const dt of [1 / 60, 0.05, 0.1, 0.2]) {
    const { world, wall } = makeWorldWithWall(500);
    const system = new ProjectileSystem();
    const projectile = spawnShot(system, 'blue', 400, 325, 1);
    const wallLeft = wall.getBounds().left;
    let crossed = false;
    let steps = 0;
    while (projectile.state === 'flying' && steps < 200) {
      system.update(dt, { fighters: [], world });
      steps++;
      if (projectile.state === 'flying' && projectile.x + projectile.radius > wallLeft + 1e-9) {
        crossed = true;
      }
    }
    check(projectile.state === 'impact' && projectile.impactTarget === 'barrier', `dt=${dt}: swept collision hits the wall`);
    check(!crossed, `dt=${dt}: projectile never crosses the wall while flying`);
    check(projectile.x + projectile.radius <= wallLeft + 1e-6, `dt=${dt}: impact stays before the wall face`);
    check(wall.durability === 1, `dt=${dt}: wall loses exactly one durability (got ${wall.durability})`);
  }
}

function testAdjacentBarrier() {
  const { world, wall } = makeWorldWithWall(118);
  const system = new ProjectileSystem();
  // Muzzle is at 130; request.prevX is the fighter center at 100; wall spans [110, 126].
  const projectile = spawnShot(system, 'blue', 130, 325, 1, { prevX: 100 });
  system.update(1 / 60, { fighters: [], world });
  check(projectile.state === 'impact', `adjacent wall is hit on the first update (state=${projectile.state})`);
  check(projectile.impactTarget === 'barrier', `adjacent wall impactTarget is barrier (got ${projectile.impactTarget})`);
  check(wall.durability === 1, `adjacent wall durability is 1 after first update (got ${wall.durability})`);
  check(projectile.x + projectile.radius <= wall.getBounds().left + 1e-9, 'adjacent wall stops the projectile before its face');
}

function testNearestTargetFirst() {
  // Barrier closer than the fighter.
  {
    const { world, wall } = makeWorldWithWall(300);
    const red = makeFighter('red', 500);
    const system = new ProjectileSystem();
    const projectile = spawnShot(system, 'blue', 100, 325, 1);
    runUntilImpact(system, projectile, world, [red], 1 / 60);
    check(projectile.impactTarget === 'barrier' && wall.durability === 1, `closer wall absorbs the shot (target=${projectile.impactTarget}, durability=${wall.durability})`);
    check(red.hp === 100 && red.state === 'idle', `fighter behind wall takes no damage (hp=${red.hp})`);
  }
  // Fighter closer than the barrier.
  {
    const { world, wall } = makeWorldWithWall(500);
    const red = makeFighter('red', 350);
    const system = new ProjectileSystem();
    const projectile = spawnShot(system, 'blue', 100, 325, 1);
    runUntilImpact(system, projectile, world, [red], 1 / 60);
    check(projectile.impactTarget === 'fighter' && red.hp === 90, `closer fighter is hit first (target=${projectile.impactTarget}, hp=${red.hp})`);
    check(wall.durability === 2 && wall.state === 'resting', `wall behind the fighter stays intact (durability=${wall.durability})`);
  }
}

function testBarrierMovement() {
  const barrier = wallBounds(458); // left=450, right=466
  const env = { barriers: [barrier] };

  // Rightward.
  {
    const blue = makeFighter('blue', 300);
    const red = makeFighter('red', 700);
    blue.rangedCooldown = 999; // Isolate walking from ranged charging.
    for (let i = 0; i < 300; i++) blue.update(1 / 60, red, env);
    near(blue.x, barrier.left - CONFIG.world.fighterHalfWidth, 0.01, 'rightward fighter stops at barrier.left - halfWidth');
    check(blue.x === 436, `rightward stop is exactly 436 (got ${blue.x})`);
    check(blue.state === 'idle' && blue.vx === 0, `stopped fighter is idle with vx=0 (state=${blue.state}, vx=${blue.vx})`);
    const phase = blue.walkPhase;
    for (let i = 0; i < 60; i++) blue.update(1 / 60, red, env);
    check(blue.walkPhase === phase, `walkPhase does not advance while stopped (got ${blue.walkPhase}, was ${phase})`);
    near(blue.x, 436, 0.01, 'stopped fighter stays at the barrier');

    for (let i = 0; i < 60; i++) blue.update(1 / 60, red, { barriers: [] });
    check(blue.x > 436 + 0.5, `fighter resumes walking after barrier removal (x=${blue.x})`);
    check(blue.state === 'walk' && blue.walkPhase > phase, `resumed fighter walks and advances walkPhase (state=${blue.state})`);
  }

  // Leftward.
  {
    const red = makeFighter('red', 700, { facing: -1 });
    const blue = makeFighter('blue', 300);
    red.rangedCooldown = 999;
    for (let i = 0; i < 300; i++) red.update(1 / 60, blue, env);
    near(red.x, barrier.right + CONFIG.world.fighterHalfWidth, 0.01, 'leftward fighter stops at barrier.right + halfWidth');
    check(red.x === 480, `leftward stop is exactly 480 (got ${red.x})`);
    check(red.state === 'idle' && red.vx === 0, `leftward stopped fighter is idle (state=${red.state}, vx=${red.vx})`);
    const phase = red.walkPhase;
    for (let i = 0; i < 60; i++) red.update(1 / 60, blue, env);
    check(red.walkPhase === phase, 'leftward walkPhase does not advance while stopped');
    for (let i = 0; i < 30; i++) red.update(1 / 60, blue, { barriers: [] });
    check(red.x < 480 - 0.5, `leftward fighter resumes walking after barrier removal (x=${red.x})`);
    check(red.state === 'walk' && red.walkPhase > phase, `leftward resumed fighter walks (state=${red.state}, x=${red.x})`);
  }
}

function testBarrierBehind() {
  const blue = makeFighter('blue', 300);
  const red = makeFighter('red', 700);
  blue.rangedCooldown = 999;
  blue.update(1 / 60, red, { barriers: [wallBounds(200)] });
  check(blue.x > 300 && blue.state === 'walk', `barrier behind the fighter does not affect walking (x=${blue.x}, state=${blue.state})`);
  near(blue.x, 300 + CONFIG.fighter.speed / 60, 1e-9, 'walking step with barrier behind is unchanged');
}

function testCloseAttackAndBarrierBetween() {
  const barrier = wallBounds(322); // center=322
  const env = { barriers: [barrier] };
  const blue = makeFighter('blue', 300);
  const red = makeFighter('red', 344);
  blue.tryAttack(red, env);
  check(blue.state === 'idle' && blue.attackCooldown === 0 && blue.stateTimer === 0, 'tryAttack behind barrier does nothing to the attacker');
  check(red.hp === 100 && red.state === 'idle', `tryAttack behind barrier leaves opponent hp/state unchanged (hp=${red.hp}, state=${red.state})`);
  red.tryAttack(blue, env);
  check(red.state === 'idle' && red.attackCooldown === 0 && blue.hp === 100, 'reverse tryAttack behind barrier also does nothing');

  const openBlue = makeFighter('blue', 300);
  const openRed = makeFighter('red', 344);
  openBlue.tryAttack(openRed);
  check(openBlue.state === 'attack' && openBlue.attackCooldown === CONFIG.fighter.attackCooldown, 'tryAttack without barrier starts an attack');
  check(openRed.hp === 100 - CONFIG.fighter.attackDamage && openRed.state === 'hurt', `tryAttack without barrier damages opponent (hp=${openRed.hp}, state=${openRed.state})`);

  check(Fighter.barrierBetween(300, 344, env) === true, 'barrierBetween true when barrier center is between xA and xB');
  check(Fighter.barrierBetween(344, 300, env) === true, 'barrierBetween is order-independent');
  check(Fighter.barrierBetween(100, 300, env) === false, 'barrierBetween false when barrier center is outside the interval');
  check(Fighter.barrierBetween(100, 344, { barriers: [] }) === false, 'barrierBetween false with empty barriers');
  check(Fighter.barrierBetween(300, 344, null) === false, 'barrierBetween false with env=null');
  check(Fighter.barrierBetween(322, 344, env) === true, 'barrierBetween includes exact lower edge xA');
  check(Fighter.barrierBetween(300, 322, env) === true, 'barrierBetween includes exact upper edge xB');
  check(Fighter.barrierBetween(300, 400, { barriers: [wallBounds(400)] }) === true, 'barrierBetween includes barrier center exactly at xB');

  const chargeBlue = makeFighter('blue', 300);
  const chargeRed = makeFighter('red', 344);
  chargeBlue.state = 'charge';
  chargeBlue.stateTimer = 0.5;
  chargeBlue.attackCooldown = 0;
  chargeBlue.tryAttack(chargeRed);
  check(chargeBlue.state === 'charge' && chargeRed.hp === 100 && chargeBlue.attackCooldown === 0, 'tryAttack is rejected from charge state');
}

function testOwnProjectilesPassOwnBarriers() {
  // Default config: owner projectiles pass own wall and hit the opponent behind it.
  {
    const { world, wall } = makeWorldWithWall(500, 1, 'blue');
    const red = makeFighter('red', 650);
    const system = new ProjectileSystem();
    const blueShot = spawnShot(system, 'blue', 400, 325, 1);
    runUntilImpact(system, blueShot, world, [red], 1 / 60);
    check(CONFIG.combat.ownProjectilesPassOwnBarriers === true, 'ownProjectilesPassOwnBarriers defaults to true');
    check(blueShot.impactTarget === 'fighter', `owner blue shot passes blue wall and hits red (target=${blueShot.impactTarget})`);
    check(red.hp === 90, `red hp is 90 after the owner shot passes the wall (got ${red.hp})`);
    check(wall.durability === 2 && wall.state === 'resting', `own wall is untouched by owner projectile (durability=${wall.durability}, state=${wall.state})`);

    const redShot = spawnShot(system, 'red', 650, 325, -1);
    runUntilImpact(system, redShot, world, [red], 1 / 60);
    check(redShot.impactTarget === 'barrier', `hostile red shot impacts the blue wall (target=${redShot.impactTarget})`);
    check(wall.durability === 1, `blue wall durability drops to 1 from hostile shot (got ${wall.durability})`);
  }

  // Modified config: ownProjectilesPassOwnBarriers=false makes both projectiles hit the wall.
  let replaced = false;
  const legacy = loadVariant((code) => {
    const out = code.replace('ownProjectilesPassOwnBarriers: true', 'ownProjectilesPassOwnBarriers: false');
    replaced = out !== code;
    return out;
  });
  check(replaced, 'ownProjectilesPassOwnBarriers=false replacement actually matched config');
  const LegacyConfig = vm.runInContext('CONFIG', legacy);
  const LegacyDefs = vm.runInContext('ITEM_DEFS', legacy);
  const LegacyWorldItem = vm.runInContext('WorldItem', legacy);
  const LegacyItemWorld = vm.runInContext('ItemWorld', legacy);
  const LegacyProjectileSystem = vm.runInContext('ProjectileSystem', legacy);
  check(LegacyConfig.combat.ownProjectilesPassOwnBarriers === false, 'variant config has ownProjectilesPassOwnBarriers=false');

  const world = new LegacyItemWorld();
  const wall = new LegacyWorldItem(1, LegacyDefs.wall, 'blue', 500, LegacyConfig.groundY, 'resting');
  wall.spawnProgress = 1;
  world.items.push(wall);
  const system = new LegacyProjectileSystem();
  const shoot = (side, x, dir) => {
    const projectile = system.spawn({ side, x, prevX: x, y: 325, dir, damage: LegacyConfig.combat.rangedDamage });
    let steps = 0;
    while (projectile.state === 'flying' && steps < 1000) {
      system.update(1 / 60, { fighters: [], world });
      steps++;
    }
    return projectile;
  };
  const blueShot = shoot('blue', 400, 1);
  check(blueShot.impactTarget === 'barrier', `variant: blue shot impacts its own wall (target=${blueShot.impactTarget})`);
  check(wall.durability === 1 && wall.state === 'resting', `variant: wall durability is 1 after blue shot (got ${wall.durability})`);
  system.update(0.2, { fighters: [], world });
  const redShot = shoot('red', 650, -1);
  check(redShot.impactTarget === 'barrier', `variant: red shot also impacts the wall (target=${redShot.impactTarget})`);
  check(wall.durability === 0 && wall.state === 'despawning', `variant: wall breaks after two shots (durability=${wall.durability}, state=${wall.state})`);
}

function testOwnBarrierChargeAndBarrierBetween() {
  const ownBarrier = wallBounds(500, { owner: 'blue', id: 3 });
  const enemyBarrier = wallBounds(500, { owner: 'red', id: 4 });
  check(Fighter.barrierBetween(300, 700, { barriers: [ownBarrier] }) === true, 'barrierBetween with 3 args blocks regardless of owner');
  check(Fighter.barrierBetween(300, 700, { barriers: [ownBarrier] }, 'blue') === false, 'barrierBetween ignores own barrier when ignoreOwner=blue');
  check(Fighter.barrierBetween(300, 700, { barriers: [ownBarrier] }, 'red') === true, 'barrierBetween does not ignore enemy barrier for red');
  check(Fighter.barrierBetween(300, 700, { barriers: [enemyBarrier] }, 'blue') === true, 'barrierBetween keeps enemy barrier for blue');
  check(Fighter.barrierBetween(300, 700, { barriers: [enemyBarrier] }, null) === true, 'barrierBetween with ignoreOwner=null blocks all barriers');

  // Charging with own wall between works when ownProjectilesPassOwnBarriers=true.
  {
    const blue = makeFighter('blue', 300);
    const red = makeFighter('red', 700);
    blue.rangedCooldown = 0;
    blue.update(1 / 60, red, { barriers: [ownBarrier] });
    check(blue.state === 'charge', `fighter charges through own barrier when passOwn=true (state=${blue.state})`);
  }
  // Charging with enemy wall between is blocked.
  {
    const blue = makeFighter('blue', 300);
    const red = makeFighter('red', 700);
    blue.rangedCooldown = 0;
    blue.update(1 / 60, red, { barriers: [enemyBarrier] });
    check(blue.state !== 'charge' && blue.x > 300, `fighter cannot charge through enemy barrier (state=${blue.state}, x=${blue.x})`);
  }

  // With ownProjectilesPassOwnBarriers=false neither barrier allows charging.
  let replaced = false;
  const legacy = loadVariant((code) => {
    const out = code.replace('ownProjectilesPassOwnBarriers: true', 'ownProjectilesPassOwnBarriers: false');
    replaced = out !== code;
    return out;
  });
  check(replaced, 'charge variant replacement matched config');
  const LegacyConfig = vm.runInContext('CONFIG', legacy);
  const LegacyFighter = vm.runInContext('Fighter', legacy);
  const makeLegacyPair = () => ({
    blue: new LegacyFighter({ x: 300, y: LegacyConfig.groundY, color: LegacyConfig.colors.blue, facing: 1, side: 'blue' }),
    red: new LegacyFighter({ x: 700, y: LegacyConfig.groundY, color: LegacyConfig.colors.red, facing: -1, side: 'red' }),
  });
  for (const owner of ['blue', 'red']) {
    const { blue, red } = makeLegacyPair();
    blue.rangedCooldown = 0;
    blue.update(1 / 60, red, { barriers: [wallBounds(500, { owner })] });
    check(blue.state !== 'charge' && blue.x > 300, `variant passOwn=false: ${owner} barrier blocks charging (state=${blue.state}, x=${blue.x})`);
  }
}

function testBlockedBarrier() {
  const barrier = wallBounds(450, { id: 7, owner: 'red' });
  const env = { barriers: [barrier] };
  const half = CONFIG.world.fighterHalfWidth;

  // Walking until contact sets blockedBarrier with id and owner.
  {
    const blue = makeFighter('blue', 300);
    const red = makeFighter('red', 700);
    blue.rangedCooldown = 999;
    for (let i = 0; i < 300; i++) blue.update(1 / 60, red, env);
    near(blue.x, barrier.left - half, 0.01, 'fighter stops at barrier.left - halfWidth');
    near(barrier.left - blue.x, half, 0.01, 'gap at contact is fighterHalfWidth=14');
    check(JSON.stringify(blue.blockedBarrier) === JSON.stringify({ id: 7, owner: 'red' }), `blockedBarrier is {id:7,owner:'red'} (got ${JSON.stringify(blue.blockedBarrier)})`);
  }

  // Contact tolerance: gap 16 (14+2) still contacts, slightly more does not.
  {
    const red = makeFighter('red', 700);
    const atTolerance = makeFighter('blue', barrier.left - half - CONFIG.combat.barrierContactTolerance);
    atTolerance.rangedCooldown = 999;
    atTolerance.update(0, red, env);
    check(atTolerance.blockedBarrier !== null, `gap = halfWidth + tolerance counts as contact (blocked=${JSON.stringify(atTolerance.blockedBarrier)})`);
    const beyond = makeFighter('blue', barrier.left - half - CONFIG.combat.barrierContactTolerance - 0.01);
    beyond.rangedCooldown = 999;
    beyond.update(0, red, env);
    check(beyond.blockedBarrier === null, `gap slightly above halfWidth + tolerance is not contact (blocked=${JSON.stringify(beyond.blockedBarrier)})`);
  }

  // Far wall.
  {
    const blue = makeFighter('blue', 300);
    const red = makeFighter('red', 700);
    blue.rangedCooldown = 999;
    blue.update(1 / 60, red, { barriers: [wallBounds(600, { id: 8, owner: 'red' })] });
    check(blue.blockedBarrier === null, `far wall gives blockedBarrier=null (got ${JSON.stringify(blue.blockedBarrier)})`);
  }
  // Wall behind.
  {
    const blue = makeFighter('blue', 300);
    const red = makeFighter('red', 700);
    blue.rangedCooldown = 999;
    blue.update(1 / 60, red, { barriers: [wallBounds(200, { id: 9, owner: 'red' })] });
    check(blue.blockedBarrier === null, `wall behind gives blockedBarrier=null (got ${JSON.stringify(blue.blockedBarrier)})`);
  }
  // Dead opponent.
  {
    const blue = makeFighter('blue', 428);
    const red = makeFighter('red', 700);
    red.state = 'dead';
    blue.update(1 / 60, red, env);
    check(blue.blockedBarrier === null, `dead opponent gives blockedBarrier=null (got ${JSON.stringify(blue.blockedBarrier)})`);
  }
  // Locked/dead states clear blockedBarrier.
  for (const state of ['attack', 'hurt', 'charge', 'dead']) {
    const blue = makeFighter('blue', 428);
    const red = makeFighter('red', 700);
    blue.state = state;
    blue.stateTimer = state === 'attack' ? CONFIG.fighter.attackDuration / 2 : state === 'hurt' ? CONFIG.fighter.hurtDuration / 2 : state === 'charge' ? CONFIG.combat.chargeDuration / 2 : 0;
    blue.blockedBarrier = { id: 7, owner: 'red' };
    blue.update(1 / 60, red, env);
    check(blue.blockedBarrier === null, `${state} state clears blockedBarrier (got ${JSON.stringify(blue.blockedBarrier)})`);
  }

  // Leftward contact: gap = this.x - barrier.right.
  {
    const red = makeFighter('red', 700);
    const blue = makeFighter('blue', 100);
    red.rangedCooldown = 999;
    for (let i = 0; i < 400; i++) red.update(1 / 60, blue, env);
    near(red.x, barrier.right + half, 0.01, 'leftward fighter stops at barrier.right + halfWidth');
    check(JSON.stringify(red.blockedBarrier) === JSON.stringify({ id: 7, owner: 'red' }), `leftward blockedBarrier is {id:7,owner:'red'} (got ${JSON.stringify(red.blockedBarrier)})`);
  }
}

function testTryAttackBarrier() {
  // Hostile contact wall starts a swing and returns its id.
  const blue = makeFighter('blue', 428);
  blue.blockedBarrier = { id: 7, owner: 'red' };
  const id = blue.tryAttackBarrier();
  check(id === 7, `tryAttackBarrier returns the blocked barrier id (got ${id})`);
  check(blue.state === 'attack', `tryAttackBarrier starts attack state (got ${blue.state})`);
  check(blue.stateTimer === CONFIG.fighter.attackDuration, `tryAttackBarrier sets attack stateTimer (got ${blue.stateTimer})`);
  check(blue.attackCooldown === CONFIG.fighter.attackCooldown && blue.attackCooldown === 0.8, `tryAttackBarrier sets attackCooldown=0.8 (got ${blue.attackCooldown})`);
  check(blue.vx === 0, `tryAttackBarrier keeps vx=0 (got ${blue.vx})`);

  // Walking state is also allowed.
  const walker = makeFighter('blue', 428);
  walker.state = 'walk';
  walker.blockedBarrier = { id: 7, owner: 'red' };
  check(walker.tryAttackBarrier() === 7 && walker.state === 'attack', 'tryAttackBarrier works from walk state');

  // Own wall is never attacked.
  const friendly = makeFighter('blue', 428);
  friendly.blockedBarrier = { id: 8, owner: 'blue' };
  check(friendly.tryAttackBarrier() === null, 'tryAttackBarrier returns null for own wall');
  check(friendly.state === 'idle' && friendly.attackCooldown === 0 && friendly.stateTimer === 0, 'own wall refusal leaves fighter unchanged');

  // No wall.
  const free = makeFighter('blue', 428);
  check(free.tryAttackBarrier() === null && free.state === 'idle', 'tryAttackBarrier returns null without blockedBarrier');

  // Cooldown active.
  const cooling = makeFighter('blue', 428);
  cooling.blockedBarrier = { id: 7, owner: 'red' };
  cooling.attackCooldown = 0.3;
  check(cooling.tryAttackBarrier() === null, 'tryAttackBarrier returns null while attackCooldown > 0');
  check(cooling.state === 'idle' && cooling.attackCooldown === 0.3 && cooling.stateTimer === 0, 'cooldown refusal leaves fighter unchanged');

  // Wrong states.
  for (const state of ['attack', 'charge']) {
    const f = makeFighter('blue', 428);
    f.blockedBarrier = { id: 7, owner: 'red' };
    f.state = state;
    f.stateTimer = 0.5;
    check(f.tryAttackBarrier() === null, `tryAttackBarrier returns null in ${state} state`);
    check(f.state === state && f.attackCooldown === 0, `tryAttackBarrier leaves ${state} state unchanged`);
  }

  // attackBarriers=false variant.
  let replaced = false;
  const legacy = loadVariant((code) => {
    const out = code.replace('attackBarriers: true', 'attackBarriers: false');
    replaced = out !== code;
    return out;
  });
  check(replaced, 'attackBarriers=false replacement actually matched config');
  const LegacyConfig = vm.runInContext('CONFIG', legacy);
  const LegacyFighter = vm.runInContext('Fighter', legacy);
  check(LegacyConfig.combat.attackBarriers === false, 'variant config has attackBarriers=false');
  const noAttack = new LegacyFighter({ x: 428, y: LegacyConfig.groundY, color: LegacyConfig.colors.blue, facing: 1, side: 'blue' });
  noAttack.blockedBarrier = { id: 7, owner: 'red' };
  noAttack.attackCooldown = 0;
  check(noAttack.tryAttackBarrier() === null, 'attackBarriers=false: tryAttackBarrier returns null');
  check(noAttack.state === 'idle' && noAttack.attackCooldown === 0 && noAttack.stateTimer === 0, 'attackBarriers=false leaves fighter unchanged');

  // Old attack(opponent) behavior is preserved literally.
  const attacker = makeFighter('blue', 300);
  const defender = makeFighter('red', 344);
  attacker.attack(defender);
  check(attacker.state === 'attack' && attacker.stateTimer === CONFIG.fighter.attackDuration, 'attack sets attack state and timer');
  check(attacker.attackCooldown === CONFIG.fighter.attackCooldown && attacker.vx === 0, 'attack sets cooldown and stops movement');
  check(defender.hp === 100 - CONFIG.fighter.attackDamage && defender.hp === 92, `attack deals 8 damage (got hp=${defender.hp})`);
  check(defender.state === 'hurt' && defender.stateTimer === CONFIG.fighter.hurtDuration, 'attack puts opponent in hurt with hurtDuration');
}

function testMiniWallBattle() {
  const world = new ItemWorld();
  const wall = new WorldItem(1, ITEM_DEFS.wall, 'blue', 250, CONFIG.groundY, 'resting');
  wall.spawnProgress = 1;
  world.items.push(wall);
  const blue = makeFighter('blue', 100);
  const red = makeFighter('red', 500);
  blue.rangedCooldown = 999;
  red.rangedCooldown = 999;
  const dt = 1 / 60;
  const hitTimes = [];
  const half = CONFIG.world.fighterHalfWidth;
  let elapsed = 0;
  let firstHitDurability = null;
  let brokenTime = null;
  let brokenState = null;
  let brokenDurability = null;
  let redXAtBreak = null;
  let crossedWhileActive = false;
  let wallRemovedAt = null;
  let redResumedWalk = false;
  let redXAfterFade = null;
  let redStateAfterFade = null;
  let blueTouchedWall = false;

  for (let frame = 0; frame < 900; frame++) {
    const env = { barriers: world.getBarrierBounds() };
    red.update(dt, blue, env);
    elapsed += dt;
    if (wall.isActive()) {
      if (red.x < wall.x + wall.width / 2 + half - 1e-6) crossedWhileActive = true;
      if (blue.x > wall.x - wall.width / 2 - half + 1e-6) blueTouchedWall = true;
    }
    const id = red.tryAttackBarrier();
    if (id !== null) {
      const result = world.hitItem(id);
      if (result.hit) {
        hitTimes.push(elapsed);
        if (hitTimes.length === 1) firstHitDurability = wall.durability;
        if (result.broken) {
          brokenTime = elapsed;
          brokenState = wall.state;
          brokenDurability = wall.durability;
          redXAtBreak = red.x;
        }
      }
    }
    world.update(dt);
    if (brokenTime !== null) {
      if (wallRemovedAt === null && !world.items.includes(wall)) wallRemovedAt = elapsed;
      if (elapsed >= brokenTime + CONFIG.world.despawnFadeDuration + 0.5) {
        redXAfterFade = red.x;
        redStateAfterFade = red.state;
        redResumedWalk = red.state === 'walk' && red.x < redXAtBreak - 5;
        break;
      }
    }
  }

  check(hitTimes.length === 2, `mini battle: red hits the wall exactly twice (got ${hitTimes.length})`);
  if (hitTimes.length === 2) {
    const interval = hitTimes[1] - hitTimes[0];
    check(interval >= 0.8 - 0.05 && interval <= 0.8 + 0.05, `mini battle: hit interval ${interval.toFixed(3)}s is within 0.8 +/- 0.05s`);
  }
  check(firstHitDurability === 1, `mini battle: durability is 1 after first hit (got ${firstHitDurability})`);
  check(brokenTime !== null, 'mini battle: wall breaks on the second hit');
  check(brokenDurability === 0 && brokenState === 'despawning', `mini battle: broken wall has durability 0 and despawning state (durability=${brokenDurability}, state=${brokenState})`);
  check(!crossedWhileActive, 'mini battle: red never crosses the active wall');
  check(!blueTouchedWall, 'mini battle: stationary blue stays on its side of the wall');
  check(redXAtBreak !== null && Math.abs(redXAtBreak - (wall.x + wall.width / 2 + half)) < 0.01, `mini battle: red starts swing at gap 14 from wall right (x=${redXAtBreak})`);
  check(wallRemovedAt !== null, `mini battle: wall is removed after fade (at ${wallRemovedAt === null ? 'none' : wallRemovedAt.toFixed(3)}s)`);
  check(redResumedWalk, `mini battle: red resumes walking after fade (state=${redStateAfterFade}, x=${redXAfterFade === null ? 'none' : redXAfterFade.toFixed(2)}, atBreak=${redXAtBreak === null ? 'none' : redXAtBreak.toFixed(2)})`);
  check(!world.items.includes(wall), 'mini battle: world no longer contains the wall');
}

function runDeterministicSequence() {
  const blue = makeFighter('blue', 300);
  const red = makeFighter('red', 700);
  const { world } = makeWorldWithWall(180);
  const system = new ProjectileSystem();
  const dt = 1 / 60;
  for (let i = 0; i < 360; i++) {
    const env = { barriers: world.getBarrierBounds() };
    blue.update(dt, red, env);
    red.update(dt, blue, env);
    for (const fighter of [blue, red]) {
      const shot = fighter.consumeShot();
      if (shot) system.spawn(shot);
    }
    system.update(dt, { fighters: [blue, red], world });
    blue.tryAttack(red, env);
    red.tryAttack(blue, env);
    world.update(dt);
  }
  const snapshot = (fighter) => ({
    x: fighter.x, y: fighter.y, vx: fighter.vx, hp: fighter.hp, facing: fighter.facing,
    state: fighter.state, stateTimer: fighter.stateTimer, animTime: fighter.animTime,
    walkPhase: fighter.walkPhase, rangedCooldown: fighter.rangedCooldown,
    attackCooldown: fighter.attackCooldown, shotRequest: fighter.shotRequest,
  });
  return JSON.stringify({
    blue: snapshot(blue),
    red: snapshot(red),
    projectiles: system.projectiles.map((p) => ({ ...p })),
    wall: world.items.map((item) => ({ id: item.id, durability: item.durability, maxDurability: item.maxDurability, hitFlash: item.hitFlash, state: item.state, x: item.x, y: item.y, age: item.age, despawnTimer: item.despawnTimer })),
  });
}

function testDeterminism() {
  const first = runDeterministicSequence();
  const second = runDeterministicSequence();
  check(first === second, 'combat sequence is deterministic across two identical runs');
  check(JSON.parse(first).projectiles !== undefined, 'determinism snapshot includes projectiles');
}

function testRendering() {
  const fake = makeDrawingCtx({ withGradient: false });
  let error = null;
  try {
    const system = new ProjectileSystem();
    system.render(fake); // Empty list.

    const idle = makeFighter('blue', 100);
    drawChargeOrb(fake, idle);
    const noPose = makeFighter('blue', 100);
    noPose.state = 'charge';
    noPose.stateTimer = CONFIG.combat.chargeDuration * 0.5;
    noPose.pose = {};
    drawChargeOrb(fake, noPose);

    for (const progress of [0, 0.5, 1]) {
      const fighter = makeFighter('blue', 100);
      fighter.state = 'charge';
      fighter.stateTimer = CONFIG.combat.chargeDuration * (1 - progress);
      fighter.pose = { frontHand: { x: 110, y: 200 } };
      drawChargeOrb(fake, fighter);
    }
    const nullSide = makeFighter('blue', 100);
    nullSide.side = null;
    nullSide.state = 'charge';
    nullSide.stateTimer = CONFIG.combat.chargeDuration * 0.5;
    nullSide.pose = { frontHand: { x: 110, y: 200 } };
    drawChargeOrb(fake, nullSide);

    const blueFlying = spawnShot(system, 'blue', 300, 300, 1);
    const redFlying = spawnShot(system, 'red', 500, 300, -1);
    drawProjectileArt(fake, blueFlying);
    drawProjectileArt(fake, redFlying);
    drawProjectileArt(fake, { state: 'flying', side: null, x: 250, y: 250, dir: 1, radius: CONFIG.combat.projectileRadius });
    drawProjectileArt(fake, { state: 'flying', side: 'blue', x: 250, y: 250, dir: -1, radius: CONFIG.combat.projectileRadius });
    for (const fraction of [0, 0.5, 1]) {
      drawProjectileArt(fake, {
        state: 'impact', side: 'blue', x: 100, impactX: 100, y: 200, dir: 1,
        radius: CONFIG.combat.projectileRadius, impactAge: CONFIG.combat.impactDuration * fraction,
      });
    }
    drawProjectileArt(fake, { state: 'impact', side: null, x: 100, impactX: 100, y: 200, dir: 1, radius: CONFIG.combat.projectileRadius, impactAge: 0 });
    drawProjectileArt(fake, { state: 'dead', side: 'blue', x: 100, y: 100, dir: 1, radius: 8 });
    drawProjectileArt(fake, null);

    const renderSystem = new ProjectileSystem();
    const flying = spawnShot(renderSystem, 'blue', 300, 300, 1);
    const impact = spawnShot(renderSystem, 'red', 500, 300, -1);
    impact.state = 'impact';
    impact.impactX = 500;
    impact.impactAge = CONFIG.combat.impactDuration * 0.5;
    renderSystem.render(fake);
    check(flying.state === 'flying' && renderSystem.projectiles.length === 2, 'projectiles.render handles flying and impact projectiles');

    const wall = new WorldItem(1, ITEM_DEFS.wall, 'blue', 300, CONFIG.groundY, 'resting');
    wall.spawnProgress = 1;
    wall.durability = 1;
    wall.hitFlash = CONFIG.world.hitFlashDuration * 0.5;
    drawItemArt(fake, wall, 1, 1);
    drawItemDurability(fake, wall, 1);
    const swordItem = new WorldItem(2, ITEM_DEFS.sword, 'red', 400, 200, 'falling');
    swordItem.durability = 2;
    swordItem.hitFlash = CONFIG.world.hitFlashDuration * 0.5;
    drawItemArt(fake, swordItem, 1, 1);
    drawItemDurability(fake, swordItem, 1);
    const shieldItem = new WorldItem(3, ITEM_DEFS.shield, 'blue', 500, CONFIG.groundY, 'resting');
    shieldItem.durability = 1;
    shieldItem.hitFlash = CONFIG.world.hitFlashDuration;
    drawItemArt(fake, shieldItem, 1, 1);
    drawItemDurability(fake, shieldItem, 1);

    const gradientFake = makeDrawingCtx({ withGradient: true });
    drawProjectileArt(gradientFake, flying);
    drawChargeOrb(gradientFake, nullSide);
    check(gradientFake.alphaValues.every((v) => v >= 0 && v <= 1), 'gradient branch keeps globalAlpha within 0..1');
    check(gradientFake.openDepth === 0, 'gradient drawing balances save/restore');
  } catch (caught) {
    error = caught;
  }
  check(!error, `combat art functions never throw (error=${error ? error.message : 'none'})`);
  check(fake.callCount > 0, 'art functions made drawing calls');
  check(fake.alphaValues.length > 0 && fake.alphaValues.every((v) => Number.isFinite(v) && v >= 0 && v <= 1), 'all globalAlpha assignments stay within 0..1');
  check(fake.openDepth === 0, `save/restore is balanced (openDepth=${fake.openDepth})`);
}

function testInvalidInputs() {
  const system = new ProjectileSystem();
  const before = system.nextId;
  const badInputs = [
    null, undefined, {}, 'bad', 42,
    { side: 'blue' },
    { side: '', x: 1, prevX: 0, y: 0, dir: 1, damage: 10 },
    { side: 5, x: 1, prevX: 0, y: 0, dir: 1, damage: 10 },
    { side: 'blue', x: NaN, prevX: 0, y: 0, dir: 1, damage: 10 },
    { side: 'blue', x: 1, prevX: NaN, y: 0, dir: 1, damage: 10 },
    { side: 'blue', x: 1, prevX: 0, y: Infinity, dir: 1, damage: 10 },
    { side: 'blue', x: 1, prevX: 0, y: 0, dir: 1, damage: NaN },
    { side: 'blue', x: 1, prevX: 0, y: 0, dir: 0, damage: 10 },
    { side: 'blue', x: 1, prevX: 0, y: 0, dir: 2, damage: 10 },
    { side: 'blue', x: 1, prevX: 0, y: 0, dir: '1', damage: 10 },
  ];
  let threw = null;
  let allNull = true;
  for (const input of badInputs) {
    try {
      if (system.spawn(input) !== null) allNull = false;
    } catch (error) {
      threw = error;
    }
  }
  check(!threw, `invalid spawn requests throw no exception (${threw ? threw.message : 'none'})`);
  check(allNull, 'invalid spawn requests all return null');
  check(system.projectiles.length === 0 && system.active().length === 0, 'invalid spawn requests leave no projectiles');
  check(system.nextId === before, `invalid spawn requests do not consume ids (${system.nextId} vs ${before})`);
  const valid = spawnShot(system, 'blue', 300, 325, 1);
  check(valid !== null && valid.id === before && system.nextId === before + 1, 'valid spawn after invalid requests works with next id');
}

function main() {
  testChargeStart();
  testChargeConditions();
  testChargeDurationAndShot();
  testChargeInterruption();
  testStatesAndProgress();
  testProjectileBasics();
  testProjectileHitsFighter();
  testProjectileHeight();
  testBarrierAbsorbs();
  testSweptCollision();
  testAdjacentBarrier();
  testNearestTargetFirst();
  testBarrierMovement();
  testBarrierBehind();
  testCloseAttackAndBarrierBetween();
  testOwnProjectilesPassOwnBarriers();
  testOwnBarrierChargeAndBarrierBetween();
  testBlockedBarrier();
  testTryAttackBarrier();
  testMiniWallBattle();
  testDeterminism();
  testRendering();
  testInvalidInputs();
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
  for (const failure of failures.slice(0, 80)) console.log(`  - ${failure}`);
  if (failures.length > 80) console.log(`  ... and ${failures.length - 80} more`);
  process.exitCode = 1;
} else {
  process.exitCode = 0;
}
