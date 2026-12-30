import test from 'node:test';
import assert from 'node:assert/strict';
import { Room, HALL } from '../lib/room.js';
import { SNACKS, DOCTOR } from '../public/js/shop.js';
import { cleanVital, harm, live, take } from '../public/js/vitals.js';

test('здоровье и энергия', () => {
  const v = cleanVital({ hp: 900, energy: 'x' });
  assert.deepEqual(v, { hp: 100, energy: 100 });
  live(v, 600, { run: true });
  assert.ok(v.energy < 90 && v.energy > 0);
  v.hp = 10;
  assert.equal(take(v, 'medkit').hp, 80);
  assert.equal(take(v, 'constructor').hp, 80);
  assert.equal(harm(7), 0, 'мелкий удар держит ремень');
  assert.ok(harm(15) > 10 && harm(60) <= 85);
});

test('перекус и скорая снимают деньги, рация — только на улице одного города', () => {
  const room = new Room(), a = room.join('А'), b = room.join('Б'), had = a.coins;
  assert.equal(room.shop(a.id, { item: 'samsa' }).price, SNACKS.samsa.price);
  assert.equal(a.coins, had - SNACKS.samsa.price);
  assert.ok(room.shop(a.id, { item: '__proto__' }).error);
  a.coins = 0;
  assert.ok(room.shop(a.id, { item: 'samsa' }).error);
  room.drive(a.id, { x: 0, z: 0, h: 0, car: 'nexia' });
  room.drive(b.id, { x: 9, z: 0, h: 0, car: 'nexia' });
  assert.equal(room.canTalk(a.id, b.id), false, 'пока не согласились слушать — тишина');
  a.ears = b.ears = true;
  assert.equal(room.canTalk(a.id, b.id), true);
  b.town = 'astana';
  assert.equal(room.canTalk(a.id, b.id), false);
  a.coins = DOCTOR + 5;
  assert.equal(room.shop(a.id, { item: 'doctor' }).price, DOCTOR);
});
