// Synthesized audio via WebAudio: zero asset files, instant on slow networks.
// Everything is muted until the user interacts (browser autoplay policy).
// Output goes through one master gain + a compressor so it can be LOUD on hall speakers without clipping.
let ctx = null;
let master = null;
let noise = null;
let enabled = true;

export function initAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return;
  }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 6; comp.attack.value = 0.003; comp.release.value = 0.2;
    master = ctx.createGain();
    master.gain.value = 1.5;
    master.connect(comp);
    // Hall reverb: a generated 2.4 s decaying-noise impulse mixed in quietly, so everything sounds bigger and more produced.
    const len = Math.floor(ctx.sampleRate * 2.4);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2.6;
    }
    const conv = ctx.createConvolver();
    conv.buffer = ir;
    const wet = ctx.createGain();
    wet.gain.value = 0.28;
    master.connect(conv);
    conv.connect(wet);
    wet.connect(comp);
    comp.connect(ctx.destination);
  } catch { ctx = null; }
}

export function setSoundEnabled(v) {
  enabled = v;
  if (!v) stopMusic();
}
export function isSoundEnabled() { return enabled; }

const ready = () => Boolean(ctx && master && enabled);

function noiseBuf() {
  if (!noise) {
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return noise;
}

// One pitched note, scheduled at absolute audio time `t`.
function voice(dest, { freq, t, dur, type = 'triangle', vol = 0.2, slideTo }) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(dest);
  o.start(t);
  o.stop(t + dur + 0.05);
}

// One burst of filtered noise (hi-hat, snare, hand clap).
function hit(dest, { t, dur, freq, q = 1, vol = 0.2, type = 'bandpass' }) {
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf();
  const f = ctx.createBiquadFilter();
  f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.003);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(dest);
  s.start(t, Math.random() * 1.5);
  s.stop(t + dur + 0.02);
}

function tone({ freq, start = 0, dur, type = 'sine', vol = 0.22 }) {
  if (!ready()) return;
  voice(master, { freq, t: ctx.currentTime + start, dur, type, vol });
}

// Cymbal crash: long bright noise.
function crash(dest, t, dur = 2, vol = 0.4) {
  hit(dest, { t, dur, freq: 5500, q: 0.4, vol, type: 'highpass' });
  hit(dest, { t, dur: dur * 0.6, freq: 9000, q: 0.8, vol: vol * 0.6, type: 'bandpass' });
}

// ------------------------------------------------------------ quiz effects
// Short tick (quiz timer, and every number the raffle reel lands on).
export function tick() { tone({ freq: 660, start: 0, dur: 0.09, type: 'square', vol: 0.12 }); }

export function playCorrect() {
  tone({ freq: 523.25, start: 0, dur: 0.18, type: 'triangle' });
  tone({ freq: 659.25, start: 0.12, dur: 0.18, type: 'triangle' });
  tone({ freq: 783.99, start: 0.24, dur: 0.24, type: 'triangle' });
  tone({ freq: 1046.5, start: 0.42, dur: 0.3, type: 'triangle', vol: 0.25 });
}

export function playWrong() {
  tone({ freq: 392, start: 0, dur: 0.2, type: 'sawtooth', vol: 0.16 });
  tone({ freq: 311, start: 0.18, dur: 0.28, type: 'sawtooth', vol: 0.16 });
}

export function playRegister() { tone({ freq: 880, start: 0, dur: 0.08, type: 'sine', vol: 0.14 }); }

export function playReveal() {
  tone({ freq: 440, start: 0, dur: 0.1, type: 'triangle' });
  tone({ freq: 554.37, start: 0.09, dur: 0.1, type: 'triangle' });
  tone({ freq: 659.25, start: 0.18, dur: 0.16, type: 'triangle' });
}

// Winner fanfare (bigger than before: two layers and a closing chord).
export function playPodium() {
  tone({ freq: 523.25, start: 0, dur: 0.22, type: 'triangle', vol: 0.3 });
  tone({ freq: 659.25, start: 0.15, dur: 0.22, type: 'triangle', vol: 0.3 });
  tone({ freq: 783.99, start: 0.3, dur: 0.22, type: 'triangle', vol: 0.3 });
  tone({ freq: 1046.5, start: 0.45, dur: 0.5, type: 'triangle', vol: 0.36 });
  tone({ freq: 1318.5, start: 0.6, dur: 0.7, type: 'triangle', vol: 0.3 });
  // brass-like stacked chord (C major, two octaves) and a cymbal crash on the hit
  [261.63, 329.63, 392, 523.25, 659.25, 783.99].forEach((f) => {
    tone({ freq: f, start: 0.7, dur: 1.8, type: 'sawtooth', vol: 0.1 });
    tone({ freq: f * 1.005, start: 0.7, dur: 1.8, type: 'sawtooth', vol: 0.08 });
  });
  if (ready()) crash(master, ctx.currentTime + 0.7, 2.4, 0.45);
}

// ------------------------------------------------------------ raffle effects
// Drum roll that speeds up, under a rising whoosh. Lasts `sec` seconds.
export function playSpin(sec = 6) {
  if (!ready()) return;
  const t0 = ctx.currentTime + 0.02;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(160, t0);
  o.frequency.exponentialRampToValueAtTime(1200, t0 + sec);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(0.13, t0 + sec * 0.85);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + sec + 0.1);
  o.connect(g).connect(master);
  o.start(t0);
  o.stop(t0 + sec + 0.2);
  let t = t0;
  let gap = 0.3;
  while (t < t0 + sec - 0.1) {
    voice(master, { freq: 170, slideTo: 55, t, dur: 0.16, type: 'sine', vol: 0.6 });
    hit(master, { t, dur: 0.07, freq: 2200, q: 0.8, vol: 0.18 });
    t += gap;
    gap = Math.max(0.055, gap * 0.92);
  }
  // noise riser that climbs with the spin
  const rs = ctx.createBufferSource();
  rs.buffer = noiseBuf();
  rs.loop = true;
  const rf = ctx.createBiquadFilter();
  rf.type = 'bandpass'; rf.Q.value = 1.2;
  rf.frequency.setValueAtTime(400, t0);
  rf.frequency.exponentialRampToValueAtTime(7000, t0 + sec);
  const rg = ctx.createGain();
  rg.gain.setValueAtTime(0.0001, t0);
  rg.gain.exponentialRampToValueAtTime(0.3, t0 + sec * 0.92);
  rg.gain.exponentialRampToValueAtTime(0.0001, t0 + sec + 0.05);
  rs.connect(rf).connect(rg).connect(master);
  rs.start(t0);
  rs.stop(t0 + sec + 0.1);
  // final stinger: sub boom + crash
  voice(master, { freq: 120, slideTo: 38, t: t0 + sec, dur: 0.7, type: 'sine', vol: 0.9 });
  crash(master, t0 + sec, 1.8, 0.4);
}

// Clapping crowd: a soft roar of many hands underneath, with thousands of individual claps on top.
// Each clap is 2-3 tiny noise bursts a few ms apart (hands never land together), density swells
// fast, holds, then thins out like a real room.
export function playApplause(sec = 6) {
  if (!ready()) return;
  const t0 = ctx.currentTime + 0.05;
  // 1. the roar: looped noise, band-limited, with a smooth swell and fade
  const bed = ctx.createBufferSource();
  bed.buffer = noiseBuf(); bed.loop = true;
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1500; bp.Q.value = 0.45;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5200;
  const bg = ctx.createGain();
  bg.gain.setValueAtTime(0.0001, t0);
  bg.gain.linearRampToValueAtTime(0.11, t0 + 0.9);
  bg.gain.setValueAtTime(0.11, t0 + sec * 0.55);
  bg.gain.linearRampToValueAtTime(0.0001, t0 + sec + 0.6);
  bed.connect(bp).connect(lp).connect(bg).connect(master);
  bed.start(t0, Math.random());
  bed.stop(t0 + sec + 0.8);
  // 2. individual claps, density follows the same swell
  let t = 0;
  while (t < sec) {
    const x = t / sec;
    const dens = Math.min(1, x / 0.12) * (x < 0.55 ? 1 : Math.max(0.05, 1 - (x - 0.55) / 0.45));
    const rate = 6 + 38 * dens;            // claps per second
    t += (0.4 + Math.random() * 1.2) / rate;
    const base = 900 + Math.random() * 1900;
    const hands = 2 + Math.floor(Math.random() * 2);
    for (let h = 0; h < hands; h++) {
      hit(master, { t: t0 + t + h * (0.004 + Math.random() * 0.012), dur: 0.05 + Math.random() * 0.06, freq: base * (0.85 + Math.random() * 0.3), q: 1.1 + Math.random() * 1.6, vol: (0.05 + 0.13 * dens) * (0.5 + Math.random() * 0.8) });
    }
  }
  // 3. a few warm cheers and one whistle, early in the swell
  for (let k = 0; k < 4; k++) {
    voice(master, { freq: 300 + Math.random() * 120, slideTo: 520 + Math.random() * 200, t: t0 + 0.4 + Math.random() * sec * 0.4, dur: 0.6, type: 'triangle', vol: 0.035 });
  }
  const w = t0 + 0.8 + Math.random() * 0.8;
  const o = ctx.createOscillator(); const g = ctx.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(2000, w); o.frequency.exponentialRampToValueAtTime(2600, w + 0.5);
  g.gain.setValueAtTime(0.0001, w); g.gain.exponentialRampToValueAtTime(0.045, w + 0.08); g.gain.exponentialRampToValueAtTime(0.0001, w + 0.65);
  o.connect(g).connect(master); o.start(w); o.stop(w + 0.7);
}

// ------------------------------------------------------------ background music
// Upbeat 4-bar loop (C - Am - F - G): kick, clap, hat, bass and a bright arpeggio. Starts quietly and fades in.
const STEP = 0.24; // 125 bpm, eighth notes
const BASS = [130.81, 110, 174.61, 196];
const CHORDS = [
  [261.63, 329.63, 392, 523.25],
  [220, 261.63, 329.63, 440],
  [349.23, 440, 523.25, 698.46],
  [392, 493.88, 587.33, 783.99],
];
const ARP = [0, 1, 2, 3, 2, 1, 2, 3];
const MUSIC_VOL = 0.34;
let music = null;

function musicStep(step, t, dest) {
  const bar = Math.floor(step / 8) % 4;
  const s = step % 8;
  if (s === 0 || s === 4) voice(dest, { freq: 150, slideTo: 45, t, dur: 0.18, type: 'sine', vol: 0.7 });
  if (s === 2 || s === 6) hit(dest, { t, dur: 0.09, freq: 1800, q: 0.6, vol: 0.3 });
  if (s % 2 === 1) hit(dest, { t, dur: 0.04, freq: 7000, q: 0.5, vol: 0.1, type: 'highpass' });
  if (s === 0 || s === 3 || s === 4 || s === 6) voice(dest, { freq: BASS[bar], t, dur: 0.22, type: 'sawtooth', vol: 0.16 });
  voice(dest, { freq: CHORDS[bar][ARP[s]], t, dur: 0.2, type: 'triangle', vol: 0.2 });
  // warm pad: the whole chord, an octave down, held for the bar
  if (s === 0) CHORDS[bar].slice(0, 3).forEach((f) => voice(dest, { freq: f / 2, t, dur: STEP * 8, type: 'sine', vol: 0.09 }));
  // sparkle on the off-beat and a drum fill at the end of every 4th bar
  if (s === 5) voice(dest, { freq: CHORDS[bar][3] * 2, t, dur: 0.15, type: 'sine', vol: 0.07 });
  if (bar === 3 && s === 7) { hit(dest, { t, dur: 0.08, freq: 1800, q: 0.6, vol: 0.3 }); hit(dest, { t: t + STEP / 2, dur: 0.08, freq: 1800, q: 0.6, vol: 0.3 }); }
  if (bar === 0 && s === 0 && step % 32 === 0) crash(dest, t, 1.2, 0.18);
}

export function startMusic() {
  if (!ready() || music) return;
  const out = ctx.createGain();
  out.gain.setValueAtTime(0.0001, ctx.currentTime);
  out.gain.linearRampToValueAtTime(MUSIC_VOL, ctx.currentTime + 1.5);
  out.connect(master);
  let step = 0;
  let next = ctx.currentTime + 0.1;
  const timer = setInterval(() => {
    // generous look-ahead so a busy or background tab (timers slowed to 1 s) never leaves a gap
    while (next < ctx.currentTime + 1.4) { musicStep(step, next, out); step += 1; next += STEP; }
  }, 250);
  music = { out, timer };
}

export function stopMusic() {
  if (!music) return;
  const m = music;
  music = null;
  clearInterval(m.timer);
  try {
    m.out.gain.cancelScheduledValues(ctx.currentTime);
    m.out.gain.setValueAtTime(Math.max(m.out.gain.value, 0.0001), ctx.currentTime);
    m.out.gain.linearRampToValueAtTime(0.0001, ctx.currentTime + 0.35);
  } catch { /* context gone */ }
  setTimeout(() => { try { m.out.disconnect(); } catch { /* already gone */ } }, 1800);
}
