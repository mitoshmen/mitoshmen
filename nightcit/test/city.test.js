import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createCity } from '../public/js/drive/city.js';
import { createTraffic, pointOn } from '../public/js/drive/traffic.js';

const city = createCity(JSON.parse(readFileSync(new URL('../public/almaty/map.json', import.meta.url))));
const STREETS = ['Әл-Фараби даңғылы', 'Төле би көшесі', 'Рысқұлов даңғылы', 'Розыбакиев көшесі', 'Абай даңғылы'];

test('главные улицы есть на карте, машина ставится на асфальт и не в дом', () => {
  for (const name of STREETS) {
    const spot = city.place(name);
    assert.ok(spot, name);
    const road = city.roadAt(spot.x, spot.z);
    assert.ok(road.gap < 0, name);
    assert.equal(road.name, name);
    assert.equal(city.blocked(spot.x, spot.z), false);
  }
});

test('дом не проехать насквозь', () => {
  const [, t] = [...city.around(0, 0, 2)].find(([, x]) => x.houses.some((h) => h.pts.length === 8));
  const h = t.houses.find((x) => x.pts.length === 8);
  assert.equal(city.blocked(h.x, h.z), true);
});

test('боты едут по асфальту, одинаково у всех игроков, и тормозят перед машиной', () => {
  let time = 1000;
  const spot = city.place('Әл-Фараби даңғылы');
  const a = createTraffic(city, () => time), b = createTraffic(city, () => time);
  assert.ok(a.size > 1000, String(a.size));
  const seeA = a.update(0.016, spot.x, spot.z, 300, 20, []), seeB = b.update(0.016, spot.x, spot.z, 300, 20, []);
  assert.ok(seeA.length > 5);
  assert.deepEqual(seeA.map((c) => [c.id, c.x, c.z]), seeB.map((c) => [c.id, c.x, c.z]));
  const on = seeA.filter((c) => city.roadAt(c.x, c.z).gap < 1).length;
  assert.ok(on / seeA.length > 0.9, `${on} из ${seeA.length}`);

  const bot = seeA[0], wall = [{ x: bot.x + Math.sin(bot.h) * 21, z: bot.z + Math.cos(bot.h) * 21 }];
  for (let i = 0; i < 180; i++) {
    time += 1 / 60;
    a.update(1 / 60, spot.x, spot.z, 300, 20, wall);
  }
  assert.ok(bot.v < 1, `скорость ${bot.v}`);
});

test('маршрут непрерывен', () => {
  const { routes } = createTraffic(city, () => 0);
  const r = routes.find((x) => x.len > 3000);
  let prev = pointOn(r, 0, 0);
  for (let s = 5; s < r.len; s += 5) {
    const p = pointOn(r, s, 0);
    assert.ok(Math.hypot(p.x - prev.x, p.z - prev.z) < 22);
    prev = p;
  }
});
