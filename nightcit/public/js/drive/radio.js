// Радио в машине. Станции сочиняются прямо в браузере, чужих записей здесь нет.
// Плюс настоящие станции и своя ссылка: YouTube или прямой адрес потока.
import { embedUrl, parseYouTube } from '../youtube.js';

export const STATIONS = [
  { id: 'night', fm: '100.2', title: 'NightCit FM', about: 'ночной синтвейв', bpm: 104 },
  { id: 'dombyra', fm: '101.4', title: 'Домбыра FM', about: 'күй и бит', bpm: 126 },
  { id: 'alatau', fm: '103.5', title: 'Алатау Lo-Fi', about: 'спокойно, для пробок', bpm: 76 },
  { id: 'toi', fm: '105.7', title: 'Той FM', about: 'танцевальное', bpm: 122 },
];
const hz = (note) => 440 * 2 ** ((note - 69) / 12);
const PLAN = {
  // аккорды по тактам (MIDI), бас — первая нота
  night: [[45, 57, 60, 64], [41, 53, 57, 60], [48, 55, 60, 64], [43, 55, 59, 62]],
  dombyra: [[50, 57], [50, 57], [48, 55], [45, 52]],
  alatau: [[41, 57, 60, 64, 67], [40, 55, 59, 62, 67], [38, 53, 57, 60, 64], [43, 53, 57, 59, 64]],
  toi: [[45, 57, 60, 64], [45, 57, 60, 64], [41, 53, 57, 60], [43, 55, 59, 62]],
};
const SCALE = { night: [69, 72, 74, 76, 79, 81], dombyra: [62, 65, 67, 69, 72, 74, 77], alatau: [69, 72, 74, 76, 79], toi: [69, 71, 72, 76, 77, 81] };

export function createRadio(sound, holder) {
  let on = false, station = 0, bus = null, timer = 0, next = 0, beat = 0, link = null, stream = null, volume = 0.6, low = 1, tune = [], echo;
  const ctx = () => sound.ctx;

  function voice(freq, at, length, level, { type = 'sawtooth', cut = 2000, attack = 0.005, detune = 0, wet = 0 } = {}) {
    const c = ctx(), o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
    o.type = type;
    o.frequency.value = freq;
    o.detune.value = detune;
    f.type = 'lowpass';
    f.frequency.setValueAtTime(cut, at);
    f.frequency.exponentialRampToValueAtTime(Math.max(80, cut * 0.35), at + length);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(level, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + length);
    o.connect(f).connect(g).connect(bus);
    if (wet) g.connect(echo);
    o.start(at);
    o.stop(at + length + 0.03);
  }
  // струна домбры: короткий импульс в петле задержки, посчитанный заранее
  const strings = new Map();
  function pluck(note, at, level) {
    const c = ctx();
    if (!strings.has(note)) {
      const rate = c.sampleRate, n = Math.round(rate / hz(note)), b = c.createBuffer(1, rate * 0.9, rate), d = b.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (i % (n >> 2) ? 0.8 : 1);
      for (let i = n; i < d.length; i++) d[i] = (d[i - n] + d[i - n + 1]) * 0.4965;
      strings.set(note, b);
    }
    const s = Object.assign(c.createBufferSource(), { buffer: strings.get(note) }), g = c.createGain();
    g.gain.value = level;
    s.connect(g).connect(bus);
    g.connect(echo);
    s.start(at);
  }
  let hiss = null;
  function drum(kind, at, level) {
    const c = ctx();
    if (kind === 'kick') {
      const o = c.createOscillator(), g = c.createGain();
      o.frequency.setValueAtTime(150, at);
      o.frequency.exponentialRampToValueAtTime(44, at + 0.11);
      g.gain.setValueAtTime(level, at);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.26);
      o.connect(g).connect(bus);
      o.start(at);
      return void o.stop(at + 0.3);
    }
    if (!hiss) {
      hiss = c.createBuffer(1, c.sampleRate, c.sampleRate);
      const d = hiss.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const s = Object.assign(c.createBufferSource(), { buffer: hiss }), f = c.createBiquadFilter(), g = c.createGain(), long = kind === 'hat' ? 0.05 : kind === 'open' ? 0.16 : 0.19;
    f.type = kind === 'snare' ? 'bandpass' : 'highpass';
    f.frequency.value = kind === 'snare' ? 1900 : 7500;
    f.Q.value = 0.6;
    g.gain.setValueAtTime(level, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + long);
    s.connect(f).connect(g).connect(bus);
    s.start(at, Math.random() * 0.7);
    s.stop(at + long + 0.02);
  }

  // мелодия на четыре такта; каждые шестнадцать тактов сочиняется новая
  function compose(id) {
    const notes = SCALE[id], out = [];
    let i = 2;
    for (let k = 0; k < 64; k++) {
      i = Math.max(0, Math.min(notes.length - 1, i + Math.round((Math.random() - 0.5) * 3.2)));
      const play = id === 'dombyra' ? k % 4 !== 3 || Math.random() < 0.4 : id === 'alatau' ? Math.random() < 0.22 : k % 2 === 0 ? Math.random() < 0.55 : Math.random() < 0.16;
      out.push(play ? notes[i] : 0);
    }
    return out;
  }

  // один шаг — шестнадцатая доля
  function step(n, at) {
    const { id, bpm } = STATIONS[station], s = 15 / bpm, k = n % 16, bar = Math.floor(n / 16), chord = PLAN[id][bar % 4], full = bar % 16 >= 4;
    if (n % 256 === 0) tune = compose(id);
    const note = tune[n % 64];
    if (id === 'night') {
      if (k % 8 === 0) drum('kick', at, 0.8);
      if (k % 8 === 4) drum('snare', at, 0.38);
      if (k % 2 === 0) drum('hat', at, 0.09);
      voice(hz(chord[0] - 12 + (k % 4 === 2 ? 12 : 0)), at, s * 1.7, 0.24, { cut: 700 });
      if (k === 0) for (const c of chord.slice(1)) for (const d of [-9, 9]) voice(hz(c), at, s * 16, 0.045, { cut: 1500, attack: 0.25, detune: d, wet: 1 });
      if (full && note) voice(hz(note), at, s * 3, 0.09, { type: 'square', cut: 2800, wet: 1 });
      else if (!full && k % 2 === 0) voice(hz(chord[1 + ((n / 2) % 3)] + 12), at, s * 2, 0.06, { cut: 2600, wet: 1 });
    } else if (id === 'dombyra') {
      // ритм скачки: раз-и-два, раз-и-два
      if (k % 4 === 0) drum('kick', at, 0.62);
      if (k % 4 === 2 || k % 4 === 3) drum('hat', at, 0.1);
      if (k === 4 || k === 12) drum('snare', at, 0.22);
      if (k % 4 !== 3) pluck(chord[0] + (k % 8 === 6 ? 5 : 0), at, 0.3);
      if (note) pluck(note, at + (k % 2 ? 0.008 : 0), full ? 0.42 : 0.26);
      if (full && k % 8 === 0) voice(hz(chord[0] - 12), at, s * 6, 0.22, { type: 'triangle', cut: 500 });
    } else if (id === 'alatau') {
      const swing = k % 2 ? s * 0.28 : 0;
      if (k === 0 || k === 7 || k === 10) drum('kick', at + swing, 0.62);
      if (k === 4 || k === 12) drum('snare', at + 0.012, 0.24);
      if (k % 2 === 0) drum('hat', at + swing, 0.05);
      if (k === 0 || k === 10) chord.slice(1).forEach((c, i) => voice(hz(c), at + i * 0.014, s * 9, 0.09, { type: 'triangle', cut: 1100, attack: 0.02, wet: 1 }));
      if (k === 0 || k === 8) voice(hz(chord[0] - 5 + (k ? 5 : 5)), at, s * 6, 0.26, { type: 'sine', cut: 400, attack: 0.02 });
      if (full && note) voice(hz(note), at + swing, s * 5, 0.07, { type: 'sine', cut: 1800, attack: 0.02, wet: 1 });
    } else {
      if (k % 4 === 0) drum('kick', at, 0.85);
      if (k % 4 === 2) drum('open', at, 0.13);
      if (k % 8 === 4) drum('snare', at, 0.32);
      if (k % 4 !== 0) voice(hz(chord[0] - 12), at, s * 1.2, 0.26, { cut: 620 });
      if (k === 3 || k === 6 || k === 11 || k === 14) for (const c of chord.slice(1)) voice(hz(c + 12), at, s * 1.6, 0.055, { cut: 3200, wet: 1 });
      if (full && note) pluck(note + 12, at, 0.24);
    }
  }

  function pump() {
    const c = ctx(), s = 15 / STATIONS[station].bpm;
    if (next < c.currentTime) next = c.currentTime + 0.05;
    while (next < c.currentTime + 0.35) {
      step(beat++, next);
      next += s;
    }
  }

  function silence() {
    clearInterval(timer);
    if (bus) {
      const old = bus;
      old.gain.setTargetAtTime(0, ctx().currentTime, 0.04);
      setTimeout(() => old.disconnect(), 400);
    }
    bus = null;
    stream?.pause();
    stream = null;
    holder.replaceChildren();
    holder.hidden = true;
  }

  function play() {
    silence();
    if (!on) return;
    if (link?.video) {
      // YouTube играет только в своём видимом окошке — так требуют его правила
      const f = Object.assign(document.createElement('iframe'), { src: embedUrl(link.video), title: 'YouTube', allow: 'autoplay; encrypted-media', referrerPolicy: 'strict-origin-when-cross-origin' });
      holder.replaceChildren(f);
      holder.hidden = false;
      return;
    }
    if (link?.url) {
      stream = Object.assign(new Audio(link.url), { volume: volume * low });
      stream.onerror = () => holder.dispatchEvent(new CustomEvent('fail'));
      return void stream.play().catch(() => holder.dispatchEvent(new CustomEvent('fail')));
    }
    if (!ctx()) return;
    const c = ctx();
    bus = c.createGain();
    bus.gain.value = volume * 0.5;
    bus.connect(sound.output);
    echo = c.createDelay(1);
    const back = c.createGain(), wet = c.createGain();
    echo.delayTime.value = 45 / STATIONS[station].bpm;
    back.gain.value = 0.34;
    wet.gain.value = 0.3;
    echo.connect(back).connect(echo);
    echo.connect(wet).connect(bus);
    beat = 0;
    next = 0;
    timer = setInterval(pump, 90);
    pump();
  }

  return {
    get on() { return on; },
    get station() { return link ? null : STATIONS[station]; },
    get link() { return link; },
    get playing() { return link ? link.id : STATIONS[station].id; },
    get title() { return link ? link.title ?? 'своя ссылка' : `${STATIONS[station].fm} ${STATIONS[station].title}`; },
    // настоящая станция: { id, title, url }
    live(st) {
      link = st;
      on = true;
      play();
    },
    toggle(v = !on) {
      on = v;
      play();
    },
    tune(id) {
      station = STATIONS.findIndex((s) => s.id === id);
      link = null;
      on = true;
      play();
    },
    next() { this.tune(STATIONS[(station + 1) % STATIONS.length].id); },
    // своя ссылка: true, если подошла
    open(text) {
      const video = parseYouTube(text);
      link = video ? { video } : /^https:\/\/\S+$/.test(text) ? { url: text } : null;
      if (!link) return false;
      on = true;
      play();
      return true;
    },
    volume(v) {
      volume = v;
      if (bus) bus.gain.setTargetAtTime(v * 0.5, ctx().currentTime, 0.05);
      if (stream) stream.volume = v * low;
    },
    // тише, пока говорит навигатор
    duck(quiet) {
      low = quiet ? 0.25 : 1;
      if (stream) stream.volume = volume * low;
    },
    stop: silence,
    resume: () => on && play(),
  };
}
