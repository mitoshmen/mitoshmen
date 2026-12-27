// ЛРТ по Толе би: путь посередине улицы, остановки, расписание. Без графики. Место трамвая считается из общего времени сервера,
// поэтому все игроки видят одни и те же трамваи. s — метры вдоль линии с запада на восток, side — вправо от оси.
export const TRACK = 1.9, HALF = 3.5; // от оси до середины пути; половина полотна
export const PLATFORM = { inner: 3.36, width: 2.2, half: 17, high: 0.28 }; // перроны по краям
export const BODY = 10.6, FLOOR = 0.35; // шаг секций; пол трамвая над землёй
export const DOORS = [[-1, 1.6], [0, -2.5], [0, 2.5], [1, -1.6]]; // [секция, где дверь вдоль неё]
const CRUISE = 14, SLOW = 6, PUSH = 1.05, DWELL = 16, REST = 8, TAIL = 66, EVERY = 115;
const mod = (a, n) => ((a % n) + n) % n;

// сколько ехать len метров с разгоном и торможением; где окажемся через t секунд
export const rideTime = (len, v, a) => (len < (v * v) / a ? 2 * Math.sqrt(len / a) : len / v + v / a);
export function rideAt(t, len, v, a) {
  const all = rideTime(len, v, a), top = Math.min(v, Math.sqrt(len * a)), up = top / a;
  if (t <= 0) return [0, 0];
  if (t >= all) return [len, 0];
  if (t < up) return [(a * t * t) / 2, a * t];
  if (t > all - up) return [len - (a * (all - t) ** 2) / 2, a * (all - t)];
  return [(top * up) / 2 + top * (t - up), top];
}
// и наоборот: через сколько секунд проедем d метров
const timeOf = (d, len, v, a) => {
  const all = rideTime(len, v, a), top = Math.min(v, Math.sqrt(len * a)), edge = (top * top) / (2 * a);
  if (d < edge) return Math.sqrt((2 * d) / a);
  if (d > len - edge) return all - Math.sqrt((2 * (len - d)) / a);
  return top / a + (d - edge) / top;
};

export function createTransit({ pts, stops }) {
  const at = [0], n = pts.length / 2;
  for (let i = 1; i < n; i++) at.push(at[i - 1] + Math.hypot(pts[i * 2] - pts[i * 2 - 2], pts[i * 2 + 1] - pts[i * 2 - 1]));
  const len = at[n - 1], list = stops.map(([s, name], i) => ({ i, s, name }));
  // точка линии: side — вправо от направления на восток
  function on(s, side = 0, out = {}) {
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (at[m] <= s) lo = m;
      else hi = m;
    }
    const ax = pts[lo * 2], az = pts[lo * 2 + 1], dx = pts[hi * 2] - ax, dz = pts[hi * 2 + 1] - az, long = at[hi] - at[lo], k = (s - at[lo]) / long;
    out.x = ax + dx * k - (dz / long) * side;
    out.z = az + dz * k + (dx / long) * side;
    out.h = Math.atan2(dx, dz);
    return out;
  }
  // где мы относительно линии: { s, side }, далеко — null. Линия идёт на восток, поэтому кусок ищется по x
  function off(x, z, reach = 60) {
    if (x < pts[0] - reach || x > pts[n * 2 - 2] + reach) return null;
    const step = (pts[n * 2 - 2] - pts[0]) / (n - 1), guess = Math.round((x - pts[0]) / step);
    let best = null;
    for (let i = Math.max(0, guess - 9); i < Math.min(n - 1, guess + 9); i++) {
      const ax = pts[i * 2], az = pts[i * 2 + 1], dx = pts[i * 2 + 2] - ax, dz = pts[i * 2 + 3] - az, d2 = dx * dx + dz * dz, k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / d2));
      const ex = x - ax - dx * k, ez = z - az - dz * k, far = Math.hypot(ex, ez);
      if (!best || far < best.far) best = { far, s: at[i] + (at[i + 1] - at[i]) * k, side: Math.sign(dx * ez - dz * ex) * far };
    }
    return best && best.far < reach ? best : null;
  }
  const stopNear = (s, more = 0) => list.find((p) => Math.abs(p.s - s) < PLATFORM.half + more) ?? null;
  // полотно и перроны: сюда не ставят деревья, столбы и сугробы
  function claimed(x, z, more = 0) {
    const p = off(x, z, 12 + more);
    if (!p || p.far > PLATFORM.inner + PLATFORM.width + 0.5 + more) return false;
    return p.far < HALF + more || !!stopNear(p.s, 1 + more);
  }
  // на перроне: { stop, dir } — dir 0 поезда на восток (перрон справа), 1 на запад
  function platformAt(x, z, more = 0) {
    const p = off(x, z, 14);
    if (!p || p.far < PLATFORM.inner - 0.1 - more || p.far > PLATFORM.inner + PLATFORM.width + 0.1 + more) return null;
    const stop = stopNear(p.s, more);
    return stop && { stop, dir: p.side > 0 ? 0 : 1, s: p.s, side: p.side };
  }

  // ---------- круг: на восток, разворот в тупике, на запад, разворот ----------
  const plan = [];
  let clock = 0;
  const add = (item, long) => {
    plan.push({ ...item, t0: clock, t1: clock + long });
    clock += long;
  };
  const go = (dir, a, b, v, flip = false) => add({ kind: 'go', dir, a, b, v, flip }, rideTime(Math.abs(b - a), v, PUSH));
  const last = list.length - 1;
  for (const dir of [0, 1]) {
    const order = dir ? [...list].reverse() : list, sign = dir ? -1 : 1;
    order.forEach((p, i) => {
      add({ kind: 'stop', dir, stop: p.i, a: p.s, b: p.s }, DWELL);
      if (i < last) go(dir, p.s, order[i + 1].s, CRUISE);
    });
    const end = order[last].s, tail = Math.max(17, Math.min(len - 17, end + sign * TAIL));
    go(dir, end, tail, SLOW);
    add({ kind: 'rest', dir, a: tail, b: tail }, REST);
    go(1 - dir, tail, end, SLOW, true); // назад через стрелку на соседний путь
  }
  const count = Math.round(clock / EVERY), cycle = clock, gap = cycle / count;
  // трамвай n в момент time: { s, side, dir, v, stop, open, next, left }
  function tram(k, time) {
    const t = mod(time + k * gap, cycle);
    let lo = 0, hi = plan.length - 1;
    while (lo < hi) {
      const m = (lo + hi + 1) >> 1;
      if (plan[m].t0 <= t) lo = m;
      else hi = m - 1;
    }
    const p = plan[lo], into = t - p.t0, sign = Math.sign(p.b - p.a), own = p.dir ? -TRACK : TRACK;
    const [d, v] = p.kind === 'go' ? rideAt(into, Math.abs(p.b - p.a), p.v, PUSH) : [0, 0];
    const turn = p.flip ? Math.min(1, d / 32) : 1, smooth = turn * turn * (3 - 2 * turn);
    const halt = p.kind === 'stop', gate = halt ? Math.max(0, Math.min(1, (into - 0.5) / 0.9, (DWELL - 1.4 - into) / 0.9)) : 0, coming = plan[(lo + 1) % plan.length], next = halt ? coming : p;
    return {
      n: k, s: p.a + d * sign, side: own * (2 * smooth - 1), dir: p.dir, v: v * sign, stop: halt ? p.stop : -1, gate, open: gate > 0.9,
      left: p.t1 - t, // до отправления или прибытия
      next: next.kind === 'go' && !next.flip && plan[(plan.indexOf(next) + 1) % plan.length].kind === 'stop' ? plan[(plan.indexOf(next) + 1) % plan.length].stop : -1, // −1 — конечная
    };
  }
  const trams = (time) => Array.from({ length: count }, (_, k) => tram(k, time));
  // секции трамвая: где середина каждой и куда смотрит
  const bodies = (t) => [-1, 0, 1].map((k) => {
    const s = Math.max(0.1, Math.min(len - 0.1, t.s + k * BODY)), a = on(Math.max(0, s - 4), t.side), b = on(Math.min(len, s + 4), t.side), p = on(s, t.side);
    return { ...p, h: Math.atan2(b.x - a.x, b.z - a.z) };
  });
  // через сколько секунд трамвай придёт на остановку
  const arrivals = plan.filter((p) => p.kind === 'stop');
  const due = (stop, dir, time) => mod(arrivals.find((p) => p.stop === stop && p.dir === dir).t0 - time, gap);

  // где рельсы вровень с асфальтом: поперечные улицы, съезды и переходы. Список [от, до] по возрастанию
  function crossings(segments, zebras) {
    const cuts = [];
    for (const g of segments) {
      if ((g.h0 ?? 0) + (g.h1 ?? 0) > 6) continue; // мост над рельсами
      const far = off((g.ax + g.bx) / 2, (g.az + g.bz) / 2, 60);
      if (!far) continue;
      for (let d = 0; d <= g.len; d += 1.5) {
        const p = off(g.ax + g.ux * d, g.az + g.uz * d, 6);
        if (!p || p.far > HALF) continue;
        const { h } = on(p.s), sin = Math.abs(g.ux * Math.cos(h) - g.uz * Math.sin(h));
        if (sin > 0.3) cuts.push([p.s - g.width / 2 / sin - 1.5, p.s + g.width / 2 / sin + 1.5]);
      }
    }
    for (const z of zebras) {
      const p = off(z.x, z.z, 12);
      if (p && Math.abs(z.ux * Math.sin(on(p.s).h) + z.uz * Math.cos(on(p.s).h)) > 0.8) cuts.push([p.s - 2.6, p.s + 2.6]);
    }
    const out = [];
    for (const [a, b] of cuts.sort((p, q) => p[0] - q[0])) {
      if (out.length && a < out.at(-1)[1] + 5) out.at(-1)[1] = Math.max(out.at(-1)[1], b);
      else out.push([Math.max(0, a), Math.min(len, b)]);
    }
    return out;
  }

  // ---------- перекрёстки: трамваю зелёный ----------
  // моменты, когда середина трамвая проходит точку s
  const passes = (s) => plan.filter((p) => p.kind === 'go' && s > Math.min(p.a, p.b) && s < Math.max(p.a, p.b)).map((p) => mod(p.t0 + timeOf(Math.abs(s - p.a), Math.abs(p.b - p.a), p.v, PUSH), gap));
  // 'red' — поперечным стоять, 'yellow' — скоро трамвай, null — свободно
  function held(times, time) {
    let out = null;
    for (const p of times) {
      const wait = mod(p - time, gap);
      if (wait < 7 || wait > gap - 3.5) return 'red';
      if (wait < 10) out = 'yellow';
    }
    return out;
  }

  // ---------- полосы: машины вдоль линии держатся правее рельсов и перрона ----------
  // точка дороги x, z, едем по (ux, uz), половина ширины half: от чего до чего вправо от оси дороги можно ехать
  function lane(x, z, ux, uz, half) {
    const p = off(x, z, 24);
    if (!p) return null;
    const q = on(p.s), sin = Math.sin(q.h), cos = Math.cos(q.h), along = ux * sin + uz * cos;
    if (Math.abs(along) < 0.8 || p.far > half + 12) return null;
    // где ось линии относительно нас: минус — слева. Движение правостороннее: рельсы у нас слева, если только вся дорога не лежит по ту сторону
    const axis = (q.x - x) * -uz + (q.z - z) * ux, stop = stopNear(p.s, 9), need = (stop ? PLATFORM.inner + PLATFORM.width : HALF - 0.1) + 1.2;
    return axis > half * 0.6 ? [-half + 1.1, Math.max(-half + 1.1, axis - need)] : [Math.min(half + 3, axis + need), Math.max(half - 1.1, Math.min(half + 3, axis + need))]; // где линия уходит от середины, едут по уширению
  }
  return { crossings, on, off, len, stops: list, claimed, platformAt, stopNear, tram, trams, bodies, due, passes, held, lane, count, gap, cycle, plan };
}
