import test from 'node:test';
import assert from 'node:assert/strict';
import { DEEP, addDent, cleanDents, dentOf, press } from '../public/js/drive/dents.js';
import { createCar, post, rails, slide } from '../public/js/drive/physics.js';
import { Wrecks } from '../lib/wrecks.js';

const BODY = { x: 0.8, nose: 2.44, tail: -2.44 };
const drive = (speed, heading = 0) => Object.assign(createCar('semidesyat', 0, 0, heading), { speed, course: heading });
// едем шагами по 1/60 с, пока не ударимся
function until(car, act, steps = 240) {
  for (let i = 0; i < steps; i++) {
    const from = { x: car.x, z: car.z };
    car.x += Math.sin(car.course) * car.speed / 60;
    car.z += Math.cos(car.course) * car.speed / 60;
    if (act(car, from)) return i;
  }
  return -1;
}

test('дерево: на малой скорости держит, на большой ломается', () => {
  const slow = drive(7), fast = drive(22), tree = () => ({ x: 0.2, z: 20, r: 0.24, hold: 10 });
  const a = tree(), b = tree();
  until(slow, (c) => post(c, BODY, a) > 0);
  assert.ok(!a.broke && Math.abs(slow.speed) < 1.5, 'остановились');
  until(fast, (c) => post(c, BODY, b) > 0);
  assert.ok(b.broke > 21, 'сломали');
  assert.ok(fast.speed > 10 && fast.speed < 20, `часть хода ушла на слом: ${fast.speed}`);
  assert.ok(fast.struck.thin && fast.struck.along > 2.3 && fast.struck.nz < -0.9, 'вдавило нос назад');
});

test('стоящая машина не ломается, а отъезжает и держит', () => {
  const car = drive(15), p = { x: 0, z: 20, r: 0.86, hold: 2.5, heavy: true };
  until(car, (c) => post(c, BODY, p) > 0);
  assert.ok(p.broke > 14 && Math.abs(car.speed) < 3);
});

// отбойник вдоль z на x = 3, секции по 4 метра
const line = (give = () => 0) => Array.from({ length: 40 }, (_, i) => ({ x: 3, z: i * 4 - 20, ux: 0, uz: 1, give }));
test('отбойник не пробить ни с какой стороны и ни на какой скорости', () => {
  for (const angle of [0.1, 0.3, 0.7, 1.2, 1.57]) for (const speed of [8, 25, 60]) for (const fps of [60, 20]) {
    const car = drive(speed, angle);
    let worst = 0;
    for (let i = 0; i < fps * 3; i++) {
      const from = { x: car.x, z: car.z };
      car.x += Math.sin(car.course) * car.speed / fps;
      car.z += Math.cos(car.course) * car.speed / fps;
      const hit = rails(car, BODY, from, line().filter((s) => Math.abs(s.z - car.z) < 9));
      worst = Math.max(worst, hit?.hit ?? 0);
      assert.ok(car.x < 3, `угол ${angle}, ${speed} м/с, ${fps} к/с: x=${car.x}`);
    }
    if (angle > 1 && speed > 20) assert.ok(worst > 10, 'удар почувствовали');
  }
  const along = drive(25, 0.12); // вскользь ход почти не теряется
  until(along, (c, from) => rails(c, BODY, from, line().filter((s) => Math.abs(s.z - c.z) < 9)), 60);
  assert.ok(along.speed > 20, String(along.speed));
  const bent = drive(20, 1.57); // отогнутая балка пускает дальше
  let far = 0;
  for (let i = 0; i < 120; i++) { const from = { x: bent.x, z: bent.z }; bent.x += bent.speed / 60; rails(bent, BODY, from, line(() => 0.5).filter((s) => Math.abs(s.z - bent.z) < 9)); far = Math.max(far, bent.x + BODY.nose); }
  assert.ok(far > 3.2 && far < 3.5, String(far));
});

test('касание запоминается в координатах машины', () => {
  const car = drive(10, Math.PI / 2);
  until(car, (c) => slide(c, [[0, BODY.nose]], (x) => (x > 10 ? { x: -1, z: 0, depth: x - 10 } : null)));
  assert.ok(car.struck.nz < -0.99 && Math.abs(car.struck.nx) < 0.01, 'вдавило назад, как ни повёрнута машина');
});

test('вмятина: глубже у места удара, дальше сходит на нет, повтор углубляет', () => {
  const dent = dentOf(16, { along: 2.44, side: 0.3, nx: 0, nz: -1 }, BODY, true), out = [0, 0, 0];
  let list = addDent([], dent);
  assert.equal(list.length, 1);
  press(0.3, 0.6, 2.44, list, out);
  assert.ok(out[2] < -0.15 && out[2] > -0.6, String(out[2]));
  assert.ok(press(-0.7, 0.6, 2.4, list, out) < 0.08);
  assert.equal(press(0.3, 0.6, 0.5, list, out), 0, 'салон цел');
  const was = list[0][5];
  list = addDent(list, dent);
  assert.equal(list.length, 1);
  assert.ok(list[0][5] > was && list[0][5] <= DEEP);
  assert.deepEqual(addDent([], dentOf(2, { along: 2.4, side: 0, nx: 0, nz: -1 }, BODY)), [], 'лёгкое касание следа не оставляет');
  for (let i = 0; i < 30; i++) list = addDent(list, [((i % 5) - 2) * 0.4, 0.6, i % 2 ? 2.4 : -2.4 + (i % 3) * 0.6, 0, i % 2 ? -1 : 1, 0.1 + i / 100, 0.4]);
  assert.ok(list.length <= 9);
  assert.deepEqual(cleanDents(list), list);
  for (const bad of [null, 'x', [[1, 2]], [[NaN, 0, 0, 0, 1, 1, 1]], [[99, 1, 0, 0, 1, 0.2, 0.4]]]) assert.deepEqual(cleanDents(bad), []);
});

test('сервер принимает поломки только рядом с машиной игрока и забывает их', () => {
  const w = new Wrecks(), me = { drive: { x: 100, z: 50 } }, ok = { n: 'tree', x: 104, z: 52, d: 1, f: 20, a: 0 };
  assert.ok(w.add(me, ok, 1000));
  for (const bad of [{ ...ok, x: 400 }, { ...ok, n: 'house' }, { ...ok, f: 'x' }, null, {}]) assert.equal(w.add(me, bad, 1000), null);
  assert.equal(w.add({ drive: null }, ok), null);
  assert.equal(w.add({ drive: { x: 100, z: 50, f: [0, 0, 0] } }, ok), null, 'пешком столб не свалить');
  assert.equal(w.all(3000)[0].ago, 2000);
  for (let i = 0; i < 400; i++) w.add(me, { ...ok, x: 90 + (i % 20), z: 40 + Math.floor(i / 20) }, 5000);
  assert.ok(w.all(6000).length <= 160);
  assert.equal(w.all(5000 + 241_000).length, 0);
});
