import test from 'node:test';
import assert from 'node:assert/strict';
import { CARS, createCar, step } from '../public/js/drive/physics.js';

const run = (car, input, seconds, ground) => {
  for (let i = 0; i < seconds * 60; i++) step(car, input, 1 / 60, ground);
  return car;
};
const kmh = (car) => car.speed * 3.6;

test('газ разгоняет, коробка переключает передачи, обороты в пределах', () => {
  const car = createCar('barys');
  assert.equal(car.rpm, CARS.barys.idle);
  let top = 0;
  for (let i = 0; i < 60 * 12; i++) {
    step(car, { gas: 1 }, 1 / 60);
    top = Math.max(top, car.rpm);
  }
  assert.ok(kmh(car) > 120, `скорость ${kmh(car)}`);
  assert.ok(car.gear >= 4);
  assert.ok(top <= CARS.barys.redline);
  assert.ok(car.z > 100 && Math.abs(car.x) < 1e-6);
});

test('тормоз останавливает и не включает задний ход сразу; потом сдаёт назад', () => {
  const car = run(createCar('tulpar'), { gas: 1 }, 4);
  run(car, { brake: 1 }, 6);
  assert.ok(car.speed <= 0);
  run(car, { brake: 1 }, 3);
  assert.ok(car.speed < -1 && car.gear === -1);
  assert.ok(kmh(car) > -40);
});

test('руль вправо поворачивает вправо, на месте машина не крутится', () => {
  const still = run(createCar('barys'), { steer: 1 }, 2);
  assert.equal(still.heading, 0);
  const car = run(run(createCar('barys'), { gas: 0.5 }, 2), { gas: 0.3, steer: 1 }, 1);
  assert.ok(car.heading < 0); // вперёд +z, правая сторона −x
  assert.ok(car.x < 0);
});

test('по снегу вне дороги быстро не разогнаться', () => {
  const car = run(createCar('barys'), { gas: 1 }, 10, { offroad: true });
  assert.ok(kmh(car) < 50);
});
