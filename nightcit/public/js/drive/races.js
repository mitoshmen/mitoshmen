// Гонки: правила, одни и те же у игрока (показывает) и на сервере (судит и платит)
export const SEATS = 4; // на старте
export const RACES = {
  mile: { title: 'Четверть мили', text: '402 метра по Розыбакиева от светофора', prize: 1_500, limit: 60 },
  ring: { title: 'Круг по Аль-Фараби', text: '4,4 км: Аль-Фараби, Розыбакиева, Ходжанова, Жарокова', prize: 6_000, limit: 420 },
  drift: { title: 'Дрифт вокруг квартала', text: 'Кто наберёт больше очков за круг по центру', prize: 3_500, limit: 150, points: true },
};
export const RIVALS = [ // боты на свободные места: от спокойного до быстрого; power и top — как у настоящей машины (physics.js)
  { name: 'Бот Серік', kind: 'nexia', color: 0x8c1020, power: 2.4, top: 47, grip: 3.6, points: [500, 1100] },
  { name: 'Бот Әлия', kind: 'tseshka', color: 0xe9ecf2, power: 3.2, top: 62, grip: 4.4, points: [1000, 2000] },
  { name: 'Бот Тимур', kind: 'semerka', color: 0x1d4fa8, power: 5.4, top: 69, grip: 5.4, points: [1800, 3200] },
];
// под каким именем рекорд лежит в кошельке: трассы в городах разные
export const bestKey = (id, town = 'almaty') => (town === 'almaty' ? id : `${id}-${town}`);
export const better = (id, a, b) => (RACES[id].points ? a > b : a < b);
export const showScore = (id, v) => (RACES[id].points ? `${v} очков` : `${Math.floor(v / 60000) ? `${Math.floor(v / 60000)}:` : ''}${((v % 60000) / 1000).toFixed(2).padStart(v >= 60000 ? 5 : 1, '0').replace('.', ',')}`);
// первое место — весь приз, дальше меньше; за дрифт платят ещё и по очкам
export function prize(id, place, score) {
  const full = RACES[id].prize, part = [1, 0.6, 0.4, 0.25][place - 1] ?? 0.25;
  return Math.round((full * part * (RACES[id].points ? Math.min(1, score / 1500) : 1)) / 50) * 50;
}

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// трасса из races.json: место на любом метре и поиск ближайшего метра
export function createTrack({ start, finish, gates, line }) {
  const at = [0];
  for (let i = 1; i < line.length; i++) at.push(at[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  const find = (s) => {
    let a = 0, b = line.length - 1;
    while (b - a > 1) {
      const m = (a + b) >> 1;
      if (at[m] <= s) a = m;
      else b = m;
    }
    return a;
  };
  // side — вправо от середины полосы
  function spot(s, side = 0) {
    s = clamp(s, 0, at.at(-1) - 0.01);
    const i = find(s), k = (s - at[i]) / (at[i + 1] - at[i]), [ax, az, ay] = line[i], [bx, bz, by] = line[i + 1];
    const course = (n) => Math.atan2(line[Math.min(line.length - 1, n + 1)][0] - line[Math.max(0, n - 1)][0], line[Math.min(line.length - 1, n + 1)][1] - line[Math.max(0, n - 1)][1]);
    const h0 = course(i), h = h0 + wrap(course(i + 1) - h0) * k;
    return { x: ax + (bx - ax) * k - Math.cos(h) * side, z: az + (bz - az) * k + Math.sin(h) * side, y: ay + (by - ay) * k, h };
  }
  const slot = (i) => spot(start - 5 - Math.floor(i / 2) * 7.5, i % 2 ? 1.55 : -1.55);
  // где машина на трассе: ищем рядом с прошлым местом
  function along(x, z, was = start, reach = 70) {
    let best = was, least = Infinity;
    for (let i = find(Math.max(0, was - 30)); i < line.length - 1 && at[i] < was + reach; i++) {
      const [ax, az] = line[i], [bx, bz] = line[i + 1], len = at[i + 1] - at[i] || 1, k = clamp(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / (len * len), 0, 1), d = Math.hypot(ax + (bx - ax) * k - x, az + (bz - az) * k - z);
      if (d < least) [best, least] = [at[i] + len * k, d];
    }
    return { s: best, off: least };
  }
  return { start, finish, gates, line, at, total: at.at(-1), length: finish - start, spot, slot, along };
}

// заезд одного гонщика: отметки по порядку, потом финиш
const WIDE = 24;
export function createRun(track) {
  let next = 0;
  const marks = track.gates.map((s) => track.spot(s)), end = track.spot(track.finish);
  return {
    get next() { return next; },
    // проехал из a в b. Возвращает { gate } или { finish: доля шага } или null
    move(a, b) {
      if (next < marks.length) {
        const m = marks[next], dx = b.x - a.x, dz = b.z - a.z, k = clamp(((m.x - a.x) * dx + (m.z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1);
        return Math.hypot(a.x + dx * k - m.x, a.z + dz * k - m.z) < WIDE ? { gate: next++ } : null;
      }
      const sin = Math.sin(end.h), cos = Math.cos(end.h), d = (p) => (p.x - end.x) * sin + (p.z - end.z) * cos, from = d(a), to = d(b);
      if (from >= 0 || to < 0) return null;
      const k = from / (from - to);
      return Math.abs((a.x + (b.x - a.x) * k - end.x) * cos - (a.z + (b.z - a.z) * k - end.z) * sin) < WIDE ? { finish: k } : null;
    },
  };
}

// бот едет по линии: тормозит перед поворотом, разгоняется после. Место зависит только от времени — у всех игроков одинаково.
export function createPace(track, { power, top, grip }, slot = 0) {
  const { line, at } = track, n = line.length, v = new Float64Array(n), time = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 3), b = Math.min(n - 1, i + 3), turn = Math.abs(wrap(Math.atan2(line[b][0] - line[i][0], line[b][1] - line[i][1]) - Math.atan2(line[i][0] - line[a][0], line[i][1] - line[a][1])));
    v[i] = a === i || b === i ? top : Math.min(top, Math.sqrt((grip * (at[b] - at[a])) / 2 / Math.max(turn, 1e-3)));
  }
  for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * 6.5 * (at[i + 1] - at[i])));
  const from = track.start - 5 - Math.floor(slot / 2) * 7.5, side = slot % 2 ? 1.55 : -1.55, wait = 0.35;
  // со старта — с нуля, шагами по 0.1 с
  const steps = [[0, from, 0]];
  for (let s = from, now = 0, speed = 0, i = 0; s < track.total - 1 && now < 900;) {
    while (i < n - 2 && at[i + 1] <= s) i++;
    const most = v[i] + ((v[i + 1] - v[i]) * (s - at[i])) / (at[i + 1] - at[i]);
    speed = Math.min(most, speed + power * (1 - (speed / top) ** 2) * 0.1 + 0.02);
    if (s > track.finish) speed = Math.max(4, Math.min(speed, Math.sqrt(2 * 5 * Math.max(0, track.total - 8 - s)))); // за финишем тормозит
    s += speed * 0.1;
    now += 0.1;
    steps.push([now, s, speed]);
  }
  const hit = steps.findIndex((p) => p[1] >= track.finish), [t0, s0] = steps[hit - 1], [t1, s1] = steps[hit];
  return {
    limits: v,
    finish: Math.round((wait + t0 + ((t1 - t0) * (track.finish - s0)) / (s1 - s0)) * 1000),
    at(seconds) {
      const k = clamp((seconds - wait) * 10, 0, steps.length - 1.001), i = Math.floor(k), a = steps[i], b = steps[i + 1], s = a[1] + (b[1] - a[1]) * (k - i), parked = i >= steps.length - 2;
      return { ...track.spot(s, side), s, v: parked ? 0 : a[2] + (b[2] - a[2]) * (k - i), brake: parked || b[2] < a[2] - 0.05 };
    },
  };
}
