import test from 'node:test';
import assert from 'node:assert/strict';
import { order, DRINKS } from '../lib/order.js';
import { CLUB, UP } from '../public/js/places/club-plan.js';

const guest = () => ({ id: 1, x: CLUB.x, z: CLUB.z, y: UP, coins: 100 });

test('официант принимает заказ только в клубе и берёт монеты', () => {
  const p = guest();
  const done = order(p, 'lemonade');
  assert.equal(p.coins, 100 - DRINKS.lemonade.price);
  assert.deepEqual(done, { id: 1, x: CLUB.x, y: UP, z: CLUB.z, item: 'lemonade' });
  assert.equal(order({ ...guest(), x: 0 }, 'lemonade'), null);
});

test('неизвестный напиток и пустой кошелёк отклоняются', () => {
  assert.equal(order(guest(), 'водка'), null);
  assert.equal(order(guest(), 'constructor'), null);
  const p = { ...guest(), coins: 1 };
  assert.equal(order(p, 'tea'), null);
  assert.equal(p.coins, 1);
});
