// One fighter: its body, its state machine and its moves.
// A fighter is idle, walking, jumping, blocking, attacking (a move's startup, active
// and recovery frames), in hitstun, in blockstun, or knocked out. Attacks only start
// on the ground; a block only counts while the fighter faces the opponent.
import { FIGHTERS, GRAVITY, HITSTUN, MOVES } from './config.js';

export const STATE_IDLE = 'idle';
export const STATE_WALK = 'walk';
export const STATE_JUMP = 'jump';
export const STATE_BLOCK = 'block';
export const STATE_ATTACK = 'attack';
export const STATE_HIT = 'hit';
export const STATE_BLOCKSTUN = 'blockstun';
export const STATE_KO = 'ko';

/** A fresh fighter of `kind` ('ember' or 'frost'), standing at `x`, facing `facing`. */
export function createFighter(kind, x, facing) {
  const tune = FIGHTERS[kind];
  return {
    kind,
    name: tune.name,
    tune,
    x,
    y: 0, // height above the ground (0 = standing on it)
    vx: 0,
    vy: 0,
    facing, // 1 = faces right, -1 = faces left
    width: tune.width,
    height: tune.height,
    health: 100,
    state: STATE_IDLE,
    stateFrame: 0,
    stunFrames: 0,
    move: null, // the move being performed, or null
    moveFrame: 0,
    moveHitDone: false,
    specialTimer: 0, // seconds until the special is ready again
    roundsWon: 0,
    walkPhase: 0,
  };
}

/** The fighter's front edge, in the direction it faces. */
export function frontEdge(f) {
  return f.facing === 1 ? f.x + f.width / 2 : f.x - f.width / 2;
}

/** The fighter's back edge. */
export function backEdge(f) {
  return f.facing === 1 ? f.x - f.width / 2 : f.x + f.width / 2;
}

/** True while the fighter can take a new order (not attacking, stunned or KO'd). */
export function canAct(f) {
  return f.state === STATE_IDLE || f.state === STATE_WALK || f.state === STATE_BLOCK;
}

/** Start a move, if the fighter can act and the special is off cooldown. */
export function startMove(f, moveName) {
  if (!canAct(f)) return false;
  if (moveName === 'special' && f.specialTimer > 0) return false;
  const move = MOVES[moveName];
  f.move = moveName;
  f.moveFrame = 0;
  f.moveHitDone = false;
  f.state = STATE_ATTACK;
  f.stateFrame = 0;
  if (moveName === 'special') f.specialTimer = f.tune.specialCooldown;
  return true;
}

/** The move's current phase: 'startup', 'active', 'recovery' or null when no move. */
export function movePhase(f) {
  if (!f.move) return null;
  const move = MOVES[f.move];
  if (f.moveFrame < move.startup) return 'startup';
  if (f.moveFrame < move.startup + move.active) return 'active';
  return 'recovery';
}

/** Apply a hit: damage, hitstun or blockstun, knockback and (for the special) a launch. */
export function applyHit(defender, moveName, blocked) {
  const move = MOVES[moveName];
  if (blocked) {
    defender.health = Math.max(0, defender.health - 1);
    defender.state = STATE_BLOCKSTUN;
    defender.stateFrame = 0;
    defender.stunFrames = 8;
    defender.vx = defender.facing * -60;
    return { damage: 1, blocked: true, ko: false };
  }
  defender.health = Math.max(0, defender.health - move.damage);
  defender.state = STATE_HIT;
  defender.stateFrame = 0;
  defender.stunFrames = HITSTUN[moveName];
  defender.vx = defender.facing * -move.knockback;
  if (move.launch) defender.vy = move.launch;
  const ko = defender.health <= 0;
  if (ko) {
    defender.state = STATE_KO;
    defender.vx = defender.facing * -180;
    if (move.launch) defender.vy = Math.max(move.launch, 420);
  }
  return { damage: move.damage, blocked: false, ko };
}

/** One fixed step of one fighter's own motion (no opponent interaction here). */
export function stepFighter(f, input, dt, groundY, opponent) {
  f.specialTimer = Math.max(0, f.specialTimer - dt);
  f.stateFrame += 1;

  // Face the opponent while free to act.
  if (canAct(f) && opponent) f.facing = opponent.x >= f.x ? 1 : -1;

  if (f.state === STATE_KO) {
    // A knocked-out fighter slides to a stop on the ground.
    f.x += f.vx * dt;
    f.vx *= 0.9;
    return;
  }
  if (f.state === STATE_HIT || f.state === STATE_BLOCKSTUN) {
    const limit = f.stunFrames ?? 10;
    f.x += f.vx * dt;
    f.vx *= 0.86;
    if (f.stateFrame >= limit) {
      f.state = STATE_IDLE;
      f.stateFrame = 0;
      f.vx = 0;
    }
  } else if (f.state === STATE_ATTACK) {
    const move = MOVES[f.move];
    f.moveFrame += 1;
    // A little forward drift on the active frames of each move.
    if (movePhase(f) === 'active') f.x += f.facing * (f.move === 'jab' ? 40 : 70) * dt;
    if (f.moveFrame >= move.startup + move.active + move.recovery) {
      f.move = null;
      f.state = STATE_IDLE;
      f.stateFrame = 0;
    }
  } else {
    // Free states: walk, jump, block, idle.
    const toward = input.right ? 1 : input.left ? -1 : 0;
    const away = input.left && f.facing === 1 ? true : input.right && f.facing === -1 ? true : false;
    if (f.y === 0 && input.block && away) {
      f.state = STATE_BLOCK;
      f.vx = 0;
    } else if (f.y === 0 && input.jump && f.state !== STATE_JUMP) {
      f.state = STATE_JUMP;
      f.vy = f.tune.jumpSpeed;
      f.y = 1;
    } else if (f.y > 0) {
      f.state = STATE_JUMP;
    } else if (toward !== 0) {
      f.state = STATE_WALK;
      f.vx = toward * f.tune.walkSpeed;
      f.walkPhase += dt * 10;
    } else {
      f.state = STATE_IDLE;
      f.vx = 0;
    }
    if (input.jab) startMove(f, 'jab');
    else if (input.heavy) startMove(f, 'heavy');
    else if (input.special) startMove(f, 'special');
    f.x += f.vx * dt;
  }

  // Vertical motion.
  if (f.y > 0 || f.vy !== 0) {
    f.vy -= GRAVITY * dt;
    f.y += f.vy * dt;
    if (f.y <= 0) {
      f.y = 0;
      f.vy = 0;
      if (f.state === STATE_JUMP) {
        f.state = STATE_IDLE;
        f.stateFrame = 0;
      }
    }
  }
  void groundY;
}
