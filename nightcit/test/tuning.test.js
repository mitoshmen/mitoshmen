import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { SLOTS, STOCK, buy, cleanOwned, fitted, owns, priceOf } from '../public/js/drive/tuning.js';
import { Room } from '../lib/room.js';
import { Wallet } from '../lib/wallet.js';

test('деталь покупают один раз, потом она своя', () => {
  assert.match(buy(null, 100, 0, 5).error, /Не хватает/);
  const { price, owned } = buy(null, 50000, 0, 5);
  assert.equal(price, priceOf(0, 5));
  assert.ok(owns(owned, 0, 5) && !owns(owned, 0, 4) && !owns(owned, 1, 5) && owns(owned, 3, 0));
  assert.match(buy(owned, 50000, 0, 5).error, /уже/);
  for (const [slot, item] of [[99, 1], [0, 99], [0, 0], ['0', 1], [0, 1.5], [-1, 1], [null, null]]) assert.ok(buy(null, 1e6, slot, item).error, `${slot}:${item}`);
  for (let s = 0; s < SLOTS.length; s++) for (let i = 1; i < SLOTS[s].items.length; i++) assert.ok(priceOf(s, i) >= 100);
});

test('лишнее в записи о покупках отбрасывается', () => {
  assert.deepEqual(cleanOwned('x'), STOCK);
  assert.deepEqual(cleanOwned([1e12, 'a', null, 2]).slice(1), [0, 0, 2, 0, 0, 0, 0, 0]);
  const all = cleanOwned(SLOTS.map(() => 0xffff));
  for (let s = 0; s < SLOTS.length; s++) assert.equal(all[s], 2 ** SLOTS[s].items.length - 2);
});

test('друзья видят только купленное', () => {
  const r = new Room(), p = r.join('Тюнер');
  p.coins = 20000;
  r.drive(p.id, { x: 0, z: 0, h: 0, car: 'sorokovka', u: [5, 0, 0, 0, 0, 1, 0, 0] });
  assert.equal(p.drive.u, undefined);
  assert.equal(r.tune(p.id, { slot: 5, item: 1 }).price, 8000);
  assert.equal(p.coins, 12000);
  r.drive(p.id, { x: 0, z: 0, h: 0, car: 'sorokovka', u: [5, 0, 0, 0, 0, 1, 0, 0] });
  assert.deepEqual(p.drive.u, [0, 0, 0, 0, 0, 1, 0, 0, 0], 'сборка из восьми чисел от старой игры тоже годится');
  assert.equal(JSON.stringify([...r.players.values()]).includes('owned'), false, 'список покупок другим не рассылается');
  assert.equal(fitted(STOCK, null), null);
  assert.ok(r.tune(999, { slot: 5, item: 1 }).error);
});

test('покупки переживают перезаход вместе с кошельком, старые кошельки открываются', () => {
  const w = new Wallet('ключ'), r = new Room(), p = r.join('А');
  p.coins = 1e5;
  r.tune(p.id, { slot: 0, item: 5 });
  r.tune(p.id, { slot: 6, item: 2 });
  const back = w.open(w.save(p)), q = new Room().join('А', undefined, back);
  assert.deepEqual(q.owned, p.owned);
  assert.ok(owns(q.owned, 0, 5) && owns(q.owned, 6, 2));
  const old = new Room().join('Б');
  assert.deepEqual(w.open(w.save(old)).owned, STOCK);
  const full = new Room().join('В');
  Object.assign(full, { coins: 999999, owned: cleanOwned(SLOTS.map(() => 0xffff)) });
  assert.ok(w.save(full).length < 600, 'запись помещается');
  assert.deepEqual(w.open(w.save(full)).owned, full.owned);
});

test('у каждой детали есть модель и картинка', () => {
  const glb = readFileSync(new URL('../public/models/cars/tuning.glb', import.meta.url)), json = glb.toString('utf8', 20, 20 + glb.readUInt32LE(12));
  for (const name of ['rim_tor', 'rim_dish', 'rim_turbo', 'rim_split', 'rim_shanyraq', 'rim_tor_lo', 'rim_shanyraq_lo', 'tyre_1', 'tyre_2', 'tyre_3', 'tyre_1_lo', 'tyre_3_lo', 'caliper', 'pipe_1', 'pipe_2', 'pipe_3', 'wing_1', 'wing_2', 'wing_3', 'neon_tube']) assert.ok(json.includes(`"${name}"`), name);
  for (const s of SLOTS) if (['rims', 'pipe', 'wing', 'tyres'].includes(s.id)) for (let i = 1; i < s.items.length; i++) assert.ok(existsSync(new URL(`../public/img/tune/${s.id}-${i}.webp`, import.meta.url)));
});
