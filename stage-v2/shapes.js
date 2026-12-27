'use strict';

// Open-line classification for the free-draw stage. Pure: no DOM, no state.
// Contract: a straight line never turns into a scribble ('strike').
const LINE_RULES = Object.freeze({
  wallFromDeg: 60,      // below: surface, from here up: wall (no dead band)
  minSurfaceWidth: 76,
  minWallHeight: 72,
  minStraight: 0.6,     // needed to be a surface or a wall
  clearlyStraight: 0.85, // a short line this straight is rejected, not zapped
  minScribble: 86,
});

// m: { slope (degrees 0..90), width, height, length, straightness }
// Returns 'bridge' | 'wall' | 'strike' | null (null = no cast, no ink spent).
function classifyLine(m, rules = LINE_RULES) {
  if (m.straightness > rules.minStraight) {
    if (m.slope < rules.wallFromDeg && m.width >= rules.minSurfaceWidth) return 'bridge';
    if (m.slope >= rules.wallFromDeg && m.height >= rules.minWallHeight) return 'wall';
    if (m.straightness >= rules.clearlyStraight) return null;
  }
  return m.length > rules.minScribble ? 'strike' : null;
}
