// Частные дома на продажу: node tools/build_villages.mjs [город] → дописывает их в public/<город>/flats.json
// Улица: { door, road — середина для маршрута, doors: [[x, z]], roads: [[x, z]], spots: [[x, y, z, нормаль x, z, ширина, высота, этажей]] } — по номеру дома
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createCity } from '../public/js/drive/city.js';
import { doorOn, frontOf } from '../public/js/drive/plots.js';
import { SPOTS } from '../public/js/flat/rules.js';

const TOWN = process.argv[2] ?? 'almaty';
globalThis.location = { search: `?town=${TOWN}` }; // фасады и сами зависят от города
const { L, styleOf } = await import('../public/js/drive/style.js');
const PLACE = {
  almaty: { dom_nikolaev: [7200, -4800], dom_prokofiev: [-1600, -800], dom_nurpeisov: [-6400, 2400], dom_sandyktas: [0, 6400], dom_azerbaev: [4800, 2400], dom_olympic: [5600, 5600] },
  astana: { dom_zengir: [1500, -2000], dom_beisekova: [-2600, -6500] },
  shymkent: { dom_tolstoy: [500, 500], dom_tauke: [2500, 2000] },
  taraz: { dom_koshek: [0, -1500] },
  turkistan: { dom_abdusattarov: [-2000, -500] },
}[TOWN];
const file = new URL(`../public/${TOWN}/flats.json`, import.meta.url), out = existsSync(file) ? JSON.parse(readFileSync(file)) : {}, city = createCity(JSON.parse(readFileSync(new URL(`../public/${TOWN}/map.json`, import.meta.url))));
const round = (v, k = 100) => Math.round(v * k) / k, gap = (x, z) => city.roadAt(x, z).gap;
for (const [id, [cx, cz]] of Object.entries(PLACE)) {
  const found = [], seen = new Set();
  for (const [, t] of city.around(cx, cz, 5)) for (const b of t.houses) {
    if (seen.has(b)) continue;
    seen.add(b);
    const size = Math.abs(b.area), far = Math.hypot(b.x - cx, b.z - cz);
    if (b.pts.length !== 8 || size < 95 || size > 320 || b.h < 3 || b.h > 7.4 || far > 620 || ![L.cottage, L.brickhome].includes(styleOf(b))) continue;
    const ring = [0, 1, 2, 3].map((i) => [b.pts[i * 2], b.pts[i * 2 + 1]]);
    if (b.area < 0) ring.reverse();
    const i = frontOf(ring, gap);
    if (i < 0) continue;
    const [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % 4], len = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / len, tz = (bz - az) / len, nx = tz, nz = -tx;
    const whole = Math.max(1, Math.round(len / 3)), d = doorOn(len, whole / 4), floors = Math.max(1, Math.round(b.h / 3)), at = (o, f) => [bx - tx * o + nx * f, bz - tz * o + nz * f];
    // от двери по прямой до дороги: без чужих домов на пути
    let road = null;
    for (let k = 2; k < 34 && !road; k++) {
      const p = at(d, k);
      if (city.blocked(...p)) break;
      if (gap(...p) < -1.2) road = p;
    }
    if (!road) continue;
    let sign = at(d - 2, 1.4); // табличка у самой улицы, сбоку от прохода
    if (gap(...sign) < 0.6) continue; // дом стоит прямо на проезжей части — такой не продаём
    for (let k = 3; k < 34 && gap(...at(d - 2, k)) > 1.1; k++) sign = at(d - 2, k);
    const bay = Math.min(whole - 1, Math.floor(whole / 2)), one = len / whole, up = Math.max(b.h, 2.6) / (floors * 3);
    found.push({ far, sign, door: at(d, 1.6), road, spot: [...at((bay + 0.5) * one, 0), 0.85 * up, (1.3 / 3) * one, 1.45 * up], nx, nz, floors });
  }
  // дома побольше и ближе к середине, не вплотную друг к другу
  const list = [];
  for (const h of found.sort((a, b) => a.far - b.far)) if (list.length < SPOTS && list.every((q) => Math.hypot(q.door[0] - h.door[0], q.door[1] - h.door[1]) > 14)) list.push(h);
  if (list.length < SPOTS) throw new Error(`${id}: домов только ${list.length} из ${found.length}`);
  out[id] = {
    door: list[0].door.map((v) => round(v)), road: list[0].road.map((v) => round(v, 10)), doors: list.map((h) => h.door.map((v) => round(v))), roads: list.map((h) => h.road.map((v) => round(v, 10))),
    signs: list.map((h) => h.sign.map((v) => round(v))), spots: list.map(({ spot: [x, z, y, w, high], nx, nz, floors }) => [round(x), round(y), round(z), round(nx, 1000), round(nz, 1000), round(w), round(high), floors]),
  };
  console.log(id, 'подошло', found.length, 'самый дальний', Math.round(list.at(-1).far), 'м', city.data.names[city.roadAt(...list[0].road).name] ?? city.roadAt(...list[0].road).name);
}
writeFileSync(file, JSON.stringify(out));
