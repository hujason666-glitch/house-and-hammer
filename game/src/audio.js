// All sound is synthesised with WebAudio: granite rumble, stone clacks,
// brush swishes and small musical cues. No audio files, works offline.

let ctx = null;
let master = null;
let slideNodes = null;
let muted = false;

export function setMuted(m) {
  muted = m;
  if (master) master.gain.value = m ? 0 : 0.9;
}
export function isMuted() { return muted; }

function ensure() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.9;
    master.connect(ctx.destination);
    return true;
  } catch { return false; }
}

function noiseBuffer(seconds = 2) {
  const buf = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < data.length; i++) {
    const white = Math.random() * 2 - 1;
    last = last * 0.72 + white * 0.28; // brownish rumble
    data[i] = last * 1.6;
  }
  return buf;
}

// Continuous granite-on-ice rumble while a stone slides; level follows speed.
export function slide(speedNorm, sweeping) {
  if (!ensure()) return;
  if (speedNorm <= 0.01) { stopSlide(); return; }
  if (!slideNodes) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(2.5);
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 420;
    filter.Q.value = 0.7;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    src.connect(filter).connect(gain).connect(master);
    src.start();
    slideNodes = { src, filter, gain };
  }
  const t = ctx.currentTime;
  slideNodes.gain.gain.setTargetAtTime(Math.min(0.34, speedNorm * 0.4), t, 0.06);
  slideNodes.filter.frequency.setTargetAtTime(300 + speedNorm * 700 + (sweeping ? 500 : 0), t, 0.08);
}

export function stopSlide() {
  if (!slideNodes || !ctx) return;
  const nodes = slideNodes;
  slideNodes = null;
  nodes.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
  setTimeout(() => { try { nodes.src.stop(); } catch { /* already stopped */ } }, 260);
}

// Granite clack: a short filtered knock whose pitch falls with impact.
export function clack(impact) {
  if (!ensure()) return;
  const t = ctx.currentTime;
  const strength = Math.min(1, impact / 190);
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(1150 - strength * 420, t);
  osc.frequency.exponentialRampToValueAtTime(360, t + 0.09);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.12 + strength * 0.5, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
  osc.connect(gain).connect(master);
  osc.start(t); osc.stop(t + 0.18);
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(0.12);
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass'; hp.frequency.value = 2400;
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(strength * 0.22, t);
  ng.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
  src.connect(hp).connect(ng).connect(master);
  src.start(t);
}

export function release() {
  if (!ensure()) return;
  const t = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(0.4);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass'; bp.Q.value = 1.4;
  bp.frequency.setValueAtTime(500, t);
  bp.frequency.exponentialRampToValueAtTime(1500, t + 0.22);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.16, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
  src.connect(bp).connect(gain).connect(master);
  src.start(t);
}

function tone(freq, at, dur, gainPeak, type = 'triangle') {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.value = freq;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(gainPeak, at + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.001, at + dur);
  osc.connect(gain).connect(master);
  osc.start(at); osc.stop(at + dur + 0.05);
}

// Small cues: end scored, blank end, match won.
export function cue(kind) {
  if (!ensure()) return;
  const t = ctx.currentTime + 0.02;
  if (kind === 'score') { tone(659, t, 0.35, 0.16); tone(880, t + 0.13, 0.5, 0.16); }
  else if (kind === 'blank') { tone(440, t, 0.4, 0.1, 'sine'); }
  else if (kind === 'win') { [523, 659, 784, 1047].forEach((f, i) => tone(f, t + i * 0.16, 0.6, 0.17)); }
  else if (kind === 'lose') { [392, 370, 349, 330].forEach((f, i) => tone(f, t + i * 0.18, 0.55, 0.13, 'sine')); }
  else if (kind === 'turn') { tone(784, t, 0.18, 0.07, 'sine'); }
}
