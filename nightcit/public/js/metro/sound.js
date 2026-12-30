// Звуки метро: колёса на стыках, мотор и тормоза, двери, ветер из тоннеля, гул зала и эскалатора, объявления.
// Всё, кроме голоса, считается на месте; голос — public/voice/{kk,ru}/mt-….mp3 (tools/build_voice.py).
import { master } from '../volume.js';

const JOINT = 12.5; // метров между стыками рельсов

export function createSound(muted) {
  let kit = null, rolled = 0, fast = 0, queue = [], playing = null, token = 0;
  const clips = new Map(), now = () => kit.ctx.currentTime;

  function start() {
    if (kit || muted()) return void kit?.ctx.resume?.();
    try {
      const ctx = new (window.AudioContext ?? window.webkitAudioContext)(), make = (type, more = {}, gain = 0) => {
        const node = ctx[type](), out = ctx.createGain();
        for (const [k, v] of Object.entries(more)) node[k] instanceof AudioParam ? (node[k].value = v) : (node[k] = v);
        out.gain.value = gain;
        node.connect(out);
        return { node, out, gain: out.gain };
      };
      const gate = ctx.createGain(), hall = ctx.createConvolver(), wet = ctx.createGain(), dry = ctx.createGain();
      gate.connect(master(ctx));
      dry.connect(gate);
      dry.connect(wet).connect(hall).connect(gate); // эхо большого каменного зала
      wet.gain.value = 0.5;
      const tail = ctx.createBuffer(2, ctx.sampleRate * 2, ctx.sampleRate);
      for (let c = 0; c < 2; c++) {
        const d = tail.getChannelData(c);
        for (let i = 0, soft = 0; i < d.length; i++) d[i] = (soft += ((Math.random() * 2 - 1) - soft) * 0.35) * (1 - i / d.length) ** 3.2;
      }
      hall.buffer = tail;
      const noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate), n = noise.getChannelData(0);
      for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
      const src = Object.assign(ctx.createBufferSource(), { buffer: noise, loop: true });
      const band = (type, frequency, Q = 0.7) => {
        const b = make('createBiquadFilter', { type, frequency, Q });
        src.connect(b.node);
        b.out.connect(dry);
        return b;
      };
      const tone = (type, frequency, through) => {
        const o = make('createOscillator', { type, frequency });
        o.out.connect(through ?? dry);
        o.node.start();
        return o;
      };
      const mellow = Object.assign(ctx.createBiquadFilter(), { type: 'bandpass' });
      mellow.frequency.value = 900;
      mellow.Q.value = 0.6;
      mellow.connect(dry);
      kit = {
        ctx, gate, dry, wet, noise, roll: band('lowpass', 120), hiss: band('bandpass', 1400, 0.5), wind: band('bandpass', 260, 1.6), crowd: band('bandpass', 420, 0.9), steps: band('bandpass', 760, 2.2),
        motor: tone('sawtooth', 120, mellow), whine: tone('triangle', 300, mellow), squeal: tone('sine', 2350), squeal2: tone('sine', 3120), belt: tone('sine', 98), vent: tone('sine', 62),
      };
      src.start();
    } catch {}
  }
  const to = (param, v, slow = 0.12) => param.setTargetAtTime(v, now(), slow);

  // короткий звук из шума: удар, шипение
  function puff({ freq = 1000, type = 'bandpass', q = 1, gain = 0.2, attack = 0.005, length = 0.2, at = 0 }) {
    const { ctx, noise, dry } = kit, s = Object.assign(ctx.createBufferSource(), { buffer: noise }), f = Object.assign(ctx.createBiquadFilter(), { type }), g = ctx.createGain(), t = ctx.currentTime + at;
    f.frequency.value = freq;
    f.Q.value = q;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + length);
    s.connect(f).connect(g).connect(dry);
    s.start(t, Math.random() * 2);
    s.stop(t + attack + length + 0.05);
  }
  function note(freq, at, length, gain, type = 'sine') {
    const { ctx, dry } = kit, o = Object.assign(ctx.createOscillator(), { type }), g = ctx.createGain(), t = ctx.currentTime + at;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    o.connect(g).connect(dry);
    o.start(t);
    o.stop(t + length + 0.05);
  }

  // v — скорость ближнего поезда, far — метров до него, inside — мы в вагоне, soon — через сколько секунд он придёт, stairs — далеко ли эскалатор
  function frame({ dt, v, far, inside, soon, stairs }) {
    if (!kit) return;
    to(kit.gate.gain, muted() ? 0 : 1, 0.05);
    const near = inside ? 0.85 : 1 / (1 + (far / 16) ** 1.5), push = dt > 0 ? Math.max(-3, Math.min(3, (v - fast) / dt)) : 0, k = Math.min(1, v / 16);
    fast = v;
    to(kit.wet.gain, inside ? 0.1 : 0.5, 0.3);
    to(kit.roll.node.frequency, (inside ? 70 : 110) + v * (inside ? 16 : 34));
    to(kit.roll.gain, k * 0.5 * near);
    to(kit.hiss.gain, k ** 1.6 * (inside ? 0.05 : 0.14) * near);
    // мотор поёт на разгоне, тише на торможении
    const pull = Math.min(1, Math.max(0, push) / 1.6 + Math.max(0, -push) / 4) * (v > 0.3 ? 1 : 0);
    to(kit.motor.node.frequency, 70 + v * 34);
    to(kit.whine.node.frequency, 190 + ((v * 96) % 620)); // «переключение» частоты, как у поездов с электроникой
    to(kit.motor.gain, pull * 0.05 * near);
    to(kit.whine.gain, pull * 0.05 * near);
    const bite = push < -0.6 && v > 0.4 && v < 6 ? Math.sin((Math.PI * v) / 6) : 0; // скрип перед самой остановкой
    to(kit.squeal.gain, bite * 0.018 * near, 0.08);
    to(kit.squeal2.gain, bite * 0.009 * near, 0.08);
    // стыки: каждая тележка — «ту-дум»
    rolled += v * dt;
    if (rolled > JOINT) {
      rolled %= JOINT;
      const gap = Math.min(0.24, 2.1 / Math.max(3, v));
      for (const [at, g] of [[0, 1], [gap, 0.8]]) puff({ freq: inside ? 150 : 240, type: 'lowpass', gain: 0.5 * g * near * (0.4 + 0.6 * k), length: 0.09, at }), puff({ freq: 1900, gain: 0.07 * g * near, length: 0.04, at });
    }
    // поезд ещё в тоннеле, а ветер уже идёт
    to(kit.wind.gain, inside ? 0 : soon < 9 ? ((9 - soon) / 9) ** 2 * 0.22 : 0, 0.4);
    const t = now();
    to(kit.crowd.gain, (inside ? 0.004 : 0.011) * (1 + 0.5 * Math.sin(t * 1.9) * Math.sin(t * 0.7 + 1)), 0.3);
    to(kit.vent.gain, inside ? 0.03 : 0.014, 0.4);
    const lift = inside ? 0 : Math.max(0, 1 - stairs / 18) ** 2;
    to(kit.belt.gain, lift * 0.06);
    to(kit.steps.gain, lift * (0.02 + 0.03 * Math.max(0, Math.sin(t * 12.7)) ** 4), 0.02);
  }

  // двери: сигнал, воздух, ход створок, стук
  function doors(open, far) {
    if (!kit || muted()) return;
    const g = 1 / (1 + far / 9);
    if (!open) for (const k of [0, 1, 2]) note(1320, k * 0.22, 0.14, 0.05 * g, 'square');
    const at = open ? 0 : 0.66;
    puff({ freq: 3400, type: 'highpass', gain: 0.16 * g, length: 0.34, at });
    puff({ freq: 520, q: 2.5, gain: 0.12 * g, attack: 0.1, length: 0.5, at: at + 0.12 });
    puff({ freq: 170, type: 'lowpass', gain: 0.5 * g, length: 0.12, at: at + 0.68 });
  }
  const chime = (list) => kit && !muted() && list.forEach((f, i) => (note(f, i * 0.32, 1.3, 0.09), note(f * 2.01, i * 0.32, 0.7, 0.025)));

  // ---------- объявления: сначала звонок, потом по-казахски и по-русски ----------
  const clip = (id) => {
    if (!clips.has(id)) clips.set(id, fetch(`voice/${id}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status)))).then((d) => kit.ctx.decodeAudioData(d)).catch(() => clips.delete(id) && null));
    return clips.get(id);
  };
  async function say(keys, tones = [523, 659, 784]) {
    if (!kit || muted()) return;
    hush();
    const mine = ++token;
    chime(tones);
    const list = keys.flatMap((k) => [`kk/${k}`, `ru/${k}`]), wait = new Promise((r) => setTimeout(r, tones.length * 320 + 350));
    queue = await Promise.all(list.map(clip));
    await wait;
    if (mine === token) turn(mine);
  }
  function turn(mine) {
    const buffer = queue.shift();
    if (mine !== token || !kit || (!buffer && !queue.length)) return;
    if (!buffer) return turn(mine);
    const { ctx, dry } = kit, s = Object.assign(ctx.createBufferSource(), { buffer }), low = Object.assign(ctx.createBiquadFilter(), { type: 'highpass' }), high = Object.assign(ctx.createBiquadFilter(), { type: 'lowpass' }), g = ctx.createGain();
    low.frequency.value = 280; // репродуктор
    high.frequency.value = 4600;
    g.gain.value = 0.95;
    s.connect(low).connect(high).connect(g).connect(dry);
    s.onended = () => setTimeout(() => turn(mine), 260);
    playing = s;
    s.start();
  }
  function hush() {
    token++;
    queue = [];
    try { playing?.stop(); } catch {}
    playing = null;
  }

  return { start, frame, doors, chime, say, hush, stop: () => (hush(), kit?.ctx.suspend?.()), get on() { return !!kit; } };
}
