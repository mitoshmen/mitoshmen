// Звуки гор без файлов: ветер в ушах, скрип кантов, старт, приземление
import { createSound as createBits } from '../koktobe/sound.js';
import { master } from '../volume.js';

export function createSound() {
  const bits = createBits();
  let ctx = null, wind, edge;
  function ready() {
    if (ctx) return true;
    try {
      ctx = new AudioContext();
    } catch {
      return false;
    }
    const noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate), d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const strip = (type, freq, q) => {
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = noise;
      s.loop = true;
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      g.gain.value = 0;
      s.connect(f).connect(g).connect(master(ctx));
      s.start();
      return { f, g };
    };
    wind = strip('bandpass', 380, 0.6);
    edge = strip('highpass', 2600, 0.4);
    return true;
  }
  return {
    ...bits,
    // speed — м/с, slide — насколько боком идут канты
    wind(speed, slide) {
      if (!speed && !ctx) return;
      if (!ready()) return;
      if (ctx.state === 'suspended') ctx.resume();
      const t = ctx.currentTime;
      wind.g.gain.setTargetAtTime(Math.min(0.32, (speed * speed) / 2600), t, 0.15);
      wind.f.frequency.setTargetAtTime(260 + speed * 26, t, 0.2);
      edge.g.gain.setTargetAtTime(speed > 0.5 ? Math.min(0.12, 0.012 + slide * 0.012) : 0, t, 0.06);
    },
    off() {
      ctx?.close();
      ctx = null;
    },
  };
}
