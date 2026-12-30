import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { Room } from '../lib/room.js';
import { Wallet } from '../lib/wallet.js';
import { ITEMS, LOOK, cleanLook, cleanWear } from '../public/js/wardrobe.js';

test('некупленную вещь надеть нельзя, купленная надевается и переживает новый вход', () => {
  const r = new Room(), w = new Wallet('тайна'), p = r.join('Дос', { g: 0, outfit: 7, hat: 2, color: 0xc2334d });
  assert.deepEqual([p.look.outfit, p.look.hat], [0, 0]);
  p.coins = 30_000;
  const i = ITEMS.findIndex((it) => it.id === 'vip'), done = r.dress(p.id, { do: 'buy', i, how: 'card' });
  assert.equal(done.price, ITEMS[i].price);
  assert.equal(p.look.outfit, 7);
  assert.equal(p.coins, 30_000 - ITEMS[i].price);
  assert.ok(r.dress(p.id, { do: 'buy', i, how: 'card' }).error);
  assert.equal(r.dress(p.id, { do: 'look', look: { ...p.look, outfit: 0, hat: 3 } }).look.hat, 0);
  const again = new Room().join('Дос', { g: 0, outfit: 7 }, w.open(w.save(p)));
  assert.equal(again.look.outfit, 7);
});

test('без денег и без карты вещь не продаётся', () => {
  const r = new Room(), p = r.join('Дос');
  p.coins = 100;
  assert.ok(r.dress(p.id, { do: 'buy', i: 4, how: 'card' }).error);
  assert.ok(r.dress(p.id, { do: 'buy', i: 4, how: 'plan' }).error);
  assert.ok(r.dress(p.id, { do: 'buy', i: 99 }).error);
  assert.equal(p.coins, 100);
  assert.equal(p.wear, 0);
});

test('у каждой вещи есть картинка, место в образе и свой бит', () => {
  for (const { id, slot, v } of ITEMS) {
    assert.ok(v < LOOK[slot], id);
    for (const g of 'mf') assert.ok(existsSync(new URL(`../public/img/wear/${g}-${id}.webp`, import.meta.url)), `${g}-${id}`);
  }
  assert.equal(cleanWear(1 << 30), 0);
  assert.equal(cleanLook({ hat: true }).hat, 1);
});
