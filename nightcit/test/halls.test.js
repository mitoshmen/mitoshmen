// Залы за дверями на улицах: двери есть на карте, файлы на месте, пройти от входа можно, сервер туда пускает
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { HALLS, MOVES, RADIUS, SCALE, effort, hallOf, keep, local, place, serves } from '../public/js/halls/plan.js';
import { order } from '../lib/order.js';
import { within } from '../lib/room.js';

const read = (f) => JSON.parse(readFileSync(new URL(`../public/${f}`, import.meta.url)));
const free = (plan, h, p, q) => {
  const r = RADIUS / SCALE;
  return Math.abs(p) < h.w / 2 - r && q < h.d - r && !plan.solids.some(([x1, y1, x2, y2, top]) => top > 0.2 && p > x1 - r && p < x2 + r && q > y1 - r && q < y2 + r);
};
// куда можно дойти от двери шагами по 10 см
function reach(plan, h) {
  const seen = new Set(), [p, q] = local(h, ...h.at), list = [[Math.round(p * 10), Math.round(q * 10)]];
  while (list.length) {
    const [i, j] = list.pop(), k = `${i},${j}`;
    if (seen.has(k) || j < 0 || !free(plan, h, i / 10, j / 10)) continue;
    seen.add(k);
    list.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]);
  }
  return [...seen].map((k) => k.split(',').map((v) => v / 10));
}
for (const h of Object.values(HALLS)) test(`зал «${h.title}»`, () => {
  for (const end of ['.glb', '.json', '-light.webp', '-env.webp']) assert.ok(existsSync(new URL(`../public/models/halls/${h.hall}${end}`, import.meta.url)), h.hall + end);
  const plan = read(`models/halls/${h.hall}.json`), way = reach(plan, h);
  assert.ok(way.length > 1500, `от двери мало места: ${way.length}`);
  const near = (x, y, r) => way.some(([a, b]) => Math.hypot(a - x, b - y) < r);
  for (const [x, y] of plan.seats) assert.ok(near(x, y, 2.2 / SCALE), `к месту ${x}, ${y} не подойти`);
  for (const u of plan.uses) assert.ok(near(u.x, u.y, u.r), `${u.title}: не подойти`);
  for (const [name, x, y, , who] of plan.stations ?? []) {
    assert.ok(MOVES[name], name);
    if (who === null) assert.ok(near(x, y, 2.6 / SCALE), `${name}: к тренажёру не подойти`);
  }
  for (const [, , where] of plan.people) assert.ok(Array.isArray(where) || plan.seats[where]);
  for (const town of ['almaty', 'astana', 'shymkent', 'taraz', 'turkistan']) assert.ok(read(`${town}/map.json`).services.some(([, , , k]) => hallOf(k) === h), `${town}: нет двери`);
  const at = within(h.at[0], 0, h.at[1]);
  assert.deepEqual([at.x, at.z], h.at);
});
test('сервер держит гостя в зале и принимает заказ только там, где подают', () => {
  const far = keep(500, HALLS.gym.z - 100), h = HALLS.gym;
  assert.ok(far.x <= h.room[2] && far.z >= h.room[1]);
  assert.ok(serves(...HALLS.lounge.at) && serves(...HALLS.restaurant.at) && !serves(...HALLS.kaspi.at));
  const p = (hall) => ({ id: 1, coins: 9000, ...place(HALLS[hall], 0, 3) });
  assert.equal(order(p('restaurant'), 'plov').item, 'plov');
  assert.equal(order(p('gym'), 'plov'), null);
});
test('счёт на тренажёре', () => {
  assert.equal(effort('running-treadmill', 75, 1.4), '1:15');
  assert.equal(effort('butterfly', 36.5, 3.6), '10 повт.');
});
