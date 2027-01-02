// Записи реле поворотника и автомобильного гудка: считаются один раз, без файлов. Без браузера, проверяется в Node.
export const RATE = 32000;
export const PERIOD = 0.72, ON = 0.36; // 83 мигания в минуту, половину времени лампа горит

// удар: набор затухающих тонов корпуса и короткий треск контакта
function strike(out, at, volume, pitch, seed) {
  const TONES = [[1750, 0.0062, 0.5, 0.3], [2960, 0.0046, 0.46, 1.1], [4550, 0.0031, 0.34, 2.2], [6900, 0.0018, 0.2, 0.7], [235, 0.0115, 0.2, 0]];
  let r = seed, last = 0;
  for (const [late, k] of [[0, 1], [0.0027, 0.42], [0.0061, 0.16]]) { // контакт отскакивает и бьёт ещё дважды, тише
    const from = Math.round((at + late) * RATE);
    for (let i = 0; i < RATE * 0.07 && from + i < out.length; i++) {
      const t = i / RATE;
      let v = 0;
      for (const [f, fall, level, phase] of TONES) v += Math.sin(2 * Math.PI * f * pitch * t + phase) * Math.exp(-t / fall) * level;
      r = (r * 16807) % 2147483647;
      const n = r / 1073741823.5 - 1;
      v += (n - last) * 0.45 * Math.exp(-t / 0.0006);
      last = n;
      out[from + i] += v * volume * k * Math.min(1, i / 5);
    }
  }
}

// один круг реле: «тик» — лампа загорелась, «так» — погасла
export function relayLoop() {
  const dry = new Float32Array(Math.round(PERIOD * RATE)), out = new Float32Array(dry.length);
  strike(dry, 0.0005, 0.6, 1, 4711);
  strike(dry, ON, 0.46, 0.79, 1213);
  // звук отражается от пластика торпеды
  for (const [late, k] of [[0, 1], [0.0047, 0.2], [0.0091, 0.13], [0.0148, 0.08]]) for (let i = 0, d = Math.round(late * RATE); i + d < out.length; i++) out[i + d] += dry[i] * k;
  return out;
}

// гудок: мембрана бьёт по сердечнику на каждом колебании, оттого звук резкий и звонкий; у машины два таких рожка
export function hornLoop(notes) {
  const n = RATE, out = new Float32Array(n);
  notes.forEach((note, i) => {
    const f = Math.round(note), rings = [[1950 + i * 420, 0.0007, 0.46], [3080 + i * 380, 0.0006, 0.42]].map(([hz, fall, level]) => {
      const k = Math.exp(-1 / (fall * RATE));
      return { a: 2 * k * Math.cos((2 * Math.PI * hz) / RATE), b: -k * k, level, y: 0, z: 0 };
    });
    let before = 0;
    for (let q = 0; q < n * 2; q++) { // первый круг — разгон, второй сходится сам с собой
      const t = q / RATE, phase = f * t + 0.012 * Math.sin(2 * Math.PI * 5 * t) + 0.004 * Math.sin(2 * Math.PI * 11 * t);
      const a = 2 * Math.PI * phase, wave = Math.tanh(2.6 * (Math.sin(a) + 0.38 * Math.sin(2 * a + 0.7)) + 0.7);
      const hit = Math.max(0, wave - before) * 1.4;
      before = wave;
      let v = wave * 0.42;
      for (const o of rings) {
        const y = o.a * o.y + o.b * o.z + hit;
        [o.z, o.y] = [o.y, y];
        v += y * o.level * 0.5;
      }
      if (q >= n) out[q - n] += v;
    }
  });
  let mean = 0, power = 0;
  for (const v of out) mean += v / n;
  for (let i = 0; i < n; i++) power += (out[i] -= mean) ** 2 / n;
  const k = 0.25 / Math.sqrt(power);
  for (let i = 0; i < n; i++) out[i] = Math.tanh(out[i] * k * 1.3) / 1.3;
  return out;
}

// два тона на каждую машину: у внедорожника и автобуса ниже, у старого седана один рожок
export const HORNS = { medik: [330, 415], dvadtsatka: [405], sorokovka: [400, 505], korolla: [440, 550], rafik: [415, 520], kruzak: [345, 435], tulpar: [350, 440], kobalt: [435], onix: [450, 560], malibu: [400, 505], jetpis: [400, 500], sonata: [410, 515], lexa: [390, 495], bestik: [420, 530], nexia: [425], matiz: [500], akcent: [455], qulan: [405, 510], zhiga: [392, 466], semerka: [400, 500], ikspyat: [390, 490], eshka: [405, 505], tseshka: [420, 525], qaisar: [340, 430], oktasha: [415, 525], chetverka: [410, 520], altai: [350, 440], kuzet: [400, 505], kuzetk: [400, 505], bus: [294, 370] };

// салют: 0 и 1 — удар с раскатом по дворам, 2 — разрыв с треском
export function boomLoop(k, rate = 22050) {
  const n = Math.round(rate * (k === 2 ? 2.6 : 2.2)), out = new Float32Array(n);
  let seed = 77 + k * 1301, deep = 0, mid = 0, snap = 0;
  const noise = () => ((seed = (seed * 16807) % 2147483647) / 1073741823.5 - 1);
  for (let i = 0; i < n; i++) {
    const t = i / rate, w = noise();
    deep += (w - deep) * 0.018;
    mid += (w - mid) * 0.16;
    const f = 46 + 58 * Math.exp(-t / 0.045);
    let v = Math.sin(2 * Math.PI * f * t) * Math.exp(-t / 0.16) * 0.9 + mid * Math.exp(-t / 0.05) * 1.5 + deep * (Math.exp(-t / 0.55) * 3.2);
    // отражения от домов
    if (k === 2 && t > 0.35) {
      if (noise() > 0.9975) snap = 0.75 * Math.exp(-(t - 0.35) / 0.9);
      v += (w - mid) * snap;
      snap *= 0.985;
    }
    out[i] = v * Math.min(1, i / 12);
  }
  for (const [late, part] of [[0.19 + k * 0.05, 0.32], [0.43 + k * 0.07, 0.2], [0.81, 0.1]]) for (let i = n - 1, d = Math.round(late * rate); i >= d; i--) out[i] += out[i - d] * part;
  let top = 0;
  for (const v of out) top = Math.max(top, Math.abs(v));
  for (let i = 0; i < n; i++) out[i] = Math.tanh((out[i] / top) * 1.6) * Math.min(1, (n - i) / (rate * 0.2));
  return out;
}

// сирена: два протяжных завывания и частая трель, запись на 22 кГц без стыка
export function sirenLoop(rate = 22050) {
  const long = 7, n = rate * long, out = new Float32Array(n);
  const pitch = (t) => (t < 5 ? 620 + 820 * (0.5 - 0.5 * Math.cos((t / 2.5) * 2 * Math.PI)) ** 0.8 : 620 + 820 * Math.abs(Math.sin((t - 5) * Math.PI * 2)) ** 0.7);
  let turns = 0;
  for (let i = 0; i < n; i++) turns += pitch(i / rate) / rate;
  const fit = Math.round(turns) / turns; // целое число колебаний: конец сходится с началом
  let phase = 0, low = 0, base = 0;
  for (let i = 0; i < n; i++) {
    phase += (pitch(i / rate) * fit * 2 * Math.PI) / rate;
    const v = Math.tanh(2.6 * (Math.sin(phase) + 0.28 * Math.sin(phase * 2 + 0.6))); // рупор слегка хрипит
    low += (v - low) * 0.55;
    base += (low - base) * 0.09;
    out[i] = (low - base) * 0.6;
  }
  return out;
}
