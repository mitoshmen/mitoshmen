// Звуки машины: мотор, выхлоп, турбина, шины, ветер, сигнал, реле поворотника, удар. Всё синтезируется, файлов нет.
import { HORNS, PERIOD, RATE as FINE, hornLoop, relayLoop } from './clicks.js';
import { BANDS, RATE, engineLoop, mix } from './engine.js';

export function createSound() {
  let ctx = null, out, main, engine, skid, wind, crunch, turbo, honk, air, spec = null, muted = false, before = { gas: 0, gear: 1, k: 0 }, boost = 0, popAt = 0, relay = null, street;
  const records = new Map(); // готовые записи гудков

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
    main = ctx.createGain();
    out.connect(main).connect(ctx.destination);
    air = noise();
    const low = ctx.createBiquadFilter(), bass = ctx.createBiquadFilter(), gain = ctx.createGain();
    low.type = 'lowpass';
    low.Q.value = 0.8;
    bass.type = 'lowshelf';
    bass.frequency.value = 170;
    bass.gain.value = 5;
    gain.gain.value = 0;
    low.connect(bass).connect(gain).connect(out);
    engine = { low, gain, loops: [] };
    if (spec) motor(spec);
    skid = loop(air, 'bandpass', 900, 3.5);
    wind = loop(air, 'lowpass', 500, 0.4);
    crunch = loop(air, 'highpass', 2600, 0.3); // снег под колёсами
    turbo = loop(air, 'bandpass', 4000, 14);
    honk = {};
    // отзвук домов вокруг: затухающий шум
    street = ctx.createConvolver();
    const echo = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate), d = echo.getChannelData(0), wet = ctx.createGain();
    for (let i = 0, v = 0; i < d.length; i++) d[i] = (v += (Math.random() * 2 - 1 - v) * 0.35) * Math.exp(-i / (ctx.sampleRate * 0.11)) * Math.min(1, i / (ctx.sampleRate * 0.02));
    street.buffer = echo;
    wet.gain.value = 0.22;
    street.connect(wet).connect(out);
  }

  // у каждой машины свой мотор: записи на пяти оборотах, между ними плавно переходим
  function motor(car) {
    spec = car;
    if (!ctx || engine.kind === car.model) return;
    for (const { src } of engine.loops) src.stop();
    engine.kind = car.model;
    engine.loops = BANDS.map((rpm) => {
      const data = engineLoop(rpm, car.engine), buffer = ctx.createBuffer(1, data.length, RATE);
      buffer.copyToChannel(data, 0);
      const src = Object.assign(ctx.createBufferSource(), { buffer, loop: true }), level = ctx.createGain();
      level.gain.value = 0;
      src.connect(level).connect(engine.low);
      src.start();
      return { src, level, rpm };
    });
  }
  // хлопок в трубе после сброса газа
  function pop(force) {
    click(170 + Math.random() * 160, 0.5 * force, 0.09, 0.8);
    click(1100 + Math.random() * 900, 0.22 * force, 0.03, 1);
    tone(70 + Math.random() * 25, 0.35 * force, 0.07, 'sine', 0.6);
  }

  const record = (key, make) => {
    if (!records.has(key)) {
      const data = make(), buffer = ctx.createBuffer(1, data.length, FINE);
      buffer.copyToChannel(data, 0);
      records.set(key, buffer);
    }
    return records.get(key);
  };
  // гудок: пока держат кнопку, крутится запись; начинается с рывка мембраны, после — короткий отзвук улицы
  function horn(key, on, volume = 1, kind = 'sultan') {
    if (!ctx || (muted && on)) return;
    const h = honk[key], at = ctx.currentTime;
    if (!on) {
      if (!h) return;
      h.gain.gain.cancelScheduledValues(at);
      h.gain.gain.setTargetAtTime(0, at, 0.022);
      h.src.playbackRate.setTargetAtTime(0.9, at, 0.05);
      h.src.stop(at + 0.25);
      delete honk[key];
      return;
    }
    const level = 0.62 * volume, far = 1400 + 9000 * Math.sqrt(volume); // издалека глуше
    if (h) {
      h.gain.gain.setTargetAtTime(level, at, 0.05);
      h.air.frequency.setTargetAtTime(far, at, 0.05);
      return;
    }
    const notes = HORNS[kind] ?? HORNS.sultan;
    const src = Object.assign(ctx.createBufferSource(), { buffer: record(`horn:${notes}`, () => hornLoop(notes)), loop: true }), air = ctx.createBiquadFilter(), gain = ctx.createGain();
    air.type = 'lowpass';
    air.frequency.value = far;
    air.Q.value = 0.4;
    src.playbackRate.setValueAtTime(0.93, at);
    src.playbackRate.setTargetAtTime(1, at, 0.014);
    gain.gain.setValueAtTime(0, at);
    gain.gain.setTargetAtTime(level, at, 0.007);
    src.connect(air).connect(gain);
    gain.connect(out);
    gain.connect(street);
    src.start(at, Math.random() * 0.9);
    honk[key] = { src, gain, air };
  }
  // реле поворотника: запись идёт по кругу, поэтому ритм ровный, даже если картинка дёргается
  function blinker(on, since = 0, inside = false) {
    if (!ctx) return;
    const at = ctx.currentTime;
    if (!on || muted) {
      if (!relay) return;
      relay.gain.gain.setTargetAtTime(0, at, 0.01);
      relay.src.stop(at + 0.08);
      relay = null;
      return;
    }
    const level = inside ? 0.85 : 0.5;
    if (relay) return void (relay.level !== level && relay.gain.gain.setTargetAtTime((relay.level = level), at, 0.05));
    const src = Object.assign(ctx.createBufferSource(), { buffer: record('relay', relayLoop), loop: true }), gain = ctx.createGain();
    gain.gain.value = level;
    src.connect(gain).connect(out);
    src.start(at, since % PERIOD);
    relay = { src, gain, level };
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
    duck(quiet) { main?.gain.setTargetAtTime(quiet ? 0.4 : 1, ctx.currentTime, 0.09); },
    quiet() {
      if (honk) for (const k of Object.keys(honk)) horn(k, false);
      blinker(false);
    },
    horn,
    blinker,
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
    motor,
    // стартер крутит, потом мотор схватывает
    ignite() {
      if (!ctx || muted) return;
      if (spec?.engine.electric) return void [523, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.07, 0.35, 'sine'), i * 110));
      for (let i = 0; i < 6; i++) setTimeout(() => (click(620, 0.2, 0.07, 2), tone(95, 0.16, 0.08, 'sawtooth', 0.8)), i * 85);
      setTimeout(() => pop(0.5), 540);
    },
    // смотрит, сбросили ли газ: true — из трубы хлопнуло, пора пустить дымок
    drive({ rpm, redline, gas, gear, speed, slip, steer = 0, offroad, inside }) {
      if (!ctx) return false;
      const at = ctx.currentTime, v = Math.abs(speed), on = muted ? 0 : 1, k = rpm / redline, { turbo: blower = 0, loud = 1, electric } = spec?.engine ?? {};
      const hum = electric ? Math.min(1, v / 4) * (0.45 + gas * 0.55) : 1; // электромобиль на месте молчит
      const parts = mix(rpm);
      engine.loops.forEach(({ src, level, rpm: own }, i) => {
        src.playbackRate.setTargetAtTime(rpm / own, at, 0.03);
        level.gain.setTargetAtTime(parts[i], at, 0.04);
      });
      const shift = gear !== before.gear && gear > 1 && v > 4;
      engine.low.frequency.setTargetAtTime((inside ? 420 : 900) + k * (gas ? (inside ? 1900 : 5200) : inside ? 500 : 1300), at, 0.05);
      if (shift) engine.gain.gain.setValueAtTime(0.03, at); // коробка переключилась: тяга на миг пропадает
      engine.gain.gain.setTargetAtTime(on * loud * hum * (inside ? 0.7 : 1) * (0.1 + k * 0.1 + gas * (0.09 + k * 0.08)), at, shift ? 0.11 : 0.05);
      // турбина раскручивается под газом, при сбросе — «пшш»
      boost += ((gas && k > 0.3 ? k : 0) - boost) * (gas ? 0.03 : 0.12);
      turbo.filter.frequency.setTargetAtTime(2200 + boost * 5200, at, 0.05);
      turbo.gain.gain.setTargetAtTime(on * blower * boost * 0.22, at, 0.06);
      const lifted = before.gas && !gas && before.k > 0.5;
      if (lifted && blower > 0.4) click(3400, 0.22 * blower * before.k, 0.28, 0.7);
      if (lifted && loud > 0.9) popAt = at + 0.12;
      let popped = false;
      if (popAt && at > popAt) {
        pop(on * loud * (0.35 + Math.random() * 0.5));
        popped = true;
        popAt = !gas && k > 0.4 && Math.random() < 0.72 ? at + 0.06 + Math.random() * 0.16 : 0;
      }
      if (gas) popAt = 0;
      before = { gas, gear, k };
      // на снегу шины не визжат, а шуршат
      const slide = v > 4 ? Math.max(0, Math.min(1, (Math.abs(slip) - 0.1) * 3)) : 0;
      skid.filter.frequency.setTargetAtTime(offroad ? 420 : 780 + v * 9, at, 0.1);
      skid.gain.gain.setTargetAtTime(on * slide * 0.42, at, 0.06);
      crunch.gain.gain.setTargetAtTime(on * Math.min(0.1, v * (offroad ? 0.012 : 0.0016) + slide * 0.07 + Math.abs(steer) * Math.min(v, 14) * 0.003) * (inside ? 0.5 : 1), at, 0.1);
      wind.filter.frequency.setTargetAtTime(220 + v * 16, at, 0.2);
      wind.gain.gain.setTargetAtTime(on * Math.min(0.16, v * 0.0032 + (offroad ? v * 0.006 : 0)), at, 0.2);
      return popped;
    },
  };
}
