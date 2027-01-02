import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Room } from '../lib/room.js';
import { createCity } from '../public/js/drive/city.js';
import { createSignals } from '../public/js/drive/signals.js';
import { createSergek, MERCY } from '../public/js/drive/sergek.js';
import { busy, piled } from '../public/js/drive/jams.js';

test('чем выше скорость, тем выше штраф; повторный — дороже; в минус не уводит', () => {
  const room = new Room(), p = room.join('А');
  assert.equal(room.speeding(p.id, 30).sum, 0, 'пешехода не штрафуем');
  p.drive = {};
  p.coins = 50000;
  const sums = [12, 20, 30, 40, 60, 80, 100, 160].map((over, i) => room.speeding(p.id, over, i * 11 * 60000).sum);
  assert.deepEqual(sums, [250, 500, 1250, 2250, 5000, 9000, 14000, 15000]);
  assert.equal(p.coins, 50000 - sums.reduce((a, b) => a + b));
  const now = 1e9;
  assert.deepEqual([0, 1, 2, 3].map((k) => room.speeding(p.id, 40, now + k * 60000).sum), [2250, 3400, 4500, 4500]);
  p.coins = 3;
  assert.deepEqual(room.speeding(p.id, 99, now + 1e8), { sum: 13500, paid: 3, again: 1 });
  assert.equal(p.coins, 0);
  for (const bad of [NaN, 'x', -5, undefined]) assert.equal(room.speeding(p.id, bad).sum, 0);
});

test('протокол патруля: сумма за каждое нарушение, вдвое меньше, если остановился сразу; чужие слова не проходят', () => {
  const room = new Room(), p = room.join('А');
  assert.equal(room.police(p.id, { deeds: [{ why: 'drift', n: 1 }] }), null, 'пешехода не штрафуем');
  p.drive = {};
  p.coins = 20000;
  const bill = room.police(p.id, { deeds: [{ why: 'speed', n: 2, over: 40 }, { why: 'drift', n: 99 }, { why: 'drift', n: 1 }, { why: 'constructor', n: 1 }, null] });
  assert.deepEqual(bill.list, [{ why: 'speed', sum: 4500 }, { why: 'drift', sum: 6000 }]);
  assert.deepEqual([bill.sum, bill.paid, p.coins], [10500, 10500, 9500]);
  assert.equal(room.police(p.id, { deeds: [{ why: 'red', n: 1 }], early: true }).sum, 750);
  for (const bad of [undefined, {}, { deeds: 'x' }, { deeds: [] }]) assert.equal(room.police(p.id, bad), null);
});

test('погоню видят и другие: три машины рядом, мусор отбрасывается', () => {
  const room = new Room(), p = room.join('А');
  room.drive(p.id, { x: 0, z: 0, h: 0, car: 'sorokovka', cops: [[10, 0, 1], [9999, 0, 0], ['x', 1, 2], [5, 5, 0], [1, 1, 1]] });
  assert.deepEqual(p.drive.cops, [[10, 0, 1]]);
  room.drive(p.id, { x: 0, z: 0, h: 0, car: 'sorokovka' });
  assert.equal(p.drive.cops, undefined);
});

test('камера ловит только попутных, кто едет быстрее разрешённого', () => {
  const city = createCity(JSON.parse(readFileSync(new URL('../public/almaty/map.json', import.meta.url))));
  const { list, pass, ahead } = createSergek(city, createSignals(city));
  assert.ok(list.length > 50);
  const cam = list[3], at = (d) => ({ x: cam.x + Math.sin(cam.h) * d, z: cam.z + Math.cos(cam.h) * d }), ms = (kmh) => kmh / 3.6;
  assert.equal(pass(at(-1), at(1), cam.h, ms(cam.limit + 40)).over, 40);
  assert.equal(pass(at(-1), at(1), cam.h, ms(cam.limit + MERCY)).over, 0);
  assert.equal(pass(at(1), at(-1), cam.h + Math.PI, ms(150)), null);
  assert.equal(ahead(at(-90).x, at(-90).z, cam.h).cam, cam);
});

test('камера есть на каждом подъезде к светофору и ловит в обе стороны', () => {
  const city = createCity(JSON.parse(readFileSync(new URL('../public/almaty/map.json', import.meta.url)))), signals = createSignals(city), { near, pass } = createSergek(city, signals);
  let all = 0, seen = 0;
  for (const j of signals.junctions) for (const a of j.approaches) {
    all++;
    if (near(a.x, a.z, 70).some((c) => Math.cos(c.h - a.h) > 0.7)) seen++;
  }
  assert.ok(seen / all > 0.93, `${seen} из ${all}`);
  const j = signals.junctions.find((v) => v.approaches.length > 3), a = j.approaches[0], f = (d) => ({ x: a.x + Math.sin(a.h) * d, z: a.z + Math.cos(a.h) * d });
  let caught = null;
  for (let d = -60; d < 0; d++) caught ??= pass(f(d), f(d + 1), a.h, 30);
  assert.ok(caught?.over > 0);
});

test('пробка за время — это сумма по часам', () => {
  let sum = 0;
  for (let h = 5; h < 31; h += 0.01) sum += busy(h + 0.005) * 0.01;
  assert.ok(Math.abs(piled(31) - piled(5) - sum) < 0.01);
});
