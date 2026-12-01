// audio.js — all sound is synthesized with WebAudio, so the game needs no
// audio files and stays fully offline. Created lazily on first input.
let ctx = null;
let muted = false;

function ensureCtx() {
  if (!ctx) {
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch {
      ctx = null;
    }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export function unlockAudio() {
  ensureCtx();
}

export function toggleMute() {
  muted = !muted;
  return muted;
}

// A short tone with a pitch slide; `type` is an oscillator waveform.
function blip(freq, dur, type, vol, slideTo) {
  if (muted) return;
  const c = ensureCtx();
  if (!c) return;
  const t = c.currentTime;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type ?? 'sine';
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
  gain.gain.setValueAtTime(vol ?? 0.12, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(c.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

// Filtered noise burst — chops, thuds, fire crackle.
function noise(dur, vol, filterFreq) {
  if (muted) return;
  const c = ensureCtx();
  if (!c) return;
  const t = c.currentTime;
  const len = Math.max(1, Math.floor(c.sampleRate * dur));
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = c.createBufferSource();
  src.buffer = buf;
  const filter = c.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = filterFreq ?? 900;
  const gain = c.createGain();
  gain.gain.setValueAtTime(vol ?? 0.15, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(filter).connect(gain).connect(c.destination);
  src.start(t);
}

export const sfx = {
  chop() { noise(0.09, 0.22, 700); blip(160, 0.08, 'triangle', 0.1, 90); },
  pickup() { blip(620, 0.09, 'sine', 0.12, 940); },
  eat() { blip(300, 0.12, 'sine', 0.12, 520); blip(420, 0.1, 'sine', 0.08, 640); },
  build() { noise(0.16, 0.2, 500); blip(220, 0.14, 'triangle', 0.1, 330); },
  hurt() { blip(140, 0.18, 'sawtooth', 0.14, 70); },
  wolfDie() { blip(320, 0.3, 'sawtooth', 0.1, 60); },
  wolfHit() { noise(0.08, 0.16, 1200); },
  wolfHowl() { blip(520, 0.9, 'sine', 0.05, 760); blip(780, 0.7, 'sine', 0.03, 980); },
  dawn() { blip(392, 0.4, 'sine', 0.1, 523); blip(523, 0.5, 'sine', 0.1, 659); },
  dusk() { blip(330, 0.5, 'sine', 0.09, 220); },
  fire() { noise(0.25, 0.05, 1400); },
  gameOver() { blip(220, 0.5, 'triangle', 0.12, 110); blip(165, 0.7, 'triangle', 0.1, 82); },
  win() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => blip(f, 0.35, 'sine', 0.1), i * 130)); },
};
