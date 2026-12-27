import assert from 'node:assert/strict';
import test from 'node:test';
import { eve, festive, newYearOf, toNewYear } from '../public/js/astana.js';
import { banner } from '../public/js/drive/newyear.js';
import { awakeAt } from '../public/js/drive/shine.js';
import { boomLoop } from '../public/js/drive/clicks.js';
import { createFireworks, figure, salute, volleys } from '../public/js/fireworks.js';

const at = (text) => new Date(`${text}+05:00`); // время Астаны

test('полночь считается по Астане', () => {
  assert.equal(toNewYear(at('2026-12-31T23:59:50')), 10000);
  assert.equal(toNewYear(at('2027-01-01T00:00:05')), -5000);
  assert.equal(newYearOf(at('2026-12-31T23:59:00')), 2027);
  assert.equal(newYearOf(at('2027-01-01T01:00:00')), 2027);
  assert.ok(toNewYear(at('2026-06-01T12:00:00')) > 0);
});

test('украшения в сезон, праздничная ночь — одна', () => {
  assert.ok(festive(at('2026-12-01T00:10:00')) && festive(at('2027-01-14T20:00:00')));
  assert.ok(!festive(at('2027-01-15T00:10:00')) && !festive(at('2026-11-30T23:00:00')));
  assert.ok(eve(at('2026-12-31T23:00:00')) && eve(at('2027-01-01T03:00:00')));
  assert.ok(!eve(at('2026-12-30T23:59:00')) && !eve(at('2027-01-01T05:00:00')));
});

test('отсчёт: сначала минуты, потом крупные цифры и поздравление', () => {
  assert.equal(banner(6 * 60e3), null);
  assert.deepEqual(banner(125e3), ['wait', 'До Нового года 2:05']);
  assert.deepEqual(banner(9200), ['count', '10']);
  assert.deepEqual(banner(300), ['count', '1']);
  assert.equal(banner(-1)[0], 'hello');
  assert.equal(banner(-13e3), null);
});

test('салют гуще всего после полуночи, а в обычный вечер тихо', () => {
  assert.equal(salute(-60e3), 1);
  assert.ok(salute(-40 * 60e3) < 1 && salute(-40 * 60e3) > salute(-100 * 60e3));
  assert.equal(salute(toNewYear(at('2026-12-28T21:00:00'))), 0);
  assert.equal(salute(-4 * 3600e3), 0);
});

test('залпы одинаковы у всех, как ни дели время на кадры', () => {
  const whole = volleys(3, -2, 70000, 70060, 1), parts = [];
  for (let t = 70000; t < 70060; t += 0.25) parts.push(...volleys(3, -2, t, t + 0.25, 1));
  assert.ok(whole.length > 5);
  assert.deepEqual(parts, whole);
  assert.ok(volleys(3, -2, 70000, 70060, 0.2).length < whole.length);
});

test('год в небе и искры не выходят за отведённую память', () => {
  assert.ok(figure('2027').length > 50 && figure('2027').every(([x, y]) => Math.abs(x) < 13 && Math.abs(y) <= 3));
  let cloud = null;
  const fw = createFireworks({ add: (p) => (cloud = p) }, { sparks: 500 }), eye = { x: 0, y: 3, z: 0 }, real = Date.now;
  let time = real(), booms = 0;
  Date.now = () => time;
  try {
    for (let i = 0; i < 80; i++, time += 50) booms += fw.update(at('2027-01-01T00:02:00'), eye).length;
    assert.ok(booms > 5 && cloud.visible);
    assert.ok([...cloud.geometry.attributes.position.array].every(Number.isFinite));
    time += 20e3;
    fw.update(at('2027-01-01T09:00:00'), eye);
    assert.equal(cloud.visible, false);
  } finally {
    Date.now = real;
  }
});

test('раскат салюта: сразу громко, к концу тишина', () => {
  for (const k of [0, 1, 2]) {
    const data = boomLoop(k), loud = (a, b) => Math.max(...data.subarray(a, b).map(Math.abs));
    assert.ok(loud(0, 4000) > 0.5 && loud(data.length - 200, data.length) < 0.02);
    assert.ok(data.every((v) => Number.isFinite(v) && Math.abs(v) <= 1));
  }
});

test('в окнах свет как в жизни: вечером много, ночью мало, в новогоднюю ночь не спят', () => {
  assert.ok(awakeAt(20.5) > 0.55 && awakeAt(3) < 0.15 && awakeAt(13) < 0.3 && awakeAt(7.5) > awakeAt(4));
  assert.ok(awakeAt(2, true) > 0.8);
  for (let h = 0; h < 24; h += 0.25) assert.ok(Math.abs(awakeAt(h) - awakeAt((h + 0.25) % 24)) < 0.2);
});
