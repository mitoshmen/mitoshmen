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
