import test from 'node:test';
import assert from 'node:assert/strict';
import { GIFT, HALL, Room, START_COINS } from '../lib/room.js';

test('join чистит имя и даёт тенге', () => {
  const r = new Room();
  const p = r.join('  <b>Айгерім</b>   очень-очень длинное имя  ');
  assert.ok(p.name.length <= 16);
  assert.equal(p.coins, START_COINS);
});

test('внешность проверяется по списку', () => {
  const r = new Room();
  const ok = { g: 1, outfit: 2, hair: 1, hairColor: 3, skin: 2, color: 0x35c48a, hat: 1, glass: 0, watch: 0 };
  assert.deepEqual(r.join('A', ok).look, ok);
  const bad = r.join('B', { g: 7, outfit: -1, hair: 'x', skin: 1.5, color: 'red', hat: 'да', extra: 1 }).look;
  assert.deepEqual(bad, { g: 0, outfit: 0, hair: 0, hairColor: 0, skin: 0, color: 0x3aa6ff, hat: 0, glass: 0, watch: 0 });
  assert.deepEqual(r.join('C', null).look, bad);
});

test('move не выпускает за границы мира и отбрасывает не-числа', () => {
  const r = new Room();
  const p = r.join('A');
  r.move(p.id, { x: 250, z: -9999, ry: 1 });
  assert.deepEqual([p.x, p.z], [105, -60]);
  r.move(p.id, { x: NaN, z: 'a', ry: 1 });
  assert.deepEqual([p.x, p.z], [105, -60]);
});

test('той начинается только из той-холла и только один', () => {
  const r = new Room();
  const p = r.join('Ерлан');
  assert.equal(r.startToi(p.id), null);
  r.move(p.id, { x: HALL.x, z: HALL.z, ry: 0 });
  const steps = r.startToi(p.id);
  assert.ok(steps.some((s) => s.text.includes('Ерлан')));
  assert.equal(r.startToi(p.id), null);
  r.endToi();
  assert.ok(r.startToi(p.id));
});

test('тамада называет гостей в холле', () => {
  const r = new Room();
  const host = r.join('Хозяин');
  const guest = r.join('Дана');
  for (const p of [host, guest]) r.move(p.id, { x: HALL.x, z: HALL.z, ry: 0 });
  assert.ok(r.startToi(host.id).some((s) => s.text.includes('Дана')));
});

test('подарок переводит тенге хозяину тоя', () => {
  const r = new Room();
  const host = r.join('H');
  const guest = r.join('G');
  assert.equal(r.gift(guest.id), false);
  r.move(host.id, { x: HALL.x, z: HALL.z, ry: 0 });
  r.startToi(host.id);
  assert.equal(r.gift(host.id), false);
  assert.equal(r.gift(guest.id), true);
  assert.deepEqual([guest.coins, host.coins], [START_COINS - GIFT, START_COINS + GIFT]);
  guest.coins = 5;
  assert.equal(r.gift(guest.id), false);
});

test('машина в Алматы: чужие значения отбрасываются, выход в город убирает её', () => {
  const r = new Room();
  const p = r.join('A');
  r.drive(p.id, { x: 1e9, z: 5, h: 1, car: 'semerka', color: 0xffffff, l: 5 });
  assert.deepEqual(p.drive, { x: 9000, z: 5, h: 1, car: 'semerka', color: 0xffffff, l: 5 });
  r.drive(p.id, { x: 1, z: 1, h: 1, car: 'tank' });
  assert.equal(p.drive.x, 9000);
  r.drive(p.id, { off: true });
  assert.equal(p.drive, null);
});
