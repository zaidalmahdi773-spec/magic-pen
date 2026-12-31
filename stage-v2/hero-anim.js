'use strict';

// Sample-driven hero animation (task 23). Ports the pose language of the four
// reference pages in docs/authoring/samples/: layered Motion.pose smoothing,
// the sword combo (low slide, backflip cut, cyclone, meteor slam, hero kneel),
// the three-level bow draw and the glider deploy/glide/dive/flare timing.
// Visual only: reads the hero state and never changes gameplay state.
const HeroAnimPose = (() => {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const clamp01 = (v) => clamp(v, 0, 1);
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (t) => { t = clamp01(t); return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; };
  const burst = (t) => 1 - Math.pow(1 - clamp01(t), 4);
  const accel = (t) => Math.pow(clamp01(t), 2.2);
  const decel = (t) => 1 - Math.pow(1 - clamp01(t), 3);
  const follow = (t, o = 1.25) => { const k = clamp01(t); return 1 + (o + 1) * Math.pow(k - 1, 3) + o * Math.pow(k - 1, 2); };
  const rad = Math.PI / 180;

  function ik(sx, sy, tx, ty, l1, l2, bend) {
    const dx = tx - sx, dy = ty - sy;
    const d = Math.max(0.001, Math.min(l1 + l2 - 0.01, Math.hypot(dx, dy)));
    const a = Math.atan2(dy, dx);
    const c = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
    const ang = a + (bend || 1) * Math.acos(c);
    return {
      jx: sx + Math.cos(ang) * l1, jy: sy + Math.sin(ang) * l1,
      ex: sx + Math.cos(a) * d, ey: sy + Math.sin(a) * d,
    };
  }

  function limb(sx, sy, tx, ty, l1, l2, bend, knee) {
    if (knee && typeof knee === 'object') return { jx: knee.x, jy: knee.y, ex: tx, ey: ty };
    return ik(sx, sy, tx, ty, l1, l2, bend);
  }

  const foot = (x, y, knee) => ({ x, y: y || 0, knee: knee || null });

  function newPose() {
    return {
      position: { x: 0, y: 0 },
      hip: { shiftX: 0, y: -34 },
      torso: { lean: 0.14, chestLag: 0 },
      shoulders: { twist: 0, liftY: 0, recoil: 0 },
      bodyRot: 0,
      head: { tilt: 0.16, counterTilt: 0 },
      feet: { left: foot(-12, 0), right: foot(12, 0) },
      hands: { front: { angle: -0.55, distance: 22 }, rearOffset: 11 },
      arms: { handAng: -0.55, handDist: 22, elbowBendFront: 1, elbowBendRear: -1 },
      sword: { angle: -0.55, planted: false },
      bow: { aimAngle: 0.18, armDist: 22, drawPull: 0, stringVib: 0, showArrow: true, drawReleaseOffset: 0 },
      glider: { deploy: 0, pitch: 0 },
      scale: { x: 1, y: 1 },
      scarfPhase: 0,
      secondary: { dragX: 0, dragY: 0, whip: 0, flare: 0 },
      visualFlip: 1,
      meta: { mode: 'sword', tag: '', u: 0 },
    };
  }

  // ---------- layered motion smoothing from the sample Motion.pose ----------
  const LAG_GROUPS = [
    ['position hip feet scale bodyRot', 0, 0.03],
    ['torso shoulders', 0.022, 0.045],
    ['head', 0.06, 0.065],
    ['hands arms sword', 0.008, 0.022],
    ['bow glider', 0.03, 0.08],
  ];
  const W = [1, 4, 6, 4, 1];

  function mixVal(ref, list) {
    if (typeof ref === 'number') {
      let sum = 0;
      for (let i = 0; i < list.length; i++) sum += W[i] * (list[i] - ref);
      return ref + sum / 16;
    }
    if (ref && typeof ref === 'object') {
      for (const k in ref) {
        if (k === 'knee' || k === 'meta' || k === 'visualFlip') continue;
        if (list.every((v) => v && typeof v[k] === typeof ref[k])) ref[k] = mixVal(ref[k], list.map((v) => v[k]));
      }
    }
    return ref;
  }

  function smoothPose(make, lt, D) {
    const frame = make(lt);
    const cache = {};
    const at = (t) => {
      t = clamp(t, 0, D - 0.001);
      const key = t.toFixed(3);
      return cache[key] || (cache[key] = make(t));
    };
    const p = frame;
    for (const [names, lag, soft] of LAG_GROUPS) {
      const taps = [-1, -0.5, 0, 0.5, 1].map((k) => at(lt - lag + k * soft));
      for (const n of names.split(' ')) {
        if (!(n in p)) continue;
        if (n === 'bodyRot' && Math.abs(p[n]) > Math.PI * 1.5) continue;
        if (taps.every((q) => typeof q[n] === 'object' && q[n])) p[n] = mixVal(p[n], taps.map((q) => q[n]));
        else if (taps.every((q) => typeof q[n] === 'number')) {
          let sum = 0;
          for (let i = 0; i < 5; i++) sum += W[i] * (taps[i][n] - p[n]);
          p[n] += sum / 16;
        }
      }
    }
    return frame;
  }

  // ---------- shared pose helpers ----------
  function stance(t, alert) {
    const p = newPose();
    const b = Math.sin(t * (alert ? 4.2 : 2.3));
    p.hip.y = -34 + b * 0.8;
    p.torso.lean = 0.14 + b * 0.02 + (alert ? 0.07 : 0);
    p.head.tilt = 0.16 - b * 0.01;
    p.hands.front.angle = -0.55 + b * 0.05 - (alert ? 0.25 : 0);
    p.hands.front.distance = 22;
    p.sword.angle = -0.55 - (alert ? 0.25 : 0);
    p.feet.left = foot(-12, 0);
    p.feet.right = foot(12, 0);
    return p;
  }

  function withMotion(p, hero, time, flare) {
    const vx = hero && Number.isFinite(hero.vx) ? hero.vx : 0;
    const vy = hero && Number.isFinite(hero.vy) ? hero.vy : 0;
    p.scarfPhase = (time || 0) * 8 + Math.abs(vx) * 0.004;
    p.secondary.dragX = clamp(-Math.abs(vx) * 0.075, -22, 0) + (flare ? 8 : 0);
    p.secondary.dragY = clamp(vy * 0.035, -18, 20);
    p.secondary.whip = Math.sin((time || 0) * 7) * 2.5;
    p.secondary.flare = flare || 0;
    return p;
  }

  // ---------- sword combo, mapped from the sample timelines ----------
  function lowSlide(k) {
    const p = newPose();
    p.meta.tag = 'LOW SLIDE';
    if (k < 0.18) {
      const s = k / 0.18;
      p.hip.shiftX = lerp(0, -5, decel(s)); p.hip.y = lerp(-34, -20, smooth(s));
      p.torso.lean = lerp(0.14, 0.58, accel(s)); p.shoulders.twist = lerp(0, -2.4, decel(s));
      p.hands.front.angle = lerp(-0.55, -2.78, decel(s)); p.hands.front.distance = lerp(22, 17, decel(s));
      p.sword.angle = lerp(-0.55, -2.9, decel(s));
      p.feet.left = foot(-26, 0, { x: -18, y: -11 }); p.feet.right = foot(14, 0, { x: 15, y: -10 });
    } else if (k < 0.38) {
      const s = (k - 0.18) / 0.20, d = accel(s);
      p.hip.shiftX = lerp(-5, 5, d); p.hip.y = -18; p.torso.lean = lerp(0.58, 0.72, s);
      p.shoulders.twist = -2.4; p.hands.front.angle = -2.78; p.hands.front.distance = 17;
      p.sword.angle = lerp(-2.9, -2.6, s);
      p.feet.left = foot(-18, 0, { x: -10, y: -11 }); p.feet.right = foot(22, 0, { x: 24, y: -12 });
    } else if (k < 0.62) {
      const s = (k - 0.38) / 0.24;
      p.hip.shiftX = lerp(5, 16, decel(s)); p.hip.y = -17; p.torso.lean = 0.78; p.head.tilt = -0.1;
      p.hands.front.angle = -2.75; p.hands.front.distance = 17; p.sword.angle = -2.85;
      p.feet.left = foot(18, 0, { x: 26, y: -13 }); p.feet.right = foot(36, 0, { x: 40, y: -9 });
    } else if (k < 0.80) {
      const s = (k - 0.62) / 0.18, o = burst(s);
      p.hip.shiftX = lerp(16, 8, o); p.hip.y = lerp(-17, -30, o); p.torso.lean = lerp(0.78, 0.28, o);
      p.hands.front.angle = lerp(-2.75, +1.05, o); p.hands.front.distance = lerp(17, 29, o);
      p.sword.angle = lerp(-2.85, +0.55, o); p.shoulders.twist = lerp(-2.4, 1.4, o);
      p.feet.left = foot(24, 0, { x: 28, y: -12 }); p.feet.right = foot(34, 0, { x: 38, y: -8 });
    } else {
      const s = (k - 0.80) / 0.20;
      p.hip.shiftX = lerp(8, 0, decel(s)); p.hip.y = lerp(-30, -34, decel(s)); p.torso.lean = lerp(0.28, 0.14, s);
      p.hands.front.angle = lerp(1.05, -0.55, decel(s)); p.hands.front.distance = lerp(29, 22, decel(s));
      p.sword.angle = lerp(0.55, -0.55, decel(s)); p.shoulders.twist = lerp(1.4, 0, s);
      p.feet.left = foot(-12, 0); p.feet.right = foot(12, 0);
    }
    p.position.x = p.hip.shiftX * 0.6;
    return p;
  }

  function backflipCut(k) {
    const p = newPose();
    p.meta.tag = 'BACKFLIP CUT';
    const lift = Math.sin(clamp01(k / 0.86) * Math.PI) * 40;
    p.position.x = lerp(-4, -8, k);
    p.position.y = -lift;
    if (k < 0.18) {
      const s = k / 0.18;
      p.hip.y = lerp(-34, -22, accel(s)); p.torso.lean = lerp(0.14, 0.52, accel(s));
      p.hands.front.angle = lerp(-0.55, -1.9, s); p.sword.angle = lerp(-0.55, -2.4, s);
      p.feet.left = foot(-14, 0, { x: -8, y: -12 }); p.feet.right = foot(14, 0, { x: 18, y: -12 });
    } else if (k < 0.34) {
      const s = (k - 0.18) / 0.16;
      p.hip.y = -35; p.torso.lean = lerp(0.52, -0.06, decel(s));
      p.hands.front.angle = lerp(-1.9, -1.35, s); p.hands.front.distance = 24;
      p.sword.angle = lerp(-2.4, -1.5, s);
      p.feet.left = foot(-20, 8); p.feet.right = foot(12, -10);
    } else if (k < 0.62) {
      const s = (k - 0.34) / 0.28;
      p.bodyRot = -Math.PI * 2 * smooth(s);
      p.torso.lean = 0.2; p.hip.y = -34;
      p.feet.left = foot(-8, -18, { x: -3, y: -30 }); p.feet.right = foot(10, -18, { x: 14, y: -29 });
      p.hands.front.angle = -1.35; p.hands.front.distance = 24; p.sword.angle = -1.55;
    } else if (k < 0.82) {
      const s = (k - 0.62) / 0.20;
      p.bodyRot = lerp(-Math.PI * 2, -Math.PI * 2, s);
      p.hip.y = -34; p.torso.lean = 0.18;
      const sw = k < 0.72 ? smooth((k - 0.62) / 0.10) : 1;
      p.hands.front.angle = lerp(-1.35, 1.2, sw); p.hands.front.distance = 28;
      p.sword.angle = lerp(-1.55, -0.65, sw);
      p.feet.left = foot(-16, 0); p.feet.right = foot(14, 0);
    } else {
      const s = (k - 0.82) / 0.18;
      p.bodyRot = -Math.PI * 2;
      p.hip.y = lerp(-30, -34, decel(s)); p.torso.lean = lerp(0.36, 0.14, decel(s));
      p.hands.front.angle = lerp(1.2, -0.55, decel(s)); p.hands.front.distance = lerp(28, 22, decel(s));
      p.sword.angle = lerp(-0.65, -0.55, decel(s));
      p.feet.left = foot(-12, 0); p.feet.right = foot(12, 0);
    }
    return p;
  }

  function cyclone(k) {
    const p = newPose();
    p.meta.tag = 'CYCLONE 360°';
    const yaw = Math.PI * 2 * smooth((k - 0.16) / 0.64);
    const spin = k > 0.16 && k < 0.8;
    p.visualFlip = Math.cos(yaw) >= 0 ? 1 : -1;
    p.scale.x = spin ? 0.34 + 0.66 * Math.abs(Math.cos(yaw)) : (k >= 0.8 ? lerp(0.9, 1, decel((k - 0.8) / 0.2)) : 1);
    p.hip.y = k < 0.16 ? lerp(-34, -30, k / 0.16) : -30;
    p.hip.shiftX = k < 0.16 ? lerp(0, -2, k / 0.16) : k >= 0.8 ? lerp(-2, 0, (k - 0.8) / 0.2) : 0;
    p.torso.lean = k < 0.16 ? lerp(0.14, 0.24, k / 0.16) : k >= 0.8 ? lerp(0.24, 0.14, (k - 0.8) / 0.2) : 0.22;
    p.head.tilt = 0.1;
    if (k < 0.16) {
      const s = k / 0.16;
      p.hands.front.angle = lerp(-0.55, 0.26, s); p.hands.front.distance = lerp(22, 31, s);
      p.sword.angle = lerp(-0.55, 0.1, s);
    } else if (k < 0.8) {
      p.hands.front.angle = 0.26; p.hands.front.distance = 31; p.sword.angle = 0.12;
    } else {
      const s = (k - 0.8) / 0.2;
      p.hands.front.angle = lerp(0.26, -0.55, decel(s)); p.hands.front.distance = lerp(31, 22, decel(s));
      p.sword.angle = lerp(0.12, -0.55, decel(s));
    }
    p.feet.left = foot(k < 0.16 ? -16 : -14, 0, k > 0.16 && k < 0.8 ? { x: -12, y: -11 } : null);
    p.feet.right = foot(k < 0.16 ? 16 : 18, 0);
    p.secondary.flare = spin ? 1 : 0;
    return p;
  }

  function meteorSlam(k) {
    const p = newPose();
    p.meta.tag = 'METEOR SLAM';
    const flip = Math.PI * 2 * smooth(clamp01((k - 0.14) / 0.44));
    p.bodyRot = k < 0.82 ? flip : 0;
    if (k < 0.16) {
      const s = k / 0.16;
      p.hip.y = lerp(-34, -22, accel(s)); p.torso.lean = lerp(0.14, 0.5, s);
      p.hands.front.angle = lerp(-0.55, -2.55, s); p.hands.front.distance = 20;
      p.sword.angle = lerp(-0.55, -2.85, s);
      p.feet.left = foot(-14, 0, { x: -6, y: -11 }); p.feet.right = foot(14, 0, { x: 20, y: -11 });
    } else if (k < 0.57) {
      p.hip.y = -34; p.torso.lean = 0.15;
      p.feet.left = foot(-8, -16, { x: -2, y: -28 }); p.feet.right = foot(10, -16, { x: 14, y: -27 });
      p.hands.front.angle = -2.55; p.hands.front.distance = 20; p.sword.angle = -2.85;
    } else if (k < 0.78) {
      const s = (k - 0.57) / 0.21;
      p.bodyRot = flip;
      p.hip.y = lerp(-34, -24, accel(s)); p.torso.lean = lerp(0.1, 0.68, accel(s));
      p.hands.front.angle = lerp(-2.55, 0.68, accel(s)); p.hands.front.distance = 27;
      p.sword.angle = lerp(-2.85, 1.2, accel(s));
      p.feet.left = foot(-14, 0, { x: -8, y: -10 }); p.feet.right = foot(16, 0, { x: 22, y: -10 });
    } else if (k < 0.9) {
      const s = (k - 0.78) / 0.12;
      p.bodyRot = 0; p.hip.y = lerp(-24, -18, s); p.torso.lean = lerp(0.68, 0.5, s);
      p.hands.front.angle = 0.68; p.hands.front.distance = 27; p.sword.angle = 1.2;
      p.feet.left = foot(-18, 0, { x: -12, y: -9 }); p.feet.right = foot(20, 0, { x: 26, y: -9 });
      p.meta.tag = s > 0.45 ? 'HERO KNEEL' : 'METEOR SLAM';
      p.sword.planted = s > 0.45;
      p.sword.angle = 1.45;
    } else {
      const s = (k - 0.9) / 0.1;
      p.bodyRot = 0; p.hip.y = lerp(-18, -19, s); p.torso.lean = 0.45;
      p.hands.front.angle = 0.68; p.hands.front.distance = 24; p.sword.angle = 1.45; p.sword.planted = true;
      p.feet.left = foot(-18, 0, { x: -12, y: -9 }); p.feet.right = foot(18, 0, { x: 24, y: -10 });
      p.meta.tag = 'HERO KNEEL';
    }
    return p;
  }

  // ---------- bow three levels, from the sample bow timeline ----------
  function bowPose(bow, hero, time) {
    const p = newPose();
    p.meta.mode = 'bow';
    p.meta.tag = 'BOW';
    const interval = typeof TOOL !== 'undefined' ? TOOL.bowInterval : 0.4;
    const bowLife = typeof TOOL !== 'undefined' ? TOOL.bowLife : 2.4;
    const age = Math.max(0, bowLife - (bow.life || 0));
    const level = clamp(Math.floor(age / interval), 0, 2);
    const cfg = level === 0
      ? { tag: 'LOW SHOT', hipY: -25, shiftX: 3, lean: 0.34, twist: 2.0, aim: 0.22, headBias: 0.06, fl: -18, fr: 20, kl: { x: -10, y: -12 }, kr: { x: 22, y: -13 } }
      : level === 1
        ? { tag: 'MID SHOT', hipY: -33, shiftX: 0, lean: 0.08, twist: 2.4, aim: -0.06, headBias: 0.02, fl: -14, fr: 16, kl: null, kr: null }
        : { tag: 'HIGH SHOT', hipY: -32, shiftX: -3.5, lean: -0.22, twist: 2.6, aim: -0.38, headBias: -0.05, fl: -16, fr: 18, kl: null, kr: null };
    p.meta.tag = cfg.tag;
    const draw = clamp01(1 - (bow.timer || 0) / interval);
    p.hip.y = cfg.hipY + Math.sin(time * 3.1) * 0.6;
    p.hip.shiftX = cfg.shiftX;
    p.torso.lean = cfg.lean;
    p.shoulders.twist = cfg.twist;
    p.feet.left = foot(cfg.fl, 0, cfg.kl);
    p.feet.right = foot(cfg.fr, 0, cfg.kr);
    p.bow.aimAngle = cfg.aim;
    p.bow.armDist = 27;
    p.bow.drawPull = 0;
    p.bow.showArrow = true;
    if (draw < 0.22) {
      const s = draw / 0.22;
      p.bow.drawPull = 0;
      p.shoulders.recoil = lerp(-0.8, 0, s);
      p.bow.showArrow = s > 0.55;
    } else if (draw < 0.62) {
      const s = (draw - 0.22) / 0.40;
      p.bow.drawPull = decel(s);
      p.shoulders.recoil = -1.2 * decel(s);
      p.shoulders.liftY = Math.sin(s * Math.PI) * 1.8;
    } else if (draw < 0.86) {
      p.bow.drawPull = 1;
      p.shoulders.recoil = -1.2;
      p.torso.lean = cfg.lean - 0.04;
    } else {
      const s = (draw - 0.86) / 0.14;
      p.bow.drawPull = 0;
      p.bow.showArrow = false;
      p.bow.stringVib = Math.sin(s * 52) * Math.exp(-s * 4.5) * 9.5;
      p.bow.drawReleaseOffset = lerp(22, 16, decel(s));
      p.shoulders.recoil = lerp(-4.2, -0.8, follow(s));
      p.torso.lean = cfg.lean - 0.04 - Math.sin(s * Math.PI) * 0.07;
    }
    p.head.tilt = 0.12 + cfg.headBias * 0.5;
    p.sword.angle = -0.55;
    return withMotion(p, hero, time, 0);
  }

  // ---------- glider jump / deploy / glide / dive / flare / land ----------
  function gliderPose(hero, S, time) {
    const p = newPose();
    p.meta.mode = 'glider';
    p.meta.tag = 'GLIDE';
    const maxLife = typeof DICT !== 'undefined' ? DICT.gliderLife : 12;
    const age = Math.max(0, maxLife - (S.glider.life || 0));
    const deploy = Math.min(1, follow(clamp01(age / 0.24), 1.35));
    const vy = hero && Number.isFinite(hero.vy) ? hero.vy : 0;
    const dive = clamp01((vy - 120) / 420);
    const flare = clamp01((160 - Math.abs(vy)) / 160) * (age > 0.5 ? 1 : 0);
    p.hip.y = -34 + Math.sin(time * 3.1) * 0.7;
    p.torso.lean = 0.3 + (hero && hero.state === 'air' ? 0 : 0.02) + dive * 0.2 - flare * 0.08;
    p.head.tilt = 0.12 + Math.sin(time * 3.1) * 0.02;
    p.arms.handAng = -1.46;
    p.arms.handDist = 23;
    p.feet.left = foot(-24, -2);
    p.feet.right = foot(-10, -11, { x: 4, y: -19 });
    p.glider.deploy = deploy;
    p.glider.pitch = 0.08 + Math.sin(time * 1.9) * 0.04 - dive * 0.26 + flare * 0.2;
    p.shoulders.liftY = -Math.sin(clamp01(age / 0.24) * Math.PI) * 3.2;
    return withMotion(p, hero, time, flare ? 0.5 : dive * 0.7);
  }

  function attackPose(hero, def, time) {
    const dur = (def && def.dur) || 0.3;
    const k = clamp01((hero.stateTime || 0) / dur);
    const idx = Math.max(0, Math.min(3, hero.attackIndex || 0));
    let make;
    if (idx === 0) make = (lt) => lowSlide(clamp01(lt / dur));
    else if (idx === 1) make = (lt) => backflipCut(clamp01(lt / dur));
    else if (idx === 2) make = (lt) => cyclone(clamp01(lt / dur));
    else make = (lt) => meteorSlam(clamp01(lt / dur));
    const p = smoothPose(make, (hero.stateTime || 0), dur);
    p.meta.u = k;
    return withMotion(p, hero, time, idx === 2 ? 1 : 0);
  }

  function poseFor(hero, S, time) {
    const t = time === undefined ? ((S && S.time) || 0) : time;
    const h = hero || {};
    if (h.state === 'dead') {
      const k = clamp01((h.stateTime || 0) / 0.5);
      const p = newPose();
      p.meta.tag = 'DEAD';
      p.hip.y = lerp(-34, -13, decel(k)); p.torso.lean = lerp(0.2, 0.95, decel(k));
      p.head.tilt = lerp(0.16, 0.5, k);
      p.hands.front.angle = lerp(-0.55, 1.5, k); p.hands.front.distance = 24;
      p.sword.angle = lerp(-0.55, 1.2, k);
      p.feet.left = foot(-14, 0); p.feet.right = foot(18, 0);
      return withMotion(p, h, t, 0);
    }
    if (h.state === 'hurt') {
      const w = Math.sin(clamp01((h.stateTime || 0) / 0.26) * Math.PI);
      const p = stance(t, true);
      p.meta.tag = 'HURT';
      p.torso.lean = lerp(p.torso.lean, -0.44, 0.92 * w);
      p.head.tilt = lerp(p.head.tilt, 0.28, w);
      p.hands.front.angle = lerp(p.hands.front.angle, 1.95, w); p.hands.front.distance = 24;
      p.sword.angle = lerp(p.sword.angle, 1.5, w);
      p.feet.left = foot(lerp(-12, 10, w), 0); p.feet.right = foot(lerp(12, -8, w), 0);
      return withMotion(p, h, t, 0);
    }
    if (h.state === 'spin') {
      const dur = typeof HERO !== 'undefined' ? HERO.specialTime : 0.56;
      const p = smoothPose((lt) => cyclone(clamp01(lt / dur)), h.stateTime || 0, dur);
      return withMotion(p, h, t, 1);
    }
    if (h.state === 'attack') {
      const def = (typeof ATTACKS !== 'undefined' && ATTACKS[h.attackIndex]) || { dur: 0.3 };
      return attackPose(h, def, t);
    }
    if (S && S.glider && h.state !== 'dash') return gliderPose(h, S, t);
    if (S && S.bows && S.bows.length) return bowPose(S.bows[0], h, t);
    if (h.state === 'dash') {
      const p = newPose();
      p.meta.tag = 'DASH';
      p.hip.y = -30; p.hip.shiftX = 2; p.torso.lean = 0.85; p.head.tilt = -0.35;
      p.hands.front.angle = -1.35; p.hands.front.distance = 26; p.sword.angle = -1.55;
      p.feet.left = foot(-22, -4); p.feet.right = foot(22, -8);
      p.scale.x = 1.14; p.scale.y = 0.9;
      return withMotion(p, h, t, 1);
    }
    if (h.state === 'air') {
      const vy = h.vy || 0;
      const k = clamp01((vy + 180) / 500);
      const p = newPose();
      p.meta.tag = 'AIR';
      p.hip.y = -34 + 1.5 * k; p.torso.lean = lerp(0.22, 0.06, k);
      p.head.tilt = lerp(-0.05, 0.08, k);
      p.hands.front.angle = lerp(-0.8, 0.25, k); p.hands.front.distance = 24;
      p.sword.angle = lerp(-1.0, -0.2, k);
      p.feet.left = foot(lerp(-16, -14, k), lerp(-12, -2, k));
      p.feet.right = foot(lerp(12, 16, k), lerp(-4, -8, k));
      if ((h.flipTime || 0) > 0 && h.flipDur) {
        const f = 1 - clamp01(h.flipTime / h.flipDur);
        p.bodyRot = Math.PI * 2 * smooth(f);
        p.feet.left = foot(-8, -16, { x: -2, y: -28 }); p.feet.right = foot(10, -16, { x: 14, y: -27 });
      }
      return withMotion(p, h, t, 0);
    }
    if (h.state === 'run') {
      const phase = h.runPhase || 0, s = Math.sin(phase), c = Math.cos(phase);
      const p = newPose();
      p.meta.tag = 'RUN';
      const lift = Math.max(0, s) * 9;
      p.hip.y = -34 + Math.abs(s) * 1.8;
      p.torso.lean = 0.3 + 0.05 * Math.sin(phase * 2);
      p.head.tilt = -0.12 - 0.02 * Math.sin(phase * 2);
      p.feet.left = foot(-10 - s * 18, -Math.max(0, -c) * 10);
      p.feet.right = foot(10 + s * 18, -Math.max(0, c) * 10);
      p.hands.front.angle = -0.78 - s * 0.2; p.hands.front.distance = 23;
      p.sword.angle = -1.35 - s * 0.18;
      p.position.y = -lift * 0.15;
      return withMotion(p, h, t, 0);
    }
    const nearEnemy = S && S.enemies && S.enemies.some
      ? S.enemies.some((e) => e && !e.gone && e.state !== 'dead' && Math.abs(e.x - h.x) < 280 && Math.abs(e.y - h.y) < 150)
      : false;
    return withMotion(stance(t, nearEnemy), h, t, 0);
  }

  return { pose: poseFor, modeFor: (p) => poseFor(p, null, 0).meta.mode };
})();
