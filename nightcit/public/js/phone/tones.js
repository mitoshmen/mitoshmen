// Звуки банка: печать карты, пик терминала, деньги пришли. Всё считается на месте, файлов нет.
let ctx = null, last = 0;
export function createTones(muted) {
  function ready() {
    if (muted()) return null;
    try {
      ctx ??= new (globalThis.AudioContext ?? globalThis.webkitAudioContext)();
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return ctx;
    } catch { return null; }
  }
  // одна нота: частота, начало, длина, громкость, куда скользит
  function beep(f, at, long, loud = 0.16, to = f, type = 'sine') {
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at;
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(to, t + long);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(loud, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + long);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + long + 0.02);
  }
  function hiss(at, long, loud, f, beat = 0) { // шум мотора: beat — сколько раз в секунду дрожит
    const n = Math.floor(ctx.sampleRate * long), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (beat ? 0.35 + 0.65 * (Math.sin((i / ctx.sampleRate) * beat * 6.283) > 0) : 1) * Math.min(1, i / 400, (n - i) / 900);
    const s = ctx.createBufferSource(), q = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = b;
    Object.assign(q, { type: 'bandpass' }).frequency.value = f;
    g.gain.value = loud;
    s.connect(q).connect(g).connect(ctx.destination);
    s.start(ctx.currentTime + at);
  }
  const say = (fn) => () => {
    if (!ready() || performance.now() - last < 60) return;
    last = performance.now();
    fn();
  };
  return {
    tap: say(() => beep(1900, 0, 0.07, 0.1)),
    sent: say(() => { beep(760, 0, 0.12); beep(1140, 0.1, 0.22); }),
    came: say(() => { [1046, 1318, 1568, 2093].forEach((f, i) => beep(f, i * 0.075, 0.34, 0.12)); hiss(0.02, 0.09, 0.12, 5200); }),
    bad: say(() => { beep(330, 0, 0.16, 0.14, 300, 'triangle'); beep(230, 0.17, 0.26, 0.14, 200, 'triangle'); }),
    // станок: разгон, печать полосами, тиснение номера, карта выезжает
    print: say(() => {
      beep(90, 0, 0.7, 0.1, 210, 'sawtooth');
      for (let i = 0; i < 4; i++) { hiss(0.6 + i * 0.36, 0.28, 0.16, 900 + i * 140, 26); beep(240 + i * 30, 0.6 + i * 0.36, 0.26, 0.035, 330 + i * 30, 'square'); }
      for (let i = 0; i < 4; i++) { hiss(2.15 + i * 0.13, 0.05, 0.5, 420); beep(120, 2.15 + i * 0.13, 0.06, 0.24, 60); }
      hiss(2.85, 0.75, 0.13, 1500, 48);
      beep(1568, 3.65, 0.16, 0.13);
      beep(2093, 3.78, 0.36, 0.13);
    }),
  };
}
