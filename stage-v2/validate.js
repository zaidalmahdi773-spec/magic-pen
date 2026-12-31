'use strict';

// Level prove-out (task 18). It answers three questions and says clearly what
// it cannot prove:
//   1. Can the player finish the level (a connected walkable path)?
//   2. Can every door open without a soft lock (a plate, a lever, a target…)?
//   3. Is no drawing needed before the player can learn it?
// Jumps, fights and timing are NOT simulated: the report lists them as unproven.

const VALIDATE_STARTERS = Object.freeze(['bridge', 'slash']);

function validateStep(level) {
  return 25;
}

function levelSegments(level) {
  return Array.isArray(level.ground) ? level.ground : [];
}

function levelPlatforms(level) {
  return Array.isArray(level.platforms) ? level.platforms : [];
}

function levelBridges(level) {
  const list = Array.isArray(level.elements) ? level.elements : [];
  return list.filter((el) => el && el.type === 'bridge').map((el) => ({ x: el.x, w: el.w || 180, y: el.y }));
}

// A column is walkable when the ground, a platform or a bridge covers it.
function walkableAt(level, x) {
  for (const seg of levelSegments(level)) if (x >= seg.x1 && x <= seg.x2) return true;
  for (const pl of levelPlatforms(level)) if (x >= pl.x && x <= pl.x + pl.w) return true;
  for (const b of levelBridges(level)) if (x >= b.x && x <= b.x + b.w) return true;
  return false;
}

function doorOpeners(level, doorId) {
  const openers = [];
  const door = (level.doors || []).find((d) => d && d.id === doorId);
  if (door && door.drawable === true) openers.push('رسمة الباب (drawable)');
  for (const plate of level.plates || []) if (plate.door === doorId) openers.push(`plate@${plate.x}`);
  for (const el of level.elements || []) {
    if (el && el.type === 'target' && el.target === doorId) openers.push(`target@${el.x}`);
    if (el && el.type === 'lever' && Array.isArray(el.do)) {
      if (el.do.some((a) => a && a.type === 'openDoor' && a.door === doorId)) openers.push(`lever@${el.x}`);
    }
  }
  for (const ev of level.events || []) {
    if (Array.isArray(ev.do) && ev.do.some((a) => a && a.type === 'openDoor' && a.door === doorId)) openers.push(`event:${ev.id}`);
  }
  return openers;
}

function pageX(level, gesture) {
  const page = (level.pages || []).find((pg) => pg && pg.gesture === gesture);
  if (page) return page.x;
  // A start event can teach a drawing without a sketchbook page (task 22).
  for (const ev of level.events || []) {
    if (!ev || !Array.isArray(ev.do)) continue;
    if (!ev.do.some((a) => a && a.type === 'grantPage' && a.gesture === gesture)) continue;
    if (ev.on && ev.on.type === 'enter' && Number.isFinite(ev.on.x1)) return ev.on.x1;
    return 0;
  }
  return null;
}

// Every drawing an element, enemy or hazard needs at a position (task 20).
// `anyOf` lists the drawings that can solve it: a fire patch burns with fire or
// a shock, a gear jams with a rock or resets with a shock, and so on.
function levelDrawingNeeds(level) {
  const needs = [];
  const plates = level.plates || [];
  if (plates.length) {
    needs.push({ anyOf: ['rock'], x: Math.min(...plates.map((p) => p.x)), why: 'البلاطة تحتاج صخرة' });
  }
  for (const pool of level.water || []) {
    if (pool && Number.isFinite(pool.x1)) needs.push({ anyOf: ['strike'], x: pool.x1, why: 'الماء يحتاج صعقة' });
  }
  for (const rope of level.ropes || []) {
    if (rope && Number.isFinite(rope.x)) needs.push({ anyOf: ['slash'], x: rope.x, why: 'الحبل يحتاج قطعًا' });
  }
  const spawns = [...(level.enemySpawns || [])];
  for (const group of Object.values(level.enemyGroups || {})) {
    if (Array.isArray(group)) spawns.push(...group);
  }
  for (const enemy of spawns) {
    if (enemy && enemy.type === 'shieldBearer') {
      needs.push({ anyOf: ['rock'], x: enemy.x, why: 'حامل الدرع يحتاج ضربة من فوق (صخرة)' });
    }
  }
  for (const el of level.elements || []) {
    if (!el || !Number.isFinite(el.x)) continue;
    if (el.type === 'flammable') {
      needs.push({ anyOf: ['fire', 'strike'], x: el.x, why: 'البقعة القابلة للحرق تحتاج نارًا أو صعقة' });
    } else if (el.type === 'generator') {
      needs.push({ anyOf: ['strike', 'bow', 'rock'], x: el.x, why: 'المولد يحتاج صعقة أو قذيفة' });
    } else if (el.type === 'gear') {
      needs.push({ anyOf: ['rock', 'strike'], x: el.x, why: 'الترس يحتاج صخرة أو صعقة' });
    } else if (el.type === 'hang') {
      needs.push({ anyOf: ['slash'], x: el.x, why: 'الحبل المعلّق يحتاج قطعًا' });
    }
  }
  return needs;
}

function validatePlayable(level, options = {}) {
  const errors = [];
  const warnings = [];
  const proven = [];
  const unproven = [];
  const starters = Array.isArray(options.starters) ? options.starters : VALIDATE_STARTERS;
  // Drawings taught in an earlier level count as learned here.
  const known = [...new Set([...starters, ...(Array.isArray(options.known) ? options.known : [])])];
  if (!level || typeof level !== 'object') {
    return { ok: false, errors: ['المرحلة ليست كائنًا'], warnings, proven, unproven };
  }
  const where = `المرحلة ${level.id || '?'}`;

  // --- required fields ---
  if (!Number.isFinite(level.goalX)) errors.push(`${where}: goalX مطلوب`);
  if (!level.start || !Number.isFinite(level.start.x)) errors.push(`${where}: start.x مطلوب`);
  if (!level.world || !Number.isFinite(level.world.width)) errors.push(`${where}: world.width مطلوب`);
  if (!levelSegments(level).length) errors.push(`${where}: لا أرض (ground)`);

  // --- a connected walkable path ---
  let gapAt = null;
  if (level.start && Number.isFinite(level.start.x) && Number.isFinite(level.goalX)) {
    let gapRun = 0;
    for (let x = level.start.x; x <= level.goalX; x += validateStep(level)) {
      if (walkableAt(level, x)) { gapRun = 0; continue; }
      gapRun += validateStep(level);
      if (!gapAt && gapRun >= 60) gapAt = Math.round(x);
    }
  }
  if (gapAt === null) {
    proven.push('مسار الأرض متصل من البداية إلى الهدف');
  } else {
    warnings.push(`${where}: لا أرض عند x≈${gapAt} — قد يحتاج قفزًا أو منصة، وهذا غير مثبت`);
    unproven.push(`العبور عند x≈${gapAt}`);
  }

  // --- every door can open ---
  for (const door of level.doors || []) {
    if (!door || !door.id) continue;
    const openers = doorOpeners(level, door.id);
    if (!openers.length) errors.push(`${where}: الباب ${door.id} بلا مفتاح (بلاطة أو رافعة أو هدف أو حدث)`);
    else proven.push(`الباب ${door.id} له مفتاح (${openers.join('، ')})`);
  }

  // --- no drawing is needed before it can be learned ---
  for (const need of levelDrawingNeeds(level)) {
    const options = need.anyOf;
    const earlier = options.find((g) => known.includes(g));
    if (earlier) {
      if (!starters.includes(earlier)) proven.push(`رسمة ${earlier} متعلمة من مرحلة سابقة`);
      continue;
    }
    let solved = false;
    let late = null;
    for (const gesture of options) {
      const page = pageX(level, gesture);
      if (page === null) continue;
      if (page <= need.x) {
        proven.push(`صفحة ${gesture} عند x=${page} قبل موضع الحاجة`);
        solved = true;
        break;
      }
      if (late === null || page < late.page) late = { gesture, page };
    }
    if (solved) continue;
    const names = options.join('/');
    if (late) {
      errors.push(`${where}: ${need.why}، وصفحة ${late.gesture} عند x=${late.page} بعد موضع يحتاجها عند x=${need.x}`);
    } else {
      errors.push(`${where}: ${need.why}، ولا صفحة لرسمة ${names} في المرحلة`);
    }
  }

  // --- ink supply ---
  const ink = level.ink && typeof level.ink === 'object' ? level.ink : {};
  const grants = Array.isArray(level.inkGrants) ? level.inkGrants.length : 0;
  if (ink.max !== undefined && !(ink.max > 0)) errors.push(`${where}: ink.max يجب أن يكون أكبر من صفر`);
  if (ink.regen !== undefined && !(ink.regen >= 0)) errors.push(`${where}: ink.regen لا يكون سالبًا`);
  if (ink.max === undefined && grants === 0) {
    proven.push('لا شرط حبر خاص في هذه المرحلة (القيم العامة)');
  }

  // --- what the tool openly cannot prove ---
  unproven.push('قتال الأعداء وقوتهم');
  unproven.push('توقيت القفزات والمنصات المتحركة');
  unproven.push('كفاية الحبر في الطريق كله');
  if ((level.enemySpawns || []).length || (level.enemyGroups && Object.keys(level.enemyGroups).length)) {
    unproven.push('أن كل عدو يمكن الوصول إليه قبل البوابة');
  }
  if ((level.water || []).length) unproven.push('عبور الماء دون خسارة');
  if ((level.spikes || []).length) unproven.push('تجنب الأشواك');

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    proven,
    unproven,
    checked: ['الأرض والمسار', 'أبواب المرحلة', 'ترتيب تعلم الرسومات', 'أرقام الحبر'],
  };
}
