// Где продаются квартиры: node tools/build_flats.mjs окна.json [город] → public/<город>/flats.json
// окна.json пишет tools/build_homes.py. Берём лоджии, которые видно с улицы: их свет заметят прохожие.
// Дом: { door: [x, z] у подъезда, road: [x, z] где встать на машине, spots: [[x, y, z, нормаль x, z, ширина, высота, этаж]] }
import { readFileSync, writeFileSync } from 'node:fs';
import { createCity } from '../public/js/drive/city.js';
import { HOMES } from '../public/js/flat/rules.js';

const TOWN = process.argv[3] ?? 'almaty', root = new URL(`../public/${TOWN}/`, import.meta.url), city = createCity(JSON.parse(readFileSync(new URL('map.json', root)))), windows = JSON.parse(readFileSync(process.argv[2])), SPOTS = 20, out = {};
for (const { id, price, house, town } of HOMES) {
  if (house || town !== TOWN) continue;
  const [, mx, mz] = city.data.marks.find((m) => m[0] === id);
  const stacks = windows[id].map(([x, z, nx, nz, w, y0, h, lift, floors]) => {
    const p = { x: mx + x, z: mz + z, nx, nz, w, y0, h, lift, floors, road: null, open: 0 };
    for (let d = 3; d < 260; d += 2) { // луч из окна: дорога и первый дом на пути
      const px = p.x + nx * d, pz = p.z + nz * d;
      if (city.blocked(px, pz)) break;
      p.open = d;
      if (!p.road && d > 6 && city.roadAt(px, pz).gap < -1) p.road = [px, pz, d];
    }
    return p;
  });
  const front = stacks.filter((p) => p.road && p.floors > 5).map((p) => ({ ...p, score: p.open - Math.abs(p.road[2] - 30) * 1.5 + p.floors + (price >= 1000 ? p.nz * 160 : 0) })).sort((a, b) => b.score - a.score);
  const [main] = front;
  if (!main) { console.log(id, 'нет окон на улицу', stacks.length); continue; }
  // в домах подороже окна к горам, на юг
  // соседние лоджии того же фасада
  const row = front.filter((p) => p.nx * main.nx + p.nz * main.nz > 0.95 && Math.hypot(p.x - main.x, p.z - main.z) < 70).slice(0, main.floors < 9 ? 10 : 6), spots = [];
  for (let k = 0; spots.length < SPOTS && k < 40; k++) for (const p of row) {
    const floor = p.floors - 1 - ((k * 3 + row.indexOf(p) * 2) % Math.max(1, p.floors - 2));
    if (spots.length < SPOTS && floor > 1 && !spots.some((s) => s.p === p && s.floor === floor)) spots.push({ p, floor });
  }
  const round = (v, k = 100) => Math.round(v * k) / k;
  out[id] = {
    door: [round(main.x + main.nx * 2.2), round(main.z + main.nz * 2.2)], road: main.road.slice(0, 2).map((v) => round(v, 10)),
    spots: spots.map(({ p, floor }) => [round(p.x), round(p.y0 + floor * p.lift), round(p.z), round(p.nx, 1000), round(p.nz, 1000), p.w, round(p.h), floor + 2]),
  };
  console.log(id, 'лоджий', stacks.length, 'на улицу', front.length, 'обзор', main.open, 'до дороги', main.road[2], 'окон', spots.length, 'этажи', Math.min(...spots.map((s) => s.floor)) + 2, Math.max(...spots.map((s) => s.floor)) + 2);
}
writeFileSync(new URL('flats.json', root), JSON.stringify(out));
