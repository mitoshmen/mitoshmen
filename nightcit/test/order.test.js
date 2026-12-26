import test from 'node:test';
import assert from 'node:assert/strict';
import { order, BAR_LIMIT } from '../lib/order.js';
import { CLUB } from '../public/js/places/club-plan.js';

const guest = () => ({ id: 1, x: CLUB.x, y: 0, z: CLUB.z, coins: 500 });

test('крепкое — только после подтверждения возраста', () => {
  const p = guest();
  assert.equal(order(p, 'strong'), null);
  assert.equal(order(p, 'strong', 'yes'), null);
  assert.equal(p.coins, 500);
  assert.equal(order(p, 'strong', true).item, 'strong');
  assert.equal(order(p, 'lemonade').item, 'lemonade');
});

test('бармен перестаёт наливать, вода остаётся; через полчаса снова можно', () => {
  const p = guest();
  for (let i = 0; i < BAR_LIMIT / 3; i++) assert.ok(order(p, 'strong', true, 1000).item);
  assert.deepEqual(order(p, 'wine', true, 2000), { limit: true });
  assert.equal(order(p, 'water', true, 2000).item, 'water');
  assert.equal(order(p, 'wine', true, 1000 + 31 * 60000).item, 'wine');
});
