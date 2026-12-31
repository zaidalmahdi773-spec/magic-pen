'use strict';

// Data-driven stage events (task 11). An event is { id, on, if?, do, repeat? }.
// This file holds the rules only: it matches an event against a context and
// validates the event data. stage-setup.js applies the actions; nothing here
// reads S or the DOM.

// What can start an event.
//   enter { x1, x2 }   the hero enters a column range
//   kill  { group }    every enemy with that group tag is dead
//   key   { key }      a key code is pressed while playing (e.g. 'KeyE')
//   time  { at }       the level clock reaches `at` seconds
//   element { id }     a world element changed state (task 15)
//   target { id }      a far target was hit (task 15)
const EVENT_TRIGGERS = Object.freeze(['enter', 'kill', 'key', 'time', 'element', 'target']);

// What an event can do.
//   message   { text }        a toast line
//   openDoor  { door }        opens a door by id
//   closeDoor { door }        closes a door by id
//   show      { target }      shows an element by id
//   hide      { target }      hides an element by id
//   spawn     { group }       adds the enemies of a named group
//   grantPage { gesture }     teaches a drawing without a page pickup
//   goto      { level }       moves to another level
//   element   { id, on }      turns a world element on or off (task 15)
//   openGate  {}               opens the exit gate (task 02)
const EVENT_ACTIONS = Object.freeze(['message', 'openDoor', 'closeDoor', 'show', 'hide', 'spawn', 'grantPage', 'goto', 'element', 'openGate']);

// ctx: { heroX, kills, time, keys, groupAlive(tag), ink(id) }
function eventTriggerHolds(on, ctx) {
  if (!on) return false;
  if (on.type === 'enter') return ctx.heroX >= on.x1 && ctx.heroX <= on.x2;
  if (on.type === 'kill') return ctx.groupAlive(on.group) === 0;
  if (on.type === 'key') return Array.isArray(ctx.keys) && ctx.keys.includes(on.key);
  if (on.type === 'time') return ctx.time >= on.at;
  if (on.type === 'element') return Array.isArray(ctx.keys) && ctx.keys.includes(`element:${on.id}`);
  if (on.type === 'target') return Array.isArray(ctx.keys) && ctx.keys.includes(`target:${on.id}`);
  return false;
}

// if: { ink: 'self', atLeast: 50 } or { kills: 5 }.
function eventIfHolds(cond, ctx) {
  if (!cond) return true;
  if (cond.ink !== undefined) return ctx.ink(cond.ink) >= (cond.atLeast === undefined ? 1 : cond.atLeast);
  if (cond.kills !== undefined) return ctx.kills >= cond.kills;
  return true;
}

// Clear messages for a malformed event. options: { doors, groups, gestures, levelIds }
function validateStageEvent(event, options = {}) {
  const errors = [];
  const where = event && event.id ? `event ${event.id}` : 'event';
  if (!event || typeof event !== 'object') return [`${where}: not an object`];
  if (!event.id || typeof event.id !== 'string') errors.push(`${where}: id must be a non-empty string`);
  if (!event.on || typeof event.on !== 'object') {
    errors.push(`${where}: on is required`);
  } else if (!EVENT_TRIGGERS.includes(event.on.type)) {
    errors.push(`${where}: on.type must be one of ${EVENT_TRIGGERS.join(', ')}`);
  } else if (event.on.type === 'enter') {
    if (!Number.isFinite(event.on.x1) || !Number.isFinite(event.on.x2)) errors.push(`${where}: enter needs numeric x1 and x2`);
    else if (event.on.x1 > event.on.x2) errors.push(`${where}: enter x1 must not pass x2`);
  } else if (event.on.type === 'kill') {
    if (!event.on.group || typeof event.on.group !== 'string') errors.push(`${where}: kill needs a group name`);
  } else if (event.on.type === 'key') {
    if (!event.on.key || typeof event.on.key !== 'string') errors.push(`${where}: key needs a key code`);
  } else if (event.on.type === 'time') {
    if (!Number.isFinite(event.on.at) || event.on.at < 0) errors.push(`${where}: time needs at >= 0`);
  } else if (event.on.type === 'element' || event.on.type === 'target') {
    if (!event.on.id || typeof event.on.id !== 'string') errors.push(`${where}: ${event.on.type} needs an element id`);
  }
  if (event.if !== undefined) {
    const cond = event.if;
    if (!cond || typeof cond !== 'object') errors.push(`${where}: if must be an object`);
    else if (cond.ink !== undefined && !options.inks) errors.push(`${where}: if.ink needs an ink id`);
    else if (cond.ink !== undefined && options.inks && !options.inks.includes(cond.ink)) errors.push(`${where}: unknown ink "${cond.ink}"`);
    else if (cond.ink === undefined && cond.kills === undefined) errors.push(`${where}: if needs ink or kills`);
  }
  if (!Array.isArray(event.do) || event.do.length === 0) {
    errors.push(`${where}: do needs at least one action`);
    return errors;
  }
  for (const action of event.do) {
    if (!action || typeof action !== 'object') { errors.push(`${where}: every action must be an object`); continue; }
    if (!EVENT_ACTIONS.includes(action.type)) { errors.push(`${where}: unknown action "${action.type}" (use ${EVENT_ACTIONS.join(', ')})`); continue; }
    if (action.type === 'message' && (typeof action.text !== 'string' || !action.text)) errors.push(`${where}: message needs text`);
    if ((action.type === 'openDoor' || action.type === 'closeDoor') && options.doors && !options.doors.includes(action.door)) {
      errors.push(`${where}: unknown door "${action.door}"`);
    }
    if ((action.type === 'show' || action.type === 'hide') && !action.target) errors.push(`${where}: ${action.type} needs a target id`);
    if (action.type === 'spawn' && options.groups && !options.groups.includes(action.group)) errors.push(`${where}: unknown enemy group "${action.group}"`);
    if (action.type === 'grantPage' && (!action.gesture || (options.gestures && !options.gestures.includes(action.gesture)))) {
      errors.push(`${where}: unknown drawing "${action.gesture}"`);
    }
    if (action.type === 'goto' && options.levelIds && !options.levelIds.includes(action.level)) {
      errors.push(`${where}: unknown level "${action.level}"`);
    }
    if (action.type === 'element' && !action.id) errors.push(`${where}: element needs an id`);
  }
  return errors;
}
