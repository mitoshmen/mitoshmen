import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { FILL, GOOD, GUESTS, MISSES, createKitchen, dish, patience } from '../public/js/kitchen.js';
import { createCity } from '../public/js/drive/city.js';
import { wards } from '../public/js/drive/medic.js';
import { pay } from '../public/js/drive/orders.js';
import { CARS, isCar } from '../public/js/drive/physics.js';
import { FIT } from '../public/js/drive/carmodel.js';
import { readFileSync } from 'node:fs';
import { Room } from '../lib/room.js';

test('гость просит от трёх начинок без повторов, картинки есть для всех', () => {
  for (let n = 0; n < GUESTS; n++) for (let i = 0; i < 60; i++) {
    const want = dish(n);
    assert.ok(want.length >= 3 && want.length <= 8 && new Set(want).size === want.length && want.every((k) => FILL[k]), want.join());
    assert.ok(patience(want, n) > want.length * 1.6 + 8, 'успеть можно');
  }
  for (const k of Object.keys(FILL)) for (const f of [k, `tray-${k}`]) assert.ok(existsSync(new URL(`../public/img/doner/${f}.webp`, import.meta.url)), f);
});

test('дөнерная: платят за верный дөнер, за ошибку — ничего, после трёх ошибок смена кончается', () => {
  const k = createKitchen();
  let now = 0, m = k.open(now);
  assert.equal(k.serve(m.want, now + 200), null, 'так быстро не собрать');
  const quick = k.serve([...m.want].reverse(), (now += 4000));
  assert.ok(quick.right && quick.sum > 0 && quick.tips > 0, 'порядок не важен');
  const slow = k.serve(quick.want, (now += (quick.wait + 1) * 1000));
  assert.ok(slow.right && slow.tips === 0);
  for (let i = 1; i <= MISSES; i++) m = k.serve(i === 2 ? ['meat', 'constructor'] : [], (now += 9000));
  assert.deepEqual([m.over, m.sum, m.served], [true, 0, 2]);
  assert.equal(k.serve(['meat'], now + 9000), null);
});

test('сервер сам ведёт смену: лишнего не заплатят, хорошая смена идёт в счёт заказов', () => {
  const r = new Room(), p = r.join({ name: 'Т' });
  assert.ok(r.doner(p.id, { do: 'open' }, 0).error, 'не в городе');
  r.drive(p.id, { x: 0, z: 0, h: 0, car: 'nexia' }, 0);
  assert.equal(r.doner(p.id, { do: 'serve', list: ['meat'] }, 0), null, 'смена не начата');
  const was = p.coins;
  let now = 0, m = r.doner(p.id, { do: 'open' }, now), sum = 0;
  while (!m.over) {
    m = r.doner(p.id, { do: 'serve', list: m.want }, (now += 5000));
    sum += m.sum + m.tips;
  }
  assert.equal(m.served, GUESTS);
  assert.equal(p.coins, was + sum);
  assert.equal(p.work, 1);
  assert.ok(GOOD < GUESTS);
});

test('скорая: больница находится рядом, у ворот есть улица', () => {
  const city = createCity(JSON.parse(readFileSync(new URL('../public/almaty/map.json', import.meta.url))));
  for (const [x, z] of [[0, 0], [1500, 2500], [-3000, 1000], [3000, -1500]]) {
    const list = wards(city, { x, z });
    assert.ok(list.length);
    for (const at of list) assert.ok(Math.hypot(at.x - x, at.z - z) > 300 && at.street, `${x},${z}`);
    for (const at of list) assert.ok(city.roadAt(at.x, at.z).gap < 0.5, 'машина стоит на дороге');
  }
});

test('скорую дают на смену, купить её нельзя; успели — премия', () => {
  assert.ok(CARS.medik && FIT.medik && !isCar('medik'));
  assert.ok(pay('medic', 2500, { stars: 4, left: 60 }).tips > pay('medic', 2500, { stars: 4, left: 5 }).tips);
  assert.equal(pay('medic', 2500, { stars: 4, left: -5 }).tips, 0);
  const r = new Room(), p = r.join({ name: 'Т' }), take = { cmd: 'take', kind: 'medic', from: [0, 0], to: [900, 0] };
  r.drive(p.id, { x: 0, z: 0, h: 0, car: 'nexia' }, 0);
  assert.equal(r.job(p.id, take, 0), null, 'на своей машине нельзя');
  r.drive(p.id, { x: 0, z: 0, h: 0, car: 'medik', j: 3 }, 100);
  assert.equal(p.drive.j, 3);
  assert.ok(r.job(p.id, take, 200));
  assert.equal(r.job(p.id, { ...take, kind: 'taxi' }, 300), null, 'на скорой не таксуют');
});
