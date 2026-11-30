// The screenshot scenes behind ?shot=fight|block|special|ko. Each one plays the
// real rules forward from a fresh world for a fixed number of steps, steered by a
// scripted input timeline, so the frame is what a short game really looks like
// and the same seed always gives the same frame. No randomness is read here
// except the world's own seeded generator, so every scene is reproducible.
import { FIELD, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, resetWorld, stepWorld } from './world.js';
import { SCREEN_PLAY } from './render.js';

const IDLE = { left: false, right: false, jump: false, block: false, jab: false, heavy: false, special: false };
const withKeys = (over) => ({ ...IDLE, ...over });

/** Walk the two fighters together until they are in range (about 55 frames). */
function walkIn(frame) {
  return frame < 55;
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * Scenes: fight (a jab lands with a spark), block (a heavy hits a block),
 * special (an uppercut launches Frost), ko (a round ends with a K.O.).
 */
export function stageShot(name, world) {
  resetWorld(world);
  world.random = createRandom(7);

  const timelines = {
    fight(frame) {
      const p1 = walkIn(frame) ? withKeys({ right: true }) : withKeys({});
      const p2 = walkIn(frame) ? withKeys({ left: true }) : withKeys({});
      if (frame === 60) p1.jab = true;
      return { p1, p2, frames: 72 };
    },
    block(frame) {
      const p1 = walkIn(frame) ? withKeys({ right: true }) : withKeys({});
      // Frost faces left, so away from Ember (the block direction) is right.
      const p2 = walkIn(frame) ? withKeys({ left: true }) : withKeys({ right: true, block: true });
      if (frame === 62) p1.heavy = true;
      return { p1, p2, frames: 80 };
    },
    special(frame) {
      const p1 = walkIn(frame) ? withKeys({ right: true }) : withKeys({});
      const p2 = walkIn(frame) ? withKeys({ left: true }) : withKeys({});
      if (frame === 60) p1.special = true;
      // The hit lands ~frame 68, hitstop runs to ~76, then Frost rises: catch
      // him near the top of the launch, about 16 frames later.
      return { p1, p2, frames: 92 };
    },
    ko(frame, world) {
      // Chase Frost down: walk in when out of range, heavy every 28 frames in range.
      const dist = Math.abs(world.frost.x - world.ember.x);
      const p1 = dist > 120 ? withKeys({ right: true }) : (frame % 28 === 0 ? withKeys({ heavy: true }) : withKeys({}));
      const p2 = withKeys({});
      return { p1, p2, frames: 1200 };
    },
  };

  const timeline = timelines[name] ?? timelines.fight;
  // The intro lasts 1.2 s (72 frames) before the fight starts; run past it.
  const total = name === 'ko' ? 72 + 1200 : 72 + timeline(0, world).frames;
  for (let frame = 0; frame < total; frame += 1) {
    const step = frame < 72 ? { p1: withKeys({}), p2: withKeys({}) } : timeline(frame - 72, world);
    stepWorld(world, { p1: step.p1, p2: step.p2 }, STEP);
    if (world.match.phase === 'roundEnd' && name === 'ko') break;
  }
  return { screen: SCREEN_PLAY, best: 0 };
}

/** A fresh world with the shot seed, for the screenshot runner. */
export function createShotWorld() {
  return createWorld(createRandom(7));
}
