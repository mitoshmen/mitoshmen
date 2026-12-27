// Дома города с выбранным фасадом — для панорамы с Көк-Төбе (tools/render_panorama.py). node tools/houses_list.mjs > houses.json
import { readFileSync } from 'node:fs';
import { createCity } from '../public/js/drive/city.js';
import { styleOf } from '../public/js/drive/style.js';
const city = createCity(JSON.parse(readFileSync(new URL('../public/almaty/map.json', import.meta.url))));
const seen = new Set(), out = [];
const tiles = [...city.around(0, 0, 60)].map(([, t]) => t);
for (const t of tiles) for (const b of t.houses) {
  if (seen.has(b) || !b.h) continue;
  seen.add(b);
  out.push([b.h, styleOf(b), b.pts.map((v) => Math.round(v * 2) / 2)]);
}
const roads = city.segments.map((s) => [s.level, s.width, s.ax, s.az, s.bx, s.bz].map((v) => Math.round(v * 10) / 10));
const trees = tiles.flatMap((t) => t.trees);
process.stdout.write(JSON.stringify({ houses: out, roads, trees, marks: city.data.marks }));
