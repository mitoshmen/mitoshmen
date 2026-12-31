import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CAN, FRESH, cleanCare, cleanGarage, hurt, knock, need, price, pull, stalled, tankOf, wear } from '../public/js/drive/care.js';
import { ISLANDS, STATIONS, VENUES, lot, spotOf, venueNear } from '../public/js/drive/venues.js';
import { CARS } from '../public/js/drive/physics.js';
import { FREE } from '../public/js/money.js';
import { fare } from '../public/js/drive/orders.js';
import { createCity } from '../public/js/drive/city.js';
import { Room, START_COINS } from '../lib/room.js';

test('бак, грязь и удары считаются; пустая и разбитая сама не едет', () => {
  const c = cleanCare(null);
  wear(c, 1000);
  assert.ok(c.fuel < FRESH.fuel && c.dirt > FRESH.dirt && c.harm === 0);
  knock(c, 2.5);
  assert.equal(c.harm, 0, 'лёгкое касание не считается');
  knock(c, 14);
  assert.ok(c.harm > 0.1 && c.harm < 0.25);
  for (let i = 0; i < 200; i++) wear(c, 1000, { gas: 1, offroad: true, snow: 1 }), knock(c, 30);
  assert.deepEqual(c, { fuel: 0, dirt: 1, harm: 1, dents: [] });
  const { weak, cap } = pull(c);
  assert.ok(weak === 0 && cap === undefined, 'мотор заглох');
  assert.ok(pull({ fuel: 0.01, harm: 0.85 }).weak >= 0.6, 'пока не сломалась совсем — едет');
  assert.equal(stalled({ fuel: 0, harm: 0.2 }), 'empty');
  assert.equal(stalled({ fuel: 1, harm: 0.95 }), 'broken');
  const garage = cleanGarage({ fuel: 0, dirt: 0.5, harm: 0.2 }, 'kobalt');
  assert.ok(garage.kobalt.fuel >= 0.3 && garage.kobalt.dirt === 0.5, 'старая запись не теряется');
  assert.deepEqual(Object.keys(cleanGarage({ cars: { kobalt: { fuel: 1 }, nope: {} } }, 'matiz')), ['kobalt']);
  assert.deepEqual(cleanCare({ fuel: 'x', dirt: 9, harm: -1 }), { fuel: FRESH.fuel, dirt: 1, harm: 0, dents: [] });
});

test('бензин продают литрами, ремонт стоит денег, на дороге дороже', () => {
  for (const kind of Object.keys(CARS)) assert.ok(tankOf(kind).litres >= 35 && tankOf(kind).range > 40_000, kind);
  const t = tankOf('sorokovka');
  assert.equal(price('fuel', 10 / t.litres, 'sorokovka'), 10 * t.price);
  assert.ok(price('fuel', 1, 'kruzak') > price('fuel', 1, 'matiz') * 3, 'у внедорожника бак больше');
  assert.ok(price('fix', 1, 'qaisar') > price('fix', 1, 'nexia') * 2, 'дорогую машину чинить дороже');
  assert.ok(price('fix', 0.2, 'nexia', { dents: 3 }) > price('fix', 0.2, 'nexia'), 'вмятины считаются');
  assert.ok(price('fix', 0.2, 'nexia', { out: true }) > price('fix', 0.2, 'nexia') * 1.5);
  assert.ok(!hurt(cleanCare(null)) && hurt({ harm: 0.3, dents: [] }) && hurt({ harm: 0, dents: [[1]] }));
  assert.equal(need({ fuel: 0.25, dirt: 0.5, harm: 0.1 }, 'fuel'), 0.75);
});

test('работы хватает и на бензин, и на жизнь', () => {
  for (const kind of FREE) { // полбака пути пустым, полбака с пассажиром
    const { range } = tankOf(kind), earned = (range / 2 / 3000) * fare('taxi', 3000 / 1.35);
    assert.ok(price('fuel', 1, kind) < earned * 0.45, `${kind}: бензин ${price('fuel', 1, kind)}, заработок ${Math.round(earned)}`);
  }
});

test('сервер берёт деньги на станции, а на дорогу едут только мастер и канистра', () => {
  const r = new Room(), p = r.join('Водитель'), at = spotOf(STATIONS[0], 0, 20), litres = tankOf('sorokovka').litres;
  assert.ok(r.service(p.id, { do: 'fuel', n: 0.1 }).error, 'без машины');
  r.drive(p.id, { x: 0, z: 0, h: 0, car: 'sorokovka' });
  assert.match(r.service(p.id, { do: 'fuel', n: 1 }).error, /заправк/);
  assert.match(r.service(p.id, { do: 'wash', n: 1 }).error, /заправк/);
  const can = r.service(p.id, { do: 'fuel', n: CAN / litres }).price;
  assert.equal(can, price('fuel', CAN / litres, 'sorokovka', { out: true }));
  assert.equal(p.coins, START_COINS - can);
  r.drive(p.id, { ...at, h: 0, car: 'sorokovka' });
  p.coins = 50_000;
  assert.equal(r.service(p.id, { do: 'fix', n: 0, dents: 2 }).price, price('fix', 0, 'sorokovka', { dents: 2 }));
  assert.equal(r.service(p.id, { do: 'fuel', n: 0.5 }).price, price('fuel', 0.5, 'sorokovka'));
  p.coins = 20;
  assert.match(r.service(p.id, { do: 'fuel', n: 1 }).error, /Не хватает/);
  p.coins = 70;
  for (const m of [{ do: 'gold', n: 1 }, { do: 'fuel', n: -1 }, { do: 'fuel', n: 5 }, { do: 'fuel', n: 'x' }, { do: 'fuel', n: 0 }, { do: 'fix', n: 0, dents: 99 }, { do: 'fix', n: 0, dents: 0.5 }, { do: '__proto__', n: 1 }, {}]) assert.match(r.service(p.id, m).error, /нет/);
  assert.equal(p.coins, 70);
});

test('станции стоят на свободных местах у дороги', () => {
  const city = createCity(JSON.parse(readFileSync(new URL('../public/almaty/map.json', import.meta.url))));
  assert.equal(new Set([...VENUES, ...STATIONS].map((v) => v.id)).size, VENUES.length + STATIONS.length);
  for (const v of STATIONS) {
    const { from, to } = lot(v), stop = spotOf(v, 0, to - 2.4), gate = spotOf(v, 14, v.edge + 1.5);
    assert.ok(!city.blocked(stop.x, stop.z) && city.paved(stop.x, stop.z), v.id);
    assert.equal(venueNear(STATIONS, stop.x, stop.z), v);
    assert.ok(city.roadAt(gate.x, gate.z).gap < 1, `${v.id}: выезд на дорогу`);
    for (const b of [from + 2, to - 2]) for (let a = -17; a <= 17; a += 2) { const p = spotOf(v, a, b); assert.ok(!city.blocked(p.x, p.z), `${v.id}: проезд ${a},${b}`); }
    for (const [a, b] of ISLANDS) { const p = spotOf(v, a, b); assert.ok(city.blocked(p.x, p.z), 'колонка твёрдая'); }
  }
});
