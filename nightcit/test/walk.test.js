import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createCity } from '../public/js/drive/city.js';
import { RADIUS, RUN, WALK, createWalk, doors, inside, nearCar, offCar, offPost, wayIn } from '../public/js/drive/walk.js';
import { Room } from '../lib/room.js';

const fit = { x: 0.95, nose: 2.4, tail: -2.5 }, box = { half: 0.95, nose: 2.4, tail: -2.5 };
const open = { push: () => null, posts: [], cars: [], floor: () => 0 };
const near = (a, b, d) => assert.ok(Math.abs(a - b) <= d, `${a} ≠ ${b}`);
function out(walk, car) {
  walk.leave(car, doors(car, fit)[0], 0);
  for (let i = 0, t = 0; i < 90; i++) if (walk.update(1 / 60, (t += 1 / 60), { x: 0, y: 0 }, car, fit, open) === 'out') return;
  assert.fail('не вышел');
}

test('выходит через дверь водителя, гуляет и садится обратно с любой стороны', () => {
  for (const heading of [0, 1.2, -2.6]) for (const start of [[3, 0], [-3, 0], [0, 5], [0.5, -5], [-3, -2]]) {
    const car = { x: 40, z: -70, heading }, walk = createWalk(), world = { ...open, cars: [{ ...car, y: 0, box }] };
    out(walk, car);
    assert.equal(walk.mode, 'foot');
    const [a] = inside(car, walk.body.x, walk.body.z);
    assert.ok(a > fit.x + 0.5, 'стоит слева от машины');
    const s = Math.sin(heading), c = Math.cos(heading);
    Object.assign(walk.body, { x: car.x + c * start[0] + s * start[1], z: car.z - s * start[0] + c * start[1] });
    walk.enter(car, fit);
    let sat = false, t = 0;
    for (let i = 0; i < 900 && !sat; i++) sat = walk.update(1 / 60, (t += 1 / 60), { x: 0, y: 0 }, car, fit, world) === 'in';
    assert.ok(sat && !walk.on, `не сел из ${start}`);
    assert.ok(t < 8, `слишком долго: ${t}`);
  }
});

test('шаг и бег с нужной скоростью, вперёд — туда, куда смотрим', () => {
  for (const [run, speed] of [[false, WALK], [true, RUN]]) {
    const walk = createWalk();
    walk.stand(0, 0, 0);
    for (let i = 0; i < 120; i++) walk.update(1 / 60, i / 60, { x: 0, y: 1, run }, { x: 99, z: 99, heading: 0 }, fit, open);
    near(walk.body.speed, speed, 0.1);
    assert.ok(walk.body.z > speed * 1.6 && Math.abs(walk.body.x) < 0.1);
  }
});

test('сквозь машину и столб не проходит, дом останавливает', () => {
  const p = { x: 0.2, z: 0.3 };
  assert.ok(offCar(p, { x: 0, z: 0, heading: 0 }, box));
  assert.ok(nearCar({ x: 0, z: 0, heading: 0 }, fit, p.x, p.z) >= RADIUS - 0.01);
  const q = { x: 1, z: 1.1 };
  assert.ok(offPost(q, { x: 1, z: 1, r: 0.2 }));
  near(Math.hypot(q.x - 1, q.z - 1), 0.2 + RADIUS, 0.001);
  const walk = createWalk(), wall = { ...open, push: (x, z) => (z > 3 ? { x: 0, z: -1, depth: z - 3 } : null) };
  walk.stand(0, 0, 0);
  for (let i = 0; i < 300; i++) walk.update(1 / 60, i / 60, { x: 0, y: 1, run: true }, { x: 99, z: 99, heading: 0 }, fit, wall);
  assert.ok(walk.body.z <= 3 && walk.body.z > 2);
  assert.ok(walk.body.speed < 1.5, 'у стены не бежит на месте');
});

test('по настоящим улицам: вдоль дома идёт, внутрь не попадает', () => {
  const city = createCity(JSON.parse(readFileSync(new URL('../public/almaty/map.json', import.meta.url))));
  let hits = 0;
  for (let n = 0; n < 12; n++) {
    const s = city.segments[(n * 7919) % city.segments.length], walk = createWalk();
    walk.stand(s.ax, s.az, n);
    for (let i = 0; i < 400; i++) {
      walk.update(1 / 30, i / 30, { x: 0, y: 1, run: true }, { x: 1e5, z: 1e5, heading: 0 }, fit, { ...open, push: (x, z) => city.push?.(x, z, 0) ?? null });
      if (city.blocked(walk.body.x, walk.body.z)) hits++;
    }
  }
  assert.ok(hits < 12, `в доме ${hits} кадров`);
});

test('пассажир обходит машину к своей двери', () => {
  const car = { x: 0, z: 0, heading: 0 }, path = wayIn(car, fit, 3, 0.2, -1, -0.6);
  assert.ok(path.length === 3 && path[0][0] > 0 && path.at(-1)[0] < -fit.x);
  assert.equal(wayIn(car, fit, -3, 0, -1, -0.6).length, 1);
});

test('друзья видят, где он гуляет, а ерунду сервер не берёт', () => {
  const r = new Room(), p = r.join({ name: 'А' });
  r.drive(p.id, { x: 10, z: 20, h: 1, car: 'sorokovka', f: [12, 21, 0.5] });
  assert.deepEqual(p.drive.f, [12, 21, 0.5]);
  for (const f of [['x', 1, 2], [1, 2], [1e9, NaN, 0], 'f']) {
    r.drive(p.id, { x: 10, z: 20, h: 1, car: 'sorokovka', f });
    assert.ok(!p.drive.f || p.drive.f.every((v) => Number.isFinite(v) && Math.abs(v) < 1e5), JSON.stringify(f));
  }
  r.drive(p.id, { x: 10, z: 20, h: 1, car: 'sorokovka' });
  assert.ok(!p.drive.f);
});

test('через дверь водителя выходят и садятся: дверь открыта, пока человек в проёме', () => {
  const walk = createWalk(), car = { x: 5, z: -3, heading: 0.7 }, seat = { ...fit, eye: [0.37, 1.16, 0.1] }, tick = (t) => walk.update(1 / 30, t, { x: 0, y: 0 }, car, seat, open);
  let t = 0, done = null, opened = 0;
  walk.leave(car, doors(car, seat)[0], 0, seat);
  assert.ok(walk.door && walk.body.act.k === 1);
  while (!done && t < 5) done = tick((t += 1 / 30));
  assert.equal(done, 'out');
  assert.ok(!walk.door && !walk.body.act);
  walk.enter(car, seat);
  for (done = null, t = 0; !done && t < 12;) { done = tick((t += 1 / 30)); opened += walk.door; }
  assert.equal(done, 'in');
  assert.ok(opened > 30 && !walk.door && !walk.on);
});
