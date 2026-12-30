import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createCity } from '../public/js/drive/city.js';
import { createNav } from '../public/js/drive/nav.js';
import { createComfort, createShift, fare, hot, pay, tips } from '../public/js/drive/orders.js';
import { PEOPLE, phrases } from '../public/js/drive/say.js';
import { Room } from '../lib/room.js';

test('платят за расстояние, за спокойную езду и за скорость — чаевые', () => {
  assert.ok(fare('taxi', 4000) > fare('taxi', 1000) && fare('taxi', 9000) < 10000);
  assert.ok(tips('taxi', 3000, { stars: 5 }) > tips('taxi', 3000, { stars: 4 }));
  assert.equal(tips('taxi', 3000, { stars: 2 }), 0);
  assert.ok(pay('taxi', 3000, { stars: 1 }).sum < pay('taxi', 3000, { stars: 3 }).sum);
  assert.ok(tips('food', 3000, { left: 60 }) > 0);
  assert.equal(tips('food', 3000, { left: -5 }), 0);
  assert.ok(pay('food', 3000, { left: -200 }).sum < pay('food', 3000, { left: 10 }).sum);
  assert.ok(hot(3000) > 3000 / 14, 'на 50 км/ч успеваем');
});

test('пассажир ставит звёзды: мягко — пять, с авариями — одна', () => {
  const calm = createComfort(), wild = createComfort();
  for (let i = 0; i < 3000; i++) calm.feel(0.05, { accel: Math.sin(i / 20) * 4, speed: 14 });
  assert.equal(calm.stars, 5);
  const said = new Set();
  for (let i = 0; i < 200; i++) said.add(wild.feel(0.05, { accel: i % 20 ? -2 : -14, speed: 25, slip: i % 50 > 25 ? 0.6 : 0, over: 60, hit: i % 60 === 30 ? 0.8 : 0 }));
  assert.equal(wild.stars, 1);
  assert.ok(said.has('crash') && said.has('brake') && said.has('fast'));
  const sorry = createComfort();
  sorry.feel(0.05, { hit: 0.6, speed: 5 });
  assert.ok(sorry.stars < 5);
  for (let i = 0; i < 4000; i++) sorry.feel(0.05, { speed: 12 });
  assert.equal(sorry.stars, 5, 'спокойной ездой можно исправиться');
});

test('сервер платит только за честную поездку', () => {
  const r = new Room(), p = r.join({ name: 'Т' }), go = (x, z, now, f) => r.drive(p.id, { x, z, h: 0, car: 'nexia', f }, now), order = { cmd: 'take', kind: 'taxi', from: [0, 0], to: [900, 0] };
  assert.equal(r.job(p.id, order, 0), null, 'не в машине');
  go(500, 500, 0);
  const start = p.coins;
  assert.ok(r.job(p.id, order, 0));
  assert.equal(r.job(p.id, { cmd: 'pick' }, 100), null, 'далеко от клиента');
  go(10, 5, 9000);
  assert.ok(r.job(p.id, { cmd: 'pick' }, 9000));
  assert.equal(r.job(p.id, { cmd: 'done', stars: 5 }, 9500), null, 'не доехал');
  for (let i = 1; i <= 100; i++) go(i * 9, 0, 9000 + i * 500);
  const got = r.job(p.id, { cmd: 'done', stars: 99 }, 59000);
  assert.deepEqual(got, { ...pay('taxi', 900, { stars: 5 }), fed: false, bank: 0 });
  assert.equal(p.coins, start + got.sum + got.tips);
  assert.equal(r.job(p.id, { cmd: 'done', stars: 5 }, 60000), null, 'второй раз не платят');
  // перенёсся по карте
  go(0, 0, 70000);
  r.job(p.id, order, 70000);
  r.job(p.id, { cmd: 'pick' }, 70000);
  go(900, 0, 70200);
  assert.equal(r.job(p.id, { cmd: 'done', stars: 5 }, 170000), null);
  // ерунда вместо заказа
  for (const bad of [{ from: [0, 0], to: [10, 0] }, { from: [0, 0], to: [1e9, 0] }, { from: 'x', to: null }, { kind: 'constructor', from: [0, 0], to: [900, 0] }]) assert.equal(r.job(p.id, { ...order, ...bad }), null);
});

test('еду забирают и отдают пешком', () => {
  const s = createShift();
  assert.ok(s.take({ kind: 'food', from: [0, 0], to: [600, 0] }, 0));
  const r = new Room(), p = r.join({ name: 'К' });
  r.drive(p.id, { x: 0, z: 0, h: 0, car: 'nexia' }, 0);
  r.job(p.id, { cmd: 'take', kind: 'food', from: [0, 0], to: [600, 0] }, 0);
  assert.equal(r.job(p.id, { cmd: 'pick' }, 10), null, 'из машины не забрать');
  r.drive(p.id, { x: 0, z: 0, h: 0, car: 'nexia', f: [4, 9, 0] }, 20);
  assert.ok(r.job(p.id, { cmd: 'pick' }, 30));
  for (let i = 1; i <= 60; i++) r.drive(p.id, { x: i * 10, z: 0, h: 0, car: 'nexia' }, 30 + i * 800);
  r.drive(p.id, { x: 600, z: 0, h: 0, car: 'nexia', f: [603, 6, 0] }, 50000);
  const got = r.job(p.id, { cmd: 'done' }, 50000);
  assert.ok(got.sum === fare('food', 600) && got.tips > 0);
});

test('адреса заказов: у тротуара, у дома, на улице с названием и туда можно доехать', async () => {
  const src = readFileSync(new URL('../public/js/drive/jobs.js', import.meta.url), 'utf8'), a = src.indexOf('export function doorstep'), b = src.indexOf('export function createJobs');
  const { doorstep } = await import(`data:text/javascript,${encodeURIComponent(src.slice(a, b))}`);
  const city = createCity(JSON.parse(readFileSync(new URL('../public/almaty/map.json', import.meta.url)))), nav = createNav(city);
  let n = 0, reached = 0, spots = 0;
  for (const [x, z] of [[-653, 1500], [3300, 900], [0, 0], [1500, -1500], [2637, 3050]]) for (let i = 0; i < 6; i++) {
    n++;
    const from = doorstep(city, x, z, 250, 1500, { shop: i % 2 === 1 });
    if (!from) continue;
    spots++;
    const away = Math.hypot(from.x - x, from.z - z);
    assert.ok(away > 240 && away < 1510, `${away}`);
    assert.ok(from.street && city.roadAt(from.x, from.z).gap <= 0 && city.roadAt(from.curb.x, from.curb.z).gap > 0);
    assert.ok(!city.blocked(from.door.x, from.door.z) && !city.blocked(from.curb.x, from.curb.z));
    const to = doorstep(city, from.x, from.z, 700, 4200);
    const way = to && nav.route({ x: from.x, z: from.z, heading: 0 }, to);
    if (way && Math.hypot(way.x.at(-1) - to.x, way.z.at(-1) - to.z) < 40) reached++;
  }
  assert.ok(spots >= n * 0.9, `нашлось ${spots} из ${n}`);
  assert.ok(reached >= spots * 0.9, `доехать можно в ${reached} из ${spots}`);
});

test('пассажиры говорят на двух языках, всё записано', () => {
  for (const lang of ['ru', 'kk']) for (const key of Object.keys(PEOPLE.ru)) for (const who of ['pf', 'pm']) {
    assert.ok(phrases(lang)[`${who}-${key}`]);
    assert.ok(existsSync(new URL(`../public/voice/${lang}/${who}-${key}.mp3`, import.meta.url)), `${lang}/${who}-${key}`);
  }
});
