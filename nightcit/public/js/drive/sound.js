// Звуки машины: мотор, выхлоп, турбина, шины, ветер, сигнал, реле поворотника, удар. Всё синтезируется, файлов нет.
import { HORNS, PERIOD, RATE as FINE, boomLoop, hornLoop, relayLoop, sirenLoop } from './clicks.js';
import { BANDS, RATE, engineLoop, mix } from './engine.js';
import { master } from '../volume.js';

export function createSound() {
  let tape = null, ctx = null, out, own, town, speech, mouth, main, ears, soft, engine, skid, wind, crunch, turbo, honk, air, spec = null, muted = false, before = { gas: 0, gear: 1, k: 0 }, boost = 0, popAt = 0, relay = null, street, road, sirens, passing, trim = 0, hum = null, plant = null, humming = null, idle = 0, load = 0, flying = 0, shower = null, chirpAt = 0, blades = null;
  const levels = { car: 1, city: 1, voice: 1 }; // громкость: своя машина, город вокруг, голоса
  const records = new Map(); // готовые записи гудков

  function noise(seconds = 2) {
    const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate), d = buffer.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return buffer;
  }
  const loop = (buffer, type, freq, q, to = own) => {
    const src = Object.assign(ctx.createBufferSource(), { buffer, loop: true }), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    gain.gain.value = 0;
    src.connect(filter).connect(gain).connect(to);
    src.start();
    return { filter, gain };
  };

  function build() {
    ctx = new (window.AudioContext ?? window.webkitAudioContext)();
    out = ctx.createDynamicsCompressor();
    main = ctx.createGain();
    [own, town, mouth, speech] = [levels.car, levels.city, levels.voice, levels.voice].map((v) => {
      const g = ctx.createGain();
      g.gain.value = v;
      return g;
    });
    for (const g of [own, town, mouth]) g.connect(out);
    speech.connect(master(ctx));
    // последняя ступень: громкие места скругляются, а не хрипят
    soft = ctx.createWaveShaper();
    soft.curve = Float32Array.from({ length: 1025 }, (_, i) => {
      const v = i / 512 - 1, a = Math.abs(v);
      return a < 0.6 ? v : Math.sign(v) * (0.6 + 0.35 * Math.tanh((a - 0.6) / 0.35));
    });
    ears = ctx.createBiquadFilter(); // после сильного удара уши закладывает
    ears.type = 'lowpass';
    ears.frequency.value = 20000;
    out.connect(main).connect(ears).connect(soft).connect(master(ctx));
    air = noise();
    const low = ctx.createBiquadFilter(), bass = ctx.createBiquadFilter(), gain = ctx.createGain();
    low.type = 'lowpass';
    low.Q.value = 0.8;
    bass.type = 'lowshelf';
    bass.frequency.value = 170;
    bass.gain.value = 2.5;
    gain.gain.value = 0;
    low.connect(bass).connect(gain).connect(own);
    engine = { low, gain, loops: [], echo: ctx.createGain() };
    engine.echo.gain.value = 0;
    if (spec) motor(spec);
    skid = loop(air, 'bandpass', 900, 3.5);
    wind = loop(air, 'lowpass', 500, 0.4);
    crunch = loop(air, 'highpass', 2600, 0.3); // снег под колёсами
    turbo = loop(air, 'bandpass', 4000, 14);
    road = loop(air, 'bandpass', 620, 0.7); // гул шин по асфальту
    sirens = {};
    honk = {};
    // отзвук домов вокруг: затухающий шум
    street = ctx.createConvolver();
    const echo = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate), d = echo.getChannelData(0), wet = ctx.createGain();
    for (let i = 0, v = 0; i < d.length; i++) d[i] = (v += (Math.random() * 2 - 1 - v) * 0.35) * Math.exp(-i / (ctx.sampleRate * 0.11)) * Math.min(1, i / (ctx.sampleRate * 0.02));
    street.buffer = echo;
    wet.gain.value = 0.22;
    street.connect(wet).connect(town);
    gain.connect(engine.echo).connect(street); // дома и тоннель отвечают мотору
    passing = [0, 1, 2].map(cruiser);
  }

  // у каждой машины свой мотор: записи на пяти оборотах, под газом и без; между ними плавно переходим
  const once = (data, rate = RATE) => {
    const buffer = ctx.createBuffer(1, data.length, rate);
    buffer.copyToChannel(data, 0);
    return buffer;
  };
  const spin = (buffer, to) => {
    const src = Object.assign(ctx.createBufferSource(), { buffer, loop: true }), level = ctx.createGain();
    level.gain.value = 0;
    src.connect(level).connect(to);
    src.start(0, Math.random() * buffer.duration);
    return { src, level };
  };
  function motor(car) {
    spec = car;
    if (!ctx || engine.kind === car.model) return;
    for (const { src } of engine.loops) src.stop();
    engine.kind = car.model;
    const loops = (engine.loops = []);
    // записи считаются по одной между кадрами, чтобы картинка не замерла
    const todo = [true, false].flatMap((pull) => (car.engine.electric && !pull ? [] : BANDS.map((rpm, band) => ({ rpm, band, pull })))).sort((p, q) => p.band - q.band);
    const next = () => {
      const job = todo.shift();
      if (!job || engine.kind !== car.model) return;
      loops.push({ ...job, ...spin(once(engineLoop(job.rpm, car.engine, 7, job.pull)), engine.low) });
      setTimeout(next, 4);
    };
    for (let i = 0; i < 2; i++) next();
  }
  // чужая машина рядом: мотор и шорох шин, слышно, с какой стороны она проехала
  function cruiser(i) {
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null, dull = ctx.createBiquadFilter(), gain = ctx.createGain(), hum = spin(record(`cruise${i}`, () => engineLoop(1900 + i * 260, { cyl: [4, 6, 4][i], loud: 0.7 }, 11 + i), RATE), dull), hiss = spin(air, dull);
    dull.type = 'lowpass';
    dull.frequency.value = 1200;
    gain.gain.value = 0;
    if (pan) dull.connect(gain).connect(pan).connect(town);
    else dull.connect(gain).connect(town);
    hum.level.gain.value = 0.55;
    hiss.level.gain.value = 0.12;
    return { pan, dull, gain, hum, id: null };
  }
  // хлопок в трубе после сброса газа
  function pop(force) {
    click(170 + Math.random() * 160, 0.5 * force, 0.09, 0.8, own);
    click(1100 + Math.random() * 900, 0.22 * force, 0.03, 1, own);
    tone(70 + Math.random() * 25, 0.35 * force, 0.07, 'sine', 0.6, own);
  }

  const record = (key, make, rate = FINE) => {
    if (!records.has(key)) records.set(key, once(make(), rate));
    return records.get(key);
  };
  // гудок: пока держат кнопку, крутится запись; начинается с рывка мембраны, после — короткий отзвук улицы
  function horn(key, on, volume = 1, kind = 'sorokovka') {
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
    const notes = HORNS[kind] ?? HORNS.sorokovka;
    const src = Object.assign(ctx.createBufferSource(), { buffer: record(`horn:${notes}`, () => hornLoop(notes)), loop: true }), air = ctx.createBiquadFilter(), gain = ctx.createGain();
    air.type = 'lowpass';
    air.frequency.value = far;
    air.Q.value = 0.4;
    src.playbackRate.setValueAtTime(0.93, at);
    src.playbackRate.setTargetAtTime(1, at, 0.014);
    gain.gain.setValueAtTime(0, at);
    gain.gain.setTargetAtTime(level, at, 0.007);
    src.connect(air).connect(gain);
    gain.connect(town);
    gain.connect(street);
    src.start(at, Math.random() * 0.9);
    honk[key] = { src, gain, air };
  }
  // сирена патруля: крутится, пока идёт погоня; side — слева или справа, near — 0…1, shift — выше, когда едет на нас
  function siren(key, near, side = 0, shift = 1) {
    if (!ctx) return;
    const at = ctx.currentTime, s = sirens[key];
    if (!near || muted) {
      if (!s) return;
      s.gain.gain.setTargetAtTime(0, at, 0.12);
      s.src.stop(at + 0.6);
      delete sirens[key];
      return;
    }
    const level = 0.34 * near, far = 700 + 5200 * near;
    if (s) {
      s.gain.gain.setTargetAtTime(level, at, 0.1);
      s.dull.frequency.setTargetAtTime(far, at, 0.1);
      s.src.playbackRate.setTargetAtTime(shift, at, 0.15);
      s.pan?.pan.setTargetAtTime(side, at, 0.1);
      return;
    }
    const src = Object.assign(ctx.createBufferSource(), { buffer: record('siren', sirenLoop, RATE), loop: true }), dull = ctx.createBiquadFilter(), gain = ctx.createGain(), pan = ctx.createStereoPanner?.() ?? null;
    dull.type = 'lowpass';
    dull.frequency.value = far;
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(level, at, 0.2);
    src.connect(dull).connect(gain);
    if (pan) gain.connect(pan).connect(town);
    else gain.connect(town);
    gain.connect(street);
    src.start(at, Math.random() * 3);
    sirens[key] = { src, dull, gain, pan };
  }
  // три ближайшие чужие машины: { id, far, side, v, shift }
  function around(list) {
    if (!ctx) return;
    const at = ctx.currentTime, near = list.slice(0, passing.length);
    for (const p of passing) if (!near.some((c) => c.id === p.id)) p.id = null;
    for (const c of near) if (!passing.some((p) => p.id === c.id)) {
      const free = passing.find((p) => p.id === null);
      if (free) free.id = c.id;
    }
    for (const p of passing) {
      const c = near.find((v) => v.id === p.id);
      p.gain.gain.setTargetAtTime(c && !muted ? (0.24 * (0.35 + Math.min(1, c.v / 16))) / (1 + (c.far / 7) ** 2) : 0, at, 0.08);
      if (!c) continue;
      p.pan?.pan.setTargetAtTime(c.side * 0.85, at, 0.06);
      p.dull.frequency.setTargetAtTime(500 + 3800 / (1 + c.far / 9), at, 0.08);
      p.hum.src.playbackRate.setTargetAtTime((0.45 + Math.min(1.1, c.v / 17)) * c.shift, at, 0.1);
    }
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
    src.connect(gain).connect(own);
    src.start(at, since % PERIOD);
    relay = { src, gain, level };
  }

  // короткий щелчок: шум через узкий фильтр
  function click(freq, volume, length = 0.02, q = 6, to = town) {
    if (!ctx || muted) return;
    const t = ctx.currentTime, src = Object.assign(ctx.createBufferSource(), { buffer: air }), f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = q;
    g.gain.setValueAtTime(volume, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    src.connect(f).connect(g).connect(to);
    src.start(t, Math.random());
    src.stop(t + length + 0.02);
  }
  function tone(freq, volume, length, type = 'sine', slide = 1, to = town) {
    if (!ctx || muted) return;
    const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(freq * slide, t + length);
    g.gain.setValueAtTime(volume, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    o.connect(g).connect(to);
    o.start(t);
    o.stop(t + length + 0.02);
  }

  return {
    get ctx() { return ctx; },
    // разрыв салюта: звук приходит позже вспышки, издалека — глухой раскат
    boom(far, side, size, crackle) {
      if (!ctx || muted || flying > 14) return;
      const src = ctx.createBufferSource(), low = ctx.createBiquadFilter(), gain = ctx.createGain(), pan = ctx.createStereoPanner?.(), at = ctx.currentTime + far / 343;
      const k = crackle ? 2 : Math.random() < 0.5 ? 0 : 1;
      src.buffer = record(`boom${k}`, () => boomLoop(k), 22050);
      src.playbackRate.value = (1.25 - size * 0.3) * (0.92 + Math.random() * 0.16);
      low.type = 'lowpass';
      low.frequency.value = 600 + 9000 / (1 + (far / 130) ** 2);
      gain.gain.value = Math.min(0.75, 0.9 / (1 + (far / 190) ** 1.5));
      src.connect(low).connect(gain);
      if (pan) {
        pan.pan.value = side * 0.8;
        gain.connect(pan).connect(town);
      } else gain.connect(town);
      flying++;
      src.onended = () => flying--;
      src.start(at);
    },
    // откуда говорят: speech — навигатор, прямо в уши; mouth — рупор патруля, вместе с остальным городом
    get speech() { return speech; },
    get mouth() { return mouth; },
    // громкость части звуков, 0…1
    level(kind, v) {
      levels[kind] = v;
      if (ctx) for (const g of { car: [own], city: [town], voice: [speech, mouth] }[kind]) g.gain.setTargetAtTime(v, ctx.currentTime, 0.04);
    },
    // звук улицы и машины для записи видео; радио и голоса игроков в него не попадают
    tap() {
      if (!ctx || !ctx.createMediaStreamDestination) return null;
      if (!tape) soft.connect(tape = ctx.createMediaStreamDestination());
      return tape.stream;
    },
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
      for (const k of Object.keys(sirens ?? {})) siren(k, 0);
      if (passing) around([]);
      blinker(false);
    },
    horn, siren, around,
    blinker,
    order() { [880, 1174, 880, 1174].forEach((f, i) => setTimeout(() => tone(f, 0.12, 0.16, 'triangle'), i * 130)); }, // пришёл заказ
    // погода: дождь по улице или по крыше машины, капли, гром издалека, птицы днём и сверчки ночью
    weather(t, { rain, soak, wind: blow, cover, storm }, { inside, under, warm, night, speed = 0 }) {
      if (!ctx) return;
      const at = ctx.currentTime, on = muted || under ? 0 : 1;
      if (rain > 0.02 || shower) {
        shower ??= [loop(noise(), 'highpass', 1800, 0.3, town), loop(noise(), 'lowpass', 420, 0.5, town), loop(noise(), 'bandpass', 3600, 0.5, town)];
        shower[0].gain.gain.setTargetAtTime(on * rain * (inside ? 0.022 : 0.075), at, 0.4); // шелест
        shower[1].gain.gain.setTargetAtTime(on * rain * (inside ? 0.34 : 0.1), at, 0.4); // гул по крыше
        shower[2].gain.gain.setTargetAtTime(on * soak * (1 - cover) * Math.min(0.09, speed * 0.0045) * (inside ? 0.45 : 1), at, 0.2); // шины по воде
      }
      if (on && inside && rain > 0.2 && Math.random() < rain * 0.25) click(700 + Math.random() * 1500, 0.05 + Math.random() * 0.06, 0.03, 3);
      if (!on || t < chirpAt || !warm || cover > 0.3 || rain > 0.1 || blow > 0.7) return;
      if (night > 0.6) {
        chirpAt = t + 0.5 + Math.random() * 0.9;
        for (let i = 0; i < 3; i++) setTimeout(() => tone(4300 + Math.random() * 120, inside ? 0.004 : 0.012, 0.035, 'triangle'), i * 52);
      } else if (night < 0.4) {
        chirpAt = t + 1.2 + Math.random() * 5;
        const f = 2300 + Math.random() * 1700, n = 2 + Math.floor(Math.random() * 4), slide = Math.random() < 0.5 ? 1.35 : 0.72;
        for (let i = 0; i < n; i++) setTimeout(() => tone(f * (1 + Math.random() * 0.12), inside ? 0.006 : 0.022, 0.07 + Math.random() * 0.05, 'sine', slide), i * 115);
      }
    },
    thunder(far) {
      if (!ctx || muted) return;
      const at = ctx.currentTime + far / 343, near = 1 / (1 + far / 1200), src = Object.assign(ctx.createBufferSource(), { buffer: air, loop: true }), low = ctx.createBiquadFilter(), gain = ctx.createGain(), long = 2.6 + Math.random() * 2.4;
      low.type = 'lowpass';
      low.frequency.setValueAtTime(240 + 900 * near, at);
      low.frequency.exponentialRampToValueAtTime(70, at + long);
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(0.9 * near + 0.25, at + 0.05);
      for (let k = 0.35; k < long - 0.4; k += 0.3 + Math.random() * 0.4) gain.gain.linearRampToValueAtTime((0.15 + Math.random() * 0.7) * (0.9 * near + 0.25) * (1 - k / long), at + k); // раскаты
      gain.gain.linearRampToValueAtTime(0, at + long);
      src.connect(low).connect(gain).connect(town);
      src.start(at, Math.random());
      src.stop(at + long + 0.1);
    },
    wiper() { click(520, 0.07, 0.16, 1.4); },
    // работа на станции: бензин булькает, щётки шуршат, гайковёрт стучит
    work(kind) {
      if (kind === 'fix') click(1900 + Math.random() * 500, 0.16, 0.035, 2.2), tone(120, 0.05, 0.04, 'square', 0.8); // гайковёрт
      if (kind === 'click') click(2600, 0.2, 0.03, 1.4); // пистолет отщёлкнул: бак полон
    },
    // ровный шум работы: насос колонки, вода и щётки, сушка; null — тишина
    service(kind) {
      if (!ctx || (!plant && !kind) || kind === humming) return;
      if (humming === 'fuel') this.work('click');
      humming = kind;
      plant ??= [loop(noise(), 'bandpass', 240, 1.4, town), loop(noise(), 'highpass', 1500, 0.4, town)];
      const at = ctx.currentTime, [low, high] = muted ? [0, 0] : { fuel: [0.5, 0.05], wash: [0.35, 0.2], dry: [0.9, 0.1] }[kind] ?? [0, 0];
      plant[0].filter.frequency.setTargetAtTime(kind === 'fuel' ? 190 : kind === 'dry' ? 420 : 260, at, 0.1);
      plant[0].gain.gain.setTargetAtTime(low, at, 0.18);
      plant[1].gain.gain.setTargetAtTime(high, at, 0.18);
    },
    // трамвай: два тона у дверей, звонок, гул колёс по скорости
    chime() { [784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.12, 0.5, 'sine'), i * 220)); },
    bell() { for (let i = 0; i < 4; i++) setTimeout(() => (tone(1480, 0.16, 0.3, 'triangle'), tone(2210, 0.07, 0.2, 'sine')), i * 130); },
    tram(v) {
      if (!ctx || (!hum && !v)) return;
      hum ??= [loop(noise(), 'bandpass', 160, 1.2, town), loop(noise(), 'bandpass', 900, 5, town)];
      const at = ctx.currentTime, on = muted ? 0 : 1;
      hum[0].filter.frequency.setTargetAtTime(120 + v * 16, at, 0.2);
      hum[0].gain.gain.setTargetAtTime(on * Math.min(0.5, v * 0.04), at, 0.2);
      hum[1].filter.frequency.setTargetAtTime(420 + v * 60, at, 0.2);
      hum[1].gain.gain.setTargetAtTime(on * Math.min(0.12, v * 0.009), at, 0.2);
    },
    // копыто: по асфальту звонко, по снегу глухо
    hoof(force, soft) {
      if (soft) return void (click(300 + Math.random() * 120, 0.2 * force, 0.08, 0.9), click(1700 + Math.random() * 500, 0.06 * force, 0.06, 0.8));
      click(1150 + Math.random() * 380, 0.3 * force, 0.028, 5);
      tone(330 + Math.random() * 90, 0.1 * force, 0.045, 'triangle', 0.6);
    },
    // винты: низкий хлопающий гул, при взлёте гуще
    chopper(k, pull = 0) {
      if (!ctx || (!blades && !k)) return;
      if (!blades) {
        const wind = loop(noise(), 'lowpass', 420, 0.8, own), flap = ctx.createOscillator(), deep = ctx.createGain(), all = ctx.createGain();
        all.gain.value = 0;
        wind.gain.disconnect();
        wind.gain.gain.value = 0.5;
        deep.gain.value = 0.42;
        flap.type = 'sawtooth';
        flap.connect(deep).connect(wind.gain.gain);
        flap.start();
        wind.gain.connect(all).connect(own);
        blades = { wind, flap, all };
      }
      const at = ctx.currentTime;
      blades.all.gain.setTargetAtTime(muted ? 0 : k * (0.55 + 0.2 * pull), at, 0.1);
      blades.flap.frequency.setTargetAtTime(3 + 13 * k, at, 0.2);
      blades.wind.filter.frequency.setTargetAtTime(160 + 340 * k + 120 * pull, at, 0.2);
    },
    beep(go) { tone(go ? 1320 : 660, go ? 0.2 : 0.14, go ? 0.6 : 0.16, 'square'); }, // огни старта и ворота
    // шаг: по снегу хрустит, по асфальту глухо
    step(force, snowy) {
      if (snowy) {
        click(2600 + Math.random() * 900, 0.1 * force, 0.07, 0.9);
        setTimeout(() => click(1500 + Math.random() * 500, 0.12 * force, 0.09, 0.8), 45);
      } else click(420 + Math.random() * 120, 0.13 * force, 0.05, 1);
    },
    door() {
      click(900, 0.25, 0.03, 2);
      setTimeout(() => (click(150, 0.9, 0.14, 0.8), click(1700, 0.2, 0.04, 1)), 330);
    },
    // дөнерная: положили начинку, провели ножом, завернули, не угадали
    plop() { click(260, 0.5, 0.06, 0.9); click(1500, 0.12, 0.04, 1); },
    slice() { click(3400, 0.34, 0.13, 1.6); click(620, 0.3, 0.09, 1); },
    wrap() { [0, 90, 170, 300, 380].forEach((ms, i) => setTimeout(() => click(2300 + i * 260, 0.22, 0.07, 0.8), ms)); },
    nope() { tone(247, 0.16, 0.2, 'triangle', 0.9); setTimeout(() => tone(185, 0.16, 0.34, 'triangle', 0.85), 170); },
    lever() { click(1300, 0.3, 0.03, 3, own); },
    // рычаг коробки: щелчок фиксатора и глухой толчок, когда схватило; no — на ходу не пускает
    shift(no = false) {
      click(900, 0.28, 0.03, 2, own);
      if (no) return void setTimeout(() => tone(150, 0.12, 0.12, 'square', 0.9, own), 40);
      setTimeout(() => (click(260, 0.4, 0.07, 1, own), tone(58, 0.24, 0.12, 'sine', 0.7, own)), 210);
    },
    // оглушило: всё глухо, в ушах звенит, потом слух возвращается
    stun(k) {
      if (!ctx || muted) return;
      const at = ctx.currentTime, long = 1.2 + 2.2 * k;
      ears.frequency.cancelScheduledValues(at);
      ears.frequency.setValueAtTime(420, at);
      ears.frequency.setValueAtTime(420, at + long * 0.35);
      ears.frequency.exponentialRampToValueAtTime(20000, at + long);
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = 3900;
      g.gain.setValueAtTime(0.0001, at);
      g.gain.linearRampToValueAtTime(0.02 * k, at + 0.12);
      g.gain.exponentialRampToValueAtTime(0.0001, at + long);
      o.connect(g).connect(soft);
      o.start(at);
      o.stop(at + long + 0.05);
    },
    crash(force) {
      click(240, 0.9 * force, 0.32, 0.6);
      click(2800, 0.35 * force, 0.16, 1.2);
      tone(82, 0.5 * force, 0.25, 'sine', 0.5);
    },
    // вещь сломалась: дерево трещит, железо скрежещет и звенит, кирпич сыплется; far — метров до неё
    smash(what, force, far = 0) {
      const k = force / (1 + far / 22);
      if (k < 0.03) return;
      if (what === 'wood') for (let i = 0; i < 7; i++) setTimeout(() => click(500 + Math.random() * 1900, k * (0.9 - i * 0.09), 0.03 + Math.random() * 0.05, 1.6), i * (18 + Math.random() * 45));
      else if (what === 'stone') for (let i = 0; i < 9; i++) setTimeout(() => click(180 + Math.random() * 700, k * 0.6, 0.06, 1), i * 34);
      else {
        for (const [f, l] of [[196, 0.5], [331, 0.42], [587, 0.34], [1174, 0.22]]) tone(f * (0.94 + Math.random() * 0.12), k * 0.13, l, 'triangle', 0.97);
        click(1500, 0.6 * k, 0.24, 0.8);
        setTimeout(() => click(760, 0.4 * k, 0.2, 1), 70);
      }
    },
    scrape(force) { click(1900 + Math.random() * 900, 0.3 * force, 0.2, 1.4); },
    glass(force) { for (let i = 0; i < 8; i++) setTimeout(() => click(3600 + Math.random() * 4200, 0.35 * force * Math.random(), 0.03 + Math.random() * 0.05, 9), i * 26 * Math.random() * 3); },
    // упало на землю
    thud(size, far, tree) {
      const k = size / (1 + far / 20);
      if (k < 0.04) return;
      tone(tree ? 58 : 74, 0.6 * k, 0.34, 'sine', 0.55);
      click(tree ? 420 : 300, 0.7 * k, tree ? 0.42 : 0.16, 0.5);
      if (tree) setTimeout(() => click(2600, 0.25 * k, 0.5, 0.4), 40);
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
    drive({ rpm, redline, gas, gear, speed, slip, spin = 0, ice = 0, steer = 0, offroad, inside, tunnel = false, near = 0, off = false }) {
      if (!ctx) return false;
      const at = ctx.currentTime, v = Math.abs(speed), on = muted || off ? 0 : 1, { turbo: blower = 0, loud = 1, electric } = spec?.engine ?? {};
      const hum = electric ? Math.min(1, v / 4) * (0.45 + gas * 0.55) : 1; // электромобиль на месте молчит
      const shift = gear !== before.gear && gear > 1 && v > 4;
      // живой мотор не стоит на ровных оборотах: на холостых чуть гуляет, при переключении на миг проседает
      idle += (Math.random() - 0.5 - idle) * 0.12;
      if (shift) trim = 0.055;
      trim *= 0.86;
      const turns = rpm * (1 - trim) * (electric ? 1 : 1 + idle * (rpm < 1100 ? 0.05 : 0.012)), k = turns / redline, parts = mix(turns);
      // нагрузка растёт под газом быстро, а уходит плавнее — звук раскрывается и захлопывается
      load += ((shift ? 0.1 : gas) - load) * (gas > load ? 0.3 : 0.16);
      const push = Math.sin((load * Math.PI) / 2), rest = Math.cos((load * Math.PI) / 2);
      for (const { src, level, rpm: own, band, pull } of engine.loops) {
        src.playbackRate.setTargetAtTime(turns / own, at, 0.03);
        level.gain.setTargetAtTime(parts[band] * (electric ? 1 : pull ? push : rest * 0.8), at, 0.04);
      }
      engine.low.frequency.setTargetAtTime((inside ? 520 : 1500) + k * (inside ? 700 + 1500 * load : 1800 + 5200 * load), at, 0.05);
      if (shift) engine.gain.gain.setValueAtTime(0.05, at); // коробка переключилась: тяга на миг пропадает
      engine.gain.gain.setTargetAtTime(on * loud ** 0.6 * hum * (inside ? 0.75 : 1) * (0.17 + k * 0.13 + load * (0.13 + k * 0.13)), at, shift ? 0.09 : 0.05);
      engine.echo.gain.setTargetAtTime(tunnel ? 1.5 : 0.18 + near * 0.4, at, 0.25);
      if (shift && loud > 1 && gas) pop(on * 0.32);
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
      const slide = v > 4 ? Math.max(0, Math.min(1, (Math.abs(slip) - 0.1) * 3)) : 0, snowy = Math.max(slide, spin * 0.9);
      skid.filter.frequency.setTargetAtTime(offroad ? 420 : 780 + v * 9, at, 0.1);
      skid.gain.gain.setTargetAtTime(on * slide * 0.42 * (1 - ice * 0.75), at, 0.06);
      crunch.gain.gain.setTargetAtTime(on * Math.min(0.13, v * (offroad ? 0.012 : 0.0016) + snowy * (0.05 + ice * 0.08) + Math.abs(steer) * Math.min(v, 14) * 0.003) * (inside ? 0.5 : 1), at, 0.1);
      road.filter.frequency.setTargetAtTime(inside ? 260 : 480 + v * 9, at, 0.2);
      road.gain.gain.setTargetAtTime(on * (offroad ? 0.3 : 1) * Math.min(0.15, v * 0.0042) * (inside ? 1.5 : 1), at, 0.15);
      wind.filter.frequency.setTargetAtTime(220 + v * 16, at, 0.2);
      wind.gain.gain.setTargetAtTime(on * Math.min(0.16, v * 0.0032 + (offroad ? v * 0.006 : 0)), at, 0.2);
      return popped;
    },
  };
}
