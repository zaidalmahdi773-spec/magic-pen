// $P point-cloud gesture recognizer. Loaded as a classic script; everything is global.
const RECOGNIZER_POINT_EPSILON = 1e-9; // Thresholds below this mean zero length/size.

// Flattens strokes (either {x,y,t} objects or [x,y] pairs) into {x,y,strokeId}.
// Throws on malformed data; callers convert that into a null/invalid result.
function flattenStrokes(strokes) {
  if (!Array.isArray(strokes)) throw new Error('strokes must be an array');
  const flat = [];
  for (let strokeId = 0; strokeId < strokes.length; strokeId++) {
    const stroke = strokes[strokeId];
    if (!Array.isArray(stroke)) throw new Error('stroke must be an array');
    for (let i = 0; i < stroke.length; i++) {
      const point = stroke[i];
      let x;
      let y;
      if (Array.isArray(point)) {
        x = point[0];
        y = point[1];
      } else if (point && typeof point === 'object') {
        x = point.x;
        y = point.y;
      } else {
        throw new Error('point must be an array or object');
      }
      if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) {
        throw new Error('point coordinates must be finite numbers');
      }
      flat.push({ x, y, strokeId });
    }
  }
  return flat;
}

// Resamples a flat cloud to exactly n points, spaced evenly along each stroke path.
// Stroke-to-stroke gaps are not part of the path. Returns null for zero-length paths.
function resampleCloud(points, n) {
  if (!Array.isArray(points) || points.length === 0 || !Number.isInteger(n) || n < 2) return null;
  let pathLength = 0;
  for (let i = 1; i < points.length; i++) {
    if (points[i].strokeId !== points[i - 1].strokeId) continue;
    pathLength += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  }
  if (!(pathLength > RECOGNIZER_POINT_EPSILON)) return null;

  const interval = pathLength / (n - 1);
  const working = points.map((p) => ({ x: p.x, y: p.y, strokeId: p.strokeId }));
  const out = [{ x: working[0].x, y: working[0].y, strokeId: working[0].strokeId }];
  let D = 0;
  let i = 1;
  while (i < working.length && out.length < n - 1) {
    const prev = working[i - 1];
    const cur = working[i];
    if (prev.strokeId !== cur.strokeId) {
      i++;
      continue;
    }
    const d = Math.hypot(cur.x - prev.x, cur.y - prev.y);
    if (d <= 0) {
      i++;
      continue;
    }
    if (D + d >= interval) {
      const ratio = (interval - D) / d;
      const q = {
        x: prev.x + ratio * (cur.x - prev.x),
        y: prev.y + ratio * (cur.y - prev.y),
        strokeId: cur.strokeId,
      };
      out.push(q);
      working.splice(i, 0, q);
      D = 0;
    } else {
      D += d;
    }
    i++;
  }

  // End with the last original point, then pad/trim to exactly n points.
  if (out.length === n - 1) {
    const last = working[working.length - 1];
    out.push({ x: last.x, y: last.y, strokeId: last.strokeId });
  }
  while (out.length < n) {
    const last = out[out.length - 1];
    out.push({ x: last.x, y: last.y, strokeId: last.strokeId });
  }
  if (out.length > n) out.length = n;
  return out;
}

// Uniformly scales to max(width, height) = 1, then centers at (0, 0).
function normalizeCloud(points) {
  if (!Array.isArray(points) || points.length === 0) return null;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  const size = Math.max(maxX - minX, maxY - minY);
  if (!(size > RECOGNIZER_POINT_EPSILON)) return null;

  const scaled = points.map((p) => ({
    x: (p.x - minX) / size,
    y: (p.y - minY) / size,
    strokeId: p.strokeId,
  }));
  let sumX = 0;
  let sumY = 0;
  for (const p of scaled) {
    sumX += p.x;
    sumY += p.y;
  }
  const cx = sumX / scaled.length;
  const cy = sumY / scaled.length;
  return scaled.map((p) => ({ x: p.x - cx, y: p.y - cy, strokeId: p.strokeId }));
}

// Shared preparation for templates and inputs; returns null on any invalid data.
function preparePoints(strokes, n) {
  try {
    const flat = flattenStrokes(strokes);
    if (flat.length === 0) return null;
    const resampled = resampleCloud(flat, n);
    if (!resampled) return null;
    return normalizeCloud(resampled);
  } catch (error) {
    return null;
  }
}

// $P greedy cloud matching from a start index; returns the weighted distance sum.
function cloudDistance(a, b, start) {
  const n = a.length;
  const matched = new Array(n).fill(false);
  let sum = 0;
  for (let k = 0; k < n; k++) {
    const idx = (start + k) % n;
    const p = a[idx];
    let bestSq = Infinity;
    let bestJ = -1;
    for (let j = 0; j < n; j++) {
      if (matched[j]) continue;
      const dx = p.x - b[j].x;
      const dy = p.y - b[j].y;
      const distSq = dx * dx + dy * dy;
      if (distSq < bestSq) {
        bestSq = distSq;
        bestJ = j;
      }
    }
    matched[bestJ] = true;
    const weight = 1 - k / n;
    sum += weight * Math.sqrt(bestSq);
  }
  return sum;
}

// Minimum weighted cloud distance over step-spaced start indices, normalized by weight sum.
function pointCloudDistance(a, b, n, epsilon) {
  const count = n || a.length;
  const eps = typeof epsilon === 'number' ? epsilon : CONFIG.recognizer.epsilon;
  const step = Math.max(1, Math.floor(Math.pow(count, 1 - eps)));
  let minimum = Infinity;
  for (let i = 0; i < count; i += step) {
    const d1 = cloudDistance(a, b, i);
    const d2 = cloudDistance(b, a, i);
    if (d1 < minimum) minimum = d1;
    if (d2 < minimum) minimum = d2;
  }
  return minimum / ((count + 1) / 2);
}

class GestureRecognizer {
  constructor(samples = [], options = {}) {
    const base = CONFIG.recognizer;
    const opts = options || {};
    this.settings = {
      pointCount: Number.isFinite(opts.pointCount) ? opts.pointCount : base.pointCount,
      epsilon: Number.isFinite(opts.epsilon) ? opts.epsilon : base.epsilon,
      maxDistance: Number.isFinite(opts.maxDistance) ? opts.maxDistance : base.maxDistance,
      minMargin: Number.isFinite(opts.minMargin) ? opts.minMargin : base.minMargin,
    };
    this.templates = [];
    this.skipped = [];
    this.templateCount = 0;
    this.labels = [];

    const list = Array.isArray(samples) ? samples : [];
    for (let index = 0; index < list.length; index++) {
      const sample = list[index];
      const label = sample && typeof sample.label === 'string' ? sample.label : null;
      const points = sample ? preparePoints(sample.strokes, this.settings.pointCount) : null;
      if (!points || !label || label.length === 0) {
        this.skipped.push({ index, label, reason: 'invalid' });
        continue;
      }
      this.templates.push({ label, points });
    }
    this.refreshIndex();
  }

  refreshIndex() {
    this.templateCount = this.templates.length;
    const set = new Set();
    for (const template of this.templates) set.add(template.label);
    this.labels = Array.from(set).sort();
  }

  addSample(label, strokes) {
    if (typeof label !== 'string') return false;
    const trimmedLabel = label.trim();
    if (trimmedLabel.length === 0) return false;
    const points = preparePoints(strokes, this.settings.pointCount);
    if (!points) return false;
    this.templates.push({ label: trimmedLabel, points });
    this.refreshIndex();
    return true;
  }

  emptyResult() {
    return {
      accepted: false,
      label: null,
      reason: null,
      best: null,
      second: null,
      distance: null,
      score: 0,
      margin: null,
      distances: {},
    };
  }

  recognize(gesture) {
    const result = this.emptyResult();
    try {
      const strokes = gesture && typeof gesture === 'object' ? gesture.strokes : undefined;
      if (!Array.isArray(strokes) || strokes.length === 0) {
        result.reason = 'invalid';
        return result;
      }
      const input = preparePoints(strokes, this.settings.pointCount);
      if (!input) {
        result.reason = 'invalid';
        return result;
      }
      if (this.templates.length === 0) {
        result.reason = 'no_templates';
        return result;
      }

      const n = this.settings.pointCount;
      const epsilon = this.settings.epsilon;
      const distances = {};
      const bestPerLabel = {};
      let best = null;

      for (let i = 0; i < this.templates.length; i++) {
        const template = this.templates[i];
        const distance = pointCloudDistance(input, template.points, n, epsilon);
        if (!(template.label in distances) || distance < distances[template.label]) {
          distances[template.label] = distance;
        }
        if (!(template.label in bestPerLabel) || distance < bestPerLabel[template.label]) {
          bestPerLabel[template.label] = distance;
        }
        if (!best || distance < best.distance) {
          best = { label: template.label, distance, templateIndex: i };
        }
      }

      let second = null;
      for (const label of Object.keys(bestPerLabel)) {
        if (label === best.label) continue;
        const distance = bestPerLabel[label];
        if (!second || distance < second.distance) second = { label, distance };
      }

      let margin;
      if (!second) {
        margin = 1;
      } else if (second.distance === 0) {
        margin = 0;
      } else {
        margin = (second.distance - best.distance) / second.distance;
      }
      const score = Math.max(0, 1 - best.distance / this.settings.maxDistance);

      result.best = best;
      result.second = second;
      result.distance = best.distance;
      result.score = score;
      result.margin = margin;
      result.distances = distances;

      if (best.distance <= this.settings.maxDistance && margin >= this.settings.minMargin) {
        result.accepted = true;
        result.label = best.label;
        result.reason = null;
      } else {
        result.accepted = false;
        result.label = null;
        result.reason = best.distance > this.settings.maxDistance ? 'too_far' : 'ambiguous';
      }
      return result;
    } catch (error) {
      return this.emptyResultWithReason('invalid');
    }
  }

  emptyResultWithReason(reason) {
    const result = this.emptyResult();
    result.reason = reason;
    return result;
  }
}

// Statistics over a numeric array: min, median, p90 (linear interpolation), max.
function computeStats(values) {
  if (!values || values.length === 0) return { min: null, median: null, p90: null, max: null };
  const sorted = values.slice().sort((a, b) => a - b);
  const at = (q) => {
    const pos = q * (sorted.length - 1);
    const lo = Math.floor(pos);
    const hi = Math.ceil(pos);
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
  };
  return {
    min: sorted[0],
    median: at(0.5),
    p90: at(0.9),
    max: sorted[sorted.length - 1],
  };
}

// Leave-one-out cross validation over samples: returns a plain report, prints nothing.
function evaluateLeaveOneOut(samples, options = {}) {
  const list = Array.isArray(samples) ? samples : [];
  const base = CONFIG.recognizer;
  const opts = options || {};
  const minMarginCurrent = Number.isFinite(opts.minMargin) ? opts.minMargin : base.minMargin;
  const report = {
    total: list.length,
    correct: 0,
    wrong: 0,
    rejected: 0,
    rejectedByReason: {},
    perLabel: {},
    confusion: {},
    distanceStats: {},
    suggestion: { maxDistance: null, minMargin: minMarginCurrent },
  };
  const warnings = [];
  const labelCounts = {};
  for (const sample of list) {
    const label = sample && typeof sample.label === 'string' ? sample.label : '?';
    labelCounts[label] = (labelCounts[label] || 0) + 1;
    if (!report.perLabel[label]) report.perLabel[label] = { total: 0, correct: 0, wrong: 0, rejected: 0 };
    if (!report.confusion[label]) report.confusion[label] = {};
    if (!report.distanceStats[label]) report.distanceStats[label] = { sameLabel: [], otherLabel: [] };
  }
  for (const label of Object.keys(labelCounts)) {
    if (labelCounts[label] < 2) {
      warnings.push(`التسمية "${label}" لديها ${labelCounts[label]} عينة فقط (المطلوب عينتان على الأقل).`);
    }
  }

  for (let i = 0; i < list.length; i++) {
    const sample = list[i];
    const trueLabel = sample && typeof sample.label === 'string' ? sample.label : '?';
    const others = list.filter((_, index) => index !== i);
    const recognizer = new GestureRecognizer(others, opts);
    const result = recognizer.recognize(sample);
    const entry = report.perLabel[trueLabel];
    entry.total++;
    if (result.accepted) {
      if (result.label === trueLabel) {
        report.correct++;
        entry.correct++;
      } else {
        report.wrong++;
        entry.wrong++;
      }
      report.confusion[trueLabel][result.label] = (report.confusion[trueLabel][result.label] || 0) + 1;
    } else {
      report.rejected++;
      entry.rejected++;
      const reason = result.reason || 'invalid';
      report.rejectedByReason[reason] = (report.rejectedByReason[reason] || 0) + 1;
      report.confusion[trueLabel].rejected = (report.confusion[trueLabel].rejected || 0) + 1;
    }

    const labelDistances = result.distances || {};
    if (typeof labelDistances[trueLabel] === 'number') {
      report.distanceStats[trueLabel].sameLabel.push(labelDistances[trueLabel]);
    }
    let nearestOther = null;
    for (const label of Object.keys(labelDistances)) {
      if (label === trueLabel) continue;
      if (nearestOther === null || labelDistances[label] < nearestOther) nearestOther = labelDistances[label];
    }
    if (nearestOther !== null) report.distanceStats[trueLabel].otherLabel.push(nearestOther);
  }

  const sameStats = {};
  const otherStats = {};
  const p90s = [];
  const otherMedians = [];
  for (const label of Object.keys(report.distanceStats)) {
    sameStats[label] = computeStats(report.distanceStats[label].sameLabel);
    otherStats[label] = computeStats(report.distanceStats[label].otherLabel);
    report.distanceStats[label] = { sameLabel: sameStats[label], otherLabel: otherStats[label] };
    if (sameStats[label].p90 !== null) p90s.push(sameStats[label].p90);
    if (otherStats[label].median !== null) otherMedians.push(otherStats[label].median);
  }

  const warningParts = warnings.slice();
  let suggestedMax = null;
  if (p90s.length > 0) {
    const raw = 1.15 * Math.max(...p90s);
    if (otherMedians.length > 0) {
      const cap = Math.min(...otherMedians);
      if (raw < cap) {
        suggestedMax = raw;
      } else {
        suggestedMax = (raw + cap) / 2;
        warningParts.push(`تعارض في maxDistance المقترح: 1.15*max(p90)=${raw.toFixed(4)} ليس أقل من min(other median)=${cap.toFixed(4)}؛ استُخدمت نقطة المنتصف ${suggestedMax.toFixed(4)}.`);
      }
    } else {
      suggestedMax = raw;
    }
  }
  report.suggestion = { maxDistance: suggestedMax, minMargin: minMarginCurrent };
  if (warningParts.length > 0) report.suggestion.warning = warningParts.join(' ');
  return report;
}
