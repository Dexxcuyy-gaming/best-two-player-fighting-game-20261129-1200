// The fight itself: hit detection, hitstop, rounds and the timer.
// A move only lands while it is in its active frames, the attacker is on the ground
// (or the special, which launches), and the defender is in front of the attacker.
// A defender holding block toward the attacker blocks: chip damage, no launch, a
// short blockstun and a blue spark instead of a yellow one.
import { FIELD, HITSTOP, MOVES, ROUND_TIME, ROUNDS_TO_WIN } from './config.js';
import { applyHit, frontEdge, movePhase, STATE_ATTACK, STATE_BLOCK, STATE_KO } from './fighters.js';

export const EVENT_HIT = 1;
export const EVENT_BLOCK = 2;
export const EVENT_KO = 4;
export const EVENT_ROUND_END = 8;
export const EVENT_MATCH_END = 16;

/** A fresh match: round 1, both fighters at full health, 60 seconds on the clock. */
export function createMatch() {
  return {
    round: 1,
    timer: ROUND_TIME,
    phase: 'intro', // intro | fight | roundEnd | matchEnd
    phaseTime: 0,
    winner: null, // 'ember' | 'frost' | null
    roundWinner: null,
    hitstop: 0, // frames of frozen action left
    shake: 0, // screen shake left, in pixels
    events: 0,
  };
}

/** True when the defender is blocking toward the attacker. */
export function isBlocking(defender, attacker, input) {
  if (defender.state !== STATE_BLOCK) return false;
  if (!input.block) return false;
  // Block only counts while facing the attacker.
  return defender.facing === (attacker.x >= defender.x ? 1 : -1);
}

/**
 * One fixed step of the fight. `inputs` is { p1, p2 } of held keys; `onHit` is called
 * with (attacker, defender, moveName, result, sparkX, sparkY) for every landed hit so
 * the world can spawn sparks and the sound can play. Returns the events bitmask.
 */
export function stepFight(match, a, b, inputs, dt, onHit) {
  let events = 0;
  match.events = 0;

  if (match.phase === 'intro') {
    match.phaseTime += dt;
    if (match.phaseTime >= 1.2) {
      match.phase = 'fight';
      match.phaseTime = 0;
    }
    return 0;
  }
  if (match.phase === 'roundEnd' || match.phase === 'matchEnd') {
    match.phaseTime += dt;
    if (match.phase === 'roundEnd' && match.phaseTime >= 2.2) {
      if (a.roundsWon >= ROUNDS_TO_WIN || b.roundsWon >= ROUNDS_TO_WIN) {
        match.phase = 'matchEnd';
        match.winner = a.roundsWon >= ROUNDS_TO_WIN ? a.kind : b.kind;
        match.phaseTime = 0;
        events |= EVENT_MATCH_END;
      } else {
        match.round += 1;
        match.timer = ROUND_TIME;
        match.phase = 'intro';
        match.phaseTime = 0;
        a.health = 100;
        b.health = 100;
        a.x = FIELD.width * 0.32;
        b.x = FIELD.width * 0.68;
        a.y = 0;
        b.y = 0;
        a.vx = 0;
        b.vx = 0;
        a.vy = 0;
        b.vy = 0;
        a.state = 'idle';
        b.state = 'idle';
        a.stateFrame = 0;
        b.stateFrame = 0;
        a.move = null;
        b.move = null;
      }
    }
    return events;
  }

  // Hitstop freezes everything except the timer.
  if (match.hitstop > 0) {
    match.hitstop -= 1;
    return 0;
  }

  match.timer -= dt;
  if (match.timer <= 0) {
    match.timer = 0;
    endRound(match, a, b, a.health === b.health ? null : a.health > b.health ? a : b);
    return EVENT_ROUND_END;
  }

  // Attack resolution: each fighter's active frames against the other.
  for (const [attacker, defender, input] of [[a, b, inputs.p2], [b, a, inputs.p1]]) {
    if (attacker.state !== STATE_ATTACK || !attacker.move) continue;
    if (movePhase(attacker) !== 'active' || attacker.moveHitDone) continue;
    const move = MOVES[attacker.move];
    const reach = frontEdge(attacker) + attacker.facing * move.reach;
    const near = attacker.facing === 1 ? defender.x - defender.width / 2 : defender.x + defender.width / 2;
    const far = attacker.facing === 1 ? defender.x + defender.width / 2 : defender.x - defender.width / 2;
    const inRange = attacker.facing === 1
      ? reach >= near && frontEdge(attacker) <= far
      : reach <= near && frontEdge(attacker) >= far;
    const verticalOverlap = Math.abs(defender.y - attacker.y) < 120;
    if (!inRange || !verticalOverlap) continue;
    attacker.moveHitDone = true;
    const blocked = isBlocking(defender, attacker, input);
    const result = applyHit(defender, attacker.move, blocked);
    match.hitstop = blocked ? HITSTOP.block : HITSTOP[attacker.move];
    if (attacker.move !== 'jab') match.shake = attacker.move === 'special' ? 10 : 6;
    const sparkX = attacker.facing === 1 ? Math.min(reach, far) : Math.max(reach, far);
    const sparkY = FIELD.groundY - defender.y - defender.height * 0.62;
    if (onHit) onHit(attacker, defender, attacker.move, result, sparkX, sparkY);
    events |= blocked ? EVENT_BLOCK : EVENT_HIT;
    if (result.ko) {
      endRound(match, a, b, attacker);
      events |= EVENT_KO | EVENT_ROUND_END;
      return events;
    }
  }

  match.shake = Math.max(0, match.shake - dt * 40);
  return events;
}

/** Close a round: credit the winner, count the round win, move to the end phase. */
function endRound(match, a, b, winner) {
  match.phase = 'roundEnd';
  match.phaseTime = 0;
  if (winner) {
    winner.roundsWon += 1;
    match.roundWinner = winner.kind;
  } else {
    match.roundWinner = null;
  }
  if (a.state !== STATE_KO) a.state = 'idle';
  if (b.state !== STATE_KO) b.state = 'idle';
  a.move = null;
  b.move = null;
}
