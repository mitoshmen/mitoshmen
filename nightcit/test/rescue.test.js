import test from 'node:test';
import assert from 'node:assert/strict';
import { ROPE, haul, pointAt } from '../public/js/drive/hitch.js';
import { KIT, TOW, towPrice } from '../public/js/drive/care.js';
import { STATIONS, spotOf } from '../public/js/drive/venues.js';
import { Room } from '../lib/room.js';
import { pack, unpack } from '../lib/wallet.js';

const nose = 2.2, gap = (car, hook) => Math.hypot(hook.x - car.x - Math.sin(car.heading) * nose, hook.z - car.z - Math.cos(car.heading) * nose);

test('машина на тросе едет следом и не отстаёт', () => {
  const car = { x: 0, z: 0, heading: 0 };
  assert.equal(haul(car, { x: 0, z: nose + ROPE - 0.5 }, nose), 0, 'трос провис — стоит');
  for (let i = 0; i <= 400; i++) { // прямо 20 м, потом поворот на 90°
    const a = Math.min(Math.PI / 2, Math.max(0, i - 100) / 100), hook = i < 100 ? { x: 0, z: 6.4 + i * 0.2 } : { x: (1 - Math.cos(a)) * 12 + Math.max(0, i - 258) * 0.1, z: 26.4 + Math.sin(a) * 12 };
    haul(car, hook, nose);
    assert.ok(gap(car, hook) < ROPE + 0.05);
  }
  assert.ok(Math.abs(car.heading - Math.PI / 2) < 0.25, `повернула следом: ${car.heading}`);
});

test('машину задом к буксиру разворачивает по дуге, а не рывком', () => {
  const car = { x: 0, z: 0, heading: Math.PI };
  let most = 0;
  for (let i = 0; i < 300; i++) { const was = car.heading; haul(car, { x: 0.5, z: 5 + i * 0.05 }, nose); most = Math.max(most, Math.abs(car.heading - was)); }
  assert.ok(most < 0.6, `рывок ${most}`);
  assert.ok(Math.cos(car.heading) > 0.9);
});

test('точка пути стоит на своей полосе', () => {
  const p = pointAt({ x: [0, 0, 10], z: [0, 10, 10], at: [0, 10, 20], side: [2, 2] }, 5);
  assert.deepEqual([p.x, p.z, p.h], [-2, 5, 0]);
});

test('ремкомплект: только на станции и не больше двух, хранится в кошельке', () => {
  const room = new Room(), p = room.join('Айдар', {}, null), [v] = STATIONS;
  p.coins = 100_000;
  room.drive(p.id, { x: v.x + 900, z: v.z + 900, h: 0, car: 'nexia' });
  assert.match(room.service(p.id, { do: 'kit' }).error, /АЗС/);
  assert.match(room.service(p.id, { do: 'patch' }).error, /нет/);
  room.drive(p.id, { ...spotOf(v, 0, 20), h: 0, car: 'nexia' });
  assert.equal(room.service(p.id, { do: 'kit' }).price, KIT.price);
  assert.equal(room.service(p.id, { do: 'kit' }).price, KIT.price);
  assert.match(room.service(p.id, { do: 'kit' }).error, /2/);
  assert.equal(unpack(pack(p)).kits, 2);
  assert.equal(room.service(p.id, { do: 'patch' }).price, 0);
  assert.equal(p.kits, 1);
});

test('буксир: цена от расстояния, без денег довезут даром', () => {
  const room = new Room(), p = room.join('Айдар', {}, null), [v] = STATIONS;
  p.coins = 100_000;
  room.drive(p.id, { x: v.x + 1000, z: v.z, h: 0, car: 'nexia' });
  assert.equal(room.service(p.id, { do: 'tow', to: 0 }).price, towPrice(1300));
  assert.match(room.service(p.id, { do: 'tow', to: 999 }).error, /нет/);
  assert.equal(room.service(p.id, { do: 'winch' }).price, TOW.winch);
  p.coins = 0;
  assert.equal(room.service(p.id, { do: 'tow', to: 0 }).price, 0);
});

test('трос между игроками — только рядом и в одном городе', () => {
  const room = new Room(), a = room.join('А', {}, null), b = room.join('Б', {}, null);
  room.drive(a.id, { x: 0, z: 0, h: 0, car: 'nexia', l: 128 });
  room.drive(b.id, { x: 10, z: 0, h: 0, car: 'nexia', l: 3 | 256 });
  assert.equal(a.drive.l, 128);
  assert.equal(b.drive.l, 259);
  assert.equal(room.rope(a.id, b.id), b);
  room.drive(b.id, { x: 100, z: 0, h: 0, car: 'nexia' }, Date.now() + 60_000);
  assert.equal(room.rope(a.id, b.id), null);
});
