// Трассы для гонок по настоящим улицам: node tools/build_races.mjs [город] → public/<город>/races.json
// Точки через 6 м: [x, z, высота]. start и finish — метры от начала линии, gates — отметки, которые надо проехать.
import { readFileSync, writeFileSync } from 'node:fs';
import { createCity } from '../public/js/drive/city.js';
import { createNav } from '../public/js/drive/nav.js';

const TOWN = process.argv[2] ?? 'almaty', root = new URL(`../public/${TOWN}/`, import.meta.url), city = createCity(JSON.parse(readFileSync(new URL('map.json', root)))), nav = createNav(city);
const STEP = 6, BEFORE = 48, AFTER = 90, N = city.names;
const on = (name, x, z) => { // середина ближайшего отрезка этой улицы
  let best = null, least = Infinity;
  for (const s of city.segments) if (N[s.name] === name && !s.road.link && s.len > 12) {
    const d = Math.hypot((s.ax + s.bx) / 2 - x, (s.az + s.bz) / 2 - z);
    if (d < least) [best, least] = [s, d];
  }
  return { x: (best.ax + best.bx) / 2, z: (best.az + best.bz) / 2, name };
};
// та же улица, но, может быть, другая сторона: берём отрезки, с которыми круг короче и без разворотов
const tight = (vias) => {
  const list = vias.map((v) => [v, ...city.segments.filter((s) => N[s.name] === v.name && !s.road.link && s.len > 12).map((s) => ({ x: (s.ax + s.bx) / 2, z: (s.az + s.bz) / 2, name: v.name })).filter((p) => Math.hypot(p.x - v.x, p.z - v.z) < 130)]);
  const long = (a, b) => nav.route(a, b)?.len ?? Infinity, n = list.length, now = [...vias], cost = (i, v) => long(now[(i + n - 1) % n], v) + long(v, now[(i + 1) % n]);
  for (let k = 0; k < 3; k++) list.forEach((some, i) => (now[i] = some.map((v) => [cost(i, v), v]).sort((a, b) => a[0] - b[0])[0][1]));
  return now;
};
const TRACKS = {
  almaty: () => [
  { id: 'mile', length: 402, via: [{ x: -138, z: 2910 }, { x: -78, z: 3520 }] },
  { id: 'ring', via: [on('Әл-Фараби даңғылы', 150, 4640), on('Розыбакиев көшесі', -100, 3300), on('Қожанов көшесі', 380, 3050)] },
  { id: 'drift', via: [on('Төле би көшесі', 4560, -1850), on('Достық даңғылы', 4800, -2050), on('Қазыбек би көшесі', 4560, -2200), on('Қонаев көшесі', 4400, -2000)] },
],
  astana: () => [
    { id: 'mile', length: 402, via: [on('Тұран даңғылы', -2050, 1500), on('Тұран даңғылы', -2050, 2400)] },
    { id: 'ring', via: tight([on('Сығанақ көшесі', -300, 750), on('Қабанбай Батыр даңғылы', -1050, 300), on('Достық көшесі', -300, 300), on('Мәңгілік Ел даңғылы', 420, 500)]) },
    { id: 'drift', via: tight([on('Ақмешіт көшесі', -200, 100), on('Қонаев көшесі', 0, -100), on('Түркістан көшесі', 100, 100), on('Достық көшесі', 0, 350)]) },
  ],
  shymkent: () => [
    { id: 'mile', length: 402, via: [on('Тәуке хан даңғылы', -700, 1400), on('Тәуке хан даңғылы', 300, 1100)] },
    { id: 'ring', via: tight([on('Тәуке хан даңғылы', 0, 1200), on('Қазыбек би көшесі', 750, 500), on('Желтоқсан көшесі', 200, 600), on('Байтұрсынұлы көшесі', -200, 700)]) },
    { id: 'drift', via: tight([on('Төреқұлов көшесі', 700, 400), on('Қазыбек би көшесі', 750, 550), on('Желтоқсан көшесі', 600, 750), on('Дулати көшесі', 500, 550)]) },
  ],
  taraz: () => [
    { id: 'mile', length: 402, via: [on('Төле би даңғылы', -1500, 0), on('Төле би даңғылы', -700, 0)] },
    { id: 'ring', via: tight([on('Төле би даңғылы', 0, 0), on('Қойгелді', 300, 100), on('Абай даңғылы', 600, 500), on('Сүлейменов көшесі', 0, -400)]) },
    { id: 'drift', via: tight([on('Қазыбек Би', 500, 300), on('Абай даңғылы', 600, 300), on('Төле би даңғылы', 500, 0), on('Қойгелді', 200, 200)]) },
  ],
  turkistan: () => [
    { id: 'mile', length: 402, via: [on('Бекзат Саттарханов даңғылы', 3000, 700), on('Бекзат Саттарханов даңғылы', 4300, 1300)] },
    { id: 'ring', via: [{ x: 536, z: -671 }, { x: 572, z: -826 }, { x: -389, z: -733 }] },
    { id: 'drift', via: [{ x: -428, z: -1122 }, { x: -552, z: -858 }, { x: 37, z: -1108 }] },
  ],
  dubai: () => [
    { id: 'mile', length: 402, via: [on('Sheikh Zayed Road', 300, -700), on('Sheikh Zayed Road', 1200, -1700)] },
    { id: 'ring', via: [{ x: 612, z: 343 }, { x: 941, z: 483 }, { x: 1875, z: -248 }] }, // бульвар вокруг Бурдж-Халифы
    { id: 'drift', via: [{ x: 1936, z: -2143 }, { x: 1840, z: -2002 }, { x: 1581, z: -1814 }] },
  ],
}[TOWN]();

function trace(via, closed) {
  const pts = [], legs = closed ? via.length : via.length - 1, streets = [];
  for (let i = 0; i < legs; i++) {
    const r = nav.route(via[i], via[(i + 1) % via.length]);
    for (let k = 0; k < r.x.length; k++) {
      const a = Math.max(0, k - 1), b = Math.min(r.x.length - 1, k + 1), dx = r.x[b] - r.x[a], dz = r.z[b] - r.z[a], len = Math.hypot(dx, dz) || 1;
      const p = [r.x[k] - (dz / len) * r.side[k], r.z[k] + (dx / len) * r.side[k]];
      if (!pts.length || Math.hypot(p[0] - pts.at(-1)[0], p[1] - pts.at(-1)[1]) > 0.5) pts.push(p);
      const name = N[r.road[k].name];
      if (name && name !== streets.at(-1)) streets.push(name);
    }
  }
  return { pts, streets };
}
function even(pts, closed) { // равные шаги
  const list = closed ? [...pts, pts[0]] : pts, out = [];
  let left = 0;
  for (let i = 1; i < list.length; i++) {
    const [ax, az] = list[i - 1], [bx, bz] = list[i], len = Math.hypot(bx - ax, bz - az);
    for (; left < len; left += STEP) out.push([ax + ((bx - ax) * left) / len, az + ((bz - az) * left) / len]);
    left -= len;
  }
  return out;
}
const soft = (pts, closed, times) => { // срезаем углы, как водитель
  for (let n = 0; n < times; n++) pts = pts.map((p, i) => {
    const a = pts[closed ? (i - 1 + pts.length) % pts.length : Math.max(0, i - 1)], b = pts[closed ? (i + 1) % pts.length : Math.min(pts.length - 1, i + 1)];
    return [(a[0] + p[0] * 2 + b[0]) / 4, (a[1] + p[1] * 2 + b[1]) / 4];
  });
  return pts;
};

const out = {};
for (const t of TRACKS) {
  const closed = !t.length, { pts: raw, streets } = trace(t.via, closed);
  let pts = even(soft(even(raw, closed), closed, 7), closed);
  if (closed) pts = [...pts.slice(-BEFORE / STEP), ...pts, ...pts.slice(0, AFTER / STEP + 1)];
  let y = 0, sum = 0;
  const at = pts.map((p, i) => (sum += i ? Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0));
  const line = pts.map(([x, z], i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    return [Math.round(x * 10) / 10, Math.round(z * 10) / 10, Math.round((y = city.decks.at(x, z, y, Math.atan2(b[0] - a[0], b[1] - a[1]))) * 100) / 100];
  });
  const start = BEFORE, finish = closed ? Math.round(sum - AFTER) : BEFORE + t.length, every = finish - start > 2500 ? 380 : 170;
  const n = Math.max(1, Math.round((finish - start) / every)), gates = Array.from({ length: n - 1 }, (_, i) => Math.round(start + ((finish - start) * (i + 1)) / n));
  const end = line.filter((_, i) => at[i] <= finish + AFTER + 6);
  out[t.id] = { start, finish, gates, line: end };
  const bad = end.filter(([x, z]) => city.blocked(x, z)).length, off = end.filter(([x, z, h]) => city.roadAt(x, z, null, h).gap > 0).length;
  console.log(t.id, finish - start, 'м, отметок', gates.length, '| в домах', bad, '| вне дороги', off, '| высота', Math.min(...end.map((p) => p[2])), Math.max(...end.map((p) => p[2])), '|', streets.join(' → '));
}
writeFileSync(new URL('races.json', root), JSON.stringify(out));
