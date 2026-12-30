import test from 'node:test';
import assert from 'node:assert/strict';
import { createRuts, pushed, frostOver, shove } from '../public/js/drive/rut.js';
import { createCar, reach, step } from '../public/js/drive/physics.js';

const run = (car, world, seconds, input = { gas: 1 }) => { for (let t = 0; t < seconds; t += 1 / 60) step(car, input, 1 / 60, world); return car; };

test('по своей колее машина идёт легче', () => {
  const r = createRuts(), four = [{ x: 0, z: 0 }, { x: 2, z: 0 }, { x: 0, z: 3 }, { x: 2, z: 3 }];
  assert.equal(r.under(1, four), 1);
  four.forEach((w) => r.press(w.x, w.z));
  assert.ok(r.under(1, four) < 0.3);
  for (let i = 0; i < 9000; i++) r.press(100 + i, 5);
  assert.ok(!r.has(0, 0), 'старую колею заметает');
});

test('вездеходные шины вытаскивают седан, а на асфальте он с ними медленнее', () => {
  const deep = { offroad: true, deep: 1, ice: 0.7 }, plain = run(createCar('nexia'), deep, 6), big = run(Object.assign(createCar('nexia'), { tyres: 3 }), deep, 6);
  assert.ok(big.speed > plain.speed + 4, `${plain.speed} → ${big.speed}`);
  assert.ok(reach({ kind: 'nexia', tyres: 3 }) < reach({ kind: 'kruzak', tyres: 3 }));
  assert.ok(run(Object.assign(createCar('nexia'), { tyres: 3 }), {}, 60).speed < run(createCar('nexia'), {}, 60).speed - 4);
  const icy = (tyres) => { const c = Object.assign(createCar('nexia'), { tyres, speed: 20 }); return run(c, { ice: 0.8 }, 1.2, { brake: 1 }).speed; };
  assert.ok(icy(1) < icy(0), 'шипы тормозят на льду лучше');
});

test('снег ложится на кузов, сдувается на ходу и тает', () => {
  const c = { top: 0, low: 0 };
  for (let i = 0; i < 600; i++) frostOver(c, 0.5, { frost: true, falling: 1 });
  assert.ok(c.top > 0.6 && c.low < 0.05);
  for (let i = 0; i < 60; i++) frostOver(c, 0.5, { frost: true, wild: true, deep: 1, speed: 6 });
  assert.ok(c.low > 0.8);
  const was = c.top;
  for (let i = 0; i < 120; i++) frostOver(c, 0.5, { frost: true, speed: 30 });
  assert.ok(c.top < was * 0.7);
  for (let i = 0; i < 200; i++) frostOver(c, 0.5, {});
  assert.ok(c.top < 0.05 && c.low < 0.05);
});

test('застрявшую машину можно вытолкать', () => {
  const fit = { x: 0.7, nose: 2.2, tail: -2.3 }, car = Object.assign(createCar('nexia'), { dug: 0.9 });
  assert.equal(shove(car, fit, { x: 0, z: -2.65 }, { x: 0, z: 1 }), 1);
  assert.equal(shove(car, fit, { x: 0, z: 2.55 }, { x: 0, z: -1 }), -1);
  assert.equal(shove(car, fit, { x: 0, z: -2.65 }, { x: 0, z: -1 }), 0);
  assert.equal(shove(car, fit, { x: 1.4, z: 0 }, { x: -1, z: 0 }), 0, 'в дверь не толкают');
  let far = 0;
  for (let t = 0; t < 6; t += 1 / 60) far += pushed(car, 1, 1 / 60, { deep: 1 });
  assert.ok(car.dug === 0 && far > 1, `${far}`);
});
