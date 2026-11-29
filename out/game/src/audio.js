// TUMBUH's own little sound kit: every effect is synthesised in the browser with oscillators and
// filtered noise, so the game loads no audio files. The context is only made after the player's
// first click, as browsers require.

export function createAudio() {
  let ctx = null;
  let master = null;

  function unlock() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    ctx = new AudioCtor();
    master = ctx.createGain();
    master.gain.value = 0.18;
    master.connect(ctx.destination);
  }

  function tone(frequency, duration, type, volume, slide = 0, delay = 0) {
    if (!ctx) return;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, start);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, frequency + slide), start + duration);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain).connect(master);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  function noise(duration, volume, cutoff, delay = 0) {
    if (!ctx) return;
    const start = ctx.currentTime + delay;
    const frames = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < frames; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / frames);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    const gain = ctx.createGain();
    gain.gain.value = volume;
    source.connect(filter).connect(gain).connect(master);
    source.start(start);
  }

  function play(name) {
    if (!ctx) return;
    if (name === 'break') {
      noise(0.12, 0.5, 900);
      tone(120, 0.1, 'square', 0.1, -50);
    } else if (name === 'place') {
      tone(190, 0.07, 'triangle', 0.22, -40);
      noise(0.05, 0.16, 1400);
    } else if (name === 'plant') {
      tone(520, 0.09, 'sine', 0.2);
      tone(700, 0.12, 'sine', 0.14, 0, 0.06);
    } else if (name === 'water') {
      noise(0.28, 0.22, 1700);
      tone(340, 0.2, 'sine', 0.06, 180);
    } else if (name === 'refill') {
      tone(460, 0.08, 'sine', 0.07, 120);
    } else if (name === 'harvest') {
      tone(660, 0.1, 'triangle', 0.18);
      tone(990, 0.16, 'triangle', 0.14, 0, 0.07);
    } else if (name === 'bloom') {
      [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.24, 'sine', 0.14, 0, i * 0.08));
    } else if (name === 'grow') {
      tone(420, 0.16, 'sine', 0.08, 90);
    } else if (name === 'blight') {
      // A low, sour swell under a breath of noise: the island's warning.
      tone(78, 0.9, 'sawtooth', 0.09, -22);
      tone(117, 0.75, 'triangle', 0.05, -18, 0.08);
      noise(0.7, 0.12, 420);
    } else if (name === 'wilt') {
      tone(320, 0.3, 'triangle', 0.12, -190);
      noise(0.2, 0.12, 700);
    } else if (name === 'clear') {
      tone(620, 0.09, 'triangle', 0.18, 80);
      tone(980, 0.13, 'triangle', 0.12, 0, 0.05);
      noise(0.08, 0.14, 1800);
    } else if (name === 'rain') {
      noise(0.6, 0.05, 1500);
      noise(0.5, 0.04, 2200, 0.05);
    }
  }

  return { unlock, play };
}
