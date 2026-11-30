// Synthesized sound, WebAudio only, no files: a punch is a low thump plus a noise
// burst, a block is a metallic click, a jump is a soft whoosh, a KO is a deep boom
// and a round starts with a bell. Muted until the player turns sound on, and the
// mute key (M) toggles it.
export function createSound() {
  let ctx = null;
  let muted = false;
  let master = null;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AudioContext = window.AudioContext ?? window.webkitAudioContext;
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = 0.35;
      master.connect(ctx.destination);
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function tone(freq, dur, type, vol, slideTo) {
    const c = ensure();
    if (!c || muted) return;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, c.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, c.currentTime + dur);
    gain.gain.setValueAtTime(vol, c.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start();
    osc.stop(c.currentTime + dur);
  }

  function noise(dur, vol, filterFreq) {
    const c = ensure();
    if (!c || muted) return;
    const len = Math.floor(c.sampleRate * dur);
    const buffer = c.createBuffer(1, len, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource();
    src.buffer = buffer;
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = c.createGain();
    gain.gain.value = vol;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start();
  }

  return {
    unlock() { ensure(); },
    setMuted(value) { muted = value; },
    isMuted() { return muted; },
    punch(kind) {
      if (kind === 'special') {
        tone(90, 0.28, 'sine', 0.9, 40);
        noise(0.22, 0.7, 900);
      } else if (kind === 'heavy') {
        tone(120, 0.18, 'sine', 0.7, 55);
        noise(0.14, 0.5, 1200);
      } else {
        tone(160, 0.1, 'sine', 0.5, 80);
        noise(0.08, 0.35, 1800);
      }
    },
    block() {
      tone(1400, 0.07, 'square', 0.18, 900);
      tone(2100, 0.05, 'square', 0.1, 1500);
    },
    jump() { noise(0.16, 0.18, 2400); },
    ko() {
      tone(70, 0.7, 'sine', 1.0, 30);
      noise(0.5, 0.6, 500);
    },
    bell() {
      tone(880, 0.5, 'sine', 0.4);
      tone(1320, 0.4, 'sine', 0.22);
    },
    round() { tone(660, 0.16, 'square', 0.25, 660); },
  };
}
