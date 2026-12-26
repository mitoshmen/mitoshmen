// Звуки машины: мотор, шины, ветер, сигнал, реле поворотника, удар. Всё синтезируется, файлов нет.
export function createSound() {
  let ctx = null, out, engine, skid, wind, honk, air, muted = false;

  function noise(seconds = 2) {
    const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate), d = buffer.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return buffer;
  }
  const loop = (buffer, type, freq, q) => {
    const src = Object.assign(ctx.createBufferSource(), { buffer, loop: true }), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    gain.gain.value = 0;
    src.connect(filter).connect(gain).connect(out);
    src.start();
    return { filter, gain };
  };

  function build() {
    ctx = new (window.AudioContext ?? window.webkitAudioContext)();
    out = ctx.createDynamicsCompressor();
    out.connect(ctx.destination);
    air = noise();
    // мотор: вспышки в цилиндрах — основной тон, половинный даёт бас, шум — впуск
    const shape = ctx.createWaveShaper(), low = ctx.createBiquadFilter(), gain = ctx.createGain();
    shape.curve = Float32Array.from({ length: 257 }, (_, i) => Math.tanh((i / 128 - 1) * 2.6));
    low.type = 'lowpass';
    low.Q.value = 1.4;
    gain.gain.value = 0;
    const tones = [['sawtooth', 1, 0.34], ['sawtooth', 0.5, 0.42], ['triangle', 0.252, 0.5], ['sine', 1.503, 0.18]].map(([type, mul, level]) => {
      const osc = ctx.createOscillator(), g = ctx.createGain();
      osc.type = type;
      g.gain.value = level;
      osc.connect(g).connect(shape);
      osc.start();
      return { osc, mul };
    });
    const intake = Object.assign(ctx.createBufferSource(), { buffer: air, loop: true }), breath = ctx.createGain();
    breath.gain.value = 0.12;
    intake.connect(breath).connect(shape);
    intake.start();
    const floor = Object.assign(ctx.createBiquadFilter(), { type: 'highpass' });
    floor.frequency.value = 38; // ниже динамики телефона всё равно не играют
    shape.connect(low).connect(floor).connect(gain).connect(out);
    engine = { tones, low, gain, breath };
    skid = loop(air, 'bandpass', 900, 3.5);
    wind = loop(air, 'lowpass', 500, 0.4);
    honk = {};
  }

  // двухголосый гудок: ля и до-диез, как у легковых машин
  function horn(key, on, volume = 1) {
    if (!ctx || (muted && on)) return;
    const h = honk[key];
    if (!on) {
      if (!h) return;
      h.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.025);
      for (const o of h.list) o.stop(ctx.currentTime + 0.2);
      delete honk[key];
      return;
    }
    if (h) return void h.gain.gain.setTargetAtTime(0.16 * volume, ctx.currentTime, 0.05);
    const gain = ctx.createGain(), tone = ctx.createBiquadFilter(), body = ctx.createBiquadFilter();
    tone.type = 'bandpass';
    tone.frequency.value = 1500;
    tone.Q.value = 0.5;
    body.type = 'peaking';
    body.frequency.value = 2300;
    body.gain.value = 9;
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(0.16 * volume, ctx.currentTime, 0.012);
    const list = [440, 554].flatMap((f) => [1, 1.004].map((k) => {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f * k * 0.94;
      o.frequency.setTargetAtTime(f * k, ctx.currentTime, 0.02); // мембрана раскачивается не сразу
      o.connect(tone);
      o.start();
      return o;
    }));
    tone.connect(body).connect(gain).connect(out);
    honk[key] = { list, gain };
  }

  // короткий щелчок: шум через узкий фильтр
  function click(freq, volume, length = 0.02, q = 6) {
    if (!ctx || muted) return;
    const t = ctx.currentTime, src = Object.assign(ctx.createBufferSource(), { buffer: air }), f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = q;
    g.gain.setValueAtTime(volume, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    src.connect(f).connect(g).connect(out);
    src.start(t, Math.random());
    src.stop(t + length + 0.02);
  }
  function tone(freq, volume, length, type = 'sine', slide = 1) {
    if (!ctx || muted) return;
    const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(freq * slide, t + length);
    g.gain.setValueAtTime(volume, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + length + 0.02);
  }

  return {
    get ctx() { return ctx; },
    get output() { return out; },
    get muted() { return muted; },
    set muted(v) {
      muted = v;
      if (v) this.quiet();
    },
    on() {
      if (!ctx) build();
      ctx.resume();
    },
    off() {
      if (!ctx) return;
      this.quiet();
      ctx.suspend();
    },
    quiet() { if (honk) for (const k of Object.keys(honk)) horn(k, false); },
    horn,
    // реле: «тик» при включении лампы, «так» пониже при выключении
    tick(on, both) {
      click(on ? 2600 : 1700, both ? 0.5 : 0.36, 0.022, 5);
      click(on ? 5200 : 3900, 0.16, 0.008, 3);
    },
    lever() { click(1300, 0.3, 0.03, 3); },
    crash(force) {
      click(240, 0.9 * force, 0.32, 0.6);
      click(2800, 0.35 * force, 0.16, 1.2);
      tone(82, 0.5 * force, 0.25, 'sine', 0.5);
    },
    coins() { [1318, 1760, 2093].forEach((f, i) => setTimeout(() => tone(f, 0.09, 0.25, 'triangle'), i * 70)); },
    shutter() {
      click(3200, 0.5, 0.03, 2);
      setTimeout(() => click(1900, 0.4, 0.04, 2), 60);
    },
    drive({ rpm, redline, gas, speed, slip, offroad, inside }) {
      if (!ctx) return;
      const at = ctx.currentTime, v = Math.abs(speed), loud = muted ? 0 : 1, k = rpm / redline;
      for (const { osc, mul } of engine.tones) osc.frequency.setTargetAtTime((rpm / 30) * mul, at, 0.04);
      engine.low.frequency.setTargetAtTime((inside ? 170 : 260) + k * (gas ? 1500 : 700), at, 0.06);
      engine.gain.gain.setTargetAtTime(loud * (0.028 + k * 0.03 + gas * 0.035), at, 0.05);
      engine.breath.gain.setTargetAtTime(0.05 + gas * 0.25, at, 0.08);
      // на снегу шины не визжат, а шуршат
      const slide = v > 4 ? Math.max(0, Math.min(1, (Math.abs(slip) - 0.1) * 3)) : 0;
      skid.filter.frequency.setTargetAtTime(offroad ? 420 : 780 + v * 9, at, 0.1);
      skid.gain.gain.setTargetAtTime(loud * slide * 0.42, at, 0.06);
      wind.filter.frequency.setTargetAtTime(220 + v * 16, at, 0.2);
      wind.gain.gain.setTargetAtTime(loud * Math.min(0.16, v * 0.0032 + (offroad ? v * 0.006 : 0)), at, 0.2);
    },
  };
}
