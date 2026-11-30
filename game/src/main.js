// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between four screens: title, play, paused
// and game over. Two modes: player versus player, or player versus the CPU
// autopilot (press C on the title screen).
//
// ?seed=N fixes the random pattern. ?shot=fight|block|special|ko (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, autopilot, resetWorld, stepWorld } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createSound } from './sound.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { EVENT_BLOCK, EVENT_HIT, EVENT_KO, EVENT_ROUND_END } from './combat.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const sound = createSound();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput();
  let screen = SCREEN_TITLE;
  let mode = 'cpu'; // 'cpu' (P1 vs autopilot) or 'versus' (two players)
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame(nextMode) {
    mode = nextMode;
    resetWorld(world);
    accumulator = 0;
    screen = SCREEN_PLAY;
    sound.unlock();
    sound.bell();
    announce(`Round 1. Ember versus Frost. ${mode === 'cpu' ? 'You play Ember against the computer.' : 'Two players.'}`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    const score = world.ember.roundsWon * 100 + world.hits * 5;
    if (score > best) {
      best = score;
      saveBest(best);
    }
    announce(`${world.match.winner === 'ember' ? 'Ember' : 'Frost'} wins the match. Press Enter to fight again.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      sound.setMuted(!sound.isMuted());
      announce(sound.isMuted() ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_RESTART && (screen === SCREEN_PLAY || screen === SCREEN_PAUSED)) {
      startGame(mode);
      return;
    }
    if (screen === SCREEN_TITLE) {
      if (actions & ACTION_CONFIRM) startGame('cpu');
      else if (input.takePressed('KeyV')) startGame('versus');
    } else if (screen === SCREEN_OVER) {
      if (actions & ACTION_CONFIRM) startGame(mode);
    } else if (screen === SCREEN_PLAY) {
      if (actions & ACTION_PAUSE) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      }
    } else if (screen === SCREEN_PAUSED) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      // Attract mode: the autopilot fights itself behind the title.
      const p1 = autopilot(world, world.ember, world.frost, STEP);
      const p2 = autopilot(world, world.frost, world.ember, STEP);
      stepWorld(world, { p1, p2 });
      if (world.match.phase === 'roundEnd') resetWorld(world);
      return;
    }
    const held = input.players();
    const p2 = mode === 'cpu' ? autopilot(world, world.frost, world.ember, STEP) : held.p2;
    const events = stepWorld(world, { p1: held.p1, p2 });
    if (events & EVENT_HIT) {
      sound.punch(world.match.hitstop >= 8 ? 'special' : world.match.hitstop >= 6 ? 'heavy' : 'jab');
    }
    if (events & EVENT_BLOCK) sound.block();
    if (events & EVENT_KO) {
      sound.ko();
      announce('K.O.!');
    }
    if (world.match.phase === 'matchEnd' && screen === SCREEN_PLAY) endGame();
    else if (events & EVENT_ROUND_END) {
      sound.bell();
      announce(`${world.match.roundWinner ?? 'Nobody'} takes the round.`);
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting the timer run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Ember Clash. Press Enter to fight the computer, or V for two players.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
