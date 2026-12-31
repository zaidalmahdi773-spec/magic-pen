'use strict';

// Art port (task 16): background layers, animation source per character and
// the faint notebook lines. Everything falls back to the current drawing when
// no image, sprite sheet or code animation is registered.

const ART = Object.freeze({
  layerParts: ['back', 'mid', 'front'],
  states: ['idle', 'walk', 'attack', 'hurt', 'death'],
  notebook: { gap: 46, alpha: 0.055, color: '#0f172a', top: 96 },
  layerDefaultParallax: { back: 0.25, mid: 0.5, front: 0.85 },
});

// ---------- background layers ----------
// A level may carry `art.layers = { back: def, mid: def, front: def }`.
// A layer definition is { image } or { draw }, with `parallax` (0 stays
// still, 1 follows the camera) and optional `height`, `repeat` (default true).
function makeArtLayer(part, def) {
  if (!def) return null;
  const layer = {
    part,
    parallax: typeof def.parallax === 'number' ? def.parallax : ART.layerDefaultParallax[part] || 0.4,
    draw: typeof def.draw === 'function' ? def.draw : null,
    image: null,
    repeat: def.repeat !== false,
    height: def.height || VIEW.height,
    y: def.y || 0,
  };
  if (def.image && typeof Image !== 'undefined') {
    const img = new Image();
    img.src = def.image;
    layer.image = img;
  }
  return layer;
}

function loadArtLayers(config) {
  const out = { back: null, mid: null, front: null };
  if (!config || typeof config !== 'object') return out;
  for (const part of ART.layerParts) out[part] = makeArtLayer(part, config[part]);
  return out;
}

const ART_LAYERS = loadArtLayers(typeof LEVEL !== 'undefined' && LEVEL ? LEVEL.art && LEVEL.art.layers : null);

function artLayerOffset(parallax, camX) {
  return -(camX * (parallax === undefined ? ART.layerDefaultParallax.mid : parallax));
}

function drawArtLayers(ctx, part, S) {
  // Task 09: the demo campaign uses the deterministic 10-theme zone art.
  if (typeof drawZoneArtLayers === 'function' && drawZoneArtLayers(ctx, part, S)) return true;
  const layer = ART_LAYERS[part];
  if (!layer) return false;
  drawArtLayer(ctx, layer, S);
  return true;
}

function drawArtLayer(ctx, layer, S) {
  const camX = S.camX || 0;
  const offset = artLayerOffset(layer.parallax, camX);
  ctx.save();
  if (layer.draw) {
    layer.draw(ctx, { offset, camX, time: S.time || 0, width: VIEW.width, height: VIEW.height, layer });
  } else if (layer.image && layer.image.complete !== false && layer.image.width) {
    const scale = layer.height / layer.image.height;
    const w = layer.image.width * scale;
    if (!layer.repeat) {
      ctx.drawImage(layer.image, offset, layer.y, w, layer.height);
    } else {
      let x = offset % w;
      if (x > 0) x -= w;
      for (; x < VIEW.width; x += w) ctx.drawImage(layer.image, x, layer.y, w, layer.height);
    }
  }
  ctx.restore();
}

// Faint horizontal notebook lines above the ground (part of the art port).
function drawNotebookLines(ctx, S) {
  const camX = S.camX || 0;
  ctx.save();
  ctx.strokeStyle = ART.notebook.color;
  ctx.globalAlpha = ART.notebook.alpha;
  ctx.lineWidth = 1;
  const shift = -camX * 0.6;
  for (let y = ART.notebook.top; y < WORLD.floorY; y += ART.notebook.gap) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(VIEW.width, y);
    ctx.stroke();
  }
  ctx.globalAlpha = ART.notebook.alpha * 1.6;
  for (let x = (shift % 160 + 160) % 160; x < VIEW.width; x += 160) {
    ctx.beginPath();
    ctx.moveTo(x, ART.notebook.top);
    ctx.lineTo(x, WORLD.floorY);
    ctx.stroke();
  }
  ctx.restore();
}

// ---------- animations ----------
// An animation is either a function(ctx, opts) or a sprite sheet descriptor:
// { sprite: Image, frameW, frameH, fps, frames: { idle:[0], walk:[1,2] } }.
const ANIMATIONS = Object.create(null);

function registerAnimation(kind, state, anim) {
  if (!kind || !state) return false;
  if (!ANIMATIONS[kind]) ANIMATIONS[kind] = Object.create(null);
  ANIMATIONS[kind][state] = anim;
  return true;
}

function animationFor(kind, state) {
  const bag = ANIMATIONS[kind];
  return bag ? bag[state] || null : null;
}

function animFrameAt(anim, time) {
  const frames = (anim && anim.frames) || [];
  const list = Array.isArray(frames) ? frames : [];
  if (!list.length) return 0;
  const fps = anim.fps || 8;
  const index = Math.floor((time || 0) * fps) % list.length;
  return list[index];
}

const HERO_STATE_MAP = Object.freeze({
  idle: 'idle', run: 'walk', air: 'walk', land: 'walk', dash: 'walk',
  attack: 'attack', windup: 'attack', spin: 'attack', hurt: 'hurt', dead: 'death',
});

function heroArtState(p) {
  return HERO_STATE_MAP[p.state] || 'idle';
}

// Returns true when the art kit drew the character; false keeps the old look.
function drawCharacterAnimated(kind, state, ctx, opts) {
  const anim = animationFor(kind, state);
  if (!anim) return false;
  if (typeof anim === 'function') {
    anim(ctx, opts);
    return true;
  }
  const frame = animFrameAt(anim, opts.time);
  const fw = anim.frameW || 64;
  const fh = anim.frameH || 64;
  if (!anim.sprite) return false;
  const cols = Math.max(1, Math.floor((anim.sprite.width || fw) / fw));
  const sx = (frame % cols) * fw;
  const sy = Math.floor(frame / cols) * fh;
  const scale = opts.scale || 1;
  const w = fw * scale, h = fh * scale;
  ctx.save();
  ctx.translate(opts.x, opts.y);
  ctx.scale(opts.facing < 0 ? -1 : 1, 1);
  ctx.drawImage(anim.sprite, sx, sy, fw, fh, -w / 2, -h, w, h);
  ctx.restore();
  return true;
}
