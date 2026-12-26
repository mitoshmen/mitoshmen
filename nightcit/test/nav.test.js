import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createCity } from '../public/js/drive/city.js';
import { createSignals } from '../public/js/drive/signals.js';
import { createNav, phrase, meters } from '../public/js/drive/nav.js';
import { busy, jam, score, slower } from '../public/js/drive/jams.js';
import { createSergek } from '../public/js/drive/sergek.js';

const city = createCity(JSON.parse(readFileSync(new URL('../public/almaty/map.json', import.meta.url))));
const nav = createNav(city), signals = createSignals(city), sergek = createSergek(city, signals);

test('маршрут находится между известными зданиями и идёт по дорогам', () => {
  const marks = city.data.marks;
  let found = 0, all = 0, worst = 0;
  for (let i = 0; i < marks.length; i++) for (const k of [3, 7]) {
    const [, ax, az] = marks[i], [, bx, bz] = marks[(i + k) % marks.length];
    if (Math.hypot(ax - bx, az - bz) < 300) continue;
    all++;
    const t = performance.now(), r = nav.route({ x: ax, z: az, heading: 0 }, { x: bx, z: bz });
    worst = Math.max(worst, performance.now() - t);
    if (!r) continue;
    found++;
    assert.ok(r.len > Math.hypot(ax - bx, az - bz) * 0.5 && r.len < Math.hypot(ax - bx, az - bz) * 3 + 1500, `${marks[i][0]}: ${r.len}`);
    for (let n = 0; n < r.x.length; n += 5) assert.ok(city.roadAt(r.x[n], r.z[n]).gap <= 0);
    for (let n = 1; n < r.x.length; n++) assert.ok(r.at[n] >= r.at[n - 1]);
    assert.equal(r.steps.at(-1).kind, 'arrive');
  }
  console.log(`маршрутов ${found}/${all}, самый долгий расчёт ${worst.toFixed(0)} мс`);
  assert.ok(found === all);
});

test('односторонние улицы не проезжаются против движения', () => {
  const [, ax, az] = city.data.marks[0], [, bx, bz] = city.data.marks[9];
  const r = nav.route({ x: ax, z: az }, { x: bx, z: bz });
  for (let n = 1; n < r.x.length; n++) {
    const s = city.roadAt((r.x[n] + r.x[n - 1]) / 2, (r.z[n] + r.z[n - 1]) / 2).segment;
    if (r.road[n] !== s.road || !s.road.one || r.at[n] - r.at[n - 1] < 1) continue;
    assert.ok((r.x[n] - r.x[n - 1]) * s.ux + (r.z[n] - r.z[n - 1]) * s.uz > 0);
  }
});

test('следование: едем по линии, сбоку замечаем съезд', () => {
  const [, ax, az] = city.data.marks[2], [, bx, bz] = city.data.marks[8];
  const r = nav.route({ x: ax, z: az }, { x: bx, z: bz });
  let i = 0, s = -1;
  for (let n = 0; n < r.x.length; n++) {
    const f = nav.follow(r, r.x[n], r.z[n], i);
    assert.ok(f.off < 0.01 && f.s >= s - 0.01);
    [i, s] = [f.i, f.s];
  }
  assert.ok(nav.follow(r, r.x[4] + 4000, r.z[4]).off > 25);
});

test('подсказки звучат по-русски', () => {
  assert.equal(meters(1240), '1,2 км');
  assert.equal(phrase({ kind: 'right' }, 200, 'проспект Абая'), 'Через 200 м поверните направо, проспект Абая');
  assert.equal(phrase({ kind: 'arrive' }, 10), 'Вы приехали');
});

test('пробки: вечером плотнее, чем ночью', () => {
  assert.ok(busy(18.5) > 0.9 && busy(3) < 0.1);
  const big = city.roads.find((r) => r.level === 0);
  assert.ok(jam(big, 18) > jam(big, 3) && jam(big, 18) <= 1);
  assert.ok(slower(1) > slower(0) && score(18) > 6);
});

test('«Сергек» ловит превышение и прощает до 10 км/ч', () => {
  assert.ok(sergek.list.length > 40, String(sergek.list.length));
  const cam = sergek.list[0], fx = Math.sin(cam.h), fz = Math.cos(cam.h);
  const a = { x: cam.x - fx, z: cam.z - fz }, b = { x: cam.x + fx * 0.5, z: cam.z + fz * 0.5 };
  assert.ok(sergek.pass(a, b, cam.h, (cam.limit + 30) / 3.6).over === 30);
  assert.equal(sergek.pass(a, b, cam.h, (cam.limit + 8) / 3.6).over, 0);
  assert.equal(sergek.pass(b, a, cam.h, 40), null);
  assert.ok(sergek.ahead(cam.x - fx * 100, cam.z - fz * 100, cam.h).left > 90);
});
