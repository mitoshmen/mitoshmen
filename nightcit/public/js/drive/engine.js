// Звук мотора: вспышки в цилиндрах, волны в выхлопных трубах, глушитель, впуск и клапаны. Считается в числа, без звуковых файлов.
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

// Волны в трубах: хлопок из цилиндра бежит по своему отводу до «паука», дальше по трубе в глушитель, часть отражается назад.
// Поэтому у каждой машины свой голос, а не просто гудение. pull — под газом, без него мотор только прокручивается.
function pipe(length, back, front) { // труба: две волны навстречу; back и front — отражение на концах
  const n = Math.max(2, Math.round((length / 343) * RATE)), to = new Float32Array(n), from = new Float32Array(n);
  let i = 0;
  return {
    get out() { return to[i]; }, // дошло до дальнего конца
    get home() { return from[i]; }, // вернулось к началу
    push(near, far) {
      const a = to[i], b = from[i];
      to[i] = near + b * back;
      from[i] = far + a * front;
      i = i + 1 === n ? 0 : i + 1;
    },
  };
}
const TOP = 1 - Math.exp((-2 * Math.PI * 3600) / RATE), LOW = 1 - Math.exp((-2 * Math.PI * 330) / RATE);
// угол вспышек: у восьмёрки цилиндры выхлопывают вразнобой по двум трубам — отсюда бурчание
const FIRE = { 4: [0, 0.25, 0.5, 0.75], 6: [0, 1 / 6, 2 / 6, 3 / 6, 4 / 6, 5 / 6], 8: [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875] };
const BANK = { 4: [0, 0, 0, 0], 6: [0, 1, 0, 1, 0, 1], 8: [0, 1, 0, 0, 1, 0, 1, 1] }, NEAR = [1, 0.62]; // к слушателю одна труба ближе другой

// одна зацикленная запись: целое число рабочих циклов, поэтому стык не слышно
export function engineLoop(rpm, { cyl = 6, loud = 1, electric = false } = {}, seed = 7, pull = true) {
  if (electric) return whine(rpm, cyl);
  const next = random(seed + rpm + cyl * 31), k = rpm / 6400, cycle = (120 / rpm) * RATE, cycles = Math.max(8, Math.round((RATE * 1.2) / cycle)), n = Math.round(cycle * cycles), step = cycles / n;
  const warm = Math.round(cycle * 3), noise = () => next() * 2 - 1, share = FIRE[cyl];
  const own = Array.from({ length: cyl }, () => 1 + (next() - 0.5) * (cyl === 6 ? 0.3 : 0.42)); // цилиндры чуть разные
  const power = share.map(() => 1), lastAt = share.map(() => 1);
  const heads = share.map((_, i) => pipe(0.32 + 0.085 * ((i * 3) % 4) + (cyl === 8 ? 0.12 : 0), 0.62, 0));
  const side = BANK[cyl], banks = cyl === 4 ? 1 : 2, down = Array.from({ length: banks }, (_, i) => pipe(1.25 + i * 0.33 + cyl * 0.05, 0.42, 0));
  const boxes = [0.17, 0.26, 0.37, 0.52].map((l) => pipe(l, -0.35, -0.3)), tail = pipe(0.75 + (loud < 0.8 ? 0.35 : 0), 0.28, -0.62), inlet = pipe(0.42, -0.5, 0.55);
  // глушитель съедает верх: у тихих машин сильнее
  const hush = 1 - Math.exp((-2 * Math.PI * (1100 + 1900 * loud ** 2 + 2200 * k)) / RATE), open = pull ? 1 : 0.34;
  let soft = 0, softer = 0, last = 0, block = 0, slow = 0, tick = 0, rough = 0, breath = 0, hissing = 0, top1 = 0, top2 = 0, deep = 0;
  const run = (i) => {
    const x = i * step;
    let knock = 0, suck = 0;
    hissing += (noise() - hissing) * 0.22;
    const join = [0, 0];
    for (let c = 0; c < cyl; c++) {
      let p = (x + share[c]) % 1;
      if (p < 0) p += 1;
      if (p < lastAt[c]) power[c] = own[c] * (1 + noise() * (pull ? 0.05 + 0.05 * (1 - k) : 0.22)); // новый цикл — чуть другая вспышка
      lastAt[c] = p;
      let flow = 0;
      if (p >= 0.5 && p < 0.56) knock += Math.sin(((p - 0.5) / 0.06) * Math.PI) * power[c] * open;
      if (p >= 0.71) {
        const q = p - 0.71; // клапан открылся: резкий хлопок, следом поршень выталкивает остаток
        const burst = Math.min(1, q / (0.004 + 0.008 * k)) * Math.exp(-q / (0.014 + 0.03 * k));
        flow = burst * power[c] * open * 1.5 + Math.sin(Math.min(1, q / 0.29) * Math.PI) * 0.1;
        flow *= 1 + hissing * (0.16 + 0.3 * open * k); // струя шипит
      } else if (p < 0.26) suck += Math.sin((p / 0.26) * Math.PI) * (pull ? 1 : 0.25);
      const b = side[c], head = heads[c];
      join[b] += head.out;
      head.push(flow, 0);
    }
    let into = 0;
    for (let b = 0; b < banks; b++) {
      const mean = (2 * (join[b] + down[b].home)) / (cyl / banks + 1.6);
      into += down[b].out * NEAR[b];
      down[b].push(mean - down[b].home * 0.4, -0.38 * down[b].out);
    }
    // глушитель: четыре камеры разной длины, волны в них гасят друг друга
    let mid = into * (0.2 + 0.4 * loud);
    for (const box of boxes) {
      mid += box.out * 0.24;
      box.push(into * 0.5, 0);
    }
    soft += (mid - soft) * hush;
    softer += (soft - softer) * Math.min(1, hush * 1.9);
    const out = tail.out;
    tail.push(softer, 0);
    const jet = out - last * 0.93; // наружу выходят в основном перепады давления
    last = out;
    // впуск: мотор дышит под газом
    rough += (noise() - rough) * 0.35;
    const air = suck * (0.8 + 0.5 * rough) * (0.35 + k);
    const gulp = inlet.out;
    inlet.push(air, 0);
    breath += (gulp - breath) * 0.3;
    // блок и клапаны
    block += (knock - block) * 0.05;
    tick = tick * 0.6 + (((x * cyl * 2) % 1) < step * cyl * 2 ? noise() : 0);
    const v = jet * 3 + out * 0.16 + breath * (pull ? 0.2 : 0.05) * (0.6 + 0.5 * loud) + block * 0.4 + tick * 0.012;
    slow += (v - slow) * 0.006; // постоянную составляющую убираем
    // низ слышно только в хороших колонках, поэтому середину поднимаем, а шипение сверху убираем
    top1 += (v - slow - top1) * TOP;
    top2 += (top1 - top2) * TOP;
    deep += (top2 - deep) * LOW;
    return top2 * 0.5 + (top2 - deep) * (1.9 - 0.7 * k);
  };
  const before = new Float32Array(warm), out = new Float32Array(n);
  for (let i = 0; i < warm; i++) before[i] = run(i - warm + n);
  for (let i = 0; i < n; i++) out[i] = run(i);
  // последний цикл плавно переходит в тот, что был перед началом: дальше снова идёт начало записи
  const blend = Math.round(cycle);
  for (let j = 0; j < blend; j++) {
    const t = (j + 1) / blend;
    out[n - blend + j] = out[n - blend + j] * (1 - t) + before[warm - blend + j] * t;
  }
  let sum = 0, peak = 0;
  for (const v of out) sum += v * v;
  const gain = 0.24 / Math.sqrt(sum / n);
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs((out[i] = Math.tanh(out[i] * gain * 1.1))));
  for (let i = 0; i < n; i++) out[i] *= Math.min(1.25, 0.95 / peak);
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
