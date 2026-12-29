// Короткие звуки парка: без файлов, их собирает сам браузер
import { master } from '../volume.js';
export function createSound() {
  let ctx = null, noise = null;
  const ready = () => {
    try {
      ctx ??= new AudioContext();
      if (ctx.state === 'suspended') ctx.resume();
    } catch {
      return false;
    }
    if (!noise) {
      noise = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    return true;
  };
  function tone(freq, long, loud, type = 'sine', to = freq) {
    if (!ready()) return;
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(to, t + long);
    g.gain.setValueAtTime(loud, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + long);
    o.connect(g).connect(master(ctx));
    o.start(t);
    o.stop(t + long);
  }
  function hiss(long, loud, freq) {
    if (!ready()) return;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime;
    s.buffer = noise;
    f.type = 'bandpass';
    f.frequency.value = freq;
    g.gain.setValueAtTime(loud, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + long);
    s.connect(f).connect(g).connect(master(ctx));
    s.start(t);
    s.stop(t + long);
  }
  return {
    shot: () => (hiss(0.12, 0.35, 1800), tone(160, 0.09, 0.2, 'square', 60)),
    ding: (freq = 900, long = 0.18) => tone(freq, long + 0.12, 0.12),
    thud: (power = 0.7) => (tone(110, 0.18, 0.3 * power, 'sine', 45), hiss(0.08, 0.12 * power, 500)),
    bell: () => [0, 0.16].forEach((d) => setTimeout(() => (tone(1320, 1.1, 0.16), tone(1980, 0.8, 0.07)), d * 1000)),
    rattle: (power) => (hiss(0.09, 0.05 + 0.07 * power, 900), tone(75, 0.09, 0.05 + 0.08 * power, 'triangle')),
    quiet: () => {},
  };
}
