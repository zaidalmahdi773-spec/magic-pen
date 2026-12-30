'use strict';

// Reaction rules (task 21). Tags: burning, electrified, wet, hidden.
// Materials: flammable, conductive, breakable. Every value of the table lives
// in data.js (REACTIONS); this file only matches a cause against the table.

function reactionRule(when) {
  const rules = (typeof REACTIONS !== 'undefined' && REACTIONS.rules) || [];
  const keys = when && typeof when === 'object' ? Object.keys(when) : [];
  for (const rule of rules) {
    let match = true;
    for (const key of keys) {
      if (rule.when[key] !== when[key]) { match = false; break; }
    }
    if (match && keys.length) return rule;
  }
  return null;
}

function reactionThen(when) {
  const rule = reactionRule(when);
  return rule ? rule.then : null;
}

function reactionTags() {
  return typeof REACTIONS !== 'undefined' ? REACTIONS.tags : [];
}

function reactionMaterials() {
  return typeof REACTIONS !== 'undefined' ? REACTIONS.materials : [];
}

// Which material an element or target has, if any.
function elementMaterial(el) {
  if (!el) return null;
  if (el.material && reactionMaterials().includes(el.material)) return el.material;
  if (el.type === 'flammable') return 'flammable';
  if (el.type === 'generator' || el.type === 'gear') return 'conductive';
  if (el.type === 'crate' || el.type === 'door') return 'breakable';
  return null;
}

// An equipped weapon is charged by any spell through the table, never by a
// special case in the cast code.
function weaponChargeFor(weapon, spell) {
  const then = reactionThen({ weapon, spell });
  if (!then) return null;
  return reactionTags().includes(then) ? then : null;
}

// A cast tag on a material returns what happens next (spread, shock, ...).
function materialReaction(material, tag) {
  if (!material || !tag) return null;
  return reactionThen({ material, tag });
}

function applyTag(target, tag) {
  if (!target || !reactionTags().includes(tag)) return false;
  target.tags = target.tags || {};
  if (target.tags[tag]) return false;
  target.tags[tag] = true;
  return true;
}

function hasTag(target, tag) {
  return Boolean(target && target.tags && target.tags[tag]);
}
