// The world: two fighters, one match, sparks and dust. Pure logic — no DOM, no
// canvas — so the same step runs in the browser, in a Node play-test and in the
// screenshot scenes. The autopilot drives a fighter like a beginner: walk into
// range, jab, block sometimes, jump rarely, and throw the special when it is ready.
import { FIELD, MOVES, STEP } from './config.js';
import { createRandom } from './random.js';
import { createFighter, STATE_ATTACK, STATE_KO, stepFighter } from './fighters.js';
import { createMatch, EVENT_BLOCK, EVENT_HIT, EVENT_KO, stepFight } from './combat.js';

export const EVENT_OVER = 1;

/** A fresh world: Ember left, Frost right, round 1 about to begin. */
export function createWorld(random) {
  const world = {
    random: random ?? createRandom(1),
    ember: createFighter('ember', FIELD.width * 0.32, 1),
    frost: createFighter('frost', FIELD.width * 0.68, -1),
    match: createMatch(),
    sparks: [],
    dust: [],
    time: 0,
    hits: 0,
    blocks: 0,
    kos: 0,
  };
  return world;
}

/** Reset the world to a fresh match. */
export function resetWorld(world) {
  const fresh = createWorld(world.random);
  world.ember = fresh.ember;
  world.frost = fresh.frost;
  world.match = fresh.match;
  world.sparks = [];
  world.dust = [];
  world.time = 0;
  world.hits = 0;
  world.blocks = 0;
  world.kos = 0;
}

/** Spawn a hit spark at (x, y): yellow for a hit, blue for a block. */
export function spawnSpark(world, x, y, blocked) {
  const count = blocked ? 8 : 14;
  for (let i = 0; i < count; i += 1) {
    const angle = world.random.range(0, Math.PI * 2);
    const speed = world.random.range(120, blocked ? 260 : 420);
    world.sparks.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 60,
      life: world.random.range(0.18, 0.35),
      maxLife: 0.35,
      size: world.random.range(3, 7),
      blocked,
    });
  }
}

/** A puff of dust where a fighter lands or is knocked back. */
export function spawnDust(world, x, y) {
  for (let i = 0; i < 5; i += 1) {
    world.dust.push({
      x: x + world.random.range(-14, 14),
      y: y - world.random.range(0, 6),
      vx: world.random.range(-40, 40),
      vy: world.random.range(-70, -10),
      life: world.random.range(0.25, 0.5),
      maxLife: 0.5,
      size: world.random.range(4, 9),
    });
  }
}

/** Step the particles forward. */
function stepParticles(world, dt) {
  for (const list of [world.sparks, world.dust]) {
    for (let i = list.length - 1; i >= 0; i -= 1) {
      const p = list[i];
      p.life -= dt;
      if (p.life <= 0) {
        list.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 900 * dt;
      p.vx *= 0.98;
    }
  }
}

/**
 * One fixed step. `inputs` is { p1, p2 } of held keys. Returns an events bitmask
 * (EVENT_HIT, EVENT_BLOCK, EVENT_KO from combat.js, plus EVENT_OVER when the match ends).
 */
export function stepWorld(world, inputs, dt = STEP) {
  world.time += dt;
  const match = world.match;
  const { ember, frost } = world;

  // Hitstop freezes the fighters and the timer; only the sparks keep moving.
  if (match.hitstop > 0) {
    match.hitstop -= 1;
    stepParticles(world, dt);
    return 0;
  }

  // The fighters move first; combat resolves the hits between them.
  stepFighter(ember, inputs.p1, dt, FIELD.groundY, frost);
  stepFighter(frost, inputs.p2, dt, FIELD.groundY, ember);
  keepInArena(ember);
  keepInArena(frost);
  separateFighters(ember, frost);

  const events = stepFight(match, ember, frost, inputs, dt, (attacker, defender, moveName, result, x, y) => {
    spawnSpark(world, x, y, result.blocked);
    if (result.blocked) world.blocks += 1;
    else world.hits += 1;
    if (result.ko) world.kos += 1;
  });
  stepParticles(world, dt);

  let out = events;
  if (match.phase === 'matchEnd' && match.phaseTime < dt * 2) out |= EVENT_OVER;
  return out;
}

/** Keep a fighter inside the arena walls. */
function keepInArena(f) {
  const half = f.width / 2;
  if (f.x < 40 + half) f.x = 40 + half;
  if (f.x > FIELD.width - 40 - half) f.x = FIELD.width - 40 - half;
}

/** Push overlapping fighters apart so they never stand inside each other. */
function separateFighters(a, b) {
  const minGap = (a.width + b.width) / 2 - 6;
  const gap = b.x - a.x;
  if (Math.abs(gap) >= minGap) return;
  const push = (minGap - Math.abs(gap)) / 2;
  const dir = gap >= 0 ? 1 : -1;
  if (a.state !== STATE_KO) a.x -= dir * push;
  if (b.state !== STATE_KO) b.x += dir * push;
  keepInArena(a);
  keepInArena(b);
}

/**
 * The autopilot: a beginner's brain. Walk toward the opponent until in jab range,
 * jab, sometimes throw a heavy or the special, block when the opponent attacks,
 * and jump out of the corner now and then.
 */
export function autopilot(world, me, foe, dt) {
  const input = { left: false, right: false, jump: false, block: false, jab: false, heavy: false, special: false };
  const dist = Math.abs(foe.x - me.x);
  const toward = foe.x > me.x ? 'right' : 'left';
  const away = foe.x > me.x ? 'left' : 'right';
  const r = world.random;

  if (me.state === STATE_KO) return input;
  // Block when the opponent is mid-attack and close.
  if (foe.state === STATE_ATTACK && dist < 160 && r.next() < 0.55) {
    input.block = true;
    input[away] = true;
    return input;
  }
  if (dist > MOVES.jab.reach + 40) {
    input[toward] = true;
    if (r.next() < 0.02) input.jump = true;
  } else {
    const roll = r.next();
    if (roll < 0.45) input.jab = true;
    else if (roll < 0.6) input.heavy = true;
    else if (roll < 0.68 && me.specialTimer <= 0) input.special = true;
    else if (roll < 0.78) input[away] = true;
    else input.block = true;
  }
  return input;
}
