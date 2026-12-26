import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Room } from '../lib/room.js';
import { createCity } from '../public/js/drive/city.js';
import { createSignals } from '../public/js/drive/signals.js';
import { createSergek, MERCY } from '../public/js/drive/sergek.js';
import { busy, piled } from '../public/js/drive/jams.js';

test('штраф за скорость растёт с превышением и не уводит в минус', () => {
  const room = new Room(), p = room.join('А');
  assert.equal(room.speeding(p.id, 30), 0, 'пешехода не штрафуем');
  p.drive = {};
  assert.deepEqual([5, 30, 80].map((over) => room.speeding(p.id, over)), [5, 15, 25]);
  p.coins = 3;
  assert.equal(room.speeding(p.id, 99), 3);
  assert.equal(p.coins, 0);
  for (const bad of [NaN, 'x', -5, undefined]) assert.equal(room.speeding(p.id, bad), 0);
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

test('пробка за время — это сумма по часам', () => {
  let sum = 0;
  for (let h = 5; h < 31; h += 0.01) sum += busy(h + 0.005) * 0.01;
  assert.ok(Math.abs(piled(31) - piled(5) - sum) < 0.01);
});
