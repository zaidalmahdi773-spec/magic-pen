// Every tuning, layout, and color constant lives here.
const CONFIG = Object.freeze({
  canvas: {
    width: 900,
    height: 450,
    background: '#ffffff',
    ground: '#000000',
    groundLine: '#000000',
    groundLineHeight: 3,
  },
  groundY: 380,
  maxDeltaTime: 0.05, // Seconds; caps dt after a slow frame or a hidden tab.
  sim: {
    seed: 1,
    fixedStep: null, // null: one variable step per frame; number: fixed step in seconds.
    maxFrameTime: 0.25, // Seconds; caps frame dt accumulated by FixedStepper.
    maxStepsPerFrame: 10,
  },
  players: {
    blue: 'human', // Valid values: 'human' | 'ai' | 'none'.
    red: 'ai',
  },
  ai: {
    difficulty: 'normal', // Default AI level: 'easy' | 'normal' | 'hard'.
    minEta: 0.12, // Seconds; projectiles arriving sooner are ignored.
    globalCooldown: 0.5, // Seconds; minimum gap between AI commands.
    openingWindow: [0.3, 1.2], // Seconds from round start for the opening equip roll.
    emergencyEta: 0.6, // Seconds; incoming projectile eta below this skips reserve.
    emergencyChargeWindow: 1.0, // Seconds; final charge window that skips reserve.
    meleeDecisionCooldown: 3.0, // Seconds between melee-alert equipment decisions.
    wallClearance: 20, // Pixels; wall must land this far ahead of an incoming projectile.
    wallYOffset: 50, // Pixels above groundY for AI wall/shield command y.
    levels: {
      easy: {
        reaction: 0.85,
        jitter: 0.25,
        mistakeChance: 0.35,
        reserve: 5,
        openingEquipChance: 0.2,
        meleeAlertDistance: 150,
        wallOffsetMin: 70,
        wallOffsetMax: 110,
        shieldWeight: 0.3,
        swordChance: 0.4,
      },
      normal: {
        reaction: 0.60,
        jitter: 0.20,
        mistakeChance: 0.15,
        reserve: 15,
        openingEquipChance: 0.5,
        meleeAlertDistance: 200,
        wallOffsetMin: 70,
        wallOffsetMax: 110,
        shieldWeight: 0.4,
        swordChance: 0.7,
      },
      hard: {
        reaction: 0.40,
        jitter: 0.15,
        mistakeChance: 0.05,
        reserve: 25,
        openingEquipChance: 0.8,
        meleeAlertDistance: 240,
        wallOffsetMin: 70,
        wallOffsetMax: 110,
        shieldWeight: 0.5,
        swordChance: 0.9,
      },
    },
  },
  fighter: {
    maxHp: 100,
    speed: 130, // Pixels per second.
    attackRange: 60, // Pixels between fighter centers.
    stopDistance: 52, // Never walk closer than this between centers.
    attackDamage: 8,
    attackCooldown: 0.8, // Seconds between attacks.
    attackDuration: 0.22, // Seconds spent in the attack state.
    hurtDuration: 0.22, // Seconds spent in the hurt state.
    startX: { blue: 100, red: 800 },
  },
  combat: {
    rangedEnabled: true,
    rangedInitialDelay: 0.8, // Seconds before the first charge is allowed.
    rangedCooldown: 4.0, // Seconds from charge start to the next charge.
    rangedMinDistance: 220, // Pixels between centers; minimum to start a charge.
    rangedMaxDistance: 560, // Pixels between centers; maximum to start a charge.
    chargeDuration: 1.0, // Seconds.
    rangedDamage: 10,
    projectileSpeed: 480, // Pixels per second.
    projectileRadius: 8,
    projectileHeight: 55, // Projectile center height above ground at launch.
    fireOffsetX: 30, // Pixels ahead of fighter center for the spawn point.
    projectileMaxLife: 3, // Seconds.
    impactDuration: 0.15, // Seconds of the impact effect.
    chargeOrbMaxRadius: 12, // Pixels.
    ownProjectilesPassOwnBarriers: true, // Owner projectiles pass own walls.
    attackBarriers: true, // Fighters punch hostile walls blocking them.
    barrierContactTolerance: 2, // Pixels; contact margin for barrier attacks.
  },
  healthBar: {
    width: 64,
    height: 8,
    offsetY: 14, // Gap between the bar and the top of the head.
    borderWidth: 2,
    background: '#000000',
    fill: '#22c55e',
  },
  colors: {
    blue: '#3b82f6',
    red: '#ef4444',
    deadAlpha: 0.35,
  },
  winnerMessages: {
    blue: 'فاز الأزرق',
    red: 'فاز الأحمر',
  },
  stick: {
    lineWidth: 4, // Thickness of every limb and torso line.
    headRadius: 9,
    neckGap: 3, // Space between the neck joint and the bottom of the head.
    torsoLength: 26, // Hip to neck.
    thighLength: 18,
    shinLength: 18,
    upperArmLength: 14,
    forearmLength: 14,
    strideLength: 60, // Distance walked for one full two-step cycle.
    breathSpeed: 3, // Idle breathing speed in radians per second.
    breathAmount: 1, // Idle breathing travel in pixels.
    fallDuration: 0.45, // Seconds for the death fall.
    hurtFlashFraction: 0.4, // First part of hurt where the figure turns white.
    height: 18 + 18 + 26 + 3 + 9 * 2, // thigh + shin + torso + gap + head diameter = 83.
    pose: {
      shoulderDrop: 2, // Shoulders sit this far below the neck along the torso.
      shoulderOffset: 1.2, // Front/back shoulder separation from the torso line.

      idle: {
        torsoLean: 0.08, // Radians from vertical.
        footSpread: 7, // Horizontal distance from each foot to the center.
        legExtension: 32.5, // Hip-to-foot vertical distance of the guard stance.
        frontUpperArm: 0.55, // Limb angles are radians from straight down, positive forward.
        frontForearm: 1.95,
        backUpperArm: 0.38,
        backForearm: 1.8,
      },

      walk: {
        legSwing: 0.8, // Thigh swing amplitude in radians.
        kneeBend: 1.1, // Maximum knee bend while a leg swings forward.
        armSwing: 0.4, // Upper-arm swing amplitude in radians.
        torsoLean: 0.12,
      },

      attack: {
        windupEnd: 0.3, // Progress where the wind-up is complete.
        strikeEnd: 0.6, // Progress where the punch is fully extended.
        windupTorsoLean: -0.08, // About 2 px behind vertical.
        strikeTorsoLean: 0.235, // About 6 px ahead of vertical.
        strikeHipShift: 3.2, // Forward body shift during the punch, in pixels.
        windupFrontUpperArm: -0.45,
        windupFrontForearm: 2.1,
        strikeFrontUpperArm: Math.PI / 2, // Horizontal punch.
        strikeFrontForearm: Math.PI / 2,
        strikeBackUpperArm: -0.35,
        strikeBackForearm: 2,
        strikeFrontThigh: 0.55,
        strikeFrontShin: -0.05,
        strikeBackThigh: -0.55,
        strikeBackShin: 0.05,
      },

      charge: {
        torsoLean: -0.04, // About half the attack wind-up lean.
        footSpread: 10, // Wider stance than idle.
        legExtension: 33, // Hip height above the planted feet (slightly bent knees).
        frontUpperArm: -0.7, // Front hand raised in front of the chest.
        frontForearm: 2.25,
        backUpperArm: -0.15, // Back hand pulled slightly behind.
        backForearm: 1.7,
        wobbleSpeed: 40, // Radians per second.
        wobbleAmplitude: 0.6, // Pixels at full charge.
      },

      hurt: {
        torsoLean: -0.315, // About 8 px behind vertical.
        headTilt: -0.28, // Extra backward tilt relative to the torso.
        frontUpperArm: 1,
        frontForearm: 2.1,
        backUpperArm: -0.65,
        backForearm: -0.15,
        frontThigh: 0.45,
        frontShin: -0.45,
        backThigh: -0.62,
        backShin: 0.18,
      },

      dead: {
        torsoLean: 0,
        headTilt: 0,
        fallAngle: Math.PI / 2, // 90 degrees backward around the feet.
        frontUpperArm: 0.06,
        frontForearm: 0.12,
        backUpperArm: -0.06,
        backForearm: -0.12,
        frontThigh: 0.12,
        frontShin: 0.03,
        backThigh: -0.18,
        backShin: -0.04,
      },
    },
  },
  drawing: {
    owner: 'blue', // Player who draws; line color comes from CONFIG.colors[owner].
    lineWidth: 5,
    strokeAlpha: 0.9,
    minPointDistance: 3, // Pixels; closer points are ignored.
    maxPointsPerStroke: 800,
    minStrokeLength: 8, // Pixels of total path; shorter strokes count as taps.
    minGestureSize: 20, // Pixels; smaller bounding boxes are rejected.
    gestureTimeout: 0.35, // Seconds after last pointerup before completing.
    maxStrokesPerGesture: 6, // Complete immediately after this many strokes.
    fadeDuration: 0.5, // Seconds for stroke fade-out after completion.
    debug: {
      font: '12px monospace',
      color: '#000000',
      boundsAlpha: 0.5,
      boundsLineWidth: 1,
      boundsDash: [4, 4],
      textPadding: 10,
    },
  },
  recognizer: {
    pointCount: 32, // n: points after resampling.
    epsilon: 0.5, // Matching start-step exponent: step = floor(n ** (1 - epsilon)).
    maxDistance: 0.1, // Max normalized distance to the closest template (tuned: 0.25 let scribbles through).
    minMargin: 0.2, // Min margin between best and best-other-label.
    toastDuration: 1.2, // Seconds the result text stays above the drawing.
    toastRise: 14, // Pixels the text rises over toastDuration.
    toastFont: 'bold 16px sans-serif',
    toastRejectedColor: '#000000',
    toastOffsetY: 12, // Pixels above the gesture bounds top.
  },
  equipment: {
    sword: {
      bladeLength: 34,
      bladeWidth: 3,
      bladeColor: '#6b7280',
      outline: '#111827',
      guardLength: 10,
      hiltLength: 8,
    },
    shield: {
      radius: 12,
      fill: '#9ca3af',
      rim: '#111827',
      rimWidth: 2,
      offsetX: 4,
    },
    flashColor: '#ffffff',
    hud: {
      iconSize: 12,
      pipWidth: 5,
      pipHeight: 3,
      pipGap: 2,
      rowGap: 4,
      lifeBarHeight: 2,
      offsetY: 8,
      iconColor: '#111827',
    },
  },
  ink: {
    max: 100,
    startValue: 60,
    regenPerSecond: 8,
    lowFlashDuration: 0.4,
    bar: {
      x: 20,
      y: 72,
      width: 200,
      height: 12,
      border: 2,
      background: '#000000',
      fill: '#38bdf8',
      lowColor: '#ef4444',
      textFont: '10px monospace',
      textColor: '#e2e8f0',
    },
    enemyBar: {
      x: 680, // canvas.width - 20 - bar.width (right side).
      y: 72,
      width: 200,
      height: 12,
      border: 2,
      background: '#000000',
      fill: '#38bdf8',
      lowColor: '#ef4444',
      textFont: '10px monospace',
      textColor: '#e2e8f0',
    },
  },
  focus: {
    slowFactor: 0.35, // simDt = dt * slowFactor while drawing or waiting for gesture completion.
    max: 1.5, // Seconds of real-time focus credit.
    drainPerSecond: 1, // Credit spent per real second while slowed.
    refillPerSecond: 0.5, // Credit refilled per real second outside drawing.
    bar: {
      x: 20,
      y: 90,
      width: 200,
      height: 4,
      background: '#000000',
      fill: '#38bdf8',
    },
  },
  world: {
    gravity: 1500, // Pixels/s^2 for falling pickups.
    spawnMarginX: 40, // Minimum horizontal distance of an item center from canvas edges.
    spawnDuration: 0.2, // Seconds; visual spawn animation only.
    fadeWarnTime: 1.0, // Seconds before expiry when the item starts blinking.
    despawnFadeDuration: 0.3, // Seconds; fade-out duration before removal.
    fighterHalfWidth: 14, // Fighter half-width for the blocked spot check.
    blockedPadding: 10, // Extra padding for the blocked spot check.
    maxItemsTotal: 12, // Safety cap for total items in the world.
    hitFlashDuration: 0.12, // Seconds; flash and shake after each hit.
    hitShake: 2, // Pixels; max horizontal shake offset.
    pips: {
      width: 8,
      height: 4,
      gap: 3,
      offsetY: 8,
      filled: '#000000',
      empty: 'rgba(0,0,0,0.25)',
    },
    chips: {
      x: 20,
      y: 398,
      width: 120,
      height: 36,
      gap: 10,
      background: '#000000',
      border: '#ffffff',
      textColor: '#e2e8f0',
      font: '12px sans-serif',
      costFont: '11px monospace',
      dimAlpha: 0.45,
      cooldownColor: 'rgba(0,0,0,0.75)',
    },
  },
  debug: {
    showSkeleton: false, // Diagnostic overlay, off by default.
    showGestureInfo: true,
    showGestureBounds: true,
    pointRadius: 2,
    lineWidth: 1,
    color: '#ef4444',
  },
});
