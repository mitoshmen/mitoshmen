import { test } from 'node:test';
import { FARE, Room, START_COINS } from '../lib/room.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DWELL, EVERY, FAR, HERE, LAST, LEG, STATIONS, TRACK, blocked, carSeats, checkRide, isPlace, sideOf, trainAt, tripAt, wait, GONE, LANES, TREAD, TREADS, laneOf, laneWay, rise, treadAt, treadUnder } from '../public/js/metro/plan.js';

test('станции и карта совпадают', () => {
  const { transit } = JSON.parse(readFileSync(new URL('../public/almaty/map.json', import.meta.url)));
  assert.deepEqual(transit.metro.map((m) => m[0]), STATIONS.map((s) => s.name));
  assert.ok(Math.abs(checkRide()) < 1e-6);
});

test('поезд виден одинаково с платформы и из вагона', () => {
  for (const dir of [0, 1]) for (let t = 5000.013; t < 5000 + EVERY * 3; t += 0.7) for (let i = 0; i <= LAST; i++) {
    const a = trainAt(dir, i, t);
    if (a.d === null) continue;
    const trip = tripAt(dir, a.k, t);
    if (trip.done) continue;
    if (a.d >= 0) assert.ok(trip.i === i && Math.abs(trip.d - a.d) < 1e-6 && trip.open === a.open);
    else assert.ok(trip.next === i && Math.abs(trip.d - FAR - a.d) < 1e-6);
  }
});

test('через wait секунд поезд у платформы; рейс проходит всю линию и кончается', () => {
  for (const [dir, i] of [[0, 0], [0, 6], [1, 3], [1, LAST]]) assert.equal(trainAt(dir, i, 900 + wait(dir, i, 900) + 0.01).here, true);
  assert.equal(tripAt(0, 0, 3).i, 0);
  assert.equal(tripAt(1, 0, 3).i, LAST);
  assert.equal(tripAt(0, 0, LAST * LEG + 3).i, LAST);
  assert.equal(tripAt(0, 0, LAST * LEG + DWELL).done, true);
});

test('в поезд входят только через открытую дверь', () => {
  const x = (dir, a) => HERE.x + sideOf(dir) * a;
  for (const dir of [0, 1]) {
    const open = [false, false];
    open[dir] = true;
    for (let a = 4; a < TRACK; a += 0.1) assert.equal(blocked(x(dir, a), 2.45, { open }), false, `дверь ${a}`);
    assert.equal(blocked(x(dir, 5.6), 2.45, {}), true);
    assert.equal(blocked(x(dir, 5.6), 0, { open }), true);
    assert.equal(blocked(x(1 - dir, 5.6), 2.45, { open }), true);
    for (let z = -29; z < 29; z += 0.2) assert.equal(blocked(x(dir, TRACK), z, { ride: dir }), false, `проход по поезду ${z}`);
    assert.equal(blocked(x(dir, TRACK + 1.6), 2.45, { ride: dir }), true);
    for (const s of carSeats(dir)) assert.ok(Math.abs(s.x - x(dir, TRACK)) < 1.4);
  }
});

test('по залу можно пройти насквозь и к эскалатору', () => {
  for (const columns of [false, true]) {
    for (let z = -30; z < 30; z += 0.3) assert.equal(blocked(HERE.x + 2, z, { columns }), false, `${z}`);
    for (let z = -30; z > -36; z -= 0.3) assert.equal(blocked(HERE.x, z, { columns }), false, `эскалатор ${z}`);
    assert.equal(blocked(HERE.x + 4.6, -31.5, { columns }), true);
    for (const x of [-3.1, -1.07, 1.07, 3.1]) for (let z = -31; z > -40; z -= 0.5) assert.equal(blocked(HERE.x + x, z, { columns }), true, `сквозь поручни ${x}`);
  }
});

test('эскалатор: ступени идут ровным шагом, под ногами всегда ступень', () => {
  for (const lane of LANES) for (const t of [0, 3.3, 1e6 + 0.7]) {
    const all = Array.from({ length: TREADS }, (_, k) => treadAt(lane, k, t)).sort((a, b) => a - b);
    for (let i = 1; i < all.length; i++) assert.ok(Math.abs(all[i] - all[i - 1] - TREAD) < 1e-6);
    for (let d = 1.2; d < GONE; d += 0.07) {
      const near = all.reduce((p, v) => (Math.abs(v - d) < Math.abs(p - d) ? v : p));
      assert.ok(Math.abs(treadUnder(lane, d, t) - rise(near)) < 1e-6);
    }
    assert.ok((treadAt(lane, 5, t + 0.1) - treadAt(lane, 5, t)) * laneWay(lane) > 0 || lane); // лента не стоит
  }
  assert.equal(rise(0.5), 0);
  assert.equal(laneOf(HERE.x + 1.9), LANES[2]);
});

test('ключ места проверяется', () => {
  for (const v of ['m0', 'm10', 't0-15', 't1-24000000']) assert.ok(isPlace(v), v);
  for (const v of ['m11', 'm-1', 't2-1', 't0-', 5, null, 'm1x']) assert.ok(!isPlace(v), String(v));
});

test('сервер: спуск в метро, пересадка в вагон и выход, проезд за тенге', () => {
  const r = new Room(), a = r.join('Арман'), b = r.join('Дана');
  r.drive(a.id, { x: 0, z: 0, h: 0, car: 'camry' });
  assert.equal(r.descend(a.id, 99), false);
  assert.equal(r.descend(a.id, 'x'), false);
  assert.equal(r.descend(a.id, 4), true);
  assert.equal(a.at, 'm4');
  assert.equal(a.drive, null);
  assert.equal(r.fare(a.id), FARE);
  assert.equal(a.coins, START_COINS - FARE);
  a.coins = 2;
  assert.equal(r.fare(a.id), 0); // без денег едет бесплатно
  r.move(a.id, { x: HERE.x - TRACK, z: 3, y: 0, ry: 0, at: 't0-12' });
  assert.equal(a.at, 't0-12');
  assert.equal(a.x, HERE.x - TRACK);
  r.move(a.id, { x: HERE.x, z: 900, y: 50, ry: 0, at: '<b>' });
  assert.equal(a.at, 't0-12'); // чужое место не принимаем
  assert.ok(a.z <= 32 && a.y <= 9);
  r.move(b.id, { x: 0, z: 8, y: 0, ry: 0, at: 'm3' });
  assert.equal(b.at, undefined); // не спускался — в метро не попадёт
  r.move(a.id, { x: 0, z: 8, y: 0, ry: 0 });
  assert.equal(a.at, undefined);
});
