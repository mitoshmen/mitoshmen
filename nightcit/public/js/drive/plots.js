// Сад за частным домом и рощи на пустырях. Без графики, проверяется в Node.
import { dice } from './style.js';

const DEEP = 13; // сетка посадок
// пустыри, дворы между домами и склоны: рощи с полянами вместо голого снега. busy(x, z) — здесь площадка или стоянка
export function* wild(t, tile, city, free, busy) {
  const x0 = t.i * tile, z0 = t.j * tile;
  for (let x = Math.ceil(x0 / DEEP) * DEEP; x < x0 + tile; x += DEEP) for (let z = Math.ceil(z0 / DEEP) * DEEP; z < z0 + tile; z += DEEP) {
    const px = x + (dice(x, z, 51) - 0.5) * DEEP * 0.9, pz = z + (dice(x, z, 52) - 0.5) * DEEP * 0.9;
    const grove = dice(Math.floor(px / 47), Math.floor(pz / 47), 53) * 0.6 + dice(Math.floor(px / 150), Math.floor(pz / 150), 54) * 0.4;
    if (dice(x, z, 55) > 0.2 + grove * 0.6 || !free(px, pz, 6) || busy(px, pz) || city.swim(px, pz)) continue;
    if ([[5, 0], [-5, 0], [0, 5], [0, -5]].some(([a, b]) => city.blocked(px + a, pz + b))) continue;
    yield [px, pz, dice(x, z, 56)];
  }
}

// сад: два-три дерева за домом
export function garden(house, free) {
  const out = [], n = 1 + Math.floor(dice(house.x, house.z, 43) * 3);
  for (let i = 0; i < n; i++) {
    const a = dice(house.x, house.z, 44 + i) * Math.PI * 2, r = Math.sqrt(Math.abs(house.area)) * 0.75 + 3 + i, x = house.x + Math.cos(a) * r, z = house.z + Math.sin(a) * r;
    if (free(x, z, 3)) out.push([x, z]);
  }
  return out;
}

// какой стороной частный дом смотрит на улицу: номер стены или −1. gap(x, z) — сколько до края дороги
export const frontOf = (ring, gap) => ring.reduce((best, [ax, az], i) => {
  const [bx, bz] = ring[(i + 1) % ring.length], len = Math.hypot(bx - ax, bz - az);
  if (len < 5) return best;
  const tx = (bx - ax) / len, tz = (bz - az) / len, far = gap(ax + (tx * len) / 2 + tz * 4, az + (tz * len) / 2 - tx * 4);
  return far < best[1] ? [i, far] : best;
}, [-1, 1e9])[0];
// дверь частного дома: [x, z, нормаль x, z] или null; считается один раз на дом
export function doorOf(house, gap) {
  if (house.gate !== undefined) return house.gate;
  const n = house.pts.length / 2, ring = Array.from({ length: n }, (_, i) => [house.pts[i * 2], house.pts[i * 2 + 1]]);
  if (house.area < 0) ring.reverse();
  const i = frontOf(ring, gap);
  if (i < 0) return (house.gate = null);
  const [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % n], len = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / len, tz = (bz - az) / len, d = doorOn(len, len < 2.2 ? len / 40 : Math.max(1, Math.round(len / 3)) / 4);
  return (house.gate = [bx - tx * d, bz - tz * d, tz, -tx]);
}
// где на этой стене дверь: метры от её дальнего угла b; bays — ширина стены в листах фасада
export const doorOn = (len, bays) => (bays * 4 < 2 ? len - 0.75 : (len / (bays * 4)) * Math.max(1, Math.round((bays * 4) / 2)));
