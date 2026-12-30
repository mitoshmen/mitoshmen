import test from 'node:test';
import assert from 'node:assert/strict';
import { order, BAR_LIMIT } from '../lib/order.js';
import { CLUB } from '../public/js/places/club-plan.js';

const guest = () => ({ id: 1, x: CLUB.x, y: 0, z: CLUB.z, coins: 50000 });

test('крепкое — только после подтверждения возраста', () => {
  const p = guest();
  assert.equal(order(p, 'strong'), null);
  assert.equal(order(p, 'strong', 'yes'), null);
  assert.equal(p.coins, 50000);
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

test('в Event Bar тоже можно заказать, стулья стоят внутри зала и не в стене', async () => {
  const { EVENTBAR, SEATS, SOLIDS, TERRACE, barFloor, inBar, place } = await import('../public/js/places/eventbar-plan.js');
  const p = { id: 'e', x: EVENTBAR.x, z: EVENTBAR.z, coins: 2000 };
  assert.equal(order(p, 'tea').item, 'tea');
  assert.equal(order({ ...p, x: EVENTBAR.x + EVENTBAR.w }, 'tea'), null);
  assert.equal(order({ ...p, x: TERRACE.x, z: TERRACE.z }, 'tea').item, 'tea'); // терраса — тот же бар
  for (const s of SEATS) assert.ok(inBar(s.x, s.z), `${s.x} ${s.z}`);
  assert.ok(SOLIDS.every(([x1, y1, x2, y2, h]) => x1 < x2 && y1 < y2 && h > 0));
  assert.equal(barFloor(place(0, 16).x, place(0, 16).z), EVENTBAR.stage);
  assert.equal(barFloor(place(0, 5).x, place(0, 5).z), 0);
});
