import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createCity } from '../public/js/drive/city.js';
import { createSignals, CYCLE } from '../public/js/drive/signals.js';
import { createTraffic, pointOn } from '../public/js/drive/traffic.js';
import { createDrift, createJudge, MOST } from '../public/js/drive/drift.js';
import { parsePlate, platePrice, randomPlate, CHANGE, CHOSEN, FINE, RARE } from '../public/js/drive/plates.js';
import { CARS, createCar, step } from '../public/js/drive/physics.js';
import { Room, START_COINS } from '../lib/room.js';
import { Wallet } from '../lib/wallet.js';

const city = createCity(JSON.parse(readFileSync(new URL('../public/almaty/map.json', import.meta.url))));
const signals = createSignals(city);

test('светофоры стоят на перекрёстках, зелёный никогда не горит обеим улицам', () => {
  assert.ok(signals.junctions.length > 350, String(signals.junctions.length));
  const crossing = signals.junctions.filter((j) => !j.walkers);
  assert.ok(crossing.length > 200, String(crossing.length));
  for (const j of crossing.slice(0, 40)) {
    const seen = [new Set(), new Set()];
    for (let t = 0; t < CYCLE; t += 0.25) {
      const s = [0, 1].map((g) => signals.state(j, g, t));
      s.forEach((v, g) => seen[g].add(v));
      assert.ok(s.some((v) => v === 'red' || v === 'ready'), s.join());
    }
    for (const set of seen) assert.deepEqual([...set].sort(), ['green', 'ready', 'red', 'yellow']);
  }
});

test('проезд на красный замечен, на зелёный — нет', () => {
  const j = signals.junctions.find((v) => !v.walkers && v.approaches.length >= 4), a = j.approaches[0];
  const at = (d) => ({ x: a.x + Math.sin(a.h) * d, z: a.z + Math.cos(a.h) * d });
  const when = (state) => { for (let t = 0; ; t += 0.5) if (signals.state(j, a.group, t) === state) return t; };
  assert.equal(signals.ran(at(-1), at(1), a.h, when('red')), j);
  assert.equal(signals.ran(at(-1), at(1), a.h, when('green')), null);
  assert.equal(signals.ran(at(1), at(-1), a.h + Math.PI, when('red')), null);
});

test('боты ждут красный и едут на зелёный', () => {
  let time = 5000;
  const spot = city.place('Абай даңғылы'), traffic = createTraffic(city, () => time, signals);
  let ran = 0, crossed = 0, waited = false;
  const last = new Map();
  for (let i = 0; i < 60 * 70; i++) {
    time += 1 / 60;
    for (const bot of traffic.update(1 / 60, spot.x, spot.z, 300, 30, [])) {
      if (bot.v < 0.3 && !bot.blocked) waited = true;
      const before = last.get(bot.id);
      last.set(bot.id, bot.s);
      const stop = before !== undefined && bot.s - before < 5 && bot.stops.find((v) => before < v.s && bot.s >= v.s);
      if (!stop) continue;
      crossed++;
      if (signals.state(stop.j, stop.group, time) === 'red') ran++;
    }
  }
  assert.ok(waited);
  assert.ok(crossed > 10, String(crossed));
  assert.ok(ran / crossed < 0.1, `${ran} из ${crossed}`);
});

test('с дрифтом машину заносит, без него она едет ровно', () => {
  const slide = (drift) => {
    const car = createCar('semerka');
    for (let i = 0; i < 60 * 4; i++) step(car, { gas: 1, drift }, 1 / 60);
    let most = 0;
    for (let i = 0; i < 60 * 2; i++) {
      step(car, { gas: 1, steer: 1, drift }, 1 / 60);
      most = Math.max(most, Math.abs(car.slip));
    }
    return most;
  };
  assert.ok(slide(true) > 0.25, String(slide(true)));
  assert.ok(slide(false) < 0.14, String(slide(false)));
  assert.ok(Object.keys(CARS).length >= 5);
});

test('тенге платят за законченный занос, не больше предела', () => {
  const d = createDrift();
  for (let i = 0; i < 120; i++) assert.equal(d.add(0.5, 14, 1 / 60), 0);
  const shown = d.tenge;
  let paid = 0;
  for (let i = 0; i < 120; i++) paid += d.add(0, 14, 1 / 60);
  assert.equal(paid, shown);
  assert.ok(paid >= 10, String(paid));
  for (let i = 0; i < 6000; i++) d.add(0.9, 30, 1 / 60);
  assert.equal(d.tenge, MOST);
});

test('сервер сам считает дрифт по координатам и не верит прыжкам', () => {
  const drive = (judge, slip, jump = 1) => {
    let paid = 0, x = 0;
    for (let i = 0; i < 60; i++) paid += judge({ x: (x += 1.4 * jump), z: 0, h: Math.PI / 2 - (i < 30 ? slip : 0) }, true, i * 100);
    return paid;
  };
  assert.ok(drive(createJudge(), 0.5) > 10);
  assert.equal(drive(createJudge(), 0), 0);
  assert.equal(drive(createJudge(), 0.5, 30), 0);
});

test('номера: вид, цена, чужой не взять', () => {
  assert.equal(parsePlate('123abc02').text, '123 ABC 02');
  for (const bad of ['000 ABC 02', '123 ABC 21', '12 ABC 02', '123 FUK 02', null]) assert.equal(parsePlate(bad), null, String(bad));
  assert.deepEqual(['123 ABC 02', '777 ABC 02', '001 KZT 01', '777 AAA 02'].map((t) => platePrice(parsePlate(t))), [CHOSEN, FINE, FINE, RARE]);
  assert.equal(platePrice(randomPlate()), CHOSEN);
  const room = new Room(), a = room.join('А'), b = room.join('Б');
  assert.ok(parsePlate(a.plate) && a.plate !== b.plate);
  assert.equal(room.plate(a.id, { text: '123 ABC 02' }).price, CHOSEN);
  assert.equal(a.coins, START_COINS - CHOSEN);
  assert.ok(room.plate(b.id, { text: '123 ABC 02' }).error);
  assert.ok(room.plate(a.id, { text: '777 AAA 02' }).error);
  assert.equal(room.plate(b.id, { region: '17' }).price, CHANGE);
  assert.match(b.plate, / 17$/);
});

test('кошелёк переживает выход, а подделку и старую запись не принимает', () => {
  const wallet = new Wallet('тайна'), room = new Room(), a = room.join('А');
  a.coins = 340;
  const first = wallet.save(a);
  a.coins = 90;
  const token = wallet.save(a);
  room.leave(a.id);
  assert.equal(wallet.open(first), null);
  assert.equal(wallet.open(token.replace(/^./, 'x')), null);
  assert.equal(new Wallet('другая').open(token), null);
  const back = room.join('А', {}, wallet.open(token));
  assert.deepEqual([back.coins, back.plate], [90, a.plate]);
  assert.equal(room.join('А', {}, wallet.open(token)).coins, START_COINS); // вторая вкладка с тем же кошельком
  assert.ok(!JSON.stringify(back).includes('wallet'));
});
