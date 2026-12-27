// Звук мотора: вспышки в цилиндрах, выхлопная труба и шум впуска. Считается в числа, без звуковых файлов.
export const RATE = 22050;
export const BANDS = [750, 1500, 2600, 4200, 6400]; // обороты, для которых готовится своя запись

function random(seed) {
  let n = seed;
  return () => ((n = (n * 48271) % 2147483647) / 2147483647);
}

// электромотор: ровный поющий тон обмоток с тонкими верхами, без вспышек и трубы
function whine(rpm, cyl) {
  const turn = (60 / rpm) * RATE, turns = Math.round((RATE * 1.1) / turn), n = Math.round(turn * turns), out = new Float32Array(n);
  for (const [order, level] of [[cyl / 2, 0.5], [cyl, 0.16], [cyl * 1.5, 0.2], [cyl * 3, 0.09], [1, 0.05]]) {
    const w = (2 * Math.PI * order * turns) / n;
    for (let i = 0; i < n; i++) out[i] += Math.sin(i * w + order) * level * (1 + 0.12 * Math.sin((2 * Math.PI * turns * i) / n));
  }
  return out;
}

// одна зацикленная запись: целое число рабочих циклов, поэтому стык не слышно
export function engineLoop(rpm, { cyl = 6, loud = 1, electric = false } = {}, seed = 7) {
  if (electric) return whine(rpm, cyl);
  const next = random(seed + rpm), cycle = (120 / rpm) * RATE, cycles = Math.max(6, Math.round((RATE * 1.1) / cycle)), n = Math.round(cycle * cycles);
  const push = new Float32Array(n), k = rpm / 6400;
  // цилиндры чуть разные: от этого мотор живой, а восьмёрка бурчит
  const own = Array.from({ length: cyl }, (_, i) => 1 + (cyl === 8 ? [0.28, -0.2, 0.12, -0.25, 0.22, -0.1, 0.05, -0.24][i] : (next() - 0.5) * 0.24));
  const width = Math.max(14, (cycle / cyl) * 0.34), tail = width * 2.6;
  for (let c = 0; c < cycles; c++) for (let i = 0; i < cyl; i++) {
    const uneven = cyl === 8 ? (i % 2 ? 0.05 : -0.05) : 0;
    const at = (c + (i + uneven) / cyl) * cycle + (next() - 0.5) * cycle * 0.004, power = own[i] * (1 + (next() - 0.5) * (0.22 - k * 0.12));
    for (let j = 0; j < width + tail; j++) {
      const v = j < width ? Math.sin((j / width) * Math.PI) ** 1.5 : -0.42 * Math.sin(((j - width) / tail) * Math.PI) * Math.exp((-(j - width) / tail) * 2);
      push[(Math.floor(at) + j + n) % n] += power * (v + (next() - 0.5) * 0.3 * Math.abs(v));
    }
  }
  // труба и глушитель: несколько резонансов
  const pipes = [[72, 0.9, 1.1], [138, 0.82, 0.9], [265, 0.7, 0.62], [540, 0.55, 0.34 + 0.2 * loud], [1150, 0.4, 0.12 + 0.24 * loud * k], [2300, 0.3, 0.05 + 0.16 * loud * k]].map(([f, q, level]) => {
    const w = (2 * Math.PI * f) / RATE, r = 1 - w * (1 - q) * 0.9 - 0.004;
    return { a: 2 * r * Math.cos(w), b: -r * r, level: level * (1 - r) * 2.4, x: 0, y: 0 };
  });
  const out = new Float32Array(n), hiss = Float32Array.from({ length: n }, () => next() - 0.5);
  let peak = 0, slow = 0;
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < n; i++) { // первый круг — разгон фильтров
    const input = push[i] + hiss[i] * (0.05 + k * 0.1);
    let v = push[i] * 0.16;
    for (const p of pipes) {
      const y = input + p.a * p.x + p.b * p.y;
      p.y = p.x;
      p.x = y;
      v += y * p.level;
    }
    slow += (v - slow) * 0.004; // постоянную составляющую убираем
    out[i] = Math.tanh((v - slow) * (0.9 + loud * 0.5));
    if (pass) peak = Math.max(peak, Math.abs(out[i]));
  }
  for (let i = 0; i < n; i++) out[i] *= 0.9 / peak;
  return out;
}

// какие записи сейчас слышно: две соседние, громкость в сумме одна и та же
export function mix(rpm) {
  const v = Math.max(BANDS[0], Math.min(BANDS.at(-1), rpm));
  let i = 0;
  while (i < BANDS.length - 2 && v > BANDS[i + 1]) i++;
  const t = Math.log(v / BANDS[i]) / Math.log(BANDS[i + 1] / BANDS[i]);
  return BANDS.map((_, n) => (n === i ? Math.cos((t * Math.PI) / 2) : n === i + 1 ? Math.sin((t * Math.PI) / 2) : 0));
}
