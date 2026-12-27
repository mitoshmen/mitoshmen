// Ищет свободные участки под заправки у больших улиц: node tools/find_stations.mjs [сколько]
// Печатает строки для STATIONS в public/js/drive/venues.js
import { readFileSync } from 'node:fs';
import { createCity } from '../public/js/drive/city.js';
import { VENUES } from '../public/js/drive/venues.js';

const city = createCity(JSON.parse(readFileSync(new URL('../public/almaty/map.json', import.meta.url))), VENUES), COUNT = Number(process.argv[2] ?? 10);
const W = 40, D = 14, EDGE = D / 2 + 24, found = [];
const marks = city.data.marks.map(([, x, z]) => [x, z]);
for (const s of city.segments) {
  if (s.level > 2 || s.len < 30 || !s.name || s.road.link) continue;
  for (const at of [0.3, 0.5, 0.7]) for (const side of [-1, 1]) {
    const nx = -s.uz * side, nz = s.ux * side, far = s.width / 2 + EDGE, x = s.ax + s.ux * s.len * at + nx * far, z = s.az + s.uz * s.len * at + nz * far, h = Math.atan2(-nx, -nz);
    if (marks.some(([a, b]) => Math.hypot(a - x, b - z) < 130) || VENUES.some((v) => Math.hypot(v.x - x, v.z - z) < 300)) continue;
    let ok = Math.abs(city.decks.at(x, z, 0, 0)) < 0.1;
    for (let a = -W / 2 - 3; ok && a <= W / 2 + 3; a += 4) for (let b = -D / 2 - 3; ok && b < EDGE - 1; b += 3) {
      const px = x + Math.cos(h) * a + Math.sin(h) * b, pz = z - Math.sin(h) * a + Math.cos(h) * b;
      if (city.blocked(px, pz) || city.roadAt(px, pz).gap < 0.6 || city.decks.pit(px, pz) || Math.abs(city.decks.along(s.road, px, pz) ?? 0) > 0.3) ok = false;
    }
    if (ok) found.push({ x, z, h, name: city.names[s.name], level: s.level });
  }
}
// первая — ближе к середине города, дальше каждая как можно дальше от остальных, но не на окраине
const mid = { x: 1000, z: 500 }, near = found.filter((p) => Math.hypot(p.x - mid.x, p.z - mid.z) < 7500), out = [];
while (out.length < COUNT && near.length) {
  const score = (p) => (out.length ? Math.min(...out.map((q) => Math.hypot(p.x - q.x, p.z - q.z))) : 9000 - Math.hypot(p.x - mid.x, p.z - mid.z)) - Math.hypot(p.x - mid.x, p.z - mid.z) * 0.22 - p.level * 150;
  out.push(near.sort((a, b) => score(b) - score(a))[0]);
}
console.error(found.length, 'участков');
out.forEach((p, i) => console.log(`  station({ id: 'azs${i + 1}', street: '${p.name}', x: ${p.x.toFixed(1)}, z: ${p.z.toFixed(1)}, h: ${p.h.toFixed(3)} }),`));
