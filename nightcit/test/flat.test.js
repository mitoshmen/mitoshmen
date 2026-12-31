import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { EMPTY, HOMES, ROOM, SHOWS, SLOTS, SPOTS, CLASSES, cleanFlat, furnish, moveBack, moveCost, moveIn, owns } from '../public/js/flat/rules.js';
import { DOOR, busy, layout, nearThing, place, thing } from '../public/js/flat/plan.js';
import { Room } from '../lib/room.js';
import { Wallet } from '../lib/wallet.js';
import { createCity } from '../public/js/drive/city.js';
import { TOWNS } from '../public/js/drive/towns.js';
import { plotsOf } from '../public/js/drive/venues.js';

const buyer = (coins, flat = null) => ({ coins, flat, debt: 0 });
test('квартиру покупают, при переезде старая засчитывается целиком', () => {
  const [cheap, next] = HOMES, p = buyer(cheap.price + 100);
  assert.match(moveIn(buyer(100), 0).error, /Не хватает/);
  assert.equal(moveIn(p, 0, 3).price, cheap.price);
  assert.deepEqual([p.coins, p.flat.jk, p.flat.n], [100, 0, 3]);
  assert.match(moveIn(p, 0).error, /уже/);
  assert.equal(moveCost(p.flat, 1), next.price - cheap.price);
  const rich = buyer(0, { ...p.flat, jk: 5 });
  moveIn(rich, 0);
  assert.equal(rich.coins, moveBack({ jk: 5 }, 0), 'дом попроще возвращает разницу, как при срочной продаже');
  assert.equal(rich.coins, Math.floor((HOMES[5].price - cheap.price) * 0.07) * 10);
  for (const jk of [-1, 99, null, '0', 1.5]) assert.ok(moveIn(buyer(1e9), jk).error, String(jk));
  HOMES.forEach((h) => assert.ok(h.cls >= 0 && h.cls < CLASSES.length && (h.cls > 3) === !!h.house, h.id));
});

test('вещь покупают один раз, потом переставляют бесплатно', () => {
  const p = buyer(1e6);
  moveIn(p, 0);
  const home = p.flat;
  assert.match(furnish(cleanFlat(null), 1e6, 0, 1).error, /жильё/);
  const { price, flat } = furnish(home, 50000, 0, 2);
  assert.ok(price > 0 && owns(flat.own, 0, 2) && flat.set[0] === 2);
  const empty = furnish(flat, 0, 0, 0).flat;
  assert.equal(empty.set[0], 0);
  assert.equal(furnish(empty, 0, 0, 2).price, 0);
  for (const [slot, item] of [[99, 1], [0, 99], ['0', 1], [0, 1.5], [-1, 0], [null, null], ['__proto__', 0]]) assert.ok(furnish(home, 1e6, slot, item).error, `${slot}:${item}`);
});

test('квартира и вещи сохраняются в подписанном кошельке', () => {
  const w = new Wallet('ключ'), r = new Room(), p = r.join('Хозяин');
  p.coins = 1e6;
  assert.equal(r.flat(p.id, { do: 'buy', jk: 2 }).price, HOMES[2].price);
  r.flat(p.id, { do: 'item', slot: 3, item: 3 });
  const again = new Room().join('Хозяин', {}, w.open(w.save(p)));
  assert.deepEqual(again.flat, p.flat);
  assert.equal(again.coins, p.coins);
  const all = { ...p, plate: '777ABC02', owned: Array(8).fill(65534), best: { mile: 99999, ring: 99999, drift: 99999 }, flat: { jk: 11, n: 19, own: SLOTS.map((s) => 2 ** s.items.length - 2), set: SHOWS[3] } };
  assert.ok(w.save(all).length < 1500, 'влезает в запись');
  assert.deepEqual(cleanFlat({ jk: 'x', own: 'нет', set: [9, -1, null] }), { jk: -1, n: 0, own: EMPTY.map(() => 0), set: EMPTY.map(() => 0) });
});

test('в гости пускают только с открытой дверью', () => {
  const r = new Room(), a = r.join('Арман'), b = r.join('Дана');
  a.coins = 1e6;
  assert.equal(r.enter(b.id, a.id), false, 'квартиры нет');
  r.flat(a.id, { do: 'buy', jk: 0 });
  assert.equal(r.enter(b.id, a.id), false, 'дверь закрыта');
  r.flat(a.id, { do: 'door', on: true });
  assert.ok(r.enter(b.id, a.id) && r.enter(a.id, a.id));
  r.move(b.id, { x: ROOM.x, z: 0, ry: 0 });
  assert.equal(b.at, a.id);
  assert.deepEqual(r.sendAway(a.id), [b.id]);
  assert.equal(b.at, undefined);
  r.enter(b.id, 0);
  assert.equal(b.at, -b.id, 'показную квартиру каждый смотрит один');
  r.move(b.id, { x: 0, z: 8, ry: 0 });
  assert.equal(b.at, undefined, 'вышел на улицу');
  for (const of of [null, 'x', 99, {}, -a.id]) assert.equal(r.enter(b.id, of), false);
  const [home] = r.homes();
  assert.deepEqual([home.id, home.lit, home.open], [a.id, true, true]);
});

test('соседи не получают одно окно на двоих', () => {
  const r = new Room(), taken = new Set();
  for (let i = 0; i < SPOTS; i++) {
    const p = r.join(`Сосед ${i}`);
    p.coins = 1e6;
    r.flat(p.id, { do: 'buy', jk: 0 });
    taken.add(p.flat.n);
  }
  assert.equal(taken.size, SPOTS);
});

test('по комнате можно ходить при любой обстановке в любом классе жилья', () => {
  for (const cls of CLASSES.keys()) for (const all of [EMPTY, SHOWS[cls], SLOTS.map((s) => s.items.length - 1), SLOTS.map(() => 1), SLOTS.map((s) => Math.min(2, s.items.length - 1))]) {
    const plan = layout(all, cls), start = place(...DOOR), step = 0.25, seen = new Set(), queue = [[0, 0]];
    assert.ok(!busy(plan, start.x, start.z), 'у двери свободно');
    while (queue.length) { // заливка от двери
      const [i, j] = queue.pop(), key = `${i}:${j}`;
      if (seen.has(key) || Math.abs(i) > 60 || Math.abs(j) > 60 || busy(plan, start.x + i * step, start.z + j * step)) continue;
      seen.add(key);
      queue.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]);
    }
    const spots = [...seen].map((k) => k.split(':').map(Number)).map(([i, j]) => [start.x + i * step, start.z + j * step]);
    const reach = (x, z, far) => spots.some(([a, b]) => Math.hypot(a - x, b - z) < far);
    for (const s of plan.seats) assert.ok(reach(s.x, s.z, 2.1), `до места ${s.x.toFixed(1)}, ${s.z.toFixed(1)} не дойти: класс ${cls}, ${all}`);
    for (const [slot, item] of all.entries()) if (thing(slot, item)?.near) assert.ok(spots.some(([x, z]) => nearThing(all, x, z) === SLOTS[slot].id), `${SLOTS[slot].id} ${item}`);
  }
});

test('жильё продают с мебелью по классу, а своя остаётся', () => {
  const p = { coins: 1e7, debt: 0, flat: cleanFlat(null) };
  assert.ok(!moveIn(p, 0).error);
  assert.deepEqual(p.flat.set, SHOWS[0]);
  p.flat = furnish(p.flat, 1e6, 0, 3).flat;
  assert.ok(!moveIn(p, 10).error);
  assert.equal(p.flat.set[0], 3);
  assert.equal(p.flat.set[5], SHOWS[3][5]);
  assert.deepEqual(cleanFlat(p.flat), p.flat);
});

test('картинки, виды из окон и места окон на месте', () => {
  const flats = Object.fromEntries(Object.keys(TOWNS).map((t) => [t, JSON.parse(readFileSync(new URL(`../public/${t}/flats.json`, import.meta.url)))]));
  for (const { id, town } of HOMES) {
    assert.equal(flats[town][id].spots.length, SPOTS, id);
    for (const t of ['day', 'night']) assert.ok(existsSync(new URL(`../public/img/flat/view/${id}-${t}.webp`, import.meta.url)), `${id} ${t}`);
    assert.ok(existsSync(new URL(`../public/img/places/${id}.webp`, import.meta.url)), id);
  }
  SLOTS.slice(0, 10).forEach((s) => s.items.forEach((_, i) => i && assert.ok(existsSync(new URL(`../public/img/flat/${s.id}-${i}.webp`, import.meta.url)), `${s.id} ${i}`)));
});

test('частный дом: выбирают свой, занятый не продадут, у каждого дверь, дорога и табличка', () => {
  const jk = HOMES.findIndex((h) => h.house), r = new Room(), [a, b] = ['Аян', 'Дана'].map((name) => r.join(name));
  a.coins = b.coins = 5e6;
  r.flat(a.id, { do: 'buy', jk, n: 7 });
  assert.equal(a.flat.n, 7);
  r.flat(b.id, { do: 'buy', jk, n: 7 });
  assert.notEqual(b.flat.n, 7);
  for (const town of Object.keys(TOWNS)) {
    const all = JSON.parse(readFileSync(new URL(`../public/${town}/flats.json`, import.meta.url))), city = createCity(JSON.parse(readFileSync(new URL(`../public/${town}/map.json`, import.meta.url))), [...plotsOf(town).venues, ...plotsOf(town).stations]);
    for (const h of HOMES) if (h.house && h.town === town) check(h.id, all, city);
  }
  function check(id, all, city) {
    const f = all[id];
    for (const key of ['doors', 'roads', 'signs', 'spots']) assert.equal(f[key].length, SPOTS, `${id} ${key}`);
    f.doors.forEach(([x, z], n) => {
      assert.ok(!city.blocked(x, z), `${id} ${n}: дверь в стене`);
      assert.ok(city.roadAt(...f.roads[n]).gap < 0, `${id} ${n}: место на дороге`);
      assert.ok(city.roadAt(...f.signs[n]).gap > 0, `${id} ${n}: табличка на проезжей части`);
    });
  }
});
