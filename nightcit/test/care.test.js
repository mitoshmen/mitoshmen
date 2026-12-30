import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FRESH, KINDS, PRICES, cleanCare, hurt, knock, need, price, pull, wear } from '../public/js/drive/care.js';
import { ISLANDS, STATIONS, VENUES, lot, spotOf, venueNear } from '../public/js/drive/venues.js';
import { createCity } from '../public/js/drive/city.js';
import { Room, START_COINS } from '../lib/room.js';

test('бак, грязь и удары считаются, но машина всегда доедет', () => {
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
  assert.ok(weak >= 0.69 && cap > 8, 'битая и пустая всё равно едет');
  assert.deepEqual(cleanCare({ fuel: 'x', dirt: 9, harm: -1 }), { fuel: FRESH.fuel, dirt: 1, harm: 0, dents: [] });
});

test('цена зависит от того, сколько сделать', () => {
  for (const kind of KINDS) assert.equal(price(kind, 1), PRICES[kind]);
  assert.equal(price('fix', 1), 0, 'ремонт бесплатный');
  assert.ok(!hurt(cleanCare(null)) && hurt({ harm: 0.3, dents: [] }) && hurt({ harm: 0, dents: [[1]] }));
  assert.equal(price('fuel', 0.5), PRICES.fuel / 2);
  assert.ok(price('fuel', 0.5, true) < price('fuel', 0.5));
  assert.equal(need({ fuel: 0.25, dirt: 0.5, harm: 0.1 }, 'fuel'), 0.75);
});

test('сервер берёт деньги только на станции', () => {
  const r = new Room(), p = r.join('Водитель'), at = spotOf(STATIONS[0], 0, 20);
  assert.ok(r.service(p.id, { do: 'fuel', n: 1 }).error);
  r.drive(p.id, { x: 0, z: 0, h: 0, car: 'sorokovka' });
  assert.match(r.service(p.id, { do: 'fuel', n: 1 }).error, /заправк/);
  r.drive(p.id, { ...at, h: 0, car: 'sorokovka' });
  assert.equal(r.service(p.id, { do: 'fuel', n: 0.5 }).price, 3000);
  assert.equal(p.coins, START_COINS - 3000);
  assert.equal(r.service(p.id, { do: 'fix', n: 1 }).price, 0);
  p.coins = 20;
  assert.match(r.service(p.id, { do: 'fuel', n: 1 }).error, /Не хватает/);
  p.coins = 70;
  for (const m of [{ do: 'gold', n: 1 }, { do: 'fuel', n: -1 }, { do: 'fuel', n: 5 }, { do: 'fuel', n: 'x' }, { do: '__proto__', n: 1 }, {}]) assert.match(r.service(p.id, m).error, /нет/);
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
