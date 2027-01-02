// Контур Казахстана для карты поездок: Natural Earth (общественное достояние) из npm-пакета world-atlas.
// node tools/build_kz.mjs countries-50m.json → public/js/drive/kz.js
import { readFileSync, writeFileSync } from 'node:fs';

const world = JSON.parse(readFileSync(process.argv[2])), { scale, translate } = world.transform;
const arcs = world.arcs.map((arc) => { let x = 0, y = 0; return arc.map(([dx, dy]) => [(x += dx) * scale[0] + translate[0], (y += dy) * scale[1] + translate[1]]); });
const land = world.objects.countries.geometries.find((g) => g.id === '398');
const rings = (land.type === 'Polygon' ? [land.arcs] : land.arcs).map((poly) => poly[0].flatMap((i, k) => (i < 0 ? [...arcs[~i]].reverse() : arcs[i]).slice(k ? 1 : 0)));
// проекция: ширина 1000, меридианы сжаты на косинус средней широты
const W = 1000, lon0 = 46.3, lon1 = 87.5, lat1 = 55.6, lat0 = 40.4, k = Math.cos(48 * Math.PI / 180), s = W / (lon1 - lon0);
const H = Math.round((lat1 - lat0) * s / k), at = (lon, lat) => [(lon - lon0) * s, (lat1 - lat) * s / k];
const path = rings.filter((r) => r.length > 30).map((r) => `M${r.map((p) => at(...p).map((v) => v.toFixed(0)).join(' ')).filter((v, i, all) => v !== all[i - 1]).join('L')}Z`).join('');
writeFileSync(new URL('../public/js/drive/kz.js', import.meta.url), `// Контур страны для карты поездок. Собирает tools/build_kz.mjs, данные Natural Earth.
export const BOX = [${W}, ${H}];
export const onMap = (lat, lon) => [(lon - ${lon0}) * ${(s).toFixed(4)}, (${lat1} - lat) * ${(s / k).toFixed(4)}];
export const LAND = '${path}';
`);
console.log('точек', rings.map((r) => r.length), 'H', H);
