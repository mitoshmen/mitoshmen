import test from 'node:test';
import assert from 'node:assert/strict';
import { BANDS, RATE, engineLoop, mix } from '../public/js/drive/engine.js';
import { CARS, HEIRS, createCar, isCar, step } from '../public/js/drive/physics.js';
import { FLEET } from '../public/js/drive/traffic.js';
import { LEVELS, QUALITY, ratioOf, chip, guess } from '../public/js/drive/settings.js';

test('запись мотора: не пустая, без щелчка на стыке, основной тон — частота вспышек', () => {
  for (const { engine } of Object.values(CARS)) for (const rpm of BANDS) {
    const d = engineLoop(rpm, engine);
    assert.ok(d.every(Number.isFinite));
    let jump = 0;
    for (let i = 1; i < d.length; i++) jump = Math.max(jump, Math.abs(d[i] - d[i - 1]));
    assert.ok(Math.abs(d[0] - d.at(-1)) <= jump, 'стык');
    const power = (f) => {
      let a = 0, b = 0;
      for (let i = 0; i < d.length; i++) [a, b] = [a + d[i] * Math.cos((2 * Math.PI * f * i) / RATE), b + d[i] * Math.sin((2 * Math.PI * f * i) / RATE)];
      return Math.hypot(a, b) / d.length;
    };
    const fire = (rpm / 120) * engine.cyl;
    assert.ok(power(fire) > 3 * power(fire * 1.27), `${rpm}: ${power(fire)} ${power(fire * 1.27)}`);
  }
});

test('соседние записи сменяются без провала громкости', () => {
  for (let rpm = 500; rpm < 9000; rpm += 150) assert.ok(Math.abs(mix(rpm).reduce((n, v) => n + v * v, 0) - 1) < 1e-9);
});

test('в потоке только существующие машины, у каждой указан мотор', () => {
  for (const kind of FLEET) assert.ok(isCar(kind), kind);
  for (const kind of Object.keys(CARS)) assert.ok(FLEET.includes(kind), `${kind} не ездит по городу`);
  for (const [old, next] of Object.entries(HEIRS)) assert.ok(!CARS[old] && isCar(next), old);
  for (const c of Object.values(CARS)) assert.ok([4, 6, 8].includes(c.engine.cyl));
});

test('слабый телефон начинает с самой простой картинки', () => {
  assert.equal(guess(true, { deviceMemory: 2, hardwareConcurrency: 8 }), 'tiny');
  assert.equal(guess(true, { hardwareConcurrency: 8 }), 'mid');
  assert.equal(guess(false, { deviceMemory: 8, hardwareConcurrency: 8 }), 'high');
  // недорогие Honor, Redmi, Samsung узнаём по чипу, даже если памяти много
  for (const gpu of ['ANGLE (Qualcomm, Adreno (TM) 610, OpenGL ES 3.2 V@0502.0)', 'ANGLE (ARM, Mali-G52 MC2, OpenGL ES 3.2 v1.r26p0)', 'PowerVR Rogue GE8320', 'ANGLE (Imagination Technologies, PowerVR Rogue GE8320, OpenGL ES 3.2)']) assert.equal(guess(true, { deviceMemory: 8, hardwareConcurrency: 8 }, gpu), 'tiny', gpu);
  for (const gpu of ['ANGLE (ARM, Mali-G57 MC2, OpenGL ES 3.2)', 'ANGLE (Qualcomm, Adreno (TM) 619, OpenGL ES 3.2)']) assert.equal(guess(true, { deviceMemory: 8, hardwareConcurrency: 8 }, gpu), 'low', gpu);
  for (const gpu of ['Apple GPU', 'ANGLE (Qualcomm, Adreno (TM) 740, OpenGL ES 3.2)', 'ANGLE (Qualcomm, Adreno (TM) 660, OpenGL ES 3.2)', 'ANGLE (ARM, Mali-G715, OpenGL ES 3.2)', 'ANGLE (ARM, Mali-G710, OpenGL ES 3.2)', 'ANGLE (ARM, Mali-G610 MC6, OpenGL ES 3.2)']) assert.equal(chip(gpu), null, gpu);
  for (const l of LEVELS) assert.ok(QUALITY[l]);
  // 4K: 3840 точек по длинной стороне на компьютере, на телефоне — не больше его экрана
  assert.equal(Math.round(1920 * ratioOf(QUALITY.ultra, 1920, 1080, false, 1)), 3840);
  assert.equal(ratioOf(QUALITY.ultra, 852, 393, true, 3), 3);
  assert.equal(ratioOf(QUALITY.high, 1920, 1080, false, 1), 1);
});

test('электромобиль: одна передача, на месте мотор стоит, прибор показывает мощность только под газом', () => {
  // электромобилей в гараже пока нет, но ход у них свой: проверяем на пробном
  Object.defineProperty(CARS, 'proba', { configurable: true, value: { power: 12.8, top: 230, idle: 0, redline: 16500, ratios: [1], final: 9, wheelbase: 2.875, engine: { cyl: 8, turbo: 0, loud: 0.5, electric: true, kw: 300 } } });
  const car = createCar('proba');
  for (let i = 0; i < 60; i++) step(car, {}, 1 / 60);
  assert.equal(car.rpm, 0);
  for (let i = 0; i < 150; i++) step(car, { gas: 1 }, 1 / 60);
  assert.equal(car.gear, 1);
  assert.ok(car.load > 0.5 && car.load <= 1.4 && car.rpm < CARS.proba.redline, `${car.load} ${car.rpm}`);
  for (let i = 0; i < 90; i++) step(car, {}, 1 / 60);
  assert.ok(car.load < 0.01);
});
