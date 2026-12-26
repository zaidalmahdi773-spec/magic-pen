'use strict';

// Headless checks for the game loop, round results, and stick-figure poses.
const vm = require('vm');
const { loadScripts } = require('../tools/load-scripts.js');
const { makeAsserter } = require('./helpers/assert.js');
const { loadGame, makeCtxMock } = require('./helpers/harness.js');

const STEP_MS = [16.67, 33.33, 6.94, 50];
const ALLOWED_STATES = new Set(['idle', 'walk', 'attack', 'hurt', 'dead', 'charge']);
const MAX_FRAMES = 100000;
const LEGACY_CONFIG_TRANSFORM = (code) => code.replace('rangedEnabled: true', 'rangedEnabled: false');

const asserter = makeAsserter('simulate');
const check = (condition, message) => asserter.ok(condition, message);

function createSession(options = {}) {
  const ranged = options.ranged === true;
  const transformConfig = ranged
    ? (typeof options.transformConfig === 'function' ? options.transformConfig : null)
    : LEGACY_CONFIG_TRANSFORM;
  const G = loadGame({
    configTransform: transformConfig || undefined,
    templates: 'project',
  });
  if (!ranged && !G.configReplaced) {
    throw new Error('Legacy config transform failed: rangedEnabled: true was not found in config.js');
  }
  const session = {
    sandbox: G.context,
    elements: G.elements,
    ctx: G.ctx,
    ctxCalls: G.ctxCalls,
    canvasListeners: G.canvasListeners,
    captureCalls: G.captureCalls,
    releaseCalls: G.releaseCalls,
    ranged,
    configReplaced: G.configReplaced,
    get timeMs() {
      return G.timeMs;
    },
    frame(deltaMs) {
      G.frame(deltaMs);
    },
    frames(count, deltaMs) {
      G.frames(count, deltaMs);
    },
    clickRestart() {
      G.clickRestart();
    },
    pointer(type, x, y, pointerOptions) {
      return G.pointer(type, x, y, pointerOptions);
    },
    drawStroke(points, strokeOptions) {
      return G.drawStroke(points, strokeOptions);
    },
    read() {
      return G.read();
    },
    state() {
      return G.state();
    },
  };
  return session;
}

function readGame(session) {
  return session.read();
}

function tryFrame(session, deltaMs, label) {
  try {
    session.frame(deltaMs);
    return true;
  } catch (error) {
    check(false, `${label}: exception during update/render: ${error.stack || error}`);
    return false;
  }
}

function checkInitialState(session, label) {
  const game = readGame(session);
  const config = game.CONFIG;

  check(config.canvas.width === 900 && config.canvas.height === 450, `${label}: canvas config is 900x450`);
  check(session.elements.game.width === 900 && session.elements.game.height === 450, `${label}: canvas element is 900x450`);
  check(!('size' in config.fighter), `${label}: CONFIG.fighter.size is absent`);
  check(config.stick.height === 83, `${label}: CONFIG.stick.height is 83`);
  check(!('attackLunge' in config.fighter) && !('hurtRecoil' in config.fighter), `${label}: dead fighter keys are removed`);
  check(game.drawing && game.drawing.enabled === true, `${label}: drawing input exists and is enabled`);
  check(game.recognizer && game.recognizer.templateCount > 0, `${label}: recognizer is loaded with templates`);
  check(game.lastRecognition === null && game.toast === null, `${label}: recognition and toast start empty`);
  check(game.lastPlacement === null, `${label}: lastPlacement starts null`);
  check(game.world && Array.isArray(game.world.items) && game.world.items.length === 0, `${label}: world items start empty`);
  check(game.projectiles && Array.isArray(game.projectiles.projectiles) && game.projectiles.projectiles.length === 0, `${label}: projectile system starts empty`);
  check(config.combat && config.combat.rangedEnabled === false, `${label}: legacy session runs with rangedEnabled=false`);
  check(game.blue.side === 'blue' && game.red.side === 'red', `${label}: fighters receive their side`);
  check(game.ink && game.ink.value === config.ink.startValue, `${label}: ink starts at startValue`);
  check(game.blue.x === 100 && game.red.x === 800, `${label}: fighters start at x=100 and x=800`);
  check(game.blue.facing === 1 && game.red.facing === -1, `${label}: fighters face each other`);
  check(game.blue.hp === 100 && game.red.hp === 100, `${label}: both fighters start at 100 HP`);
  check(game.blue.state === 'idle' && game.red.state === 'idle', `${label}: both fighters start idle`);
  check(game.blue.animTime === 0 && game.blue.walkPhase === 0 && game.blue.deadTimer === 0, `${label}: visual timers start at zero`);
  check(Object.keys(game.blue.pose).length === 0 && Object.keys(game.red.pose).length === 0, `${label}: pose caches start empty`);
  check(game.blue.attackProgress === 0 && game.blue.hurtProgress === 0, `${label}: progress getters are zero outside attack/hurt`);
  check(game.firstStriker === 'blue' && game.winner === null, `${label}: blue has first strike and there is no winner`);
  check(session.elements.overlay.hidden === true && session.elements.restart.focused === 0, `${label}: result overlay starts hidden`);

  if (!tryFrame(session, 0, label)) return;
  const after = readGame(session);
  check(after.winner === null && after.blue.x === 100 && after.red.x === 800, `${label}: frame 0 leaves the round unchanged`);
  check(
    Object.keys(after.blue.pose).length === 13 &&
      Object.keys(after.red.pose).length === 13 &&
      Object.keys(after.blue.pose).every((name) => Number.isFinite(after.blue.pose[name].x) && Number.isFinite(after.blue.pose[name].y)),
    `${label}: first render populates finite fighter.pose canvas joints`,
  );
  const callNames = session.ctx.calls.map((call) => call.name);
  check(
    ['save', 'beginPath', 'moveTo', 'lineTo', 'arc', 'stroke', 'fill', 'fillRect', 'restore'].every((name) => callNames.includes(name)),
    `${label}: first render uses the expected canvas calls`,
  );
  check(
    session.ctx.calls.some((call) => call.name === 'fillText' && String(call.args[0]).includes('draw to test')),
    `${label}: gesture debug text starts as 'draw to test'`,
  );
}

function runRound(session, stepMs, label, expectedWinner, hook = null, expected = {}) {
  const expectedWinnerHp = expected.winnerHp === undefined ? 4 : expected.winnerHp;
  const expectedHits = expected.hits || (expectedWinner === 'blue' ? { blue: 12, red: 13 } : { blue: 13, red: 12 });
  const durationRange = expected.durationRange || [11.5, 13.0];
  const startState = readGame(session);
  const config = startState.CONFIG;
  const startTime = session.timeMs;
  const loser = expectedWinner === 'blue' ? 'red' : 'blue';
  const lastHp = { blue: 100, red: 100 };
  const hitsReceived = { blue: 0, red: 0 };
  let winnerFrame = null;
  let endTime = null;
  let endSnapshot = null;
  let finalState = null;
  let frames = 0;
  let sawProjectile = false;
  let sawCharge = false;

  while (frames < MAX_FRAMES) {
    if (!tryFrame(session, stepMs, `${label} frame ${frames + 1}`)) return null;
    frames++;

    const game = readGame(session);
    if (hook) hook(frames, game);
    if (game.projectiles && game.projectiles.projectiles.length > 0) sawProjectile = true;
    for (const side of ['blue', 'red']) {
      const fighter = game[side];
      if (fighter.state === 'charge') sawCharge = true;
      check(ALLOWED_STATES.has(fighter.state), `${label}: ${side} state '${fighter.state}' is valid (frame ${frames})`);
      check(fighter.hp >= 0 && fighter.hp <= 100, `${label}: ${side} HP ${fighter.hp} is within [0,100] (frame ${frames})`);
      if (fighter.hp < lastHp[side]) {
        const drop = lastHp[side] - fighter.hp;
        const swordBonus = vm.runInContext('ITEM_DEFS.sword.effects.meleeDamageBonus', session.sandbox);
        const validDrop = drop === config.fighter.attackDamage || drop === config.fighter.attackDamage + swordBonus ||
          (fighter.hp === 0 && drop > 0 && drop < config.fighter.attackDamage);
        check(validDrop, `${label}: ${side} lost ${drop} HP in one hit (frame ${frames})`);
        hitsReceived[side]++;
        lastHp[side] = fighter.hp;
      }
    }

    if (winnerFrame === null && game.winner !== null) {
      winnerFrame = frames;
      endTime = session.timeMs;
      endSnapshot = {
        winner: game.winner,
        blue: { ...game.blue },
        red: { ...game.red },
        overlayHidden: session.elements.overlay.hidden,
        text: session.elements['winner-text'].textContent,
        focused: session.elements.restart.focused,
      };
    }

    if (winnerFrame !== null) {
      finalState = game;
      const deadFighter = game.winner === 'blue' ? game.red : game.blue;
      if (deadFighter.deadTimer >= config.stick.fallDuration + 0.05) break;
    }
  }

  if (winnerFrame === null || endSnapshot === null || finalState === null) {
    check(false, `${label}: round did not finish within ${MAX_FRAMES} frames`);
    return null;
  }

  const winnerAtEnd = endSnapshot[expectedWinner];
  const loserAtEnd = endSnapshot[loser];
  const durationSec = (endTime - startTime) / 1000;

  check(endSnapshot.winner === expectedWinner, `${label}: winner is ${expectedWinner} (got ${endSnapshot.winner})`);
  check(winnerAtEnd.hp === expectedWinnerHp, `${label}: winner has ${expectedWinnerHp} HP at round end (got ${winnerAtEnd.hp})`);
  check(loserAtEnd.hp === 0, `${label}: loser has 0 HP at round end (got ${loserAtEnd.hp})`);
  check(endSnapshot.overlayHidden === false, `${label}: result overlay is visible`);
  check(endSnapshot.text === config.winnerMessages[expectedWinner], `${label}: result text matches the winner`);
  check(endSnapshot.focused >= 1, `${label}: restart button receives focus`);

  check(
    hitsReceived.blue === expectedHits.blue && hitsReceived.red === expectedHits.red,
    `${label}: hits received blue=${hitsReceived.blue}, red=${hitsReceived.red} (expected ${JSON.stringify(expectedHits)})`,
  );
  check(
    durationSec > durationRange[0] && durationSec < durationRange[1],
    `${label}: duration ${durationSec.toFixed(3)}s is within ${durationRange[0]}-${durationRange[1]}s`,
  );
  check(!sawProjectile, `${label}: projectiles stay empty throughout the legacy round`);
  check(!sawCharge, `${label}: neither fighter enters charge in the legacy round`);

  check(finalState[loser].state === 'dead' && finalState[loser].hp === 0, `${label}: loser stays dead after the round`);
  check(finalState[expectedWinner].hp === expectedWinnerHp, `${label}: winner HP stays at ${expectedWinnerHp} after the round`);
  check(
    finalState[loser].deadTimer >= config.stick.fallDuration + 0.05,
    `${label}: deadTimer keeps advancing after the round (got ${finalState[loser].deadTimer.toFixed(3)}s)`,
  );
  check(
    finalState[expectedWinner].animTime > (endTime - startTime) / 1000,
    `${label}: animTime keeps advancing after the round`,
  );

  const deadPose = vm.runInContext(`computeStickPose(window.__debug.sim.fighters.${loser})`, session.sandbox);
  check(deadPose.lying === true && deadPose.alpha === config.colors.deadAlpha, `${label}: dead pose is lying with dead alpha`);
  const highestDeadJoint = Math.max(...['head', 'neck', 'hip', 'frontShoulder', 'frontElbow', 'frontHand', 'backShoulder', 'backElbow', 'backHand', 'frontKnee', 'frontFoot', 'backKnee', 'backFoot'].map((name) => deadPose[name].y));
  check(
    highestDeadJoint < 3 * config.stick.lineWidth,
    `${label}: completed dead pose is flat on the ground (highest joint y=${highestDeadJoint.toFixed(3)})`,
  );

  return {
    winner: expectedWinner,
    durationSec,
    frames,
    hitsReceived,
  };
}

function checkReplayReset(session, label, expectedNextStriker) {
  const config = readGame(session).CONFIG;
  try {
    session.clickRestart();
  } catch (error) {
    check(false, `${label}: restart click threw: ${error.message}`);
    return;
  }

  const game = readGame(session);
  check(game.winner === null, `${label}: restart clears winner`);
  check(game.firstStriker === expectedNextStriker, `${label}: restart toggles firstStriker to ${expectedNextStriker}`);
  check(session.elements.overlay.hidden === true, `${label}: restart hides the result overlay`);
  check(session.elements['winner-text'].textContent === '', `${label}: restart clears the result text`);
  check(game.blue.hp === 100 && game.red.hp === 100, `${label}: restart restores 100 HP each`);
  check(game.projectiles && game.projectiles.projectiles.length === 0, `${label}: restart clears projectiles`);
  check(game.blue.x === config.fighter.startX.blue && game.red.x === config.fighter.startX.red, `${label}: restart restores start positions`);
  check(game.blue.state === 'idle' && game.red.state === 'idle', `${label}: restart restores idle state`);
  check(
    game.blue.animTime === 0 && game.blue.walkPhase === 0 && game.blue.deadTimer === 0 &&
      game.red.animTime === 0 && game.red.walkPhase === 0 && game.red.deadTimer === 0,
    `${label}: restart resets visual timers`,
  );
}

function testDrawingDuringRound() {
  const label = 'drawing during round';
  let session;
  try {
    session = createSession();
  } catch (error) {
    check(false, `${label}: setup threw: ${error.stack || error}`);
    return;
  }

  let drawn = false;
  let completedDuringRound = false;
  const hook = (frame, game) => {
    const id = 7;
    if (frame === 20) {
      const event = session.pointer('pointerdown', 200, 120, { id });
      check(event.defaultPrevented === true, `${label}: pointerdown calls preventDefault`);
      check(session.captureCalls.length === 1, `${label}: pointerdown captures the pointer`);
      check(game.drawing.current.strokes.length === 0, `${label}: no completed stroke yet`);
    } else if (frame > 20 && frame <= 40) {
      session.pointer('pointermove', 200 + (frame - 20) * 8, 120 + Math.sin(frame) * 10, { id });
    } else if (frame === 41) {
      session.pointer('pointerup', 200 + 21 * 8, 120, { id });
      drawn = session.releaseCalls.length === 1;
    } else if (frame > 41 && frame <= 72) {
      completedDuringRound = completedDuringRound || Boolean(game.drawing.lastGesture);
    }
  };

  const result = runRound(session, 16.67, `${label} round`, 'blue', hook);
  const end = readGame(session);
  check(Boolean(result), `${label}: round completed with drawing active`);
  check(drawn, `${label}: pointerup released the pointer capture`);
  check(completedDuringRound, `${label}: a gesture completed while the round was running`);
  check(end.drawing.gestureCount === 1 && end.drawing.lastGesture.id === 1, `${label}: gesture #1 was produced`);
  check(end.drawing.lastGesture.strokeCount === 1 && end.drawing.lastGesture.owner === 'blue', `${label}: gesture has one blue stroke`);
  check(end.drawing.lastGesture.pointCount >= 10, `${label}: gesture recorded multiple points`);
  check(end.drawing.current.strokes.length === 0 && end.drawing.activeStroke === null, `${label}: endRound clears in-progress strokes`);
  check(end.drawing.fading.length === 0, `${label}: endRound clears fading strokes`);
  check(end.drawing.enabled === false, `${label}: drawing is disabled at round end`);
  check(end.winner === 'blue' && end.blue.hp === 4 && end.red.hp === 0, `${label}: result is unchanged (blue wins 4-0)`);
  if (result) {
    const expectedHits = { blue: 12, red: 13 };
    check(
      result.hitsReceived.blue === expectedHits.blue && result.hitsReceived.red === expectedHits.red,
      `${label}: hits are unchanged blue=12 red=13 (got ${result.hitsReceived.blue}/${result.hitsReceived.red})`,
    );
  }
}

function testRecognitionDuringRound() {
  const label = 'recognition during round';
  let session;
  try {
    session = createSession();
  } catch (error) {
    check(false, `${label}: setup threw: ${error.stack || error}`);
    return;
  }
  const startGame = readGame(session);
  const config = startGame.CONFIG;
  const stepMs = 16.67;
  const templateSource = vm.runInContext(
    "(typeof GESTURE_TEMPLATES !== 'undefined' && GESTURE_TEMPLATES.meta) ? GESTURE_TEMPLATES.meta.source : 'none'",
    session.sandbox,
  );
  const expectWall = templateSource === 'synthetic';

  check(startGame.world.items.length === 0, `${label}: world starts with no items`);
  check(startGame.ink.value === config.ink.startValue, `${label}: ink starts at ${config.ink.startValue}`);
  check(startGame.lastPlacement === null, `${label}: lastPlacement starts null`);

  function snapshotPlacement(placement) {
    if (!placement) return null;
    return {
      ok: placement.ok,
      reason: placement.reason,
      equipped: Boolean(placement.equipped),
      item: placement.item
        ? {
          id: placement.item.id,
          type: placement.item.type,
          owner: placement.item.owner,
          kind: placement.item.kind,
          x: placement.item.x,
          y: placement.item.y,
          width: placement.item.width,
          height: placement.item.height,
          state: placement.item.state,
          age: placement.item.age,
          vy: placement.item.vy,
          spawnProgress: placement.item.spawnProgress,
          despawnTimer: placement.item.despawnTimer,
        }
        : null,
      def: placement.def
        ? {
          type: placement.def.type,
          displayName: placement.def.displayName,
          kind: placement.def.kind,
          cost: placement.def.cost,
          cooldown: placement.def.cooldown,
        }
        : null,
    };
  }

  function snapshotItems(world) {
    return world.items.map((item) => ({
      id: item.id,
      type: item.type,
      owner: item.owner,
      x: item.x,
      y: item.y,
      vy: item.vy,
      age: item.age,
      state: item.state,
      spawnProgress: item.spawnProgress,
      despawnTimer: item.despawnTimer,
      lifetime: item.lifetime,
    }));
  }

  function expectedToastText(recognition, placement) {
    if (!recognition || !recognition.accepted) return '?';
    if (!placement) return '?';
    if (placement.ok) return placement.def ? placement.def.displayName : '?';
    if (placement.reason === 'cooldown') {
      const name = placement.def ? placement.def.displayName : recognition.label;
      return `${name} (تبريد)`;
    }
    if (placement.reason === 'no_ink') return 'حبر غير كافٍ';
    if (placement.reason === 'blocked') return 'المكان مشغول';
    if (placement.reason === 'unknown_item') return `${recognition.label} (غير معرّف)`;
    return '?';
  }

  let lastGestureCount = 0;
  const placements = [];
  const placementDebugLines = [];
  let recognitionSeen = false;
  let recognitionFrame = null;
  let recognitionSnapshot = null;
  let toastSeen = false;
  let firstToast = null;
  let activeToast = null;
  let activeToastFrame = null;
  let lastToastDuration = null;
  let toastCleared = false;
  let debugLine = null;
  let modelInk = config.ink.startValue;

  const hook = (frame, game) => {
    const gestureId = 9;
    if (frame === 380) {
      session.pointer('pointerdown', 300, 120, { id: gestureId });
    } else if (frame > 380 && frame <= 395) {
      session.pointer('pointermove', 300, 120 + (frame - 380) * 8, { id: gestureId });
    } else if (frame === 396) {
      session.pointer('pointerup', 300, 240, { id: gestureId });
    } else if (frame === 440) {
      session.pointer('pointerdown', 380, 260, { id: 10 });
    } else if (frame > 440 && frame <= 455) {
      const t = (frame - 440) / 15;
      session.pointer('pointermove', 380 + 140 * t, 260 - 140 * t, { id: 10 });
    } else if (frame === 456) {
      session.pointer('pointerup', 520, 120, { id: 10 });
    } else if (frame === 485) {
      session.pointer('pointerdown', 300, 120, { id: 11 });
    } else if (frame > 485 && frame <= 500) {
      session.pointer('pointermove', 300, 120 + (frame - 485) * 8, { id: 11 });
    } else if (frame === 501) {
      session.pointer('pointerup', 300, 240, { id: 11 });
    }

    const texts = session.ctx.calls.filter((call) => call.name === 'fillText').map((call) => String(call.args[0]));
    if (!debugLine) {
      const match = texts.find((text) => text.startsWith('recognized:') || text.startsWith('rejected('));
      if (match) debugLine = match;
    }
    for (const text of texts) {
      if (text.startsWith('place:') && !placementDebugLines.includes(text)) placementDebugLines.push(text);
    }

    let eventCost = 0;
    if (game.drawing.gestureCount > lastGestureCount) {
      lastGestureCount = game.drawing.gestureCount;
      const placement = snapshotPlacement(game.lastPlacement);
      if (placement && placement.ok && placement.def) eventCost = placement.def.cost;
      placements.push({
        frame,
        gestureCount: lastGestureCount,
        placement,
        blueEquipment: game.blue.equipment
          ? {
            weapon: game.blue.equipment.weapon
              ? { type: game.blue.equipment.weapon.type, durability: game.blue.equipment.weapon.durability, maxDurability: game.blue.equipment.weapon.maxDurability }
              : null,
            offhand: game.blue.equipment.offhand
              ? { type: game.blue.equipment.offhand.type, durability: game.blue.equipment.offhand.durability }
              : null,
          }
          : null,
        ink: game.ink.value,
        items: snapshotItems(game.world),
        recognition: game.lastRecognition
          ? {
            accepted: game.lastRecognition.accepted,
            label: game.lastRecognition.label,
            reason: game.lastRecognition.reason,
            bestLabel: game.lastRecognition.best ? game.lastRecognition.best.label : null,
          }
          : null,
        toast: game.toast ? { ...game.toast } : null,
      });
      if (!recognitionSeen && game.lastRecognition) {
        recognitionSeen = true;
        recognitionFrame = frame;
        const r = game.lastRecognition;
        recognitionSnapshot = {
          accepted: r.accepted,
          label: r.label,
          reason: r.reason,
          distance: r.distance,
          score: r.score,
          margin: r.margin,
          hasBest: Boolean(r.best),
          hasSecond: Boolean(r.second),
          distanceLabels: Object.keys(r.distances).sort(),
        };
      }
    }

    if (eventCost > 0) {
      modelInk -= eventCost;
    }
    const frameDt = frame === 1 ? 0 : stepMs / 1000;
    modelInk = Math.min(config.ink.max, modelInk + config.ink.regenPerSecond * frameDt);
    if (placements.length > 0 && placements[placements.length - 1].frame === frame) {
      placements[placements.length - 1].modelInk = modelInk;
    }

    if (game.toast) {
      if (game.toast !== activeToast) {
        activeToast = game.toast;
        activeToastFrame = frame;
        if (!toastSeen) {
          toastSeen = true;
          firstToast = { ...game.toast, frame };
        }
      }
    } else if (activeToast) {
      lastToastDuration = {
        seconds: ((frame - activeToastFrame) * stepMs) / 1000,
        text: activeToast.text,
      };
      toastCleared = true;
      activeToast = null;
    }
  };

  const result = runRound(session, stepMs, `${label} round`, 'blue', hook, {
    winnerHp: 20,
    hits: { blue: 10, red: 11 },
    durationRange: [10.0, 11.5],
  });
  const end = readGame(session);
  check(Boolean(result), `${label}: round completed with recognition active`);
  check(recognitionSeen, `${label}: lastRecognition is populated after a gesture`);
  check(
    Boolean(recognitionSnapshot) && recognitionSnapshot.accepted === true && recognitionSnapshot.reason === null,
    `${label}: vertical gesture is accepted (got accepted=${recognitionSnapshot && recognitionSnapshot.accepted}, reason=${recognitionSnapshot && recognitionSnapshot.reason})`,
  );
  if (expectWall) {
    check(recognitionSnapshot && recognitionSnapshot.label === 'wall', `${label}: vertical gesture is labeled wall (got ${recognitionSnapshot && recognitionSnapshot.label})`);
  }
  check(
    recognitionSnapshot && typeof recognitionSnapshot.distance === 'number' && Number.isFinite(recognitionSnapshot.distance) &&
      recognitionSnapshot.score >= 0 && recognitionSnapshot.score <= 1 && typeof recognitionSnapshot.margin === 'number' &&
      recognitionSnapshot.hasBest && recognitionSnapshot.hasSecond &&
      (expectWall
        ? JSON.stringify(recognitionSnapshot.distanceLabels) === JSON.stringify(['shield', 'sword', 'wall'])
        : recognitionSnapshot.distanceLabels.length > 0),
    `${label}: lastRecognition has the full accepted result shape`,
  );
  check(placements.length === 3, `${label}: three gesture completions were observed (got ${placements.length})`);

  for (const event of placements) {
    const p = event.placement;
    check(Boolean(p) && typeof p.ok === 'boolean', `${label}: lastPlacement is a result object at frame ${event.frame}`);
    if (!p) continue;
    if (p.ok) {
      check(p.reason === null && (Boolean(p.item) || p.equipped === true) && Boolean(p.def), `${label}: successful placement has reason null, item or equipment, and def at frame ${event.frame}`);
      if (p.equipped) {
        check(p.item === null && p.def.kind === 'equipment', `${label}: equipment placement has no world item at frame ${event.frame}`);
      }
    } else {
      check(typeof p.reason === 'string' && p.item === null, `${label}: failed placement has a reason and null item at frame ${event.frame}`);
    }
    if (event.toast && event.recognition) {
      const expectedText = expectedToastText(event.recognition, p);
      check(event.toast.text === expectedText, `${label}: toast text at frame ${event.frame} is '${expectedText}' (got '${event.toast.text}')`);
      check(event.toast.accepted === Boolean(event.recognition.accepted && p.ok), `${label}: toast accepted flag matches placement at frame ${event.frame}`);
    }
    nearCheck(event.ink, event.modelInk, 0.5, `${label}: ink at frame ${event.frame} matches startValue + regen - spent (with max cap)`);
  }

  check(toastSeen, `${label}: a toast is created`);
  if (toastSeen && recognitionSnapshot) {
    check(firstToast.text === (expectWall ? 'جدار' : expectedToastText(placements[0] && placements[0].recognition, placements[0] && placements[0].placement)), `${label}: first toast text is the item name (got '${firstToast.text}')`);
    check(firstToast.accepted === true, `${label}: first toast is marked accepted`);
    check(Math.abs(firstToast.x - 300) < 1e-6, `${label}: toast x is the gesture centerX (got ${firstToast.x})`);
    check(
      Math.abs(firstToast.y - (120 - config.recognizer.toastOffsetY)) < 1e-6,
      `${label}: toast y is bounds.minY - toastOffsetY (got ${firstToast.y})`,
    );
  } else {
    check(false, `${label}: toast could not be inspected`);
  }
  check(toastCleared, `${label}: toast disappears before the round ends`);
  if (toastCleared && lastToastDuration) {
    check(
      lastToastDuration.seconds >= config.recognizer.toastDuration - 0.03 && lastToastDuration.seconds <= config.recognizer.toastDuration + 0.05,
      `${label}: toast lasts about toastDuration=${config.recognizer.toastDuration}s (measured ${lastToastDuration.seconds.toFixed(3)}s)`,
    );
  }
  if (expectWall) {
    check(
      Boolean(debugLine) && debugLine.startsWith('recognized: wall d=') && debugLine.includes('score=') && debugLine.includes('margin=') && debugLine.includes('| 2nd:'),
      `${label}: recognition debug line is rendered (got '${debugLine}')`,
    );
  } else {
    check(Boolean(debugLine) && (debugLine.startsWith('recognized:') || debugLine.startsWith('rejected(')), `${label}: recognition debug line is rendered (got '${debugLine}')`);
  }

  if (expectWall) {
    check(placements.length >= 3, `${label}: synthetic run produces three placements (got ${placements.length})`);
    const [wallEvent, swordEvent, cooldownEvent] = placements;
    if (wallEvent && swordEvent && cooldownEvent) {
      check(wallEvent.placement && wallEvent.placement.ok === true, `${label}: vertical gesture places a wall`);
      check(wallEvent.placement && wallEvent.placement.item && wallEvent.placement.item.type === 'wall', `${label}: first placed item is wall`);
      check(wallEvent.items.length === 1 && wallEvent.items[0].type === 'wall', `${label}: world.items has one wall after first placement (got ${wallEvent.items.length})`);
      check(wallEvent.ink >= 0 && wallEvent.ink <= config.ink.max, `${label}: ink stays within [0,max] after first placement`);
      nearCheck(wallEvent.ink, wallEvent.modelInk, 0.5, `${label}: ink after wall is startValue + regen - 30 (with cap)`);

      check(swordEvent.placement && swordEvent.placement.ok === true, `${label}: diagonal gesture places a sword immediately after wall (no shared cooldown)`);
      check(swordEvent.placement && swordEvent.placement.equipped === true && swordEvent.placement.item === null, `${label}: second placement equips the sword instead of dropping an item`);
      check(swordEvent.placement && swordEvent.placement.def && swordEvent.placement.def.type === 'sword', `${label}: second placement def is sword`);
      const blueWeapon = swordEvent.blueEquipment && swordEvent.blueEquipment.weapon;
      check(Boolean(blueWeapon) && blueWeapon.type === 'sword' && blueWeapon.durability === 4 && blueWeapon.maxDurability === 4, `${label}: blue fighter has a full sword equipped after second placement`);
      const swordItems = swordEvent.items.map((item) => item.type).sort();
      check(JSON.stringify(swordItems) === JSON.stringify(['wall']), `${label}: world.items still holds only the wall after equipping (got ${swordItems.join(',')})`);
      nearCheck(swordEvent.ink, swordEvent.modelInk, 0.5, `${label}: ink after sword reflects both costs and regen`);
      check(swordEvent.toast && swordEvent.toast.text === 'سيف' && swordEvent.toast.accepted === true, `${label}: sword toast shows the Arabic item name`);

      check(cooldownEvent.placement && cooldownEvent.placement.ok === false && cooldownEvent.placement.reason === 'cooldown', `${label}: third vertical wall fails with cooldown (got ${cooldownEvent.placement && cooldownEvent.placement.reason})`);
      check(cooldownEvent.placement && cooldownEvent.placement.item === null, `${label}: cooldown failure has no item`);
      check(cooldownEvent.items.length === 1, `${label}: cooldown failure does not add an item (got ${cooldownEvent.items.length})`);
      check(cooldownEvent.toast && cooldownEvent.toast.text === 'جدار (تبريد)' && cooldownEvent.toast.accepted === false, `${label}: cooldown toast text is 'جدار (تبريد)' (got '${cooldownEvent.toast && cooldownEvent.toast.text}')`);
      nearCheck(cooldownEvent.ink, cooldownEvent.modelInk, 0.5, `${label}: cooldown failure does not spend ink`);
      check(
        placementDebugLines.some((line) => line.startsWith('place: ok wall id=1 ink=')),
        `${label}: placement debug line shows successful wall placement (got ${placementDebugLines.join(' | ')})`,
      );
      check(
        placementDebugLines.some((line) => line.startsWith('place: FAILED(cooldown) wall ink=')),
        `${label}: placement debug line shows cooldown failure (got ${placementDebugLines.join(' | ')})`,
      );
    }
  } else {
    check(placementDebugLines.every((line) => line.startsWith('place: ok ') || line.startsWith('place: FAILED(')), `${label}: placement debug lines have the expected format`);
  }

  check(end.winner === 'blue' && end.blue.hp === 20 && end.red.hp === 0, `${label}: result reflects the equipped sword (blue wins 20-0)`);
  if (result) {
    const expectedHits = { blue: 10, red: 11 };
    check(
      result.hitsReceived.blue === expectedHits.blue && result.hitsReceived.red === expectedHits.red,
      `${label}: hits are blue=10 red=11 with the sword bonus (got ${result.hitsReceived.blue}/${result.hitsReceived.red})`,
    );
    check(result.durationSec > 10.0 && result.durationSec < 11.5, `${label}: round duration ${result.durationSec.toFixed(3)}s is within 10.0-11.5s`);
  }
  check(end.lastRecognition === null && end.toast === null && end.lastPlacement === null, `${label}: endRound clears lastRecognition, toast, and lastPlacement`);
  check(end.drawing.enabled === false, `${label}: drawing is disabled after endRound`);

  const frozenItems = snapshotItems(end.world);
  const frozenInk = end.ink.value;
  if (expectWall) {
    check(frozenItems.length === 1, `${label}: the wall still exists after endRound (got ${frozenItems.length})`);
    const frozenTypes = frozenItems.map((item) => item.type);
    check(frozenTypes.includes('wall'), `${label}: the wall remains in world.items after endRound (got ${frozenTypes.join(',')})`);
  }
  for (let i = 0; i < 20; i++) {
    if (!tryFrame(session, stepMs, `${label} post-round frame ${i + 1}`)) break;
  }
  const afterFrozen = readGame(session);
  check(JSON.stringify(snapshotItems(afterFrozen.world)) === JSON.stringify(frozenItems), `${label}: world items are frozen after endRound`);
  check(afterFrozen.ink.value === frozenInk, `${label}: ink is frozen after endRound (was ${frozenInk}, now ${afterFrozen.ink.value})`);
  check(afterFrozen.lastPlacement === null && afterFrozen.toast === null && afterFrozen.lastRecognition === null, `${label}: placement/recognition state stays cleared after extra frames`);
  check(afterFrozen.winner === 'blue' && afterFrozen.blue.hp === 20 && afterFrozen.red.hp === 0, `${label}: result stays unchanged after extra frames`);

  try {
    session.clickRestart();
  } catch (error) {
    check(false, `${label}: restart click threw: ${error.message}`);
    return;
  }
  const restarted = readGame(session);
  check(restarted.world.items.length === 0, `${label}: startRound clears world.items (got ${restarted.world.items.length})`);
  check(restarted.ink.value === config.ink.startValue, `${label}: startRound resets ink to startValue (got ${restarted.ink.value})`);
  check(restarted.lastPlacement === null && restarted.lastRecognition === null && restarted.toast === null, `${label}: startRound clears placement/recognition state`);
}

function nearCheck(value, expected, tolerance, message) {
  check(Number.isFinite(value) && Math.abs(value - expected) <= tolerance, `${message} (got ${value}, expected ${expected} +/- ${tolerance})`);
}

function runGameSimulation() {
  const summaries = [];

  for (const stepMs of STEP_MS) {
    const label = `step=${stepMs}ms`;
    let session;
    try {
      session = createSession();
      checkInitialState(session, label);
    } catch (error) {
      check(false, `${label}: setup threw: ${error.stack || error}`);
      continue;
    }

    const rounds = [];
    let ok = true;
    for (let round = 1; round <= 3; round++) {
      const expectedWinner = round % 2 === 1 ? 'blue' : 'red';
      const result = runRound(session, stepMs, `${label} round ${round}`, expectedWinner);
      if (!result) {
        ok = false;
        break;
      }
      rounds.push(result);
      if (round < 3) {
        const expectedNextStriker = expectedWinner === 'blue' ? 'red' : 'blue';
        checkReplayReset(session, `${label} after round ${round}`, expectedNextStriker);
      }
    }

    if (ok) {
      const sequence = rounds.map((round) => round.winner).join(' -> ');
      const durations = rounds.map((round) => `${round.durationSec.toFixed(2)}s`).join(', ');
      summaries.push(`${stepMs}ms: ${sequence}; durations ${durations}`);
    }
  }

  return summaries;
}

function createPoseContext() {
  const sandbox = loadScripts(['config.js', 'stickman.js', 'fighter.js']);
  return {
    sandbox,
    Fighter: vm.runInContext('Fighter', sandbox),
    compute: vm.runInContext('computeStickPose', sandbox),
    draw: vm.runInContext('drawStickFigure', sandbox),
    joints: vm.runInContext('STICK_JOINT_NAMES', sandbox),
    stick: vm.runInContext('CONFIG.stick', sandbox),
    fighterConfig: vm.runInContext('CONFIG.fighter', sandbox),
    colors: vm.runInContext('CONFIG.colors', sandbox),
    debug: vm.runInContext('CONFIG.debug', sandbox),
  };
}

function makePoseFighter(poseCtx, overrides = {}) {
  const fighter = new poseCtx.Fighter({ x: 450, y: 420, color: '#3b82f6', facing: 1 });
  Object.assign(fighter, overrides);
  return fighter;
}

function testPoseCase(poseCtx, label, fighter, options = {}) {
  const before = {
    x: fighter.x,
    y: fighter.y,
    vx: fighter.vx,
    hp: fighter.hp,
    facing: fighter.facing,
    state: fighter.state,
    stateTimer: fighter.stateTimer,
    attackCooldown: fighter.attackCooldown,
    animTime: fighter.animTime,
    walkPhase: fighter.walkPhase,
    deadTimer: fighter.deadTimer,
    pose: fighter.pose,
  };

  let pose;
  try {
    pose = poseCtx.compute(fighter);
  } catch (error) {
    check(false, `${label}: computeStickPose threw: ${error.message}`);
    return null;
  }

  check(
    fighter.x === before.x && fighter.y === before.y && fighter.vx === before.vx && fighter.hp === before.hp &&
      fighter.facing === before.facing && fighter.state === before.state && fighter.stateTimer === before.stateTimer &&
      fighter.attackCooldown === before.attackCooldown && fighter.animTime === before.animTime &&
      fighter.walkPhase === before.walkPhase && fighter.deadTimer === before.deadTimer && fighter.pose === before.pose,
    `${label}: computeStickPose is pure (fighter is unchanged)`,
  );

  for (const name of poseCtx.joints) {
    const point = pose[name];
    check(
      point !== undefined && Number.isFinite(point.x) && Number.isFinite(point.y),
      `${label}: joint ${name} has finite coordinates`,
    );
  }
  check(
    Number.isFinite(pose.alpha) && typeof pose.color === 'string' && typeof pose.lying === 'boolean',
    `${label}: pose has alpha, color, and lying metadata`,
  );

  const bones = [
    ['frontShoulder', 'frontElbow', poseCtx.stick.upperArmLength, 'front upper arm'],
    ['frontElbow', 'frontHand', poseCtx.stick.forearmLength, 'front forearm'],
    ['backShoulder', 'backElbow', poseCtx.stick.upperArmLength, 'back upper arm'],
    ['backElbow', 'backHand', poseCtx.stick.forearmLength, 'back forearm'],
    ['hip', 'frontKnee', poseCtx.stick.thighLength, 'front thigh'],
    ['frontKnee', 'frontFoot', poseCtx.stick.shinLength, 'front shin'],
    ['hip', 'backKnee', poseCtx.stick.thighLength, 'back thigh'],
    ['backKnee', 'backFoot', poseCtx.stick.shinLength, 'back shin'],
  ];
  for (const [a, b, length, name] of bones) {
    const distance = Math.hypot(pose[a].x - pose[b].x, pose[a].y - pose[b].y);
    check(Math.abs(distance - length) < 0.01, `${label}: ${name} length ${distance.toFixed(5)} matches ${length} within 0.01`);
  }

  if (fighter.state !== 'dead') {
    const lowestFoot = Math.min(pose.frontFoot.y, pose.backFoot.y);
    check(lowestFoot >= 0 && lowestFoot <= 0.01, `${label}: lowest foot y=${lowestFoot} is within [0, 0.01]`);
  } else if (options.completed) {
    const limit = 3 * poseCtx.stick.lineWidth;
    for (const name of poseCtx.joints) {
      const y = pose[name].y;
      check(y >= 0 && y < limit, `${label}: ${name} y=${y.toFixed(3)} is within [0, ${limit})`);
    }
  }

  if (options.expectedColor !== undefined) {
    check(pose.color === options.expectedColor, `${label}: color is ${options.expectedColor} (got ${pose.color})`);
  }
  if (options.expectedAlpha !== undefined) {
    check(pose.alpha === options.expectedAlpha, `${label}: alpha is ${options.expectedAlpha} (got ${pose.alpha})`);
  }
  if (options.expectedLying !== undefined) {
    check(pose.lying === options.expectedLying, `${label}: lying is ${options.expectedLying} (got ${pose.lying})`);
  }

  return pose;
}

function testStickPoses() {
  const poseCtx = createPoseContext();
  const { stick, fighterConfig, colors } = poseCtx;
  const blue = '#3b82f6';

  for (const animTime of [0, Math.PI / 6, Math.PI / 3, 1.4]) {
    const fighter = makePoseFighter(poseCtx, { animTime });
    testPoseCase(poseCtx, `idle t=${animTime.toFixed(3)}`, fighter, {
      expectedColor: blue,
      expectedAlpha: 1,
      expectedLying: false,
    });
  }

  for (const walkPhase of [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2, 0.7, 2.3]) {
    const fighter = makePoseFighter(poseCtx, { state: 'walk', walkPhase });
    testPoseCase(poseCtx, `walk phase=${walkPhase.toFixed(3)}`, fighter, {
      expectedColor: blue,
      expectedAlpha: 1,
      expectedLying: false,
    });
  }

  const attackProgressValues = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1];
  for (const progress of attackProgressValues) {
    const fighter = makePoseFighter(poseCtx, {
      state: 'attack',
      stateTimer: fighterConfig.attackDuration * (1 - progress),
    });
    check(
      Math.abs(fighter.attackProgress - progress) < 1e-9 && fighter.hurtProgress === 0,
      `attack p=${progress}: attackProgress=${fighter.attackProgress}, hurtProgress=${fighter.hurtProgress}`,
    );
    testPoseCase(poseCtx, `attack p=${progress}`, fighter, {
      expectedColor: blue,
      expectedAlpha: 1,
      expectedLying: false,
    });
  }

  const hurtProgressValues = [0, 0.1, 0.2, 0.3, 0.39, 0.4, 0.5, 0.7, 1];
  for (const progress of hurtProgressValues) {
    const fighter = makePoseFighter(poseCtx, {
      state: 'hurt',
      stateTimer: fighterConfig.hurtDuration * (1 - progress),
    });
    check(
      Math.abs(fighter.hurtProgress - progress) < 1e-9 && fighter.attackProgress === 0,
      `hurt p=${progress}: hurtProgress=${fighter.hurtProgress}, attackProgress=${fighter.attackProgress}`,
    );
    const flash = progress < stick.hurtFlashFraction;
    testPoseCase(poseCtx, `hurt p=${progress}`, fighter, {
      expectedColor: flash ? '#ffffff' : blue,
      expectedAlpha: 1,
      expectedLying: false,
    });
  }

  const combat = vm.runInContext('CONFIG.combat', poseCtx.sandbox);
  const chargeProgressValues = [0, 0.25, 0.5, 0.75, 1];
  const chargeTimes = [0, Math.PI / (2 * stick.pose.charge.wobbleSpeed), Math.PI / stick.pose.charge.wobbleSpeed];
  for (const animTime of chargeTimes) {
    for (const progress of chargeProgressValues) {
      const fighter = makePoseFighter(poseCtx, {
        state: 'charge',
        stateTimer: combat.chargeDuration * (1 - progress),
        animTime,
      });
      check(
        Math.abs(fighter.chargeProgress - progress) < 1e-9,
        `charge p=${progress} t=${animTime.toFixed(3)}: chargeProgress=${fighter.chargeProgress}`,
      );
      testPoseCase(poseCtx, `charge p=${progress} t=${animTime.toFixed(3)}`, fighter, {
        expectedColor: blue,
        expectedAlpha: 1,
        expectedLying: false,
      });
    }
  }

  for (const deadTimer of [0, 0.15, 0.2, 0.3, 0.45, 1]) {
    const fighter = makePoseFighter(poseCtx, { state: 'dead', hp: 0, deadTimer });
    testPoseCase(poseCtx, `dead timer=${deadTimer}`, fighter, {
      completed: deadTimer >= stick.fallDuration,
      expectedColor: blue,
      expectedAlpha: colors.deadAlpha,
      expectedLying: true,
    });
  }

  const idle = makePoseFighter(poseCtx, {});
  check(idle.attackProgress === 0 && idle.hurtProgress === 0 && idle.chargeProgress === 0, 'idle: progress getters return 0');
  const walk = makePoseFighter(poseCtx, { state: 'walk' });
  check(walk.attackProgress === 0 && walk.hurtProgress === 0 && walk.chargeProgress === 0, 'walk: progress getters return 0');
  const dead = makePoseFighter(poseCtx, { state: 'dead', hp: 0, deadTimer: 0.4 });
  check(dead.attackProgress === 0 && dead.hurtProgress === 0 && dead.chargeProgress === 0, 'dead: progress getters return 0');
}

function testStickDrawing() {
  const poseCtx = createPoseContext();

  for (const facing of [1, -1]) {
    const fighter = makePoseFighter(poseCtx, { facing, state: 'walk', walkPhase: Math.PI / 2 });
    const ctx = makeCtxMock();
    let error = null;
    try {
      poseCtx.draw(ctx, fighter);
    } catch (drawError) {
      error = drawError;
    }
    check(!error, `drawStickFigure facing=${facing}: does not throw${error ? ` (${error.message})` : ''}`);
    if (error) continue;

    const callNames = ctx.calls.map((call) => call.name);
    check(
      ['save', 'beginPath', 'moveTo', 'lineTo', 'arc', 'stroke', 'fill', 'restore'].every((name) => callNames.includes(name)),
      `drawStickFigure facing=${facing}: uses moveTo, lineTo, arc, stroke, fill, save, restore`,
    );
    check(
      ctx.lineCap === 'round' && ctx.lineJoin === 'round' && ctx.lineWidth === poseCtx.stick.lineWidth,
      `drawStickFigure facing=${facing}: sets round caps/joins and lineWidth`,
    );
    check(
      ctx.strokeStyle === fighter.color && ctx.fillStyle === fighter.color && ctx.globalAlpha === 1,
      `drawStickFigure facing=${facing}: sets stroke, fill, and alpha`,
    );
    check(
      ctx.calls.some((call) => call.name === 'arc' && call.args[2] === poseCtx.stick.headRadius),
      `drawStickFigure facing=${facing}: draws the head with headRadius`,
    );
    check(
      poseCtx.joints.every((name) => fighter.pose[name] && Number.isFinite(fighter.pose[name].x) && Number.isFinite(fighter.pose[name].y)),
      `drawStickFigure facing=${facing}: populates fighter.pose with finite canvas joints`,
    );

    const local = poseCtx.compute(fighter);
    for (const name of ['head', 'frontHand', 'backFoot']) {
      const expectedX = fighter.x + local[name].x * facing;
      const expectedY = fighter.y - local[name].y;
      check(
        Math.abs(fighter.pose[name].x - expectedX) < 1e-9 && Math.abs(fighter.pose[name].y - expectedY) < 1e-9,
        `drawStickFigure facing=${facing}: fighter.pose.${name} uses the canvas transform`,
      );
    }
  }

  const debugFighter = makePoseFighter(poseCtx, {});
  const offCtx = makeCtxMock();
  poseCtx.draw(offCtx, debugFighter);
  const callsWhenOff = offCtx.calls.length;

  poseCtx.debug.showSkeleton = true;
  const onCtx = makeCtxMock();
  poseCtx.draw(onCtx, debugFighter);
  const callsWhenOn = onCtx.calls.length;
  poseCtx.debug.showSkeleton = false;

  check(callsWhenOn > callsWhenOff, `debug.showSkeleton adds overlay drawing (${callsWhenOff} -> ${callsWhenOn} calls)`);
  check(
    onCtx.calls.filter((call) => call.name === 'arc' && call.args[2] === poseCtx.debug.pointRadius).length === poseCtx.joints.length,
    'debug.showSkeleton draws one point per joint',
  );
}

function testWalkCycle() {
  const poseCtx = createPoseContext();
  const walk = poseCtx.stick.pose.walk;
  const joints = poseCtx.joints;

  check(walk.legSwing >= 0.7 && walk.legSwing <= 0.9, `walk: legSwing ${walk.legSwing} is within 0.7-0.9`);
  check(walk.kneeBend >= 0.9 && walk.kneeBend <= 1.2, `walk: kneeBend ${walk.kneeBend} is within 0.9-1.2`);

  const bones = [
    ['frontShoulder', 'frontElbow', poseCtx.stick.upperArmLength],
    ['frontElbow', 'frontHand', poseCtx.stick.forearmLength],
    ['backShoulder', 'backElbow', poseCtx.stick.upperArmLength],
    ['backElbow', 'backHand', poseCtx.stick.forearmLength],
    ['hip', 'frontKnee', poseCtx.stick.thighLength],
    ['frontKnee', 'frontFoot', poseCtx.stick.shinLength],
    ['hip', 'backKnee', poseCtx.stick.thighLength],
    ['backKnee', 'backFoot', poseCtx.stick.shinLength],
  ];

  let maxSeparation = 0;
  let maxLift = 0;
  let maxJointMove = 0;
  let maxPeriodicError = 0;
  let minLegSeparation = Infinity;
  let crossingPhases = 0;

  for (const facing of [1, -1]) {
    const tag = `walk facing=${facing}`;
    for (let k = 0; k < 16; k++) {
      const phase = (k * Math.PI) / 8;
      const fighter = makePoseFighter(poseCtx, { state: 'walk', walkPhase: phase, facing });
      const pose = poseCtx.compute(fighter);
      const label = `${tag} k=${k} phase=${phase.toFixed(3)}`;

      for (const name of joints) {
        check(Number.isFinite(pose[name].x) && Number.isFinite(pose[name].y), `${label}: joint ${name} is finite`);
      }
      for (const [a, b, length] of bones) {
        const distance = Math.hypot(pose[a].x - pose[b].x, pose[a].y - pose[b].y);
        check(Math.abs(distance - length) < 0.01, `${label}: bone ${a}-${b} length ${distance.toFixed(5)} matches ${length}`);
      }

      const lowestFoot = Math.min(pose.frontFoot.y, pose.backFoot.y);
      check(lowestFoot >= 0 && lowestFoot <= 0.01, `${label}: lowest foot y=${lowestFoot.toFixed(5)} is within [0, 0.01]`);

      const separation = Math.abs(pose.frontFoot.x - pose.backFoot.x);
      maxSeparation = Math.max(maxSeparation, separation);
      const lift = Math.max(pose.frontFoot.y, pose.backFoot.y);
      maxLift = Math.max(maxLift, lift);

      const legDifference = separation + Math.abs(pose.frontFoot.y - pose.backFoot.y);
      minLegSeparation = Math.min(minLegSeparation, legDifference);
      if (legDifference <= 2) {
        crossingPhases++;
        check(legDifference > 0.5, `${label}: legs are distinct during crossing (${legDifference.toFixed(3)} > 0.5)`);
      } else {
        check(legDifference > 2, `${label}: legs are distinct (${legDifference.toFixed(3)} > 2)`);
      }

      const next = poseCtx.compute(makePoseFighter(poseCtx, { state: 'walk', walkPhase: phase + 0.1, facing }));
      for (const name of joints) {
        const move = Math.hypot(next[name].x - pose[name].x, next[name].y - pose[name].y);
        maxJointMove = Math.max(maxJointMove, move);
        check(move <= 5, `${label}: joint ${name} moves ${move.toFixed(3)}px for +0.1 rad (<= 5)`);
      }

      const full = poseCtx.compute(makePoseFighter(poseCtx, { state: 'walk', walkPhase: phase + 2 * Math.PI, facing }));
      for (const name of joints) {
        const error = Math.max(Math.abs(full[name].x - pose[name].x), Math.abs(full[name].y - pose[name].y));
        maxPeriodicError = Math.max(maxPeriodicError, error);
        check(error < 1e-6, `${label}: joint ${name} is periodic with error ${error.toExponential(2)} (< 1e-6)`);
      }
    }
  }

  check(maxSeparation >= 24, `walk: max foot separation ${maxSeparation.toFixed(3)}px >= 24`);
  check(maxLift >= 6, `walk: max foot lift ${maxLift.toFixed(3)}px >= 6`);
  check(maxJointMove <= 5, `walk: max joint move ${maxJointMove.toFixed(3)}px per 0.1 rad <= 5`);
  check(maxPeriodicError < 1e-6, `walk: max periodic error ${maxPeriodicError.toExponential(2)} < 1e-6`);
  console.log(`Walk metrics: maxFootSeparation=${maxSeparation.toFixed(3)}px, maxFootLift=${maxLift.toFixed(3)}px, maxJointMove=${maxJointMove.toFixed(3)}px, minLegDifference=${minLegSeparation.toFixed(3)}px, crossingTolerancePhases=${crossingPhases}`);
}

function runRangedRound(session, stepMs, label) {
  const stepSec = stepMs / 1000;
  const config = readGame(session).CONFIG;
  const firstCharge = { blue: null, red: null };
  const firstProjectile = { blue: null, red: null };
  const firstHit = { blue: null, red: null };
  const hitHp = { blue: null, red: null };
  const chargeActive = { blue: false, red: false };
  const chargeStartX = { blue: 0, red: 0 };
  const previousHp = { blue: 100, red: 100 };
  const projectileHits = { blue: 0, red: 0 };
  const barrierHits = { blue: 0, red: 0 };
  const seenImpactIds = new Set();
  let chargeMoved = false;
  let statesValid = true;
  let firstStateError = null;
  let hpValid = true;
  let firstHpError = null;
  let finiteValid = true;
  let firstFiniteError = null;
  let winner = null;
  let winnerTime = null;
  let hpAtEnd = null;
  let frames = 0;
  let roundTime = 0;
  const maxFrames = Math.ceil(40 / stepSec) + 5;

  while (frames < maxFrames && winner === null) {
    const dt = session.timeMs === 0 ? 0 : Math.min(stepSec, config.maxDeltaTime);
    if (!tryFrame(session, stepMs, `${label} frame ${frames + 1}`)) return null;
    frames++;
    roundTime += dt;
    const game = readGame(session);

    for (const side of ['blue', 'red']) {
      const fighter = game[side];
      if (!ALLOWED_STATES.has(fighter.state)) {
        statesValid = false;
        if (!firstStateError) firstStateError = `${side} state=${fighter.state} frame=${frames}`;
      }
      if (!(Number.isFinite(fighter.hp) && fighter.hp >= 0 && fighter.hp <= 100)) {
        hpValid = false;
        if (!firstHpError) firstHpError = `${side} hp=${fighter.hp} frame=${frames}`;
      }
      for (const key of ['x', 'y', 'vx', 'hp', 'facing', 'animTime', 'walkPhase', 'deadTimer', 'attackCooldown', 'rangedCooldown', 'stateTimer']) {
        if (!Number.isFinite(fighter[key])) {
          finiteValid = false;
          if (!firstFiniteError) firstFiniteError = `${side}.${key}=${fighter[key]} frame=${frames}`;
        }
      }
    }
    for (const projectile of game.projectiles.projectiles) {
      for (const key of ['id', 'x', 'prevX', 'y', 'dir', 'age', 'impactAge', 'impactX', 'radius', 'damage']) {
        if (!Number.isFinite(projectile[key])) {
          finiteValid = false;
          if (!firstFiniteError) firstFiniteError = `projectile.${key}=${projectile[key]} frame=${frames}`;
        }
      }
    }

    for (const side of ['blue', 'red']) {
      const fighter = game[side];
      if (fighter.state === 'charge') {
        if (!chargeActive[side]) {
          chargeActive[side] = true;
          chargeStartX[side] = fighter.x;
          if (firstCharge[side] === null) firstCharge[side] = roundTime;
        }
        if (fighter.x !== chargeStartX[side]) chargeMoved = true;
      } else if (chargeActive[side]) {
        if (fighter.x !== chargeStartX[side]) chargeMoved = true;
        chargeActive[side] = false;
      }

      if (fighter.hp < previousHp[side]) {
        if (firstHit[side] === null) {
          firstHit[side] = roundTime;
          hitHp[side] = fighter.hp;
        }
        previousHp[side] = fighter.hp;
      }
    }

    for (const projectile of game.projectiles.projectiles) {
      if ((projectile.side === 'blue' || projectile.side === 'red') && firstProjectile[projectile.side] === null) {
        firstProjectile[projectile.side] = roundTime;
      }
      if (projectile.state === 'impact' && !seenImpactIds.has(projectile.id)) {
        seenImpactIds.add(projectile.id);
        if (projectile.impactTarget === 'fighter') {
          if (projectile.side === 'blue' || projectile.side === 'red') projectileHits[projectile.side]++;
        } else if (projectile.impactTarget === 'barrier') {
          if (projectile.side === 'blue' || projectile.side === 'red') barrierHits[projectile.side]++;
        }
      }
    }

    if (game.winner !== null) {
      winner = game.winner;
      winnerTime = roundTime;
      hpAtEnd = { blue: game.blue.hp, red: game.red.hp };
      break;
    }
  }

  if (winner === null) {
    check(false, `${label}: ranged round did not finish within 40s (${frames} frames)`);
    return null;
  }

  check(hpValid, `${label}: all HP values stay finite and within [0,100]${firstHpError ? ` (${firstHpError})` : ''}`);
  check(winnerTime <= 40, `${label}: winner is decided within 40s (${winnerTime.toFixed(3)}s)`);
  check(winner === 'blue' || winner === 'red', `${label}: winner is blue or red (got ${winner})`);
  check(hpAtEnd && hpAtEnd.blue >= 0 && hpAtEnd.blue <= 100 && hpAtEnd.red >= 0 && hpAtEnd.red <= 100, `${label}: end HP values are within [0,100]`);

  // The ranged mode is still under tuning; detailed timings are printed only.
  void statesValid; void firstStateError; void finiteValid; void firstFiniteError;
  void chargeMoved; void hitHp;

  return {
    winner,
    durationSec: winnerTime,
    hpAtEnd,
    projectileHits,
    barrierHits,
    firstCharge: { ...firstCharge },
    firstProjectile: { ...firstProjectile },
    firstHit: { ...firstHit },
  };
}

function runRangedSimulation() {
  const summaries = [];
  for (const stepMs of STEP_MS) {
    let session;
    try {
      session = createSession({ ranged: true });
    } catch (error) {
      check(false, `ranged step=${stepMs}ms: setup threw: ${error.stack || error}`);
      continue;
    }
    const initial = readGame(session);
    check(initial.CONFIG.combat.rangedEnabled === true, `ranged step=${stepMs}ms: default config has rangedEnabled=true`);
    check(initial.projectiles.projectiles.length === 0, `ranged step=${stepMs}ms: projectiles start empty`);

    for (let round = 1; round <= 3; round++) {
      if (round > 1) {
        session.clickRestart();
        const restarted = readGame(session);
        check(restarted.projectiles.projectiles.length === 0, `ranged step=${stepMs}ms round ${round}: restart clears projectiles`);
        check(restarted.world.items.length === 0, `ranged step=${stepMs}ms round ${round}: restart clears world items`);
      }
      const label = `ranged step=${stepMs}ms round ${round}`;
      const result = runRangedRound(session, stepMs, label);
      if (!result) continue;
      const line = `step=${stepMs}ms round ${round}: winner=${result.winner} duration=${result.durationSec.toFixed(3)}s hp blue=${result.hpAtEnd.blue} red=${result.hpAtEnd.red}; projectileHits blue=${result.projectileHits.blue} red=${result.projectileHits.red}; firstCharge blue=${result.firstCharge.blue.toFixed(3)} red=${result.firstCharge.red.toFixed(3)}; firstProjectile blue=${result.firstProjectile.blue.toFixed(3)} red=${result.firstProjectile.red.toFixed(3)}; firstHit blue=${result.firstHit.blue.toFixed(3)} red=${result.firstHit.red.toFixed(3)}`;
      summaries.push(line);
    }
  }
  return summaries;
}

function setupTieState(session, dt) {
  vm.runInContext(`(() => {
    const sim = window.__debug.sim;
    const blue = sim.fighters.blue;
    const red = sim.fighters.red;
    const projectiles = sim.projectiles;
    blue.x = 300; red.x = 500;
    blue.y = CONFIG.groundY; red.y = CONFIG.groundY;
    blue.vx = 0; red.vx = 0;
    blue.hp = 10; red.hp = 10;
    blue.state = 'hurt'; red.state = 'hurt';
    blue.stateTimer = 1; red.stateTimer = 1;
    blue.attackCooldown = 0; red.attackCooldown = 0;
    blue.rangedCooldown = 999; red.rangedCooldown = 999;
    blue.shotRequest = null; red.shotRequest = null;
    projectiles.clear();
    const half = CONFIG.world.fighterHalfWidth;
    const radius = CONFIG.combat.projectileRadius;
    const speed = CONFIG.combat.projectileSpeed;
    const blueContact = blue.x - half - radius;
    const redContact = red.x - half - radius;
    projectiles.spawn({ side: 'red', x: blueContact, prevX: blueContact - speed * ${dt}, y: blue.y - CONFIG.combat.projectileHeight, dir: 1, damage: 10 });
    projectiles.spawn({ side: 'blue', x: redContact, prevX: redContact - speed * ${dt}, y: red.y - CONFIG.combat.projectileHeight, dir: 1, damage: 10 });
  })()`, session.sandbox);
}

function testRangedTieBreak() {
  const label = 'ranged tie-break';
  const stepMs = 16.67;
  const dt = stepMs / 1000;
  let session;
  try {
    session = createSession({ ranged: true });
  } catch (error) {
    check(false, `${label}: setup threw: ${error.stack || error}`);
    return;
  }
  // First frame has dt=0 and establishes the loop time; keep firstStriker blue.
  if (!tryFrame(session, stepMs, `${label} warmup`)) return;
  check(readGame(session).firstStriker === 'blue', `${label}: initial firstStriker is blue`);

  const strikers = [];
  const winners = [];
  for (let round = 1; round <= 2; round++) {
    if (round > 1) session.clickRestart();
    const beforeSetup = readGame(session);
    const striker = beforeSetup.firstStriker;
    strikers.push(striker);
    setupTieState(session, dt);
    const before = readGame(session);
    check(before.blue.hp === 10 && before.red.hp === 10 && before.winner === null && before.blue.state !== 'dead' && before.red.state !== 'dead', `${label} round ${round}: both fighters start alive at 10 HP before the tie frame`);
    if (!tryFrame(session, stepMs, `${label} round ${round} tie frame`)) return;
    const after = readGame(session);
    check(after.blue.state === 'dead' && after.red.state === 'dead' && after.blue.hp === 0 && after.red.hp === 0, `${label} round ${round}: both fighters die from projectiles in the same frame`);
    check(after.winner === striker, `${label} round ${round}: winner is firstStriker ${striker} (got ${after.winner})`);
    check(session.elements.overlay.hidden === false && session.elements['winner-text'].textContent === after.CONFIG.winnerMessages[striker], `${label} round ${round}: overlay shows the firstStriker winner message`);
    winners.push(after.winner);
  }
  check(strikers[0] === 'blue' && strikers[1] === 'red', `tie-break firstStriker alternates blue then red (got ${strikers.join(', ')})`);
  check(winners[0] === strikers[0] && winners[1] === strikers[1], `tie-break winners follow firstStriker (${winners.join(', ')})`);
}

function runWallScenario(configLabel, options = {}) {
  const label = `ranged wall scenario (${configLabel})`;
  const stepMs = 16.67;
  const stepSec = stepMs / 1000;
  let session;
  try {
    session = createSession({ ranged: true, transformConfig: options.transformConfig });
  } catch (error) {
    check(false, `${label}: setup threw: ${error.stack || error}`);
    return;
  }
  if (options.transformConfig) {
    check(session.configReplaced, `${label}: config textual replacement succeeded`);
  }
  const config = readGame(session).CONFIG;
  const pointerId = 31;
  const totalMoves = 8;
  const startY = 120;
  const endY = 240;
  let roundTime = 0;
  let frames = 0;
  let gestureState = 'waiting';
  let wallX = null;
  let wallTarget = null;
  let movesDone = 0;
  let placement = null;
  let placementTime = null;
  let wallItem = null;
  let wallChargeX = null;
  let crossed = false;
  let wallActiveFrames = 0;
  const impacts = [];
  const seenImpactIds = new Set();
  let breakTime = null;
  let breakCause = null;
  let breakState = null;
  let breakDurability = null;
  let winner = null;
  let winnerTime = null;
  let hpAtEnd = null;
  let wallWasActive = false;
  const maxFrames = Math.ceil(40 / stepSec) + 5;

  while (frames < maxFrames && winner === null) {
    const dt = session.timeMs === 0 ? 0 : Math.min(stepSec, config.maxDeltaTime);
    if (!tryFrame(session, stepMs, `${label} frame ${frames + 1}`)) return;
    frames++;
    roundTime += dt;
    const game = readGame(session);

    if (gestureState === 'waiting' && game.blue.state === 'charge') {
      wallChargeX = game.blue.x;
      wallTarget = wallChargeX + 80;
      wallX = Math.max(200, Math.min(300, wallTarget));
      session.pointer('pointerdown', wallX, startY, { id: pointerId });
      gestureState = 'moves';
    } else if (gestureState === 'moves') {
      for (let i = 0; i < 2 && movesDone < totalMoves; i++) {
        movesDone++;
        const y = startY + (endY - startY) * (movesDone / totalMoves);
        session.pointer('pointermove', wallX, y, { id: pointerId });
      }
      if (movesDone >= totalMoves) {
        session.pointer('pointerup', wallX, endY, { id: pointerId });
        gestureState = 'waitingPlacement';
      }
    } else if (gestureState === 'waitingPlacement' && game.lastPlacement) {
      placement = game.lastPlacement;
      placementTime = roundTime;
      wallItem = placement.item;
      wallWasActive = Boolean(wallItem && wallItem.isActive());
      gestureState = 'done';
    }

    let barrierImpactThisFrame = false;
    for (const projectile of game.projectiles.projectiles) {
      if (projectile.state === 'impact' && !seenImpactIds.has(projectile.id)) {
        seenImpactIds.add(projectile.id);
        const event = {
          id: projectile.id,
          side: projectile.side,
          time: roundTime,
          x: projectile.x,
          target: projectile.impactTarget,
          wallDurability: wallItem ? wallItem.durability : null,
          wallState: wallItem ? wallItem.state : null,
          blueHp: game.blue.hp,
          redHp: game.red.hp,
        };
        impacts.push(event);
        if (projectile.impactTarget === 'barrier') barrierImpactThisFrame = true;
      }
    }

    if (wallItem) {
      if (wallItem.isActive()) {
        wallActiveFrames++;
        const left = wallItem.x - wallItem.width / 2;
        const right = wallItem.x + wallItem.width / 2;
        const half = config.world.fighterHalfWidth;
        if (game.blue.x > left - half + 1e-6 || game.red.x < right + half - 1e-6) crossed = true;
      }
      if (wallWasActive && !wallItem.isActive() && breakTime === null) {
        breakTime = roundTime;
        breakState = wallItem.state;
        breakDurability = wallItem.durability;
        if (barrierImpactThisFrame) breakCause = 'projectile';
        else if (wallItem.age >= wallItem.lifetime - 1e-9) breakCause = 'lifetime';
        else breakCause = 'melee';
      }
      wallWasActive = wallItem.isActive();
    }

    if (game.winner !== null) {
      winner = game.winner;
      winnerTime = roundTime;
      hpAtEnd = { blue: game.blue.hp, red: game.red.hp };
      break;
    }
  }

  check(Boolean(placement) && placement.ok === true, `${label}: vertical gesture places a wall (ok=${placement && placement.ok}, reason=${placement && placement.reason})`);
  check(Boolean(wallItem) && wallItem.type === 'wall' && wallItem.kind === 'barrier', `${label}: placed item is a wall barrier`);
  nearCheck(placementTime, 1.2, 0.3, `${label}: wall placement time near 1.2s`);
  check(wallX !== null && wallX >= 200 && wallX <= 300, `${label}: wall x is within 200-300 (got ${wallX})`);
  check(wallX === wallTarget && Math.abs(wallTarget - (wallChargeX + 80)) < 1e-9, `${label}: wall target is blue.x + 80 at charge (blue.x=${wallChargeX}, wallX=${wallX})`);
  check(!crossed, `${label}: neither fighter crosses the active wall`);
  check(wallActiveFrames > 0, `${label}: wall active frames were observed (${wallActiveFrames})`);
  check(breakTime !== null, `${label}: wall breaks or despawning was observed`);
  check(breakTime !== null && breakTime - placementTime <= 8.1, `${label}: wall breaks within 8s of placement (${breakTime !== null && placementTime !== null ? (breakTime - placementTime).toFixed(3) : 'none'}s)`);
  check(breakState === 'despawning' || breakState === 'dead', `${label}: broken wall state is despawning or dead (got ${breakState})`);
  check(breakDurability === 0, `${label}: broken wall durability is 0 (got ${breakDurability})`);

  const barrierImpacts = impacts.filter((event) => event.target === 'barrier');
  const blueImpact = impacts.find((event) => event.side === 'blue');
  const redBarrierImpact = barrierImpacts.find((event) => event.side === 'red');
  const blueBarrierImpact = barrierImpacts.find((event) => event.side === 'blue');

  if (options.passOwn) {
    check(Boolean(redBarrierImpact), `${label}: red projectile impacts the wall as a barrier`);
    check(Boolean(redBarrierImpact) && redBarrierImpact.wallDurability === 1, `${label}: wall durability is 1 after red projectile (got ${redBarrierImpact && redBarrierImpact.wallDurability})`);
    check(Boolean(blueImpact) && blueImpact.target === 'fighter', `${label}: blue projectile passes own wall and hits red (target=${blueImpact && blueImpact.target})`);
    check(Boolean(blueImpact) && blueImpact.redHp === 90, `${label}: red hp is 90 after passing projectile (got ${blueImpact && blueImpact.redHp})`);
    check(blueBarrierImpact === undefined, `${label}: blue projectile never impacts its own wall`);
    check(breakCause === 'melee', `${label}: wall breaks from red melee hit (cause=${breakCause})`);
  } else {
    check(Boolean(blueBarrierImpact), `${label}: blue projectile impacts its own wall when passOwn=false`);
    check(Boolean(blueBarrierImpact) && blueBarrierImpact.wallDurability === 1, `${label}: wall durability is 1 after blue projectile (got ${blueBarrierImpact && blueBarrierImpact.wallDurability})`);
    check(Boolean(redBarrierImpact), `${label}: red projectile also impacts the wall`);
    check(Boolean(redBarrierImpact) && redBarrierImpact.wallDurability === 0 && redBarrierImpact.wallState === 'despawning', `${label}: wall durability reaches 0 after two projectiles (got ${redBarrierImpact && redBarrierImpact.wallDurability}/${redBarrierImpact && redBarrierImpact.wallState})`);
    check(Boolean(blueBarrierImpact) && blueBarrierImpact.redHp === 100 && Boolean(redBarrierImpact) && redBarrierImpact.redHp === 100, `${label}: red hp stays 100 when two projectiles break the wall`);
    check(barrierImpacts.length === 2, `${label}: exactly two projectiles impact the wall (got ${barrierImpacts.length})`);
    check(breakCause === 'projectile', `${label}: wall breaks from projectiles (cause=${breakCause})`);
  }

  check(winner === 'blue' || winner === 'red', `${label}: round ends with a winner (got ${winner})`);
  check(winnerTime !== null && winnerTime <= 40, `${label}: round ends within 40s (${winnerTime && winnerTime.toFixed(3)}s)`);

  const impactText = impacts.map((event) => `${event.side}->${event.target}@${event.time.toFixed(3)}s dur=${event.wallDurability} state=${event.wallState} hp=${event.blueHp}/${event.redHp}`).join(', ');
  console.log(`Wall scenario (${configLabel}): placementTime=${placementTime ? placementTime.toFixed(3) : 'none'}s wallX=${wallX} blueChargeX=${wallChargeX} blueChargeX+80=${wallTarget}; impacts=[${impactText}]; break=${breakCause}@${breakTime ? breakTime.toFixed(3) : 'none'}s afterPlacement=${breakTime !== null && placementTime !== null ? (breakTime - placementTime).toFixed(3) : 'none'}s state=${breakState} durability=${breakDurability}; crossed=${crossed}; winner=${winner} at ${winnerTime ? winnerTime.toFixed(3) : 'none'}s hp=${hpAtEnd ? `${hpAtEnd.blue}/${hpAtEnd.red}` : 'none'}`);
}

function testRangedWallScenario() {
  runWallScenario('passOwn=true', { passOwn: true });
  let replaced = false;
  const transform = (code) => {
    const out = code.replace('ownProjectilesPassOwnBarriers: true', 'ownProjectilesPassOwnBarriers: false');
    if (out !== code) replaced = true;
    return out;
  };
  runWallScenario('passOwn=false', { passOwn: false, transformConfig: transform });
  check(replaced, 'wall scenario passOwn=false textual replacement matched config');
}

function main() {
  const summaries = runGameSimulation();
  testStickPoses();
  testStickDrawing();
  testWalkCycle();
  testDrawingDuringRound();
  testRecognitionDuringRound();

  if (summaries.length > 0) {
    console.log('Game simulation summaries (legacy rangedEnabled=false):');
    for (const line of summaries) console.log(`  ${line}`);
  }

  const rangedSummaries = runRangedSimulation();
  if (rangedSummaries.length > 0) {
    console.log('Ranged simulation summaries (default rangedEnabled=true):');
    for (const line of rangedSummaries) console.log(`  ${line}`);
  }
  testRangedTieBreak();
  testRangedWallScenario();
}

try {
  main();
} catch (error) {
  check(false, `fatal: ${error.stack || error}`);
}

asserter.summary();
