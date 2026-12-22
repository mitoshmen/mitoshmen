import test from 'node:test';
import assert from 'node:assert/strict';
import { Room, HALL } from '../lib/room.js';

test('join чистит имя и даёт монеты', () => {
  const r = new Room();
  const p = r.join('  <b>Айгерім</b>   очень-очень длинное имя  ');
  assert.ok(p.name.length <= 16);
  assert.equal(p.coins, 100);
});

test('move не выпускает за границы мира и отбрасывает не-числа', () => {
  const r = new Room();
  const p = r.join('A');
  r.move(p.id, { x: 9999, z: -9999, ry: 1 });
  assert.deepEqual([p.x, p.z], [60, -60]);
  r.move(p.id, { x: NaN, z: 'a', ry: 1 });
  assert.deepEqual([p.x, p.z], [60, -60]);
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

test('подарок переводит монеты хозяину тоя', () => {
  const r = new Room();
  const host = r.join('H');
  const guest = r.join('G');
  assert.equal(r.gift(guest.id), false);
  r.move(host.id, { x: HALL.x, z: HALL.z, ry: 0 });
  r.startToi(host.id);
  assert.equal(r.gift(host.id), false);
  assert.equal(r.gift(guest.id), true);
  assert.deepEqual([guest.coins, host.coins], [90, 110]);
  guest.coins = 5;
  assert.equal(r.gift(guest.id), false);
});
