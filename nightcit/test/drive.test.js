import test from 'node:test';
import assert from 'node:assert/strict';
import { CARS, createCar, post, slide, step, lever, shift } from '../public/js/drive/physics.js';

const run = (car, input, seconds, ground) => {
  for (let i = 0; i < seconds * 60; i++) step(car, input, 1 / 60, ground);
  return car;
};
const kmh = (car) => car.speed * 3.6;

test('газ разгоняет, коробка переключает передачи, обороты в пределах', () => {
  const car = createCar('semerka');
  assert.equal(car.rpm, CARS.semerka.idle);
  let top = 0;
  for (let i = 0; i < 60 * 12; i++) {
    step(car, { gas: 1 }, 1 / 60);
    top = Math.max(top, car.rpm);
  }
  assert.ok(kmh(car) > 120, `скорость ${kmh(car)}`);
  assert.ok(car.gear >= 4);
  assert.ok(top <= CARS.semerka.redline);
  assert.ok(car.z > 100 && Math.abs(car.x) < 1e-6);
});

test('тормоз только останавливает: сколько ни держи, назад машина не едет; назад — R и газ', () => {
  const car = run(createCar('tulpar'), { gas: 1 }, 4);
  let t = 0;
  for (; car.speed > 0 && t < 5; t += 1 / 60) step(car, { brake: 1 }, 1 / 60);
  assert.ok(t < 2.5, `тормозил ${t} с`);
  const { z } = car;
  run(car, { brake: 1 }, 8);
  assert.ok(car.speed === 0 && car.z === z && lever(car) === 'D', `${car.speed}`);
  assert.equal(shift(car, 'R'), null);
  run(car, { brake: 1 }, 2);
  assert.equal(car.speed, 0, 'и в R тормоз держит');
  run(car, { gas: 1 }, 2);
  assert.ok(car.speed < -1 && car.gear === -1);
  run(car, { brake: 1 }, 2);
  assert.equal(car.speed, 0);
  shift(car, 'D');
  run(car, { gas: 1 }, 1.5);
  assert.ok(car.speed > 1 && car.gear > 0);
});

test('машины набирают сотню и упираются в потолок, как по паспорту', () => {
  for (const [kind, { sprint, top }] of Object.entries(CARS)) {
    const car = createCar(kind);
    let t = 0;
    for (; kmh(car) < 100 && t < 40; t += 1 / 60) step(car, { gas: 1 }, 1 / 60);
    assert.ok(Math.abs(t - sprint) < 0.3, `${kind}: ${t.toFixed(1)} с вместо ${sprint}`);
    run(car, { gas: 1 }, 90);
    assert.ok(kmh(car) <= top + 0.5 && kmh(car) > top - 12, `${kind}: ${kmh(car).toFixed(0)} км/ч вместо ${top}`);
  }
});

test('рычаг: в R газ везёт назад, а тормоз тормозит; в N мотор крутится, машина катится', () => {
  const car = createCar('malibu');
  assert.equal(shift(car, 'R'), null);
  run(car, { gas: 1 }, 6);
  assert.ok(kmh(car) < -25 && kmh(car) > -45, `назад ${kmh(car)}`);
  assert.ok(shift(car, 'D'), 'на ходу назад D не включить');
  run(car, { brake: 1 }, 2);
  assert.ok(Math.abs(car.speed) < 0.05 && lever(car) === 'R', `остановился ${car.speed}`);
  shift(car, 'D');
  run(car, { gas: 1 }, 6);
  const fast = car.speed;
  assert.ok(shift(car, 'R'), 'на ходу R не включить');
  assert.equal(shift(car, 'N'), null);
  run(car, { gas: 1 }, 2);
  assert.ok(car.speed < fast && car.speed > fast - 3, `накат ${fast} → ${car.speed}`);
  assert.ok(car.rpm > CARS.malibu.redline * 0.8, `обороты ${car.rpm}`);
  shift(car, 'D');
  run(car, { gas: 1 }, 1.5);
  assert.ok(car.speed > fast - 2 && car.gear > 1);
});

test('автомат на спокойном ходу переключается раньше, чем под полным газом', () => {
  const at = (gas) => {
    const car = createCar('malibu');
    for (let i = 0; i < 900 && car.speed < 15; i++) step(car, { gas }, 1 / 60);
    return car.gear;
  };
  assert.ok(at(0.4) > at(1), `${at(0.4)} и ${at(1)}`);
});

test('руль на любой скорости слушается, но не бросает машину', () => {
  for (const v of [8, 14, 22, 35]) {
    const car = Object.assign(createCar('semerka'), { speed: v }), yaw = [];
    for (let i = 0; i < 60; i++) {
      const h = car.heading;
      car.speed = v;
      step(car, { gas: 0.3, steer: 1 }, 1 / 60);
      yaw.push((h - car.heading) * 60);
    }
    const lateral = yaw.at(-1) * v;
    assert.ok(lateral < 16, `${v}: ${lateral}`);
    assert.ok(yaw.at(-1) > 0.35, `${v}: ${yaw.at(-1)}`);
    assert.ok(yaw[3] < yaw.at(-1) * 0.5, 'первое касание мягкое');
    let settle = 0;
    for (; Math.abs(car.steer) > 0.02; settle++) step(car, {}, 1 / 60);
    assert.ok(settle < 12, `${v}: руль вернулся за ${settle} кадров`);
  }
});

test('ручник бросает машину боком даже без дрифта, потом она выравнивается', () => {
  const car = Object.assign(createCar('semerka'), { speed: 17 });
  run(car, { hand: 1, steer: 1 }, 0.9);
  assert.ok(Math.abs(car.slip) > 0.3, String(car.slip));
  assert.ok(Math.abs(car.heading) > 0.8, String(car.heading));
  run(car, { gas: 1 }, 0.6);
  assert.ok(Math.abs(car.slip) < 0.05, String(car.slip));
});

test('вдоль стены машина скользит, в лоб останавливается', () => {
  const push = (x) => (x < -5 ? { x: 1, z: 0, depth: -5 - x } : null); // стена слева по ходу: x = −5
  const corners = [[0.9, 2.2], [-0.9, 2.2], [0.9, -2.2], [-0.9, -2.2]];
  const go = (heading) => {
    const car = Object.assign(createCar('semerka', 0, 0, heading), { speed: 16 });
    let hit = 0;
    for (let i = 0; i < 90; i++) {
      step(car, { gas: 1 }, 1 / 60);
      hit = Math.max(hit, slide(car, corners, push));
    }
    for (const [s, l] of corners) assert.ok(car.x + Math.sin(car.heading) * l + Math.cos(car.heading) * s > -5.05);
    return { car, hit };
  };
  const along = go(-0.35);
  assert.ok(along.car.speed > 13, String(along.car.speed));
  assert.ok(along.car.z > 18);
  assert.ok(Math.abs(along.car.heading) < 0.1);
  const head = go(-Math.PI / 2);
  assert.ok(head.hit > 12 && head.car.speed < 6, `${head.hit} ${head.car.speed}`);
});

test('о столб в лоб машина останавливается, краем — объезжает', () => {
  const body = { x: 0.8, nose: 2.4, tail: -2.4 };
  const go = (side) => {
    const car = Object.assign(createCar('semerka'), { speed: 15 });
    let hit = 0;
    for (let i = 0; i < 120; i++) {
      step(car, { gas: 0.5 }, 1 / 60);
      hit = Math.max(hit, post(car, body, { x: side, z: 20, r: 0.3 }));
    }
    return { car, hit };
  };
  assert.ok(go(0).hit > 12 && go(0).car.z < 20, 'в лоб');
  assert.equal(go(1.2).hit, 0);
  assert.ok(Math.abs(go(1.2).car.x) < 1e-6);
});

test('руль вправо поворачивает вправо, на месте машина не крутится', () => {
  const still = run(createCar('semerka'), { steer: 1 }, 2);
  assert.equal(still.heading, 0);
  const car = run(run(createCar('semerka'), { gas: 0.5 }, 2), { gas: 0.3, steer: 1 }, 1);
  assert.ok(car.heading < 0); // вперёд +z, правая сторона −x
  assert.ok(car.x < 0);
});

test('по снегу вне дороги быстро не разогнаться', () => {
  const car = run(createCar('semerka'), { gas: 1 }, 10, { offroad: true });
  assert.ok(kmh(car) < 50);
});

test('внедорожник идёт по целине и в гору, седан ползёт, садится в сугроб и выбирается задним ходом', () => {
  const go = (kind, ground, input = { gas: 1 }) => run(createCar(kind), input, 14, { offroad: true, ice: 0.8, ...ground });
  for (const kind of ['kruzak', 'tulpar', 'qaisar']) {
    assert.ok(kmh(go(kind, { deep: 1 })) > 80 && kmh(go(kind, { grade: 0.6 })) > 20, kind);
  }
  assert.ok(kmh(go('sorokovka', {})) < 35 && kmh(go('sorokovka', {})) > 12);
  assert.ok(go('sorokovka', { grade: 0.4 }).speed <= 0.5, 'в гору седан не едет');
  const car = go('sorokovka', { deep: 1 });
  assert.ok(car.dug > 0.6 && car.speed < 1);
  shift(car, 'R');
  run(car, { gas: 1 }, 4, { offroad: true, deep: 1, ice: 0.8 });
  assert.ok(car.dug < 0.2 && car.speed < -1.5, 'назад выезжает');
});

test('зимняя дорога: тормозной путь длиннее, в повороте сносит, но машина слушается', () => {
  const run = (ice) => {
    const c = createCar('malibu', 0, 0, 0);
    while (c.speed < 50 / 3.6) step(c, { gas: 1 }, 1 / 60, { ice });
    const from = c.z;
    while (c.speed > 0.3) step(c, { brake: 1 }, 1 / 60, { ice });
    const stop = c.z - from, turn = createCar('malibu', 0, 0, 0);
    let slip = 0;
    for (let i = 0; i < 300; i++) {
      step(turn, { gas: 0.6, steer: i > 90 ? 1 : 0 }, 1 / 60, { ice });
      slip = Math.max(slip, Math.abs(turn.slip));
    }
    return { stop, slip, heading: Math.abs(turn.heading) };
  };
  const dry = run(0), snow = run(0.75);
  assert.ok(snow.stop > dry.stop * 1.3 && snow.stop < dry.stop * 2.2);
  assert.ok(snow.slip > dry.slip * 1.6 && snow.slip < 0.36);
  assert.ok(snow.heading > dry.heading * 0.6);
});
