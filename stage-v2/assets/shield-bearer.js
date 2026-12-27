// (x, y) = نقطة ملامسة الأرض. facing = 1 أو -1. t = ثوانٍ.
// state: 'idle' | 'walk' | 'attack' | 'broken' | 'dead'
function drawShieldBearer(ctx, { x, y, facing, state, t, shieldHits /* 0..2 */, flash }) {
  const dir = facing === -1 ? -1 : 1;
  const time = typeof t === 'number' && isFinite(t) ? t : 0;
  const hits = Math.max(0, Math.min(2, Math.floor(shieldHits || 0)));
  const isFlash = Boolean(flash);
  const currentState =
    state === 'walk' ||
    state === 'attack' ||
    state === 'broken' ||
    state === 'dead'
      ? state
      : 'idle';

  const ink = isFlash ? '#fffdf5' : '#18181b';
  const accent = isFlash ? '#fde68a' : '#b45309';
  const accentDark = isFlash ? '#f59e0b' : '#78350f';
  const cardLight = isFlash ? '#ffffff' : '#ebd9bd';
  const cardMid = isFlash ? '#fef3c7' : '#d8bc94';
  const cardShade = isFlash ? '#fde68a' : '#c09e70';
  const paper = '#faf6ee';
  const palette = { ink, accent, accentDark, cardLight, cardMid, cardShade, paper, isFlash };

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir, 1);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // ظل حبري خفيف يثبت الشخصية على خط الأرض
  sbDrawGroundShadow(ctx, currentState, time, ink);

  if (currentState === 'dead') {
    sbDrawDead(ctx, time, palette);
    ctx.restore();
    return;
  }

  // حساب الوضعية والحركة حسب الحالة
  const pose = sbComputePose(currentState, time);

  // شظايا الدرع على الأرض في حالة الكسر
  if (currentState === 'broken') {
    sbDrawBrokenShards(ctx, palette);
  }

  // الذراع الخلفية (تمسك حافة الدرع أو تتأرجح في حالة الكسر)
  sbDrawLimb(ctx, pose.backShoulder, pose.backElbow, pose.backHand, 5.2, ink, 11);

  // الساق الخلفية
  sbDrawLimb(ctx, pose.hip, pose.backKnee, pose.backFoot, 6.2, ink, 23);
  sbDrawFoot(ctx, pose.backFoot, ink);

  // الجذع العصوي الثقيل + وشاح/حزام لوني مميز
  sbDrawTorso(ctx, pose.hip, pose.neck, palette);

  // الساق الأمامية
  sbDrawLimb(ctx, pose.hip, pose.frontKnee, pose.frontFoot, 6.4, ink, 37);
  sbDrawFoot(ctx, pose.frontFoot, ink);

  // الرأس والخوذة/العصابة الكرتونية باللون #b45309
  sbDrawHead(ctx, pose.head, pose.headTilt, currentState, time, palette);

  // الذراع الأمامية
  sbDrawLimb(ctx, pose.frontShoulder, pose.frontElbow, pose.frontHand, 5.4, ink, 53);

  // الدرع الكبير في كل الحالات ما عدا الكسر والموت
  if (currentState !== 'broken') {
    sbDrawShield(ctx, pose.shield, hits, currentState, time, palette);
  } else {
    sbDrawStunMarks(ctx, pose.head, time, palette);
  }

  // أقواس حركة وضربة الهجوم
  if (currentState === 'attack' && pose.attackImpact > 0) {
    sbDrawBashArcs(ctx, pose.shield, pose.attackImpact, palette);
  }

  ctx.restore();
}

function sbHash(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function sbJitter(seed, amp) {
  return (sbHash(seed) - 0.5) * 2 * amp;
}

function sbInkStroke(ctx, x1, y1, x2, y2, width, color, seed, jitterAmp) {
  const amp = jitterAmp === undefined ? 0.65 : jitterAmp;
  const mx = (x1 + x2) * 0.5 + sbJitter(seed + 1.3, amp);
  const my = (y1 + y2) * 0.5 + sbJitter(seed + 2.7, amp);

  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.quadraticCurveTo(mx, my, x2, y2);
  ctx.stroke();
  ctx.restore();
}

function sbInkPolygonPath(ctx, pts, seed, amp) {
  const j = amp === undefined ? 0.6 : amp;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const mx = (a[0] + b[0]) * 0.5 + sbJitter(seed + i * 7.1, j);
    const my = (a[1] + b[1]) * 0.5 + sbJitter(seed + i * 7.1 + 3.4, j);
    ctx.quadraticCurveTo(mx, my, b[0], b[1]);
  }
  ctx.closePath();
}

function sbDrawGroundShadow(ctx, state, t, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.globalAlpha = state === 'dead' ? 0.16 : 0.14;
  let rx = 28;
  let cx = 2;
  if (state === 'walk') {
    rx = 26 + Math.sin(t * 9.6) * 2.5;
  } else if (state === 'attack') {
    const p = (t % 1.35) / 1.35;
    if (p > 0.46 && p < 0.72) {
      rx = 34;
      cx = 9;
    }
  } else if (state === 'broken') {
    rx = 30;
    cx = -2;
  } else if (state === 'dead') {
    rx = 44;
    cx = -4;
  }
  ctx.beginPath();
  ctx.ellipse(cx, 0, rx, 5.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function sbComputePose(state, t) {
  const breath = Math.sin(t * 2.8);
  let bodyX = -4;
  let bodyY = -36 + breath * 1.4;
  let lean = 0.06;
  let headTilt = 0;

  let backFoot = { x: -16, y: 0 };
  let frontFoot = { x: 8, y: 0 };
  let backKnee = { x: -11, y: -17 };
  let frontKnee = { x: 7, y: -17 };

  let shield = { x: 18, y: -40 + breath * 1.2, rot: -0.02, scaleX: 1, scaleY: 1 };
  let attackImpact = 0;

  if (state === 'walk') {
    const phase = t * 5.2;
    const s = Math.sin(phase);
    const c = Math.cos(phase);
    const bob = Math.abs(s) * -4.2;

    bodyX = -3;
    bodyY = -36 + bob;
    lean = 0.14;
    headTilt = 0.06;

    frontFoot = { x: 2 + s * 14, y: Math.min(0, c * -8) };
    backFoot = { x: -4 - s * 14, y: Math.min(0, -c * -8) };
    frontKnee = { x: (bodyX + frontFoot.x) * 0.5 + 7, y: -18 + bob * 0.5 };
    backKnee = { x: (bodyX + backFoot.x) * 0.5 + 6, y: -18 + bob * 0.5 };

    shield = {
      x: 19 + s * 2.2,
      y: -40 + bob * 0.85,
      rot: -0.04 + s * 0.045,
      scaleX: 1,
      scaleY: 1
    };
  } else if (state === 'attack') {
    const cycle = 1.35;
    const p = ((t % cycle) + cycle) % cycle / cycle;

    if (p < 0.44) {
      // تمهيد واضح: سحب الدرع للخلف وانحناء بسيط
      const k = sbEaseOut(p / 0.44);
      bodyX = -4 - k * 8;
      bodyY = -36 + k * 3;
      lean = -0.18 * k;
      headTilt = -0.08 * k;
      backFoot = { x: -20 - k * 4, y: 0 };
      frontFoot = { x: 9, y: 0 };
      frontKnee = { x: 6, y: -16 + k * 2 };
      backKnee = { x: -15 - k * 3, y: -17 + k * 1.5 };
      shield = {
        x: 16 - k * 7,
        y: -41 - k * 4,
        rot: -0.18 * k,
        scaleX: 1,
        scaleY: 1
      };
    } else if (p < 0.64) {
      // اندفاع وضربة بالدرع
      const k = sbEaseOut((p - 0.44) / 0.2);
      bodyX = -12 + k * 22;
      bodyY = -33 - Math.sin(k * Math.PI) * 3;
      lean = -0.18 + k * 0.48;
      headTilt = 0.14 * k;
      backFoot = { x: -24 + k * 10, y: 0 };
      frontFoot = { x: 9 + k * 14, y: 0 };
      frontKnee = { x: 14 + k * 6, y: -15 };
      backKnee = { x: -13 + k * 5, y: -16 };
      shield = {
        x: 9 + k * 26,
        y: -45 + k * 6,
        rot: -0.18 + k * 0.34,
        scaleX: 1 + Math.sin(k * Math.PI) * 0.08,
        scaleY: 1 - Math.sin(k * Math.PI) * 0.04
      };
      attackImpact = 1 - Math.abs(k - 0.55) * 1.4;
      if (attackImpact < 0) attackImpact = 0;
    } else {
      // العودة للوضع الدفاعي
      const k = sbEaseInOut((p - 0.64) / 0.36);
      bodyX = 10 - k * 14;
      bodyY = -33 - k * 3;
      lean = 0.3 - k * 0.24;
      headTilt = 0.14 - k * 0.14;
      backFoot = { x: -14 - k * 2, y: 0 };
      frontFoot = { x: 23 - k * 15, y: 0 };
      frontKnee = { x: 20 - k * 13, y: -15 - k * 2 };
      backKnee = { x: -8 - k * 3, y: -16 - k * 1 };
      shield = {
        x: 35 - k * 17,
        y: -39 - k * 1,
        rot: 0.16 - k * 0.18,
        scaleX: 1,
        scaleY: 1
      };
    }
  } else if (state === 'broken') {
    const sway = Math.sin(t * 3.4);
    bodyX = -6 + sway * 2.4;
    bodyY = -34 + Math.abs(sway) * 1.4;
    lean = -0.22 + sway * 0.05;
    headTilt = -0.26 + Math.sin(t * 4.2) * 0.08;
    backFoot = { x: -18, y: 0 };
    frontFoot = { x: 6, y: 0 };
    backKnee = { x: -13, y: -16 };
    frontKnee = { x: 4, y: -16 };
  }

  const hip = { x: bodyX, y: bodyY };
  const torsoLen = 30;
  const neck = {
    x: hip.x + Math.sin(lean) * torsoLen,
    y: hip.y - Math.cos(lean) * torsoLen
  };
  const head = {
    x: neck.x + Math.sin(lean + headTilt) * 13,
    y: neck.y - Math.cos(lean + headTilt) * 13
  };
  const shoulderBase = {
    x: hip.x + Math.sin(lean) * (torsoLen - 4),
    y: hip.y - Math.cos(lean) * (torsoLen - 4)
  };

  let backShoulder = { x: shoulderBase.x - 4, y: shoulderBase.y + 1 };
  let frontShoulder = { x: shoulderBase.x + 3, y: shoulderBase.y + 1 };
  let backElbow, backHand, frontElbow, frontHand;

  if (state === 'broken') {
    const s = Math.sin(t * 3.8);
    backElbow = { x: backShoulder.x - 10, y: backShoulder.y + 10 };
    backHand = { x: backElbow.x - 5 + s * 2, y: backElbow.y + 12 };
    frontElbow = { x: frontShoulder.x + 12, y: frontShoulder.y + 7 };
    frontHand = { x: frontElbow.x + 7 - s * 2, y: frontElbow.y + 10 };
  } else {
    backHand = { x: shield.x - 8, y: shield.y - 10 };
    backElbow = {
      x: (backShoulder.x + backHand.x) * 0.5 - 3,
      y: (backShoulder.y + backHand.y) * 0.5 + 7
    };
    frontHand = { x: shield.x - 4, y: shield.y + 8 };
    frontElbow = {
      x: (frontShoulder.x + frontHand.x) * 0.5 - 4,
      y: (frontShoulder.y + frontHand.y) * 0.5 + 8
    };
  }

  return {
    hip,
    neck,
    head,
    headTilt: lean + headTilt,
    backShoulder,
    backElbow,
    backHand,
    frontShoulder,
    frontElbow,
    frontHand,
    backKnee,
    backFoot,
    frontKnee,
    frontFoot,
    shield,
    attackImpact
  };
}

function sbEaseOut(x) {
  const c = Math.max(0, Math.min(1, x));
  return 1 - Math.pow(1 - c, 2.4);
}

function sbEaseInOut(x) {
  const c = Math.max(0, Math.min(1, x));
  return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
}

function sbDrawLimb(ctx, a, b, c, width, color, seed) {
  sbInkStroke(ctx, a.x, a.y, b.x, b.y, width, color, seed, 0.55);
  sbInkStroke(ctx, b.x, b.y, c.x, c.y, width * 0.92, color, seed + 5, 0.55);
}

function sbDrawFoot(ctx, foot, color) {
  sbInkStroke(ctx, foot.x - 3, foot.y - 1.5, foot.x + 7, foot.y - 1.2, 5, color, 71, 0.35);
}

function sbDrawTorso(ctx, hip, neck, p) {
  // جسم عصوي عريض يعبّر عن ثقل حامل الدرع
  sbInkStroke(ctx, hip.x, hip.y, neck.x, neck.y, 9.5, p.ink, 5, 0.6);

  // وشاح/حزام كتف لوني مائل للتمييز الفوري
  const midX = (hip.x + neck.x) * 0.5;
  const midY = (hip.y + neck.y) * 0.5;
  sbInkStroke(ctx, neck.x - 5, neck.y + 4, hip.x + 5, hip.y - 2, 5.2, p.accent, 19, 0.4);
  // حزام خصر صغير
  sbInkStroke(ctx, midX - 6, midY + 9, midX + 6, midY + 11, 3.6, p.accentDark, 29, 0.3);
}

function sbDrawHead(ctx, head, tilt, state, t, p) {
  ctx.save();
  ctx.translate(head.x, head.y);
  ctx.rotate(tilt);

  // دائرة الرأس الحبرية
  ctx.fillStyle = p.ink;
  ctx.beginPath();
  ctx.arc(0, 0, 11.2, 0, Math.PI * 2);
  ctx.fill();

  // قبعة/عصابة كرتونية بلمسة #b45309
  const capPts = [
    [-12, -3],
    [-10, -11],
    [1, -14],
    [11, -10],
    [12, -3]
  ];
  ctx.fillStyle = p.accent;
  sbInkPolygonPath(ctx, capPts, 83, 0.45);
  ctx.fill();
  ctx.strokeStyle = p.ink;
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // ريشة/ثنية كرتون علوية قصيرة تعزز الارتفاع الكلي عند ~90px
  const crestPts = [
    [-5, -12],
    [-2, -18],
    [5, -13]
  ];
  ctx.fillStyle = p.cardLight;
  sbInkPolygonPath(ctx, crestPts, 97, 0.35);
  ctx.fill();
  ctx.strokeStyle = p.ink;
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // العيون حسب الحالة
  ctx.strokeStyle = p.isFlash ? '#18181b' : p.paper;
  ctx.fillStyle = p.isFlash ? '#18181b' : p.paper;
  ctx.lineWidth = 1.9;

  if (state === 'dead') {
    sbDrawXEye(ctx, 2, -1, 2.6);
    sbDrawXEye(ctx, 8, -1, 2.4);
  } else if (state === 'broken') {
    ctx.beginPath();
    ctx.arc(3, 1 + Math.sin(t * 9) * 0.4, 2.3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(8.5, 0.5 - Math.sin(t * 9) * 0.4, 2, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    // نظرة جادة مائلة
    ctx.beginPath();
    ctx.moveTo(0.5, -2.5);
    ctx.lineTo(5.2, -0.5);
    ctx.moveTo(6.2, -0.5);
    ctx.lineTo(10, -2.2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(3.4, 2, 1.5, 0, Math.PI * 2);
    ctx.arc(7.8, 1.8, 1.3, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function sbDrawXEye(ctx, x, y, r) {
  ctx.beginPath();
  ctx.moveTo(x - r, y - r);
  ctx.lineTo(x + r, y + r);
  ctx.moveTo(x + r, y - r);
  ctx.lineTo(x - r, y + r);
  ctx.stroke();
}

function sbDrawShield(ctx, shield, hits, state, t, p) {
  ctx.save();
  ctx.translate(shield.x, shield.y);
  ctx.rotate(shield.rot);
  ctx.scale(shield.scaleX, shield.scaleY);

  // شكل درع كبير من ورق مقوى وحبر (32px × 64px)
  // عند الضربة الثانية تُقضم قطعة من الحافة العلوية لتأكيد قرب الكسر
  const outline =
    hits >= 2
      ? [
          [-15, -31],
          [3, -33],
          [8, -25],
          [16, -24],
          [17, 15],
          [10, 31],
          [-2, 34],
          [-13, 29],
          [-16, 12]
        ]
      : [
          [-15, -32],
          [2, -34],
          [16, -29],
          [17, 15],
          [10, 31],
          [-2, 34],
          [-13, 29],
          [-16, 12]
        ];

  // طبقة سماكة جانبية لتبدو قطعة كرتون سميكة
  ctx.save();
  ctx.translate(-3.2, 2);
  ctx.fillStyle = p.cardShade;
  sbInkPolygonPath(ctx, outline, 131, 0.55);
  ctx.fill();
  ctx.strokeStyle = p.ink;
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.restore();

  // الوجه الأمامي للدرع الكرتوني
  ctx.fillStyle = p.cardLight;
  sbInkPolygonPath(ctx, outline, 137, 0.65);
  ctx.fill();

  // قص التفاصيل الداخلية داخل شكل الدرع
  ctx.save();
  sbInkPolygonPath(ctx, outline, 137, 0.65);
  ctx.clip();

  // خطوط تموّج الورق المقوى (Corrugation lines)
  ctx.strokeStyle = p.cardShade;
  ctx.lineWidth = 1.25;
  ctx.globalAlpha = 0.55;
  for (let lx = -12; lx <= 13; lx += 5) {
    ctx.beginPath();
    ctx.moveTo(lx, -35);
    ctx.lineTo(lx + sbJitter(lx * 3.1, 0.8), 35);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // تظليل جانبي وتهشير حبري أسفل الدرع
  ctx.fillStyle = p.cardMid;
  ctx.fillRect(-18, 12, 38, 26);

  ctx.strokeStyle = p.ink;
  ctx.lineWidth = 1.1;
  ctx.globalAlpha = 0.24;
  for (let h = -28; h <= 34; h += 5.5) {
    ctx.beginPath();
    ctx.moveTo(-16, h + 14);
    ctx.lineTo(18, h - 10);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // حزامان أفقيان باللون المميز #b45309
  sbDrawStrap(ctx, -17, -18, 18, -17, 7, p);
  sbDrawStrap(ctx, -17, 15, 18, 16, 7, p);

  // شعار مركزي بارز يعبّر عن الصلابة (شارة حجر/سندان حبري)
  ctx.save();
  ctx.translate(1, -1);
  ctx.fillStyle = p.accent;
  const crest = [
    [-8, -7],
    [8, -7],
    [10, 1],
    [0, 11],
    [-10, 1]
  ];
  sbInkPolygonPath(ctx, crest, 151, 0.4);
  ctx.fill();
  ctx.strokeStyle = p.ink;
  ctx.lineWidth = 2;
  ctx.stroke();

  // لمعان حبري مائل داخل الشارة
  sbInkStroke(ctx, -4, -3, 1, -3, 1.8, p.cardLight, 157, 0.2);
  ctx.restore();

  // مسامير/دبابيس الحبر عند الزوايا
  const rivets = [
    [-10, -21],
    [11, -20],
    [-10, 12],
    [11, 13]
  ];
  for (let i = 0; i < rivets.length; i++) {
    ctx.fillStyle = p.ink;
    ctx.beginPath();
    ctx.arc(rivets[i][0], rivets[i][1], 1.7, 0, Math.PI * 2);
    ctx.fill();
  }

  // الشقوق حسب shieldHits (0..2)
  if (hits >= 1) {
    sbDrawShieldCracks1(ctx, p);
  }
  if (hits >= 2) {
    sbDrawShieldCracks2(ctx, t, state, p);
  }

  ctx.restore();

  // خط خارجي حبري سميك ومقروء من أول نظرة
  ctx.strokeStyle = p.ink;
  ctx.lineWidth = 3.2;
  sbInkPolygonPath(ctx, outline, 137, 0.65);
  ctx.stroke();

  // خط حبر رفيع إضافي خارجي لإحساس الرسم باليد
  ctx.strokeStyle = p.ink;
  ctx.globalAlpha = 0.28;
  ctx.lineWidth = 1.2;
  sbInkPolygonPath(ctx, outline, 191, 1.5);
  ctx.stroke();
  ctx.globalAlpha = 1;

  ctx.restore();
}

function sbDrawStrap(ctx, x1, y1, x2, y2, thickness, p) {
  ctx.save();
  ctx.fillStyle = p.accent;
  ctx.strokeStyle = p.ink;
  ctx.lineWidth = 1.8;
  const half = thickness * 0.5;
  const pts = [
    [x1, y1 - half],
    [x2, y2 - half],
    [x2, y2 + half],
    [x1, y1 + half]
  ];
  sbInkPolygonPath(ctx, pts, y1 * 2.1, 0.35);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function sbDrawShieldCracks1(ctx, p) {
  // بقعة ارتطام خفيفة وشق رئيسي مائل
  ctx.save();
  ctx.fillStyle = p.accentDark;
  ctx.globalAlpha = 0.25;
  ctx.beginPath();
  ctx.arc(6, -12, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  ctx.strokeStyle = p.ink;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(16, -24);
  ctx.lineTo(8, -14);
  ctx.lineTo(4, -5);
  ctx.lineTo(-4, 2);
  ctx.lineTo(-9, 9);
  ctx.stroke();

  // تفرعات صغيرة
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(8, -14);
  ctx.lineTo(13, -7);
  ctx.moveTo(4, -5);
  ctx.lineTo(9, 2);
  ctx.moveTo(-4, 2);
  ctx.lineTo(-12, 1);
  ctx.stroke();
  ctx.restore();
}

function sbDrawShieldCracks2(ctx, t, state, p) {
  ctx.save();
  // كدمة حبر داكنة أكبر
  ctx.fillStyle = p.ink;
  ctx.globalAlpha = 0.22;
  ctx.beginPath();
  ctx.ellipse(2, -6, 9, 7, 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  // شبكة شقوق عميقة عبر معظم الدرع
  ctx.strokeStyle = p.ink;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(-14, -22);
  ctx.lineTo(-5, -11);
  ctx.lineTo(4, -5);
  ctx.lineTo(14, 9);
  ctx.lineTo(17, 17);
  ctx.stroke();

  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.moveTo(-5, -11);
  ctx.lineTo(-11, -3);
  ctx.moveTo(4, -5);
  ctx.lineTo(-1, 13);
  ctx.lineTo(-6, 28);
  ctx.moveTo(8, 1);
  ctx.lineTo(16, -2);
  ctx.moveTo(-1, 13);
  ctx.lineTo(7, 22);
  ctx.stroke();

  // خط إبراز فاتح على حافة الشق ليبدو عميقًا
  ctx.strokeStyle = p.paper;
  ctx.globalAlpha = 0.65;
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  ctx.moveTo(-13, -20.5);
  ctx.lineTo(-4, -9.5);
  ctx.lineTo(5, -3.5);
  ctx.stroke();

  // اهتزاز فتات كرتوني خفيف قرب الكسر
  if (state !== 'dead') {
    const drift = (t * 1.4) % 1;
    ctx.globalAlpha = (1 - drift) * 0.8;
    ctx.fillStyle = p.accent;
    ctx.fillRect(10 + drift * 4, -25 + drift * 8, 3, 2.2);
    ctx.fillStyle = p.cardShade;
    ctx.fillRect(-10 - drift * 3, 4 + drift * 9, 2.5, 2.5);
  }
  ctx.restore();
}

function sbDrawBrokenShards(ctx, p) {
  // قطعة سفلية كبيرة من الدرع المكسور
  ctx.save();
  ctx.translate(16, -3);
  ctx.rotate(0.2);
  const shardA = [
    [-12, -5],
    [10, -7],
    [14, 3],
    [-14, 5]
  ];
  ctx.fillStyle = p.cardLight;
  sbInkPolygonPath(ctx, shardA, 211, 0.5);
  ctx.fill();
  ctx.strokeStyle = p.ink;
  ctx.lineWidth = 2.1;
  ctx.stroke();
  sbInkStroke(ctx, -9, -1, 9, -2, 3.2, p.accent, 213, 0.3);
  ctx.restore();

  // قطعة ثانية أصغر
  ctx.save();
  ctx.translate(31, -2);
  ctx.rotate(-0.42);
  const shardB = [
    [-8, -4],
    [6, -6],
    [9, 2],
    [-6, 4]
  ];
  ctx.fillStyle = p.cardMid;
  sbInkPolygonPath(ctx, shardB, 223, 0.45);
  ctx.fill();
  ctx.strokeStyle = p.ink;
  ctx.lineWidth = 1.9;
  ctx.stroke();
  ctx.restore();
}

function sbDrawStunMarks(ctx, head, t, p) {
  ctx.save();
  ctx.translate(head.x, head.y - 22);
  for (let i = 0; i < 3; i++) {
    const a = t * 4.5 + (i * Math.PI * 2) / 3;
    const sx = Math.cos(a) * 14;
    const sy = Math.sin(a) * 4.5;
    ctx.strokeStyle = i === 0 ? p.accent : p.ink;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(sx - 3, sy);
    ctx.lineTo(sx + 3, sy);
    ctx.moveTo(sx, sy - 3);
    ctx.lineTo(sx, sy + 3);
    ctx.stroke();
  }
  ctx.restore();
}

function sbDrawBashArcs(ctx, shield, intensity, p) {
  ctx.save();
  ctx.translate(shield.x + 18, shield.y - 2);
  ctx.globalAlpha = Math.min(1, intensity * 0.95);

  ctx.strokeStyle = p.accent;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.arc(-10, 0, 26, -0.75, 0.72);
  ctx.stroke();

  ctx.strokeStyle = p.ink;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.arc(-6, 0, 32, -0.58, 0.55);
  ctx.stroke();

  // شظايا حبرية سريعة أمام الدرع
  for (let i = 0; i < 3; i++) {
    const ang = -0.45 + i * 0.45;
    const r1 = 22;
    const r2 = 34 + intensity * 7;
    sbInkStroke(
      ctx,
      Math.cos(ang) * r1 - 4,
      Math.sin(ang) * r1,
      Math.cos(ang) * r2,
      Math.sin(ang) * r2,
      2,
      p.ink,
      241 + i * 7,
      0.3
    );
  }
  ctx.restore();
}

function sbDrawDead(ctx, t, p) {
  // بقعة حبر هادئة متسربة أسفل الجثة
  ctx.save();
  ctx.fillStyle = p.ink;
  ctx.globalAlpha = p.isFlash ? 0.25 : 0.18;
  ctx.beginPath();
  ctx.ellipse(-6, -2, 30, 4.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // الدرع المحطم بجانب الشخصية
  sbDrawBrokenShards(ctx, p);

  // الجثة ممددة على الأرض
  const hip = { x: -2, y: -6 };
  const neck = { x: -30, y: -11 };
  const head = { x: -42, y: -12 };

  // الساقان
  sbDrawLimb(ctx, hip, { x: 14, y: -10 }, { x: 28, y: -2 }, 6, p.ink, 301);
  sbDrawLimb(ctx, hip, { x: 10, y: -4 }, { x: 23, y: -1 }, 5.6, p.ink, 309);
  sbDrawFoot(ctx, { x: 28, y: -1 }, p.ink);

  // الجذع والوشاح
  sbDrawTorso(ctx, hip, neck, p);

  // الذراعان
  sbDrawLimb(ctx, { x: -26, y: -10 }, { x: -16, y: -3 }, { x: -4, y: -2 }, 5, p.ink, 317);
  sbDrawLimb(ctx, { x: -28, y: -10 }, { x: -40, y: -3 }, { x: -51, y: -2 }, 4.8, p.ink, 323);

  // الرأس مع عيون X
  sbDrawHead(ctx, head, -1.48, 'dead', t, p);

  // خيط حبر صغير متلاشٍ فوق الدرع المكسور
  ctx.save();
  const wisp = (t * 0.7) % 1;
  ctx.strokeStyle = p.ink;
  ctx.globalAlpha = (1 - wisp) * 0.22;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(18, -6 - wisp * 16);
  ctx.quadraticCurveTo(22, -12 - wisp * 16, 17, -18 - wisp * 16);
  ctx.stroke();
  ctx.restore();
}