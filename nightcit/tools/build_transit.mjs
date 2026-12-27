// Трасса ЛРТ по Толе би и станции метро: node tools/build_transit.mjs → public/almaty/transit.json
// ЛРТ идёт посередине улицы от Момышулы до Абылай хана, как в проекте города; остановки — у больших перекрёстков.
import { readFileSync, writeFileSync } from 'node:fs';
import { createCity } from '../public/js/drive/city.js';

const root = new URL('../public/almaty/', import.meta.url), city = createCity(JSON.parse(readFileSync(new URL('map.json', root))));
const STREET = /Төле би/, WEST = -5880, EAST = 3700, STEP = 10, r1 = (v) => Math.round(v * 10) / 10;
const own = city.segments.filter((s) => STREET.test(String(city.names[s.name])) && s.level === 1);

// середина между двумя проезжими частями
const mid = [];
for (let x = WEST; x <= EAST; x += STEP) {
  let north = null, south = null;
  for (const s of own) {
    const lo = Math.min(s.ax, s.bx), hi = Math.max(s.ax, s.bx);
    if (x < lo || x > hi || hi - lo < 0.5) continue;
    const z = s.az + ((x - s.ax) / (s.bx - s.ax)) * (s.bz - s.az), slope = (s.bz - s.az) / (s.bx - s.ax), half = s.width / 2 * Math.hypot(1, slope);
    const item = { z, half };
    if (s.road.one && s.ux < 0) north = item;
    else south = item;
  }
  if (north && south) mid.push([x, (north.z + north.half + south.z - south.half) / 2, south.z - south.half - north.z - north.half]);
}
// сгладить: у трамвая нет резких поворотов
const soft = mid.map(([x], i) => {
  let sum = 0, all = 0;
  for (let k = -9; k <= 9; k++) if (mid[i + k]) [sum, all] = [sum + mid[i + k][1] * (10 - Math.abs(k)), all + 10 - Math.abs(k)];
  return [x, sum / all];
});
const at = [0];
for (let i = 1; i < soft.length; i++) at.push(at[i - 1] + Math.hypot(soft[i][0] - soft[i - 1][0], soft[i][1] - soft[i - 1][1]));
const total = at.at(-1), pointAt = (s) => {
  let i = at.findIndex((v) => v >= s);
  i = Math.max(1, i < 0 ? at.length - 1 : i);
  const k = (s - at[i - 1]) / (at[i] - at[i - 1]);
  return { x: soft[i - 1][0] + (soft[i][0] - soft[i - 1][0]) * k, z: soft[i - 1][1] + (soft[i][1] - soft[i - 1][1]) * k, gap: mid[i][2] };
};

// перекрёстки: где большие улицы пересекают трассу
const crossings = [];
for (const s of city.segments) {
  if (s.level > 2 || s.road.link || STREET.test(String(city.names[s.name]))) continue;
  for (let i = 1; i < soft.length; i++) {
    const [ax, az] = soft[i - 1], [bx, bz] = soft[i], dx = bx - ax, dz = bz - az, d = dx * (s.bz - s.az) - dz * (s.bx - s.ax);
    if (Math.abs(d) < 1e-6) continue;
    const t = ((s.ax - ax) * (s.bz - s.az) - (s.az - az) * (s.bx - s.ax)) / d, u = ((s.ax - ax) * dz - (s.az - az) * dx) / d;
    if (t < 0 || t > 1 || u < 0 || u > 1) continue;
    crossings.push({ s: at[i - 1] + (at[i] - at[i - 1]) * t, name: city.names[s.name], level: s.level, half: s.width / 2, deck: s.h0 + s.h1 });
  }
}
crossings.sort((a, b) => a.s - b.s);
if (process.argv.includes('--show')) for (const c of crossings) console.error(c.s.toFixed(0), Array.isArray(c.name) ? c.name.join('|') : c.name, c.level, c.deck.toFixed(1), pointAt(c.s).gap.toFixed(1));
let low = 0;
for (let s = 0; s < total; s += 5) { const p = pointAt(s), y = city.decks.at(p.x, p.z, 0, 0); if (Math.abs(y) > 0.05 || city.blocked(p.x, p.z) || city.decks.pit(p.x, p.z)) { low++; console.error('не ровно', s.toFixed(0), p.x.toFixed(0), y.toFixed(2), city.blocked(p.x, p.z), !!city.decks.pit(p.x, p.z)); } }
console.error('длина', total.toFixed(0), 'перекрёстков', crossings.length, 'помех', low);

// остановки: сразу за перекрёстком; между далёкими перекрёстками — у ближайшей поперечной улицы
const label = (name) => {
  const n = Array.isArray(name) ? name[0] : String(name);
  return n.replace(/^улица\s+/, '').replace(/\s+переулок$/, '').replace(/\s+(көшесі|даңғылы|улица|проспект)$/, '');
};
const small = city.segments.filter((s) => s.level === 3 && s.name && !s.road.link && s.name !== undefined && city.names[s.name] && !STREET.test(String(city.names[s.name])));
const nearSmall = (from, to) => {
  let best = null;
  for (const s of small) for (const [x, z] of [[s.ax, s.az], [s.bx, s.bz]]) for (let d = from; d <= to; d += 20) {
    const p = pointAt(d), far = Math.hypot(p.x - x, p.z - z);
    if (far < 45 && (!best || Math.abs(d - (from + to) / 2) < Math.abs(best.s - (from + to) / 2))) best = { s: d, name: label(city.names[s.name]) };
  }
  return best;
};
const WANT = [115, 598, 1388, 2872, 4242, 4774, 5545, 5943, 6706, 7033, 7731, 8041, 8611, 9193, 9755];
const stops = WANT.map((s) => { const c = crossings.reduce((a, b) => (Math.abs(b.s - s) < Math.abs(a.s - s) ? b : a)); return { s: c.s, name: label(c.name), half: c.half }; });
for (const [a, b] of [[1900, 2350], [3350, 3800]]) {
  const got = nearSmall(a, b);
  if (got) stops.push({ ...got, half: 6 });
}
stops.sort((a, b) => a.s - b.s);
// платформе нужно место: трамваи, 2,2 м перрона и полоса для машин; ищем ближайшее к перекрёстку
const room = (s) => Math.min(...[-14, 0, 14].map((d) => pointAt(s + d).gap)) / 2 + 10.5;
const placed = stops.map(({ s, name, half }) => {
  const free = (q) => crossings.every((c) => Math.abs(c.s - q) > c.half + 21);
  let best = null;
  for (let d = half + 23; d < 190; d += 3) for (const side of s > total - 200 ? [-1] : s < 200 ? [1] : [1, -1]) {
    const q = s + side * d;
    if (q < 18 || q > total - 18 || !free(q)) continue;
    const score = d + Math.max(0, 8.9 - room(q)) * 90;
    if (!best || score < best.score) best = { s: q, score, room: room(q) };
  }
  console.error(name, best.s.toFixed(0), 'отступ', (best.s - s).toFixed(0), 'полширины', best.room.toFixed(1));
  return [r1(best.s), name];
});

// ---------- метро: одиннадцать станций настоящей линии и вход у каждой ----------
const ORDER = ['Бауыржан Момышұлы', 'Сарыарқа', 'Мәскеу', 'Сайран', 'Алатау', 'Мұхтар Әуезов атындағы театры', 'Байқоңыр', 'Абай', 'Алмалы', 'Жібек Жолы', 'Райымбек батыр'];
const hallW = 5.2, hallD = 11;
const metro = ORDER.map((name) => {
  const [mx, mz] = city.data.metro.find((m) => m[2] === name), x = mx / 2, z = mz / 2;
  let best = null;
  for (const s of city.segments) {
    if (s.level > 2 || s.road.link || Math.hypot((s.ax + s.bx) / 2 - x, (s.az + s.bz) / 2 - z) > 260 || s.h0 + s.h1 !== 0) continue;
    for (let d = 8; d < s.len - 8; d += 4) for (const side of [-1, 1]) for (const off of [hallW / 2 + 2.6, hallW / 2 + 4, hallW / 2 + 6, hallW / 2 + 9]) {
      const nx = -s.uz * side, nz = s.ux * side, px = s.ax + s.ux * d + nx * (s.width / 2 + off), pz = s.az + s.uz * d + nz * (s.width / 2 + off);
      const far = Math.hypot(px - x, pz - z), score = far + off * 2 + s.level * 8;
      if (far > 230 || (best && score >= best.score)) continue;
      const h = Math.atan2(s.ux, s.uz);
      let ok = true;
      for (let a = -hallW / 2 - 0.8; ok && a <= hallW / 2 + 0.8; a += 1.1) for (let b = -hallD / 2 - 1; ok && b <= hallD / 2 + 4; b += 1.6) {
        const qx = px + Math.cos(h) * a + Math.sin(h) * b, qz = pz - Math.sin(h) * a + Math.cos(h) * b;
        if (city.blocked(qx, qz) || city.roadAt(qx, qz).gap < 1.2 || city.decks.pit(qx, qz) || city.claimed(qx, qz)) ok = false;
      }
      if (ok) best = { x: r1(px), z: r1(pz), h: Math.round(h * 1000) / 1000, score, far };
    }
  }
  console.error('метро', name, best ? `вход в ${best.far.toFixed(0)} м` : 'НЕТ МЕСТА');
  return [name === 'Мұхтар Әуезов атындағы театры' ? 'Әуезов театры' : name, x, z, best.x, best.z, best.h];
});

const file = new URL('map.json', root), map = JSON.parse(readFileSync(file));
map.transit = { lrt: { pts: soft.flatMap(([x, z]) => [r1(x), r1(z)]), stops: placed }, metro };
writeFileSync(file, JSON.stringify(map));
console.error('записано');
