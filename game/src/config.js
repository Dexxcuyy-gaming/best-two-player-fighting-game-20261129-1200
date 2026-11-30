// Ember Clash — every tuning number, colour and move in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720, groundY: 640 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Gravity, in pixels per second squared. */
export const GRAVITY = 2400;

export const ROUND_TIME = 60;
export const ROUNDS_TO_WIN = 2;

/** Hitstop, in frames, per move kind: hits freeze both fighters this long. */
export const HITSTOP = { jab: 3, heavy: 6, special: 8, block: 2 };

/** A move: startup/active/recovery in frames, reach in pixels, damage, knockback. */
export const MOVES = {
  jab: { startup: 4, active: 3, recovery: 6, reach: 78, damage: 5, knockback: 120, launch: 0 },
  heavy: { startup: 10, active: 4, recovery: 16, reach: 100, damage: 12, knockback: 320, launch: 0 },
  special: { startup: 8, active: 5, recovery: 20, reach: 86, damage: 16, knockback: 240, launch: 800 },
};

/** Per-fighter tuning: Ember is fast and light, Frost is slow and heavy. */
export const FIGHTERS = {
  ember: {
    name: 'EMBER',
    walkSpeed: 340,
    jumpSpeed: 920,
    width: 72,
    height: 168,
    body: '#ff5a2a',
    dark: '#c22e12',
    trim: '#ffb347',
    hair: '#ff8c1a',
    skin: '#f2c184',
    specialCooldown: 2.5,
  },
  frost: {
    name: 'FROST',
    walkSpeed: 280,
    jumpSpeed: 860,
    width: 92,
    height: 182,
    body: '#2aa8ff',
    dark: '#145a9e',
    trim: '#bfefff',
    hair: '#d6f4ff',
    skin: '#cfe8ff',
    specialCooldown: 3.0,
  },
};

export const BLOCK_CHIP = 1;
export const BLOCKSTUN_FRAMES = 8;
export const HITSTUN = { jab: 10, heavy: 18, special: 26 };

export const PALETTE = {
  skyTop: '#ffd76e',
  skyMid: '#ff9a5c',
  skyLow: '#e86a8a',
  sun: '#fff3b0',
  mountainFar: '#8a5f8a',
  mountainNear: '#5f4a7a',
  hill: '#4e9e4e',
  hillDark: '#3a7d3a',
  platform: '#a06a3a',
  platformTop: '#d9a05b',
  platformEdge: '#6e4520',
  crowd: '#3a2a4a',
  text: '#fff7e6',
  muted: '#ffe9c4',
  hudBack: '#1c1420',
  hudBorder: '#fff7e6',
  p1Health: '#ff5a2a',
  p2Health: '#2aa8ff',
  healthBack: '#3a2430',
  spark: '#ffe14d',
  sparkCore: '#ffffff',
  blockSpark: '#9fd8ff',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'ember-clash.best';
