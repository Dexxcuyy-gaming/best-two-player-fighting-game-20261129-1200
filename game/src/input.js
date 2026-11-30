// Keyboard input for two players on one keyboard, plus the global actions.
// P1: A/D move, W jump, S block, F jab, G heavy, H special.
// P2: arrows move/jump/block, J jab, K heavy, L special.
// Global: Enter/Space confirm, P pause, M mute, R restart.
// The live reader is the browser hook; the pure `readPlayer` works on any key set,
// so scripted tests and screenshot scenes drive the same code path.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;
export const ACTION_RESTART = 8;

const P1_KEYS = {
  left: ['KeyA'],
  right: ['KeyD'],
  jump: ['KeyW'],
  block: ['KeyS'],
  jab: ['KeyF'],
  heavy: ['KeyG'],
  special: ['KeyH'],
};

const P2_KEYS = {
  left: ['ArrowLeft'],
  right: ['ArrowRight'],
  jump: ['ArrowUp'],
  block: ['ArrowDown'],
  jab: ['KeyJ'],
  heavy: ['KeyK'],
  special: ['KeyL'],
};

/** Read one player's held keys out of a Set of key codes. */
export function readPlayer(keys, which) {
  const map = which === 1 ? P1_KEYS : P2_KEYS;
  const held = (names) => names.some((code) => keys.has(code));
  return {
    left: held(map.left),
    right: held(map.right),
    jump: held(map.jump),
    block: held(map.block),
    jab: held(map.jab),
    heavy: held(map.heavy),
    special: held(map.special),
  };
}

/** Edge-triggered presses since the last take, for one-shot actions. */
export function createInput() {
  const keys = new Set();
  const pressed = new Set();
  let actions = 0;

  function onKeyDown(event) {
    if (event.repeat) return;
    keys.add(event.code);
    pressed.add(event.code);
    if (event.code === 'Enter' || event.code === 'Space') actions |= ACTION_CONFIRM;
    if (event.code === 'KeyP') actions |= ACTION_PAUSE;
    if (event.code === 'KeyM') actions |= ACTION_MUTE;
    if (event.code === 'KeyR') actions |= ACTION_RESTART;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
  }
  function onKeyUp(event) {
    keys.delete(event.code);
    pressed.delete(event.code);
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
  }

  return {
    keys,
    pressed,
    /** The held state of both players, right now. */
    players() {
      return { p1: readPlayer(keys, 1), p2: readPlayer(keys, 2) };
    },
    /** One-shot actions since the last call; clears the queue. */
    takeActions() {
      const out = actions;
      actions = 0;
      return out;
    },
    /** True if this key was pressed since the last take. */
    takePressed(code) {
      const out = pressed.has(code);
      pressed.delete(code);
      return out;
    },
    destroy() {
      if (typeof window !== 'undefined') {
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
      }
    },
  };
}
