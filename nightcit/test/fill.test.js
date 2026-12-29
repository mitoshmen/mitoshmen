import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createCity } from '../public/js/drive/city.js';
import { createSignals } from '../public/js/drive/signals.js';
import { createTraffic } from '../public/js/drive/traffic.js';
import { garden, wild } from '../public/js/drive/plots.js';
import { QUALITY, ease } from '../public/js/drive/settings.js';

const read = (name) => readFileSync(new URL(`../public/almaty/${name}`, import.meta.url)), raw = read('houses.bin');
const data = JSON.parse(read('map.json')), city = createCity(data, undefined, raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));

test('дома в глубине кварталов есть и не стоят на дороге', () => {
  const deep = [...city.around(0, 0, 90)].flatMap(([, t]) => t.houses).filter((h) => h.deep);
  assert.ok(deep.length > 120000, String(deep.length));
  let on = 0;
  for (let i = 0; i < deep.length; i += 11) if (city.roadAt(deep[i].x, deep[i].z).gap < 0) on++;
  assert.equal(on, 0);
});

test('голых клеток между улицами нет: дом, дерево, парк или стройка есть везде', () => {
  const free = (x, z, gap) => city.roadAt(x, z).gap > gap && !city.blocked(x, z) && !city.claimed(x, z);
  let empty = 0, all = 0;
  for (let x = -5900; x < 7000; x += 400) for (let z = -4900; z < 4000; z += 400) {
    const t = city.tileAt(x, z);
    assert.ok(t, `нет клетки ${x},${z}`);
    all++;
    if (!t.houses.length && !t.trees.length && !wild(t, 200, city, free, () => false).next().value) empty++;
  }
  assert.ok(empty <= all * 0.01, `${empty} из ${all}`);
});

test('стройки: каркасы не стоят на дороге, и сквозь них не проехать', () => {
  const frames = [...city.around(0, 0, 90)].flatMap(([, t]) => t.frames);
  assert.ok(frames.length > 200);
  for (const f of frames) {
    assert.ok(f.floors > 0 && f.floors < 14);
    assert.ok(city.blocked(f.x, f.z));
    assert.ok(city.roadAt(f.x, f.z).gap > 6, `${f.x},${f.z}`);
  }
});

test('сад за домом не вылезает на дорогу', () => {
  const free = (x, z, gap) => city.roadAt(x, z).gap > gap;
  for (const [, t] of city.around(-1300, -2900, 1)) for (const h of t.houses) for (const [x, z] of garden(h, free)) assert.ok(city.roadAt(x, z).gap > 3);
});

test('машины едут по всем полосам и перестраиваются', () => {
  const p = city.place('Абай даңғылы');
  let time = 1.79e9;
  const traffic = createTraffic(city, () => time, createSignals(city), () => 14), used = {}, was = new Map();
  let changes = 0, all = 0;
  for (let i = 0; i < 20 * 60; i++) {
    time += 1 / 20;
    for (const b of traffic.update(1 / 20, p.x, p.z, 300, 24, [])) {
      if (b.bus || b.room < 3) continue;
      if (was.has(b.id) && was.get(b.id) !== b.lane) changes++;
      was.set(b.id, b.lane);
      const k = Math.min(b.room - 1, Math.round(b.slide ?? b.lane));
      used[k] = (used[k] ?? 0) + 1;
      all++;
    }
  }
  for (const k of [0, 1, 2]) assert.ok(used[k] > all * 0.12, JSON.stringify(used));
  assert.ok(changes > 5, String(changes));
});

test('максимальная графика: телефону легче, вручную выбранная ступень остаётся красивой', () => {
  const q = QUALITY.high, phone = ease(q, 0, true), tired = ease(q, 1, true), spent = ease(q, 2, true);
  assert.equal(ease(q, 0).shadow, q.shadow);
  assert.ok(phone.shadow < q.shadow && phone.lens.rays < q.lens.rays && phone.see === q.see);
  assert.ok(tired.shadow > 0 && tired.lens.ao < phone.lens.ao && tired.rich === q.rich);
  assert.ok(spent.lens && spent.shadow > 0 && spent.see < q.see && spent.bots < q.bots);
  assert.equal(ease(QUALITY.low, 2, true).lens, QUALITY.low.lens);
});
