import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createCity } from '../public/js/drive/city.js';
import { FAR, GROUPS, PLACES, groupOf, groupsOf } from '../public/js/drive/places.js';
import { L, styleOf } from '../public/js/drive/style.js';

const city = createCity(JSON.parse(readFileSync(new URL('../public/almaty/map.json', import.meta.url))));
const tiles = [...city.around(0, 0, 60)].map(([, t]) => t), houses = tiles.flatMap((t) => t.houses).filter((h) => h.h);

test('у каждого дома есть фасад, и он подходит дому', () => {
  const seen = new Map();
  for (const h of houses) {
    const s = styleOf(h);
    assert.ok(Object.values(L).includes(s), String(s));
    seen.set(s, (seen.get(s) ?? 0) + 1);
    if (h.kind === 2) assert.ok([L.cottage, L.brickhome].includes(s));
    if (h.h >= 40) assert.ok(![L.cottage, L.stalin, L.brick].includes(s));
  }
  for (const s of [L.panel, L.brick, L.stalin, L.glass, L.stone, L.office, L.cottage, L.screen, L.loft, L.renewed, L.ribs, L.ribbon, L.olive, L.tower, L.brickhome]) assert.ok(seen.get(s) > 30, `${s}: ${seen.get(s)}`);
});

test('соседние пятиэтажки чаще одной серии, а сталинки стоят в центре', () => {
  const flats = houses.filter((h) => h.kind === 1 && h.h > 11 && h.h < 19);
  let same = 0, pairs = 0;
  for (let i = 0; i < flats.length; i += 7) for (const o of flats) {
    if (o === flats[i] || Math.hypot(o.x - flats[i].x, o.z - flats[i].z) > 90) continue;
    pairs++;
    if (styleOf(o) === styleOf(flats[i])) same++;
  }
  assert.ok(pairs > 500 && same / pairs > 0.5, `${same} из ${pairs}`);
  const old = flats.filter((h) => styleOf(h) === L.stalin);
  assert.ok(old.length > 50 && old.every((h) => h.x > 2000 && h.x < 5500), String(old.length));
});

test('деревья, стоянки, площадки и заборы разложены по кускам карты', () => {
  const sum = (name) => tiles.reduce((n, t) => n + t[name].length, 0);
  assert.ok(sum('trees') / 2 > 50000 && sum('parking') > 900 && sum('play') > 400 && sum('fences') > 3000);
  for (const t of tiles) for (let i = 0; i < t.trees.length; i += 2) assert.ok(Math.floor(t.trees[i] / 200) === t.i && Math.floor(t.trees[i + 1] / 200) === t.j);
});

test('из дома выталкивает наружу кратчайшим путём', () => {
  for (const h of houses.filter((_, i) => i % 900 === 0)) {
    const out = city.push(h.x, h.z);
    if (!out) continue;
    assert.ok(!city.houseAt(h.x + out.x * (out.depth + 0.05), h.z + out.z * (out.depth + 0.05)) || city.houseAt(h.x, h.z) !== city.houseAt(h.x + out.x * (out.depth + 0.05), h.z + out.z * (out.depth + 0.05)));
  }
});

test('у каждого известного здания есть отметка, модель, картинка и раздел', () => {
  const file = (path) => existsSync(new URL(`../public/${path}`, import.meta.url));
  const marks = city.data.marks.map((m) => m[0]);
  assert.equal(new Set(marks).size, marks.length);
  for (const id of marks) {
    assert.ok(file(`models/landmarks/${id}.glb`) || city.data.blocks.instead.includes(id), `нет модели ${id}`); // часть зданий — из almaty-3d
    if (!/^(nurly_b|esentai_[bc]|mega_(zebra|box))$/.test(id)) assert.ok(PLACES[id], `нет названия ${id}`); // эти корпуса стоят рядом с главным зданием
  }
  for (const id of Object.keys(PLACES)) assert.ok(marks.includes(id) && file(`img/places/${id}.webp`) && groupOf(id), id);
  assert.equal(Object.values(GROUPS).reduce((n, g) => n + Object.keys(g).length, 0), Object.keys(PLACES).length);
  const all = Object.assign({}, ...['almaty', 'astana', 'shymkent', 'taraz', 'turkistan'].flatMap((t) => Object.values(groupsOf(t))));
  for (const id of Object.keys(FAR)) assert.ok(all[id] || file(`models/landmarks/${id}.glb`), id);
});

test('известные здания не стоят на дорогах, и рядом есть откуда на них смотреть', () => {
  const corners = JSON.parse(readFileSync(new URL('../tools/landmarks.json', import.meta.url)));
  const bad = [];
  for (const [id, x, z] of city.data.marks) for (const [dx, dz] of corners[id] ?? []) {
    const r = city.roadAt(x + dx * 0.96, z + dz * 0.96);
    if (r.gap < -2.5 && r.segment.level <= 2) bad.push(`${id} ${r.gap.toFixed(1)}`);
  }
  assert.deepEqual(bad, []);
});
